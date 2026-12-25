-- 010_booking_records.sql
-- Booking records are kept until the customer asks for them to be erased
-- (docs/service-privacy.md). Safe to run before or after the new code is live.
--
--   * booking_purge() is gone, so no old code, setting or schedule can erase anything.
--   * phone_key is the phone number in one spelling. It is what ties the visits of
--     one customer together; there is no separate customer table.
--   * Search, export, correct and erase are for the owner console only. As before, anon and
--     authenticated can read nothing and call nothing.

begin;

drop function public.booking_purge(integer);

-- "0900-000-000", "+886 900 000 000" and "886 (0)900000000" are one number. An
-- extension stays part of it: two people behind one switchboard are two customers.
create function public.booking_phone_key(p_phone text)
returns text language sql immutable parallel safe set search_path = ''
as $$
  select nullif(regexp_replace(regexp_replace(p_phone, '[^0-9]', '', 'g'), '^(00|002)?8860?(?=[0-9]{8,9}$)', '0'), '');
$$;

alter table public.bookings add column phone_key text generated always as (public.booking_phone_key(phone)) stored;
create index bookings_phone_key_idx on public.bookings (phone_key) where purged_at is null;

-- One visit with contact details. Owner console only.
create function public.booking_visit(b public.bookings)
returns jsonb language sql stable set search_path = ''
as $$
  select public.booking_public(b) || jsonb_build_object('notified', b.notified_rev = b.rev, 'model', b.model, 'note', b.note,
    'name', b.name, 'phone', b.phone, 'createdAt', b.created_at, 'confirmedAt', b.confirmed_at, 'closedAt', b.closed_at,
    'consentVersion', b.consent_version, 'consentedAt', b.consented_at);
$$;

-- The working list: what is open, what nobody was told about, and the last 30 days.
-- Older visits are found by searching.
create or replace function public.booking_admin_list()
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'bookings', coalesce((
      select jsonb_agg(public.booking_visit(b) order by b.closed_at is null desc, b.slot_date, b.slot_time, b.created_at)
      from public.bookings b
      where b.purged_at is null and (b.closed_at is null or b.closed_at > now() - interval '30 days' or b.notified_rev <> b.rev)), '[]'::jsonb),
    'week', (
      select jsonb_build_object(
        'received', count(*) filter (where created_at > now() - interval '7 days'),
        'confirmed', count(*) filter (where confirmed_at > now() - interval '7 days'),
        'completed', count(*) filter (where status = 'completed' and closed_at > now() - interval '7 days'))
      from public.bookings));
$$;

-- p_word: {"text": lower case, "brands": [brand ids the word names]}, made in store.ts.
-- strpos, not LIKE: "%" and "_" are ordinary characters here.
create function public.booking_matches(b public.bookings, p_word jsonb)
returns boolean language sql stable set search_path = ''
as $$
  select strpos(lower(b.name), w.text) > 0
    or strpos(lower(b.model), w.text) > 0
    or (p_word->'brands') ? b.brand_id
    or regexp_replace(w.text, '^hfd-?', '') = left(b.id::text, 6)
    or (w.text ~ '^[0-9+()#-]+$' and length(w.phone) >= 3 and strpos(b.phone_key, w.phone) > 0)
  from (select p_word->>'text' as text, public.booking_phone_key(p_word->>'text') as phone) w;
$$;

create function public.booking_visits(p_phone_key text)
returns jsonb language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(public.booking_visit(b) order by b.slot_date desc, b.slot_time desc, b.created_at desc), '[]'::jsonb)
  from public.bookings b where b.phone_key = p_phone_key and b.purged_at is null;
$$;

-- Customers with a visit that fits every word, each with all their visits. One more
-- than the page shows (SEARCH_LIMIT in store.ts), so it can say there are others.
create function public.booking_search(p_words jsonb)
returns jsonb language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(public.booking_visits(h.phone_key) order by h.latest desc, h.phone_key), '[]'::jsonb)
  from (
    select b.phone_key, max(b.created_at) as latest from public.bookings b
    where b.purged_at is null and jsonb_array_length(p_words) > 0
      and not exists (select 1 from jsonb_array_elements(p_words) w where not coalesce(public.booking_matches(b, w), false))
    group by b.phone_key order by 2 desc, 1 limit 21) h;
$$;

-- Every visit of the customer this booking belongs to.
create function public.booking_customer(p_id uuid)
returns jsonb language sql stable set search_path = ''
as $$
  select public.booking_visits((select phone_key from public.bookings where id = p_id and purged_at is null));
$$;

-- Erases one customer, on request. p_visits is how many visits the shop was looking
-- at: if that has changed, nothing is erased and they look again. Open bookings are
-- cancelled, which gives their place back. What stays is a day, a time, a service, a
-- brand and an outcome.
create function public.booking_erase(p_id uuid, p_visits integer)
returns jsonb language plpgsql set search_path = ''
as $$
declare
  key text;
  ids uuid[];
begin
  select phone_key into key from public.bookings where id = p_id and purged_at is null;
  if key is null then
    return jsonb_build_object('result', 'not_found');
  end if;
  select array_agg(s.id) into ids from (
    select id from public.bookings where phone_key = key and purged_at is null order by id for update) s;
  if coalesce(cardinality(ids), 0) is distinct from p_visits then
    return jsonb_build_object('result', 'changed');
  end if;
  update public.bookings
  set token_hash = null, name = '', phone = '', model = '', note = '', purged_at = now(), rev = rev + 1,
    closed_at = coalesce(closed_at, now()),
    status = case when status in ('pending', 'confirmed', 'reschedule_requested') then 'cancelled' else status end
  where id = any (ids);
  return jsonb_build_object('result', 'ok', 'erased', cardinality(ids));
end;
$$;

-- Corrects the name and phone on all visits of one customer. p_visits as in
-- booking_erase. If the new number already belongs to another customer the two would
-- become one, which cannot be undone, so the answer is 'joins' with who that is and
-- nothing changes until p_join says how many of their visits the shop has agreed to.
-- rev stays: it counts what the customer changed, and buttons in LINE depend on it.
-- Lock order: phone numbers (sorted), then rows. Two corrections to one number wait
-- for each other, so the second always sees the first.
create function public.booking_correct_customer(p_id uuid, p_visits integer, p_name text, p_phone text, p_join integer)
returns jsonb language plpgsql set search_path = ''
as $$
declare
  key text;
  new_key text := public.booking_phone_key(p_phone);
  ids uuid[];
  others integer;
  names jsonb;
begin
  select phone_key into key from public.bookings where id = p_id and purged_at is null;
  if key is null then
    return jsonb_build_object('result', 'not_found');
  end if;
  if new_key is null or p_name = '' then
    raise exception 'a customer needs a name and a phone';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('booking-phone:' || least(key, new_key), 0));
  perform pg_advisory_xact_lock(hashtextextended('booking-phone:' || greatest(key, new_key), 0));
  select array_agg(s.id) into ids from (
    select id from public.bookings where phone_key = key and purged_at is null order by id for update) s;
  if coalesce(cardinality(ids), 0) is distinct from p_visits then
    return jsonb_build_object('result', 'changed');
  end if;
  if new_key <> key then
    select count(*), jsonb_agg(distinct name) into others, names
    from public.bookings where phone_key = new_key and purged_at is null;
    if others > 0 and p_join is distinct from others then
      return jsonb_build_object('result', 'joins', 'others', others, 'names', names);
    end if;
  end if;
  update public.bookings set name = p_name, phone = p_phone where id = any (ids);
  return jsonb_build_object('result', 'ok');
end;
$$;

-- Corrects the bike and note of a single visit.
create function public.booking_correct_visit(p_id uuid, p_visits integer, p_model text, p_note text)
returns jsonb language plpgsql set search_path = ''
as $$
declare
  key text;
  ids uuid[];
begin
  select phone_key into key from public.bookings where id = p_id and purged_at is null;
  if key is null then
    return jsonb_build_object('result', 'not_found');
  end if;
  select array_agg(s.id) into ids from (
    select id from public.bookings where phone_key = key and purged_at is null order by id for update) s;
  if coalesce(cardinality(ids), 0) is distinct from p_visits then
    return jsonb_build_object('result', 'changed');
  end if;
  update public.bookings set model = p_model, note = p_note where id = p_id;
  return jsonb_build_object('result', 'ok');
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
