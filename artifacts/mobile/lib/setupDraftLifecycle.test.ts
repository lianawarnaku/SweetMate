import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import ts from "typescript";
import {canRestoreHouseholdSetupDraft,normalizeSetupRoomCount} from "./householdSetupValidation.ts";
const source=readFileSync("components/HouseholdSetupScreen.tsx","utf8"),ast=ts.createSourceFile("Setup.tsx",source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function effect(needle:string,scope:Record<string,unknown>){let expression="";function visit(n:ts.Node){if(ts.isCallExpression(n)&&n.expression.getText(ast)==="useEffect"&&n.arguments[0]?.getText(ast).includes(needle))expression=n.arguments[0].getText(ast);ts.forEachChild(n,visit);}visit(ast);assert(expression);const exports:any={};runInNewContext(ts.transpileModule(`exports.callback=${expression}`,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{exports,...scope});return exports.callback;}
const tick=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
const hydratedDraftRef:{current:string|null}={current:null};let release!:(raw:string)=>void;const pending=new Promise<string>(resolve=>{release=resolve;});const oldEvents:any[]=[];
const oldScope={setupDraftKey:"old-key",hydratedDraftRef,setDraftHydrated:(v:boolean)=>oldEvents.push(v),AsyncStorage:{getItem:()=>pending},resumeExistingHousehold:true,additionalHousehold:false,session:{user:{id:"owner"}},householdId:"old-house",savedHouseholdName:"Old",savedHomeProfile:null,memberships:[],canRestoreHouseholdSetupDraft,normalizeSetupRoomCount,reportRuntimeError:()=>{},setBathroomCount:(v:number)=>oldEvents.push(v)};
const cleanup=effect("AsyncStorage.getItem(setupDraftKey)",oldScope)();cleanup();release(JSON.stringify({householdId:"old-house",bathroomCount:3}));await tick();assert.deepEqual(oldEvents,[false],"a late read after leaving the household must not change any form fields or mark the new draft hydrated");assert.equal(hydratedDraftRef.current,null);
const nextEvents:any[]=[];effect("AsyncStorage.getItem(setupDraftKey)",{...oldScope,setupDraftKey:"new-key",householdId:"new-house",setDraftHydrated:(v:boolean)=>nextEvents.push(v),setBathroomCount:(v:number)=>nextEvents.push(v),AsyncStorage:{getItem:async()=>JSON.stringify({householdId:"new-house",bathroomCount:2})}})();await tick();assert.deepEqual(nextEvents,[false,2,true]);assert.equal(hydratedDraftRef.current,"new-key");
let writes=0;const write=effect("AsyncStorage.setItem(setupDraftKey",{setupDraftKey:"other-key",hydratedDraftRef,draftHydrated:true,mode:"create",AsyncStorage:{setItem:async()=>{writes++;}}});write();assert.equal(writes,0,"an old hydrated render cannot overwrite a different household's draft before its read completes");
console.log("Actual setup effects ignore late reads and block stale-render writes across household/draft changes.");

for (const recorded of [false, true]) {
 const created:string[]=[],steps:number[]=[];
 effect("AsyncStorage.getItem(setupDraftKey)",{...oldScope,hydratedDraftRef:{current:null},setupDraftKey:"additional-key",householdId:"new-house",resumeExistingHousehold:false,additionalHousehold:true,
  setDraftHydrated:()=>{},setCreatedAdditionalHouseholdId:(id:string)=>created.push(id),setStep:(step:number)=>steps.push(step),
  AsyncStorage:{getItem:async()=>JSON.stringify({householdId:"new-house",step:4,...(recorded?{createdAdditionalHouseholdId:"new-house"}:{})})}})();
 await tick();assert.deepEqual(created,recorded?["new-house"]:[]);assert.deepEqual(steps,recorded?[4]:[],"another household's unfinished global setup cannot masquerade as an already-created additional household");
}
console.log("Additional setup resumes a created household only from its own explicit saved ID.");

let promoted=false;
effect("AsyncStorage.getItem(setupDraftKey)",{...oldScope,hydratedDraftRef:{current:null},setupDraftKey:"cold-additional",householdId:null,resumeExistingHousehold:false,additionalHousehold:true,setDraftHydrated:()=>{},setCreatedAdditionalHouseholdId:()=>{promoted=true;},setStep:()=>{},AsyncStorage:{getItem:async()=>JSON.stringify({householdId:null,createdAdditionalHouseholdId:null,step:4})}})();await tick();assert.equal(promoted,false,"cold startup with two null IDs is not evidence that a household was created");
