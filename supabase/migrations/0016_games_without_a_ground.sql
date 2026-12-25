-- Lets a game be listed before anyone knows where it is. Until now every fixture had to have a venue with a position on
-- the map, so a game whose league gave no ground, or a ground we could not place yet, was left out of the app.
--
--   venue_id       may now be empty: the game is listed but has no pin, distance or directions.
--   ground_name    what the source calls the ground, when it names one we cannot place yet.
--   ground_county  the county the source says the game belongs to, when it says one.
-- When a game has a venue, the venue is what counts and the two new columns are ignored.
--
-- The two public functions that read a fixture's venue are changed to work without one. Nothing else about them changes.
--
-- Run once in the Supabase SQL Editor. Safe to re-run, and safe before or after the matching code is live: older copies
-- of the app skip a game without a venue.

alter table public.fixtures alter column venue_id drop not null;
alter table public.fixtures add column if not exists ground_name text;
alter table public.fixtures add column if not exists ground_county text;

create or replace function public.count_action(p_fixture uuid, p_action text, p_channel text default 'app')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  f record;
begin
  if p_action not in ('view', 'directions', 'ticket', 'share') or p_channel not in ('app', 'web') then
    return;
  end if;
  -- Only approved fixtures can be counted, so random ids cannot fill the table.
  select fx.sport_id, fx.competition, coalesce(v.county, fx.ground_county) as county, fx.home_team, fx.away_team, fx.title
    into f
    from public.fixtures fx left join public.venues v on v.id = fx.venue_id
   where fx.id = p_fixture and fx.approval = 'approved';
  if not found then
    return;
  end if;
  insert into public.fixture_counts as c
    (fixture_id, day, action, channel, count, sport_id, competition, county, home_team, away_team, title)
  values
    (p_fixture, (now() at time zone 'Europe/Dublin')::date, p_action, p_channel, 1,
     f.sport_id, f.competition, f.county, f.home_team, f.away_team, f.title)
  on conflict (fixture_id, day, action, channel) do update set count = c.count + 1;
end;
$$;

revoke all on function public.count_action(uuid, text, text) from public;
grant execute on function public.count_action(uuid, text, text) to anon, authenticated;

create or replace function public.report_fixture(p_fixture uuid, p_problem text, p_note text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  f record;
  recent integer;
  clean_note text := nullif(btrim(left(coalesce(p_note, ''), 300)), '');
begin
  if p_problem not in ('time', 'ground', 'off', 'teams', 'tickets', 'other') then
    return false;
  end if;
  select fx.home_team, fx.away_team, fx.title, fx.competition, fx.starts_at, fx.source, fx.source_url,
         coalesce(v.name, fx.ground_name) as venue, coalesce(v.county, fx.ground_county) as county
    into f
    from public.fixtures fx left join public.venues v on v.id = fx.venue_id
   where fx.id = p_fixture and fx.approval = 'approved';
  if not found then
    return false;
  end if;
  -- A flood guard: 20 reports a day on one fixture is more than enough to know it is wrong.
  select count(*) into recent from public.fixture_reports
   where fixture_id = p_fixture and created_at > now() - interval '1 day';
  if recent >= 20 then
    return true;
  end if;
  -- And 500 a day across every fixture, far more than one person can read.
  select count(*) into recent from public.fixture_reports
   where created_at > now() - interval '1 day';
  if recent >= 500 then
    return true;
  end if;
  insert into public.fixture_reports
    (fixture_id, problem, note, fixture_title, competition, county, venue, starts_at, source, source_url)
  values
    (p_fixture, p_problem, clean_note,
     coalesce(f.home_team || ' v ' || f.away_team, f.title), f.competition, f.county, f.venue, f.starts_at,
     f.source, f.source_url);
  return true;
end;
$$;

revoke all on function public.report_fixture(uuid, text, text) from public;
grant execute on function public.report_fixture(uuid, text, text) to anon, authenticated;

-- The website's API learns of the new columns straight away.
notify pgrst, 'reload schema';
