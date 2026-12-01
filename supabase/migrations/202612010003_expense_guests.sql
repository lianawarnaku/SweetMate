-- Staged: named outside participants are expense-only records, never accounts.
BEGIN;
create table public.expense_guests (
 id uuid primary key, household_id uuid not null references public.households(id) on delete cascade,
 name text not null check(length(btrim(name)) between 1 and 80),
 created_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now()
);
create unique index expense_guest_names on public.expense_guests(household_id,lower(btrim(name)));
alter table public.expense_guests enable row level security;
revoke all on public.expense_guests from public,anon,authenticated;
grant select on public.expense_guests to authenticated;
create policy "members read expense guests" on public.expense_guests for select to authenticated using(public.is_household_member(household_id));
create function public.get_expense_guests(p_household_id uuid) returns setof public.expense_guests
language plpgsql stable security definer set search_path=pg_catalog,public as $$ begin
 if auth.uid() is null or not public.is_household_member(p_household_id) then raise exception 'Active household membership required' using errcode='42501';end if;
 return query select * from public.expense_guests where household_id=p_household_id order by lower(name),id;
end $$;
create function public.ensure_expense_guest(p_household_id uuid,p_guest_id uuid,p_name text) returns public.expense_guests
language plpgsql security definer set search_path=pg_catalog,public as $$
declare result public.expense_guests;begin
 if auth.uid() is null or not public.is_household_member(p_household_id) then raise exception 'Active household membership required' using errcode='42501';end if;
 perform 1 from public.household_members where household_id=p_household_id and user_id=auth.uid() and status='active' for share;
 if not found then raise exception 'Active household membership required' using errcode='42501';end if;
 if p_guest_id is null or p_name is null or length(btrim(p_name)) not between 1 and 80 then raise exception 'Enter a name of 1 to 80 characters';end if;
 if exists(select 1 from auth.users where id=p_guest_id) or exists(select 1 from public.deleted_member_aliases where id=p_guest_id) then raise exception 'Invalid outside-person ID' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_household_id::text||':'||lower(btrim(p_name)),0));
 select * into result from public.expense_guests where id=p_guest_id;
 if found then
  if result.household_id<>p_household_id or lower(btrim(result.name))<>lower(btrim(p_name)) then raise exception 'Outside-person request changed' using errcode='22023';end if;
  return result;
 end if;
 select * into result from public.expense_guests where household_id=p_household_id and lower(btrim(name))=lower(btrim(p_name));
 if found then return result;end if;
 insert into public.expense_guests(id,household_id,name,created_by) values(p_guest_id,p_household_id,btrim(p_name),auth.uid()) returning * into result;
 return result;
end $$;
revoke all on function public.get_expense_guests(uuid),public.ensure_expense_guest(uuid,uuid,text) from public,anon;
grant execute on function public.get_expense_guests(uuid),public.ensure_expense_guest(uuid,uuid,text) to authenticated;
-- The actor remains the debtor; recorded_by identifies who manually recorded a
-- guest's payment. Existing rows and their attribution are unchanged.
alter table public.expense_payments add column recorded_by uuid;
DO $$declare c record;begin
 for c in select conname from pg_constraint where conrelid='public.expense_payments'::regclass and contype='c' and pg_get_constraintdef(oid) like '%reversed_by%actor_id%' loop
  execute format('alter table public.expense_payments drop constraint %I',c.conname);
 end loop;
end $$;
alter table public.expense_payments add constraint payment_reversal_recorder check(reversed_by is null or reversed_by=coalesce(recorded_by,actor_id));
create or replace function public.canonical_expense_entry(
  p_household_id uuid,p_id text,p_creator_id uuid,p_entry jsonb,p_require_active boolean default true
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
#variable_conflict use_variable
declare
  result jsonb := p_entry; participants jsonb; allocations jsonb := '[]'; splits jsonb := '{}';
  paid jsonb := '{}'; participant text; allocation jsonb; cents numeric; total numeric; allocated numeric := 0;
  payer uuid; day text; count_ids integer; seen text[] := '{}';
begin
  if jsonb_typeof(p_entry) is distinct from 'object' or jsonb_typeof(p_entry->'title') is distinct from 'string' or nullif(btrim(p_entry->>'title'),'') is null then raise exception 'Expense title is required'; end if;
  if p_entry->>'category' is null or p_entry->>'category' not in ('groceries','utilities','rent','entertainment','other') then raise exception 'Invalid expense category'; end if;
  if p_entry ? 'notes' and jsonb_typeof(p_entry->'notes') not in ('string','null') then raise exception 'Expense notes must be text'; end if;
  if p_entry ? 'splitMode' and p_entry->>'splitMode' not in ('equal','exact') then raise exception 'Invalid expense split mode'; end if;
  payer := (p_entry->>'paidBy')::uuid;
  if payer is null then raise exception 'Expense payer is required'; end if;
  if p_require_active and not exists(select 1 from public.household_members where household_id=p_household_id and user_id=payer and status='active') and not exists(select 1 from public.expense_guests where household_id=p_household_id and id=payer) then raise exception 'Expense payer must be an active member'; end if;
  if p_entry ? 'amountCents' then total := (p_entry->>'amountCents')::numeric;
  else total := (p_entry->>'amount')::numeric * 100; end if;
  if total is null or total <> trunc(total) or total <= 0 or total > 9007199254740991 then raise exception 'Expense amount must be positive integer cents'; end if;
  day := p_entry->>'date';
  if day is null or day !~ '^\d{4}-\d{2}-\d{2}$' or to_char(day::date,'YYYY-MM-DD') <> day then raise exception 'Expense date must be YYYY-MM-DD'; end if;
  participants := p_entry->'sharedWith';
  if jsonb_typeof(participants) is distinct from 'array' or jsonb_array_length(participants)=0 then raise exception 'Expense participants are required'; end if;
  if p_entry ? 'allocations' and jsonb_typeof(p_entry->'allocations') is distinct from 'array' then raise exception 'Expense allocations must be an array'; end if;
  for participant in select jsonb_array_elements_text(participants) loop
    if participant=any(seen) then raise exception 'Expense participants must be unique'; end if;
    seen := array_append(seen,participant);
    if participant is null or (p_require_active and not exists(select 1 from public.household_members where household_id=p_household_id and user_id=participant::uuid and status='active') and not exists(select 1 from public.expense_guests where household_id=p_household_id and id=participant::uuid)) then raise exception 'Expense participant must be an active member'; end if;
    -- Validate identity even when an existing departed participant is retained.
    perform participant::uuid;
    if p_entry ? 'allocations' then
      select count(*),min(value->>'amountCents')::numeric into count_ids,cents
        from jsonb_array_elements(p_entry->'allocations') where value->>'participantId'=participant;
      if count_ids <> 1 then raise exception 'Exactly one allocation is required per participant'; end if;
    else cents := (p_entry->'splits'->>participant)::numeric * 100; end if;
    if cents is null or cents <> trunc(cents) or cents < 0 or cents > 9007199254740991 then raise exception 'Allocations must be nonnegative integer cents'; end if;
    allocated := allocated+cents;
    allocations := allocations || jsonb_build_array(jsonb_build_object('participantId',participant,'amountCents',cents::bigint));
    splits := splits || jsonb_build_object(participant,cents/100);
    if participant <> payer::text and cents > 0 and p_entry->'paidBack'->participant = 'true'::jsonb then paid := paid || jsonb_build_object(participant,true); end if;
  end loop;
  if allocated <> total or (p_entry ? 'allocations' and jsonb_array_length(p_entry->'allocations') <> cardinality(seen)) then raise exception 'Allocations must exactly match participants and expense total'; end if;
  result := result || jsonb_build_object('id',p_id,'householdId',p_household_id,'creatorId',p_creator_id,'paidBy',payer,'amountCents',total::bigint,'amount',total/100,
    'date',day,'sharedWith',participants,'allocations',allocations,'splits',splits,'paidBack',paid);
  result := (result-'guestPeople') || jsonb_build_object('guestPeople',coalesce((select jsonb_object_agg(g.id::text,g.name) from public.expense_guests g where g.household_id=p_household_id and (g.id=payer or g.id::text=any(seen))),'{}'::jsonb));
  return result;
end $$;
create or replace function public.sanitize_deleted_member_write()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare data jsonb:=to_jsonb(new); household uuid:=new.household_id; col record; replacement text; filtered jsonb;
begin
  for col in select column_name,data_type,udt_name,is_nullable from information_schema.columns where table_schema=tg_table_schema and table_name=tg_table_name loop
    if col.data_type='jsonb' then data:=jsonb_set(data,array[col.column_name],coalesce(public.scrub_deleted_members(household,data->col.column_name),'null'::jsonb));
    elsif col.column_name not in ('id','household_id') and col.data_type='uuid' then
      replacement:=public.deleted_member_alias(household,data->>col.column_name);
      if replacement is not null then
        if exists(select 1 from pg_constraint c join pg_attribute att on att.attrelid=c.conrelid and att.attnum=any(c.conkey)
          where c.contype='f' and c.conrelid=tg_relid and c.confrelid='auth.users'::regclass and att.attname=col.column_name) then
          if col.is_nullable='YES' then data:=jsonb_set(data,array[col.column_name],'null'); end if;
        else data:=jsonb_set(data,array[col.column_name],to_jsonb(replacement)); end if;
      end if;
    elsif col.data_type='ARRAY' and col.udt_name in ('_uuid','_text') then
      data:=jsonb_set(data,array[col.column_name],coalesce(public.scrub_deleted_members(household,data->col.column_name),'null'::jsonb));
    end if;
  end loop;
  if tg_table_name='chores' then
    if data->>'assigned_to' is null and not coalesce((data->>'completed')::boolean,false) then data:=data||jsonb_build_object('assignment_mode','unassigned'); end if;
    for col in select unnest(array['round_robin_participant_ids','excluded_participant_ids']) as column_name loop
      select coalesce(jsonb_agg(value),'[]'::jsonb) into filtered from jsonb_array_elements(data->col.column_name)
      where not exists(select 1 from public.deleted_member_aliases a where a.household_id=household and a.id::text=value#>>'{}');
      data:=jsonb_set(data,array[col.column_name],filtered);
    end loop;
    data:=jsonb_set(data,'{round_robin_cursor}',to_jsonb(case when jsonb_array_length(data->'round_robin_participant_ids')=0 then 0 else coalesce((data->>'round_robin_cursor')::int,0) % jsonb_array_length(data->'round_robin_participant_ids') end));
  end if;
  if tg_table_name in ('expenses','shared_borrow_items') then
    replacement:=data->>(case when tg_table_name='expenses' then 'paid_by' else 'borrowed_from' end);
    if replacement is not null and not exists(select 1 from auth.users where id::text=replacement)
      and not exists(select 1 from public.deleted_member_aliases where household_id=household and id::text=replacement) and not (tg_table_name='expenses' and exists(select 1 from public.expense_guests where household_id=household and id::text=replacement)) then
      raise exception 'Unknown household record participant' using errcode='23503';
    end if;
  end if;
  new:=jsonb_populate_record(new,data);
  return new;
end $$;
create or replace function public.expense_payment_projection(p_household_id uuid,p_expense_id text,p_entry jsonb)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare totals jsonb; history jsonb; paid jsonb := '{}'; allocation jsonb; participant text; share bigint; entry jsonb; manual boolean;
begin
  select coalesce(jsonb_object_agg(actor_id::text,total),'{}'::jsonb) into totals
    from (select actor_id,sum(amount_cents)::bigint total from public.expense_payments where household_id=p_household_id and expense_id=p_expense_id and reversed_at is null group by actor_id) p;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'actorId',actor_id,'recordedBy',recorded_by,'amountCents',amount_cents,'date',payment_date,
    'recordedAt',recorded_at,'reversedAt',reversed_at,'reversedBy',reversed_by,'legacy',source='legacy')) order by recorded_at,id),'[]'::jsonb)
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
  if (new.id,new.household_id,new.expense_id,new.actor_id,new.amount_cents,new.payment_date,new.recorded_at,new.source,new.recorded_by) is distinct from
     (old.id,old.household_id,old.expense_id,old.actor_id,old.amount_cents,old.payment_date,old.recorded_at,old.source,old.recorded_by)
     or old.reversed_at is not null or new.reversed_at is null or new.reversed_by is distinct from coalesce(old.recorded_by,old.actor_id) or auth.uid() is distinct from coalesce(old.recorded_by,old.actor_id) then
    raise exception 'Payments are immutable; reverse only your own active payment' using errcode='42501';
  end if;
  return new;
end $$;
create or replace function public.mutate_expense(
  p_household_id uuid,p_operation_id uuid,p_action text,p_expense_id text,
  p_payload jsonb default '{}'::jsonb,p_expected_version bigint default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
#variable_conflict use_variable
declare
  actor uuid := auth.uid(); repayment_actor uuid; old_row public.expenses; new_row public.expenses; receipt public.expense_operation_receipts;
  entry jsonb; candidate jsonb; request jsonb; response jsonb; manager boolean; manual boolean; financial_changed boolean;
  source jsonb; share bigint; already_paid bigint; remaining bigint; amount numeric; payment public.expense_payments;
  event_action text := p_action; event_amount bigint; event_payment uuid; event_summary text; receipt_only boolean := false;
  now_text text := to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if actor is null or p_operation_id is null or nullif(btrim(p_expense_id),'') is null or length(p_expense_id)>240 then raise exception 'Authentication, operation ID and expense ID are required'; end if;
  if p_action is null or p_action not in ('create','update','repay','settle','delete','reopen','undo_repay','restore') or jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'Invalid expense operation'; end if;
  if p_payload ? '_expectedActorId' and p_payload->>'_expectedActorId' is distinct from actor::text then raise exception 'Expense account changed; retry from the original account' using errcode='42501'; end if;
  receipt_only := coalesce(p_payload->'_receiptOnly'='true'::jsonb,false);
  p_payload := p_payload-array['_expectedActorId','_receiptOnly'];
  if not exists(select 1 from public.household_members where household_id=p_household_id and user_id=actor and status='active') then raise exception 'Active household membership required' using errcode='42501'; end if;
  select * into old_row from public.expenses where id=p_expense_id and household_id=p_household_id for update;
  perform 1 from public.households where id=p_household_id for update;
  perform 1 from public.household_members where household_id=p_household_id and user_id=actor and status='active' for share;
  if not found then raise exception 'Active household membership required' using errcode='42501'; end if;
  request := jsonb_build_object('action',p_action,'id',p_expense_id,'payload',p_payload,'expectedVersion',p_expected_version);
  select * into receipt from public.expense_operation_receipts where household_id=p_household_id and operation_id=p_operation_id;
  if found then
    if receipt.actor_id <> actor or receipt.request <> request then raise exception 'Operation ID was already used for a different request'; end if;
    if receipt.response is null then raise exception 'Expense operation is already in progress'; end if;
    select * into old_row from public.expenses where id=p_expense_id and household_id=p_household_id;
    if old_row.id is null then return jsonb_build_object('expense',null,'deleted',true,'id',p_expense_id); end if;
    return jsonb_build_object('expense',to_jsonb(old_row),'deleted',false,'id',p_expense_id);
  end if;
  if receipt_only then raise exception 'Review the repayment amount/record before trying again' using errcode='P0001'; end if;
  insert into public.expense_operation_receipts(household_id,operation_id,actor_id,request,response) values(p_household_id,p_operation_id,actor,request,null);
  perform set_config('sweetmate.expense_operation',p_operation_id::text,true);
  if old_row.id is null and exists(select 1 from public.expenses where id=p_expense_id) then raise exception 'Expense belongs to another household' using errcode='42501'; end if;
  if p_action='create' then
    if old_row.id is not null or exists(select 1 from public.expense_tombstones where expense_id=p_expense_id) then raise exception 'Expense ID already exists or was deleted' using errcode='23505'; end if;
    if p_payload ? 'creatorId' and p_payload->>'creatorId' <> actor::text then raise exception 'Expense creator must be the authenticated actor'; end if;
    entry := public.canonical_expense_entry(p_household_id,p_expense_id,actor,(p_payload-array['paidBack','repayments','repaymentCents','financialHistory','voidedAt','voidedBy','manuallySettled','resolvedAt','recurring','recurringCustom']) || jsonb_build_object('paidBack','{}'::jsonb,'settled',false,'manuallySettled',false,'financialHistory',false));
    source := public.claim_expense_shopping_source(p_household_id,p_expense_id,(entry->>'amountCents')::bigint,entry->'shoppingSource');
    entry := (entry-'shoppingSource') || jsonb_build_object('createdAt',now_text,'updatedAt',now_text);
    if source is not null then entry := entry || jsonb_build_object('shoppingSource',source); end if;
    entry := public.expense_payment_projection(p_household_id,p_expense_id,entry);
    if (entry->>'settled')::boolean then entry := entry || jsonb_build_object('resolvedAt',now_text); end if;
    insert into public.expenses(id,household_id,paid_by,creator_id,amount_cents,expense_date,settled,entry,created_at,updated_at,version)
      values(p_expense_id,p_household_id,(entry->>'paidBy')::uuid,actor,(entry->>'amountCents')::bigint,(entry->>'date')::date,(entry->>'settled')::boolean,entry,clock_timestamp(),clock_timestamp(),1) returning * into new_row;
    event_summary := 'Created expense'; event_amount := new_row.amount_cents;
  else
    if old_row.id is null then raise exception 'Expense no longer exists' using errcode='P0002'; end if;
    if p_action in ('update','delete','settle','reopen','restore') and (p_expected_version is null or p_expected_version <> old_row.version) then raise exception 'Expense changed; refresh before trying again' using errcode='40001'; end if;
    manager := actor=old_row.paid_by or coalesce(actor=old_row.creator_id,false) or public.is_household_owner(p_household_id,actor);
    entry := public.canonical_expense_entry(p_household_id,p_expense_id,old_row.creator_id,old_row.entry || jsonb_build_object('paidBy',old_row.paid_by,'amountCents',old_row.amount_cents,'date',old_row.expense_date),false);
    entry := public.expense_payment_projection(p_household_id,p_expense_id,entry);
    manual := coalesce((entry->>'manuallySettled')::boolean,false);
    if nullif(entry->>'voidedAt','') is not null and p_action <> 'restore' then raise exception 'Restore the voided expense before making changes'; end if;
    if p_action in ('delete','restore') then
      if not manager then raise exception 'Only the payer, creator or host may void or restore an expense' using errcode='42501'; end if;
      if p_action='delete' then entry := entry || jsonb_build_object('voidedAt',now_text,'voidedBy',actor,'financialHistory',true); event_action := 'void'; event_summary := 'Voided expense';
      else
        if nullif(entry->>'voidedAt','') is null then raise exception 'Expense is not voided'; end if;
        entry := (entry-array['voidedAt','voidedBy']) || jsonb_build_object('financialHistory',true); event_summary := 'Restored expense';
      end if;
    elsif p_action='update' then
      if actor <> coalesce(old_row.creator_id,old_row.paid_by) then raise exception 'Only the expense creator may edit' using errcode='42501'; end if;
      if (p_payload ? 'id' and p_payload->>'id' <> p_expense_id) or (p_payload ? 'creatorId' and p_payload->>'creatorId' is distinct from old_row.creator_id::text) or (p_payload ? 'householdId' and p_payload->>'householdId' <> p_household_id::text) then raise exception 'Expense identity is immutable'; end if;
      if p_payload ? 'shoppingSource' and p_payload->'shoppingSource' is distinct from entry->'shoppingSource' then raise exception 'Shopping source is immutable'; end if;
      candidate := public.canonical_expense_entry(p_household_id,p_expense_id,old_row.creator_id,entry || (p_payload-array['paidBack','repayments','repaymentCents','financialHistory','voidedAt','voidedBy','settled','manuallySettled','resolvedAt','createdAt','updatedAt','version']),false);
      financial_changed := (candidate->'amountCents',candidate->'paidBy',candidate->'sharedWith',candidate->'allocations',candidate->'date',candidate->'splitMode') is distinct from (entry->'amountCents',entry->'paidBy',entry->'sharedWith',entry->'allocations',entry->'date',entry->'splitMode');
      if financial_changed and (coalesce((entry->>'financialHistory')::boolean,false) or exists(select 1 from public.expense_payments where expense_id=p_expense_id)) then raise exception 'Financial fields are locked after payment, reversal or settlement'; end if;
      if entry ? 'shoppingSource' and candidate->'amountCents' is distinct from entry->'amountCents' then raise exception 'Shopping conversion amount is immutable'; end if;
      if financial_changed then candidate := public.canonical_expense_entry(p_household_id,p_expense_id,old_row.creator_id,candidate,true); end if;
      entry := candidate; event_summary := 'Updated expense details';
    elsif p_action in ('settle','reopen') then
      if not manager then raise exception 'Only the payer, creator or host may manage settlement' using errcode='42501'; end if;
      manual := p_action='settle';
      entry := entry || jsonb_build_object('manuallySettled',manual,'financialHistory',true);
      if p_action='reopen' then
        insert into public.expense_legacy_correction_barriers(expense_id,household_id,settlement_reopened) values(p_expense_id,p_household_id,true) on conflict(expense_id) do update set settlement_reopened=true,updated_at=clock_timestamp();
        event_summary := 'Reopened expense';
      else event_summary := 'Settled expense'; end if;
    else
      repayment_actor := coalesce((p_payload->>'participantId')::uuid,actor);
      if repayment_actor<>actor and (not manager or not exists(select 1 from public.expense_guests where household_id=p_household_id and id=repayment_actor)) then
        raise exception 'Only the payer, creator or host can record an outside person’s repayment' using errcode='42501';
      end if;
      select (a->>'amountCents')::bigint into share from jsonb_array_elements(entry->'allocations') a where a->>'participantId'=repayment_actor::text;
      if repayment_actor=old_row.paid_by or coalesce(share,0)<=0 then raise exception 'Only your own positive share may be repaid or undone' using errcode='42501'; end if;
      if p_action='undo_repay' and manual then raise exception 'Reopen the manually settled expense before correcting your repayment'; end if;
      if p_action='repay' then
        already_paid := coalesce((entry->'repaymentCents'->>repayment_actor::text)::bigint,0); remaining := share-already_paid;
        amount := case when p_payload ? 'amountCents' then (p_payload->>'amountCents')::numeric else remaining end;
        if amount is null or amount<>trunc(amount) or amount<=0 or amount>remaining or amount>9007199254740991 then raise exception 'Repayment must be positive integer cents within your remaining share'; end if;
        insert into public.expense_payments(household_id,expense_id,actor_id,amount_cents,payment_date,recorded_by)
          values(p_household_id,p_expense_id,repayment_actor,amount::bigint,public.expense_local_payment_date(p_household_id,p_payload->>'date'),case when repayment_actor<>actor then actor else null end) returning * into payment;
        event_summary := 'Recorded repayment';
      else
        if p_payload ? 'paymentId' then
          select * into payment from public.expense_payments where id=(p_payload->>'paymentId')::uuid and household_id=p_household_id and expense_id=p_expense_id and actor_id=repayment_actor and coalesce(recorded_by,actor_id)=actor and reversed_at is null for update;
        else
          select * into payment from public.expense_payments where household_id=p_household_id and expense_id=p_expense_id and actor_id=repayment_actor and coalesce(recorded_by,actor_id)=actor and reversed_at is null order by recorded_at desc,id desc limit 1 for update;
        end if;
        if payment.id is null then raise exception 'Your active repayment no longer exists' using errcode='42501'; end if;
        update public.expense_payments set reversed_at=clock_timestamp(),reversed_by=actor where id=payment.id;
        insert into public.expense_legacy_correction_barriers(expense_id,household_id,repayment_actor_ids) values(p_expense_id,p_household_id,array[repayment_actor]) on conflict(expense_id) do update set repayment_actor_ids=(select array_agg(distinct id) from unnest(expense_legacy_correction_barriers.repayment_actor_ids || array[repayment_actor]) id),updated_at=clock_timestamp();
        event_summary := 'Reversed repayment';
      end if;
      event_amount := payment.amount_cents; event_payment := payment.id;
      entry := entry || jsonb_build_object('financialHistory',true);
    end if;
    entry := public.expense_payment_projection(p_household_id,p_expense_id,entry) || jsonb_build_object('updatedAt',now_text);
    if (entry->>'settled')::boolean then entry := entry || jsonb_build_object('resolvedAt',coalesce(old_row.entry->>'resolvedAt',now_text)); else entry := entry-'resolvedAt'; end if;
    update public.expenses set paid_by=(entry->>'paidBy')::uuid,amount_cents=(entry->>'amountCents')::bigint,expense_date=(entry->>'date')::date,settled=(entry->>'settled')::boolean,entry=entry,updated_at=clock_timestamp(),version=old_row.version+1 where id=p_expense_id returning * into new_row;
  end if;
  insert into public.expense_activity(household_id,expense_id,actor_id,action,amount_cents,payment_id,summary,operation_id)
    values(p_household_id,p_expense_id,actor,event_action,event_amount,event_payment,event_summary,p_operation_id);
  response := jsonb_build_object('expense',to_jsonb(new_row),'deleted',false,'id',p_expense_id);
  update public.expense_operation_receipts r set response=response where r.household_id=p_household_id and r.operation_id=p_operation_id;
  perform set_config('sweetmate.expense_operation','',true);
  return response;
end $$;
revoke all on function public.canonical_expense_entry(uuid,text,uuid,jsonb,boolean),public.sanitize_deleted_member_write(),public.expense_payment_projection(uuid,text,jsonb),public.protect_expense_payment_history() from public,anon,authenticated;
revoke all on function public.mutate_expense(uuid,uuid,text,text,jsonb,bigint) from public,anon;
grant execute on function public.mutate_expense(uuid,uuid,text,text,jsonb,bigint) to authenticated;

select public.install_app_write_pause_triggers();
notify pgrst,'reload schema';
COMMIT;
