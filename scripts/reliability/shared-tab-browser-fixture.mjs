// Browser-only regression fixture. No Expo export/build and no Supabase access.
// Serves repository journal code transpiled in memory plus disposable test UI.
// node scripts/reliability/shared-tab-browser-fixture.mjs
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(new URL('../../artifacts/mobile/package.json',import.meta.url));
const ts=require('typescript');
const source=readFileSync(new URL('../../artifacts/mobile/lib/durableOperations.ts',import.meta.url),'utf8');
const journal=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
const app=`import {DurableOperations,operationStorageKey} from '/journal.js';
const run=new URL(location.href).searchParams.get('run');
if(!run||!/^qa-[a-z0-9-]+$/.test(run))throw Error('Disposable run required');
const user=run, prefix='fixture:'+run+':';
const result=document.querySelector('#result');
const show=text=>{result.textContent=text;};
let staged;
const storage={getItem:async key=>localStorage.getItem(key),setItem:async(key,value)=>localStorage.setItem(key,value)};
const coordination={exclusive:(name,work)=>navigator.locks.request('sweetmate-journal:'+name,{mode:'exclusive'},work),subscribe:(key,listener)=>{
 const changed=e=>{if(e.key===key)listener();};window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed);
}};
const engine=new DurableOperations({userId:user,storage,coordination,makeId:()=>crypto.randomUUID(),changed:ops=>{
 document.querySelector('#pending').textContent=String(ops.length);
},send:async op=>{
 const key=prefix+'receipts', receipts=JSON.parse(localStorage.getItem(key)||'{}');
 if(!receipts[op.id]){receipts[op.id]={status:200,data:op.request.body};localStorage.setItem(key,JSON.stringify(receipts));}
 return receipts[op.id];
}});
document.querySelector('#stage').onclick=async()=>{try{
 const label=document.querySelector('#label').value;
 staged=await engine.prepare({name:'shopping_items',method:'POST',rpc:false,body:{id:label},query:[],prefer:'',accept:''},user+':home');show('Staged '+label);
}catch(e){show('FAIL '+e.message);}};
document.querySelector('#send').onclick=async()=>{try{const receipt=await staged.send();show('Receipt '+receipt.data.id);}catch(e){show('FAIL '+e.message);}};
document.querySelector('#drain').onclick=async()=>{try{await engine.initialize();show('Drained; receipts '+Object.keys(JSON.parse(localStorage.getItem(prefix+'receipts')||'{}')).length);}catch(e){show('FAIL '+e.message);}};
document.querySelector('#inspect').onclick=()=>show(JSON.stringify({journal:JSON.parse(localStorage.getItem(operationStorageKey(user))||'{"operations":[]}').operations.map(op=>op.request.body.id),receipts:Object.values(JSON.parse(localStorage.getItem(prefix+'receipts')||'{}')).map(r=>r.data.id)}));
document.querySelector('#worker').onclick=async()=>{let worker;try{
 const name=prefix+'terminated-worker';worker=new Worker('/worker.js');
 await new Promise((resolve,reject)=>{worker.onmessage=resolve;worker.onerror=reject;worker.postMessage(name);});
 let acquired=false;const waiting=navigator.locks.request(name,async()=>{acquired=true;});
 await new Promise(r=>setTimeout(r,40));if(acquired)throw Error('Lock did not exclude another realm');
 worker.terminate();await Promise.race([waiting,new Promise((_,reject)=>setTimeout(()=>reject(Error('Terminated worker lock not released')),3000))]);
 show('PASS browser worker termination released exclusive lock');
}catch(e){show('FAIL '+e.message);}finally{worker?.terminate();}};
document.querySelector('#hold').onclick=()=>navigator.locks.request(prefix+'tab-owner',async()=>{show('Holding tab lock');await new Promise(()=>{});});
document.querySelector('#wait').onclick=async()=>{show('Waiting for tab lock');await navigator.locks.request(prefix+'tab-owner',async()=>show('PASS closed tab released exclusive lock'));};
document.querySelector('#cleanup').onclick=()=>{engine.dispose();for(const key of Object.keys(localStorage))if(key===operationStorageKey(user)||key.startsWith(prefix))localStorage.removeItem(key);show('Cleaned disposable run');};
show('Ready '+run);`;
const html=`<!doctype html><meta charset="utf-8"><title>Disposable shared-tab journal regression</title>
<h1>Disposable shared-tab journal regression</h1><p>No production data or app build. Same-origin tabs share only this run's fixture journal.</p>
<label>Entry label <input id="label" value="one"></label><button id="stage">Stage entry</button><button id="send">Send staged entry</button><button id="drain">Drain journal</button><button id="inspect">Inspect fixture</button>
<button id="worker">Test worker termination</button><button id="hold">Hold tab lock</button><button id="wait">Wait for tab lock</button><button id="cleanup">Clean disposable run</button><p>Pending: <output id="pending">0</output></p><pre id="result"></pre><script type="module" src="/app.js"></script>`;
const server=createServer((req,res)=>{res.setHeader('Cache-Control','no-store');res.setHeader('Access-Control-Allow-Origin','http://127.0.0.1:4186');
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 const body=path==='/journal.js'?journal:path==='/app.js'?app:path==='/worker.js'?"onmessage=e=>navigator.locks.request(e.data,async()=>{postMessage('locked');await new Promise(()=>{});});":path==='/'?html:null;
 if(body===null){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',path.endsWith('.js')?'text/javascript':'text/html');res.end(body);
});
server.listen(4186,'127.0.0.1',()=>console.log('Disposable journal fixture: http://127.0.0.1:4186/?run=qa-journal-20261128'));
