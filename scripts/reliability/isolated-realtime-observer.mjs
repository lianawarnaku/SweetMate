// Child observer for test-isolated-auth-realtime.mjs, inside its internal network.
// Only accepts fresh fixture credentials over stdin. Never points at a live URL.
import {createInterface} from 'node:readline';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const mobile=createRequire('/workspace/artifacts/mobile/package.json'),s=createRequire(mobile.resolve('@supabase/supabase-js'));
const {RealtimeClient}=s('@supabase/realtime-js'),WS=createRequire(s.resolve('@supabase/realtime-js'))('ws');
class TenantSocket extends WS{constructor(url,protocols){super(url,protocols,{headers:{Host:'realtime-dev.localhost'}});}}
const clients=new Map(),events={};
async function handle(m){
 if(m.op==='subscribe'){
  assert.match(m.url,/^http:\/\/sm-auth-realtime-[a-f0-9]+:4000$/);
  const c=new RealtimeClient(m.url.replace('http:','ws:')+'/socket',{params:{apikey:m.anon},transport:TenantSocket,timeout:15000});clients.set(m.label,c);events[m.label]=[];await c.setAuth(m.token);
  const channel=c.channel('qa-'+m.label).on('postgres_changes',{event:'*',schema:'public',table:'chores'},p=>events[m.label].push({table:'chores',event:p.eventType,row:p.new})).on('postgres_changes',{event:'UPDATE',schema:'public',table:'household_states'},p=>events[m.label].push({table:'household_states',row:p.new})).on('postgres_changes',{event:'UPDATE',schema:'public',table:'household_members',filter:'user_id=eq.'+m.userId},p=>events[m.label].push({table:'household_members',row:p.new}));
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Subscribe timeout')),25000);channel.subscribe((status,error)=>{if(status==='SUBSCRIBED'){clearTimeout(timer);resolve();}else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)){clearTimeout(timer);reject(Error(status+' '+(error?.message??'')));}});});return true;
 }
 if(m.op==='events')return events;
 if(m.op==='auth'){await clients.get(m.label).setAuth(m.token);return true;}
 if(m.op==='close'){for(const c of clients.values()){await c.removeAllChannels();await c.disconnect();}return true;}
 throw Error('Unknown fixture command');
}
const input=createInterface({input:process.stdin});for await(const line of input){const m=JSON.parse(line);try{console.log(JSON.stringify({id:m.id,result:await handle(m)}));}catch(e){console.log(JSON.stringify({id:m.id,error:e.message}));}}
