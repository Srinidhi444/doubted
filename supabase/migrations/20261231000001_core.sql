-- Phase 1: goals, votes, reports, rate limits.
--
-- Only the Next.js server talks to these tables, over a direct Postgres
-- connection. Row-level security is on with no policies, and API roles have no
-- grants, so the public Supabase anon key can neither read nor write anything.

create table public.goals (
  id                 bigint generated always as identity primary key,
  slug               text not null unique check (slug ~ '^[a-z0-9-]{8,40}$'),
  body               text not null check (char_length(body) between 3 and 100),
  first_name         text check (char_length(first_name) between 1 and 30),
  country            text not null check (country ~ '^[A-Z]{2}$'),
  manage_hash        text unique,               -- hash of the secret manage link
  is_example         boolean not null default false,
  status             text not null default 'live' check (status in ('live', 'hidden')),
  believe_count      integer not null default 0 check (believe_count >= 0),
  doubt_count        integer not null default 0 check (doubt_count >= 0),
  owner_votes        integer not null default 0, -- votes the owner cast since posting
  unlocked_at        timestamptz,
  reports_cleared_at timestamptz,               -- set when a review restores the goal
  created_at         timestamptz not null default now(),
  check (is_example or manage_hash is not null)
);

create index goals_queue_idx on public.goals (is_example, (believe_count + doubt_count))
  where status = 'live';

-- Every browser that has proved ownership, so none of them can vote on the goal.
create table public.goal_owners (
  goal_id      bigint not null references public.goals (id) on delete cascade,
  visitor_hash text not null,
  primary key (goal_id, visitor_hash)
);
create index goal_owners_visitor_idx on public.goal_owners (visitor_hash);

-- The primary key is what guarantees one vote per visitor per goal.
create table public.votes (
  goal_id      bigint not null references public.goals (id) on delete cascade,
  visitor_hash text not null,
  believes     boolean not null,
  created_at   timestamptz not null default now(),
  primary key (goal_id, visitor_hash)
);
create index votes_visitor_idx on public.votes (visitor_hash);

-- A report counts once per browser and once per network, so one person
-- clearing cookies cannot hide a goal alone.
create table public.reports (
  goal_id      bigint not null references public.goals (id) on delete cascade,
  visitor_hash text not null,
  ip_hash      text not null,
  created_at   timestamptz not null default now(),
  primary key (goal_id, visitor_hash),
  unique (goal_id, ip_hash)
);
create index reports_visitor_idx on public.reports (visitor_hash);

create table public.rate_limits (
  key          text primary key,                -- contains a keyed hash, never a raw IP
  window_start timestamptz not null,
  hits         integer not null
);
create index rate_limits_window_idx on public.rate_limits (window_start);

alter table public.goals       enable row level security;
alter table public.goal_owners enable row level security;
alter table public.votes       enable row level security;
alter table public.reports     enable row level security;
alter table public.rate_limits enable row level security;

-- Must match REVEAL_AT in lib/config.ts (a test checks this).
create function public.reveal_at() returns timestamptz
language sql stable set search_path = '' as
$$ select timestamptz '2027-12-31 00:00:00+00' $$;

---------------------------------------------------------------- voting rules

create function public.check_vote() returns trigger
language plpgsql set search_path = '' as $$
declare
  g public.goals;
begin
  -- Lock the voted goal and the voter's own goal in id order. Two owners voting
  -- on each other at the same moment would otherwise deadlock.
  perform 1 from public.goals
    where id = new.goal_id
       or id in (select goal_id from public.goal_owners where visitor_hash = new.visitor_hash)
    order by id for update;

  select * into g from public.goals where id = new.goal_id;
  if not found or g.status <> 'live' then raise exception 'goal_unavailable'; end if;
  if now() >= public.reveal_at() then raise exception 'voting_closed'; end if;
  if exists (select 1 from public.goal_owners
             where goal_id = new.goal_id and visitor_hash = new.visitor_hash) then
    raise exception 'own_goal';
  end if;
  return new;
end $$;

create trigger votes_check before insert on public.votes
  for each row execute function public.check_vote();

create function public.count_vote() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.goals set
    believe_count = believe_count + (case when new.believes then 1 else 0 end),
    doubt_count   = doubt_count   + (case when new.believes then 0 else 1 end)
  where id = new.goal_id;
  update public.goals set owner_votes = owner_votes + 1
  where id in (select goal_id from public.goal_owners where visitor_hash = new.visitor_hash);
  return null;
end $$;

create trigger votes_count after insert on public.votes
  for each row execute function public.count_vote();

---------------------------------------------------------------- reports

create function public.count_report() returns trigger
language plpgsql set search_path = '' as $$
declare
  cleared timestamptz;
begin
  -- The lock makes simultaneous reports count one after the other.
  select reports_cleared_at into cleared from public.goals where id = new.goal_id for update;
  if (select count(*) from public.reports
      where goal_id = new.goal_id and created_at > coalesce(cleared, '-infinity')) >= 3 then
    update public.goals set status = 'hidden' where id = new.goal_id;
  end if;
  return null;
end $$;

create trigger reports_count after insert on public.reports
  for each row execute function public.count_report();

-- Run by hand from the Supabase SQL editor after looking at a hidden goal:
--   select review_goal('the-slug', true);   -- restore it
--   select review_goal('the-slug', false);  -- remove it for good
create function public.review_goal(p_slug text, p_restore boolean) returns void
language plpgsql set search_path = '' as $$
begin
  if p_restore then
    update public.goals set status = 'live', reports_cleared_at = now() where slug = p_slug;
  else
    delete from public.goals where slug = p_slug;
  end if;
end $$;

---------------------------------------------------------------- operations

create function public.create_goal(
  p_slug text, p_body text, p_first_name text, p_country text,
  p_manage_hash text, p_visitor text
) returns void
language plpgsql set search_path = '' as $$
declare
  new_id bigint;
begin
  if now() >= public.reveal_at() then raise exception 'posting_closed'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_visitor, 0));
  if exists (select 1 from public.goal_owners where visitor_hash = p_visitor) then
    raise exception 'already_posted';
  end if;
  insert into public.goals (slug, body, first_name, country, manage_hash)
    values (p_slug, p_body, p_first_name, p_country, p_manage_hash)
    returning id into new_id;
  insert into public.goal_owners (goal_id, visitor_hash) values (new_id, p_visitor);
end $$;

-- Opening a manage link makes this browser an owner. If it voted on the goal
-- earlier, that vote is taken back.
create function public.claim_goal(p_manage_hash text, p_visitor text) returns text
language plpgsql set search_path = '' as $$
declare
  g public.goals;
  old_vote boolean;
begin
  select * into g from public.goals where manage_hash = p_manage_hash for update;
  if not found then return null; end if;
  delete from public.votes where goal_id = g.id and visitor_hash = p_visitor
    returning believes into old_vote;
  if found then
    update public.goals set
      believe_count = believe_count - (case when old_vote then 1 else 0 end),
      doubt_count   = doubt_count   - (case when old_vote then 0 else 1 end)
    where id = g.id;
  end if;
  insert into public.goal_owners (goal_id, visitor_hash) values (g.id, p_visitor)
    on conflict do nothing;
  return g.slug;
end $$;

-- Goals this visitor can still vote on.
create function public.open_goals(p_visitor text) returns setof public.goals
language sql stable set search_path = '' as $$
  select g.* from public.goals g
  where g.status = 'live'
    and now() < public.reveal_at()
    and not exists (select 1 from public.votes v
                    where v.goal_id = g.id and v.visitor_hash = p_visitor)
    and not exists (select 1 from public.reports r
                    where r.goal_id = g.id and r.visitor_hash = p_visitor)
    and not exists (select 1 from public.goal_owners o
                    where o.goal_id = g.id and o.visitor_hash = p_visitor)
$$;

-- Unlocks the owner's result after 5 votes, or when nothing is left to vote on.
create function public.refresh_unlock(p_goal_id bigint, p_visitor text) returns boolean
language plpgsql set search_path = '' as $$
begin
  update public.goals set unlocked_at = now()
  where id = p_goal_id and unlocked_at is null
    and (owner_votes >= 5 or not exists (select 1 from public.open_goals(p_visitor)));
  return (select unlocked_at is not null from public.goals where id = p_goal_id);
end $$;

-- Counts a hit and says whether it is still within the limit.
create function public.hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql set search_path = '' as $$
declare
  win timestamptz := to_timestamp(
    floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  n integer;
begin
  insert into public.rate_limits as r (key, window_start, hits) values (p_key, win, 1)
  on conflict (key) do update set
    hits = case when r.window_start = excluded.window_start then r.hits + 1 else 1 end,
    window_start = excluded.window_start
  returning hits into n;
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '2 days';
  end if;
  return n <= p_limit;
end $$;

---------------------------------------------------------------- lock down

-- Supabase grants API roles access to new objects in public by default.
do $$
declare
  r text;
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname in ('reveal_at', 'check_vote', 'count_vote', 'count_report',
               'review_goal', 'create_goal', 'claim_goal', 'open_goals',
               'refresh_unlock', 'hit_rate_limit') loop
    execute format('revoke execute on function %s from public', f);
  end loop;
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on public.goals, public.goal_owners, public.votes,
        public.reports, public.rate_limits from %I', r);
      for f in select p.oid::regprocedure from pg_proc p
               where p.pronamespace = 'public'::regnamespace
                 and p.proname in ('reveal_at', 'check_vote', 'count_vote', 'count_report',
                   'review_goal', 'create_goal', 'claim_goal', 'open_goals',
                   'refresh_unlock', 'hit_rate_limit') loop
        execute format('revoke execute on function %s from %I', f, r);
      end loop;
    end if;
  end loop;
end $$;
