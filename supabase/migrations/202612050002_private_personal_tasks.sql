-- SweetMate-only personal tasks: never included in Google sync or shared busy status.
create table public.private_personal_tasks (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(btrim(title)) between 1 and 160),
 task_date date,
 task_time time,
 timezone text not null,
 starts_at timestamptz,
 completed_at timestamptz,
 revision integer not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check((task_time is null and starts_at is null) or (task_date is not null and task_time is not null and starts_at is not null))
);
alter table public.private_personal_tasks enable row level security;
create policy "Personal tasks belong only to their owner" on public.private_personal_tasks for select to authenticated using(user_id=auth.uid());
revoke all on public.private_personal_tasks from anon,authenticated;
grant select on public.private_personal_tasks to authenticated;
grant all on public.private_personal_tasks to service_role;
create function public.mutate_private_personal_task(task_id uuid, command text, details jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=public as $$
declare previous public.private_personal_tasks; saved public.private_personal_tasks; t text; d date; clock time; zone text; instant timestamptz;
begin
 if auth.uid() is null or task_id is null or command is null or command not in ('create','update','delete') or details is null or jsonb_typeof(details)<>'object' then raise exception 'Invalid personal task request';end if;
 perform pg_advisory_xact_lock(hashtextextended('personal-task:'||task_id::text,0));
 select * into previous from private_personal_tasks where id=task_id for update;
 if found and previous.user_id<>auth.uid() then raise exception 'Personal task unavailable';end if;
 if command<>'create' then
  if previous.id is null then raise exception 'Personal task unavailable';end if;
  if (details->>'revision')::integer is distinct from previous.revision then raise sqlstate 'PT409' using message='This personal task changed on another device. Reopen it before trying again.';end if;
 end if;
 if command='delete' then delete from private_personal_tasks where id=task_id and user_id=auth.uid();return jsonb_build_object('deleted',task_id);end if;
 t:=case when details?'title' then btrim(details->>'title') else previous.title end;
 d:=case when details?'date' then nullif(details->>'date','')::date else previous.task_date end;
 clock:=case when details?'time' then nullif(details->>'time','')::time else previous.task_time end;
 zone:=coalesce(nullif(details->>'timezone',''),previous.timezone,'UTC');
 if t is null or length(t) not between 1 and 160 or not exists(select 1 from pg_timezone_names where name=zone) or (clock is not null and d is null) or (clock is not null and extract(second from clock)<>0) then raise exception 'Enter a title, valid date/time, and timezone';end if;
 instant:=case when clock is null then null else (d+clock) at time zone zone end;
 if clock is not null and (instant at time zone zone)::time<>clock then raise exception 'That time does not exist on this date due to a clock change. Choose another time.';end if;
 if command='create' and previous.id is not null then
  if (previous.title,previous.task_date,previous.task_time,previous.timezone) is distinct from (t,d,clock,zone) then raise sqlstate 'PT409' using message='This task was already saved. Open it in My Sweet to edit it.';end if;
  return to_jsonb(previous);
 end if;
 if command='create' then
  insert into private_personal_tasks(id,user_id,title,task_date,task_time,timezone,starts_at) values(task_id,auth.uid(),t,d,clock,zone,instant) returning * into saved;
 else
  if details?'completed' and jsonb_typeof(details->'completed')<>'boolean' then raise exception 'Invalid completion';end if;
  update private_personal_tasks set title=t,task_date=d,task_time=clock,timezone=zone,starts_at=instant,
   completed_at=case when details?'completed' then case when (details->>'completed')::boolean then coalesce(completed_at,now()) else null end else completed_at end,
   revision=revision+1,updated_at=now() where id=task_id and user_id=auth.uid() returning * into saved;
 end if;
 return to_jsonb(saved);
end $$;
revoke all on function public.mutate_private_personal_task(uuid,text,jsonb) from public,anon;
grant execute on function public.mutate_private_personal_task(uuid,text,jsonb) to authenticated;
alter publication supabase_realtime add table public.private_personal_tasks;
notify pgrst,'reload schema';
