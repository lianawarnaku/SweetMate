-- Schema expansion only. No version enforcement or old-client cutoff.
begin;
alter table public.chores add column completion_revision bigint not null default 0 check(completion_revision>=0);
create function public.normalize_chore_completion_version_insert()
returns trigger language plpgsql set search_path=pg_catalog,public as $$
begin
  -- Composite chart inserts supply NULL for omitted columns, not a table default.
  new.completion_revision:=coalesce(new.completion_revision,0);
  return new;
end $$;
revoke all on function public.normalize_chore_completion_version_insert() from public,anon,authenticated,service_role;
create trigger ab_normalize_chore_completion_version before insert on public.chores
for each row execute function public.normalize_chore_completion_version_insert();
notify pgrst,'reload schema';
commit;
