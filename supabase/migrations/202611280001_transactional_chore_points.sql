-- Local preparation only: apply on an isolated restore before any production rollout.
-- Existing clients keep writing chores; their absolute score snapshots cease to
-- be accounting authority. Preserve opening balances, never reconstruct totals.
begin;
lock table public.chores, public.household_states in share row exclusive mode;

create table public.chore_point_balances (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  deleted_member_id uuid,
  points bigint not null default 0,
  weekly_points bigint not null default 0,
  unique(household_id,user_id)
);
create table public.chore_point_awards (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  chore_id text not null,
  balance_id uuid not null references public.chore_point_balances(id) on delete cascade,
  amount bigint not null,
  awarded_at timestamptz not null default clock_timestamp(),
  reversed_at timestamptz,
  legacy_opening boolean not null default false
);
create table public.chore_point_opening_completions (
  household_id uuid not null references public.households(id) on delete cascade,
  chore_id text not null,
  primary key(household_id,chore_id)
);
create unique index chore_point_one_active_award on public.chore_point_awards(household_id,chore_id) where reversed_at is null;
create index chore_point_awards_household on public.chore_point_awards(household_id);
alter table public.chore_point_balances enable row level security;
alter table public.chore_point_awards enable row level security;
alter table public.chore_point_opening_completions enable row level security;
revoke all on public.chore_point_balances, public.chore_point_awards, public.chore_point_opening_completions from public,anon,authenticated;
-- Members consume the existing household snapshot projection, not private ledger rows.

insert into public.chore_point_balances(household_id,user_id,points,weekly_points)
select s.household_id,u.id,coalesce((m->>'points')::bigint,0),coalesce((m->>'weeklyPoints')::bigint,0)
from public.household_states s cross join lateral jsonb_array_elements(coalesce(s.state->'roommates','[]')) m
join auth.users u on u.id::text=m->>'id'
where s.household_id is not null
on conflict(household_id,user_id) do nothing;
-- Include members with no saved metadata, without inventing old scores.
insert into public.chore_point_balances(household_id,user_id)
select household_id,user_id from public.household_members
on conflict(household_id,user_id) do nothing;

-- Historical rewards have no immutable receipt. Preserve the old undo rule
-- (base points to the assignee), without claiming a reconstructed pickup bonus.
-- These rows do not add to opening balances.
insert into public.chore_point_awards(household_id,chore_id,balance_id,amount,legacy_opening)
select c.household_id,c.id,b.id,c.points,true from public.chores c
join public.chore_point_balances b on b.household_id=c.household_id and b.user_id=c.assigned_to
where c.completed;
-- The existing bootstrap can import a completed chore from the rollback blob
-- after cutover. Its points are already in opening balances, so remember it now.
insert into public.chore_point_opening_completions
select household_id,id from public.chores where completed
union
select s.household_id,c->>'id' from public.household_states s
cross join lateral jsonb_array_elements(coalesce(s.state->'chores','[]')) c
where s.household_id is not null and c->>'completed'='true' and c->>'id' is not null;
insert into public.chore_point_awards(household_id,chore_id,balance_id,amount,legacy_opening)
select s.household_id,c->>'id',b.id,(c->>'points')::bigint,true
from public.household_states s cross join lateral jsonb_array_elements(coalesce(s.state->'chores','[]')) c
join public.chore_point_balances b on b.household_id=s.household_id and b.user_id::text=c->>'assignedTo'
where c->>'completed'='true' and not exists(select 1 from public.chores n where n.household_id=s.household_id and n.id=c->>'id')
on conflict(household_id,chore_id) where reversed_at is null do nothing;

create function public.project_chore_point_balances()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  -- Account finalization sanitizes identities itself; never resurrect an old ID.
  if exists(select 1 from public.account_deletion_transactions where transaction_id=txid_current()) then return new; end if;
  if jsonb_typeof(new.state->'roommates')='array' then
    new.state:=jsonb_set(new.state,'{roommates}',coalesce((
      select jsonb_agg(e.m || jsonb_build_object('points',coalesce(b.points,(prior.m->>'points')::bigint,0),'weeklyPoints',coalesce(b.weekly_points,(prior.m->>'weeklyPoints')::bigint,0)) order by ord)
      from jsonb_array_elements(new.state->'roommates') with ordinality e(m,ord)
      left join public.chore_point_balances b on b.household_id=new.household_id and (b.user_id::text=e.m->>'id' or b.deleted_member_id::text=e.m->>'id')
      left join lateral (
        select p as m from jsonb_array_elements(case when tg_op='UPDATE' then coalesce(old.state->'roommates','[]') else '[]'::jsonb end) p
        where p->>'id'=e.m->>'id' and exists(select 1 from public.deleted_member_aliases d where d.household_id=new.household_id and d.id::text=e.m->>'id') limit 1
      ) prior on true
    ),'[]'::jsonb));
  end if;
  new.state:=jsonb_set(new.state,'{chorePointsRevision}',to_jsonb((
    select count(*)+count(reversed_at) from public.chore_point_awards where household_id=new.household_id
  )));
  return new;
end $$;
revoke all on function public.project_chore_point_balances() from public,anon,authenticated;
create trigger ab_project_chore_point_balances before insert or update on public.household_states
for each row execute function public.project_chore_point_balances();

create function public.preserve_chore_completion_author()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if exists(select 1 from public.account_deletion_transactions where transaction_id=txid_current()) then return new; end if;
  -- Two devices can both ask for "complete". The first transition owns the
  -- reward; the second must not relabel that completion as another actor's work.
  if auth.uid() is not null and old.completed and new.completed then
    new.completed_by_user_id:=old.completed_by_user_id;
    new.completed_at:=old.completed_at;
  end if;
  return new;
end $$;
revoke all on function public.preserve_chore_completion_author() from public,anon,authenticated;
create trigger ab_preserve_chore_completion_author before update on public.chores
for each row execute function public.preserve_chore_completion_author();

create function public.account_chore_point_transition()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare recipient uuid; balance uuid; reward bigint; award public.chore_point_awards; actor uuid:=auth.uid();
begin
  if exists(select 1 from public.account_deletion_transactions where transaction_id=txid_current()) then return null; end if;
  if tg_op='UPDATE' and new.household_id is distinct from old.household_id then
    raise exception 'A chore cannot move between households' using errcode='22023';
  end if;
  if tg_op='UPDATE' and new.completed=old.completed then return null; end if;
  if not new.completed and tg_op='INSERT' then return null; end if;
  if tg_op='INSERT' and new.completed and (
    exists(select 1 from public.chore_point_opening_completions where household_id=new.household_id and chore_id=new.id)
    or exists(select 1 from public.chore_point_awards where household_id=new.household_id and chore_id=new.id and reversed_at is null)
  ) then return null; end if;
  -- Serialize admission with removal/account finalization. A concurrent removal
  -- may deadlock with an existing chore-row lock; PostgreSQL aborts one whole
  -- transaction and the durable operation can retry without partial accounting.
  if actor is not null then
    perform 1 from public.household_members where household_id=new.household_id and user_id=actor and status='active' for share;
    if not found then raise exception 'Active household membership required' using errcode='42501'; end if;
  end if;
  if new.completed then
    if new.skipped_at is not null or (tg_op='UPDATE' and old.skipped_at is not null) then
      raise exception 'Skipped chores cannot earn points' using errcode='22023';
    end if;
    if actor is not null and (not public.is_household_member(new.household_id) or new.completed_by_user_id is distinct from actor) then
      raise exception 'Completion must belong to the active signed-in member' using errcode='42501';
    end if;
    -- Use the previous saved assignment/value, never a combined completion edit
    -- that attempts to choose a different reward recipient or amount.
    if tg_op='UPDATE' and (new.points is distinct from old.points or new.assigned_to is distinct from old.assigned_to) then
      raise exception 'Save chore edits before completing it' using errcode='22023';
    end if;
    recipient:=coalesce(new.completed_by_user_id,new.assigned_to);
    reward:=new.points::bigint + case when recipient is distinct from new.assigned_to then 25 else 0 end;
    if reward<0 then raise exception 'Invalid chore reward' using errcode='22023'; end if;
    if recipient is null then return null; end if;
    if not exists(select 1 from public.household_members where household_id=new.household_id and user_id=recipient and status='active') then
      raise exception 'Reward recipient must be an active member' using errcode='42501';
    end if;
    insert into public.chore_point_balances(household_id,user_id) values(new.household_id,recipient)
      on conflict(household_id,user_id) do nothing;
    select id into balance from public.chore_point_balances where household_id=new.household_id and user_id=recipient;
    insert into public.chore_point_awards(household_id,chore_id,balance_id,amount)
      values(new.household_id,new.id,balance,reward);
    update public.chore_point_balances set points=points+reward,weekly_points=weekly_points+reward where id=balance;
  else
    if actor is not null and (not public.is_household_member(new.household_id) or not (
      old.assigned_to=actor or old.assigned_to is null or public.is_household_owner(new.household_id,actor)
    )) then raise exception 'Only the assignee or host can undo this completion' using errcode='42501'; end if;
    select * into award from public.chore_point_awards where household_id=new.household_id and chore_id=new.id and reversed_at is null for update;
    if found then
      update public.chore_point_awards set reversed_at=clock_timestamp() where id=award.id;
      update public.chore_point_balances set points=points-award.amount,weekly_points=weekly_points-award.amount where id=award.balance_id;
    end if;
  end if;
  -- Reuse the established realtime channel. Incoming snapshot values are replaced
  -- by the projection above, even when another device saves stale totals later.
  update public.household_states set state=state,updated_at=clock_timestamp() where household_id=new.household_id;
  return null;
end $$;
revoke all on function public.account_chore_point_transition() from public,anon,authenticated;
create trigger account_chore_point_transition after insert or update on public.chores
for each row execute function public.account_chore_point_transition();

-- Integrate with the existing account finalizer's dynamic household scrubber.
create function public.capture_deleted_point_member()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if new.user_id is not null then
    new.deleted_member_id:=coalesce(public.deleted_member_alias(new.household_id,new.user_id::text)::uuid,new.deleted_member_id);
  end if;
  return new;
end $$;
revoke all on function public.capture_deleted_point_member() from public,anon,authenticated;
create trigger aa_capture_deleted_point_member before insert or update on public.chore_point_balances
for each row execute function public.capture_deleted_point_member();
create trigger sanitize_deleted_member_write before insert or update on public.chore_point_balances
for each row execute function public.sanitize_deleted_member_write();
notify pgrst,'reload schema';
-- New private accounting tables participate in the same administrator pause.
select public.install_app_write_pause_triggers();
commit;
