begin;
do $$
declare actor uuid:=gen_random_uuid(); peer uuid:=gen_random_uuid(); home uuid:=gen_random_uuid(); root text:='weekly-'||gen_random_uuid(); today date; starts date; current_day date; saved_id text; failed boolean;
begin
 insert into auth.users(id,email) values(actor,actor||'@days.invalid'),(peer,peer||'@days.invalid');
 insert into public.households(id,name,invite_code,created_by,timezone) values(home,'Day planning fixture',home::text,actor,'America/New_York');
 insert into public.household_members(household_id,user_id,display_name,role,status) values(home,actor,'Owner','owner','active'),(home,peer,'Peer','member','active');
 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform set_config('request.headers','{"x-sweetmate-chore-policy":"single-obligation-v1","x-sweetmate-completion-policy":"completion-cas-v1"}',true);
 today:=(now() at time zone 'America/New_York')::date;
 starts:=date_trunc('week',today::timestamp)::date;
 perform public.save_chore_day_preferences(home,array[5,6]::smallint[],array[3]::smallint[]);
 if not exists(select 1 from public.chore_day_preferences where household_id=home and member_id=actor and effective_on=starts+7 and preferred_days=array[5,6]::smallint[]) then raise exception 'Preferences must start next household week'; end if;
 perform public.save_chore_day_preferences(home,array[0]::smallint[],array[3]::smallint[]);
 if (select count(*) from public.chore_day_preferences where household_id=home)<>1 then raise exception 'Retries must not duplicate preference versions'; end if;
 failed:=false;begin perform public.save_chore_day_preferences(home,array[3]::smallint[],array[3]::smallint[]);exception when others then failed:=true;end;if not failed then raise exception 'Overlapping preferences accepted';end if;
 failed:=false;begin perform public.save_chore_day_preferences(home,'{}'::smallint[],array[0,1,2,3,4,5,6]::smallint[]);exception when others then failed:=true;end;if not failed then raise exception 'No available day accepted';end if;
 -- Yesterday's weekly window expires, without changing completion history.
 insert into public.chores(id,household_id,title,assigned_to,due_date,scheduled_date,recurring,source_key,points,category) values(root||'-old',home,'Weekly clean',actor,(starts-4)::timestamp at time zone 'America/New_York',starts-4,'weekly','fixture:weekly',10,'cleaning');
 if not exists(select 1 from public.chores where id=root||'-old' and skipped_at is not null) then raise exception 'Closed weekly window must be history'; end if;
 current_day:=starts+3;
 insert into public.chores(id,household_id,title,assigned_to,due_date,scheduled_date,recurring,source_key,points,category) values(root||'-current',home,'Weekly clean',actor,current_day::timestamp at time zone 'America/New_York',current_day,'weekly','fixture:weekly',10,'cleaning');
 saved_id:=root||'-current';
 if not exists(select 1 from public.chores where id=saved_id and skipped_at is null and not completed) then raise exception 'Current weekly turn must be open even before planned day'; end if;
 perform public.move_chore_planned_day(saved_id,greatest(today,starts));
 if not exists(select 1 from public.chore_planned_days where chore_id=saved_id and planned_date=greatest(today,starts)) then raise exception 'Planned day not saved';end if;
 if (select scheduled_date from public.chores where id=saved_id)<>current_day then raise exception 'Moving must preserve occurrence identity';end if;
 failed:=false;begin perform public.move_chore_planned_day(saved_id,starts+7);exception when others then failed:=true;end;if not failed then raise exception 'Cross-week move accepted';end if;
 perform set_config('request.jwt.claim.sub',peer::text,true);
 failed:=false;begin perform public.move_chore_planned_day(saved_id,today);exception when others then failed:=true;end;if not failed then raise exception 'Peer moved another assignee turn';end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 insert into public.chores(id,household_id,title,assigned_to,due_date,scheduled_date,recurring,points,category) values(root||'-manual',home,'Fixed manual',actor,today::timestamp at time zone 'America/New_York',today,'weekly',10,'cleaning');
 failed:=false;begin perform public.move_chore_planned_day(root||'-manual',today);exception when others then failed:=true;end;if not failed then raise exception 'Fixed manual chore moved';end if;
 if has_table_privilege('authenticated','public.chore_planned_days','INSERT') or has_table_privilege('anon','public.chore_day_preferences','SELECT') then raise exception 'Day tables bypass RPC security';end if;
end $$;
rollback;
