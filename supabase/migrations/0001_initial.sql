create extension if not exists vector;

create table if not exists usage (
  id bigint generated always as identity primary key,
  used_on date not null default current_date,
  provider text not null,
  model text not null,
  requests integer not null default 0,
  tokens bigint not null default 0,
  unique (used_on, provider, model)
);

create table if not exists runs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  task text not null,
  tier text not null,
  provider text not null,
  model text not null,
  fallback_used boolean not null default false,
  duration_ms integer not null,
  tokens integer not null default 0
);

create index if not exists runs_created_at_idx on runs (created_at desc);

create or replace function record_model_usage(
  used_provider text,
  used_model text,
  used_tokens integer
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into usage (used_on, provider, model, requests, tokens)
  values (current_date, used_provider, used_model, 1, used_tokens)
  on conflict (used_on, provider, model)
  do update set
    requests = usage.requests + 1,
    tokens = usage.tokens + excluded.tokens;
end;
$$;

revoke execute on function record_model_usage(text, text, integer)
from public, anon, authenticated;
grant execute on function record_model_usage(text, text, integer)
to service_role;

create table if not exists brand_kits (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kit jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists templates (
  id uuid primary key default gen_random_uuid(),
  brand_kit_id uuid references brand_kits(id) on delete cascade,
  name text not null,
  version integer not null default 1,
  schema jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists templates_brand_kit_id_idx
on templates (brand_kit_id);

alter table usage enable row level security;
alter table runs enable row level security;
alter table brand_kits enable row level security;
alter table templates enable row level security;

revoke all on table usage, runs, brand_kits, templates
from anon, authenticated;
revoke all on all sequences in schema public
from anon, authenticated;

grant select, insert, update, delete on table usage, runs, brand_kits, templates
to service_role;
grant usage, select on all sequences in schema public
to service_role;
