-- Hidden names, and indexes for the browse page.
-- Goals posted before this may have no name. The app shows those as "Anonymous".

alter table public.goals add column hide_name boolean not null default false;

create index goals_newest_idx on public.goals (is_example, created_at desc, id desc)
  where status = 'live';
create index goals_most_voted_idx on public.goals
  (is_example, (believe_count + doubt_count) desc, id desc) where status = 'live';

drop function public.create_goal(text, text, text, text, text, text);

create function public.create_goal(
  p_slug text, p_body text, p_first_name text, p_hide_name boolean, p_country text,
  p_manage_hash text, p_visitor text
) returns void
language plpgsql set search_path = '' as $$
declare
  new_id bigint;
begin
  if now() >= public.reveal_at() then raise exception 'posting_closed'; end if;
  if p_first_name is null then raise exception 'bad_request'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_visitor, 0));
  if exists (select 1 from public.goal_owners where visitor_hash = p_visitor) then
    raise exception 'already_posted';
  end if;
  insert into public.goals (slug, body, first_name, hide_name, country, manage_hash)
    values (p_slug, p_body, p_first_name, p_hide_name, p_country, p_manage_hash)
    returning id into new_id;
  insert into public.goal_owners (goal_id, visitor_hash) values (new_id, p_visitor);
end $$;

do $$
declare
  r text;
begin
  revoke execute on function public.create_goal from public;
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke execute on function public.create_goal from %I', r);
    end if;
  end loop;
end $$;
