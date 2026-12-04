import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { planChoreDay, planningWeekStart, addPlanningDays, missedChoreDaySuggestion } from './choreDayPlanning.ts';
import { householdDateKey } from './choreTimezone.ts';
const timezone='America/New_York',start=planningWeekStart(householdDateKey(new Date(),timezone));
const chores=[7,14,21].map((days,i)=>planChoreDay({id:`miss-${i}`,householdId:'home',title:'Weekly chore',category:'other',points:10,assignedTo:'a',recurring:'weekly',sourceKey:'weekly',scheduledDate:addPlanningDays(start,3-days),dueDate:`${addPlanningDays(start,3-days)}T17:00:00Z`,completed:false,skippedAt:new Date().toISOString(),skippedReason:'outstanding'},[],[],timezone));
async function fixture(){
 const calls:any[]=[];const storage=new Map<string,string>();const context:any={chores,currentUserId:'a',householdId:'home',householdTimezone:timezone,choreDayPreferences:[],choreDayPlanningReady:true,saveChoreDays:async(...args:any[])=>{calls.push(['save',...args]);}};
 const slots:any[]=[],effects:any[]=[],pending:Array<()=>void>=[];let cursor=0,effectCursor=0;
 const useState=(initial:any)=>{const i=cursor++;if(!(i in slots))slots[i]=initial;return [slots[i],(next:any)=>{slots[i]=typeof next==='function'?next(slots[i]):next;}];};
 const jsx=(type:any,props:any)=>({type,props});const exports:any={};
 const code=ts.transpileModule(readFileSync('components/ChoreDaySuggestion.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:false,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 runInNewContext(code,{exports,Date,require:(name:string)=>{
  if(name==='react')return {useState,useEffect:(fn:any,deps:any[])=>{const i=effectCursor++,old=effects[i];if(old&&deps.every((d,j)=>Object.is(d,old.deps[j])))return;pending.push(()=>{old?.cleanup?.();effects[i]={deps,cleanup:fn()};});}};
  if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};
  if(name==='react-native')return {Text:'Text',View:'View',StyleSheet:{create:(s:any)=>s}};
  if(name==='@react-native-async-storage/async-storage')return {default:{getItem:async(key:string)=>storage.get(key)??null,setItem:async(key:string,value:string)=>{storage.set(key,value);}}};
  if(name==='expo-router')return {router:{push:(path:string)=>calls.push(['route',path])}};
  if(name==='@/context/AppContext')return {useAppContext:()=>context};
  if(name==='@/constants/colors')return {useTheme:()=>({})};
  if(name==='@/components/GlassButton')return {GlassButton:'Button'};
  if(name==='@/lib/choreDayPlanning')return {missedChoreDaySuggestion,CHORE_DAYS:['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']};
  throw Error(name);
 }});
 const flatten=(node:any):any[]=>Array.isArray(node)?node.flatMap(flatten):node?.props?[node,...flatten(node.props.children)]:[];
 const render=()=>{cursor=0;effectCursor=0;const nodes=flatten(exports.ChoreDaySuggestion());pending.splice(0).forEach(fn=>fn());return nodes;};
 render();for(let i=0;i<10;i++)await Promise.resolve();
 return {calls,storage,context,render,button:(label:string)=>render().find(node=>node.type==='Button'&&[node.props.children?.props?.children].flat(Infinity).join('')===label)};
}
const initial=await fixture();assert(initial.render().some(n=>n.props.children==='PRIVATE SUGGESTION · ONLY YOU'));assert.equal(initial.calls.length,0,'recognizing missed windows never changes preferences automatically');
await initial.button('Keep my days').props.onPress();for(let i=0;i<10;i++)await Promise.resolve();assert.equal(initial.calls.length,0);assert.equal(initial.storage.size,1);assert.equal(initial.render().length,0,'Keep my days dismisses the suggestion');
const change=await fixture();change.button('Change preferred days').props.onPress();assert.deepEqual(change.calls,[['route','/chore-preferences']]);
const accept=await fixture();await accept.button('Use Saturday from next week').props.onPress();assert.equal(JSON.stringify(accept.calls),JSON.stringify([['save',[5],[]]]),'only explicitly accepting the suggestion saves new days');
const other=await fixture();other.context.currentUserId='b';assert.equal(other.render().length,0,'another member never sees this private missed-work suggestion');
console.log('Actual private suggestion requires explicit acceptance, supports preferences navigation, persists Keep my days locally and never exposes another member’s history.');
