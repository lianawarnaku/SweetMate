begin;
do $$
declare host_id uuid:=gen_random_uuid(); peer_id uuid:=gen_random_uuid(); home uuid; chart uuid; restricted boolean;
 task jsonb; payload jsonb; rows jsonb; bad jsonb; participants jsonb; chore_id text; denied boolean;
 cutover date:=(clock_timestamp() at time zone 'UTC')::date+1;
begin
 insert into auth.users(id,email) values(host_id,host_id||'@bathroom.invalid'),(peer_id,peer_id||'@bathroom.invalid');
 perform set_config('request.jwt.claim.sub',host_id::text,true);
 perform set_config('request.headers','{"x-sweetmate-chore-policy":"single-obligation-v1","x-sweetmate-completion-policy":"completion-cas-v1"}',true);
 foreach restricted in array array[true,false] loop
  home:=gen_random_uuid();chart:=gen_random_uuid();chore_id:='bathroom-chart-'||chart;
  insert into public.households(id,name,invite_code,created_by,timezone) values(home,'Bathroom groups',home::text,host_id,'UTC');
  insert into public.household_members(household_id,user_id,display_name,role,status) values(home,host_id,'Host','owner','active'),(home,peer_id,'Peer','member','active');
  task:=jsonb_build_object('id','setup:bathroom-1:bathroom:toilet:clean-toilet','title','Clean toilet (Bathroom 1)','itemCategory','bathroom','difficulty',2,'frequency','weekly','timeOfDay','any');
  if restricted then task:=task||jsonb_build_object('eligibleMemberIds',jsonb_build_array(host_id)); end if;
  participants:=case when restricted then jsonb_build_array(host_id) else jsonb_build_array(host_id,peer_id) end;
  payload:=jsonb_build_object('version',2,'rotation','round-robin','generatedTasks',jsonb_build_array(task),'assignments',jsonb_build_array(jsonb_build_object('memberId',host_id,'taskIds',jsonb_build_array(task->>'id'),'totalLoad',2),jsonb_build_object('memberId',peer_id,'taskIds','[]'::jsonb,'totalLoad',0)),'excludedAssignments','{}'::jsonb);
  insert into public.proposed_charts(id,household_id,created_by,status,payload) values(chart,home,host_id,'approved',payload);
  insert into public.proposed_chart_approvals(household_id,proposed_chart_id,member_id,approved) values(home,chart,host_id,true),(home,chart,peer_id,true);
  rows:=jsonb_build_array(jsonb_build_object('id',chore_id,'household_id',home,'creator_id',host_id,'title',task->>'title','source_key',task->>'id','assigned_to',host_id,'assignment_mode','round-robin','assignment_locked',false,'round_robin_participant_ids',participants,'round_robin_all_members',not restricted,'round_robin_cursor',0,'excluded_participant_ids','[]'::jsonb,'excluded_occurrence_dates','[]'::jsonb,'occurrence_index',0,'due_date',cutover::timestamp at time zone 'UTC','scheduled_date',cutover,'materialization_starts_on',cutover,'completed',false,'points',10,'category','bathroom','time_of_day','any','recurring','weekly','recurrence_series_id',chore_id,'initial_due_date',cutover::timestamp at time zone 'UTC','initial_scheduled_date',cutover,'chore_definition_id','source:'||(task->>'id'),'chore_definition',jsonb_build_object('id','source:'||(task->>'id'),'seriesId',chore_id,'updatedAt',clock_timestamp())));
  if restricted then
   denied:=false;
   bad:=jsonb_set(rows,'{0,round_robin_participant_ids}',jsonb_build_array(host_id,peer_id));
   begin perform public.apply_approved_chore_chart(chart,bad); exception when others then denied:=true; end;
   if not denied then raise exception 'A non-user was allowed into the bathroom rotation'; end if;
   denied:=false;
   bad:=jsonb_set(rows,'{0,round_robin_all_members}','true'::jsonb);
   begin perform public.apply_approved_chore_chart(chart,bad); exception when others then denied:=true; end;
   if not denied then raise exception 'A restricted bathroom would auto-enroll future members'; end if;
  end if;
  if restricted then
   insert into public.household_states(household_key,household_id,state,updated_by)
    values(home::text,home,jsonb_build_object('homeProfile',jsonb_build_object('housingType','apartment','items',jsonb_build_array('bathroom:Toilet'),'additionalChores','[]'::jsonb,'roomCounts',jsonb_build_object('bathroom',2),'bathroomUsers',jsonb_build_object('bathroom-1',jsonb_build_array(peer_id)))),host_id);
   denied:=false;
   begin perform public.apply_approved_chore_chart(chart,rows); exception when others then denied:=true; end;
   if not denied then raise exception 'A stale chart restored outdated bathroom users'; end if;
   update public.household_states set state=jsonb_set(state,'{homeProfile,bathroomUsers,bathroom-1}',jsonb_build_array(host_id)) where household_id=home;
   denied:=false;
   begin perform public.validate_current_bathroom_groups(home,jsonb_set(payload,'{generatedTasks,0}',task-'eligibleMemberIds')); exception when others then denied:=true; end;
   if not denied then raise exception 'An older client could omit configured bathroom restrictions'; end if;
  end if;
  perform public.apply_approved_chore_chart(chart,rows);
  if not exists(select 1 from public.chores where id=chore_id and not completed and skipped_at is null and cardinality(round_robin_participant_ids)=case when restricted then 1 else 2 end) then raise exception 'Approved bathroom rotation not persisted'; end if;
 end loop;
end $$;
rollback;
