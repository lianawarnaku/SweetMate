-- Install enforcement separately, INACTIVE until explicitly activated while paused.
begin;
create function public.guard_chore_completion_version()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare changed boolean; compatible boolean:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'x-sweetmate-completion-policy','')='completion-cas-v1';
begin
  if not (select completion_guard_active from public.app_write_control where singleton) then return new; end if;
  if exists(select 1 from public.account_deletion_transactions where transaction_id=txid_current()) then return new; end if;
  if auth.uid() is null then
    if tg_op='UPDATE' and old.completed is distinct from new.completed then new.completion_revision:=old.completion_revision+1; end if;
    return new;
  end if;
  if tg_op='INSERT' then
    -- PostgREST saves use INSERT .. ON CONFLICT DO UPDATE. Existing rows must
    -- reach the UPDATE phase, whose locked OLD row supplies the current version.
    if exists(select 1 from public.chores where id=new.id and household_id=new.household_id) then return new; end if;
    -- Historical rollback-blob bootstrap is already in opening balances.
    if new.completed and new.completion_revision=0 and exists(select 1 from public.chore_point_opening_completions where household_id=new.household_id and chore_id=new.id) then return new; end if;
    if (not new.completed and new.completion_revision=0) or (new.completed and new.completion_revision=1 and compatible) then return new; end if;
  else
    changed:=old.completed is distinct from new.completed;
    if (not changed and new.completion_revision=old.completion_revision) or
       (changed and compatible and new.completion_revision=old.completion_revision+1) then return new; end if;
  end if;
  raise sqlstate 'PT409' using message='This chore changed on another device. Refresh it before choosing complete or undo again.',detail='SM_CHORE_CONFLICT';
end $$;
revoke all on function public.guard_chore_completion_version() from public,anon,authenticated;
-- Run after the recurrence guards, before unchanged-update suppression.
create trigger zy_guard_chore_completion_version before insert or update on public.chores
for each row execute function public.guard_chore_completion_version();

create function public.activate_chore_completion_guard(p_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare state public.app_write_control;
begin
  if p_reason is null or p_reason not in ('rehearsal','cutover','incident') then raise exception 'An approved operational reason is required' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(738219604118216001::bigint);
  select * into strict state from public.app_write_control where singleton for update;
  if not state.paused then raise exception 'Pause affected writes before activating completion enforcement' using errcode='55000'; end if;
  if not state.completion_guard_active then
    update public.app_write_control set completion_guard_active=true,changed_at=clock_timestamp() where singleton returning * into state;
    insert into public.app_write_control_audit(event,reason,database_actor) values('completion_guard_activated',p_reason,session_user||':'||coalesce(current_setting('role',true),'none'));
  end if;
  return jsonb_build_object('paused',state.paused,'completion_guard_active',state.completion_guard_active,'changed_at',state.changed_at);
end $$;
revoke all on function public.activate_chore_completion_guard(text) from public,anon,authenticated;
grant execute on function public.activate_chore_completion_guard(text) to service_role;
notify pgrst,'reload schema';
commit;
