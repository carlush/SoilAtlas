-- =============================================================================
-- SoilAtlas (Почвовед) · Supabase PostgreSQL Schema + Row Level Security (RLS)
-- Запустите этот скрипт целиком в Supabase Dashboard -> SQL Editor -> New query
-- =============================================================================

-- 1. Таблица профилей пользователей (1:1 с auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  organization text not null default 'Полевой участок',
  experience_level text not null default 'hobbyist'
    check (experience_level in ('beginner', 'hobbyist', 'pro')),
  ai_provider text not null default 'offline',
  ai_model text not null default 'gemini-2.5-flash',
  researcher_name text not null default '',
  institution_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Таблица участков / полигонов (sites)
create table if not exists public.sites (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  location_label text not null default '',
  area_ha double precision not null default 1.0,
  region_key text not null default 'tula_cfo',
  description text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_sites_user_id on public.sites(user_id);

-- 3. Таблица почвенных проб и разрезов (samples)
create table if not exists public.samples (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id text not null references public.sites(id) on delete cascade,
  sample_number integer not null default 1,
  title text not null,
  collected_at timestamptz not null default now(),
  latitude double precision not null,
  longitude double precision not null,
  altitude_m double precision,
  gps_accuracy_m double precision,
  ph double precision not null,
  humus_pct double precision not null,
  moisture_pct double precision not null,
  moisture_state text not null,
  granulometry text not null,
  a1_thickness_cm integer not null,
  structure text not null,
  effervescence text not null,
  carbonates_depth_cm integer,
  has_podzol_dusting boolean not null default false,
  is_floodplain boolean not null default false,
  has_gleying boolean not null default false,
  relief_position text not null default '',
  vegetation text not null default '',
  notes text not null default '',
  munsell_code text,
  photo_data_url text,
  horizons jsonb not null default '[]'::jsonb,
  usle jsonb not null,
  diagnosis jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_samples_user_id on public.samples(user_id);
create index if not exists idx_samples_site_id on public.samples(site_id);

-- 4. Таблица истории консультаций «Цифрового почвоведа» (ai_reports)
create table if not exists public.ai_reports (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id text not null references public.sites(id) on delete cascade,
  sample_id text,
  engine text not null,
  experience_level text,
  prompt text not null,
  response text not null,
  photo_data_url text,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_reports_user_id on public.ai_reports(user_id);

-- =============================================================================
-- Автообновление updated_at + автосоздание профиля при регистрации в Auth
-- =============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_sites_updated_at on public.sites;
create trigger trg_sites_updated_at
  before update on public.sites
  for each row execute function public.set_updated_at();

drop trigger if exists trg_samples_updated_at on public.samples;
create trigger trg_samples_updated_at
  before update on public.samples
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_level text;
  safe_level text;
begin
  raw_level := coalesce(new.raw_user_meta_data ->> 'experience_level', 'hobbyist');
  safe_level := case
    when raw_level in ('beginner', 'hobbyist', 'pro') then raw_level
    else 'hobbyist'
  end;

  insert into public.profiles (
    id,
    email,
    full_name,
    organization,
    experience_level,
    researcher_name,
    institution_name
  )
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, 'user'), '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'organization', 'Полевой участок'),
    safe_level,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'organization', 'Полевой участок')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =============================================================================
-- Привилегии схемы public и таблиц для ролей Supabase (обязательно для PostgREST)
-- =============================================================================

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.sites to authenticated;
grant select, insert, update, delete on table public.samples to authenticated;
grant select, insert, update, delete on table public.ai_reports to authenticated;

-- =============================================================================
-- Строгая изоляция аккаунтов: Row Level Security (RLS)
-- Каждый пользователь видит и редактирует только свои записи (auth.uid())
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.sites enable row level security;
alter table public.samples enable row level security;
alter table public.ai_reports enable row level security;

-- Policies: profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Policies: sites
drop policy if exists "sites_select_own" on public.sites;
create policy "sites_select_own"
  on public.sites for select
  using (auth.uid() = user_id);

drop policy if exists "sites_insert_own" on public.sites;
create policy "sites_insert_own"
  on public.sites for insert
  with check (auth.uid() = user_id);

drop policy if exists "sites_update_own" on public.sites;
create policy "sites_update_own"
  on public.sites for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "sites_delete_own" on public.sites;
create policy "sites_delete_own"
  on public.sites for delete
  using (auth.uid() = user_id);

-- Policies: samples
drop policy if exists "samples_select_own" on public.samples;
create policy "samples_select_own"
  on public.samples for select
  using (auth.uid() = user_id);

drop policy if exists "samples_insert_own" on public.samples;
create policy "samples_insert_own"
  on public.samples for insert
  with check (auth.uid() = user_id);

drop policy if exists "samples_update_own" on public.samples;
create policy "samples_update_own"
  on public.samples for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "samples_delete_own" on public.samples;
create policy "samples_delete_own"
  on public.samples for delete
  using (auth.uid() = user_id);

-- Policies: ai_reports
drop policy if exists "ai_reports_select_own" on public.ai_reports;
create policy "ai_reports_select_own"
  on public.ai_reports for select
  using (auth.uid() = user_id);

drop policy if exists "ai_reports_insert_own" on public.ai_reports;
create policy "ai_reports_insert_own"
  on public.ai_reports for insert
  with check (auth.uid() = user_id);

drop policy if exists "ai_reports_update_own" on public.ai_reports;
create policy "ai_reports_update_own"
  on public.ai_reports for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "ai_reports_delete_own" on public.ai_reports;
create policy "ai_reports_delete_own"
  on public.ai_reports for delete
  using (auth.uid() = user_id);
