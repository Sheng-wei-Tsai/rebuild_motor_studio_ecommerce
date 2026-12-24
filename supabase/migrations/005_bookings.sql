-- 005_bookings.sql
-- Online booking requests (docs/service-privacy.md).
--
--   * RLS is on with no policies and no grants: anon/authenticated can do nothing.
--     Only the server (service_role) calls the functions below.
--   * The customer's link key is never stored, only its SHA-256.
--   * Counting places and writing happen in one transaction under a per-slot
--     lock, so the last place cannot be sold twice.
--   * Lock order is always booking row, then slot. booking_create takes only the slot.
--   * The number of places and the retention days are owner decisions passed in
--     by the server; there are deliberately no defaults here.

begin;

create table public.bookings (
  id              uuid primary key default gen_random_uuid(),
  token_hash      text unique check (token_hash ~ '^[0-9a-f]{64}$'),
  rev             integer not null default 1, -- +1 on every customer change
  notified_rev    integer not null default 0, -- last rev the shop was told about
  status          text not null default 'pending'
                  check (status in ('pending', 'confirmed', 'reschedule_requested', 'cancelled', 'completed', 'no_show')),
  slot_date       date not null, -- Asia/Taipei
  slot_time       text not null check (slot_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  service_id      text not null check (length(service_id) <= 40),
  brand_id        text not null check (length(brand_id) <= 40),
  -- Personal or free text. booking_purge() empties these and token_hash.
  model           text not null check (length(model) <= 80),
  note            text not null check (length(note) <= 400),
  name            text not null check (length(name) <= 60),
  phone           text not null check (length(phone) <= 24),
  consent_version text not null,
  consented_at    timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  confirmed_at    timestamptz,
  closed_at       timestamptz,
  purged_at       timestamptz
);

create index bookings_slot_idx on public.bookings (slot_date, slot_time);

alter table public.bookings enable row level security;
revoke all on public.bookings from public, anon, authenticated, service_role;
grant select, insert, update on public.bookings to service_role;

-- What a customer or a LINE message may see. No contact details.
create function public.booking_public(b public.bookings)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object('id', b.id, 'rev', b.rev, 'status', b.status,
    'date', to_char(b.slot_date, 'YYYY-MM-DD'), 'time', b.slot_time, 'serviceId', b.service_id, 'brandId', b.brand_id);
$$;

create function public.booking_starts_at(b public.bookings)
returns timestamptz language sql stable set search_path = ''
as $$
  select (b.slot_date + b.slot_time::time) at time zone 'Asia/Taipei';
$$;

-- Holds the slot until the transaction ends, then says whether a place is left.
create function public.booking_claim_slot(p_date date, p_time text, p_capacity integer)
returns boolean language plpgsql set search_path = ''
as $$
begin
  if p_capacity is null or p_capacity < 1 then
    raise exception 'capacity must be decided by the shop';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('booking:' || p_date::text || ' ' || p_time, 0));
  return (select count(*) < p_capacity from public.bookings
          where slot_date = p_date and slot_time = p_time and status not in ('cancelled', 'reschedule_requested'));
end;
$$;

create function public.booking_create(
  p_token_hash text, p_date date, p_time text, p_service_id text, p_brand_id text, p_model text,
  p_note text, p_name text, p_phone text, p_consent_version text, p_capacity integer)
returns jsonb language plpgsql set search_path = ''
as $$
declare
  b public.bookings;
  free boolean;
begin
  if p_token_hash is null then
    raise exception 'token hash required';
  end if;
  free := public.booking_claim_slot(p_date, p_time, p_capacity);
  -- After the lock: a repeated form may have taken this very place.
  select * into b from public.bookings where token_hash = p_token_hash;
  if found then
    return jsonb_build_object('result', 'duplicate', 'booking', public.booking_public(b));
  end if;
  if not free then
    return jsonb_build_object('result', 'full');
  end if;
  insert into public.bookings (token_hash, slot_date, slot_time, service_id, brand_id, model, note, name, phone, consent_version)
  values (p_token_hash, p_date, p_time, p_service_id, p_brand_id, p_model, p_note, p_name, p_phone, p_consent_version)
  on conflict (token_hash) do nothing
  returning * into b;
  if found then
    return jsonb_build_object('result', 'created', 'booking', public.booking_public(b));
  end if;
  -- The same form raced itself on two different slots.
  select * into b from public.bookings where token_hash = p_token_hash;
  return jsonb_build_object('result', 'duplicate', 'booking', public.booking_public(b));
end;
$$;

create function public.booking_load(p_from date, p_to date)
returns jsonb language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('date', to_char(s.slot_date, 'YYYY-MM-DD'), 'time', s.slot_time, 'held', s.held)), '[]'::jsonb)
  from (select slot_date, slot_time, count(*) as held from public.bookings
        where slot_date between p_from and p_to and status not in ('cancelled', 'reschedule_requested')
        group by slot_date, slot_time) s;
$$;

-- The link works until 7 days after the appointment date (LINK_DAYS in store.ts).
create function public.booking_view(p_token_hash text)
returns jsonb language sql stable set search_path = ''
as $$
  select public.booking_public(b) from public.bookings b
  where b.token_hash = p_token_hash and b.slot_date >= (now() at time zone 'Asia/Taipei')::date - 7;
$$;

-- Ended, or its time has started (unless the shop asked for a new time).
create function public.booking_locked(b public.bookings)
returns boolean language sql stable set search_path = ''
as $$
  select b.status not in ('pending', 'confirmed', 'reschedule_requested')
    or (b.status <> 'reschedule_requested' and public.booking_starts_at(b) <= now());
$$;

create function public.booking_reschedule(p_token_hash text, p_rev integer, p_date date, p_time text, p_capacity integer)
returns jsonb language plpgsql set search_path = ''
as $$
declare
  b public.bookings;
  outcome text;
begin
  select * into b from public.bookings
  where token_hash = p_token_hash and slot_date >= (now() at time zone 'Asia/Taipei')::date - 7 for update;
  if not found then
    return jsonb_build_object('result', 'not_found');
  end if;
  if public.booking_locked(b) then
    outcome := 'closed';
  elsif b.rev <> p_rev then
    outcome := case when b.slot_date = p_date and b.slot_time = p_time then 'unchanged' else 'stale' end;
  elsif b.slot_date = p_date and b.slot_time = p_time then
    outcome := 'same_slot';
  elsif not public.booking_claim_slot(p_date, p_time, p_capacity) then
    outcome := 'full';
  else
    update public.bookings set slot_date = p_date, slot_time = p_time, status = 'pending', rev = rev + 1
    where id = b.id returning * into b;
    outcome := 'ok';
  end if;
  return jsonb_build_object('result', outcome, 'booking', public.booking_public(b));
end;
$$;

create function public.booking_cancel(p_token_hash text)
returns jsonb language plpgsql set search_path = ''
as $$
declare
  b public.bookings;
  outcome text;
begin
  select * into b from public.bookings
  where token_hash = p_token_hash and slot_date >= (now() at time zone 'Asia/Taipei')::date - 7 for update;
  if not found then
    return jsonb_build_object('result', 'not_found');
  end if;
  if b.status = 'cancelled' then
    outcome := 'unchanged';
  elsif public.booking_locked(b) then
    outcome := 'closed';
  else
    update public.bookings set status = 'cancelled', rev = rev + 1, closed_at = now() where id = b.id returning * into b;
    outcome := 'ok';
  end if;
  return jsonb_build_object('result', outcome, 'booking', public.booking_public(b));
end;
$$;

-- Same transitions as OWNER_ACTIONS in store.ts.
create function public.booking_owner_act(p_id uuid, p_rev integer, p_action text)
returns jsonb language plpgsql set search_path = ''
as $$
declare
  b public.bookings;
  target text;
  allowed text[];
begin
  select * into b from public.bookings where id = p_id and purged_at is null for update;
  if not found then
    return jsonb_build_object('result', 'not_found');
  end if;
  if b.rev <> p_rev then
    return jsonb_build_object('result', 'stale', 'booking', public.booking_public(b));
  end if;
  case p_action
    when 'confirm' then target := 'confirmed'; allowed := array['pending'];
    when 'request_reschedule' then target := 'reschedule_requested'; allowed := array['pending', 'confirmed'];
    when 'complete' then target := 'completed'; allowed := array['confirmed'];
    when 'no_show' then target := 'no_show'; allowed := array['confirmed'];
    when 'cancel' then target := 'cancelled'; allowed := array['pending', 'confirmed', 'reschedule_requested'];
    when 'ack' then target := b.status; allowed := array[]::text[];
    else raise exception 'unknown booking action';
  end case;
  if b.status = target then
    update public.bookings set notified_rev = rev where id = b.id;
    return jsonb_build_object('result', 'unchanged', 'booking', public.booking_public(b));
  end if;
  if not b.status = any (allowed) then
    return jsonb_build_object('result', 'closed', 'booking', public.booking_public(b));
  end if;
  update public.bookings set
    status = target,
    notified_rev = rev, -- the shop has clearly seen it
    confirmed_at = case when target = 'confirmed' then now() else confirmed_at end,
    closed_at = case when target in ('completed', 'no_show', 'cancelled') then now() end
  where id = b.id returning * into b;
  return jsonb_build_object('result', 'ok', 'booking', public.booking_public(b));
end;
$$;

create function public.booking_mark_notified(p_id uuid, p_rev integer)
returns boolean language plpgsql set search_path = ''
as $$
begin
  update public.bookings set notified_rev = p_rev where id = p_id and rev = p_rev;
  return found;
end;
$$;

-- Open bookings first. Contact details: owner console only.
create function public.booking_admin_list()
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'bookings', coalesce((
      select jsonb_agg(x.item order by x.n) from (
        select row_number() over (order by b.closed_at is null desc, b.slot_date, b.slot_time, b.created_at) as n,
          public.booking_public(b) || jsonb_build_object('notified', b.notified_rev = b.rev, 'model', b.model, 'note', b.note,
            'name', b.name, 'phone', b.phone, 'createdAt', b.created_at) as item
        from public.bookings b where b.purged_at is null) x), '[]'::jsonb),
    'week', (
      select jsonb_build_object(
        'received', count(*) filter (where created_at > now() - interval '7 days'),
        'confirmed', count(*) filter (where confirmed_at > now() - interval '7 days'),
        'completed', count(*) filter (where status = 'completed' and closed_at > now() - interval '7 days'))
      from public.bookings));
$$;

-- Counted from the day it was closed, or from the appointment if nobody closed it.
create function public.booking_purge(p_days integer)
returns integer language plpgsql set search_path = ''
as $$
declare
  n integer;
begin
  if p_days is null or p_days < 1 then
    raise exception 'retention must be decided by the shop';
  end if;
  update public.bookings b
  set token_hash = null, name = '', phone = '', model = '', note = '', purged_at = now()
  where b.purged_at is null and coalesce(b.closed_at, public.booking_starts_at(b)) < now() - make_interval(days => p_days);
  get diagnostics n = row_count;
  return n;
end;
$$;

do $$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname like 'booking\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;

commit;
