-- 006_posting_and_vehicles.sql
-- One tap from the owner's phone to the website and Instagram:
-- used/new bike listings, the Instagram queue, the /post phone page and
-- shared-folder import. Setup: docs/line-journal-setup.md
--
-- Security posture (docs/service-privacy.md):
--   * RLS is on for every table with NO policies and NO grants to
--     anon/authenticated. The website reads and writes on the server only.
--   * 002 let anon read published journal rows, including the owner's LINE id
--     (owner_ref) and the unredacted note (raw_notes). Nothing uses that
--     access, so it is withdrawn here.
--   * Tokens and one-time codes are stored only as SHA-256. The refreshed
--     Instagram token is stored encrypted; its key derives from the server env.
--   * unique constraints below are what make retries safe: one photo per
--     LINE message, one Instagram post per article or bike.

begin;

-- ---------------------------------------------------------------------------
-- Journal: withdraw public access, new optional fields
-- ---------------------------------------------------------------------------
drop policy if exists "journal_drafts_public_read_published" on public.journal_drafts;
drop policy if exists "journal_photos_public_read_published" on public.journal_photos;
revoke all on public.journal_drafts, public.journal_photos from anon, authenticated;

alter table public.journal_drafts
  -- Only what the shop wrote down. Never inferred.
  add column if not exists genuine_parts jsonb not null default '[]'::jsonb check (jsonb_typeof(genuine_parts) = 'array'),
  add column if not exists manual_ref    jsonb check (manual_ref is null or jsonb_typeof(manual_ref) = 'object'),
  add column if not exists ig_permalink  text;

alter table public.journal_drafts drop constraint if exists journal_drafts_source_check;
alter table public.journal_drafts add constraint journal_drafts_source_check
  check (source in ('line', 'shortcut', 'admin', 'phone', 'album'));

-- Where a photo came from, so batches keep their order and repeats are dropped.
alter table public.journal_photos
  add column if not exists source_key text,
  add column if not exists sent_at    bigint,
  add column if not exists set_id     text,
  add column if not exists set_index  integer,
  add column if not exists sha256     text;
create unique index if not exists journal_photos_source_key_idx on public.journal_photos (draft_id, source_key);
create unique index if not exists journal_photos_sha_idx on public.journal_photos (draft_id, sha256);

-- ---------------------------------------------------------------------------
-- LINE event ledger: remember unfinished work, not only seen ids
-- ---------------------------------------------------------------------------
alter table public.line_webhook_events
  add column if not exists state       text not null default 'done' check (state in ('working', 'done', 'failed')),
  add column if not exists lease_until timestamptz not null default now(),
  add column if not exists attempts    integer not null default 1,
  -- Image message id, order and send time. Never message text.
  add column if not exists photo       jsonb,
  add column if not exists batch_id    text;
create index if not exists line_webhook_events_batch_idx on public.line_webhook_events (batch_id) where batch_id is not null;
create index if not exists line_webhook_events_open_idx on public.line_webhook_events (lease_until) where state = 'working';

-- What the owner is working on in LINE, so a photo or note lands in the right place.
create table public.line_sessions (
  owner_ref    text primary key,
  vehicle_id   text,
  since        bigint not null default 0,  -- photos sent after this belong to vehicle_id
  last_note_at bigint not null default 0,
  pending_text text not null default '' check (length(pending_text) <= 2000),
  shown        text not null default '',   -- photo fingerprint of the last card
  touched_at   bigint not null default 0
);

-- ---------------------------------------------------------------------------
-- Bikes for sale, used and new
-- ---------------------------------------------------------------------------
create table public.vehicles (
  id              text primary key check (id ~ '^[a-z0-9-]{4,40}$'),
  kind            text not null check (kind in ('used', 'new')),
  status          text not null default 'draft'
                  check (status in ('draft', 'published', 'sold', 'unlisted', 'cancelled')),
  source          text not null check (source in ('line', 'shortcut', 'admin', 'phone', 'album')),
  owner_ref       text not null,
  name            text not null default '' check (length(name) <= 60),
  brand           text not null default '' check (length(brand) <= 40),
  -- null means the shop did not say. The site then shows 請洽門市.
  year            integer check (year between 1930 and 2100),
  displacement_cc integer check (displacement_cc between 20 and 3000),
  mileage_km      integer check (mileage_km between 0 and 999999),
  price_twd       integer check (price_twd between 1000 and 9999999),
  color           text not null default '' check (length(color) <= 40),
  note            text not null default '' check (length(note) <= 600),
  unresolved      text[] not null default '{}',
  catalog_id      text,
  plate_checked   boolean not null default false,
  ig_status       text not null default 'not_configured'
                  check (ig_status in ('not_configured', 'pending', 'published', 'skipped', 'failed')),
  ig_permalink    text,
  published_at    timestamptz,
  sold_at         timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index vehicles_public_idx on public.vehicles (kind, published_at desc) where status in ('published', 'sold');
create index vehicles_owner_idx on public.vehicles (owner_ref, status);
create trigger vehicles_touch_updated_at before update on public.vehicles
  for each row execute function public.journal_touch_updated_at();

create table public.vehicle_photos (
  id            text primary key,
  vehicle_id    text not null references public.vehicles (id) on delete cascade,
  storage_path  text not null,
  public_url    text not null,
  mime_type     text not null default 'image/jpeg',
  width         integer,
  height        integer,
  sort_order    integer not null default 0,
  exif_stripped boolean not null default true,
  source_key    text,
  sent_at       bigint,
  set_id        text,
  set_index     integer,
  sha256        text,
  created_at    timestamptz not null default now(),
  unique (vehicle_id, source_key),
  unique (vehicle_id, sha256)
);

-- ---------------------------------------------------------------------------
-- Instagram queue: one row per article or bike, ever
-- ---------------------------------------------------------------------------
create table public.instagram_posts (
  id              text primary key,
  kind            text not null check (kind in ('journal', 'vehicle')),
  ref_id          text not null,
  status          text not null default 'pending' check (status in ('pending', 'published', 'failed')),
  step            text not null default 'new' check (step in ('new', 'container', 'publishing')),
  container_id    text,
  container_at    timestamptz,
  media_id        text,
  permalink       text,
  attempts        integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease_until     timestamptz not null default now(),
  last_error      text not null default '' check (length(last_error) <= 200),
  owner_told      boolean not null default false,
  created_at      timestamptz not null default now(),
  unique (kind, ref_id)
);
create index instagram_posts_due_idx on public.instagram_posts (next_attempt_at) where status = 'pending';

-- One row: the refreshed 60-day token, encrypted, and the account it belongs to.
create table public.instagram_account (
  id           text primary key check (id = 'shop'),
  seed_hash    text not null,
  user_id      text not null default '',
  username     text not null default '',
  token_box    text not null default '',
  refreshed_at timestamptz not null default now(),
  expires_at   timestamptz,
  last_error   text not null default ''
);

-- ---------------------------------------------------------------------------
-- /post: phones that may post, and the one-time links that sign them in
-- ---------------------------------------------------------------------------
create table public.post_devices (
  id           text primary key,
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  name         text not null default '' check (length(name) <= 40),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at   timestamptz not null,
  revoked_at   timestamptz
);
create table public.post_links (
  link_hash  text primary key check (link_hash ~ '^[0-9a-f]{64}$'),
  code_hash  text check (code_hash ~ '^[0-9a-f]{64}$'),
  misses     integer not null default 0,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Shared-folder import: every file is looked at once
-- ---------------------------------------------------------------------------
create table public.album_items (
  file_key   text primary key,             -- provider:file id
  batch_key  text not null,
  kind       text not null check (kind in ('journal', 'used', 'new')),
  draft_id   text,
  state      text not null default 'working' check (state in ('working', 'done', 'skipped')),
  reason     text not null default '' check (length(reason) <= 200),
  lease_until timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Deny by default. Only the server's service_role gets in.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['line_sessions', 'vehicles', 'vehicle_photos', 'instagram_posts',
                           'instagram_account', 'post_devices', 'post_links', 'album_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

commit;
