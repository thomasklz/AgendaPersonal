-- Ejecutar en Supabase SQL Editor antes de iniciar la aplicación.
-- Supabase Auth administra las cuentas; PostgreSQL es el único almacenamiento persistente.

create table if not exists public.agenda_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  completed boolean not null default false,
  category text not null default 'Personal' check (char_length(trim(category)) between 1 and 80),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agenda_items_valid_range check (ends_at is null or ends_at >= starts_at),
  constraint agenda_items_status_matches_completed check (completed = (status = 'completed'))
);

create index if not exists agenda_items_user_starts_idx
  on public.agenda_items (user_id, starts_at);

create or replace function public.set_agenda_item_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists agenda_items_updated_at on public.agenda_items;
create trigger agenda_items_updated_at
before update on public.agenda_items
for each row execute function public.set_agenda_item_updated_at();

alter table public.agenda_items enable row level security;

revoke all on public.agenda_items from anon;
grant select, insert, update, delete on public.agenda_items to authenticated;

drop policy if exists "agenda_items_select_own" on public.agenda_items;
create policy "agenda_items_select_own" on public.agenda_items
for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "agenda_items_insert_own" on public.agenda_items;
create policy "agenda_items_insert_own" on public.agenda_items
for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "agenda_items_update_own" on public.agenda_items;
create policy "agenda_items_update_own" on public.agenda_items
for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "agenda_items_delete_own" on public.agenda_items;
create policy "agenda_items_delete_own" on public.agenda_items
for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'light' check (theme in ('light', 'dark')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.set_user_preferences_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists user_preferences_updated_at on public.user_preferences;
create trigger user_preferences_updated_at
before update on public.user_preferences
for each row execute function public.set_user_preferences_updated_at();

alter table public.user_preferences enable row level security;

revoke all on public.user_preferences from anon;
grant select, insert, update, delete on public.user_preferences to authenticated;

drop policy if exists "user_preferences_select_own" on public.user_preferences;
create policy "user_preferences_select_own" on public.user_preferences
for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "user_preferences_insert_own" on public.user_preferences;
create policy "user_preferences_insert_own" on public.user_preferences
for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "user_preferences_update_own" on public.user_preferences;
create policy "user_preferences_update_own" on public.user_preferences
for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "user_preferences_delete_own" on public.user_preferences;
create policy "user_preferences_delete_own" on public.user_preferences
for delete to authenticated using ((select auth.uid()) = user_id);
