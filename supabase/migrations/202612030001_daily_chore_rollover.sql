-- Daily chores reset at household midnight; other cadences retain carryover.
create or replace function public.enforce_single_chore_obligation()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  other public.chores%rowtype;
  config jsonb;
  zone text;
  next_day date;
  daily_reset boolean;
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
  -- Daily history expires; today's turn can recover from legacy blocking.
  if daily_reset and not new.completed then
    if next_day < (now() at time zone zone)::date then
      new.skipped_at:=coalesce(new.skipped_at,now()); new.skipped_reason:='outstanding';
      return new;
    elsif next_day = (now() at time zone zone)::date then
      update public.chores set skipped_at=now(),skipped_reason='outstanding',updated_at=now()
        where household_id=new.household_id and chore_definition_id=new.chore_definition_id
          and id<>new.id and not completed and skipped_at is null
          and coalesce(scheduled_date,(due_date at time zone zone)::date)<next_day;
      if new.skipped_reason='outstanding' then new.skipped_at:=null; new.skipped_reason:=null; end if;
    end if;
  end if;
  -- Other skipped turns remain permanent, including on old clients.
  if tg_op='UPDATE' and old.skipped_reason='outstanding' and not (daily_reset and next_day=(now() at time zone zone)::date) then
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
