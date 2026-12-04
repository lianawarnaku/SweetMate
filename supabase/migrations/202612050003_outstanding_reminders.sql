begin;
create table public.outstanding_reminder_settings (
 user_id uuid primary key references auth.users on delete cascade,
 expenses boolean not null default false, borrowing boolean not null default false,
 timezone text not null default 'UTC', first_seen_at timestamptz not null default now(),
 eligible_after timestamptz not null default (now()+interval '7 days'), last_claimed_at timestamptz
);
create table public.outstanding_reminder_snoozes (
 user_id uuid not null references auth.users on delete cascade,
 kind text not null check(kind in ('expense','borrow')), item_id text not null,
 until_at timestamptz not null, primary key(user_id,kind,item_id)
);
create table public.outstanding_reminder_deliveries (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
 device_id uuid not null references public.push_devices on delete cascade,
 created_at timestamptz not null default now(), state text not null default 'claimed' check(state in ('claimed','sent','failed')),
 ticket_id text, finished_at timestamptz
);
alter table public.outstanding_reminder_settings enable row level security;
alter table public.outstanding_reminder_snoozes enable row level security;
alter table public.outstanding_reminder_deliveries enable row level security;
revoke all on public.outstanding_reminder_settings,public.outstanding_reminder_snoozes,public.outstanding_reminder_deliveries from public,anon,authenticated;
grant all on public.outstanding_reminder_settings,public.outstanding_reminder_snoozes,public.outstanding_reminder_deliveries to service_role;
create policy "read own reminder delivery" on public.outstanding_reminder_deliveries for select to authenticated using(user_id=auth.uid());
grant select on public.outstanding_reminder_deliveries to authenticated;

create function public.reminder_timestamp(value text) returns timestamptz language plpgsql immutable set search_path=pg_catalog as $$
begin return nullif(value,'')::timestamptz; exception when others then return null; end $$;
revoke all on function public.reminder_timestamp(text) from public,anon,authenticated;

-- Shared eligibility is used by both the app and the worker. No details go in push payloads.
create function public.outstanding_items_for(p_user uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
 with settings as (select coalesce((select timezone from public.outstanding_reminder_settings where user_id=p_user),'UTC') tz),
 expense_items as (
 select 'expense'::text kind,e.id::text id,e.household_id,e.entry->>'title' title,
  case when e.paid_by=p_user then 'owner' else 'recipient' end role,
  e.paid_by other_user,
  greatest(0,((now() at time zone s.tz)::date-(e.created_at at time zone s.tz)::date)) age_days,
  null::integer overdue_days,
  case when e.paid_by=p_user then
   (select sum(greatest(0,(a->>'amountCents')::bigint-coalesce((select sum(p.amount_cents) from public.expense_payments p where p.expense_id=e.id and p.household_id=e.household_id and p.actor_id::text=a->>'participantId' and p.reversed_at is null),0))) from jsonb_array_elements(coalesce(e.entry->'allocations','[]')) a where a->>'participantId'<>e.paid_by::text)
  else (select (a->>'amountCents')::bigint-coalesce((select sum(p.amount_cents) from public.expense_payments p where p.expense_id=e.id and p.household_id=e.household_id and p.actor_id=p_user and p.reversed_at is null),0) from jsonb_array_elements(coalesce(e.entry->'allocations','[]')) a where a->>'participantId'=p_user::text limit 1) end amount_cents
 from public.expenses e cross join settings s
 where not e.settled and nullif(e.entry->>'voidedAt','') is null
 and (now() at time zone s.tz)::date-(e.created_at at time zone s.tz)::date>=7
 and exists(select 1 from public.household_members m where m.household_id=e.household_id and m.user_id=p_user and m.status='active')
 and (e.paid_by=p_user or public.expense_nudge_actionable(e.id,e.household_id,p_user))
 ), borrows as (
 select b.id::text id,b.household_id,b.entry,b.created_at,b.borrowed_by::text borrower,b.borrowed_from::text lender,b.returned,b.due_date due
 from public.shared_borrow_items b
 union all
 select b.id::text,b.household_id,b.entry,b.created_at,b.entry->>'borrowedBy',b.entry->>'borrowedFrom',coalesce((b.entry->>'returned')::boolean,false),public.reminder_timestamp(b.entry->>'dueDate')
 from public.private_borrow_items b where b.owner_id=p_user
 ), borrow_items as (
 select 'borrow'::text kind,b.id,b.household_id,b.entry->>'item' title,
 case when b.borrower=p_user::text then 'recipient' else 'owner' end role,
 null::uuid other_user,
 greatest(0,(now() at time zone s.tz)::date-(coalesce(public.reminder_timestamp(b.entry->>'borrowedAt'),b.created_at) at time zone s.tz)::date) age_days,
 case when b.due is not null then (now() at time zone s.tz)::date-(b.due at time zone s.tz)::date end overdue_days,
 null::bigint amount_cents
 from borrows b cross join settings s
 where not b.returned and (b.borrower=p_user::text or b.lender=p_user::text)
 and exists(select 1 from public.household_members m where m.household_id=b.household_id and m.user_id=p_user and m.status='active')
 and case when b.due is not null then (now() at time zone s.tz)::date-(b.due at time zone s.tz)::date>=2
 else (now() at time zone s.tz)::date-(coalesce(public.reminder_timestamp(b.entry->>'borrowedAt'),b.created_at) at time zone s.tz)::date>=14 end
 ), items as (select * from expense_items where amount_cents>0 union all select * from borrow_items)
 select coalesce(jsonb_agg(to_jsonb(i)||jsonb_build_object('snoozed_until',(select until_at from public.outstanding_reminder_snoozes z where z.user_id=p_user and z.kind=i.kind and z.item_id=i.id)) order by age_days desc,id),'[]') from items i;
$$;
revoke all on function public.outstanding_items_for(uuid) from public,anon,authenticated;
grant execute on function public.outstanding_items_for(uuid) to service_role;

create function public.get_outstanding_reminders(p_timezone text default null) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null then raise exception 'Sign in to view reminders' using errcode='42501'; end if;
 if p_timezone is not null and not exists(select 1 from pg_timezone_names where name=p_timezone) then raise exception 'Invalid reminder timezone' using errcode='22023'; end if;
 insert into public.outstanding_reminder_settings(user_id,timezone) values(auth.uid(),coalesce(p_timezone,(select timezone from public.notification_preferences where user_id=auth.uid()),'UTC')) on conflict(user_id) do update set timezone=coalesce(p_timezone,outstanding_reminder_settings.timezone);
 return jsonb_build_object('settings',(select to_jsonb(s)-'user_id'-'last_claimed_at' from public.outstanding_reminder_settings s where user_id=auth.uid()),'items',public.outstanding_items_for(auth.uid()));
end $$;
create function public.set_outstanding_reminders(p_expenses boolean,p_borrowing boolean,p_timezone text) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null then raise exception 'Sign in to change reminders' using errcode='42501'; end if;
 if p_expenses is null or p_borrowing is null or not exists(select 1 from pg_timezone_names where name=p_timezone) then raise exception 'Invalid reminder settings' using errcode='22023'; end if;
 insert into public.outstanding_reminder_settings(user_id,expenses,borrowing,timezone) values(auth.uid(),p_expenses,p_borrowing,p_timezone)
 on conflict(user_id) do update set expenses=excluded.expenses,borrowing=excluded.borrowing,timezone=excluded.timezone;
 return public.get_outstanding_reminders();
end $$;
create function public.snooze_outstanding_reminder(p_kind text,p_item_id text) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null or not exists(select 1 from jsonb_array_elements(public.outstanding_items_for(auth.uid())) i where i->>'kind'=p_kind and i->>'id'=p_item_id and i->>'role'='recipient') then raise exception 'This reminder is not available to your account' using errcode='42501'; end if;
 insert into public.outstanding_reminder_snoozes values(auth.uid(),p_kind,p_item_id,now()+interval '7 days') on conflict(user_id,kind,item_id) do update set until_at=excluded.until_at;
 return public.get_outstanding_reminders();
end $$;
revoke all on function public.get_outstanding_reminders(text),public.set_outstanding_reminders(boolean,boolean,text),public.snooze_outstanding_reminder(text,text) from public,anon;
grant execute on function public.get_outstanding_reminders(text),public.set_outstanding_reminders(boolean,boolean,text),public.snooze_outstanding_reminder(text,text) to authenticated;

-- One claim per account in a rolling seven days, across households AND devices.
-- Claims are never retried after ambiguous transport failures, avoiding duplicate nudges.
create function public.claim_outstanding_reminders() returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare s public.outstanding_reminder_settings; d public.push_devices; items jsonb; job uuid; result jsonb:='[]';
begin
 for s in select * from public.outstanding_reminder_settings where (expenses or borrowing) and eligible_after<=now() and (last_claimed_at is null or last_claimed_at<=now()-interval '7 days') and extract(hour from now() at time zone timezone) between 10 and 17 for update skip locked limit 10 loop
  select * into d from public.push_devices where user_id=s.user_id and enabled and platform='ios' order by updated_at desc,id limit 1;
  if not found then continue; end if;
  select coalesce(jsonb_agg(i),'[]') into items from jsonb_array_elements(public.outstanding_items_for(s.user_id)) i
  where i->>'role'='recipient' and ((i->>'kind'='expense' and s.expenses) or (i->>'kind'='borrow' and s.borrowing))
   and coalesce(public.reminder_timestamp(i->>'snoozed_until'),'-infinity'::timestamptz)<=now();
  if jsonb_array_length(items)=0 then continue; end if;
  insert into public.outstanding_reminder_deliveries(user_id,device_id) values(s.user_id,d.id) returning id into job;
  update public.outstanding_reminder_settings set last_claimed_at=now() where user_id=s.user_id;
  result:=result||jsonb_build_array(jsonb_build_object('id',job,'user_id',s.user_id,'device_id',d.id,'expo_token',d.expo_token));
 end loop;
 return result;
end $$;
create function public.outstanding_delivery_payload(p_id uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare job public.outstanding_reminder_deliveries; s public.outstanding_reminder_settings; items jsonb;
begin
 select * into job from public.outstanding_reminder_deliveries where id=p_id and state='claimed' and created_at>now()-interval '10 minutes';
 if not found then return null; end if;
 select * into s from public.outstanding_reminder_settings where user_id=job.user_id;
 if not exists(select 1 from public.push_devices where id=job.device_id and user_id=job.user_id and enabled) or extract(hour from now() at time zone s.timezone) not between 10 and 17 then return null; end if;
 select coalesce(jsonb_agg(i),'[]') into items from jsonb_array_elements(public.outstanding_items_for(job.user_id)) i where i->>'role'='recipient' and ((i->>'kind'='expense' and s.expenses) or (i->>'kind'='borrow' and s.borrowing)) and coalesce(public.reminder_timestamp(i->>'snoozed_until'),'-infinity'::timestamptz)<=now();
 if jsonb_array_length(items)=0 then return null; end if;
 return jsonb_build_object('expoToken',(select expo_token from public.push_devices where id=job.device_id and user_id=job.user_id and enabled),'count',jsonb_array_length(items),'householdId',items->0->>'household_id','kind',items->0->>'kind','itemId',case when jsonb_array_length(items)=1 then items->0->>'id' else null end);
end $$;
revoke all on function public.claim_outstanding_reminders(),public.outstanding_delivery_payload(uuid) from public,anon,authenticated;
grant execute on function public.claim_outstanding_reminders(),public.outstanding_delivery_payload(uuid) to service_role;

create function public.dispatch_outstanding_reminders() returns void language plpgsql security definer set search_path='' as $$
declare project_url text; worker_token text;
begin
 if not exists(select 1 from public.outstanding_reminder_settings where expenses or borrowing) then return; end if;
 select decrypted_secret into project_url from vault.decrypted_secrets where name='nudge_push_project_url';
 select decrypted_secret into worker_token from vault.decrypted_secrets where name='nudge_push_worker_token';
 if project_url is null or worker_token is null then return; end if;
 perform net.http_post(url:=project_url||'/functions/v1/outstanding-reminders',headers:=jsonb_build_object('Authorization','Bearer '||worker_token,'Content-Type','application/json'),body:='{}'::jsonb,timeout_milliseconds:=120000);
end $$;
revoke all on function public.dispatch_outstanding_reminders() from public,anon,authenticated;
select cron.schedule('outstanding-reminders','*/15 * * * *','select public.dispatch_outstanding_reminders()');
notify pgrst,'reload schema';
commit;
