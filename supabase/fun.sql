-- Stride games and leagues: weekly leagues, friend challenges and daily-challenge rankings.
-- Paste all of this into Supabase: SQL Editor → New query → Run. Safe to run again.
-- Run supabase/schema.sql first. The app works without this; these parts just stay unavailable until it's run.

-- ---------- leagues ----------
-- league: 0 Bronze, 1 Silver, 2 Gold, 3 Sapphire, 4 Diamond. lg_grp: the student's group of up to 20 in that league and
-- category. lg_res / lg_wk: what happened at the last weekly change ('up', 'down' or 'same') and the week it happened.
-- Students can read these through the leaderboard but never change them.
alter table public.profiles add column if not exists league integer not null default 0;
alter table public.profiles add column if not exists lg_grp integer not null default 0;
alter table public.profiles add column if not exists lg_res text;
alter table public.profiles add column if not exists lg_wk text;

create or replace view public.leaderboard as
  select id, nickname, xp, wk, wxp, category, league, lg_grp from public.profiles where nickname is not null;
revoke all on public.leaderboard from anon, authenticated;
grant select on public.leaderboard to authenticated;

-- Every Monday: in each group, the top fifth (at least 1, at most 5) of students who earned XP last week move up a
-- league, and the bottom fifth (at most 5) move down, along with anyone who earned nothing. Then everyone is put into
-- new groups of up to 20 in their league and category. Running it twice in the same week changes nothing.
create or replace function public.stride_league_week() returns void
language plpgsql security definer set search_path = public as $$
declare
  thiswk text := to_char(date_trunc('week', now() at time zone 'utc')::date, 'YYYY-MM-DD');
  lastwk text := to_char((date_trunc('week', now() at time zone 'utc') - interval '7 days')::date, 'YYYY-MM-DD');
begin
  with g as (
    select id, league, category, lg_grp, case when wk = lastwk then wxp else 0 end as x
    from profiles where nickname is not null and category is not null and coalesce(lg_wk, '') <> thiswk
  ), r as (
    select id, league, x,
      row_number() over (partition by category, league, lg_grp order by x desc, id) as rk,
      count(*) over (partition by category, league, lg_grp) as n
    from g
  ), m as (
    select id, league,
      case
        when league < 4 and x > 0 and rk <= greatest(1, least(5, n / 5)) then league + 1
        when league > 0 and (x = 0 or rk > n - least(5, n / 5)) then league - 1
        else league end as nl
    from r
  )
  update profiles p set league = m.nl, lg_wk = thiswk,
    lg_res = case when m.nl > m.league then 'up' when m.nl < m.league then 'down' else 'same' end
  from m where p.id = m.id;

  with z as (
    select id, (row_number() over (partition by category, league order by md5(id::text || thiswk)) - 1) / 20 as grp
    from profiles where nickname is not null and category is not null
  )
  update profiles p set lg_grp = z.grp from z where p.id = z.id and p.lg_grp is distinct from z.grp;
end; $$;
revoke execute on function public.stride_league_week() from public, anon, authenticated;

-- Needs pg_cron (supabase/reminders.sql turns it on). Mondays at 00:10 UTC.
create extension if not exists pg_cron;
select cron.unschedule('stride-leagues') where exists (select 1 from cron.job where jobname = 'stride-leagues');
select cron.schedule('stride-leagues', '10 0 * * 1', 'select public.stride_league_week()');

-- ---------- challenge a friend ----------
create table if not exists public.challenges (
  id text primary key,
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sid text not null,                 -- the course
  unit text not null,                -- the topic
  title text,
  items jsonb not null,              -- the questions: [{f: fact id, i: question number} or {pq: past/quiz question id}]
  created_at timestamptz not null default now(),
  constraint challenge_size check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 20)
);
alter table public.challenges enable row level security;
drop policy if exists "read challenges" on public.challenges;
create policy "read challenges" on public.challenges for select to authenticated using (true);
drop policy if exists "make own challenges" on public.challenges;
create policy "make own challenges" on public.challenges for insert to authenticated with check (owner = auth.uid());
revoke all on public.challenges from anon;
grant select, insert on public.challenges to authenticated;

create table if not exists public.challenge_scores (
  challenge_id text not null references public.challenges(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  score integer not null check (score >= 0 and score <= 20),
  total integer not null check (total between 1 and 20),
  ms integer not null check (ms >= 0),
  created_at timestamptz not null default now(),
  primary key (challenge_id, user_id)   -- one try each
);
alter table public.challenge_scores enable row level security;
drop policy if exists "read challenge scores" on public.challenge_scores;
create policy "read challenge scores" on public.challenge_scores for select to authenticated using (true);
drop policy if exists "add own challenge score" on public.challenge_scores;
create policy "add own challenge score" on public.challenge_scores for insert to authenticated with check (user_id = auth.uid());
revoke all on public.challenge_scores from anon;
grant select, insert on public.challenge_scores to authenticated;

-- ---------- daily challenge rankings ----------
create table if not exists public.daily_scores (
  day text not null,                 -- YYYY-MM-DD
  sid text not null,                 -- the course
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  score integer not null check (score >= 0 and score <= 20),
  total integer not null check (total between 1 and 20),
  ms integer not null check (ms >= 0),
  created_at timestamptz not null default now(),
  primary key (day, sid, user_id)    -- one try a day per course
);
alter table public.daily_scores enable row level security;
drop policy if exists "read daily scores" on public.daily_scores;
create policy "read daily scores" on public.daily_scores for select to authenticated using (true);
drop policy if exists "add own daily score" on public.daily_scores;
create policy "add own daily score" on public.daily_scores for insert to authenticated with check (user_id = auth.uid());
revoke all on public.daily_scores from anon;
grant select, insert on public.daily_scores to authenticated;
create index if not exists daily_scores_day on public.daily_scores (day, sid, score desc, ms);

-- To move everyone to their new leagues straight away (e.g. to try it): select public.stride_league_week();
-- To check the weekly job: select * from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'stride-leagues') order by start_time desc limit 5;
