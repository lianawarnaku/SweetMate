import assert from 'node:assert/strict';
import { buildHouseholdChart, averageWeeklyWorkloads, withAssignmentRequest } from './choreChart.ts';
import { explainChoreSplit } from './choreSplitExplanation.ts';
import type { GeneratedTask, Roommate, Chore } from '../context/AppContext';
const members: Roommate[]=['Sumi','Esha','Roha','Shay','Safa','Liana'].map(name=>({id:name,name,color:'#fff',points:0,weeklyPoints:0}));
const now=new Date('2026-12-04T16:00:00Z'), householdId='test-home', timezone='America/New_York';
const tasks: GeneratedTask[]=[
 {id:'bath',title:'Clean bathroom 1',item:'Bathroom',itemCategory:'bathroom',difficulty:3,frequency:'weekly',timeOfDay:'any',eligibleMemberIds:['Sumi','Esha','Roha']},
 {id:'dishes',title:'Dishes',item:'Dishwasher',itemCategory:'kitchen',difficulty:2,frequency:'daily',timeOfDay:'any'},
];
const chores: Chore[]=[{id:'manual',householdId,title:'Personal chore',category:'other',assignedTo:'Liana',assignmentMode:'specific-person',dueDate:'2026-12-07T17:00:00Z',scheduledDate:'2026-12-07',recurring:'weekly',completed:false,points:10,recurrenceSeriesId:'manual'}];
const payload=buildHouseholdChart({tasks,members,preferences:[],chores,now,householdId,timezone});
const input={payload,members,chores,now,householdId,timezone};
const before=JSON.stringify(input), result=explainChoreSplit(input);
assert.equal(result.members.length,6);
assert.equal(result.startsOn,'2026-12-07');
assert.deepEqual(Object.fromEntries(result.members.map(m=>[m.id,m.weeklyAverage])),averageWeeklyWorkloads(input));
assert.equal(result.members.reduce((sum,m)=>sum+m.weekEffort,0),19,'14 daily + 3 bathroom + 2 retained units in the selected week');
for(const member of result.members){
 assert(member.turns.length>=3,'next turns include future rotations');
 assert(member.turns.every((turn,i,all)=>i===0 || turn.date>=all[i-1].date));
 assert.equal(member.rules.some(rule=>rule.title==='Clean bathroom 1'),['Sumi','Esha','Roha'].includes(member.id),'bathroom restrictions must match real eligibility');
}
assert(result.members.find(m=>m.id==='Liana')!.rules.some(r=>r.text.includes('Fixed assignment: Liana')));
assert.equal(JSON.stringify(input),before,'explanation must never mutate or save the chart');
const noTasks={...payload,generatedTasks:[],assignments:payload.assignments.map(assignment=>({...assignment,taskIds:[]}))};
assert.equal(explainChoreSplit({...input,payload:noTasks,chores:[]}).members.reduce((n,m)=>n+m.weekEffort,0),0);
assert.throws(()=>explainChoreSplit({...input,payload:{...payload,version:undefined}}));
console.log('Split explanation validates six people, real effort totals, retained chores, eligibility, future turns, empty/stale charts and read-only behavior.');

const pinnedPrevious=withAssignmentRequest(payload,'dishes','Sumi','always');
const pinned=buildHouseholdChart({tasks,members,preferences:[],chores,now,householdId,timezone,previous:pinnedPrevious});
const pinnedSplit=explainChoreSplit({...input,payload:pinned});
assert(pinnedSplit.members.find(m=>m.id==='Sumi')!.rules.some(r=>r.title==='Dishes' && r.text.includes('Fixed assignment: Sumi')));
assert(pinnedSplit.members.filter(m=>m.id!=='Sumi').every(m=>!m.turns.some(t=>t.title==='Dishes')));
const excludedPrevious=withAssignmentRequest(payload,'dishes','Safa','never');
const excluded=buildHouseholdChart({tasks,members,preferences:[],chores,now,householdId,timezone,previous:excludedPrevious});
const excludedSplit=explainChoreSplit({...input,payload:excluded});
assert(excludedSplit.members.find(m=>m.id==='Safa')!.rules.some(r=>r.text.includes('Excluded by assignment preferences: Safa')));
assert(!excludedSplit.members.find(m=>m.id==='Safa')!.turns.some(t=>t.title==='Dishes'));
