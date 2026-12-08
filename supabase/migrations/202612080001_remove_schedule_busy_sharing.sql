begin;
-- Retain compatibility with installed builds while retiring calendar availability.
-- Private Google imports, user completion state and household mood remain intact.
update public.member_schedule_sharing set enabled=false where enabled;
create or replace function public.set_schedule_busy_sharing(target_household_id uuid,share_busy boolean)
returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or not public.is_household_member(target_household_id) then raise exception 'Active household membership required'; end if;
  -- Older clients may still send true. Never re-enable the retired feature.
  insert into public.member_schedule_sharing(household_id,user_id,enabled)
    values(target_household_id,auth.uid(),false)
    on conflict(household_id,user_id) do update set enabled=false;
end;
$$;
create or replace function public.get_household_schedule_activity(target_household_id uuid)
returns table(member_id uuid,ends_at timestamptz) language plpgsql stable security definer set search_path=public as $$
begin
  if auth.uid() is null or not public.is_household_member(target_household_id) then raise exception 'Active household membership required'; end if;
  return query select null::uuid,null::timestamptz where false;
end;
$$;
revoke all on function public.set_schedule_busy_sharing(uuid,boolean),public.get_household_schedule_activity(uuid) from public,anon;
grant execute on function public.set_schedule_busy_sharing(uuid,boolean),public.get_household_schedule_activity(uuid) to authenticated;
commit;
