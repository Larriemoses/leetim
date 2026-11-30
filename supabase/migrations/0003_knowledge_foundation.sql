create extension if not exists vector with schema extensions;

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  kind text not null default 'client' check (kind in ('personal', 'client', 'project')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, slug)
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists public.knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  uploaded_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 240),
  original_name text not null,
  mime_type text not null,
  byte_size bigint not null check (byte_size between 1 and 52428800),
  storage_path text not null unique,
  content_sha256 text check (content_sha256 is null or content_sha256 ~ '^[a-f0-9]{64}$'),
  status text not null default 'uploaded' check (status in ('uploaded', 'processing', 'ready', 'failed')),
  error_message text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.knowledge_sections (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.knowledge_documents(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  section_index integer not null check (section_index >= 0),
  content text not null check (char_length(content) > 0),
  token_count integer check (token_count is null or token_count >= 0),
  source_page integer check (source_page is null or source_page > 0),
  source_label text,
  embedding extensions.vector(768),
  created_at timestamptz not null default now(),
  unique (document_id, section_index)
);

create table if not exists public.training_examples (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete set null,
  user_input text not null,
  ideal_output text not null,
  evidence jsonb not null default '[]'::jsonb,
  consent_status text not null default 'not_granted' check (consent_status in ('not_granted', 'granted', 'withdrawn')),
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'rejected')),
  contains_sensitive_data boolean not null default true,
  redacted_at timestamptz,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (review_status <> 'approved' or (consent_status = 'granted' and contains_sensitive_data = false and redacted_at is not null))
);

create schema if not exists private;

create or replace function private.add_workspace_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.owner_id <> (select auth.uid()) then
    raise exception 'Workspace owner must match the authenticated user';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (workspace_id, user_id) do nothing;

  return new;
end;
$$;

revoke execute on function private.add_workspace_owner_membership()
from public, anon, authenticated, service_role;

create trigger add_workspace_owner_membership
after insert on public.workspaces
for each row execute function private.add_workspace_owner_membership();

create index if not exists workspaces_owner_updated_idx
on public.workspaces (owner_id, updated_at desc);

create index if not exists workspace_members_user_workspace_idx
on public.workspace_members (user_id, workspace_id);

create index if not exists knowledge_documents_workspace_created_idx
on public.knowledge_documents (workspace_id, created_at desc);

create index if not exists knowledge_documents_processing_idx
on public.knowledge_documents (created_at)
where status in ('uploaded', 'processing');

create index if not exists knowledge_sections_workspace_document_idx
on public.knowledge_sections (workspace_id, document_id);

create index if not exists training_examples_submitter_created_idx
on public.training_examples (submitted_by, created_at desc);

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.knowledge_documents enable row level security;
alter table public.knowledge_sections enable row level security;
alter table public.training_examples enable row level security;

create policy "workspace members can read workspaces"
on public.workspaces for select to authenticated
using (
  owner_id = (select auth.uid())
  or exists (
    select 1 from public.workspace_members membership
    where membership.workspace_id = workspaces.id
      and membership.user_id = (select auth.uid())
  )
);

create policy "users can create owned workspaces"
on public.workspaces for insert to authenticated
with check (owner_id = (select auth.uid()));

create policy "owners can update workspaces"
on public.workspaces for update to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));

create policy "owners can delete workspaces"
on public.workspaces for delete to authenticated
using (owner_id = (select auth.uid()));

create policy "members can read their membership"
on public.workspace_members for select to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.workspaces workspace
    where workspace.id = workspace_members.workspace_id
      and workspace.owner_id = (select auth.uid())
  )
);

create policy "owners can add workspace members"
on public.workspace_members for insert to authenticated
with check (
  exists (
    select 1 from public.workspaces workspace
    where workspace.id = workspace_members.workspace_id
      and workspace.owner_id = (select auth.uid())
  )
);

create policy "owners can update workspace members"
on public.workspace_members for update to authenticated
using (
  exists (
    select 1 from public.workspaces workspace
    where workspace.id = workspace_members.workspace_id
      and workspace.owner_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.workspaces workspace
    where workspace.id = workspace_members.workspace_id
      and workspace.owner_id = (select auth.uid())
  )
);

create policy "owners can remove workspace members"
on public.workspace_members for delete to authenticated
using (
  exists (
    select 1 from public.workspaces workspace
    where workspace.id = workspace_members.workspace_id
      and workspace.owner_id = (select auth.uid())
  )
);

create policy "members can read workspace documents"
on public.knowledge_documents for select to authenticated
using (
  exists (
    select 1 from public.workspace_members membership
    where membership.workspace_id = knowledge_documents.workspace_id
      and membership.user_id = (select auth.uid())
  )
);

create policy "contributors can upload workspace documents"
on public.knowledge_documents for insert to authenticated
with check (
  uploaded_by = (select auth.uid())
  and exists (
    select 1 from public.workspace_members membership
    where membership.workspace_id = knowledge_documents.workspace_id
      and membership.user_id = (select auth.uid())
      and membership.role in ('owner', 'admin', 'member')
  )
);

create policy "contributors can update workspace documents"
on public.knowledge_documents for update to authenticated
using (
  exists (
    select 1 from public.workspace_members membership
    where membership.workspace_id = knowledge_documents.workspace_id
      and membership.user_id = (select auth.uid())
      and membership.role in ('owner', 'admin', 'member')
  )
)
with check (
  exists (
    select 1 from public.workspace_members membership
    where membership.workspace_id = knowledge_documents.workspace_id
      and membership.user_id = (select auth.uid())
      and membership.role in ('owner', 'admin', 'member')
  )
);

create policy "admins can delete workspace documents"
on public.knowledge_documents for delete to authenticated
using (
  exists (
    select 1 from public.workspace_members membership
    where membership.workspace_id = knowledge_documents.workspace_id
      and membership.user_id = (select auth.uid())
      and membership.role in ('owner', 'admin')
  )
);

create policy "members can read permitted sections"
on public.knowledge_sections for select to authenticated
using (
  exists (
    select 1 from public.workspace_members membership
    where membership.workspace_id = knowledge_sections.workspace_id
      and membership.user_id = (select auth.uid())
  )
);

create policy "users manage their own training examples"
on public.training_examples for select to authenticated
using (submitted_by = (select auth.uid()));

create policy "users submit their own training examples"
on public.training_examples for insert to authenticated
with check (submitted_by = (select auth.uid()) and review_status = 'pending');

create policy "users update their own unapproved examples"
on public.training_examples for update to authenticated
using (submitted_by = (select auth.uid()) and review_status <> 'approved')
with check (submitted_by = (select auth.uid()) and review_status <> 'approved');

create policy "users delete their own training examples"
on public.training_examples for delete to authenticated
using (submitted_by = (select auth.uid()));

grant select, insert, update, delete on public.workspaces to authenticated;
grant select, insert, update, delete on public.workspace_members to authenticated;
grant select, insert, update, delete on public.knowledge_documents to authenticated;
grant select on public.knowledge_sections to authenticated;
grant select, insert, update, delete on public.training_examples to authenticated;
grant usage, select on sequence public.knowledge_sections_id_seq to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'knowledge',
  'knowledge',
  false,
  52428800,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'text/markdown'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "members can read knowledge files"
on storage.objects for select to authenticated
using (
  bucket_id = 'knowledge'
  and exists (
    select 1 from public.workspace_members membership
    where membership.workspace_id::text = (storage.foldername(name))[1]
      and membership.user_id = (select auth.uid())
  )
);

create policy "contributors can upload knowledge files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'knowledge'
  and owner_id = (select auth.uid()::text)
  and exists (
    select 1 from public.workspace_members membership
    where membership.workspace_id::text = (storage.foldername(name))[1]
      and membership.user_id = (select auth.uid())
      and membership.role in ('owner', 'admin', 'member')
  )
);

create policy "admins can update knowledge files"
on storage.objects for update to authenticated
using (
  bucket_id = 'knowledge'
  and exists (
    select 1 from public.workspace_members membership
    where membership.workspace_id::text = (storage.foldername(name))[1]
      and membership.user_id = (select auth.uid())
      and membership.role in ('owner', 'admin')
  )
)
with check (
  bucket_id = 'knowledge'
  and exists (
    select 1 from public.workspace_members membership
    where membership.workspace_id::text = (storage.foldername(name))[1]
      and membership.user_id = (select auth.uid())
      and membership.role in ('owner', 'admin')
  )
);

create policy "admins can delete knowledge files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'knowledge'
  and exists (
    select 1 from public.workspace_members membership
    where membership.workspace_id::text = (storage.foldername(name))[1]
      and membership.user_id = (select auth.uid())
      and membership.role in ('owner', 'admin')
  )
);

