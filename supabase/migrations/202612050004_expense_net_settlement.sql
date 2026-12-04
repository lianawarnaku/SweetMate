-- Pairwise netting: record one cash amount, apply reciprocal offsets atomically.
BEGIN;
create table public.expense_net_settlements (
 id uuid primary key, household_id uuid not null references public.households(id) on delete cascade,
 recorded_by uuid not null, person_id uuid not null, net_cents bigint not null,
 reversed_at timestamptz, created_at timestamptz not null default clock_timestamp()
);
create trigger aa_sanitize_deleted_members before insert or update on public.expense_net_settlements for each row execute function public.sanitize_deleted_member_write();
alter table public.expense_net_settlements enable row level security;
revoke all on public.expense_net_settlements from public,anon,authenticated;
grant select on public.expense_net_settlements to authenticated;
create policy "members read net settlements" on public.expense_net_settlements for select to authenticated using(public.is_household_member(household_id));
alter table public.expense_payments add column settlement_id uuid references public.expense_net_settlements(id),
 add column offset_cents bigint not null default 0 check(offset_cents>=0 and offset_cents<=amount_cents);
alter table public.expense_payments drop constraint expense_payments_source_check;
alter table public.expense_payments add constraint expense_payments_source_check check(source in ('user','legacy','net'));
create index expense_payments_settlement_idx on public.expense_payments(settlement_id) where settlement_id is not null;
create or replace function public.expense_payment_projection(p_household_id uuid,p_expense_id text,p_entry jsonb)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare totals jsonb; history jsonb; paid jsonb := '{}'; allocation jsonb; participant text; share bigint; entry jsonb; manual boolean;
begin
  select coalesce(jsonb_object_agg(actor_id::text,total),'{}'::jsonb) into totals
    from (select actor_id,sum(amount_cents)::bigint total from public.expense_payments where household_id=p_household_id and expense_id=p_expense_id and reversed_at is null group by actor_id) p;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'actorId',actor_id,'recordedBy',recorded_by,'amountCents',amount_cents,'date',payment_date,
    'recordedAt',recorded_at,'reversedAt',reversed_at,'reversedBy',reversed_by,'legacy',source='legacy','settlementId',settlement_id,'offsetCents',case when settlement_id is not null then offset_cents end)) order by recorded_at,id),'[]'::jsonb)
    into history from public.expense_payments where household_id=p_household_id and expense_id=p_expense_id;
  for allocation in select value from jsonb_array_elements(p_entry->'allocations') loop
    participant := allocation->>'participantId'; share := (allocation->>'amountCents')::bigint;
    if participant <> p_entry->>'paidBy' and share>0 and coalesce((totals->>participant)::bigint,0)>=share then paid := paid || jsonb_build_object(participant,true); end if;
  end loop;
  manual := coalesce((p_entry->>'manuallySettled')::boolean,false);
  entry := p_entry || jsonb_build_object('repaymentCents',totals,'repayments',history,'paidBack',paid,'manuallySettled',manual);
  entry := entry || jsonb_build_object('settled',manual or public.expense_is_fully_repaid(entry),
    'financialHistory',coalesce((p_entry->>'financialHistory')::boolean,false) or jsonb_array_length(history)>0 or manual or coalesce((p_entry->>'settled')::boolean,false) or nullif(p_entry->>'voidedAt','') is not null);
  return entry;
end $$;
create or replace function public.protect_expense_payment_history() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if exists(select 1 from public.account_deletion_transactions where transaction_id=txid_current()) then if tg_op='DELETE' then return old;else return new;end if;end if;
  if tg_op='DELETE' then
    if pg_trigger_depth()>1 and (not exists(select 1 from public.households where id=old.household_id) or not exists(select 1 from public.expenses where id=old.expense_id)) then return old; end if;
    raise exception 'Payment history cannot be deleted';
  end if;
  if old.settlement_id is not null and current_setting('sweetmate.net_reversal',true) is distinct from old.settlement_id::text then raise exception 'Reverse the complete net settlement, not an individual allocation' using errcode='42501'; end if;
  if (new.settlement_id,new.offset_cents) is distinct from (old.settlement_id,old.offset_cents) then raise exception 'Settlement allocations are immutable' using errcode='42501'; end if;
  if (new.id,new.household_id,new.expense_id,new.actor_id,new.amount_cents,new.payment_date,new.recorded_at,new.source,new.recorded_by) is distinct from
     (old.id,old.household_id,old.expense_id,old.actor_id,old.amount_cents,old.payment_date,old.recorded_at,old.source,old.recorded_by)
     or old.reversed_at is not null or new.reversed_at is null or new.reversed_by is distinct from coalesce(old.recorded_by,old.actor_id) or auth.uid() is distinct from coalesce(old.recorded_by,old.actor_id) then
    raise exception 'Payments are immutable; reverse only your own active payment' using errcode='42501';
  end if;
  return new;
end $$;
create function public.mutate_expense_net(
 p_household_id uuid,p_operation_id uuid,p_action text,p_expense_id text,
 p_payload jsonb default '{}'::jsonb,p_expected_version bigint default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
#variable_conflict use_variable
declare
 actor uuid:=auth.uid(); person uuid; receipt public.expense_operation_receipts; request jsonb; response jsonb;
 e public.expenses; entry jsonb; obligations jsonb:='[]'; obligation jsonb; debtor uuid;
 share bigint; paid bigint; remaining bigint; owing bigint:=0; owed bigint:=0; offset_left bigint; offset_amount bigint;
 settlement public.expense_net_settlements; changed_ids text[]:='{}'; rows jsonb; now_text text;
begin
 if actor is null or p_operation_id is null or p_action is null or p_action not in ('net_settle','net_undo') or jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'Invalid net settlement request' using errcode='22023';end if;
 if p_payload->>'_expectedActorId' is distinct from actor::text then raise exception 'Your account changed. Reopen Expenses.' using errcode='42501';end if;
 p_payload:=p_payload-array['_expectedActorId','_receiptOnly'];
 if not public.is_household_member(p_household_id) then raise exception 'Active household membership required' using errcode='42501';end if;
 -- NOWAIT avoids lock-order deadlocks with the existing single-expense writer.
 perform 1 from public.expenses where household_id=p_household_id order by id for update nowait;
 perform 1 from public.households where id=p_household_id for update;
 perform 1 from public.household_members where household_id=p_household_id and user_id=actor and status='active' for share;
 if not found then raise exception 'Active household membership required' using errcode='42501';end if;
 perform 1 from public.expenses where household_id=p_household_id order by id for update nowait;
 request:=jsonb_build_object('action',p_action,'id',p_expense_id,'payload',p_payload,'expectedVersion',p_expected_version);
 select * into receipt from public.expense_operation_receipts where household_id=p_household_id and operation_id=p_operation_id;
 if found then
  if receipt.actor_id<>actor or receipt.request<>request then raise exception 'Operation ID was already used for a different request';end if;
  -- Return current rows, so a lost response cannot reapply an old projection.
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into rows from public.expenses x where x.household_id=p_household_id and x.id in (select value->>'id' from jsonb_array_elements(receipt.response->'expenses'));
  select * into e from public.expenses where household_id=p_household_id and id=p_expense_id;
  return jsonb_build_object('id',p_expense_id,'expense',to_jsonb(e),'deleted',false,'expenses',rows);
 end if;
 insert into public.expense_operation_receipts(household_id,operation_id,actor_id,request) values(p_household_id,p_operation_id,actor,request);
 perform set_config('sweetmate.expense_operation',p_operation_id::text,true);
 now_text:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 if p_action='net_settle' then
  person:=(p_payload->>'personId')::uuid;
  if person is null or person=actor or not exists(select 1 from public.household_members where household_id=p_household_id and user_id=person and status='active') then raise exception 'Choose an active roommate' using errcode='42501';end if;
  perform 1 from public.household_members where household_id=p_household_id and user_id=person and status='active' for share;
  for e in select * from public.expenses where household_id=p_household_id and paid_by in (actor,person) and not settled and nullif(entry->>'voidedAt','') is null order by id loop
   debtor:=case when e.paid_by=actor then person else actor end;
   entry:=public.expense_payment_projection(p_household_id,e.id,e.entry);
   select (a->>'amountCents')::bigint into share from jsonb_array_elements(entry->'allocations') a where a->>'participantId'=debtor::text;
   paid:=coalesce((entry->'repaymentCents'->>debtor::text)::bigint,0);
   remaining:=greatest(coalesce(share,0)-paid,0);
   if remaining>0 then
    obligations:=obligations||jsonb_build_array(jsonb_build_object('expenseId',e.id,'debtorId',debtor,'remainingCents',remaining));
    if debtor=actor then owing:=owing+remaining;else owed:=owed+remaining;end if;
   end if;
  end loop;
  if jsonb_array_length(obligations)=0 or obligations is distinct from p_payload->'obligations' or not exists(select 1 from jsonb_array_elements(obligations) o where o->>'expenseId'=p_expense_id) then raise exception 'These balances changed. Close this sheet and review the current amounts.' using errcode='P0001';end if;
  insert into public.expense_net_settlements(id,household_id,recorded_by,person_id,net_cents) values(p_operation_id,p_household_id,actor,person,owed-owing) returning * into settlement;
  -- Each direction offsets the smaller total; only the excess represents cash.
  foreach debtor in array array[actor,person] loop
   offset_left:=least(owing,owed);
   for obligation in select value from jsonb_array_elements(obligations) where value->>'debtorId'=debtor::text order by value->>'expenseId' loop
    remaining:=(obligation->>'remainingCents')::bigint; offset_amount:=least(offset_left,remaining);offset_left:=offset_left-offset_amount;
    insert into public.expense_payments(household_id,expense_id,actor_id,amount_cents,payment_date,recorded_by,source,settlement_id,offset_cents)
    values(p_household_id,obligation->>'expenseId',debtor,remaining,public.expense_local_payment_date(p_household_id),actor,'net',settlement.id,offset_amount);
    changed_ids:=array_append(changed_ids,obligation->>'expenseId');
   end loop;
  end loop;
 else
  select * into settlement from public.expense_net_settlements where id=(p_payload->>'settlementId')::uuid and household_id=p_household_id for update;
  if settlement.id is null or settlement.recorded_by<>actor then raise exception 'Only the person who recorded this settlement can reverse it' using errcode='42501';end if;
  select array_agg(distinct expense_id) into changed_ids from public.expense_payments where settlement_id=settlement.id;
  if not p_expense_id=any(changed_ids) then raise exception 'Expense is not part of this settlement';end if;
  if exists(select 1 from public.expenses where id=any(changed_ids) and (nullif(entry->>'voidedAt','') is not null or coalesce((entry->>'manuallySettled')::boolean,false))) then raise exception 'Restore or reopen the included expenses before reversing this settlement';end if;
  perform set_config('sweetmate.net_reversal',settlement.id::text,true);
  update public.expense_payments set reversed_at=clock_timestamp(),reversed_by=actor where settlement_id=settlement.id and reversed_at is null;
  update public.expense_net_settlements set reversed_at=coalesce(reversed_at,clock_timestamp()) where id=settlement.id;
  insert into public.expense_legacy_correction_barriers(expense_id,household_id,repayment_actor_ids)
  select expense_id,p_household_id,array_agg(distinct actor_id) from public.expense_payments where settlement_id=settlement.id group by expense_id
  on conflict(expense_id) do update set repayment_actor_ids=(select array_agg(distinct id) from unnest(expense_legacy_correction_barriers.repayment_actor_ids||excluded.repayment_actor_ids) id),updated_at=clock_timestamp();
 end if;
 for e in select * from public.expenses where household_id=p_household_id and id=any(changed_ids) order by id loop
  entry:=public.expense_payment_projection(p_household_id,e.id,e.entry)||jsonb_build_object('updatedAt',now_text);
  if (entry->>'settled')::boolean then entry:=entry||jsonb_build_object('resolvedAt',coalesce(e.entry->>'resolvedAt',now_text));else entry:=entry-'resolvedAt';end if;
  update public.expenses set entry=entry,settled=(entry->>'settled')::boolean,updated_at=clock_timestamp(),version=version+1 where id=e.id;
  insert into public.expense_activity(household_id,expense_id,actor_id,action,summary)
  values(p_household_id,e.id,actor,case when p_action='net_settle' then 'repay' else 'undo_repay' end,
   case when p_action='net_settle' then 'Net settlement: reciprocal balances offset; one net payment recorded' else 'Reversed complete net settlement; no money refunded' end);
 end loop;
 select jsonb_agg(to_jsonb(x) order by x.id) into rows from public.expenses x where household_id=p_household_id and id=any(changed_ids);
 select * into e from public.expenses where household_id=p_household_id and id=p_expense_id;
 response:=jsonb_build_object('id',p_expense_id,'expense',to_jsonb(e),'deleted',false,'expenses',rows);
 update public.expense_operation_receipts r set response=response where r.household_id=p_household_id and r.operation_id=p_operation_id;
 perform set_config('sweetmate.expense_operation','',true);perform set_config('sweetmate.net_reversal','',true);
 return response;
end $$;
revoke all on function public.mutate_expense_net(uuid,uuid,text,text,jsonb,bigint) from public,anon;
grant execute on function public.mutate_expense_net(uuid,uuid,text,text,jsonb,bigint) to authenticated;
create or replace function public.expense_write_guard() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare target_household uuid; target_id text; operation_text text;
begin
  if exists(select 1 from public.account_deletion_transactions where transaction_id=txid_current()) then if tg_op='DELETE' then return old; else return new; end if;end if;
  if tg_op='DELETE' then target_household := old.household_id; target_id := old.id;
  else target_household := new.household_id; target_id := new.id; end if;
  -- Household/account cleanup owns parent authorization. Its FK cascade runs
  -- after the parent has gone; preserve it without permitting a direct delete.
  if tg_op='DELETE' and pg_trigger_depth()>1 and not exists(select 1 from public.households where id=old.household_id) then return old; end if;
  operation_text := current_setting('sweetmate.expense_operation',true);
  -- A custom GUC alone grants no authority. The private pending receipt must
  -- belong to this actor, expense and *current transaction*. Only the RPC can
  -- create it, and it is completed before control returns to the caller.
  if exists(select 1 from public.expense_operation_receipts r
    where r.household_id=target_household and r.operation_id::text=operation_text
      and r.actor_id=auth.uid() and (r.request->>'id'=target_id or (
        tg_op='UPDATE' and (
          (r.request->>'action'='net_settle' and exists(select 1 from jsonb_array_elements(r.request->'payload'->'obligations') o where o->>'expenseId'=target_id))
          or (r.request->>'action'='net_undo' and exists(select 1 from public.expense_payments p where p.household_id=target_household and p.expense_id=target_id and p.settlement_id::text=r.request->'payload'->>'settlementId'))
        )))
      and r.transaction_id=txid_current() and r.response is null) then
    if tg_op='DELETE' then return old; else return new; end if;
  end if;
  -- Direct maintenance connections remain available to the schema owner;
  -- SET ROLE authenticated tests and PostgREST requests still take the guard.
  if session_user=current_user and current_setting('role') in ('none',current_user::text) then
    if tg_op='DELETE' then return old; else return new; end if;
  end if;
  if tg_op='DELETE' then perform public.guard_legacy_expense_write(tg_op,old,old); return old;
  elsif tg_op='INSERT' then return public.guard_legacy_expense_write(tg_op,null::public.expenses,new);
  else return public.guard_legacy_expense_write(tg_op,old,new); end if;
end $$;
revoke all on function public.expense_write_guard() from public,anon,authenticated;

COMMIT;
