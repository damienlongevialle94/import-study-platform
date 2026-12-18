-- Access by shared code (same model as the Europe Snacks BFP platform).
-- People type their name and the access code: Supabase opens an anonymous
-- session, and join_platform() checks the code inside the database before
-- the person is added to public.members. Nobody needs a Supabase account.
-- Run once after schema.sql. Then set the code with set_access_code() (see bottom).

create extension if not exists pgcrypto with schema extensions;

-- The code is stored only as a bcrypt hash; no one can read it back.
create table if not exists public.access_code (
  id          integer primary key check (id = 1),
  code_hash   text not null,
  updated_at  timestamptz not null default now()
);
alter table public.access_code enable row level security;
revoke all on public.access_code from anon, authenticated;

-- People who entered the right code (one row per browser session / person).
create table if not exists public.members (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  name       text,
  joined_at  timestamptz not null default now()
);
alter table public.members enable row level security;
revoke all on public.members from anon, authenticated;

-- Check the code and register the signed-in (anonymous) user.
create or replace function public.join_platform(code text)
returns boolean
language plpgsql security definer
set search_path = public, extensions
as $$
declare h text;
begin
  if auth.uid() is null then return false; end if;
  select code_hash into h from public.access_code where id = 1;
  if h is null or code is null or crypt(code, h) <> h then
    perform pg_sleep(1);                      -- slows down guessing
    return false;
  end if;
  insert into public.members (user_id, name)
  values (auth.uid(), left(coalesce(auth.jwt() -> 'user_metadata' ->> 'name', ''), 80))
  on conflict (user_id) do update set name = excluded.name;
  return true;
end $$;
revoke all on function public.join_platform(text) from public;
grant execute on function public.join_platform(text) to authenticated;

-- Members (code holders) and listed e-mails (administrators) may use the data.
create or replace function public.is_allowed()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.members where user_id = auth.uid())
      or exists (select 1 from public.allowed_users
                 where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke all on function public.is_allowed() from public;
grant execute on function public.is_allowed() to authenticated;

-- Set or change the access code. Only runs from the SQL Editor (not callable from the site).
-- revoke_existing = true signs everybody out of the data: they must enter the new code.
create or replace function public.set_access_code(new_code text, revoke_existing boolean default false)
returns text
language plpgsql security definer
set search_path = public, extensions
as $$
begin
  if length(coalesce(new_code, '')) < 8 then raise exception 'Use at least 8 characters'; end if;
  insert into public.access_code (id, code_hash) values (1, crypt(new_code, gen_salt('bf')))
  on conflict (id) do update set code_hash = excluded.code_hash, updated_at = now();
  if revoke_existing then delete from public.members; end if;
  return 'Access code updated';
end $$;
revoke all on function public.set_access_code(text, boolean) from public, anon, authenticated;

-- Who changed what: readable names for the audit columns.
create or replace view public.changes_log with (security_invoker = true) as
  select o.updated_at, coalesce(m.name, u.email, o.updated_by::text) as changed_by,
         case o.vision when 'm' then 'Management' else 'Country' end as vision,
         p.product, o.entity, o.s1, o.s2, o.s3, o.cur, o.origin
  from public.overrides o
  join public.products p on p.id = o.product_id
  left join public.members m on m.user_id = o.updated_by
  left join auth.users u on u.id = o.updated_by;
revoke all on public.changes_log from anon, authenticated;

-- To set the code, run in the SQL Editor (replace the text between quotes):
-- select public.set_access_code('your-code-here');
