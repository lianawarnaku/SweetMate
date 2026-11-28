-- Local preparation. No pause is enabled by installing this migration.
begin;
create table public.app_write_control (
  singleton boolean primary key default true check(singleton),
  paused boolean not null default false,
  completion_guard_active boolean not null default false,
  changed_at timestamptz not null default clock_timestamp()
);
insert into public.app_write_control(singleton) values(true);
create table public.app_write_control_audit (
  id bigint generated always as identity primary key,
  event text not null check(event in ('pause','resume','completion_guard_activated')),
  reason text not null check(reason in ('rehearsal','cutover','incident')),
  changed_at timestamptz not null default clock_timestamp(),
  database_actor text not null
);
alter table public.app_write_control enable row level security;
alter table public.app_write_control_audit enable row level security;
revoke all on public.app_write_control,public.app_write_control_audit from public,anon,authenticated,service_role;
revoke all on sequence public.app_write_control_audit_id_seq from public,anon,authenticated,service_role;
grant select on public.app_write_control,public.app_write_control_audit to service_role;

create function public.set_app_write_pause(p_paused boolean,p_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare state public.app_write_control;
begin
  if p_paused is null or p_reason is null or p_reason not in ('rehearsal','cutover','incident') then
    raise exception 'A pause state and approved operational reason are required' using errcode='22023';
  end if;
  -- Every affected write holds the shared counterpart until its transaction ends.
  -- Acquiring this exclusively fences earlier writes before reporting paused.
  perform pg_advisory_xact_lock(738219604118216001::bigint);
  select * into strict state from public.app_write_control where singleton for update;
  if state.paused is distinct from p_paused then
    update public.app_write_control set paused=p_paused,changed_at=clock_timestamp() where singleton returning * into state;
    insert into public.app_write_control_audit(event,reason,database_actor)
      values(case when p_paused then 'pause' else 'resume' end,p_reason,session_user||':'||coalesce(current_setting('role',true),'none'));
  end if;
  return jsonb_build_object('paused',state.paused,'completion_guard_active',state.completion_guard_active,'changed_at',state.changed_at);
end $$;
revoke all on function public.set_app_write_pause(boolean,text) from public,anon,authenticated;
grant execute on function public.set_app_write_pause(boolean,text) to service_role;

create function public.require_app_writes_open()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare stopped boolean;
begin
  perform pg_advisory_xact_lock_shared(738219604118216001::bigint);
  -- Row locking also prevents a repeatable-read snapshot from silently seeing
  -- an old unpaused value: PostgreSQL must serialize/abort that stale transaction.
  select paused into strict stopped from public.app_write_control where singleton for share;
  if stopped then
    -- PostgREST maps 08* to HTTP 503; existing expense clients already retry 08*.
    -- This is a statement error, not an actual connection termination.
    raise sqlstate '08006' using message='SweetMate saves are temporarily paused. Retry after the pause ends; do not enter the same action again if it is already saved on your device.',detail='SM_WRITE_PAUSED';
  end if;
  return null;
end $$;
revoke all on function public.require_app_writes_open() from public,anon,authenticated,service_role;

create function public.install_app_write_pause_triggers()
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare tab record;
begin
  for tab in
    select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in ('r','p') and (
      c.relname in ('households','app_operation_receipts','account_deletion_transactions') or
      exists(select 1 from pg_attribute a where a.attrelid=c.oid and a.attname='household_id' and a.attnum>0 and not a.attisdropped)
    )
    order by c.relname
  loop
    if not exists(select 1 from pg_trigger t where t.tgrelid=format('public.%I',tab.relname)::regclass and t.tgname='aa_app_write_pause') then
      execute format('create trigger aa_app_write_pause before insert or update or delete or truncate on public.%I for each statement execute function public.require_app_writes_open()',tab.relname);
    end if;
  end loop;
end $$;
revoke all on function public.install_app_write_pause_triggers() from public,anon,authenticated,service_role;
select public.install_app_write_pause_triggers();
notify pgrst,'reload schema';
commit;
