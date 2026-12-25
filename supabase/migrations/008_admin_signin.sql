-- 008_admin_signin.sql
-- Owner sign-in with passkeys: people, their phones, sessions, one-time codes,
-- rate limits and the audit log. Threat model: docs/security.md.
--
-- Security posture:
--   * RLS is on with no policies and no grants to anon/authenticated: only the
--     server (service_role) gets in, with the least each table needs. A public
--     key, an owner or an expiry can be written once and never changed.
--   * Session keys, browser marks and one-time codes are stored only as hashes.
--   * The database, not the caller, sets created_at and caps every lifetime, so
--     a setup code cannot be made to last.
--   * A code or challenge is used up by one conditional UPDATE (used_at is null),
--     so two servers can never both accept it.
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

-- One WebAuthn ceremony, tied to the browser that asked by a cookie's hash.
create table public.admin_challenges (
  browser_hash text primary key check (browser_hash ~ '^[0-9a-f]{64}$'),
  purpose      text not null check (purpose in ('sign_in', 'fresh', 'enrol')),
  challenge    text not null check (length(challenge) between 32 and 200),
  session_id   uuid references public.admin_sessions (id) on delete cascade,
  code_id      uuid references public.admin_codes (id) on delete cascade,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  used_at      timestamptz,
  check ((purpose = 'fresh') = (session_id is not null)),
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

do $$
declare t text;
begin
  foreach t in array array['admin_people', 'admin_passkeys', 'admin_sessions', 'admin_codes', 'admin_challenges', 'admin_limits', 'admin_audit'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    if t <> 'admin_limits' then
      execute format('grant select, insert on public.%I to service_role', t);
      execute format('create trigger %I before insert on public.%I for each row execute function public.admin_stamp()', t || '_stamp', t);
    end if;
  end loop;
end $$;

grant update (name, removed_at)                                          on public.admin_people     to service_role;
grant update (counter, synced, last_used_at, revoked_at)                 on public.admin_passkeys   to service_role;
grant update (last_seen_at, fresh_at, idle_expires_at, revoked_at)       on public.admin_sessions   to service_role;
grant update (used_at, revoked_at)                                       on public.admin_codes      to service_role;
grant update (used_at)                                                   on public.admin_challenges to service_role;

revoke all on function public.admin_stamp(), public.admin_limit(text, integer, integer), public.admin_tidy() from public, anon, authenticated, service_role;
grant execute on function public.admin_limit(text, integer, integer), public.admin_tidy() to service_role;

commit;
