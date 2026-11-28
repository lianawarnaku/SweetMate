// Disposable PostgreSQL + PostgREST from already installed images. No live data,
// builds, downloads, exposed ports or existing QA mutations. Network is internal.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {runInNewContext} from 'node:vm';
import {randomUUID,createHmac} from 'node:crypto';
const root=resolve(import.meta.dirname,'../..'),id=randomUUID().slice(0,8),network='sm-rest-test-'+id,db='sm-rest-db-'+id,rest='sm-rest-api-'+id;
const password=randomUUID(),secret=randomUUID()+randomUUID();
const owner='11111111-1111-4111-8111-111111111111',household='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const run=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',timeout:120000,stdio:['pipe','pipe','pipe']});
const sql=query=>run(['exec','-i',db,'psql','-h','/tmp','-X','-U','supabase_admin','-d','postgres','-v','ON_ERROR_STOP=1','-At'],query);
const pgImage=run(['inspect','--format','{{.Image}}','supabase_db_sweetmate-qa']).trim();
const restImage=run(['inspect','--format','{{.Image}}','supabase_rest_sweetmate-qa']).trim();
let madeNetwork=false,madeDb=false,madeRest=false;
try {
 run(['network','create','--internal',network]);madeNetwork=true;
 run(['run','--detach','--rm','--name',db,'--network',network,'--read-only','--user','postgres','--tmpfs','/tmp:rw,nosuid,nodev,mode=1777','--entrypoint','/bin/sh',pgImage,'-c',"initdb -D /tmp/db -U supabase_admin -A trust >/tmp/init.log 2>&1 && printf 'host postgres authenticator 0.0.0.0/0 scram-sha-256\n' >> /tmp/db/pg_hba.conf && exec postgres -D /tmp/db -k /tmp -c listen_addresses=* -c unix_socket_directories=/tmp -c statement_timeout=10000"]);madeDb=true;
 let ready=false;
 for(let i=0;i<60;i++){try{sql('select 1');ready=true;break;}catch{await new Promise(r=>setTimeout(r,150));}}
 assert(ready,'Disposable PostgreSQL did not start');
 sql(`create role postgres;create role anon;create role authenticated;create role service_role bypassrls;create role authenticator login password '${password}';grant anon,authenticated to authenticator;
 create schema auth;create schema extensions;create schema cron;create schema vault;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',created_at timestamptz default now());
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid$$;
 create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb->>'role'$$;
 grant usage on schema auth to anon,authenticated;grant execute on function auth.uid(),auth.role() to anon,authenticated;
 create publication supabase_realtime;
 create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
 create view vault.decrypted_secrets as select null::text as name,null::text as decrypted_secret where false;`);
 const launcher=readFileSync(resolve(root,'scripts/qa-browser/start.mjs'),'utf8');const start=launcher.indexOf('function prepareMigration('),end=launcher.indexOf('async function copySchema()',start);const context={};runInNewContext(launcher.slice(start,end)+';this.prepare=prepareMigration;',context);
 const migrations=readdirSync(resolve(root,'supabase/migrations')).filter(n=>n.endsWith('.sql')).sort();
 for(const name of migrations){let text=context.prepare(name,readFileSync(resolve(root,'supabase/migrations',name),'utf8'));text=text.replace(/create extension if not exists (pgcrypto|pg_cron|pg_net)(?: with schema \w+)?;/gi,'');sql(text);}
 sql(`insert into auth.users(id) values('${owner}');insert into public.households(id,name,invite_code,created_by) values('${household}','Disposable REST safeguards','RST12345','${owner}');
 insert into public.household_members(household_id,user_id,display_name,role,status) values('${household}','${owner}','Disposable','owner','active');
 insert into public.household_states(household_key,household_id,state,updated_by) values('${household}','${household}','{"roommates":[{"id":"${owner}","points":0,"weeklyPoints":0}]}','${owner}');
 insert into public.chores(id,household_id,title,assigned_to,points,due_date) values('rest-case','${household}','Disposable REST fixture','${owner}',5,now());
 grant usage on schema public to anon,authenticated;grant select,insert,update,delete on public.chores,public.household_states to authenticated;`);
 run(['run','--detach','--rm','--name',rest,'--network',network,'--read-only','--env','PGRST_DB_URI=postgres://authenticator:'+password+'@'+db+':5432/postgres','--env','PGRST_DB_SCHEMAS=public','--env','PGRST_DB_ANON_ROLE=anon','--env','PGRST_JWT_SECRET='+secret,restImage]);madeRest=true;
 const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');const payload=encode({alg:'HS256',typ:'JWT'})+'.'+encode({role:'authenticated',sub:owner,exp:Math.floor(Date.now()/1000)+600});const jwt=payload+'.'+createHmac('sha256',secret).update(payload).digest('base64url');
 function request(path,{method='GET',body,compatible=false}={}){
  const args=['exec',db,'curl','--noproxy','*','--silent','--show-error','--max-time','10','--write-out','\n%{http_code}','http://'+rest+':3000'+path,'-H','Authorization: Bearer '+jwt,'-H','x-sweetmate-chore-policy: single-obligation-v1','-H','Content-Type: application/json','-H','Prefer: return=representation'];
  if(compatible)args.push('-H','x-sweetmate-completion-policy: completion-cas-v1');args.push('-X',method);if(body!==undefined)args.push('--data-binary',JSON.stringify(body));
  const result=run(args),split=result.lastIndexOf('\n');return {status:Number(result.slice(split+1)),data:JSON.parse(result.slice(0,split)||'null')};
 }
 let apiReady=false;
 for(let i=0;i<50;i++){try{if(request('/chores?select=id,completion_revision').status===200){apiReady=true;break;}}catch{}await new Promise(r=>setTimeout(r,150));}if(!apiReady){console.log(JSON.stringify(request('/chores?select=id')));const logs=spawnSync('docker',['logs','--tail','12',rest],{encoding:'utf8'});console.log(logs.stderr);}assert(apiReady,'Disposable PostgREST did not start');
 assert.equal(request('/chores?id=eq.rest-case',{method:'PATCH',body:{completed:true,completed_by_user_id:owner}}).status,200,'Inactive guard accepts legacy write');
 assert.equal(request('/chores?id=eq.rest-case',{method:'PATCH',body:{completed:false,completed_by_user_id:null}}).status,200);
 assert.throws(()=>sql("select public.activate_chore_completion_guard('rehearsal');"));
 sql("select public.set_app_write_pause(true,'rehearsal');");
 assert.equal(request('/chores?select=id').status,200,'Pause keeps reads open');
 const paused=request('/chores?id=eq.rest-case',{method:'PATCH',body:{completed:true,completed_by_user_id:owner}});assert.equal(paused.status,503);assert.equal(paused.data.code,'08006');assert.equal(paused.data.details,'SM_WRITE_PAUSED');
 const denied=request('/rpc/set_app_write_pause',{method:'POST',body:{p_paused:false,p_reason:'rehearsal'}});assert([401,403,404].includes(denied.status),'Ordinary caller cannot resume');
 sql("select public.activate_chore_completion_guard('rehearsal');");assert.equal(sql('select paused from public.app_write_control;').trim(),'t');
 sql("select public.set_app_write_pause(false,'rehearsal');");
 const conflict=request('/chores?id=eq.rest-case',{method:'PATCH',body:{completed:true,completed_by_user_id:owner}});assert.equal(conflict.status,409);assert.equal(conflict.data.code,'PT409');assert.equal(conflict.data.details,'SM_CHORE_CONFLICT');
 const completed=request('/chores?id=eq.rest-case',{method:'PATCH',compatible:true,body:{completed:true,completed_by_user_id:owner,completion_revision:1}});assert.equal(completed.status,200);assert.equal(completed.data[0].completion_revision,1);
 const state=JSON.parse(sql(`select state from public.household_states where household_id='${household}';`));assert.equal(state.roommates[0].points,5);
 assert.equal(request('/chores?id=eq.rest-case',{method:'PATCH',compatible:true,body:{completed:false,completed_by_user_id:null,completion_revision:2}}).status,200);
 const stale=request('/chores?id=eq.rest-case',{method:'PATCH',compatible:true,body:{completed:true,completed_by_user_id:owner,completion_revision:1}});assert.equal(stale.status,409);
 assert.equal(JSON.parse(sql(`select state from public.household_states where household_id='${household}';`)).roommates[0].points,0);
 console.log('PASS real isolated PostgREST: inactive legacy compatibility, HTTP 503 pause, reads open, denied client resume, pause-required activation, HTTP 409 legacy/stale conflict, valid complete/undo and canonical points.');
 console.log('Managed Auth/Realtime and physical devices remain unverified; extension loading/scheduling and Auth identity functions were fixture substitutes.');
} finally {
 if(madeRest)run(['stop','--timeout','3',rest]);if(madeDb)run(['stop','--timeout','3',db]);if(madeNetwork)run(['network','rm',network]);
 console.log('Removed only disposable REST/database containers and their internal network.');
}
