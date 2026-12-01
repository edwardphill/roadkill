-- Part 2: forum-style comments on each report, plus rate limits now that
-- people post with just a name (Supabase anonymous sign-in, no password).
-- Run after schema.sql. Safe to run on a database that already has schema.sql.

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports on delete cascade,
  author_id uuid default auth.uid() references auth.users on delete set null,
  author_name text not null check (length(author_name) between 1 and 30),
  body text not null check (length(body) between 2 and 2000),
  created_at timestamptz not null default now(),
  -- Set when the author removes it, or when three different people flag it.
  hidden boolean not null default false
);
create index if not exists comments_report_idx on public.comments (report_id, created_at);

create table if not exists public.comment_flags (
  comment_id uuid not null references public.comments on delete cascade,
  flagger_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, flagger_id)
);

alter table public.comments enable row level security;
alter table public.comment_flags enable row level security;

drop policy if exists "visible comments are public" on public.comments;
create policy "visible comments are public" on public.comments for select using (not hidden);
drop policy if exists "people with a name post comments" on public.comments;
create policy "people with a name post comments" on public.comments for insert to authenticated
  with check (author_id = auth.uid() and hidden = false);
-- No direct access to flags; flag_comment() below writes them.

create or replace view public.comment_counts with (security_invoker = true) as
  select report_id, count(*)::int as n from public.comments where not hidden group by report_id;
grant select on public.comment_counts to anon, authenticated;

-- Spam limits: a comment every 10 seconds and 40 an hour per person, at most
-- three links, and the same text twice in a row is refused.
create or replace function public.comment_limits() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from regexp_matches(new.body, 'https?://', 'gi')) > 3 then
    raise exception 'At most three links in a post.';
  end if;
  if exists (select 1 from public.comments where author_id = new.author_id and created_at > now() - interval '10 seconds') then
    raise exception 'Slow down a little: one post every 10 seconds.';
  end if;
  if (select count(*) from public.comments where author_id = new.author_id and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'That''s a lot of posts for one hour. Try again later.';
  end if;
  if exists (select 1 from public.comments where author_id = new.author_id and report_id = new.report_id and body = new.body) then
    raise exception 'You already posted that.';
  end if;
  return new;
end $$;
drop trigger if exists comment_limits on public.comments;
create trigger comment_limits before insert on public.comments for each row execute function public.comment_limits();

-- 30 reports an hour per person is far more than any real drive.
create or replace function public.report_limits() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.reports where reporter_id = new.reporter_id and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'That''s a lot of reports for one hour. Try again later.';
  end if;
  return new;
end $$;
drop trigger if exists report_limits on public.reports;
create trigger report_limits before insert on public.reports for each row execute function public.report_limits();

create or replace function public.remove_comment(p_comment_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.comments set hidden = true where id = p_comment_id and author_id = auth.uid();
  if not found then raise exception 'You can only remove your own posts.'; end if;
end $$;

-- Returns true when this flag was the third and the post is now hidden.
create or replace function public.flag_comment(p_comment_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'Add a name first.'; end if;
  insert into public.comment_flags (comment_id, flagger_id) values (p_comment_id, auth.uid()) on conflict do nothing;
  select count(*) into n from public.comment_flags where comment_id = p_comment_id;
  if n >= 3 then
    update public.comments set hidden = true where id = p_comment_id;
    return true;
  end if;
  return false;
end $$;

revoke execute on function public.remove_comment, public.flag_comment from public, anon;
grant execute on function public.remove_comment, public.flag_comment to authenticated;
revoke execute on function public.comment_limits, public.report_limits from public, anon, authenticated;
