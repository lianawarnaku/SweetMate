-- Approved bathroom chores rotate only among their selected users.
begin;
lock table public.chores in share row exclusive mode;

-- A chart reviewed before bathroom membership changed must not restore its old
-- users. Also protect groups from older clients that omit eligibility metadata.
create or replace function public.validate_current_bathroom_groups(target_household_id uuid, chart_payload jsonb)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare profile jsonb; task jsonb; room text; users jsonb; expected text[]; actual text[]; room_count integer;
begin
 select state->'homeProfile' into profile from public.household_states where household_id=target_household_id;
 if profile is null or jsonb_typeof(profile)<>'object' then return; end if;
 room_count:=case when jsonb_typeof(profile#>'{roomCounts,bathroom}')='number'
   then greatest(1,least(3,floor((profile#>>'{roomCounts,bathroom}')::numeric)))::integer else 1 end;
 for task in select value from jsonb_array_elements(chart_payload->'generatedTasks') loop
  room:=substring(task->>'id' from '^setup:(bathroom-[0-9]+):');
  if room is null then continue; end if;
  if substring(room from '[0-9]+$')::numeric>room_count then
   raise exception 'Your bathroom setup changed. Rebuild and approve a new chore chart.';
  end if;
  users:=case when room_count>1 then profile->'bathroomUsers'->room else null end;
  if jsonb_typeof(users)='array' then
   select coalesce(array_agg(distinct value#>>'{}' order by value#>>'{}'),'{}') into expected from jsonb_array_elements(users);
   if jsonb_typeof(task->'eligibleMemberIds') is distinct from 'array' then
    raise exception 'Your bathroom sharing changed. Rebuild and approve a new chore chart.';
   end if;
   select coalesce(array_agg(distinct value#>>'{}' order by value#>>'{}'),'{}') into actual from jsonb_array_elements(task->'eligibleMemberIds');
   if expected is distinct from actual then raise exception 'Your bathroom sharing changed. Rebuild and approve a new chore chart.'; end if;
  elsif task ? 'eligibleMemberIds' then
   raise exception 'Your bathroom sharing changed. Rebuild and approve a new chore chart.';
  end if;
 end loop;
end $$;
revoke all on function public.validate_current_bathroom_groups(uuid,jsonb) from public,anon,authenticated;

create or replace function public.apply_approved_chore_chart(target_chart_id uuid, chore_rows jsonb)
returns void language plpgsql security definer set search_path = public
as $$
declare
  target_household_id uuid;
  proposal public.proposed_charts%rowtype;
  candidate public.chores%rowtype;
  previous public.chores%rowtype;
  task jsonb;
  expected_member text;
  expected_participants text[];
  actual_participants text[];
  task_ids text[];
  represented_task_ids text[] := '{}';
  row_ids text[] := '{}';
  incoming_row_ids text[] := '{}';
  cutover date;
  protected_series_ids text[] := '{}';
  expected_exclusions text[];
  actual_exclusions text[];
begin
  select household_id into target_household_id from public.proposed_charts where id = target_chart_id;
  if auth.uid() is null or not coalesce(public.is_household_member(target_household_id), false)
  then raise exception 'Approved household proposal not found'; end if;
  perform 1 from public.households where id = target_household_id for update;
  if not public.is_household_member(target_household_id)
  then raise exception 'Active household membership required'; end if;
  select * into proposal from public.proposed_charts where id = target_chart_id for update;
  if proposal.status <> 'approved' then raise exception 'Chart approval is required before applying chores'; end if;
  if proposal.applied_at is not null then return; end if;
  if exists (select 1 from public.proposed_charts where household_id = target_household_id and status = 'approved'
    and (created_at, id) > (proposal.created_at, proposal.id))
  then raise exception 'A newer approved chart supersedes this proposal'; end if;
  perform public.validate_chore_chart_payload(target_household_id, proposal.payload);
  perform public.validate_current_bathroom_groups(target_household_id, proposal.payload);
  if jsonb_typeof(chore_rows) is distinct from 'array' or jsonb_array_length(chore_rows) > 10000
  then raise exception 'Invalid chart chore rows'; end if;
  select ((clock_timestamp() at time zone h.timezone)::date + 1) into cutover
    from public.households h where h.id = target_household_id;
  select coalesce(array_agg(value ->> 'id'), '{}') into task_ids
    from jsonb_array_elements(proposal.payload -> 'generatedTasks');
  -- Retire replaceable future rows before inserting their replacements.
  -- Otherwise the single-obligation trigger sees the old future occurrence,
  -- skips the new anchor, and the later deletion leaves no visible chore.
  -- Any subsequent validation failure rolls the entire function call back.
  select coalesce(array_agg(value ->> 'id'), '{}') into incoming_row_ids
    from jsonb_array_elements(chore_rows);
  -- A manual lock protects the entire existing series, even when a different
  -- locked occurrence was selected as its anchor by another device.
  select coalesce(array_agg(distinct recurrence_series_id), '{}') into protected_series_ids
    from public.chores where household_id = target_household_id and assignment_locked and not completed
    and recurrence_series_id is not null
    and (recurrence_ends_on is null or recurrence_ends_on > cutover - 1);
  insert into public.retired_chore_series(household_id, recurrence_series_id, ends_before, retired_by_chart_id)
    select target_household_id, recurrence_series_id, least(min(recurrence_ends_on), cutover), target_chart_id
      from public.chores where household_id = target_household_id and source_key is not null
      and recurrence_series_id is not null
      and (not assignment_locked or recurrence_ends_on <= cutover - 1) and not (id = any(incoming_row_ids))
      and not (recurrence_series_id = any(protected_series_ids))
      group by recurrence_series_id
    on conflict (household_id, recurrence_series_id) do update
      set ends_before = least(public.retired_chore_series.ends_before, excluded.ends_before),
        retired_by_chart_id = excluded.retired_by_chart_id;
  -- Recurrence ends are exclusive. Today's existing occurrences and all
  -- completed facts remain; only future unfinished replaced rows are removed.
  delete from public.chores where household_id = target_household_id and source_key is not null
    and not completed and (not assignment_locked or recurrence_ends_on <= cutover - 1) and scheduled_date >= cutover
    and not (id = any(incoming_row_ids))
    and not coalesce(recurrence_series_id = any(protected_series_ids), false);
  update public.chores set recurrence_ends_on = least(coalesce(recurrence_ends_on, cutover), cutover), updated_at = now()
    where household_id = target_household_id and source_key is not null
    and (not assignment_locked or recurrence_ends_on <= cutover - 1) and not (id = any(incoming_row_ids))
    and not coalesce(recurrence_series_id = any(protected_series_ids), false);
  for candidate in select * from jsonb_populate_recordset(null::public.chores, chore_rows) loop
    if candidate.household_id is distinct from target_household_id or candidate.id is null
      or candidate.id = any(row_ids) or candidate.source_key is null or not (candidate.source_key = any(task_ids))
      or candidate.completed is distinct from false or candidate.completed_at is not null or candidate.completed_by_user_id is not null
    then raise exception 'Invalid or duplicate generated chore row'; end if;
    row_ids := array_append(row_ids, candidate.id);
    if not (candidate.source_key = any(represented_task_ids))
    then represented_task_ids := array_append(represented_task_ids, candidate.source_key); end if;
    select value into task from jsonb_array_elements(proposal.payload -> 'generatedTasks') where value ->> 'id' = candidate.source_key;
    select value ->> 'memberId' into expected_member from jsonb_array_elements(proposal.payload -> 'assignments')
      where (value -> 'taskIds') ? candidate.source_key;
    if candidate.assigned_to::text is distinct from expected_member
      or candidate.title is distinct from task ->> 'title'
      or candidate.recurring is distinct from task ->> 'frequency'
      or candidate.time_of_day is distinct from task ->> 'timeOfDay'
      or candidate.category is distinct from (case task ->> 'itemCategory'
        when 'living' then 'cleaning' when 'bedroom' then 'cleaning'
        when 'laundry' then 'laundry' when 'kitchen' then 'kitchen' when 'bathroom' then 'bathroom' else 'other' end)
      or candidate.points is distinct from (array[0, 5, 10, 15, 25, 30])[(task ->> 'difficulty')::int + 1]
    then raise exception 'Generated chore differs from approved task'; end if;
    select * into previous from public.chores where id = candidate.id for update;
    if found and (previous.household_id <> target_household_id or previous.completed
      or previous.source_key is distinct from candidate.source_key)
    then raise exception 'Chart cannot change history or manual chores'; end if;
    if previous.id is not null and previous.assignment_locked and (
      candidate.assigned_to is distinct from previous.assigned_to
      or candidate.assignment_mode is distinct from previous.assignment_mode
      or candidate.round_robin_participant_ids is distinct from previous.round_robin_participant_ids
      or candidate.round_robin_all_members is distinct from previous.round_robin_all_members
      or candidate.round_robin_cursor is distinct from previous.round_robin_cursor
      or candidate.due_date is distinct from previous.due_date
      or candidate.scheduled_date is distinct from previous.scheduled_date
      or candidate.recurrence_series_id is distinct from previous.recurrence_series_id
    ) then raise exception 'A manual assignment changed; rebuild the chart'; end if;
    if previous.id is not null and previous.assignment_locked then
      protected_series_ids := array_append(protected_series_ids, previous.recurrence_series_id);
    elsif candidate.materialization_starts_on is distinct from cutover
      or candidate.scheduled_date is null or candidate.scheduled_date < cutover
      or candidate.recurrence_series_id is null
    then raise exception 'New generated series must start at the future chart cutover'; end if;
    select coalesce(array_agg(value #>> '{}' order by value #>> '{}'), '{}') into expected_exclusions
      from jsonb_array_elements(coalesce(proposal.payload -> 'excludedAssignments' -> candidate.source_key, '[]'::jsonb));
    select coalesce(array_agg(member_id::text order by member_id::text), '{}') into actual_exclusions
      from unnest(candidate.excluded_participant_ids) member_id;
    if actual_exclusions is distinct from expected_exclusions
    then raise exception 'Generated chore exclusions differ from approved constraints'; end if;
    if task ? 'eligibleMemberIds' then
      if jsonb_typeof(task->'eligibleMemberIds') <> 'array'
        or exists(select 1 from jsonb_array_elements(task->'eligibleMemberIds') member where jsonb_typeof(member) <> 'string')
        or not ((task->'eligibleMemberIds') ? candidate.assigned_to::text)
      then raise exception 'Bathroom chores must be assigned to a selected bathroom user'; end if;
    end if;
    if proposal.payload -> 'pinnedAssignments' ? candidate.source_key then
      if coalesce(previous.assignment_locked, false) then
        if not candidate.assignment_locked then raise exception 'A manual assignment lock must be preserved'; end if;
      elsif candidate.assignment_mode <> 'specific-person' or candidate.assignment_locked then
        raise exception 'Generated preference pins use a specific person without a manual assignment lock';
      end if;
    else
      select coalesce(array_agg(user_id::text order by user_id::text), '{}') into expected_participants
        from public.household_members where household_id = target_household_id and status = 'active'
        and not coalesce((proposal.payload -> 'excludedAssignments' -> candidate.source_key) ? user_id::text, false)
        and (not (task ? 'eligibleMemberIds') or (task->'eligibleMemberIds') ? user_id::text);
      select coalesce(array_agg(member_id::text order by member_id::text), '{}') into actual_participants
        from unnest(candidate.round_robin_participant_ids) member_id;
      if (task ? 'eligibleMemberIds' and candidate.round_robin_all_members)
        or candidate.assignment_mode <> 'round-robin' or candidate.assignment_locked
        or expected_participants is distinct from actual_participants
        or candidate.round_robin_cursor < 0 or candidate.round_robin_cursor >= cardinality(candidate.round_robin_participant_ids)
        or candidate.round_robin_participant_ids[candidate.round_robin_cursor + 1] is distinct from candidate.assigned_to
      then raise exception 'Generated chores must rotate among eligible members'; end if;
    end if;
    candidate.creator_id := coalesce(previous.creator_id, proposal.created_by);
    candidate.created_at := coalesce(previous.created_at, now());
    candidate.updated_at := now();
    insert into public.chores select candidate.*
    on conflict (id) do update set
      title = excluded.title, description = excluded.description, assigned_to = excluded.assigned_to,
      assignment_mode = excluded.assignment_mode, round_robin_participant_ids = excluded.round_robin_participant_ids,
      round_robin_all_members = excluded.round_robin_all_members, round_robin_cursor = excluded.round_robin_cursor,
      excluded_participant_ids = excluded.excluded_participant_ids,
      due_date = excluded.due_date, initial_due_date = excluded.initial_due_date, next_due_date = excluded.next_due_date,
      scheduled_date = excluded.scheduled_date, initial_scheduled_date = excluded.initial_scheduled_date,
      monthly_anchor_day = excluded.monthly_anchor_day, excluded_occurrence_dates = excluded.excluded_occurrence_dates,
      materialization_starts_on = excluded.materialization_starts_on, recurrence_ends_on = excluded.recurrence_ends_on,
      points = excluded.points, category = excluded.category, recurring = excluded.recurring,
      recurrence_series_id = excluded.recurrence_series_id, occurrence_index = excluded.occurrence_index,
      next_occurrence_id = excluded.next_occurrence_id, time_of_day = excluded.time_of_day,
      assignment_locked = excluded.assignment_locked, chore_definition_id = excluded.chore_definition_id,
      chore_definition = excluded.chore_definition, updated_at = excluded.updated_at;
  end loop;
  if cardinality(represented_task_ids) <> cardinality(task_ids) or cardinality(row_ids) <> cardinality(task_ids)
  then raise exception 'Every approved task needs an unfinished chore occurrence'; end if;
  update public.proposed_charts set applied_at = clock_timestamp() where id = target_chart_id;
end;
$$;
notify pgrst, 'reload schema';
commit;
