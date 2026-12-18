-- Import study platform: database schema for Supabase (PostgreSQL)
-- Run once in Supabase > SQL Editor, BEFORE seed.sql.
-- Every table is protected by Row Level Security: only signed-in users whose
-- e-mail is listed in public.allowed_users can read or change data.

-- 1. Who may use the platform -------------------------------------------------
create table if not exists public.allowed_users (
  email     text primary key,
  added_at  timestamptz not null default now()
);
alter table public.allowed_users enable row level security;
-- No policy on purpose: the list is managed only from the Supabase dashboard.

create or replace function public.is_allowed()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.allowed_users
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_allowed() from public;
grant execute on function public.is_allowed() to authenticated;

-- 2. Base data from the Excel file (one row per Product / Category LV2) --------
create table if not exists public.products (
  id            integer primary key,          -- row order in the Excel file
  market        text,
  category_lv1  text,
  product       text not null,                -- Product (Category LV2)
  family        text,                         -- Product family
  buyer_eh      text,
  buyer_hg      text,
  sku_eh        integer default 0,
  sku_hg        integer default 0,
  spend         jsonb not null,               -- [EH, France, UK, IR, Spain, EE] in EUR
  origin        jsonb not null,               -- same order
  sourcing_raw  jsonb not null,               -- sourcing labels as in the file
  cur           text  not null,               -- 6 letters: D/P/M/N per entity
  scenarios     jsonb not null                -- {"S1":[6 targets],"S2":[...],"S3":[...]}
);
alter table public.products enable row level security;
drop policy if exists "products read" on public.products;
create policy "products read" on public.products
  for select to authenticated using (public.is_allowed());
-- Base data is changed only from the SQL Editor (seed.sql).

-- 3. Choices made in the platform ----------------------------------------------
-- vision 'm' = Management vision, 'c' = Country vision.
-- A row exists only where a choice differs from the Excel file.
create table if not exists public.overrides (
  vision      text     not null check (vision in ('m','c')),
  product_id  integer  not null references public.products(id) on delete cascade,
  entity      smallint not null check (entity between 0 and 5), -- 0 EH,1 France,2 UK,3 IR,4 Spain,5 EE
  s1          text check (s1 in ('NC','M80','M50','IMP')),
  s2          text check (s2 in ('NC','M80','M50','IMP')),
  s3          text check (s3 in ('NC','M80','M50','IMP')),
  cur         text check (cur in ('D','P','M','N')),   -- country vision only
  origin      text,                                    -- country vision only
  updated_by  uuid,
  updated_at  timestamptz not null default now(),
  primary key (vision, product_id, entity)
);
alter table public.overrides enable row level security;
drop policy if exists "overrides read"   on public.overrides;
drop policy if exists "overrides insert" on public.overrides;
drop policy if exists "overrides update" on public.overrides;
drop policy if exists "overrides delete" on public.overrides;
create policy "overrides read"   on public.overrides for select to authenticated using (public.is_allowed());
create policy "overrides insert" on public.overrides for insert to authenticated with check (public.is_allowed());
create policy "overrides update" on public.overrides for update to authenticated using (public.is_allowed()) with check (public.is_allowed());
create policy "overrides delete" on public.overrides for delete to authenticated using (public.is_allowed());

-- 4. Rate assumptions (one row) --------------------------------------------------
create table if not exists public.settings (
  id          integer primary key check (id = 1),
  rates       jsonb not null,
  updated_by  uuid,
  updated_at  timestamptz not null default now()
);
alter table public.settings enable row level security;
drop policy if exists "settings read"   on public.settings;
drop policy if exists "settings insert" on public.settings;
drop policy if exists "settings update" on public.settings;
create policy "settings read"   on public.settings for select to authenticated using (public.is_allowed());
create policy "settings insert" on public.settings for insert to authenticated with check (public.is_allowed());
create policy "settings update" on public.settings for update to authenticated using (public.is_allowed()) with check (public.is_allowed());

-- 5. Who changed what, and when --------------------------------------------------
create or replace function public.stamp_change()
returns trigger language plpgsql as $$
begin
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists stamp_overrides on public.overrides;
create trigger stamp_overrides before insert or update on public.overrides
  for each row execute function public.stamp_change();
drop trigger if exists stamp_settings on public.settings;
create trigger stamp_settings before insert or update on public.settings
  for each row execute function public.stamp_change();

-- 6. Live updates between users -------------------------------------------------
alter table public.overrides replica identity full;
alter table public.settings  replica identity full;
do $$ begin
  begin alter publication supabase_realtime add table public.overrides; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.settings;  exception when duplicate_object then null; end;
end $$;

-- 7. Table access for signed-in users (rows still filtered by the policies above)
revoke all on public.allowed_users, public.products, public.overrides, public.settings from anon;
grant select on public.products to authenticated;
grant select, insert, update, delete on public.overrides to authenticated;
grant select, insert, update on public.settings to authenticated;

-- 8. Allowed users: add one line per person (run again whenever needed) --------
-- insert into public.allowed_users (email) values ('damien@example.com') on conflict do nothing;
