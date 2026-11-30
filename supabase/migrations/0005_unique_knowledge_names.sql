with duplicate_assets as (
  select id
  from (
    select id, row_number() over (partition by workspace_id, lower(title) order by created_at, id) as duplicate_number
    from public.knowledge_assets
  ) ranked
  where duplicate_number > 1
)
update public.knowledge_assets asset
set title = left(asset.title, 145) || ' (' || left(asset.id::text, 8) || ')',
    updated_at = now()
from duplicate_assets duplicate
where asset.id = duplicate.id;

with duplicate_documents as (
  select id
  from (
    select id, row_number() over (partition by workspace_id, lower(title) order by created_at, id) as duplicate_number
    from public.knowledge_documents
  ) ranked
  where duplicate_number > 1
)
update public.knowledge_documents document
set title = left(document.title, 145) || ' (' || left(document.id::text, 8) || ')',
    updated_at = now()
from duplicate_documents duplicate
where document.id = duplicate.id;

create unique index if not exists knowledge_assets_workspace_title_unique_idx
on public.knowledge_assets (workspace_id, lower(title));

create unique index if not exists knowledge_documents_workspace_title_unique_idx
on public.knowledge_documents (workspace_id, lower(title));
