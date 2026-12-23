-- 003_marketing_events.sql
-- Anonymous marketing counters (docs/service-privacy.md).
--
-- One row is a daily total for a channel and an event. There is no visitor,
-- session, address, URL or free-text column, and the checks below reject any
-- value off the allowlists in src/lib/marketing/utm.ts.
--
-- RLS is on with no policies: anon/authenticated are denied. Only the server
-- (service_role) reads the table and calls the function.

create table if not exists public.marketing_channel_events (
  event_date date    not null, -- Asia/Taipei calendar date
  channel    text    not null
             check (channel in ('google_search', 'google_maps', 'ig', 'threads', 'line', 'direct')),
  event      text    not null
             check (event in ('booking_click', 'line_click', 'check_submit', 'review_link_click', 'guide_view')),
  count      integer not null default 0 check (count >= 0),
  primary key (event_date, channel, event)
);

alter table public.marketing_channel_events enable row level security;
revoke all on public.marketing_channel_events from public, anon, authenticated;
grant select, insert, update on public.marketing_channel_events to service_role;

-- Atomic +1, so simultaneous clicks are not lost.
create or replace function public.record_marketing_event(p_channel text, p_event text)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.marketing_channel_events as t (event_date, channel, event, count)
  values ((now() at time zone 'Asia/Taipei')::date, p_channel, p_event, 1)
  on conflict (event_date, channel, event) do update set count = t.count + 1;
$$;

revoke all on function public.record_marketing_event(text, text) from public, anon, authenticated;
grant execute on function public.record_marketing_event(text, text) to service_role;
