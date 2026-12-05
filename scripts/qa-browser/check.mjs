// Launcher smoke check with a simulated LOCAL Auth/REST backend. This is not
// an authenticated end-to-end test of Supabase or the SweetMate screens.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { cp, mkdir, writeFile, rm, mkdtemp } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
const repo=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const temp=await mkdtemp(join(tmpdir(),'sweetmate-qa-launcher-'));
let app, backend;
try {
 await mkdir(resolve(temp,'scripts'),{recursive:true});
 await cp(resolve(repo,'scripts/qa-browser'),resolve(temp,'scripts/qa-browser'),{recursive:true});
 await cp(resolve(repo,'supabase'),resolve(temp,'supabase'),{recursive:true,filter:source=>!source.includes('/.temp')});
 await mkdir(resolve(temp,'mock-bin'),{recursive:true});
 await writeFile(resolve(temp,'mock-bin/npm'),`#!/usr/bin/env node\nconsole.log(JSON.stringify({API_URL:'http://127.0.0.1:54321',ANON_KEY:'qa-public-key',SERVICE_ROLE_KEY:'qa-service-key'}));\n`,{mode:0o755});
 await mkdir(resolve(temp,'web-fixture'),{recursive:true});
 await writeFile(resolve(temp,'web-fixture/index.html'),'<title>Static fixture</title><script src="/app.js"></script>');
 await writeFile(resolve(temp,'web-fixture/app.js'),'const url="http://127.0.0.1:54321",key="SWEETMATE_QA_ANON_KEY_PLACEHOLDER";');
 const calls=[],users=[],members=new Map();
 backend=createServer(async(req,res)=>{
  const text=await Array.fromAsync(req).then(parts=>Buffer.concat(parts).toString());
  const body=text?JSON.parse(text):{};calls.push({path:req.url,body});
  let result;
  if(req.url==='/auth/v1/admin/users'){const n=String(users.length+1).repeat(8);const user={id:`${n}-1111-4111-8111-111111111111`,email:body.email,user_metadata:body.user_metadata};users.push(user);result=user;}
  else if(req.url.startsWith('/auth/v1/admin/users?'))result={users};
  else if(req.url.startsWith('/auth/v1/admin/users/')){const user=users.find(u=>u.id===req.url.split('/').at(-1));assert(user);if(req.method==='PUT')Object.assign(user,body);result=user;}
  else if(req.url.startsWith('/auth/v1/token')){const user=users.find(u=>u.email===body.email);assert(user);result={user,access_token:user.id,refresh_token:'local-test-refresh',expires_at:9999999999,token_type:'bearer'};}
  else if(req.url.startsWith('/rest/v1/households?'))result=[{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',name:'QA Sweet 1',invite_code:'SAVEDCODE'}];
  else if(req.url.startsWith('/rest/v1/household_members?')){const id=new URL(req.url,'http://local.test').searchParams.get('user_id').slice(3),member=members.get(id);if(req.method==='PATCH'){Object.assign(member,body);result=null;}else result=member?[member]:[];}
  else if(req.url==='/rest/v1/rpc/create_household'){assert.equal(body.household_name,'QA Sweet 1');const id=req.headers.authorization.slice(7);members.set(id,{user_id:id,display_name:body.member_name,status:'active'});result=[{household_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}];}
  else if(req.url==='/rest/v1/rpc/join_household'){const id=req.headers.authorization.slice(7);members.set(id,{user_id:id,display_name:body.member_name,status:'active'});result='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';}
  else if(req.url==='/rest/v1/household_preferences')result=null;
  else {res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));
 });
 await new Promise((done,reject)=>{backend.once('error',reject);backend.listen(54321,'127.0.0.1',done)});
 let output='';
 app=spawn(process.execPath,[resolve(temp,'scripts/qa-browser/start.mjs')],{cwd:temp,env:{...process.env,PATH:resolve(temp,'mock-bin')+':'+process.env.PATH,SWEETMATE_QA_REUSE_BACKEND:'1',SWEETMATE_QA_WEB_DIR:resolve(temp,'web-fixture'),SWEETMATE_QA_NO_OPEN:'1'},stdio:['ignore','pipe','pipe']});
 app.stdout.on('data',d=>output+=d);app.stderr.on('data',d=>output+=d);
 await new Promise((done,reject)=>{
  const deadline=setTimeout(()=>{clearInterval(poll);reject(new Error('Launcher readiness timeout: '+output))},20000);
  const poll=setInterval(()=>{if(output.includes('Ready: http://127.0.0.1:4172')){clearTimeout(deadline);clearInterval(poll);done()}else if(app.exitCode!==null){clearTimeout(deadline);clearInterval(poll);reject(new Error(output))}},100);
 });
 const launcher=await fetch('http://127.0.0.1:4172').then(r=>r.text());assert(launcher.includes('4173/qa-login'));assert(launcher.includes('4174/qa-login'));assert(launcher.includes('qa-sync-status'));assert(launcher.includes('/qa/version'));
 const a=await fetch('http://127.0.0.1:4173/qa/session').then(r=>r.json());
 const b=await fetch('http://127.0.0.1:4174/qa/session').then(r=>r.json());
 assert.notEqual(a.session.user.id,b.session.user.id);assert.equal(a.householdId,b.householdId);
 assert.equal(a.session.user.email,'avery@sweetmate.test');assert.equal(b.session.user.email,'blake@sweetmate.test');
 const version=await fetch('http://127.0.0.1:4173/qa/version').then(r=>r.json());assert.equal(version.sha,'fixture');assert.equal(version.message,'Up to date');
 const login=await fetch('http://127.0.0.1:4173/qa-login').then(r=>r.text());assert(login.includes('sb-127-auth-token'));
 const js=await fetch('http://127.0.0.1:4173/app.js').then(r=>r.text());assert(js.includes('qa-public-key'));assert(!js.includes('qa-service-key'));assert(!js.includes('PLACEHOLDER'));
 assert.equal((await fetch('http://127.0.0.1:4173/qa/session',{headers:{Origin:'https://unrelated.example'}})).status,403);
 assert.equal((await fetch('http://127.0.0.1:4173/missing.js')).status,404);
 assert.equal((await fetch('http://127.0.0.1:4172/walkthrough')).status,200);
 const sessions=[a,b];
 for(const [port,name] of [[4175,'Roha'],[4176,'Esha'],[4177,'Shay'],[4178,'Safa']]){assert(launcher.includes(`${port}/qa-login`));const session=await fetch(`http://127.0.0.1:${port}/qa/session`).then(r=>r.json());assert.equal(session.session.user.user_metadata.name,name);assert.equal(session.householdId,a.householdId);sessions.push(session);}
 assert.equal(new Set(sessions.map(s=>s.session.user.id)).size,6);
 assert.equal(users.length,6);assert.equal(calls.filter(c=>c.path==='/rest/v1/rpc/create_household').length,1);
 console.log('PASS: local fixture requests, six separate persona sessions, shared QA household, seven servers, public-key-only assets, login page, checklist and origin restriction.');
} finally {
 if(app && app.exitCode===null){app.kill('SIGTERM');await new Promise(done=>app.once('exit',done));}
 if(backend)await new Promise(done=>backend.close(done));
 await rm(temp,{recursive:true,force:true});
}
