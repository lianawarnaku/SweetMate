import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { weeklyChoreReminders } from './weeklyChoreReminders.ts';
import { planningWeekStart, addPlanningDays } from './choreDayPlanning.ts';
import { householdDateKey, householdDueDate } from './choreTimezone.ts';
const timezone='America/New_York',starts=addPlanningDays(planningWeekStart(householdDateKey(new Date(),timezone)),7);
const context:any={currentUserId:'a',householdId:'home',householdTimezone:timezone,choreDayPlanningReady:true,roommates:[{id:'a'},{id:'b'}],choreDayPreferences:[{householdId:'home',memberId:'a',effectiveOn:starts,preferredDays:[5],avoidDays:[]}],choreDayOverrides:[],chores:[{id:'saved',householdId:'home',title:'Weekly bathroom',assignedTo:'a',assignmentMode:'round-robin',roundRobinParticipantIds:['a','b'],roundRobinAllMembers:false,sourceKey:'bathroom',recurring:'weekly',scheduledDate:addPlanningDays(starts,3),dueDate:householdDueDate(addPlanningDays(starts,3),12,timezone),completed:false,points:15,category:'bathroom'}]};
const snapshot:any={userId:'a',ready:true,preferences:{chores:true}};
const scheduled=new Map<string,any>([['unrelated',{identifier:'unrelated',content:{data:{}}}]]),errors:any[]=[];
let effects:Array<()=>void|(()=>void)>=[],cleanups:Array<()=>void>=[],granted=true,platform='ios';
const exports:any={};
const code=ts.transpileModule(readFileSync('components/WeeklyChoreReminders.native.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
runInNewContext(code,{exports,Promise,Date,require:(name:string)=>{
 if(name==='react')return {useEffect:(effect:any)=>effects.push(effect)};
 if(name==='react-native')return {Platform:{get OS(){return platform;}},AppState:{addEventListener:()=>({remove(){}})}};
 if(name==='expo-notifications')return {getAllScheduledNotificationsAsync:async()=>[...scheduled.values()],getPermissionsAsync:async()=>({granted,ios:{status:granted?2:1}}),IosAuthorizationStatus:{PROVISIONAL:3},SchedulableTriggerInputTypes:{DATE:'date'},cancelScheduledNotificationAsync:async(id:string)=>{scheduled.delete(id);},scheduleNotificationAsync:async(request:any)=>{scheduled.set(request.identifier,{identifier:request.identifier,...request});},addNotificationResponseReceivedListener:()=>({remove(){}})};
 if(name==='expo-router')return {router:{push(){}}};
 if(name==='@/context/AppContext')return {useAppContextSelector:(fn:any)=>fn(context)};
 if(name==='@/lib/notificationPreferences')return {useNotificationPreferences:()=>snapshot};
 if(name==='@/lib/weeklyChoreReminders')return {weeklyChoreReminders};
 if(name==='@/lib/runtimeDiagnostics')return {reportRuntimeError:(...args:any[])=>errors.push(args)};
 throw Error(name);
}});
async function flush(){for(let i=0;i<200;i++)await Promise.resolve();}
async function render(){cleanups.forEach(fn=>fn());effects=[];exports.WeeklyChoreReminders();cleanups=effects.map(fn=>fn()).filter((fn):fn is ()=>void=>typeof fn==='function');await flush();}
const own=()=>[...scheduled.values()].filter(n=>n.identifier.startsWith('weekly-plan:'));
await render();assert(own().length>0);assert(own().every(n=>new Date(n.trigger.date).getUTCDay()===6),'Saturday preferences drive actual device notification dates');assert(scheduled.has('unrelated'));
context.choreDayPreferences=[{...context.choreDayPreferences[0],preferredDays:[6]}];await render();assert(own().every(n=>new Date(n.trigger.date).getUTCDay()===0),'changing preferences cancels old Saturday notifications');
snapshot.preferences.chores=false;await render();assert.equal(own().length,0,'disabling chore alerts removes scheduled reminders');assert(scheduled.has('unrelated'));
snapshot.preferences.chores=true;granted=false;await render();assert.equal(own().length,0,'denied permission never schedules or requests permission');
granted=true;await render();assert(own().length>0);
context.currentUserId='';context.householdId=null;snapshot.userId=null;await render();assert.equal(own().length,0,'logout removes previous user reminders');
platform='android';context.currentUserId='a';context.householdId='home';snapshot.userId='a';await render();assert.equal(own().length,0,'Android retains its existing notification policy');
assert.equal(errors.length,0);
console.log('Actual iOS reminder adapter replaces changed dates, respects existing permission and chore-alert settings, clears logout reminders, preserves unrelated alerts and keeps Android policy.');
