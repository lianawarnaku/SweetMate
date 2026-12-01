begin;
do $$
declare actor uuid:=gen_random_uuid(); home uuid:=gen_random_uuid(); missing text:='missing-'||gen_random_uuid();
 item text:='orphan-'||gen_random_uuid(); list text:='valid-'||gen_random_uuid(); batch_list text:='batch-'||gen_random_uuid();
 op uuid:=gen_random_uuid(); request jsonb; result jsonb; baseline integer;
begin
 insert into auth.users(id,email) values(actor,actor||'@constraint.invalid');
 insert into public.households(id,name,invite_code,created_by) values(home,'Constraint fixture',home::text,actor);
 insert into public.household_members(household_id,user_id,display_name,role,status) values(home,actor,'Fixture','owner','active');
 perform set_config('request.jwt.claim.sub',actor::text,true);
 request:=jsonb_build_object('name','shopping_items','method','POST','rpc',false,'body',jsonb_build_object('id',item,'household_id',home,'list_id',missing,'name','Fixture item','sort_order',0,'entry','{}'::jsonb),'query','[]'::jsonb,'prefer','return=representation','accept','');
 result:=public.execute_app_operation(op,request);
 if result->>'status'<>'422' or result->'data'->>'code'<>'23503' then raise exception 'FK rejection must be reviewable: %',result; end if;
 if exists(select 1 from public.shopping_items where id=item) or exists(select 1 from public.app_operation_receipts where operation_id=op) then raise exception 'Rejected item or false success receipt survived'; end if;
 -- Parent creation can later make the original operation valid; no rewritten ID.
 insert into public.shopping_lists(id,household_id,name,sort_order,entry) values(missing,home,'Recovered parent',0,'{}');
 result:=public.execute_app_operation(op,request);
 if result->>'status'<>'201' then raise exception 'Original ID/payload could not retry after parent recovery: %',result; end if;
 if public.execute_app_operation(op,request)<>result then raise exception 'Committed receipt replay changed'; end if;
 select count(*) into baseline from public.app_operation_receipts;
 result:=public.execute_app_operation(gen_random_uuid(),jsonb_build_object('name','batch','method','POST','rpc',true,'body',jsonb_build_array(
  jsonb_build_object('name','shopping_lists','method','POST','rpc',false,'body',jsonb_build_object('id',batch_list,'household_id',home,'name','Must roll back','sort_order',0,'entry','{}'::jsonb),'query','[]'::jsonb,'prefer','','accept',''),
  jsonb_set(jsonb_set(request,'{body,list_id}',to_jsonb(list)),'{body,id}',to_jsonb(item||'-batch'))
 ),'query','[]'::jsonb,'prefer','','accept',''));
 if result->>'status'<>'422' then raise exception 'Failed batch reported success: %',result; end if;
 if exists(select 1 from public.shopping_lists where id=batch_list) or (select count(*) from public.app_operation_receipts)<>baseline then raise exception 'Failed batch left partial changes/receipts'; end if;
end $$;
rollback;
