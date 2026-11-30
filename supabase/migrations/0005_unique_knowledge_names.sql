create unique index if not exists knowledge_assets_workspace_title_unique_idx
on public.knowledge_assets (workspace_id, lower(title));

create unique index if not exists knowledge_documents_workspace_title_unique_idx
on public.knowledge_documents (workspace_id, lower(title));
