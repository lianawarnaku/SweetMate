// Used only inside test-points-concurrency's newly created loopback database.
import assert from 'node:assert/strict';
import { readFile,writeFile,rename,mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { createHash,randomUUID } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { DurableOperations,operationStorageKey } from '../../artifacts/mobile/lib/durableOperations.ts';
import { ExpenseSync } from '../../artifacts/mobile/lib/expenseSync.ts';

export async function runRolloutSafeguardCases({root,admin,owner,otherOwner,competitor,h,a,c,directory}) {
  const scalar=async(client,sql,args=[])=>Object.values((await client.query(sql,args)).rows[0])[0];
  const legacyHeaders=`set request.headers='{"x-sweetmate-chore-policy":"single-obligation-v1"}'`;
  const newHeaders=`set request.headers='{"x-sweetmate-chore-policy":"single-obligation-v1","x-sweetmate-completion-policy":"completion-cas-v1"}'`;
  const state=()=>scalar(admin,'select state from public.household_states where household_id=$1',[h]);
  const controls=()=>scalar(admin,'select to_jsonb(c) from public.app_write_control c');
  const paused=error=>error.code==='08006'&&error.detail==='SM_WRITE_PAUSED';
  assert.equal((await controls()).paused,false);
  assert.equal((await controls()).completion_guard_active,false);
  assert.equal(await scalar(admin,"select count(*)::int from public.chore_point_balances where not exists(select 1 from pg_trigger where tgrelid='public.chore_point_balances'::regclass and tgname='aa_app_write_pause')"),0);
  assert.equal(await scalar(admin,"select to_regprocedure('public.guard_chore_completion_version()') is null"),true,'expansion is independent of guard installation');
  const seed=async id=>admin.query(`insert into public.chores(id,household_id,title,assigned_to,points,due_date) values($1,$2,'Disposable legacy recovery',$3,5,now())`,[id,h,a]);
  for(const id of ['legacy-expansion','legacy-receipted','legacy-uncommitted']) await seed(id);
  await owner.query(legacyHeaders);
  await owner.query("update public.chores set completed=true,completed_by_user_id=$1 where id='legacy-expansion'",[a]);
  await owner.query("update public.chores set completed=false,completed_by_user_id=null where id='legacy-expansion'");
  await owner.query(newHeaders);
  await owner.query("update public.chores set completed=true,completion_revision=1,completed_by_user_id=$1 where id='legacy-expansion'",[a]);
  await owner.query("update public.chores set completed=false,completion_revision=2,completed_by_user_id=null where id='legacy-expansion'");
  await owner.query(legacyHeaders);
  assert.equal(await scalar(admin,"select completed from public.chores where id='legacy-expansion'"),false);
  console.log('PASS expansion-only stage accepts old payloads without enabling enforcement or changing opening data');

  const ts=createRequire(join(root,'artifacts/mobile/package.json'))('typescript');
  const oldClass=(file,name)=>{
    const source=execFileSync('git',['show',`ddbacfc:artifacts/mobile/lib/${file}.ts`],{cwd:root,encoding:'utf8'});
    const exports={};runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports});
    return exports[name];
  };
  const LegacyOperations=oldClass('durableOperations','DurableOperations');
  const LegacyExpenses=oldClass('expenseSync','ExpenseSync');
  await mkdir(directory,{recursive:true,mode:0o700});
  const fileStorage=label=>{
    const path=key=>join(directory,label+'-'+createHash('sha256').update(key).digest('hex')+'.json');
    return {getItem:async key=>readFile(path(key),'utf8').catch(error=>{if(error.code==='ENOENT')return null;throw error;}),setItem:async(key,value)=>{
      const temp=path(key)+'.'+randomUUID()+'.tmp';await writeFile(temp,value,{mode:0o600});await rename(temp,path(key));
    }};
  };
  const request=async(id,done,revision)=>{
    const row=await scalar(admin,'select to_jsonb(c) from public.chores c where id=$1',[id]);
    delete row.completion_revision;
    return {name:'chores',rpc:false,method:'POST',body:[{...row,completed:done,completed_by_user_id:done?a:null,completed_at:done?new Date().toISOString():null,...(revision===undefined?{}:{completion_revision:revision})}],query:[['on_conflict','id']],prefer:'resolution=merge-duplicates',accept:''};
  };
  const send=header=>async op=>{
    await owner.query(header);
    try{return await scalar(owner,'select public.execute_app_operation($1,$2)',[op.id,op.request]);}
    catch(error){return {status:error.code.startsWith('08')?503:error.code==='PT409'?409:400,data:{code:error.code,details:error.detail,message:error.message}};}
  };
  const make=(Class,storage,sender)=>new Class({userId:a,storage,makeId:randomUUID,changed:()=>{},send:sender});
  const ackStorage=fileStorage('old-committed');let loseAck=true;
  const oldCommitted=make(LegacyOperations,ackStorage,async op=>{
    const response=await send(legacyHeaders)(op);
    if(response.status<300&&loseAck){loseAck=false;throw Error('Simulated lost acknowledgement');}
    return response;
  });
  await assert.rejects(oldCommitted.submit(await request('legacy-receipted',true),`${a}:${h}`));
  const ackRaw=await ackStorage.getItem(operationStorageKey(a));
  const ackOp=JSON.parse(ackRaw).operations[0];oldCommitted.dispose();
  assert.equal(await scalar(admin,"select count(*)::int from public.chore_point_awards where chore_id='legacy-receipted'"),1);

  // An acknowledged pause must wait for a real in-flight writer to commit.
  await owner.query('begin');await owner.query("update public.chores set title=title where id='legacy-expansion'");
  let pauseFinished=false;
  const pause=admin.query("select public.set_app_write_pause(true,'rehearsal')").then(result=>{pauseFinished=true;return result;});
  await new Promise(resolve=>setTimeout(resolve,80));assert.equal(pauseFinished,false);
  let lateFinished=false;
  const late=otherOwner.query("update public.chores set title='must not persist' where id='legacy-expansion'").then(()=>{lateFinished=true;return null;},error=>{lateFinished=true;return error;});
  await new Promise(resolve=>setTimeout(resolve,40));assert.equal(lateFinished,false);
  await owner.query('commit');await pause;assert(paused(await late));
  assert.equal((await controls()).paused,true);
  assert.equal(await scalar(admin,"select title from public.chores where id='legacy-expansion'"),'Disposable legacy recovery');
  const before=await state();
  assert((await owner.query('select id from public.chores where household_id=$1',[h])).rowCount>0,'reads remain available');
  await assert.rejects(owner.query("select public.set_app_write_pause(false,'incident')"),/permission denied/);
  await assert.rejects(owner.query('update public.app_write_control set paused=false'),/permission denied/);
  await assert.rejects(owner.query('select * from public.app_write_control_audit'),/permission denied/);
  await owner.query("select set_config('sweetmate.write_pause_bypass','true',false)");
  await assert.rejects(owner.query("update public.chores set title=title where id='legacy-expansion'"),paused);
  await assert.rejects(admin.query('update public.chore_point_balances set points=points+1 where household_id=$1',[h]),paused,'privileged writes cannot bypass pause by auth.uid being null');
  await admin.query("select public.set_app_write_pause(false,'rehearsal')");
  await owner.query('begin isolation level repeatable read');await owner.query('select count(*) from public.chores');
  await admin.query("select public.set_app_write_pause(true,'rehearsal')");
  await assert.rejects(owner.query("update public.chores set title='stale transaction must not persist' where id='legacy-expansion'"),error=>paused(error)||error.code==='40001');
  await owner.query('rollback');
  console.log('PASS pause barrier drains prior writers, rejects queued/new writes, keeps reads open, blocks forged/admin data bypass and restricts controls');

  const pendingStorage=fileStorage('old-uncommitted');
  const oldPending=make(LegacyOperations,pendingStorage,send(legacyHeaders));
  for(const done of [true,false,true]) await assert.rejects(oldPending.submit(await request('legacy-uncommitted',done),`${a}:${h}`));
  const pendingRaw=await pendingStorage.getItem(operationStorageKey(a));
  const originalOps=JSON.parse(pendingRaw).operations;
  assert.equal(originalOps.length,3);assert(originalOps.every(op=>!op.rejected));oldPending.dispose();
  const expenseStorage=fileStorage('old-expense');
  // Fresh plain PostgreSQL lacks the local Supabase fixture's inherited read grants.
  await admin.query('grant select on public.expenses,public.expense_activity to authenticated');
  const expenseOptions={householdId:h,userId:a,storage:expenseStorage,makeOperationId:randomUUID,onRows:()=>{},onState:()=>{},
    fetch:async()=>(await owner.query('select to_jsonb(e) as row from public.expenses e where household_id=$1',[h])).rows.map(row=>row.row),
    mutate:op=>scalar(owner,'select public.mutate_expense($1,$2,$3,$4,$5,$6)',[h,op.operationId,op.action,op.expenseId,op.payload,op.expectedVersion]),
  };
  const oldExpenses=new LegacyExpenses(expenseOptions);await oldExpenses.initialize();
  const expenseId='disposable-legacy-expense';
  await assert.rejects(oldExpenses.submit('create',expenseId,{title:'Disposable legacy expense',amountCents:600,paidBy:a,sharedWith:[a,c],allocations:[{participantId:a,amountCents:300},{participantId:c,amountCents:300}],date:'2026-11-28',category:'other'}));
  assert.equal(oldExpenses.state.pending,1,JSON.stringify(oldExpenses.state));assert(oldExpenses.state.requests.every(op=>op.status==='pending'));
  const expenseRaw=await expenseStorage.getItem(oldExpenses.storageKey);const expenseOp=JSON.parse(expenseRaw).operations[0];oldExpenses.dispose();
  assert.deepEqual(await state(),before,'rejected legacy writes cannot change canonical state');
  assert.equal(await scalar(admin,'select count(*)::int from public.expenses where id=$1',[expenseId]),0);
  console.log('PASS actual ddbacfc generic and expense engines retain file-backed original requests as pending during pause');

  await admin.query(await readFile(join(root,'supabase/migrations/202611280003_chore_completion_guard.sql'),'utf8'));
  assert.equal((await controls()).completion_guard_active,false,'installing guard code must not activate it');
  assert.deepEqual(await state(),before,'guard installation cannot change household data');
  await assert.rejects(owner.query("select public.activate_chore_completion_guard('cutover')"),/permission denied/);
  await admin.query("select public.set_app_write_pause(false,'rehearsal')");
  await assert.rejects(admin.query("select public.activate_chore_completion_guard('rehearsal')"),/Pause affected writes/);
  await admin.query("select public.set_app_write_pause(true,'rehearsal')");
  await admin.query("select public.activate_chore_completion_guard('rehearsal')");
  await admin.query("select public.activate_chore_completion_guard('rehearsal')");
  assert.equal(await scalar(admin,"select count(*)::int from public.app_write_control_audit where event='completion_guard_activated'"),1);
  assert.deepEqual(await state(),before,'guard activation cannot change existing household data');
  const resumedReceipt=make(DurableOperations,ackStorage,send(newHeaders));await resumedReceipt.initialize();
  assert.equal(resumedReceipt.pending.length,0);
  assert.equal(await scalar(admin,'select count(*)::int from public.app_operation_receipts where operation_id=$1',[ackOp.id]),1);
  assert.equal(await scalar(admin,"select count(*)::int from public.chore_point_awards where chore_id='legacy-receipted'"),1);
  resumedReceipt.dispose();
  const stillPaused=make(DurableOperations,pendingStorage,send(newHeaders));await stillPaused.initialize();
  assert.equal(await pendingStorage.getItem(operationStorageKey(a)),pendingRaw,'pause cannot rewrite the original pending file');stillPaused.dispose();
  assert.equal(await expenseStorage.getItem(`sweetmate:expenses:outbox:v1:${a}:${h}`),expenseRaw);
  console.log('PASS staged activation requires administrative pause; committed old receipt recovers through active guard even while new writes are paused');

  await admin.query("select public.set_app_write_pause(false,'rehearsal')");
  const upgraded=make(DurableOperations,pendingStorage,send(newHeaders));await upgraded.initialize();
  assert.equal(upgraded.pending.length,3);assert(upgraded.pending.every(op=>op.conflict&&op.rejected));
  for(const [i,op] of upgraded.pending.entries()) {assert.equal(op.id,originalOps[i].id);assert.deepEqual(op.request,originalOps[i].request);}
  assert.equal(await scalar(admin,"select completed from public.chores where id='legacy-uncommitted'"),false);
  const receiptCount=await scalar(admin,'select count(*)::int from public.app_operation_receipts');
  await upgraded.retry(true);assert.equal(await scalar(admin,'select count(*)::int from public.app_operation_receipts'),receiptCount,'Retry must not rebase/replay old conflicting intents');
  const canonical=await scalar(admin,"select completion_revision::int from public.chores where id='legacy-uncommitted'");
  const choice=await upgraded.submit(await request('legacy-uncommitted',true,canonical+1),`${a}:${h}`);
  assert(choice.status>=200&&choice.status<300);assert.equal(upgraded.pending.length,0);
  const retained=JSON.parse(await pendingStorage.getItem(operationStorageKey(a))).operations;
  assert.equal(retained.length,3);assert(retained.every(op=>op.resolved&&op.conflict));
  assert(retained.every(op=>originalOps.some(old=>old.id===op.id&&JSON.stringify(old.request)===JSON.stringify(op.request))));
  upgraded.dispose();
  const expenses=new ExpenseSync(expenseOptions);await expenses.initialize();
  assert.equal(expenses.state.pending,0);
  assert.equal(await scalar(admin,'select count(*)::int from public.expenses where id=$1',[expenseId]),1);
  assert.equal(await scalar(admin,'select count(*)::int from public.expense_operation_receipts where operation_id=$1',[expenseOp.operationId]),1);
  assert.equal(await scalar(admin,"select count(*)::int from public.expense_activity where expense_id=$1 and action='create'",[expenseId]),1);
  await expenses.retry();assert.equal(await scalar(admin,'select count(*)::int from public.expense_activity where expense_id=$1',[expenseId]),1);expenses.dispose();
  await admin.query("select public.set_app_write_pause(true,'rehearsal')");
  assert.equal((await expenseOptions.mutate(expenseOp)).id,expenseId,'an already committed financial receipt remains readable during pause');
  assert.equal(await scalar(admin,'select count(*)::int from public.expense_activity where expense_id=$1',[expenseId]),1);
  await admin.query("select public.set_app_write_pause(false,'rehearsal')");
  await owner.query(newHeaders);
  console.log('PASS upgraded clients preserve stale legacy IDs/payloads for review, accept only a new chosen intent, and recover the original expense exactly once');
}
