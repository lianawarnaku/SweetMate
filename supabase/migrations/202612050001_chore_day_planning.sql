-- Stable weekly assignments with independent preferred/planned days.
create table public.chore_day_preferences (
 household_id uuid not null references public.households(id) on delete cascade,
 member_id uuid not null references auth.users(id) on delete cascade,
 effective_on date not null,
 preferred_days smallint[] not null default '{}',
 avoid_days smallint[] not null default '{}',
 primary key(household_id,member_id,effective_on),
 check(preferred_days <@ array[0,1,2,3,4,5,6]::smallint[] and avoid_days <@ array[0,1,2,3,4,5,6]::smallint[] and not preferred_days && avoid_days and not avoid_days @> array[0,1,2,3,4,5,6]::smallint[])
);
alter table public.chore_day_preferences enable row level security;
create policy "Active household reads chore days" on public.chore_day_preferences for select to authenticated using(exists(select 1 from public.household_members m where m.household_id=chore_day_preferences.household_id and m.user_id=auth.uid() and m.status='active'));
create table public.chore_planned_days (
 chore_id text primary key references public.chores(id) on delete cascade,
 household_id uuid not null references public.households(id) on delete cascade,
 member_id uuid not null references auth.users(id) on delete cascade,
 planned_date date not null
);
alter table public.chore_planned_days enable row level security;
create policy "Active household reads planned days" on public.chore_planned_days for select to authenticated using(exists(select 1 from public.household_members m where m.household_id=chore_planned_days.household_id and m.user_id=auth.uid() and m.status='active'));
revoke all on public.chore_day_preferences,public.chore_planned_days from anon,authenticated;
grant select on public.chore_day_preferences,public.chore_planned_days to authenticated;
create function public.save_chore_day_preferences(target_household_id uuid, preferred_days smallint[], avoid_days smallint[])
returns void language plpgsql security definer set search_path=public as $$
declare starts date; zone text;
begin
 if auth.uid() is null or not exists(select 1 from household_members where household_id=target_household_id and user_id=auth.uid() and status='active') then raise exception 'Active membership required'; end if;
 if preferred_days is null or avoid_days is null or array_position(preferred_days,null) is not null or array_position(avoid_days,null) is not null then raise exception 'Invalid days'; end if;
 select coalesce(array_agg(distinct d order by d),'{}'::smallint[]) into preferred_days from unnest(preferred_days) d;
 select coalesce(array_agg(distinct d order by d),'{}'::smallint[]) into avoid_days from unnest(avoid_days) d;
 select timezone into zone from households where id=target_household_id;
 starts:=date_trunc('week',now() at time zone zone)::date+7;
 insert into chore_day_preferences values(target_household_id,auth.uid(),starts,preferred_days,avoid_days)
 on conflict(household_id,member_id,effective_on) do update set preferred_days=excluded.preferred_days,avoid_days=excluded.avoid_days;
end $$;
create function public.move_chore_planned_day(target_chore_id text, target_day date)
returns void language plpgsql security definer set search_path=public as $$
declare c public.chores%rowtype; zone text; starts date;
begin
 select * into c from chores where id=target_chore_id for update;
 if not found or auth.uid() is null or c.assigned_to is distinct from auth.uid() or not exists(select 1 from household_members where household_id=c.household_id and user_id=auth.uid() and status='active') then raise exception 'Only the assigned active member can move this turn'; end if;
 if c.completed or c.skipped_at is not null or c.recurring is distinct from 'weekly' or c.source_key is null or c.assignment_locked then raise exception 'This chore has a fixed schedule'; end if;
 select timezone into zone from households where id=c.household_id;
 starts:=date_trunc('week',coalesce(c.scheduled_date,(c.due_date at time zone zone)::date)::timestamp)::date;
 if target_day is null or target_day<starts or target_day>starts+6 or target_day<(now() at time zone zone)::date then raise exception 'Choose a remaining day in this assignment week'; end if;
 insert into chore_planned_days values(c.id,c.household_id,auth.uid(),target_day) on conflict(chore_id) do update set member_id=excluded.member_id,planned_date=excluded.planned_date;
end $$;
revoke all on function public.save_chore_day_preferences(uuid,smallint[],smallint[]),public.move_chore_planned_day(text,date) from public,anon;
grant execute on function public.save_chore_day_preferences(uuid,smallint[],smallint[]),public.move_chore_planned_day(text,date) to authenticated;
alter publication supabase_realtime add table public.chore_day_preferences,public.chore_planned_days;

-- Daily chores reset at household midnight; other cadences retain carryover.
create or replace function public.enforce_single_chore_obligation()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  other public.chores%rowtype;
  config jsonb;
  zone text;
  next_day date;
  daily_reset boolean;
  turn_start date;
  turn_end date;
  weekly_reset boolean;
begin
  new.chore_definition_id := coalesce(new.chore_definition_id,
    case when new.source_key is not null then 'source:' || new.source_key else 'series:' || coalesce(new.recurrence_series_id,new.id) end);
  perform pg_advisory_xact_lock(hashtextextended(new.household_id::text || ':' || new.chore_definition_id,0));
  select timezone into zone from public.households where id=new.household_id;
  next_day := coalesce(new.scheduled_date,(new.due_date at time zone zone)::date);
  select c.chore_definition into config from public.chores c
    where c.household_id=new.household_id and c.chore_definition_id=new.chore_definition_id and c.id<>new.id and c.chore_definition is not null
    order by c.chore_definition->>'updatedAt' desc,c.chore_definition->>'seriesId' limit 1;
  if config is not null and (new.chore_definition is null or config->>'updatedAt' > new.chore_definition->>'updatedAt') then new.chore_definition:=config; end if;
  if new.chore_definition is not null and new.chore_definition->>'id' is distinct from new.chore_definition_id then
    raise exception 'Shared chore identity does not match its definition';
  end if;
  daily_reset := coalesce(new.chore_definition->>'recurring',new.recurring)='daily';
  weekly_reset := coalesce(new.chore_definition->>'recurring',new.recurring)='weekly' and new.source_key is not null and not coalesce(new.assignment_locked,false);
  turn_start:=case when weekly_reset then date_trunc('week',next_day::timestamp)::date else next_day end;
  turn_end:=case when weekly_reset then turn_start+6 else next_day end;
  -- Daily/weekly history resets only after its household window closes.
  if (daily_reset or weekly_reset) and not new.completed then
    if turn_end < (now() at time zone zone)::date then
      new.skipped_at:=coalesce(new.skipped_at,now()); new.skipped_reason:='outstanding';
      return new;
    elsif (now() at time zone zone)::date between turn_start and turn_end then
      update public.chores set skipped_at=now(),skipped_reason='outstanding',updated_at=now()
        where household_id=new.household_id and chore_definition_id=new.chore_definition_id
          and id<>new.id and not completed and skipped_at is null
          and coalesce(scheduled_date,(due_date at time zone zone)::date)<turn_start;
      if new.skipped_reason='outstanding' then new.skipped_at:=null; new.skipped_reason:=null; end if;
    end if;
  end if;
  -- Other skipped turns remain permanent, including on old clients.
  if tg_op='UPDATE' and old.skipped_reason='outstanding' and not ((daily_reset or weekly_reset) and (now() at time zone zone)::date between turn_start and turn_end) then
    new.skipped_at:=old.skipped_at; new.skipped_reason:=old.skipped_reason;
    new.completed:=false; new.completed_at:=null; new.completed_by_user_id:=null;
  end if;
  if new.completed or new.skipped_at is not null then return new; end if;
  if new.chore_definition->>'endsOn' is not null and next_day >= (new.chore_definition->>'endsOn')::date then
    new.skipped_at:=now(); new.skipped_reason:='outstanding'; new.updated_at:=now(); return new;
  end if;
  if (tg_op='INSERT' or old.skipped_reason='schedule-replaced') and exists (
    select 1 from public.chores c where c.household_id=new.household_id and c.chore_definition_id=new.chore_definition_id
      and c.id<>new.id and c.completed and c.completed_at is not null and (c.completed_at at time zone zone)::date >= next_day
  ) then
    new.skipped_at:=now(); new.skipped_reason:='outstanding'; new.updated_at:=now(); return new;
  end if;
  if new.assigned_to is not null and not exists(select 1 from public.household_members where household_id=new.household_id and user_id=new.assigned_to and status='active') then
    new.assigned_to:=null; new.assignment_mode:='unassigned';
  end if;
  select * into other from public.chores c
    where c.household_id=new.household_id and c.chore_definition_id=new.chore_definition_id and c.id<>new.id and not c.completed and c.skipped_at is null
    order by coalesce(c.scheduled_date,(c.due_date at time zone zone)::date),c.created_at,c.id limit 1;
  if found then
    if (next_day,new.created_at,new.id) < (coalesce(other.scheduled_date,(other.due_date at time zone zone)::date),other.created_at,other.id) then
      update public.chores set skipped_at=now(),skipped_reason=case when coalesce(scheduled_date,(due_date at time zone zone)::date) > (now() at time zone zone)::date then 'schedule-replaced' else 'outstanding' end,updated_at=now()
        where id=other.id;
    else
      new.skipped_at:=now(); new.skipped_reason:=case when next_day > (now() at time zone zone)::date then 'schedule-replaced' else 'outstanding' end;
      new.updated_at:=now();
    end if;
  end if;
  return new;
end $$;

notify pgrst,'reload schema';
