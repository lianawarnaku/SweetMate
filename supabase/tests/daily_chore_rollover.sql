begin;
do $$
declare actor uuid:=gen_random_uuid(); home uuid:=gen_random_uuid(); today date; yesterday date; root text:='daily-'||gen_random_uuid();
begin
 insert into auth.users(id,email) values(actor,actor||'@daily.invalid');
 insert into public.households(id,name,invite_code,created_by,timezone) values(home,'Daily fixture',home::text,actor,'America/New_York');
 insert into public.household_members(household_id,user_id,display_name,role,status) values(home,actor,'Fixture','owner','active');
 today:=(now() at time zone 'America/New_York')::date; yesterday:=today-1;
 insert into public.chores(id,household_id,title,assigned_to,due_date,scheduled_date,recurring,recurrence_series_id,chore_definition_id,completed,points,category)
 values(root,home,'Daily',actor,(yesterday::timestamp at time zone 'America/New_York'),yesterday,'daily',root,root,false,10,'other');
 if not exists(select 1 from public.chores where id=root and skipped_at is not null and not completed) then raise exception 'Yesterday must expire without false completion'; end if;
 insert into public.chores(id,household_id,title,assigned_to,due_date,scheduled_date,recurring,recurrence_series_id,chore_definition_id,completed,points,category)
 values(root||'-today',home,'Daily',actor,(today::timestamp at time zone 'America/New_York'),today,'daily',root,root,false,10,'other');
 if not exists(select 1 from public.chores where id=root||'-today' and skipped_at is null and not completed) then raise exception 'Today must start open'; end if;
 update public.chores set skipped_at=now(),skipped_reason='outstanding' where id=root||'-today';
 if not exists(select 1 from public.chores where id=root||'-today' and skipped_at is null) then raise exception 'Old clients cannot skip today behind yesterday'; end if;
end $$;
rollback;
