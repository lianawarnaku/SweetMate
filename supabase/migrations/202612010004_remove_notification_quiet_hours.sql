-- Staged removal. Keep stored preferences and opt-outs intact for compatibility.
BEGIN;
alter table public.notification_preferences alter column quiet_enabled set default false;
create or replace function public.notification_quiet_now(p_user uuid) returns boolean
language sql stable security definer set search_path=pg_catalog,public as $$ select false; $$;
create or replace function public.set_notification_preferences(p_preferences jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare p public.notification_preferences; key text;
begin
 if auth.uid() is null then raise exception 'Sign in to change notifications' using errcode='42501'; end if;
 if p_preferences is null or jsonb_typeof(p_preferences)<>'object' then raise exception 'Invalid notification settings' using errcode='22023'; end if;
 foreach key in array array['chores','expenses','housemate_nudges','prompt_seen','quiet_enabled'] loop
  if p_preferences ? key and jsonb_typeof(p_preferences->key)<>'boolean' then raise exception 'Invalid notification switch' using errcode='22023'; end if;
 end loop;
 if p_preferences ? 'timezone' and not exists(select 1 from pg_timezone_names where name=p_preferences->>'timezone') then raise exception 'Choose a valid timezone' using errcode='22023'; end if;
 insert into public.notification_preferences(user_id,chores,expenses,housemate_nudges,prompt_seen,quiet_enabled,quiet_start,quiet_end,timezone)
 values(auth.uid(),coalesce((p_preferences->>'chores')::boolean,true),coalesce((p_preferences->>'expenses')::boolean,true),coalesce((p_preferences->>'housemate_nudges')::boolean,true),coalesce((p_preferences->>'prompt_seen')::boolean,false),coalesce((p_preferences->>'quiet_enabled')::boolean,false),coalesce((p_preferences->>'quiet_start')::integer,1320),coalesce((p_preferences->>'quiet_end')::integer,480),coalesce(p_preferences->>'timezone','UTC'))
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
revoke all on function public.notification_quiet_now(uuid) from public,anon,authenticated;
revoke all on function public.set_notification_preferences(jsonb) from public,anon;
grant execute on function public.set_notification_preferences(jsonb) to authenticated;
notify pgrst,'reload schema';
COMMIT;
