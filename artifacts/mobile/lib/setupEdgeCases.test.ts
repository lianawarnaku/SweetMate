import assert from "node:assert/strict";
import {buildHouseholdSetupChores} from "./householdSetupChores.ts";
import {buildConfiguredHouseholdTasks} from "./taskGenerator.ts";
import {buildHouseholdChart,materializeApprovedChart} from "./choreChart.ts";
import {bathroomSharingError} from "./bathroomSharing.ts";
import type {HomeProfile} from "../context/AppContext";
const now=new Date("2026-03-07T23:30:00Z"),timezone="America/New_York";let cases=0,blocked=0;
for(const housingType of ["traditional","suite","apartment","other"] as const)
for(const bathrooms of [1,2,3])for(const bedrooms of [1,3])for(const people of [1,3,6])for(const mode of ["all","split","overlap"]){
 const members=Array.from({length:people},(_,i)=>({id:`member-${i}`}));
 const bathroomUsers:NonNullable<HomeProfile["bathroomUsers"]>={};
 if(mode!=="all")for(let i=1;i<=bathrooms;i++)bathroomUsers[`bathroom-${i}`]=members.filter((_,j)=>mode==="overlap"?j===0||j%bathrooms===i-1:j%bathrooms===i-1).map(m=>m.id);
 const profile:HomeProfile={housingType,roomCounts:{bathroom:bathrooms,bedroom:bedrooms},bathroomUsers,items:["bathroom:Toilet","bathroom:Bathroom sink","bathroom:Sink","bedroom:Bed linens","kitchen:Mini fridge","kitchen:Fridge"],additionalChores:[]};
 const error=bathroomSharingError(bathrooms,bathroomUsers,members);if(error){blocked++;continue;}
 const plan=buildHouseholdSetupChores({householdId:"edge-home",...profile});assert.deepEqual(plan.tasks,buildConfiguredHouseholdTasks(profile));
 assert.equal(new Set(plan.tasks.map(t=>t.id)).size,plan.tasks.length);
 const payload=buildHouseholdChart({householdId:"edge-home",tasks:plan.tasks,members,preferences:[],chores:[],now,timezone});
 const chores=materializeApprovedChart({payload,chores:[],members,householdId:"edge-home",chartId:`edge-${cases}`,creatorId:members[0].id,now,timezone});assert.equal(chores.length,plan.tasks.length);
 for(const chore of chores){const task=plan.tasks.find(t=>t.id===chore.sourceKey)!;assert(chore.roundRobinParticipantIds!.includes(chore.assignedTo));if(task.eligibleMemberIds)assert(chore.roundRobinParticipantIds!.every(id=>task.eligibleMemberIds!.includes(id)));assert.equal(chore.completed,false);assert(chore.scheduledDate!>="2026-03-08");}
 cases++;
}
for(const badCount of [Infinity,NaN,-4,9999,2.8]){
 const profile:HomeProfile={housingType:"apartment",items:["bathroom:Toilet"],additionalChores:[],roomCounts:{bathroom:badCount},bathroomUsers:{"bathroom-1":["a"]}};
 const setup=buildHouseholdSetupChores({householdId:"edge-home",...profile});assert.deepEqual(setup.tasks,buildConfiguredHouseholdTasks(profile));assert(setup.tasks.length>=1&&setup.tasks.length<=3);
}
const named=buildHouseholdSetupChores({householdId:"edge-home",housingType:"apartment",items:["bathroom:Toilet"],roomCounts:{bathroom:2},bathroomNames:{"bathroom-1":"$& upstairs"}});assert(named.tasks.some(t=>t.title.endsWith("($& upstairs)")),"bathroom names must display dollar characters literally");
console.log(`${cases} full setup/chart combinations passed; ${blocked} empty-group combinations safely blocked. Corrupt counts and literal bathroom names pass.`);
