-- Manual nudges only. Additive preparation; do not deploy with an unreviewed batch.
begin;
create table public.notification_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 chores boolean not null default true, expenses boolean not null default true,
 housemate_nudges boolean not null default true, prompt_seen boolean not null default false,
 quiet_enabled boolean not null default true,
 quiet_start integer not null default 1320 check(quiet_start between 0 and 1439),
 quiet_end integer not null default 480 check(quiet_end between 0 and 1439),
 timezone text not null default 'UTC', updated_at timestamptz not null default now(),
 check(not quiet_enabled or quiet_start<>quiet_end)
);
alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from public,anon,authenticated;
create function public.get_notification_preferences() returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
 select to_jsonb(p)-'user_id' from public.notification_preferences p where user_id=auth.uid();
$$;
create function public.initialize_notification_preferences(p_timezone text) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null then raise exception 'Sign in to change notifications' using errcode='42501'; end if;
 if not exists(select 1 from pg_timezone_names where name=p_timezone) then raise exception 'Choose a valid timezone' using errcode='22023'; end if;
 insert into public.notification_preferences(user_id,timezone) values(auth.uid(),p_timezone) on conflict(user_id) do nothing;
 return (select to_jsonb(p)-'user_id' from public.notification_preferences p where user_id=auth.uid());
end $$;
create function public.set_notification_preferences(p_preferences jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare p public.notification_preferences; key text;
begin
 if auth.uid() is null then raise exception 'Sign in to change notifications' using errcode='42501'; end if;
 if p_preferences is null or jsonb_typeof(p_preferences)<>'object' then raise exception 'Invalid notification settings' using errcode='22023'; end if;
 foreach key in array array['chores','expenses','housemate_nudges','prompt_seen','quiet_enabled'] loop
  if p_preferences ? key and jsonb_typeof(p_preferences->key)<>'boolean' then raise exception 'Invalid notification switch' using errcode='22023'; end if;
 end loop;
 if p_preferences ? 'timezone' and not exists(select 1 from pg_timezone_names where name=p_preferences->>'timezone') then raise exception 'Choose a valid timezone' using errcode='22023'; end if;
 insert into public.notification_preferences(user_id,chores,expenses,housemate_nudges,prompt_seen,quiet_enabled,quiet_start,quiet_end,timezone)
 values(auth.uid(),coalesce((p_preferences->>'chores')::boolean,true),coalesce((p_preferences->>'expenses')::boolean,true),coalesce((p_preferences->>'housemate_nudges')::boolean,true),coalesce((p_preferences->>'prompt_seen')::boolean,false),coalesce((p_preferences->>'quiet_enabled')::boolean,true),coalesce((p_preferences->>'quiet_start')::integer,1320),coalesce((p_preferences->>'quiet_end')::integer,480),coalesce(p_preferences->>'timezone','UTC'))
 on conflict(user_id) do update set
 chores=case when p_preferences ? 'chores' then excluded.chores else notification_preferences.chores end,
 expenses=case when p_preferences ? 'expenses' then excluded.expenses else notification_preferences.expenses end,
 housemate_nudges=case when p_preferences ? 'housemate_nudges' then excluded.housemate_nudges else notification_preferences.housemate_nudges end,
 prompt_seen=case when p_preferences ? 'prompt_seen' then excluded.prompt_seen else notification_preferences.prompt_seen end,
 quiet_enabled=case when p_preferences ? 'quiet_enabled' then excluded.quiet_enabled else notification_preferences.quiet_enabled end,
 quiet_start=case when p_preferences ? 'quiet_start' then excluded.quiet_start else notification_preferences.quiet_start end,
 quiet_end=case when p_preferences ? 'quiet_end' then excluded.quiet_end else notification_preferences.quiet_end end,
 timezone=case when p_preferences ? 'timezone' then excluded.timezone else notification_preferences.timezone end,
 updated_at=clock_timestamp() returning * into p;
 return to_jsonb(p)-'user_id';
end $$;
revoke all on function public.initialize_notification_preferences(text) from public,anon;
grant execute on function public.initialize_notification_preferences(text) to authenticated;
create table public.notification_device_status (
 installation_id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 permission text not null check(permission in ('enabled','disabled','not_requested','quiet','unavailable')),
 checked_at timestamptz not null default now()
);
alter table public.notification_device_status enable row level security;
revoke all on public.notification_device_status from public,anon,authenticated;
create function public.record_notification_permission(p_installation_id uuid,p_permission text) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null then raise exception 'Sign in to update notification status' using errcode='42501'; end if;
 insert into public.notification_device_status(installation_id,user_id,permission) values(p_installation_id,auth.uid(),p_permission)
 on conflict(installation_id) do update set user_id=excluded.user_id,permission=excluded.permission,checked_at=clock_timestamp();
end $$;
revoke all on function public.record_notification_permission(uuid,text) from public,anon;
grant execute on function public.record_notification_permission(uuid,text) to authenticated;
create function public.get_household_notification_status(p_household_id uuid)
returns table(user_id uuid,status text) language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
 if not public.is_household_member(p_household_id) then raise exception 'Active household membership required' using errcode='42501'; end if;
 return query select m.user_id,case
 when not coalesce(p.housemate_nudges,true) or not(coalesce(p.chores,true) or coalesce(p.expenses,true)) then 'off'
 when exists(select 1 from public.push_devices d where d.user_id=m.user_id and d.updated_at>now()-interval '24 hours' and d.enabled and exists(select 1 from public.notification_device_status ds where ds.installation_id=d.installation_id and ds.user_id=d.user_id and ds.permission='enabled' and ds.checked_at>now()-interval '24 hours')) then 'on'
 when exists(select 1 from public.push_devices d where d.user_id=m.user_id and d.updated_at>now()-interval '24 hours' and not d.enabled) then 'off'
 when exists(select 1 from public.notification_device_status ds where ds.user_id=m.user_id and ds.checked_at>now()-interval '24 hours' and ds.permission in ('disabled','not_requested','quiet')) then 'off'
 else 'unknown' end
 from public.household_members m left join public.notification_preferences p on p.user_id=m.user_id
 where m.household_id=p_household_id and m.status='active';
end $$;
revoke all on function public.get_notification_preferences(),public.set_notification_preferences(jsonb),public.get_household_notification_status(uuid) from public,anon;
grant execute on function public.get_notification_preferences(),public.set_notification_preferences(jsonb),public.get_household_notification_status(uuid) to authenticated;

alter table public.nudges alter column chore_id drop not null;
alter table public.nudges add column expense_id text references public.expenses(id) on delete cascade;
alter table public.nudges add constraint nudge_exactly_one_target check(num_nonnulls(chore_id,expense_id)=1);
grant select(expense_id) on public.nudges to authenticated;
create function public.acknowledge_received_nudge(p_nudge_id uuid) returns void language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 update public.nudges set seen=true,seen_at=coalesce(seen_at,clock_timestamp())
 where id=p_nudge_id and to_member_id=auth.uid() and public.is_household_member(household_id);
 if not found then raise exception 'This nudge is not available to this account' using errcode='42501'; end if;
end $$;
revoke all on function public.acknowledge_received_nudge(uuid) from public,anon;
grant execute on function public.acknowledge_received_nudge(uuid) to authenticated;
create function public.expense_nudge_actionable(p_expense_id text,p_household uuid,p_recipient uuid) returns boolean
language sql stable security definer set search_path=pg_catalog,public as $$
 select exists(select 1 from public.expenses e cross join lateral jsonb_array_elements(coalesce(e.entry->'allocations','[]')) a
 where e.id=p_expense_id and e.household_id=p_household and not e.settled and nullif(e.entry->>'voidedAt','') is null
 and e.paid_by<>p_recipient and a->>'participantId'=p_recipient::text
 and (a->>'amountCents')::bigint>coalesce((select sum(p.amount_cents) from public.expense_payments p where p.expense_id=e.id and p.household_id=e.household_id and p.actor_id=p_recipient and p.reversed_at is null),0));
$$;
create function public.validate_expense_nudge() returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if new.expense_id is null then return new; end if;
 new.sent_at:=clock_timestamp();
 if auth.uid() is null or new.sent_by is distinct from auth.uid() or new.to_member_id=new.sent_by
 or not public.is_household_member(new.household_id)
 or not exists(select 1 from public.household_members where household_id=new.household_id and user_id=new.to_member_id and status='active')
 or not exists(select 1 from public.expenses where id=new.expense_id and household_id=new.household_id and paid_by=auth.uid())
 or not public.expense_nudge_actionable(new.expense_id,new.household_id,new.to_member_id) then
 raise exception 'Only the payer can nudge an active member with an outstanding share' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.household_id::text||new.to_member_id::text,731));
 if exists(select 1 from public.nudges n where n.to_member_id=new.to_member_id and n.sent_at>now()-interval '1 minute')
 or exists(select 1 from public.nudges n where n.to_member_id=new.to_member_id and n.expense_id=new.expense_id and n.sent_at>now()-interval '24 hours') then
 raise exception 'A nudge was already sent recently. Please give them time to respond.' using errcode='P0001'; end if;
 return new;
end $$;
create trigger validate_expense_nudge before insert on public.nudges for each row execute function public.validate_expense_nudge();
create function public.send_expense_nudge(p_expense_id text,p_recipient_id uuid,p_nudge_id uuid) returns uuid
language plpgsql security definer set search_path=pg_catalog,public as $$
declare home uuid; prior public.nudges;
begin
 if auth.uid() is null or p_nudge_id is null then raise exception 'Sign in to nudge' using errcode='42501'; end if;
 -- A lost acknowledgement must reuse the original intent ID, never send twice.
 perform pg_advisory_xact_lock(hashtextextended(p_nudge_id::text,732));
 select * into prior from public.nudges where id=p_nudge_id;
 if found then
  if prior.sent_by=auth.uid() and prior.expense_id=p_expense_id and prior.to_member_id=p_recipient_id and public.is_household_member(prior.household_id) then return prior.id; end if;
  raise exception 'Nudge request identity mismatch' using errcode='42501';
 end if;
 select household_id into home from public.expenses where id=p_expense_id and paid_by=auth.uid();
 if not found then raise exception 'Only the payer can nudge this expense' using errcode='42501'; end if;
 insert into public.nudges(id,household_id,to_member_id,expense_id,sent_by) values(p_nudge_id,home,p_recipient_id,p_expense_id,auth.uid());
 return p_nudge_id;
end $$;
revoke all on function public.send_expense_nudge(text,uuid,uuid) from public,anon;
grant execute on function public.send_expense_nudge(text,uuid,uuid) to authenticated;

create function public.nudge_push_actionable(p_nudge public.nudges) returns boolean
language sql stable security definer set search_path=pg_catalog,public as $$
 select p_nudge.dismissed_at is null and not p_nudge.seen
 and exists(select 1 from public.household_members where household_id=p_nudge.household_id and user_id=p_nudge.to_member_id and status='active')
 and exists(select 1 from public.household_members where household_id=p_nudge.household_id and user_id=p_nudge.sent_by and status='active')
 and case when p_nudge.expense_id is not null then public.expense_nudge_actionable(p_nudge.expense_id,p_nudge.household_id,p_nudge.to_member_id)
 else exists(select 1 from public.chores c where c.id=p_nudge.chore_id and c.household_id=p_nudge.household_id and not c.completed and c.skipped_at is null) end
 and coalesce((select housemate_nudges and case when p_nudge.expense_id is null then chores else expenses end from public.notification_preferences where user_id=p_nudge.to_member_id),true);
$$;
create function public.notification_quiet_now(p_user uuid) returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
 select coalesce((select quiet_enabled and case when quiet_start<quiet_end then mins>=quiet_start and mins<quiet_end else mins>=quiet_start or mins<quiet_end end
 from public.notification_preferences p cross join lateral (select extract(hour from now() at time zone p.timezone)::integer*60+extract(minute from now() at time zone p.timezone)::integer mins) t where user_id=p_user),false);
$$;
create or replace function public.claim_nudge_push_deliveries() returns setof public.nudge_push_deliveries
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 update public.nudge_push_deliveries q set state='cancelled',claim_id=null,locked_until=null
 where q.state in ('pending','receipt') and (q.created_at<now()-interval '24 hours' or q.attempts>=30 or not exists(
 select 1 from public.push_devices d join public.nudges n on n.id=q.nudge_id
 where d.id=q.device_id and d.enabled and d.user_id=q.recipient_id and d.expo_token=q.expo_token and public.nudge_push_actionable(n)));
 return query update public.nudge_push_deliveries q set claim_id=gen_random_uuid(),locked_until=now()+interval '3 minutes',attempts=attempts+1
 where q.id in(select j.id from public.nudge_push_deliveries j where j.state in('pending','receipt') and j.next_attempt_at<=now() and (j.locked_until is null or j.locked_until<now())
 and (j.state='receipt' or not public.notification_quiet_now(j.recipient_id)) order by j.next_attempt_at for update skip locked limit 50) returning q.*;
end $$;
create function public.may_send_nudge_push(p_delivery uuid,p_claim uuid) returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
 select exists(select 1 from public.nudge_push_deliveries q join public.nudges n on n.id=q.nudge_id join public.push_devices d on d.id=q.device_id
 where q.id=p_delivery and q.claim_id=p_claim and q.locked_until>now() and q.state='pending' and public.nudge_push_actionable(n) and not public.notification_quiet_now(q.recipient_id)
 and d.enabled and d.user_id=q.recipient_id and d.expo_token=q.expo_token);
$$;
revoke all on function public.expense_nudge_actionable(text,uuid,uuid),public.validate_expense_nudge(),public.nudge_push_actionable(public.nudges),public.notification_quiet_now(uuid),public.may_send_nudge_push(uuid,uuid) from public,anon,authenticated;
grant execute on function public.may_send_nudge_push(uuid,uuid) to service_role;
select public.install_app_write_pause_triggers();
notify pgrst,'reload schema';
commit;
