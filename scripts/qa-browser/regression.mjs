// Authenticated integration checks against the existing six local QA accounts.
// Creates a separate household; never resets fixtures or uses a remote backend.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { QA_PERSONAS } from './personas.mjs';

const state = resolve(process.argv[2] || '.sweetmate-qa/six-fresh-20261203');
const resultFile = resolve(process.argv[3] || '/tmp/sweetmate-six-persona-api-results.json');
const fixture = JSON.parse(await readFile(resolve(state, 'fixtures.json'), 'utf8'));
const cli = spawnSync('npm', ['exec', '--yes', '--package=supabase@2.109.1', '--', 'supabase', 'status', '--workdir', resolve(state, 'backend'), '--output', 'json'], {encoding:'utf8'});
assert.equal(cli.status, 0, 'Local Supabase status unavailable');
const status = JSON.parse(cli.stdout.slice(cli.stdout.indexOf('{'), cli.stdout.lastIndexOf('}')+1));
assert.equal(status.API_URL, 'http://127.0.0.1:54321', 'Refusing non-local backend');
const base = status.API_URL, anon = status.ANON_KEY;
assert(anon);
const checks = [];
let home;
async function request(token, path, method='GET', body, expected=200) {
  const response = await fetch(base+path, {method, headers:{apikey:anon, Authorization:`Bearer ${token}`, 'Content-Type':'application/json', Prefer:'return=representation', 'x-sweetmate-chore-policy':'single-obligation-v1'}, ...(body===undefined?{}:{body:JSON.stringify(body)}), signal:AbortSignal.timeout(20000)}).catch(error=>{throw new Error(`${method} ${path} ${body?.p_action??''}: ${error.message}`);});
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (expected==='reject') { assert(!response.ok, `Expected rejection: ${path}`); return data; }
  assert(response.ok, `${path}: HTTP ${response.status} ${JSON.stringify(data)}`);
  return data;
}
const rpc = (p,name,body,expected) => request(p.token, '/rest/v1/rpc/'+name, 'POST',body,expected);
async function check(name, fn) {
  try {await fn();checks.push({name,status:'pass'});console.log('PASS',name);}
  catch(error){checks.push({name,status:'fail',error:error.message});console.log('FAIL',name,error.message);}
  await writeFile(resultFile, JSON.stringify({householdId:home,checks},null,2));
}
const people=[];
for(const definition of QA_PERSONAS){
  const p=fixture[definition.key];
  const session=await request(anon,'/auth/v1/token?grant_type=password','POST',{email:p.email,password:p.password});
  assert.equal(session.user.id,p.id); people.push({...definition,id:p.id,token:session.access_token});
}
const owner=people[0], invite=randomUUID().replaceAll('-','').slice(0,8).toUpperCase();
home=(await rpc(owner,'create_household',{household_name:'Regression · Six Sweetmates',member_name:owner.name,member_color:owner.color,requested_invite_code:invite,household_timezone:'America/New_York'}))[0].household_id;
for(const p of people.slice(1)) await rpc(p,'join_household',{code:invite,member_name:p.name,member_color:p.color});
await request(owner.token,'/rest/v1/household_preferences','POST',{household_id:home,household_complete:true,points_enabled:false,plant_enabled:false,updated_by:owner.id});
const ids=people.map(p=>p.id), today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
for(const [index,p] of people.entries()){
  await check(p.name+': membership and household isolation',async()=>{
    const members=await request(p.token,`/rest/v1/household_members?household_id=eq.${home}&status=eq.active&select=user_id`);
    assert.equal(members.length,6); assert(ids.every(id=>members.some(m=>m.user_id===id)));
  });
  await check(p.name+': create/edit/complete/undo chore and retry',async()=>{
    const id='regression-'+randomUUID(), row={id,household_id:home,title:'Regression chore '+p.name,creator_id:p.id,assigned_to:p.id,assignment_mode:'specific-person',scheduled_date:today,due_date:today+'T17:00:00Z',points:5,category:'other'};
    await request(p.token,'/rest/v1/chores','POST',row);
    await request(p.token,`/rest/v1/chores?id=eq.${id}`,'PATCH',{title:row.title+' edited'});
    await request(p.token,`/rest/v1/chores?id=eq.${id}`,'PATCH',{completed:true,completed_at:new Date().toISOString(),completed_by_user_id:p.id});
    await request(p.token,`/rest/v1/chores?id=eq.${id}`,'PATCH',{completed:false,completed_at:null,completed_by_user_id:null});
    for(const other of people){const rows=await request(other.token,`/rest/v1/chores?id=eq.${id}&select=id,title,completed`);assert.equal(rows.length,1);assert.equal(rows[0].title,row.title+' edited');assert.equal(rows[0].completed,false);}
  });
  await check(p.name+': preferred/avoid days, updates and invalid overlap',async()=>{
    await rpc(p,'save_chore_day_preferences',{target_household_id:home,preferred_days:[index],avoid_days:[(index+1)%7]});
    await rpc(p,'save_chore_day_preferences',{target_household_id:home,preferred_days:[(index+2)%7],avoid_days:[(index+1)%7]});
    const rows=await request(p.token,`/rest/v1/chore_day_preferences?household_id=eq.${home}&member_id=eq.${p.id}`);assert.equal(rows.length,1);assert.deepEqual(rows[0].preferred_days,[(index+2)%7]);
    await rpc(p,'save_chore_day_preferences',{target_household_id:home,preferred_days:[1],avoid_days:[1]},'reject');
  });
  await check(p.name+': personal task time, isolation, edit and stale revision',async()=>{
    const id=randomUUID();let task=await rpc(p,'mutate_private_personal_task',{task_id:id,command:'create',details:{title:'Regression private '+p.name,date:today,time:'14:30',timezone:'America/New_York'}});assert.equal(task.revision,0);
    await rpc(p,'mutate_private_personal_task',{task_id:id,command:'create',details:{title:task.title,date:today,time:'14:30',timezone:'America/New_York'}});
    for(const other of people.filter(x=>x!==p))assert.equal((await request(other.token,`/rest/v1/private_personal_tasks?id=eq.${id}`)).length,0);
    task=await rpc(p,'mutate_private_personal_task',{task_id:id,command:'update',details:{revision:0,title:'Regression private '+p.name+' edited',completed:true}});assert.equal(task.revision,1);
    await rpc(p,'mutate_private_personal_task',{task_id:id,command:'update',details:{revision:0,title:'stale overwrite'}},'reject');
    assert.equal((await request(p.token,`/rest/v1/private_personal_tasks?id=eq.${id}`))[0].title,task.title);
  });
  await check(p.name+': expense edit, partial/full repayment, idempotency and History state',async()=>{
    const debtor=people[(index+1)%6], id='reg-exp-'+randomUUID(),create=randomUUID();
    const payload={title:'Regression expense '+p.name,category:'other',paidBy:p.id,amountCents:2460,date:today,sharedWith:[p.id,debtor.id],allocations:[{participantId:p.id,amountCents:1230},{participantId:debtor.id,amountCents:1230}]};
    const body={p_household_id:home,p_operation_id:create,p_action:'create',p_expense_id:id,p_payload:payload};
    await rpc(p,'mutate_expense',body);await rpc(p,'mutate_expense',body);
    await rpc(p,'mutate_expense',{...body,p_operation_id:randomUUID(),p_action:'update',p_expected_version:1,p_payload:{...payload,title:payload.title+' edited'}});
    const before=Date.now();
    const stale=await rpc(p,'mutate_expense',{...body,p_operation_id:randomUUID(),p_action:'update',p_expected_version:1,p_payload:{...payload,title:'stale overwrite'}},'reject');
    assert.equal(stale.code,'PT409');assert(Date.now()-before<5000,'Stale edit must fail promptly without occupying the API pool');
    const first={p_household_id:home,p_operation_id:randomUUID(),p_action:'repay',p_expense_id:id,p_payload:{amountCents:500}};
    await rpc(debtor,'mutate_expense',first);await rpc(debtor,'mutate_expense',first);
    let row=(await request(p.token,`/rest/v1/expenses?id=eq.${id}`))[0];assert.equal(row.entry.repaymentCents[debtor.id],500);assert.equal(row.settled,false);
    await rpc(debtor,'mutate_expense',{...first,p_operation_id:randomUUID(),p_payload:{amountCents:730}});
    row=(await request(p.token,`/rest/v1/expenses?id=eq.${id}`))[0];assert.equal(row.entry.repaymentCents[debtor.id],1230);assert.equal(row.settled,true);assert.equal(row.entry.repayments.length,2);
    for(const other of people)assert.equal((await request(other.token,`/rest/v1/expenses?id=eq.${id}`))[0].settled,true);
  });
  await check(p.name+': shared borrowing create/edit/return/undo',async()=>{
    const id='reg-borrow-'+randomUUID(),lender=people[(index+1)%6];
    const entry={id,item:'Regression charger '+p.name,borrowedAt:new Date().toISOString(),borrowedFrom:lender.id,borrowedBy:p.id,returned:false,visibility:'shared',dueDate:today+'T17:00:00Z'};
    await request(p.token,'/rest/v1/shared_borrow_items','POST',{id,household_id:home,creator_id:p.id,owner_id:p.id,borrowed_from:lender.id,borrowed_by:p.id,due_date:entry.dueDate,returned:false,entry});
    for(const returned of [true,false]){await request(p.token,`/rest/v1/shared_borrow_items?id=eq.${id}`,'PATCH',{returned,entry:{...entry,item:entry.item+' edited',returned}});for(const other of people)assert.equal((await request(other.token,`/rest/v1/shared_borrow_items?id=eq.${id}`))[0].returned,returned);}
  });
  await check(p.name+': reciprocal net settlement, replay and undo',async()=>{
    const other=people[(index+1)%6], a='reg-net-'+randomUUID(),b='reg-net-'+randomUUID();
    for(const [payer,debtor,id,amount] of [[p,other,a,2000],[other,p,b,1000]])await rpc(payer,'mutate_expense',{p_household_id:home,p_operation_id:randomUUID(),p_action:'create',p_expense_id:id,p_payload:{title:'Regression net '+payer.name,category:'other',paidBy:payer.id,amountCents:amount,date:today,sharedWith:[debtor.id],allocations:[{participantId:debtor.id,amountCents:amount}]}});
    const operation=randomUUID(),payload={_expectedActorId:p.id,personId:other.id,obligations:[{expenseId:a,debtorId:other.id,remainingCents:2000},{expenseId:b,debtorId:p.id,remainingCents:1000}].sort((a,b)=>a.expenseId.localeCompare(b.expenseId))};
    const command={p_household_id:home,p_operation_id:operation,p_action:'net_settle',p_expense_id:a,p_payload:payload};
    const settled=await rpc(p,'mutate_expense_net',command);assert(settled.expenses.every(row=>row.settled));
    assert.equal(settled.expenses.flatMap(row=>row.entry.repayments).reduce((sum,r)=>sum+r.amountCents-r.offsetCents,0),1000);
    const replay=await rpc(p,'mutate_expense_net',command);assert.equal(replay.expenses.flatMap(row=>row.entry.repayments).length,2);
    const undone=await rpc(p,'mutate_expense_net',{...command,p_operation_id:randomUUID(),p_action:'net_undo',p_payload:{_expectedActorId:p.id,settlementId:operation}});assert(undone.expenses.every(row=>!row.settled));
    const final=await rpc(p,'mutate_expense_net',{...command,p_operation_id:randomUUID()});assert(final.expenses.every(row=>row.settled));
  });
  await check(p.name+': outstanding reminder defaults, snooze privacy and opt-out',async()=>{
    const initial=await rpc(p,'get_outstanding_reminders',{p_timezone:'America/New_York'});
    // Do not assume or overwrite previous choices on these existing accounts.
    assert.equal(typeof initial.settings.expenses,'boolean');assert.equal(typeof initial.settings.borrowing,'boolean');
    const changed=await rpc(p,'set_outstanding_reminders',{p_expenses:true,p_borrowing:true,p_timezone:'America/New_York'});assert.equal(changed.settings.expenses,true);
    const restored=await rpc(p,'set_outstanding_reminders',{p_expenses:initial.settings.expenses,p_borrowing:initial.settings.borrowing,p_timezone:initial.settings.timezone});assert.equal(restored.settings.expenses,initial.settings.expenses);
    await rpc(p,'snooze_outstanding_reminder',{p_kind:'expense',p_item_id:'nonexistent-regression-id'},'reject');
  });
}
await writeFile(resultFile,JSON.stringify({householdId:home,householdName:'Regression · Six Sweetmates',checks},null,2));
console.log(`${checks.filter(x=>x.status==='pass').length}/${checks.length} authenticated checks passed; household ${home}`);
if(checks.some(x=>x.status!=='pass'))process.exitCode=1;
