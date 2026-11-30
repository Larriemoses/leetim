create or replace function private.is_workspace_member(target_workspace_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members membership
    where membership.workspace_id = target_workspace_id
      and membership.user_id = (select auth.uid())
  );
$$;

revoke execute on function private.is_workspace_member(uuid) from public, anon;
grant execute on function private.is_workspace_member(uuid) to authenticated, service_role;

drop policy if exists "workspace members can read workspaces" on public.workspaces;
create policy "workspace members can read workspaces" on public.workspaces
for select to authenticated using (owner_id = (select auth.uid()) or (select private.is_workspace_member(id)));

drop policy if exists "members can read their membership" on public.workspace_members;
create policy "members can read their membership" on public.workspace_members
for select to authenticated using (user_id = (select auth.uid()) or (select private.is_workspace_member(workspace_id)));

create table if not exists public.knowledge_assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  asset_type text not null check (asset_type in ('note', 'prompt', 'skill', 'link', 'image')),
  content text not null default '',
  status text not null default 'draft' check (status in ('draft', 'approved', 'archived')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists knowledge_assets_workspace_status_idx
on public.knowledge_assets (workspace_id, status, updated_at desc);

alter table public.knowledge_assets enable row level security;
create policy "members can read knowledge assets" on public.knowledge_assets
for select to authenticated using ((select private.is_workspace_member(workspace_id)));
create policy "contributors can create knowledge assets" on public.knowledge_assets
for insert to authenticated with check (created_by = (select auth.uid()) and (select private.is_workspace_member(workspace_id)));
create policy "contributors can update knowledge assets" on public.knowledge_assets
for update to authenticated using (created_by = (select auth.uid()) and (select private.is_workspace_member(workspace_id)))
with check (created_by = (select auth.uid()) and (select private.is_workspace_member(workspace_id)));
create policy "contributors can delete knowledge assets" on public.knowledge_assets
for delete to authenticated using (created_by = (select auth.uid()) and (select private.is_workspace_member(workspace_id)));

grant select, insert, update, delete on public.knowledge_assets to authenticated;
