-- SoilAtlas v1.4.0 Migration: Crop Rotations + Group Plot Collaboration (Roles & Invite Codes)
-- Safe and idempotent on top of base supabase/schema.sql. Does NOT break existing personal plots.

-- 1. Crop Rotation History Table
create table if not exists public.crop_rotations (
  id text primary key,
  site_id text not null references public.sites(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  year integer not null check (year between 1950 and 2100),
  season text not null default 'full' check (season in ('spring', 'summer', 'autumn', 'full')),
  zone_label text not null default '',
  crop_key text not null,
  crop_name text not null,
  yield_notes text not null default '',
  updated_at timestamptz not null default now()
);

create index if not exists idx_crop_rotations_site_year on public.crop_rotations(site_id, year desc);
create index if not exists idx_crop_rotations_user_id on public.crop_rotations(user_id);

-- 2. Group Plot Members Table (owner / editor / viewer)
create table if not exists public.plot_members (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_email text not null default '',
  display_name text not null default '',
  role text not null check (role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  unique (site_id, user_id)
);

create index if not exists idx_plot_members_user_site on public.plot_members(user_id, site_id);
create index if not exists idx_plot_members_site on public.plot_members(site_id);

-- 3. Short Invite Codes Table
create table if not exists public.plot_invites (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites(id) on delete cascade,
  code text not null unique,
  role text not null check (role in ('editor', 'viewer')),
  created_by uuid not null references auth.users(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create index if not exists idx_plot_invites_site_active on public.plot_invites(site_id, is_active);

-- 4. Backfill existing personal sites with owner membership row
insert into public.plot_members (site_id, user_id, member_email, display_name, role)
select
  s.id,
  s.user_id,
  coalesce(p.email, ''),
  coalesce(p.full_name, ''),
  'owner'
from public.sites s
left join public.profiles p on p.id = s.user_id
on conflict (site_id, user_id) do nothing;

-- 5. Keep owner membership automatically in sync on new site insert
create or replace function public.handle_site_created_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := '';
  v_name text := '';
begin
  select coalesce(p.email, ''), coalesce(p.full_name, '')
    into v_email, v_name
  from public.profiles p
  where p.id = new.user_id;

  insert into public.plot_members (site_id, user_id, member_email, display_name, role)
  values (new.id, new.user_id, coalesce(v_email, ''), coalesce(v_name, ''), 'owner')
  on conflict (site_id, user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_site_created_owner on public.sites;
create trigger on_site_created_owner
after insert on public.sites
for each row execute function public.handle_site_created_owner();

-- Updated-at trigger for crop_rotations
drop trigger if exists set_crop_rotations_updated_at on public.crop_rotations;
create trigger set_crop_rotations_updated_at
before update on public.crop_rotations
for each row execute function public.set_updated_at();

-- 6. SECURITY DEFINER Role Helpers (Zero infinite RLS recursion)
create or replace function public.user_plot_role(p_site_id text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null then null
    when exists (
      select 1 from public.sites s
      where s.id = p_site_id and s.user_id = auth.uid()
    ) then 'owner'
    else (
      select pm.role from public.plot_members pm
      where pm.site_id = p_site_id and pm.user_id = auth.uid()
      limit 1
    )
  end;
$$;

create or replace function public.can_view_plot(p_site_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.user_plot_role(p_site_id) in ('owner', 'editor', 'viewer'), false);
$$;

create or replace function public.can_edit_plot_data(p_site_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.user_plot_role(p_site_id) in ('owner', 'editor'), false);
$$;

create or replace function public.is_plot_owner(p_site_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.user_plot_role(p_site_id) = 'owner', false);
$$;

-- 7. Enable RLS on new tables
alter table public.crop_rotations enable row level security;
alter table public.plot_members enable row level security;
alter table public.plot_invites enable row level security;

-- 8. Non-breaking RLS Policies on sites (own + shared view/edit)
drop policy if exists "sites_select_own" on public.sites;
create policy "sites_select_own"
on public.sites
for select
to authenticated
using (user_id = auth.uid() or public.can_view_plot(id));

drop policy if exists "sites_insert_own" on public.sites;
create policy "sites_insert_own"
on public.sites
for insert
to authenticated
with check (user_id = auth.uid());

drop policy if exists "sites_update_own" on public.sites;
create policy "sites_update_own"
on public.sites
for update
to authenticated
using (user_id = auth.uid() or public.can_edit_plot_data(id))
with check (public.can_edit_plot_data(id));

drop policy if exists "sites_delete_own" on public.sites;
create policy "sites_delete_own"
on public.sites
for delete
to authenticated
using (user_id = auth.uid() or public.is_plot_owner(id));

-- 9. Non-breaking RLS Policies on samples (own + shared view/edit)
drop policy if exists "samples_select_own" on public.samples;
create policy "samples_select_own"
on public.samples
for select
to authenticated
using (user_id = auth.uid() or public.can_view_plot(site_id));

drop policy if exists "samples_insert_own" on public.samples;
create policy "samples_insert_own"
on public.samples
for insert
to authenticated
with check (public.can_edit_plot_data(site_id));

drop policy if exists "samples_update_own" on public.samples;
create policy "samples_update_own"
on public.samples
for update
to authenticated
using (user_id = auth.uid() or public.can_edit_plot_data(site_id))
with check (public.can_edit_plot_data(site_id));

drop policy if exists "samples_delete_own" on public.samples;
create policy "samples_delete_own"
on public.samples
for delete
to authenticated
using (user_id = auth.uid() or public.can_edit_plot_data(site_id));

-- 10. RLS Policies on crop_rotations
drop policy if exists "crop_rotations_select_shared" on public.crop_rotations;
create policy "crop_rotations_select_shared"
on public.crop_rotations
for select
to authenticated
using (user_id = auth.uid() or public.can_view_plot(site_id));

drop policy if exists "crop_rotations_insert_shared" on public.crop_rotations;
create policy "crop_rotations_insert_shared"
on public.crop_rotations
for insert
to authenticated
with check (public.can_edit_plot_data(site_id));

drop policy if exists "crop_rotations_update_shared" on public.crop_rotations;
create policy "crop_rotations_update_shared"
on public.crop_rotations
for update
to authenticated
using (public.can_edit_plot_data(site_id))
with check (public.can_edit_plot_data(site_id));

drop policy if exists "crop_rotations_delete_shared" on public.crop_rotations;
create policy "crop_rotations_delete_shared"
on public.crop_rotations
for delete
to authenticated
using (public.can_edit_plot_data(site_id));

-- 11. RLS Policies on plot_members & plot_invites
drop policy if exists "plot_members_select_member" on public.plot_members;
create policy "plot_members_select_member"
on public.plot_members
for select
to authenticated
using (user_id = auth.uid() or public.can_view_plot(site_id));

drop policy if exists "plot_members_manage_owner" on public.plot_members;
create policy "plot_members_manage_owner"
on public.plot_members
for all
to authenticated
using (public.is_plot_owner(site_id) or (user_id = auth.uid() and role <> 'owner'))
with check (public.is_plot_owner(site_id));

drop policy if exists "plot_invites_owner_only" on public.plot_invites;
create policy "plot_invites_owner_only"
on public.plot_invites
for all
to authenticated
using (public.is_plot_owner(site_id))
with check (public.is_plot_owner(site_id));

-- 12. RPCs for Invite Code Generation, Joining & Member Management
create or replace function public.create_plot_invite(
  p_site_id text,
  p_role text default 'viewer'
)
returns public.plot_invites
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_row public.plot_invites;
  v_attempt integer := 0;
  v_i integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if not public.is_plot_owner(p_site_id) then
    raise exception 'Только владелец участка может создавать коды приглашения';
  end if;
  if p_role not in ('editor', 'viewer') then
    raise exception 'Недопустимая роль для приглашения: %', p_role;
  end if;

  -- Ensure owner membership exists
  insert into public.plot_members (site_id, user_id, member_email, display_name, role)
  select
    s.id,
    s.user_id,
    coalesce(p.email, ''),
    coalesce(p.full_name, ''),
    'owner'
  from public.sites s
  left join public.profiles p on p.id = s.user_id
  where s.id = p_site_id
  on conflict (site_id, user_id) do nothing;

  loop
    v_attempt := v_attempt + 1;
    v_code := '';
    for v_i in 1..8 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;

    exit when not exists (select 1 from public.plot_invites where code = v_code);
    if v_attempt > 15 then
      raise exception 'Не удалось сгенерировать уникальный инвайт-код';
    end if;
  end loop;

  insert into public.plot_invites (site_id, code, role, created_by, is_active, expires_at)
  values (p_site_id, v_code, p_role, v_uid, true, now() + interval '30 days')
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.accept_plot_invite(p_code text)
returns table (
  site_id text,
  site_name text,
  role text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_invite public.plot_invites;
  v_site_name text;
  v_site_owner uuid;
  v_email text := '';
  v_name text := '';
  v_effective_role text;
begin
  if v_uid is null then
    raise exception 'Для присоединения к участку войдите в облачный аккаунт';
  end if;
  if length(v_clean_code) < 6 then
    raise exception 'Введите корректный код приглашения (6–8 символов)';
  end if;

  select * into v_invite
  from public.plot_invites
  where code = v_clean_code
    and is_active = true
    and (expires_at is null or expires_at > now())
  limit 1;

  if not found then
    raise exception 'Код приглашения не найден или срок его действия истёк';
  end if;

  select s.name, s.user_id into v_site_name, v_site_owner
  from public.sites s
  where s.id = v_invite.site_id;

  if not found then
    raise exception 'Участок по этому приглашению больше не существует';
  end if;

  select
    coalesce(nullif(p.email, ''), u.email, ''),
    coalesce(nullif(p.full_name, ''), split_part(coalesce(u.email, ''), '@', 1), 'Участник')
    into v_email, v_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = v_uid;

  if v_site_owner = v_uid then
    v_effective_role := 'owner';
  else
    v_effective_role := v_invite.role;
    insert into public.plot_members (site_id, user_id, member_email, display_name, role)
    values (v_invite.site_id, v_uid, coalesce(v_email, ''), coalesce(v_name, ''), v_effective_role)
    on conflict (site_id, user_id) do update
      set role = case
            when public.plot_members.role = 'owner' then 'owner'
            else excluded.role
          end,
          member_email = coalesce(nullif(excluded.member_email, ''), public.plot_members.member_email),
          display_name = coalesce(nullif(excluded.display_name, ''), public.plot_members.display_name);
  end if;

  site_id := v_invite.site_id;
  site_name := coalesce(v_site_name, 'Общий участок');
  role := v_effective_role;
  return next;
end;
$$;

create or replace function public.update_plot_member_role(
  p_site_id text,
  p_target_user_id uuid,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_plot_owner(p_site_id) then
    raise exception 'Только владелец может менять роли участников';
  end if;
  if p_role not in ('editor', 'viewer') then
    raise exception 'Недопустимая роль: %', p_role;
  end if;

  update public.plot_members
  set role = p_role
  where site_id = p_site_id
    and user_id = p_target_user_id
    and role <> 'owner';
end;
$$;

create or replace function public.remove_plot_member(
  p_site_id text,
  p_target_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_plot_owner(p_site_id) and v_uid <> p_target_user_id then
    raise exception 'Только владелец может исключать других участников';
  end if;

  delete from public.plot_members
  where site_id = p_site_id
    and user_id = p_target_user_id
    and role <> 'owner';
end;
$$;

create or replace function public.revoke_plot_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_site_id text;
begin
  select site_id into v_site_id from public.plot_invites where id = p_invite_id;
  if not found then
    return;
  end if;
  if not public.is_plot_owner(v_site_id) then
    raise exception 'Только владелец может отзывать приглашения';
  end if;

  update public.plot_invites set is_active = false where id = p_invite_id;
end;
$$;

-- 13. Grants for authenticated clients
grant select, insert, update, delete on public.crop_rotations to authenticated;
grant select, insert, update, delete on public.plot_members to authenticated;
grant select, insert, update, delete on public.plot_invites to authenticated;

grant execute on function public.user_plot_role(text) to authenticated;
grant execute on function public.can_view_plot(text) to authenticated;
grant execute on function public.can_edit_plot_data(text) to authenticated;
grant execute on function public.is_plot_owner(text) to authenticated;
grant execute on function public.create_plot_invite(text, text) to authenticated;
grant execute on function public.accept_plot_invite(text) to authenticated;
grant execute on function public.update_plot_member_role(text, uuid, text) to authenticated;
grant execute on function public.remove_plot_member(text, uuid) to authenticated;
grant execute on function public.revoke_plot_invite(uuid) to authenticated;
