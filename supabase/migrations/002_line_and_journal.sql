-- 002_line_and_journal.sql
-- Stage A: real LINE OA webhook bookkeeping + bindings.
-- Stage B: photo-to-journal pipeline (LINE OA + iPhone Shortcuts -> /journal).
-- Stage C: Instagram hooks (ig_* columns) — not yet wired to the Graph API.
--
-- Security posture (docs/service-privacy.md):
--   * RLS is enabled on EVERY table below. Tables are deny-by-default.
--   * The server uses SUPABASE_SERVICE_ROLE_KEY, which bypasses RLS. That key
--     lives only in server env vars, never in the browser.
--   * anon / authenticated may only SELECT published journal posts and the
--     photos that belong to them. No public INSERT / UPDATE / DELETE anywhere.
--
-- Storage bucket (create once, Dashboard -> Storage, or SQL below):
--   bucket id   : journal-photos
--   public read : yes (only random, unguessable object paths are written;
--                 every object is EXIF/GPS-stripped before upload)
--   write       : service_role only (no INSERT/UPDATE/DELETE policy is granted
--                 to anon/authenticated on storage.objects for this bucket)
--
--   insert into storage.buckets (id, name, public)
--   values ('journal-photos', 'journal-photos', true)
--   on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- LINE webhook idempotency ledger
-- ---------------------------------------------------------------------------
create table if not exists public.line_webhook_events (
  webhook_event_id text primary key,
  event_type       text not null,
  source_user_id   text,
  received_at      timestamptz not null default now()
);

alter table public.line_webhook_events enable row level security;
revoke all on public.line_webhook_events from anon, authenticated;
-- No policies: anon/authenticated are denied; service_role bypasses RLS.

-- ---------------------------------------------------------------------------
-- LINE follower bindings (consent defaults OFF)
-- ---------------------------------------------------------------------------
create table if not exists public.line_bindings (
  line_user_id            text primary key,
  role                    text not null default 'rider',
  display_name            text,
  service_reminder_opt_in boolean not null default false,
  promo_opt_in            boolean not null default false,
  consent_version         text,
  consent_updated_at      timestamptz,
  followed_at             timestamptz not null default now(),
  unfollowed_at           timestamptz
);

alter table public.line_bindings enable row level security;
revoke all on public.line_bindings from anon, authenticated;
-- No policies: anon/authenticated are denied; service_role bypasses RLS.

-- ---------------------------------------------------------------------------
-- Journal drafts / posts
-- ---------------------------------------------------------------------------
create table if not exists public.journal_drafts (
  id             text primary key,
  source         text not null check (source in ('line', 'shortcut', 'admin')),
  owner_ref      text not null,
  batch_date     date not null, -- Asia/Taipei calendar date (YYYY-MM-DD)
  status         text not null default 'collecting'
                 check (status in ('collecting', 'preview_ready', 'published', 'cancelled')),
  raw_notes      text not null default '',
  bike_model     text not null default '',
  service_tags   text[] not null default '{}',
  title          text not null default '',
  slug           text unique,
  summary        text not null default '',
  body_markdown  text not null default '',
  -- Stage C (Instagram Graph API) hooks
  ig_caption     text not null default '',
  ig_hashtags    text[] not null default '{}',
  ig_status      text not null default 'not_configured'
                 check (ig_status in ('not_configured', 'pending', 'published', 'skipped', 'failed')),
  ig_media_id    text,
  plate_checked  boolean not null default false,
  published_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists journal_drafts_owner_status_idx
  on public.journal_drafts (owner_ref, status, batch_date);
create index if not exists journal_drafts_published_idx
  on public.journal_drafts (published_at desc) where status = 'published';

create or replace function public.journal_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists journal_drafts_touch_updated_at on public.journal_drafts;
create trigger journal_drafts_touch_updated_at
  before update on public.journal_drafts
  for each row execute function public.journal_touch_updated_at();

alter table public.journal_drafts enable row level security;
revoke all on public.journal_drafts from anon, authenticated;
grant select on public.journal_drafts to anon, authenticated;

drop policy if exists "journal_drafts_public_read_published" on public.journal_drafts;
create policy "journal_drafts_public_read_published"
  on public.journal_drafts
  for select
  to anon, authenticated
  using (status = 'published');

-- ---------------------------------------------------------------------------
-- Journal photos (EXIF/GPS stripped before storage)
-- ---------------------------------------------------------------------------
create table if not exists public.journal_photos (
  id            text primary key,
  draft_id      text not null references public.journal_drafts (id) on delete cascade,
  storage_path  text not null,
  public_url    text not null,
  mime_type     text not null default 'image/jpeg',
  width         integer,
  height        integer,
  sort_order    integer not null default 0,
  exif_stripped boolean not null default true,
  created_at    timestamptz not null default now()
);

create index if not exists journal_photos_draft_idx
  on public.journal_photos (draft_id, sort_order);

alter table public.journal_photos enable row level security;
revoke all on public.journal_photos from anon, authenticated;
grant select on public.journal_photos to anon, authenticated;

drop policy if exists "journal_photos_public_read_published" on public.journal_photos;
create policy "journal_photos_public_read_published"
  on public.journal_photos
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.journal_drafts d
      where d.id = journal_photos.draft_id
        and d.status = 'published'
    )
  );
