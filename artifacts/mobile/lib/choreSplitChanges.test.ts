import assert from 'node:assert/strict';
import { buildHouseholdChart, materializeApprovedChart, withAssignmentRequest } from './choreChart.ts';
import { explainChoreSplit } from './choreSplitExplanation.ts';
import { applyBathroomGroups } from './taskGenerator.ts';
import type { GeneratedTask, Roommate } from '../context/AppContext';

const members: Roommate[]=['Sumi','Esha','Roha','Shay','Safa','Liana'].map(name=>({id:name,name,color:'#fff',points:0,weeklyPoints:0}));
const now=new Date('2026-12-04T16:00:00Z'), householdId='changes-home', timezone='America/New_York';
const raw: GeneratedTask={id:'setup:bathroom-1:toilet',title:'Clean toilet (Bathroom 1)',item:'Toilet',itemCategory:'bathroom',difficulty:3,frequency:'weekly',timeOfDay:'any'};
const makeTasks=(users: string[] | null)=>applyBathroomGroups([raw],{roomCounts:{bathroom:2},bathroomUsers:{'bathroom-1':users}});
const build=(tasks: GeneratedTask[], previous?: ReturnType<typeof buildHouseholdChart>, chores: Parameters<typeof buildHouseholdChart>[0]['chores']=[])=>buildHouseholdChart({tasks,previous,members,preferences:[],chores,now,householdId,timezone});
const explain=(payload: ReturnType<typeof build>, chores: Parameters<typeof build>[2]=[])=>explainChoreSplit({payload,members,chores,now,householdId,timezone});
let checked=0;
function verify(payload: ReturnType<typeof build>, participants: string[]) {
  const result=explain(payload);
  const owner=payload.assignments.find(assignment=>assignment.taskIds.includes(raw.id))!.memberId;
  const offset=participants.indexOf(owner);
  assert(offset>=0);
  for(const member of result.members){
    const eligible=participants.includes(member.id);
    assert(Math.abs(member.weeklyAverage-(eligible?3/participants.length:0))<1e-9,'difficulty 3 divided only among eligible participants');
    assert.equal(member.weekEffort,member.id===owner?3:0,'only the first assignee carries the three units during Dec 7–13');
    const expected: string[]=[];
    for(let turn=0;expected.length<3 && turn<participants.length*3;turn++){
      if(participants[(offset+turn)%participants.length]===member.id){const day=new Date('2026-12-11T12:00:00Z');day.setUTCDate(day.getUTCDate()+turn*7);expected.push(day.toISOString().slice(0,10));}
    }
    assert.deepEqual(member.turns.slice(0,3).map(turn=>turn.date),expected,'next turns must match an independently calculated weekly rotation');
    assert.equal(new Set(member.turns.map(turn=>turn.id)).size,member.turns.length,'a rebuilt chart must not duplicate turns');
  }
  assert.equal(result.members.reduce((sum,member)=>sum+member.weekEffort,0),3);
  checked++;
}
// Every nonempty user group, every eligible Always me choice, and every valid
// single Never me choice. Each rebuild reuses the preceding chart rules.
for(let mask=1;mask<64;mask++){
 const users=members.filter((_,i)=>mask&(1<<i)).map(member=>member.id);
 const tasks=makeTasks(users), base=build(tasks);
 verify(base,users);
 for(const id of users){
   const pinned=build(tasks,withAssignmentRequest(base,raw.id,id,'always'));
   verify(pinned,[id]);
   assert(explain(pinned).members.find(m=>m.id===id)!.rules.some(rule=>rule.text.includes(`Fixed assignment: ${id}`)));
   if(users.length>1){
     const excluded=build(tasks,withAssignmentRequest(base,raw.id,id,'never'));
     verify(excluded,users.filter(user=>user!==id));
     assert(explain(excluded).members.find(m=>m.id===id)!.rules.some(rule=>rule.text.includes(`Excluded by assignment preferences: ${id}`)));
     // Always -> Never must remove the pin and restore the remaining rotation.
     verify(build(tasks,withAssignmentRequest(pinned,raw.id,id,'never')),users.filter(user=>user!==id));
     // Never -> Always must remove this person's exclusion.
     verify(build(tasks,withAssignmentRequest(excluded,raw.id,id,'always')),[id]);
   }else assert.throws(()=>build(tasks,withAssignmentRequest(base,raw.id,id,'never')),/eligible/i);
 }
}
// Reassign bathroom groups while saved occurrences from the old chart remain.
const original=build(makeTasks(['Sumi','Esha','Roha']));
const oldRows=materializeApprovedChart({payload:original,members,chores:[],now,householdId,timezone,chartId:'old',creatorId:'Liana'});
const changedTasks=makeTasks(['Shay','Safa','Liana']);
const changed=build(changedTasks,original,oldRows);
const changedResult=explain(changed,oldRows);
for(const member of changedResult.members){
 const allowed=['Shay','Safa','Liana'].includes(member.id);
 assert.equal(member.weeklyAverage,allowed?1:0);
 assert.equal(member.turns.length>0,allowed,'old saved assignees must not leak into the new bathroom schedule');
}
verify(build(makeTasks(null),changed),members.map(member=>member.id));
assert.throws(()=>build(changedTasks,withAssignmentRequest(original,raw.id,'Sumi','always'),oldRows),/eligible/i,'a fixed cleaner outside the new user group must be rejected');
// Nobody silently gets assigned when everyone excludes a task.
let excluded=original;
for(const id of ['Sumi','Esha']) excluded=build(makeTasks(['Sumi','Esha','Roha']),withAssignmentRequest(excluded,raw.id,id,'never'));
assert.throws(()=>build(makeTasks(['Sumi','Esha','Roha']),withAssignmentRequest(excluded,raw.id,'Roha','never')),/eligible/i);
// A change to Bathroom 1 cannot change Bathroom 2's eligible people.
const second={...raw,id:'setup:bathroom-2:toilet',title:'Clean toilet (Bathroom 2)'};
const twoTasks=applyBathroomGroups([raw,second],{roomCounts:{bathroom:2},bathroomUsers:{'bathroom-1':['Sumi'],'bathroom-2':['Esha','Roha']}});
const two=explain(build(twoTasks));
assert.equal(two.members.find(m=>m.id==='Sumi')!.weeklyAverage,3);
assert.equal(two.members.find(m=>m.id==='Esha')!.weeklyAverage,1.5);
assert.equal(two.members.find(m=>m.id==='Liana')!.weeklyAverage,0);
console.log(`${checked} independently checked split scenarios passed: all six-person bathroom groups, fixed/excluded cleaners, toggle reversals, old saved charts, everyone mode, empty eligibility and separate bathrooms.`);

// Daily effort uses frequency, not just the number of task titles.
const dailyTasks=[{...raw,frequency:'daily' as const,difficulty:2 as const,eligibleMemberIds:undefined}];
const daily=build(dailyTasks);
const dailyResult=explain(daily);
for(const member of dailyResult.members) assert(Math.abs(member.weeklyAverage-14/6)<1e-9);
const fixedDaily=build(dailyTasks,withAssignmentRequest(daily,raw.id,'Liana','always'));
assert.equal(explain(fixedDaily).members.find(m=>m.id==='Liana')!.weekEffort,14);
assert.equal(explain(fixedDaily).members.find(m=>m.id==='Liana')!.weeklyAverage,14);
const excludedDaily=build(dailyTasks,withAssignmentRequest(daily,raw.id,'Liana','never'));
for(const member of explain(excludedDaily).members) assert(Math.abs(member.weeklyAverage-(member.id==='Liana'?0:14/5))<1e-9);

// Render the actual review component with React-like memo/state semantics;
// changing immutable chart/household inputs must invalidate its cached model.
const {readFileSync}=await import('node:fs');
const {runInNewContext}=await import('node:vm');
const {default:ts}=await import('typescript');
const slots: any[]=[], memos: any[]=[]; let cursor=0, memoCursor=0;
const useState=(initial: any)=>{const index=cursor++;if(!(index in slots))slots[index]=initial;return [slots[index],(next:any)=>{slots[index]=typeof next==='function'?next(slots[index]):next;}];};
const useMemo=(fn:()=>any,deps:any[])=>{const index=memoCursor++,prior=memos[index];if(prior && deps.every((dep,i)=>Object.is(dep,prior.deps[i])))return prior.value;const value=fn();memos[index]={deps,value};return value;};
const jsx=(type:any,props:any)=>({type,props});
const output:any={};
const code=ts.transpileModule(readFileSync('components/WhyThisSplit.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
runInNewContext(code,{exports:output,require:(name:string)=>{
 if(name==='react')return {useState,useMemo};
 if(name==='react/jsx-runtime')return {jsx,jsxs:jsx,Fragment:'Fragment'};
 if(name==='react-native')return {StyleSheet:{create:(s:any)=>s,hairlineWidth:1},Text:'Text',View:'View',TouchableOpacity:'Button'};
 if(name==='@expo/vector-icons')return {Feather:'Icon'};
 if(name==='@/constants/colors')return {useTheme:()=>({})};
 if(name==='@/components/GlassButton')return {GlassButton:'GlassButton'};
 if(name==='@/lib/choreSplitExplanation')return {explainChoreSplit};
 throw Error(name);
}});
const flatten=(node:any):any[]=>Array.isArray(node)?node.flatMap(flatten):node?.props?[node,...flatten(node.props.children)]:[];
const render=(payload:ReturnType<typeof build>)=>{cursor=0;memoCursor=0;return flatten(output.WhyThisSplit({payload,members,chores:[],now,householdId,timezone}));};
render(original).find(node=>node.props.accessibilityLabel==='Why this split?').props.onPress();
const originalOwner=original.assignments.find(a=>a.taskIds.includes(raw.id))!.memberId;
assert(render(original).some(node=>node.props.accessibilityLabel===`Sumi, ${originalOwner==='Sumi'?'3.0':'0.0'} effort units for the displayed week, 1.0 weekly average`));
const updated=render(changed);
assert(updated.some(node=>node.props.accessibilityLabel==='Sumi, 0.0 effort units for the displayed week, 0.0 weekly average'),'removed bathroom users must immediately lose displayed effort');
const changedOwner=changed.assignments.find(a=>a.taskIds.includes(raw.id))!.memberId;
assert(updated.some(node=>node.props.accessibilityLabel===`Shay, ${changedOwner==='Shay'?'3.0':'0.0'} effort units for the displayed week, 1.0 weekly average`),'new bathroom users must immediately gain displayed effort');
const pinView=render(fixedDaily);
assert(pinView.some(node=>node.props.accessibilityLabel==='Liana, 14.0 effort units for the displayed week, 14.0 weekly average'));
const neverView=render(excludedDaily);
assert(neverView.some(node=>node.props.accessibilityLabel==='Liana, 0.0 effort units for the displayed week, 0.0 weekly average'));
console.log('Daily weighted effort and actual review-component memo invalidation passed for group changes, Always me and Never me.');
const lianaFixed=render(fixedDaily);
lianaFixed.find(node=>String(node.props.accessibilityLabel??'').startsWith('Liana, 14.0')).props.onPress();
assert.equal(render(fixedDaily).filter(node=>node.type==='Text' && node.props.children===raw.title).length,3,'the open member shows their next three fixed turns');
assert.equal(render(excludedDaily).filter(node=>node.type==='Text' && node.props.children===raw.title).length,0,'changing the open member to Never me must remove their old upcoming turns');
assert(render(excludedDaily).some(node=>node.type==='Text' && node.props.children==='No upcoming turns in the projected schedule.'));
