-- Aplicar solo a instalaciones que ya ejecutaron supabase/schema.sql antes de Fase 1.
-- Migración aditiva: preserva los registros y las políticas RLS existentes.

alter table public.agenda_items
  add column if not exists category text not null default 'Personal',
  add column if not exists priority text not null default 'medium',
  add column if not exists status text not null default 'pending';

update public.agenda_items
set status = 'completed'
where completed = true and status <> 'completed';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'agenda_items_category_valid' and conrelid = 'public.agenda_items'::regclass) then
    alter table public.agenda_items add constraint agenda_items_category_valid
      check (char_length(trim(category)) between 1 and 80);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'agenda_items_priority_valid' and conrelid = 'public.agenda_items'::regclass) then
    alter table public.agenda_items add constraint agenda_items_priority_valid
      check (priority in ('low', 'medium', 'high'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'agenda_items_status_valid' and conrelid = 'public.agenda_items'::regclass) then
    alter table public.agenda_items add constraint agenda_items_status_valid
      check (status in ('pending', 'in_progress', 'completed'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'agenda_items_status_matches_completed' and conrelid = 'public.agenda_items'::regclass) then
    alter table public.agenda_items add constraint agenda_items_status_matches_completed
      check (completed = (status = 'completed'));
  end if;
end;
$$;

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
