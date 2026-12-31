-- Phase 2: confirming finished goals.

alter table public.goals add column confirmed_at timestamptz;

create table public.confirmations (
  id          bigint generated always as identity primary key,
  goal_id     bigint not null references public.goals (id) on delete cascade,
  token_hash  text not null unique,             -- hash of the single-use link
  note        text check (char_length(note) between 1 and 280),
  url         text check (url ~ '^https://' and char_length(url) <= 500),
  confirmed   boolean,                          -- null until answered
  answered_at timestamptz,
  created_at  timestamptz not null default now(),
  check ((confirmed is null) = (answered_at is null))
);
-- One open link per goal.
create unique index confirmations_open_idx on public.confirmations (goal_id) where confirmed is null;
create index confirmations_goal_idx on public.confirmations (goal_id);

alter table public.confirmations enable row level security;

-- Voting also stops once a goal is done, when the answer is no longer a guess.
create or replace function public.check_vote() returns trigger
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
  if g.confirmed_at is not null or now() >= public.reveal_at() then
    raise exception 'voting_closed';
  end if;
  if exists (select 1 from public.goal_owners
             where goal_id = new.goal_id and visitor_hash = new.visitor_hash) then
    raise exception 'own_goal';
  end if;
  return new;
end $$;

create or replace function public.open_goals(p_visitor text) returns setof public.goals
language sql stable set search_path = '' as $$
  select g.* from public.goals g
  where g.status = 'live'
    and g.confirmed_at is null
    and now() < public.reveal_at()
    and not exists (select 1 from public.votes v
                    where v.goal_id = g.id and v.visitor_hash = p_visitor)
    and not exists (select 1 from public.reports r
                    where r.goal_id = g.id and r.visitor_hash = p_visitor)
    and not exists (select 1 from public.goal_owners o
                    where o.goal_id = g.id and o.visitor_hash = p_visitor)
$$;

-- Makes a new link. Any earlier unanswered one stops working.
create function public.request_confirmation(
  p_goal_id bigint, p_token_hash text, p_note text, p_url text
) returns void
language plpgsql set search_path = '' as $$
declare
  g public.goals;
begin
  select * into g from public.goals where id = p_goal_id for update;
  if not found or g.status <> 'live' then raise exception 'goal_unavailable'; end if;
  if g.confirmed_at is not null then raise exception 'already_done'; end if;
  delete from public.confirmations where goal_id = p_goal_id and confirmed is null;
  insert into public.confirmations (goal_id, token_hash, note, url)
    values (p_goal_id, p_token_hash, p_note, p_url);
end $$;

-- Answers a link exactly once. Owners can't answer their own.
create function public.answer_confirmation(
  p_token_hash text, p_visitor text, p_owner_hash text, p_confirmed boolean
) returns void
language plpgsql set search_path = '' as $$
declare
  c public.confirmations;
  g public.goals;
begin
  -- Lock the goal first, in the same order as request_confirmation.
  select g2.* into g from public.goals g2
    join public.confirmations c2 on c2.goal_id = g2.id
    where c2.token_hash = p_token_hash for update of g2;
  if not found then raise exception 'bad_link'; end if;
  select * into c from public.confirmations where token_hash = p_token_hash for update;
  if not found then raise exception 'bad_link'; end if;
  if c.confirmed is not null then raise exception 'link_used'; end if;
  if g.status <> 'live' then raise exception 'goal_unavailable'; end if;
  if g.manage_hash is not distinct from p_owner_hash or exists (
      select 1 from public.goal_owners where goal_id = g.id and visitor_hash = p_visitor) then
    raise exception 'own_confirmation';
  end if;
  update public.confirmations set confirmed = p_confirmed, answered_at = now() where id = c.id;
  if p_confirmed then
    update public.goals set confirmed_at = now() where id = g.id;
  end if;
end $$;

do $$
declare
  r text;
begin
  revoke execute on function public.request_confirmation, public.answer_confirmation from public;
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on public.confirmations from %I', r);
      execute format('revoke execute on function
        public.request_confirmation, public.answer_confirmation from %I', r);
    end if;
  end loop;
end $$;
