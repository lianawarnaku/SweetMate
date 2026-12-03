import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'../..');
const ts=createRequire(root+'/artifacts/mobile/package.json')('typescript');
const modules={};
for(const name of ['calendar','googleSchedule']) {
  const exports={};
  const js=ts.transpileModule(readFileSync(`${root}/supabase/functions/_shared/${name}.ts`,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  runInNewContext(js,{exports,Date,URL,URLSearchParams,TextEncoder,Uint8Array,crypto:webcrypto,AbortSignal,fetch,console,require:name=>modules[name]});
  modules[`./${name}.ts`]=exports;
}
const {createCalendarService,CalendarFailure,googleApiFailure}=modules['./calendar.ts'];
const {createGoogleScheduleService}=modules['./googleSchedule.ts'];
const json=(body,status=200)=>new Response(JSON.stringify(body),{status});
const expired={user_id:'me',refresh_token:'offline',access_token:'stale',access_token_expires_at:'2020-01-01',updated_at:'2026-11-25T19:00:00Z'};
const valid={...expired,access_token_expires_at:new Date(Date.now()+3600000).toISOString()};
function database(initial) {
  const state={row:initial?{...initial}:null,writes:[],finishes:[]};
  return Object.assign(state,{
    from:table=>{
      assert.equal(table,'google_calendar_connections');
      const filters=[]; let update;
      const query={select:()=>query,eq:(key,value)=>{assert.notEqual(key,'refresh_token','never put a provider token in a request URL');filters.push([key,value]);return query;},update:value=>{update=value;return query;},maybeSingle:async()=>{
        assert(filters.some(([key,value])=>key==='user_id'&&value==='me'));
        if(update) {
          if(!state.row||!filters.every(([key,value])=>state.row[key]===value)) return {data:null,error:null};
          state.writes.push(update);state.row={...state.row,...update};
        }
        return {data:state.row?{...state.row}:null,error:null};
      }};return query;
    },
    rpc:async(name,args)=>{if(name==='begin_personal_schedule_sync') return {data:{token:'lease',calendarIds:['primary'],taskListIds:[]},error:null};state.finishes.push(args);return {data:true,error:null};},
  });
}
const config={clientId:'client',clientSecret:'secret'};
// Status checks must distinguish a healthy legacy grant from one that really
// lacks Calendar-list/Tasks permissions before skipping explicit consent.
{
  const db=database({...valid,scope:'https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/tasks.readonly'});
  const service=createCalendarService(db,config,async()=>{throw new Error('cached token should be reused');});
  assert.equal((await service.status('me')).connected,true);
  db.row.scope='https://www.googleapis.com/auth/calendar.events';
  const result=await service.status('me');assert.equal(result.connected,false);assert.equal(result.permissionsRequired,true);
  db.row.scope=['calendar.events.readonly','calendar.events.owned','calendar.calendarlist.readonly','tasks.readonly'].map(scope=>'https://www.googleapis.com/auth/'+scope).join(' ');
  assert.equal((await service.status('me')).connected,true);
}
// A cached API token can be rejected before its advertised expiry. Renew it
// once using offline access; keep a rotated refresh token on the server.
{
  const db=database(valid);let refreshes=0,reads=0;
  const service=createCalendarService(db,config,async(url,init)=>{
    if(url.includes('/token')) {refreshes++;assert.equal(init.body.get('refresh_token'),'offline');return json({access_token:'renewed',refresh_token:'rotated',expires_in:3600});}
    reads++;assert.equal(init.headers.Authorization,reads===1?'Bearer stale':'Bearer renewed');
    return reads===1?json({},401):json({items:[]});
  });
  assert.equal((await service.authorizedRequest('me','https://www.googleapis.com/calendar/v3/test')).status,200);
  assert.equal(refreshes,1);assert.equal(reads,2);assert.equal(db.row.refresh_token,'rotated');
}
// Duplicate status/sync callers share the same silent renewal.
{
  const db=database(expired);let refreshes=0;
  const service=createCalendarService(db,config,async()=>{refreshes++;await Promise.resolve();return json({access_token:'renewed'});});
  assert.deepEqual(await Promise.all([service.accessToken('me'),service.accessToken('me'),service.accessToken('me')]),['renewed','renewed','renewed']);
  assert.equal(refreshes,1);
}
// A late response cannot overwrite a grant saved by another device, nor
// recreate a connection the person disconnected during a refresh.
for(const rejected of [false,true]) {
  const db=database(expired);
  const service=createCalendarService(db,config,async()=>{db.row={...valid,updated_at:'2026-12-02T19:00:00Z',refresh_token:'new-grant',access_token:'new-account-access'};return rejected?json({error:'invalid_grant'},400):json({access_token:'old-result'});});
  assert.equal(await service.accessToken('me'),'new-account-access');assert.equal(db.writes.length,0);
}
{
  const db=database(expired);
  const service=createCalendarService(db,config,async()=>{db.row=null;return json({access_token:'late-result'});});
  await assert.rejects(service.accessToken('me'),e=>e.code==='GOOGLE_RECONNECT_REQUIRED');assert.equal(db.row,null);assert.equal(db.writes.length,0);
}
// Only Google's explicit invalid_grant proves the offline grant is unusable.
for(const [status,body,code] of [[400,{error:'invalid_grant'},'GOOGLE_RECONNECT_REQUIRED'],[400,{error:'invalid_request'},'GOOGLE_UNAVAILABLE'],[400,{error:'other'},'GOOGLE_UNAVAILABLE'],[401,{error:'invalid_client'},'GOOGLE_NOT_CONFIGURED'],[429,{},'GOOGLE_UNAVAILABLE'],[503,{},'GOOGLE_UNAVAILABLE'],[200,{},'GOOGLE_UNAVAILABLE']]) {
  const db=database(expired);const service=createCalendarService(db,config,async()=>json(body,status));
  await assert.rejects(service.accessToken('me'),e=>e.code===code);assert.equal(db.writes.length,0);
}
{
  const service=createCalendarService(database(expired),config,async()=>{throw new Error('private-network-error');});
  await assert.rejects(service.accessToken('me'),e=>e.code==='GOOGLE_UNAVAILABLE'&&!e.message.includes('private'));
}
{
  let reads=0;const service=createCalendarService(database(valid),config,async url=>url.includes('/token')?json({access_token:'renewed'}):(reads++,json({},401)));
  await assert.rejects(service.authorizedRequest('me','https://www.googleapis.com/calendar/v3/test'),e=>e.code==='GOOGLE_UNAVAILABLE');assert.equal(reads,2,'never loop endlessly on rejected API tokens');
}
for(const [reason,code] of [['insufficientPermissions','GOOGLE_SCHEDULE_PERMISSION'],['rateLimitExceeded','GOOGLE_UNAVAILABLE'],['userRateLimitExceeded','GOOGLE_UNAVAILABLE'],['accessNotConfigured','GOOGLE_NOT_CONFIGURED'],['forbidden','GOOGLE_SCHEDULE_UNAVAILABLE']]) {
  const error=await googleApiFailure(json({error:{errors:[{reason}],message:'private-description'}},403));
  assert.equal(error.code,code);assert(!error.message.includes('private'));if(reason!=='insufficientPermissions')assert(!error.message.includes('Reconnect'));
}
// A real paginated sync uses the same authorized transport, including when
// the next page rejects the first page's cached token.
{
  const db=database(valid);let pages=0,refreshes=0;
  const calendar=createCalendarService(db,config,async(url,init)=>{
    if(url.includes('/token')) {refreshes++;return json({access_token:'renewed'});}
    pages++;
    if(!url.includes('pageToken')) return json({items:[],nextPageToken:'next'});
    return init.headers.Authorization==='Bearer stale'?json({},401):json({items:[]});
  });
  await createGoogleScheduleService(db,calendar.authorizedRequest).sync('me');
  assert.equal(refreshes,1);assert.equal(pages,3);assert.equal(db.finishes.length,1);assert(!db.finishes[0].error_code);
}
{
  const db=database(expired);const calendar=createCalendarService(db,config,async()=>json({error:'invalid_grant'},400));
  await assert.rejects(createGoogleScheduleService(db,calendar.authorizedRequest).sync('me'),e=>e instanceof CalendarFailure&&e.code==='GOOGLE_RECONNECT_REQUIRED');
  assert.equal(db.finishes[0].error_code,'GOOGLE_RECONNECT_REQUIRED');assert.equal(db.finishes[0].items.length,0,'failure must retain previously imported items');
}
console.log('Google silent renewal, rotated tokens, concurrent reconnect/disconnect safety, bounded API retry, error classification and paginated sync tests passed.');
