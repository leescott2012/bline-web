-- ── B-line: the trail market (which places are rising) ────────────────────
--
-- Counts how many different people showed interest in a place (opened it,
-- asked for directions, or saved it). Like crowd_density(), nothing here ever
-- returns who: only totals, and only once at least 3 different people count.
--
-- Run in the Supabase SQL editor for the bline project. Idempotent.

create table if not exists public.spot_activity (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  spot_id text not null check (length(spot_id) <= 100),
  kind    text not null check (kind in ('view', 'directions')),
  day     date not null default current_date,
  -- one row per person, place, action and day: reopening can't pump a place
  primary key (user_id, spot_id, kind, day)
);
create index if not exists spot_activity_day on public.spot_activity (day);

alter table public.spot_activity enable row level security;

-- Insert your own, today only. No select policy: nobody reads rows.
drop policy if exists "bline_auth_insert_spot_activity" on public.spot_activity;
create policy "bline_auth_insert_spot_activity"
  on public.spot_activity for insert to authenticated
  with check (auth.uid() = user_id and day = current_date);

-- For each place: people in the trailing 7 days, for each of the last 14 days.
-- Anything under 3 people is reported as 0.
create or replace function public.spot_market()
returns table (spot_id text, series int[])
language sql
stable
security definer
set search_path = public
as $$
  with events as (
    select a.spot_id, a.user_id, a.day from public.spot_activity a
    where a.day > current_date - 20
    union
    select f.spot_id, f.user_id, f.created_at::date from public.favorites f
    where f.created_at > current_date - 20
  ),
  daily as (
    select s.spot_id, d.ago, count(distinct e.user_id)::int as people
    from (select distinct e2.spot_id from events e2) s
    cross join generate_series(0, 13) as d(ago)
    left join events e
      on e.spot_id = s.spot_id
     and e.day between current_date - d.ago - 6 and current_date - d.ago
    group by s.spot_id, d.ago
  )
  select daily.spot_id,
         array_agg(case when daily.people >= 3 then daily.people else 0 end order by daily.ago desc)
  from daily
  group by daily.spot_id
  having max(daily.people) >= 3;
$$;

revoke all on function public.spot_market() from public;
grant execute on function public.spot_market() to authenticated;
