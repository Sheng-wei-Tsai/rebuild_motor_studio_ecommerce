-- 007_service_manuals.sql
-- Technician service library, the part the shop writes (docs/service-manuals.md).
--
--   * Official values are NOT here. They are in data/manuals and change only by a
--     reviewed commit. Nothing in this file can change one.
--   * manual_shop: the shop's own licensed manuals, by title, edition and place.
--     No files are stored. `link` is private to the owner desk.
--   * manual_sources: what the scheduled check saw. A change stays flagged until a
--     named technician confirms it, and every confirmation is kept.
--   * RLS is on with no policies and no grants: only service_role, through the
--     functions below.

begin;

create table public.manual_shop (
  id         uuid primary key default gen_random_uuid(),
  brand      text not null check (brand ~ '^[a-z]{2,20}$'),
  model      text not null check (length(model) <= 80),
  title      text not null check (length(title) between 1 and 120),
  edition    text not null check (length(edition) <= 60),
  location   text not null check (length(location) <= 120),
  link       text not null check (link = '' or (link ~ '^https://' and length(link) <= 500)),
  added_by   text not null check (length(added_by) between 1 and 40),
  added_at   timestamptz not null default now(),
  check (location <> '' or link <> '')
);

create table public.manual_sources (
  source_id    text primary key check (source_id ~ '^[a-z0-9-]{3,60}$'),
  result       text not null check (result in ('ok', 'changed', 'missing', 'unreachable', 'blocked')),
  checked_at   timestamptz not null default now(),
  seen         jsonb,
  accepted     jsonb,
  accepted_at  timestamptz,
  changed_at   timestamptz, -- set while a change waits for a technician
  confirmed_at timestamptz,
  confirmed_by text,
  outcome      text check (outcome in ('still_valid', 'needs_update')),
  note         text
);

create table public.manual_confirmations (
  id           bigint generated always as identity primary key,
  source_id    text not null references public.manual_sources (source_id),
  changed_at   timestamptz,
  confirmed_at timestamptz not null default now(),
  confirmed_by text not null check (length(confirmed_by) between 1 and 40),
  outcome      text not null check (outcome in ('still_valid', 'needs_update')),
  note         text not null check (length(note) <= 300)
);

alter table public.manual_shop enable row level security;
alter table public.manual_sources enable row level security;
alter table public.manual_confirmations enable row level security;
revoke all on public.manual_shop, public.manual_sources, public.manual_confirmations from public, anon, authenticated, service_role;
grant select, insert, delete on public.manual_shop to service_role;
grant select, insert, update on public.manual_sources to service_role;
grant select, insert on public.manual_confirmations to service_role;

create function public.manual_iso(t timestamptz)
returns text language sql immutable set search_path = ''
as $$ select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'); $$;

create function public.manual_shop_json(m public.manual_shop)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object('id', m.id, 'brand', m.brand, 'model', m.model, 'title', m.title, 'edition', m.edition,
    'location', m.location, 'link', m.link, 'addedBy', m.added_by, 'addedAt', public.manual_iso(m.added_at));
$$;

create function public.manual_shop_list()
returns jsonb language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(public.manual_shop_json(m) order by m.added_at desc), '[]'::jsonb) from public.manual_shop m;
$$;

create function public.manual_shop_add(p_brand text, p_model text, p_title text, p_edition text, p_location text, p_link text, p_by text)
returns jsonb language plpgsql set search_path = ''
as $$
declare
  m public.manual_shop;
begin
  insert into public.manual_shop (brand, model, title, edition, location, link, added_by)
  values (p_brand, p_model, p_title, p_edition, p_location, p_link, p_by) returning * into m;
  return public.manual_shop_json(m);
end;
$$;

create function public.manual_shop_remove(p_id uuid)
returns boolean language plpgsql set search_path = ''
as $$
begin
  delete from public.manual_shop where id = p_id;
  return found;
end;
$$;

create function public.manual_states()
returns jsonb language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.source_id, 'result', s.result, 'checkedAt', public.manual_iso(s.checked_at),
    'seen', s.seen, 'accepted', s.accepted, 'acceptedAt', public.manual_iso(s.accepted_at), 'changedAt', public.manual_iso(s.changed_at),
    'confirmedAt', public.manual_iso(s.confirmed_at), 'confirmedBy', s.confirmed_by, 'outcome', s.outcome, 'note', s.note)
    order by s.source_id), '[]'::jsonb)
  from public.manual_sources s;
$$;

-- Same rules as saveChecks() in src/lib/manuals/store.ts.
create function public.manual_save_checks(p_rows jsonb)
returns integer language plpgsql set search_path = ''
as $$
declare
  r jsonb;
  old public.manual_sources;
  v_result text;
  v_seen jsonb;
  flagged boolean;
  same boolean;
  n integer := 0;
begin
  for r in select * from jsonb_array_elements(p_rows) loop
    v_result := r->>'result';
    v_seen := nullif(r->'seen', 'null'::jsonb);
    flagged := v_result in ('changed', 'missing');
    insert into public.manual_sources (source_id, result) values (r->>'id', v_result) on conflict (source_id) do nothing;
    select * into old from public.manual_sources where source_id = r->>'id' for update;
    same := case when old.seen->>'sha256' is not null and v_seen->>'sha256' is not null
      then old.seen->>'sha256' = v_seen->>'sha256' else old.seen is not distinct from v_seen end;
    update public.manual_sources set
      result = v_result,
      checked_at = now(),
      -- A change that moves again is a new change: it must not be confirmed unseen.
      changed_at = case when flagged and (old.changed_at is null or not same) then clock_timestamp() else old.changed_at end,
      seen = case when flagged or v_result = 'ok' then v_seen else old.seen end,
      accepted = case when v_result = 'ok' and old.changed_at is null then v_seen else old.accepted end,
      accepted_at = case when v_result = 'ok' and old.changed_at is null then now() else old.accepted_at end
    where source_id = old.source_id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

create function public.manual_confirm(p_source_id text, p_changed_at timestamptz, p_by text, p_outcome text, p_note text)
returns text language plpgsql set search_path = ''
as $$
declare
  old public.manual_sources;
begin
  select * into old from public.manual_sources where source_id = p_source_id for update;
  if not found then
    return 'not_found';
  end if;
  if old.changed_at is distinct from p_changed_at then
    return 'stale';
  end if;
  insert into public.manual_confirmations (source_id, changed_at, confirmed_by, outcome, note)
  values (p_source_id, old.changed_at, p_by, p_outcome, p_note);
  update public.manual_sources set changed_at = null, accepted = seen, accepted_at = now(),
    confirmed_at = now(), confirmed_by = p_by, outcome = p_outcome, note = p_note
  where source_id = p_source_id;
  return 'ok';
end;
$$;

do $$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname like 'manual\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;

commit;
