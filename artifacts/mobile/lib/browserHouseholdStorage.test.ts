import assert from 'node:assert/strict';
import { migrateHouseholdStorage } from './browserHouseholdStorage.ts';
const key='sweetmate:user:me:sweet:home:state';
function memory(){const data=new Map<string,string>();return {data,getItem:async(k:string)=>data.get(k)??null,setItem:async(k:string,v:string)=>{data.set(k,v);},removeItem:async(k:string)=>{data.delete(k);},getAllKeys:async()=>[...data.keys()],mergeItem:async()=>{}};}
const old=memory(),next=memory();const value=JSON.stringify({chores:[{id:'pending',completed:true}],shoppingSyncMeta:{pending:true}});old.data.set(key,value);old.data.set('auth-token','keep');
const storage=migrateHouseholdStorage(old,next);
assert.equal(await storage.getItem(key),value);assert.equal(next.data.get(key),value);assert(!old.data.has(key),'free the small browser quota only after preserving the whole snapshot');
assert.equal(await storage.getItem('auth-token'),'keep');await storage.setItem(key,'x'.repeat(6*1024*1024));assert.equal(next.data.get(key)?.length,6*1024*1024);
const rejected=memory(),failed=memory();rejected.data.set(key,value);failed.setItem=async()=>{throw Error('quota');};await assert.rejects(migrateHouseholdStorage(rejected,failed).getItem(key));assert.equal(rejected.data.get(key),value,'failed migration cannot erase pending cache data');
await storage.setItem('preference','setting');assert.equal(old.data.get('preference'),'setting');assert((await storage.getAllKeys()).includes(key));await storage.multiRemove([key]);assert(!next.data.has(key));assert.equal(old.data.get('auth-token'),'keep');
const other='sweetmate:user:other:sweet:home:state';await storage.setItem(other,value);await storage.setItem(key,value);await storage.multiRemove((await storage.getAllKeys()).filter(k=>k.startsWith('sweetmate:user:me:')));assert.equal(await storage.getItem(other),value,'account cleanup preserves another user');
const concurrent=memory(),cache=memory();concurrent.data.set(key,'old');const serial=migrateHouseholdStorage(concurrent,cache);await Promise.all([serial.getItem(key),serial.setItem(key,'new')]);assert.equal(await serial.getItem(key),'new','migration cannot overwrite a newer same-tab cache write');
console.log('Browser snapshots migrate after commit, preserve pending data on failure, free localStorage for saves, and remain isolated and deletable.');
