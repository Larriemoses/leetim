create schema if not exists extensions;

alter extension vector set schema extensions;

revoke execute on function public.rls_auto_enable()
from public, anon, authenticated, service_role;
