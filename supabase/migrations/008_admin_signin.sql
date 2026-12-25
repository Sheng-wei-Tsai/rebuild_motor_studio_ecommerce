-- 008_admin_signin.sql
-- Owner sign-in with passkeys: people, their phones, sessions, one-time codes,
-- rate limits and the audit log. Threat model: docs/security.md.
--
-- Security posture:
--   * RLS is on with no policies and no grants to anon/authenticated: only the
--     server (service_role) gets in, with the least each table needs.
--   * People, phones and codes change only through admin_make_codes, admin_enrol
--     and admin_close. Those take turns (one lock) and look before they write, so
--     requests that arrive together cannot slip past each other. No role can turn a
--     disabled phone back on or open a used code again.
--   * Session keys, browser marks and one-time codes are stored only as hashes.
--   * The database, not the caller, sets created_at and caps every lifetime, so
--     a setup code cannot be made to last.
--   * A challenge is used up by one conditional UPDATE (used_at is null), so two
--     servers can never both accept it.
--   * admin_audit can be added to and read. Nobody but the database owner can
--     change it; admin_tidy() drops lines older than two years.

begin;

create table public.admin_people (
  id         uuid primary key,
  name       text not null check (length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  removed_at timestamptz
);

-- One row per passkey. `rp_id` is the domain it belongs to.
create table public.admin_passkeys (
  id            uuid primary key,
  person_id     uuid not null references public.admin_people (id),
  credential_id text not null unique check (credential_id ~ '^[A-Za-z0-9_-]+$' and length(credential_id) between 16 and 1400),
  public_key    text not null check (public_key ~ '^[A-Za-z0-9_-]+$' and length(public_key) between 40 and 8000),
  counter       bigint not null default 0 check (counter >= 0),
  transports    text[] not null default '{}',
  rp_id         text not null,
  synced        boolean not null default false,
  name          text not null check (length(name) between 1 and 40),
  added_by      text not null check (added_by in ('setup', 'invite', 'recovery')),
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz
);
create index admin_passkeys_person_idx on public.admin_passkeys (person_id);

create table public.admin_sessions (
  id              uuid primary key,
  token_hash      text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  person_id       uuid not null references public.admin_people (id),
  passkey_id      uuid not null references public.admin_passkeys (id),
  browser         text not null default '' check (length(browser) <= 40),
  created_at      timestamptz not null default now(),
  last_seen_at    timestamptz not null default now(),
  fresh_at        timestamptz not null default now(),
  idle_expires_at timestamptz not null,
  expires_at      timestamptz not null,
  revoked_at      timestamptz,
  -- 12 hours, and five minutes for clocks that differ.
  check (expires_at <= created_at + interval '12 hours 5 minutes')
);
create index admin_sessions_passkey_idx on public.admin_sessions (passkey_id);

-- setup: made by the command on the shop's computer. invite: made on a signed-in
-- phone. recovery: printed, so its hash is slow (scrypt) and salted; `locator` is
-- its first four characters. Each lets one phone enrol for one person, nothing else.
create table public.admin_codes (
  id         uuid primary key,
  kind       text not null check (kind in ('setup', 'invite', 'recovery')),
  person_id  uuid not null references public.admin_people (id),
  code_hash  text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  locator    text unique,
  salt       text,
  made_by    uuid references public.admin_passkeys (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at    timestamptz,
  revoked_at timestamptz,
  check ((kind = 'recovery') = (locator is not null and salt is not null)),
  check ((kind = 'setup') = (made_by is null)),
  check (kind = 'recovery' or expires_at <= created_at + interval '20 minutes')
);
create unique index admin_codes_hash_idx on public.admin_codes (code_hash) where kind <> 'recovery';

-- One WebAuthn ceremony, tied to the browser that asked by a cookie's hash. sign_in and
-- enrol open the two doors, fresh renews a session's five minutes, and change is good for
-- the one change to the list of phones whose hash is in act_hash.
create table public.admin_challenges (
  browser_hash text primary key check (browser_hash ~ '^[0-9a-f]{64}$'),
  purpose      text not null check (purpose in ('sign_in', 'fresh', 'change', 'enrol')),
  challenge    text not null check (length(challenge) between 32 and 200),
  session_id   uuid references public.admin_sessions (id) on delete cascade,
  code_id      uuid references public.admin_codes (id) on delete cascade,
  act_hash     text check (act_hash ~ '^[0-9a-f]{64}$'),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  used_at      timestamptz,
  check ((purpose in ('fresh', 'change')) = (session_id is not null)),
  check ((purpose = 'change') = (act_hash is not null)),
  check ((purpose = 'enrol') = (code_id is not null)),
  check (expires_at <= created_at + interval '10 minutes')
);

-- `key` is a keyed hash of an address or a session, never the address itself.
create table public.admin_limits (
  key        text primary key check (key ~ '^[a-z]+:[0-9a-f]{64}$'),
  started_at timestamptz not null,
  hits       integer not null
);

-- What happened, by which person and phone. Fixed words and internal ids only:
-- digits are refused so a phone number, plate or date cannot end up here.
create table public.admin_audit (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  event      text not null check (event ~ '^[a-z_.]{3,60}$'),
  person_id  uuid,
  passkey_id uuid,
  about      uuid
);
create index admin_audit_at_idx on public.admin_audit (at desc);

-- The clock is the database's own.
create function public.admin_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'admin_audit' then new.at := now(); else new.created_at := now(); end if;
  return new;
end $$;

-- Counts one try and says whether it is within p_max per p_seconds.
create function public.admin_limit(p_key text, p_max integer, p_seconds integer) returns boolean
language sql security definer set search_path = '' as $$
  insert into public.admin_limits as l (key, started_at, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    hits       = case when l.started_at <= now() - make_interval(secs => p_seconds) then 1 else least(l.hits, 1000000) + 1 end,
    started_at = case when l.started_at <= now() - make_interval(secs => p_seconds) then now() else l.started_at end
  returning hits <= p_max;
$$;

-- Runs at each sign-in. The ages are fixed here, so the caller cannot shorten them.
create function public.admin_tidy() returns void
language sql security definer set search_path = '' as $$
  delete from public.admin_challenges where expires_at < now() - interval '1 day';
  delete from public.admin_limits     where started_at < now() - interval '1 day';
  delete from public.admin_sessions   where expires_at < now() - interval '90 days';
  delete from public.admin_codes      where kind <> 'recovery' and expires_at < now() - interval '90 days';
  delete from public.admin_audit      where at < now() - interval '2 years';
$$;

-- ---------------------------------------------------------------------------
-- Changes to who may sign in. Each waits for the one before it to finish, and what it
-- reads after that is still true when it writes.
-- ---------------------------------------------------------------------------

-- Codes for one person, made by a phone that may still sign in, or by the setup command
-- (p_by null). p_name adds somebody new. A recovery sheet replaces the one before it, so
-- of two made at once only the later one works. False when phone or person is off the list.
create function public.admin_make_codes(p_kind text, p_by uuid, p_person uuid, p_name text, p_codes jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(8008);
  if p_by is not null and not exists (select 1 from public.admin_passkeys where id = p_by and revoked_at is null) then
    return false;
  end if;
  if p_name is not null then
    insert into public.admin_people (id, name) values (p_person, p_name);
  elsif not exists (select 1 from public.admin_people where id = p_person and removed_at is null) then
    return false;
  end if;
  if p_kind = 'recovery' then
    update public.admin_codes set revoked_at = now() where kind = 'recovery' and person_id = p_person and used_at is null and revoked_at is null;
  end if;
  insert into public.admin_codes (id, kind, person_id, code_hash, locator, salt, made_by, expires_at)
    select gen_random_uuid(), p_kind, p_person, c.hash, c.locator, c.salt, p_by,
      now() + case when p_kind = 'recovery' then interval '10 years' else interval '15 minutes' end
    from jsonb_to_recordset(p_codes) as c (hash text, locator text, salt text);
  return true;
end $$;

-- Uses a code up and adds the phone, with its line in the log. Null, and the code is not
-- spent, when the code, its person or the phone that made it is no longer good.
create function public.admin_enrol(p_code uuid, p_passkey jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c public.admin_codes;
  k public.admin_passkeys;
begin
  perform pg_advisory_xact_lock(8008);
  select * into c from public.admin_codes where id = p_code and used_at is null and revoked_at is null and expires_at > now();
  if c.id is null
    or not exists (select 1 from public.admin_people where id = c.person_id and removed_at is null)
    or (c.made_by is not null and not exists (select 1 from public.admin_passkeys where id = c.made_by and revoked_at is null))
    or exists (select 1 from public.admin_passkeys where credential_id = p_passkey->>'credential_id') then
    return null;
  end if;
  update public.admin_codes set used_at = now() where id = c.id;
  insert into public.admin_passkeys (id, person_id, credential_id, public_key, counter, transports, rp_id, synced, name, added_by)
    values (gen_random_uuid(), c.person_id, p_passkey->>'credential_id', p_passkey->>'public_key', (p_passkey->>'counter')::bigint,
      array(select jsonb_array_elements_text(p_passkey->'transports')), p_passkey->>'rp_id', (p_passkey->>'synced')::boolean, p_passkey->>'name', c.kind)
    returning * into k;
  insert into public.admin_audit (event, person_id, passkey_id, about) values ('passkey.added_by_' || c.kind, c.person_id, c.made_by, k.id);
  return to_jsonb(k);
end $$;

-- Turns off one phone (p_phone) or a person with all their phones (p_person), with the
-- sessions and codes that hang on them. p_by: the phone that asks. 'refused' when that one
-- was turned off itself, 'gone' when there is nothing to turn off, 'last' when nobody
-- could sign in at p_rp_id any more.
create function public.admin_close(p_by uuid, p_rp_id text, p_phone uuid, p_person uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  phones uuid[];
begin
  perform pg_advisory_xact_lock(8008);
  if not exists (select 1 from public.admin_passkeys where id = p_by and revoked_at is null) then
    return 'refused';
  end if;
  phones := array(select id from public.admin_passkeys where revoked_at is null and (id = p_phone or person_id = p_person));
  if (p_person is null and cardinality(phones) = 0)
    or (p_person is not null and not exists (select 1 from public.admin_people where id = p_person and removed_at is null)) then
    return 'gone';
  end if;
  if not exists (select 1 from public.admin_passkeys where revoked_at is null and rp_id = p_rp_id and id <> all (phones)) then
    return 'last';
  end if;
  update public.admin_people   set removed_at = now() where id = p_person;
  update public.admin_passkeys set revoked_at = now() where id = any (phones);
  update public.admin_sessions set revoked_at = now() where revoked_at is null and passkey_id = any (phones);
  update public.admin_codes    set revoked_at = now() where used_at is null and revoked_at is null and (made_by = any (phones) or person_id = p_person);
  return 'ok';
end $$;

-- ---------------------------------------------------------------------------
-- The posting page's one-time codes (post_links, 006)
-- ---------------------------------------------------------------------------

-- Uses up a link (p_link) or an 8-digit code (p_code). A wrong code counts against every
-- open one, and at p_max they are all thrown away. The count is one statement, so guesses
-- sent together are all counted; they take turns so that none fails on another's lock.
create function public.post_redeem(p_link text, p_code text, p_max integer) returns boolean
language plpgsql set search_path = '' as $$
begin
  if p_link is not null then
    update public.post_links set used_at = now() where link_hash = p_link and used_at is null and expires_at > now();
    return found;
  end if;
  perform pg_advisory_xact_lock(8009);
  update public.post_links set used_at = now() where code_hash = p_code and used_at is null and expires_at > now();
  if found then
    return true;
  end if;
  update public.post_links set misses = misses + 1, code_hash = case when misses + 1 < p_max then code_hash end
    where code_hash is not null and used_at is null and expires_at > now();
  return false;
end $$;

do $$
declare t text;
begin
  foreach t in array array['admin_people', 'admin_passkeys', 'admin_sessions', 'admin_codes', 'admin_challenges', 'admin_limits', 'admin_audit'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    if t <> 'admin_limits' then
      execute format('grant select on public.%I to service_role', t);
      execute format('create trigger %I before insert on public.%I for each row execute function public.admin_stamp()', t || '_stamp', t);
    end if;
  end loop;
end $$;

grant insert on public.admin_sessions, public.admin_challenges, public.admin_audit to service_role;
grant update (counter, synced, last_used_at)                             on public.admin_passkeys   to service_role;
grant update (last_seen_at, fresh_at, idle_expires_at, revoked_at)       on public.admin_sessions   to service_role;
grant update (used_at)                                                   on public.admin_challenges to service_role;

revoke all on sequence public.admin_audit_id_seq from public, anon, authenticated, service_role;

do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and (proname like 'admin\_%' or proname = 'post_redeem') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    if f <> 'public.admin_stamp()'::regprocedure then execute format('grant execute on function %s to service_role', f); end if;
  end loop;
end $$;

commit;
