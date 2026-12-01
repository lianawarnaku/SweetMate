// Actual Supabase Auth/PostgREST/Realtime on disposable local resources.
// Existing images only; no builds, downloads, live data or existing QA writes.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync,spawn} from 'node:child_process';
import {readFileSync,readdirSync,mkdtempSync,writeFileSync,chmodSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {runInNewContext} from 'node:vm';
import {randomUUID,randomBytes,createHmac,generateKeyPairSync} from 'node:crypto';
const root=resolve(import.meta.dirname,'../..'),id=randomUUID().slice(0,8),network='sm-services-'+id;
const names={db:'sm-auth-db-'+id,auth:'sm-auth-api-'+id,rest:'sm-auth-rest-'+id,realtime:'sm-auth-realtime-'+id};
const diagnostics=mkdtempSync(join(tmpdir(),'sweetmate-isolated-services-'));chmodSync(diagnostics,0o700);
const password=randomUUID(),secret=randomBytes(48).toString('base64url'),started=[];let madeNetwork=false;let observer,observerRpc;
const run=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',timeout:120000,stdio:['pipe','pipe','pipe']});
const sql=q=>run(['exec','-i',names.db,'psql','-h','/tmp','-X','-U','supabase_admin','-d','postgres','-v','ON_ERROR_STOP=1','-At'],q);
const image=name=>run(['inspect','--format','{{.Image}}',name]).trim();
const images={db:image('supabase_db_sweetmate-qa'),auth:image('supabase_auth_sweetmate-qa'),rest:image('supabase_rest_sweetmate-qa'),realtime:image('supabase_realtime_sweetmate-qa')};
const jwt=role=>{const e=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),p=e({alg:'HS256',typ:'JWT'})+'.'+e({role,iss:'supabase',exp:Math.floor(Date.now()/1000)+1800});return p+'.'+createHmac('sha256',secret).update(p).digest('base64url');};
const anon=jwt('anon'),service=jwt('service_role');
const useEs256=process.argv.includes('--es256');
const ec=useEs256?generateKeyPairSync('ec',{namedCurve:'P-256'}):null,signingKid=randomUUID();
const signingKey=ec?{...ec.privateKey.export({format:'jwk'}),kid:signingKid,use:'sig',key_ops:['sign','verify'],alg:'ES256'}:null;
const publicKeys=ec?{keys:[{...ec.publicKey.export({format:'jwk'}),kid:signingKid,use:'sig',alg:'ES256'},{kty:'oct',k:Buffer.from(secret).toString('base64url'),alg:'HS256'}]}:null;

const wait=ms=>new Promise(r=>setTimeout(r,ms));
function launch(key,env,port,args=[]){const flags=['run','--detach','--name',names[key],'--network',network,...args];for(const [k,v]of Object.entries(env))flags.push('--env',k+'='+v);flags.push(images[key]);run(flags);started.push(names[key]);if(port)return 'http://'+names[key]+':'+port;}
async function request(base,path,token,{method='GET',body,compatible=true}={}){const args=['exec',names.db,'curl','--noproxy','*','--silent','--show-error','--max-time','10','--write-out','\n%{http_code}',base+path,'-X',method,'-H','apikey: '+anon,'-H','Content-Type: application/json','-H','Prefer: return=representation','-H','x-sweetmate-chore-policy: single-obligation-v1'];if(token)args.push('-H','Authorization: Bearer '+token);if(compatible)args.push('-H','x-sweetmate-completion-policy: completion-cas-v1');if(body!==undefined)args.push('--data-binary',JSON.stringify(body));const raw=run(args),i=raw.lastIndexOf('\n');let data;try{data=JSON.parse(raw.slice(0,i)||'null');}catch{data=null;}return {status:Number(raw.slice(i+1)),data};}
async function ready(check,label){let last;for(let i=0;i<100;i++){try{if(await check())return;}catch(e){last=e;}await wait(200);}throw Error(label+' did not become ready'+(last?' ('+last.name+')':''));}
try {
 run(['network','create','--internal',network]);madeNetwork=true;
 run(['run','--detach','--rm','--name',names.db,'--network',network,'--read-only','--user','postgres','--tmpfs','/tmp:rw,nosuid,nodev,mode=1777','--entrypoint','/bin/sh',images.db,'-c',"initdb -D /tmp/db -U supabase_admin -A trust >/tmp/init.log 2>&1 && printf 'host all all 0.0.0.0/0 scram-sha-256\\nhost replication supabase_admin 0.0.0.0/0 scram-sha-256\\n' >> /tmp/db/pg_hba.conf && exec postgres -D /tmp/db -k /tmp -c listen_addresses=* -c unix_socket_directories=/tmp -c wal_level=logical -c max_replication_slots=10 -c max_wal_senders=10 -c statement_timeout=15000"]);started.push(names.db);
 await ready(()=>{sql('select 1');return true;},'Database');
 sql(`alter role supabase_admin password '${password}';create role postgres superuser;create role anon;create role authenticated;create role service_role bypassrls;create role authenticator login password '${password}';grant anon,authenticated,service_role to authenticator;create role supabase_auth_admin login createrole password '${password}';grant all on database postgres to supabase_auth_admin;create schema auth authorization supabase_auth_admin;alter role supabase_auth_admin set search_path=auth;create role supabase_realtime_admin;create schema extensions;create extension pgcrypto with schema extensions;create extension "uuid-ossp" with schema extensions;create schema cron;create schema vault;create schema _realtime;create schema realtime;create publication supabase_realtime;create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;create view vault.decrypted_secrets as select null::text as name,null::text as decrypted_secret where false;`);
 const authUrl=launch('auth',{GOTRUE_API_HOST:'0.0.0.0',GOTRUE_API_PORT:'9999',API_EXTERNAL_URL:'http://localhost:9999',GOTRUE_SITE_URL:'http://localhost',GOTRUE_DB_DRIVER:'postgres',GOTRUE_DB_DATABASE_URL:`postgres://supabase_auth_admin:${password}@${names.db}:5432/postgres?sslmode=disable`,GOTRUE_JWT_SECRET:secret,...(useEs256?{GOTRUE_JWT_KEYS:JSON.stringify([signingKey]),GOTRUE_JWT_VALIDMETHODS:'HS256,ES256',GOTRUE_JWT_VALID_METHODS:'HS256,ES256'}:{}),GOTRUE_JWT_AUD:'authenticated',GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',GOTRUE_JWT_ADMIN_ROLES:'service_role',GOTRUE_JWT_EXP:'3600',GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',GOTRUE_MAILER_AUTOCONFIRM:'true',GOTRUE_DISABLE_SIGNUP:'false',GOTRUE_PASSWORD_MIN_LENGTH:'12',GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED:'true',GOTRUE_SECURITY_REFRESH_TOKEN_REUSE_INTERVAL:'0'},9999,['--read-only','--tmpfs','/tmp:rw,nosuid,nodev,mode=1777']);
 await ready(async()=> (await request(authUrl,'/health')).status===200,'Auth');
 // Native Supabase JWT identity helpers, read as definitions only from local QA.
 const helpers=run(['exec','supabase_db_sweetmate-qa','psql','-U','supabase_admin','-d','postgres','-At','-c',"select pg_get_functiondef(oid)||';' from pg_proc where oid in ('auth.uid()'::regprocedure,'auth.role()'::regprocedure);"]);
 sql(helpers+';grant usage on schema auth to anon,authenticated;grant execute on function auth.uid(),auth.role() to anon,authenticated;');
 const launcher=readFileSync(resolve(root,'scripts/qa-browser/start.mjs'),'utf8'),a=launcher.indexOf('function prepareMigration('),b=launcher.indexOf('async function copySchema()',a),context={};runInNewContext(launcher.slice(a,b)+';this.prepare=prepareMigration;',context);
 const migrations=readdirSync(resolve(root,'supabase/migrations')).filter(n=>n.endsWith('.sql')).sort();for(const name of migrations){let text=context.prepare(name,readFileSync(resolve(root,'supabase/migrations',name),'utf8'));text=text.replace(/create extension if not exists (pgcrypto|pg_cron|pg_net)(?: with schema \w+)?;/gi,'');sql(text);}
 sql('grant usage on schema public to anon,authenticated;grant select,insert,update,delete on public.chores,public.household_states to authenticated;grant select on public.household_members,public.households,public.shared_borrow_items,public.private_borrow_items to authenticated;');
 for (const arg of process.argv.filter(value=>value.startsWith('--sql-test='))) {
  const path=arg.slice('--sql-test='.length);sql(readFileSync(resolve(root,path),'utf8'));console.log('PASS isolated PostgreSQL regression: '+path);
 }
 if(process.argv.includes('--constraint-recovery')) sql('grant select,insert,update,delete on public.shopping_lists,public.shopping_items to authenticated;grant select on public.household_preferences to authenticated;');
 const restUrl=launch('rest',{PGRST_DB_URI:`postgres://authenticator:${password}@${names.db}:5432/postgres`,PGRST_DB_SCHEMAS:'public',PGRST_DB_ANON_ROLE:'anon',PGRST_JWT_SECRET:useEs256?JSON.stringify(publicKeys):secret},3000,['--read-only']);
 await ready(async()=> (await request(restUrl,'/chores?select=id&limit=0',jwt('authenticated'))).status===200,'REST');
 const realtimeUrl=launch('realtime',{PORT:'4000',DB_HOST:names.db,DB_PORT:'5432',DB_USER:'supabase_admin',DB_PASSWORD:password,DB_NAME:'postgres',DB_AFTER_CONNECT_QUERY:'SET search_path TO _realtime',DB_ENC_KEY:'supabaserealtime',API_JWT_SECRET:secret,...(useEs256?{API_JWT_JWKS:JSON.stringify(publicKeys)}:{}),METRICS_JWT_SECRET:secret,APP_NAME:'realtime',SECRET_KEY_BASE:randomBytes(48).toString('hex'),ERL_AFLAGS:'-proto_dist inet_tcp',DNS_NODES:"''",SEED_SELF_HOST:'true',SELF_HOST_TENANT_NAME:'realtime-dev',RUN_JANITOR:'true'},4000,['--tmpfs','/tmp:rw,nosuid,nodev,mode=1777']);
 await ready(()=>sql("select count(*) from _realtime.tenants where external_id='realtime-dev';").trim()==='1','Realtime tenant');
 await ready(()=>sql("select to_regclass('realtime.subscription') is not null;").trim()==='t','Realtime database migrations');
 await ready(async()=> (await request(realtimeUrl,'/api/tenants/realtime-dev/health',service)).status===200,'Realtime HTTP/tenant health');
 const users=[];for(const label of ['owner','member','outsider']){const email='qa-'+label+'-'+id+'@example.invalid',pw=randomBytes(24).toString('base64url');const created=await request(authUrl,'/admin/users',service,{method:'POST',body:{email,password:pw,email_confirm:true}});assert.equal(created.status,200);const signed=await request(authUrl,'/token?grant_type=password',anon,{method:'POST',body:{email,password:pw}});assert.equal(signed.status,200);assert.equal(signed.data.user.id,created.data.id);assert.equal(JSON.parse(Buffer.from(signed.data.access_token.split('.')[0],'base64url')).alg,useEs256?'ES256':'HS256');users.push({id:created.data.id,email,pw,session:signed.data});}
 const [owner,member,outsider]=users,home=randomUUID();
 assert.equal((await request(authUrl,'/token?grant_type=password',anon,{method:'POST',body:{email:owner.email,password:'wrong-password-fixture'}})).status,400);
 sql(`insert into public.households(id,name,invite_code,created_by) values('${home}','Disposable service safeguards','SVC12345','${owner.id}');insert into public.household_members(household_id,user_id,display_name,role,status) values('${home}','${owner.id}','Owner','owner','active'),('${home}','${member.id}','Member','member','active');insert into public.household_states(household_key,household_id,state,updated_by) values('${home}','${home}','{"roommates":[{"id":"${owner.id}","points":0,"weeklyPoints":0},{"id":"${member.id}","points":0,"weeklyPoints":0}]}','${owner.id}');insert into public.chores(id,household_id,title,assigned_to,points,due_date) values('service-case','${home}','Disposable service fixture','${owner.id}',5,now());`);
 const runner='sm-auth-observer-'+id,runnerImage=image('supabase_storage_sweetmate-qa');
 run(['run','--detach','--name',runner,'--network',network,'--read-only','--entrypoint','node','--volume',root+':/workspace:ro',runnerImage,'-e','setInterval(()=>{},10000)']);started.push(runner);
 observer=spawn('docker',['exec','-i',runner,'node','/workspace/scripts/reliability/isolated-realtime-observer.mjs'],{stdio:['pipe','pipe','pipe']});
 const pending=new Map();let nextId=0;const lines=createInterface({input:observer.stdout});lines.on('line',line=>{let m;try{m=JSON.parse(line);}catch{return;}const p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error)):p.resolve(m.result);}});let observerError='';observer.stderr.on('data',d=>observerError+=d);observer.on('exit',()=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('Observer exited: '+observerError.slice(-1500)));}pending.clear();});
 observerRpc=m=>new Promise((resolve,reject)=>{const id=++nextId,timer=setTimeout(()=>{pending.delete(id);reject(Error('Observer command timed out'));},30000);pending.set(id,{resolve,reject,timer});observer.stdin.write(JSON.stringify({...m,id})+'\n');});
 const getEvents=()=>observerRpc({op:'events'});
 for(const [user,label] of [[member,'member'],[outsider,'outsider']])await observerRpc({op:'subscribe',url:realtimeUrl,anon,token:user.session.access_token,userId:user.id,label});
 await ready(()=>Number(sql('select count(*) from realtime.subscription;').trim())>=6,'Realtime database subscriptions');
 console.log('PASS real Auth creates/signs in disposable users and rejects wrong passwords; member/outsider Realtime subscriptions established.');
 sql("select public.set_app_write_pause(true,'rehearsal');");
 const refreshed=await request(authUrl,'/token?grant_type=refresh_token',anon,{method:'POST',body:{refresh_token:member.session.refresh_token}});assert.equal(refreshed.status,200,'Auth refresh remains available during pause');member.session=refreshed.data;await observerRpc({op:'auth',label:'member',token:member.session.access_token});assert.equal((await request(authUrl,'/user',member.session.access_token)).data.id,member.id);
 const paused=await request(restUrl,'/chores?id=eq.service-case',owner.session.access_token,{method:'PATCH',body:{completed:true,completed_by_user_id:owner.id,completion_revision:1}});assert.equal(paused.status,503);assert.equal(paused.data.details,'SM_WRITE_PAUSED');assert.equal((await request(restUrl,'/chores?select=id',member.session.access_token)).data.length,1);assert.equal((await request(restUrl,'/chores?select=id',outsider.session.access_token)).data.length,0);
 sql("select public.activate_chore_completion_guard('rehearsal');select public.set_app_write_pause(false,'rehearsal');");
 const complete=()=>request(restUrl,'/chores?id=eq.service-case',owner.session.access_token,{method:'PATCH',body:{completed:true,completed_by_user_id:owner.id,completion_revision:1}});assert.equal((await complete()).status,200);
 await ready(async()=>{const events=await getEvents();return events.member.some(p=>p.table==='chores'&&p.row.completion_revision===1)&&events.member.some(p=>p.table==='household_states'&&p.row.state.roommates.find(r=>r.id===owner.id)?.points===5);},'Canonical Realtime state');
 assert.equal((await request(restUrl,'/chores?id=eq.service-case',member.session.access_token)).data[0].completion_revision,1);
 await wait(700);assert.equal((await getEvents()).outsider.length,0,'Outsider must receive no household events');
 console.log('PASS real Auth refresh during pause; pause 503/read access; canonical completion and score Realtime converge with REST; outsider receives no household data.');
 const before=(await getEvents()).member.length;const stale=await request(restUrl,'/chores?id=eq.service-case',member.session.access_token,{method:'PATCH',body:{completed:false,completed_by_user_id:null,completion_revision:0}});assert.equal(stale.status,409);await wait(500);assert.equal((await getEvents()).member.length,before,'Rejected write must not create Realtime state');
 const undo=await request(restUrl,'/chores?id=eq.service-case',owner.session.access_token,{method:'PATCH',body:{completed:false,completed_by_user_id:null,completion_revision:2}});assert.equal(undo.status,200);await ready(async()=>{const events=await getEvents();return events.member.some(p=>p.table==='chores'&&p.row.completion_revision===2)&&events.member.some(p=>p.table==='household_states'&&p.row.state.roommates.find(r=>r.id===owner.id)?.points===0);},'Realtime undo');
 const removed=await request(restUrl,'/rpc/remove_household_member',owner.session.access_token,{method:'POST',body:{target_household_id:home,target_user_id:member.id}});assert.equal(removed.status,204);await ready(async()=>{const events=await getEvents();return events.member.some(p=>p.table==='household_members'&&p.row.status==='removed');},'Own membership revocation');assert.equal((await request(restUrl,'/chores?select=id',member.session.access_token)).data.length,0);assert.equal((await request(authUrl,'/user',member.session.access_token)).status,200);
 const removedBefore=(await getEvents()).member.filter(p=>['chores','household_states'].includes(p.table)).length;const completeAgain=await request(restUrl,'/chores?id=eq.service-case',owner.session.access_token,{method:'PATCH',body:{completed:true,completed_by_user_id:owner.id,completion_revision:3}});assert.equal(completeAgain.status,200);await wait(1000);assert.equal((await getEvents()).member.filter(p=>['chores','household_states'].includes(p.table)).length,removedBefore,'Removed member must receive no later chore or state payload');
 console.log('PASS stale conflict causes no change event; undo converges; removed member sees own revocation, loses REST and Realtime household access, and keeps Auth account.');
 if(process.argv.includes('--expense-guests')) {
  const guestId=randomUUID();
  const created=await request(restUrl,'/rpc/ensure_expense_guest',owner.session.access_token,{method:'POST',body:{p_household_id:home,p_guest_id:guestId,p_name:'Sam fixture'}});
  assert.equal(created.status,200);const guest=Array.isArray(created.data)?created.data[0]:created.data;
  assert.equal(guest.id,guestId);assert.equal(guest.household_id,home);
  const list=await request(restUrl,'/rpc/get_expense_guests',owner.session.access_token,{method:'POST',body:{p_household_id:home}});assert.equal(list.status,200);assert(list.data.some(row=>row.id===guestId));
  const denied=await request(restUrl,'/rpc/get_expense_guests',outsider.session.access_token,{method:'POST',body:{p_household_id:home}});assert.equal(denied.status,403);
  assert.equal(sql(`select count(*) from auth.users where id='${guestId}';`).trim(),'0');
  const e='guest-http-'+randomUUID();const saved=await request(restUrl,'/rpc/mutate_expense',owner.session.access_token,{method:'POST',body:{p_household_id:home,p_operation_id:randomUUID(),p_action:'create',p_expense_id:e,p_payload:{title:'HTTP guest fixture',category:'other',paidBy:guestId,amountCents:1000,date:'2026-12-01',sharedWith:[owner.id],allocations:[{participantId:owner.id,amountCents:1000}]}}});assert.equal(saved.status,200);
  assert.equal(sql(`select paid_by::text from public.expenses where id='${e}';`).trim(),guestId);
  console.log('PASS actual PostgREST named guest create/list, outsider denial, guest payer expense, no login or membership.');
 }
 if(process.argv.includes('--constraint-recovery')) {
  const missing='missing-'+randomUUID(),orphan='orphan-'+randomUUID(),failedId=randomUUID();
  const invalid={name:'shopping_items',rpc:false,method:'POST',body:{id:orphan,household_id:home,list_id:missing,name:'Isolated item',sort_order:0,entry:{}},query:[],prefer:'return=representation',accept:''};
  const rejected=await request(restUrl,'/rpc/execute_app_operation',owner.session.access_token,{method:'POST',body:{operation_id:failedId,operation_request:invalid}});
  assert.equal(rejected.status,200);assert.equal(rejected.data.status,422);assert.equal(rejected.data.data.code,'23503');
  assert.equal(sql(`select count(*) from public.app_operation_receipts where operation_id='${failedId}';`).trim(),'0');
  const readSettings=await request(restUrl,'/household_preferences?select=household_complete&household_id=eq.'+home,owner.session.access_token);assert.equal(readSettings.status,200);
  const rollbackList='rollback-'+randomUUID(),batchId=randomUUID();
  const createList={name:'shopping_lists',rpc:false,method:'POST',body:{id:rollbackList,household_id:home,name:'Must roll back',sort_order:0,entry:{}},query:[],prefer:'return=representation',accept:''};
  const batch=await request(restUrl,'/rpc/execute_app_operation',owner.session.access_token,{method:'POST',body:{operation_id:batchId,operation_request:{name:'batch',rpc:true,method:'POST',body:[createList,invalid],query:[],prefer:'',accept:''}}});
  assert.equal(batch.status,200);assert.equal(batch.data.status,422);assert.equal(batch.data.data.code,'SM_BATCH_REJECTED');
  assert.equal(sql(`select count(*) from public.shopping_lists where id='${rollbackList}';`).trim(),'0');
  assert.equal(sql(`select count(*) from public.app_operation_receipts where operation_id='${batchId}' or operation_id=md5('${batchId}:1')::uuid;`).trim(),'0');
  console.log('PASS actual PostgREST legacy-compatible 422 save envelope, no false receipts, settings read access and atomic batch rejection.');
 }
 const receiptId=randomUUID(),operation={name:'chores',rpc:false,method:'PATCH',body:{completed:false,completed_by_user_id:null,completion_revision:4},query:[['id','eq.service-case']],prefer:'return=representation',accept:''};
 const envelope={operation_id:receiptId,operation_request:operation};
 const committed=await request(restUrl,'/rpc/execute_app_operation',owner.session.access_token,{method:'POST',body:envelope});assert.equal(committed.status,200);assert.equal(committed.data.status,200);
 sql("select public.set_app_write_pause(true,'rehearsal');");
 const replayed=await request(restUrl,'/rpc/execute_app_operation',owner.session.access_token,{method:'POST',body:envelope});assert.equal(replayed.status,200);assert.deepEqual(replayed.data,committed.data);assert.equal(sql("select count(*) from public.app_operation_receipts;").trim(),'1');assert.equal(JSON.parse(sql(`select state from public.household_states where household_id='${home}';`)).roommates.find(r=>r.id===owner.id).points,0);
 const pausedLogin=await request(authUrl,'/token?grant_type=password',anon,{method:'POST',body:{email:owner.email,password:owner.pw}});assert.equal(pausedLogin.status,200);
 sql("select public.set_app_write_pause(false,'rehearsal');");
 await wait(500);assert.equal((await getEvents()).outsider.length,0);assert.equal((await getEvents()).member.filter(p=>['chores','household_states'].includes(p.table)).length,removedBefore);
 console.log('PASS real Auth sign-in during pause and committed-operation HTTP receipt replay without duplicate effect.');
 const signout=await request(authUrl,'/logout',member.session.access_token,{method:'POST'});assert.equal(signout.status,204);const afterSignout=await request(authUrl,'/token?grant_type=refresh_token',anon,{method:'POST',body:{refresh_token:member.session.refresh_token}});assert.equal(afterSignout.status,400);
 const deleted=await request(authUrl,'/admin/users/'+outsider.id,service,{method:'DELETE'});assert.equal(deleted.status,200);assert([401,403].includes((await request(authUrl,'/user',outsider.session.access_token)).status));
 console.log('PASS real Auth signout invalidates refresh; disposable user deletion invalidates Auth user lookup.');
 const result={passed:true,migrations:migrations.length,users:3,network:'internal',hostPorts:'none',images:'preinstalled',cloudConfigurationCertified:false,sessionAlgorithm:useEs256?'ES256':'HS256',verifiedAt:new Date().toISOString(),authVersion:(await request(authUrl,'/health')).data?.version,eventCounts:Object.fromEntries(Object.entries(await getEvents()).map(([label,rows])=>[label,rows.length]))};writeFileSync(join(diagnostics,'verification.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});console.log(JSON.stringify(result));console.log('Private evidence:',join(diagnostics,'verification.json'));
} catch(error){
 if(observerRpc){try{writeFileSync(join(diagnostics,'events.json'),JSON.stringify(await observerRpc({op:'events'}),null,2),{mode:0o600});}catch{}}
 for(const name of started){const logs=spawnSync('docker',['logs',name],{encoding:'utf8'});const text=((logs.stdout??'')+(logs.stderr??'')).replaceAll(password,'[fixture-password]').replaceAll(secret,'[fixture-secret]');const p=join(diagnostics,name+'.log');writeFileSync(p,text,{mode:0o600});}console.error('Private isolated diagnostics:',diagnostics);throw error;
} finally {
 if(observerRpc){try{await observerRpc({op:'close'});}catch{}observer?.stdin.end();}
 for(const name of [...started].reverse()){try{run(['stop','--timeout','3',name]);if(spawnSync('docker',['inspect',name],{stdio:'ignore'}).status===0)run(['rm',name]);}catch{console.error('Cleanup needs inspection for',name);}}
 if(madeNetwork){try{run(['network','rm',network]);}catch{console.error('Cleanup needs inspection for network',network);}}
 console.log('Removed only this run’s disposable service containers/network; existing QA and production were not modified.');
}
