begin;
do $$
declare actor uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); home uuid:=gen_random_uuid();
 expense text:='version-conflict-'||gen_random_uuid(); failed_op uuid:=gen_random_uuid(); payload jsonb;
begin
 insert into auth.users(id,email) values(actor,actor||'@version.invalid'),(other,other||'@version.invalid');
 insert into public.households(id,name,invite_code,created_by) values(home,'Version conflict fixture',home::text,actor);
 insert into public.household_members(household_id,user_id,display_name,role,status) values(home,actor,'Liana','owner','active'),(home,other,'Sumi','member','active');
 perform set_config('request.jwt.claim.sub',actor::text,true);
 payload:=jsonb_build_object('title','Version fixture','category','other','paidBy',actor,'amountCents',2000,'date',current_date,'sharedWith',jsonb_build_array(other),'allocations',jsonb_build_array(jsonb_build_object('participantId',other,'amountCents',2000)));
 perform public.mutate_expense(home,gen_random_uuid(),'create',expense,payload);
 perform public.mutate_expense(home,gen_random_uuid(),'update',expense,payload||'{"title":"Saved edit"}',1);
 begin
  perform public.mutate_expense(home,failed_op,'update',expense,payload||'{"title":"Stale overwrite"}',1);
  raise exception 'Stale edit was accepted';
 exception when sqlstate 'PT409' then null;
 end;
 if (select entry->>'title' from public.expenses where id=expense)<>'Saved edit' then raise exception 'Saved title changed';end if;
 if (select version from public.expenses where id=expense)<>2 then raise exception 'Stale edit advanced version';end if;
 if exists(select 1 from public.expense_operation_receipts where operation_id=failed_op) then raise exception 'Failed edit left receipt';end if;
 -- Null expected version also fails immediately; reads/next valid edit remain possible.
 begin
  perform public.mutate_expense(home,gen_random_uuid(),'update',expense,payload);
  raise exception 'Unversioned edit was accepted';
 exception when sqlstate 'PT409' then null;
 end;
 perform public.mutate_expense(home,gen_random_uuid(),'update',expense,payload||'{"title":"Next valid edit"}',2);
 if (select version from public.expenses where id=expense)<>3 then raise exception 'Valid subsequent edit failed';end if;
end $$;
rollback;
