begin;
do $$
declare a uuid:=gen_random_uuid();b uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();home uuid:=gen_random_uuid();expense text:='reminder-'||gen_random_uuid();borrow text:='reminder-'||gen_random_uuid();private_id uuid:=gen_random_uuid();items jsonb;settings jsonb;job jsonb;tz text;other_count integer;failed boolean;
begin
 insert into auth.users(id,email) values(a,a||'@reminder.invalid'),(b,b||'@reminder.invalid'),(outsider,outsider||'@reminder.invalid');
 insert into public.households(id,name,invite_code,created_by) values(home,'Reminder fixture',home::text,a);
 insert into public.household_members(household_id,user_id,display_name,role,status) values(home,a,'Payer','owner','active'),(home,b,'Borrower','member','active');
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.mutate_expense(home,gen_random_uuid(),'create',expense,jsonb_build_object('title','Reminder fixture only','category','other','paidBy',a,'amountCents',1800,'amount',18,'date',current_date,'splitMode','exact','sharedWith',jsonb_build_array(b),'allocations',jsonb_build_array(jsonb_build_object('participantId',b,'amountCents',1800))));
 update public.expenses set created_at=now()-interval '12 days' where id=expense;
 insert into public.shared_borrow_items(id,household_id,creator_id,owner_id,borrowed_from,borrowed_by,due_date,entry)
 values(borrow,home,a,a,a,b,now()-interval '3 days',jsonb_build_object('visibility','shared','item','Fixture charger','borrowedAt',now()-interval '10 days'));
 insert into public.private_borrow_items(id,household_id,owner_id,entry,created_at) values(private_id,home,b,jsonb_build_object('visibility','private','creatorId',b,'ownerId',b,'householdId',home,'item','Private fixture','borrowedBy',b,'borrowedFrom','other','borrowedAt',now()-interval '15 days','dueDate','','returned',false),now()-interval '15 days');
 perform set_config('request.jwt.claim.sub',b::text,true);
 settings:=public.get_outstanding_reminders();items:=settings->'items';
 if jsonb_array_length(items)<>3 then raise exception 'Expected expense, shared borrow and private no-date borrow: %',items;end if;
 if (settings->'settings'->>'expenses')::boolean or (settings->'settings'->>'borrowing')::boolean then raise exception 'Reminders must default off';end if;
 if not exists(select 1 from jsonb_array_elements(items)i where i->>'id'=expense and (i->>'amount_cents')::int=1800 and i->>'role'='recipient') then raise exception 'Wrong debtor/remaining amount';end if;
 if jsonb_array_length(public.outstanding_items_for(outsider))<>0 then raise exception 'Outsider read reminders';end if;
 if exists(select 1 from jsonb_array_elements(public.outstanding_items_for(a))i where i->>'id'=private_id::text) then raise exception 'Private borrowing leaked to payer';end if;
 -- A partial payment changes the remaining share without resetting its age.
 perform public.mutate_expense(home,gen_random_uuid(),'repay',expense,jsonb_build_object('amountCents',300,'date',current_date));
 if not exists(select 1 from jsonb_array_elements(public.outstanding_items_for(b))i where i->>'id'=expense and (i->>'amount_cents')::int=1500 and (i->>'age_days')::int>=11) then raise exception 'Partial payment reset age or wrong remainder';end if;
 update public.expenses set created_at=now()-interval '6 days' where id=expense;
 update public.shared_borrow_items set due_date=now()-interval '1 day' where id=borrow;
 if exists(select 1 from jsonb_array_elements(public.outstanding_items_for(b))i where i->>'id' in (expense,borrow)) then raise exception 'Reminder appeared before age threshold';end if;
 update public.expenses set created_at=now()-interval '12 days' where id=expense;
 update public.shared_borrow_items set due_date=now()-interval '3 days' where id=borrow;
 settings:=public.snooze_outstanding_reminder('expense',expense);
 if not exists(select 1 from jsonb_array_elements(settings->'items')i where i->>'id'=expense and (i->>'snoozed_until')::timestamptz>now()+interval '6 days') then raise exception 'Snooze failed';end if;
 -- Daytime in a real timezone, independent of the test runner's clock.
 select name into tz from pg_timezone_names where extract(hour from now() at time zone name)=10 limit 1;
 perform public.set_outstanding_reminders(true,true,coalesce(tz,'UTC'));
 perform public.register_push_device(gen_random_uuid(),'ExpoPushToken[reminder-test-'||replace(b::text,'-','')||']','ios');
 if exists(select 1 from jsonb_array_elements(public.claim_outstanding_reminders())j where j->>'user_id'=b::text) then raise exception 'Launch grace period ignored';end if;
 update public.outstanding_reminder_settings set eligible_after=now()-interval '1 day' where user_id=b;
 select j into job from jsonb_array_elements(public.claim_outstanding_reminders())j where j->>'user_id'=b::text;
 if job is null then raise exception 'Eligible reminder not claimed';end if;
 if (public.outstanding_delivery_payload((job->>'id')::uuid)->>'count')::int<>2 then raise exception 'Snoozed expense included in push';end if;
 if exists(select 1 from jsonb_array_elements(public.claim_outstanding_reminders())j where j->>'user_id'=b::text) then raise exception 'Weekly cap ignored';end if;
 perform public.set_outstanding_reminders(false,false,coalesce(tz,'UTC'));
 if public.outstanding_delivery_payload((job->>'id')::uuid) is not null then raise exception 'Opt-out after claim ignored';end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 failed:=false;begin perform public.snooze_outstanding_reminder('expense',expense);exception when insufficient_privilege then failed:=true;end;if not failed then raise exception 'Payer snoozed debtor reminder';end if;
 update public.shared_borrow_items set returned=true where id=borrow;
 if exists(select 1 from jsonb_array_elements(public.outstanding_items_for(b))i where i->>'id'=borrow) then raise exception 'Returned item remained eligible';end if;
 update public.expenses set settled=true where id=expense;
 if exists(select 1 from jsonb_array_elements(public.outstanding_items_for(b))i where i->>'id'=expense) then raise exception 'Settled expense remained eligible';end if;
 if has_function_privilege('authenticated','public.claim_outstanding_reminders()','execute') or has_function_privilege('authenticated','public.outstanding_items_for(uuid)','execute') or has_table_privilege('authenticated','public.outstanding_reminder_snoozes','update') then raise exception 'Reminder privilege leak';end if;
end $$;
rollback;
