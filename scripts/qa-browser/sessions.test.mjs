import {test} from 'node:test';import assert from 'node:assert/strict';import {personaSessionCache} from './sessions.mjs';
test('iframe reloads reuse unexpired sessions and new logins run one at a time',async()=>{
 let now=100_000,active=0,peak=0,calls=0;
 const get=personaSessionCache(async p=>{calls++;active++;peak=Math.max(peak,active);await Promise.resolve();active--;return {user:{id:p.id},expires_in:3600};},()=>now);
 const users=Array.from({length:6},(_,i)=>({id:String(i)}));
 const responses=await Promise.all(users.flatMap(p=>[get(p),get(p),get(p)]));
 assert.equal(calls,6);assert.equal(peak,1);assert.equal(responses[0],responses[1]);
 await get(users[0]);assert.equal(calls,6);
 await get(users[0],true);assert.equal(calls,7,'explicit sign-in after sign-out must obtain a new grant');
 now+=3_550_000;await get(users[0]);assert.equal(calls,8,'refresh ahead of expiration');
});
test('failed local logins remain retryable and cannot block another persona',async()=>{
 let fail=true,calls=0;const get=personaSessionCache(async p=>{calls++;if(p.id==='a'&&fail)throw Error('Auth timed out');return {expires_in:3600};});
 await assert.rejects(get({id:'a'}),/timed out/);await get({id:'b'});fail=false;await get({id:'a'});assert.equal(calls,3);
});
