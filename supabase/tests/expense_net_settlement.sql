begin;
do $$
declare a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();c uuid:=gen_random_uuid();outside uuid:=gen_random_uuid();home uuid:=gen_random_uuid();op uuid:=gen_random_uuid();uop uuid:=gen_random_uuid();op2 uuid:=gen_random_uuid();request jsonb;res jsonb;v jsonb;payment uuid;
 e1 text:='net-a-'||gen_random_uuid();e2 text:='net-b-'||gen_random_uuid();e3 text:='net-c-'||gen_random_uuid();e4 text:='net-d-'||gen_random_uuid();
begin
 insert into auth.users(id,email) values(a,a||'@net.invalid'),(b,b||'@net.invalid'),(c,c||'@net.invalid'),(outside,outside||'@net.invalid');
 insert into public.households(id,name,invite_code,created_by) values(home,'Net fixture',home::text,a);
 insert into public.household_members(household_id,user_id,display_name,role,status) values(home,a,'Liana','owner','active'),(home,b,'Sumi','member','active'),(home,c,'Roha','member','active');
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('role','authenticated',true);
 perform public.mutate_expense(home,gen_random_uuid(),'create',e1,jsonb_build_object('title','Groceries','category','other','paidBy',a,'amountCents',2500,'date',current_date,'sharedWith',jsonb_build_array(b,c),'allocations',jsonb_build_array(jsonb_build_object('participantId',b,'amountCents',2000),jsonb_build_object('participantId',c,'amountCents',500))));
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform public.mutate_expense(home,gen_random_uuid(),'create',e2,jsonb_build_object('title','Supplies','category','other','paidBy',b,'amountCents',1000,'date',current_date,'sharedWith',jsonb_build_array(a),'allocations',jsonb_build_array(jsonb_build_object('participantId',a,'amountCents',1000))));
 perform set_config('request.jwt.claim.sub',a::text,true);
 request:=jsonb_build_object('_expectedActorId',a,'personId',b,'obligations',jsonb_build_array(jsonb_build_object('expenseId',e1,'debtorId',b,'remainingCents',2000),jsonb_build_object('expenseId',e2,'debtorId',a,'remainingCents',1000)));
 -- Stale or incomplete reviews cannot partially settle either side.
 begin perform public.mutate_expense_net(home,gen_random_uuid(),'net_settle',e1,jsonb_set(request,'{obligations,0,remainingCents}','1900'));raise exception 'Accepted stale balances';exception when raise_exception then if sqlerrm='Accepted stale balances' then raise;end if;end;
 res:=public.mutate_expense_net(home,op,'net_settle',e1,request);
 if jsonb_array_length(res->'expenses')<>2 then raise exception 'Not all acknowledged rows returned';end if;
 if (res->'expense'->>'settled')::boolean then raise exception 'Unrelated Roha share was settled';end if;
 if (select (entry->'repaymentCents'->>b::text)::int from public.expenses where id=e1)<>2000 or (select (entry->'repaymentCents'->>a::text)::int from public.expenses where id=e2)<>1000 then raise exception 'Both obligations were not cleared';end if;
 if coalesce((select (entry->'repaymentCents'->>c::text)::int from public.expenses where id=e1),0)<>0 then raise exception 'Third roommate changed';end if;
 if not (select settled from public.expenses where id=e2) then raise exception 'Fully settled expense not resolved';end if;
 if (select sum((value->>'amountCents')::int-(value->>'offsetCents')::int) from jsonb_array_elements(res->'expense'->'entry'->'repayments'))<>1000 then raise exception 'Cash amount was overstated';end if;
 perform public.mutate_expense_net(home,op,'net_settle',e1,request);
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin perform public.mutate_expense_net(home,gen_random_uuid(),'net_undo',e1,jsonb_build_object('_expectedActorId',b,'settlementId',op));raise exception 'Other recorder reversed settlement';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 payment:=(select (p->>'id')::uuid from public.expenses e,jsonb_array_elements(e.entry->'repayments') p where e.id=e2 limit 1);
 begin perform public.mutate_expense(home,gen_random_uuid(),'undo_repay',e2,jsonb_build_object('paymentId',payment));raise exception 'Individual allocation reversed';exception when insufficient_privilege then null;end;
 res:=public.mutate_expense_net(home,uop,'net_undo',e2,jsonb_build_object('_expectedActorId',a,'settlementId',op));
 if exists(select 1 from jsonb_array_elements(res->'expenses') r where (r->>'settled')::boolean) then raise exception 'Undo did not restore balances';end if;
 -- Lost-ack replay of original settlement returns current reversed state.
 res:=public.mutate_expense_net(home,op,'net_settle',e1,request);
 if (res->'expense'->'entry'->'repaymentCents'->>b::text)::int<>0 then raise exception 'Replay reapplied a settled payment';end if;
 perform public.mutate_expense_net(home,op2,'net_settle',e1,request);
 -- Equal reciprocal debts require no cash but retain offset history.
 perform public.mutate_expense(home,gen_random_uuid(),'create',e3,jsonb_build_object('title','Equal A','category','other','paidBy',a,'amountCents',301,'date',current_date,'sharedWith',jsonb_build_array(b),'allocations',jsonb_build_array(jsonb_build_object('participantId',b,'amountCents',301))));
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform public.mutate_expense(home,gen_random_uuid(),'create',e4,jsonb_build_object('title','Equal B','category','other','paidBy',b,'amountCents',301,'date',current_date,'sharedWith',jsonb_build_array(a),'allocations',jsonb_build_array(jsonb_build_object('participantId',a,'amountCents',301))));
 perform set_config('request.jwt.claim.sub',a::text,true);
 request:=jsonb_build_object('_expectedActorId',a,'personId',b,'obligations',jsonb_build_array(jsonb_build_object('expenseId',e3,'debtorId',b,'remainingCents',301),jsonb_build_object('expenseId',e4,'debtorId',a,'remainingCents',301)));
 res:=public.mutate_expense_net(home,gen_random_uuid(),'net_settle',e3,request);
 if exists(select 1 from jsonb_array_elements(res->'expenses') r,jsonb_array_elements(r->'entry'->'repayments') p where (p->>'offsetCents')::int<>(p->>'amountCents')::int) then raise exception 'Equal debts invented cash';end if;
 perform set_config('request.jwt.claim.sub',outside::text,true);
 begin perform public.mutate_expense_net(home,gen_random_uuid(),'net_settle',e3,request);raise exception 'Outsider settled household';exception when insufficient_privilege then null;end;
 perform set_config('role','none',true);
 if (select count(*) from public.expense_payments where settlement_id=op)<>2 then raise exception 'Replay duplicated payments';end if;
 if (select count(*) from public.expense_net_settlements where household_id=home)<>3 then raise exception 'Failed request left settlement records';end if;
 perform public.prepare_account_deletion(a);perform public.finalize_account_deletion(a,null);
 if exists(select 1 from public.expense_net_settlements where recorded_by=a or person_id=a) then raise exception 'Deleted account identity remained in settlement';end if;
 if has_function_privilege('anon','public.mutate_expense_net(uuid,uuid,text,text,jsonb,bigint)','EXECUTE') or has_table_privilege('authenticated','public.expense_net_settlements','INSERT') then raise exception 'Netting access grants too wide';end if;
end $$;
rollback;
