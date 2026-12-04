import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import ts from "typescript";
const source=readFileSync("components/HouseholdSetupScreen.tsx","utf8");
const ast=ts.createSourceFile("Setup.tsx",source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function load(name:string,scope:Record<string,any>){let expression="";function visit(node:ts.Node){if(!expression&&ts.isVariableDeclaration(node)&&node.name.getText(ast)===name&&node.initializer&&ts.isArrowFunction(node.initializer))expression=node.initializer!.getText(ast);ts.forEachChild(node,visit);}visit(ast);assert(expression);const exports:any={};runInNewContext(ts.transpileModule(`exports.callback=${expression}`,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{exports,...scope});return exports.callback;}
const deferred=()=>{let resolve!:(value?:any)=>void,reject!:(error:Error)=>void;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
function base(){const errors:any[]=[];return{loading:false,navigationPendingRef:{current:false},Keyboard:{dismiss(){}},setError:(e:any)=>errors.push(e),errors,displayName:"Owner",householdName:"Home",housingType:"apartment",setLoading:()=>{},reportRuntimeError:()=>{},hapticError:()=>{},onboarding:{completeStep(){},complete(){}},householdId:"home",setupDraftKey:"draft",roommates:[{id:"owner"}],bathroomCount:1,selectedBathroomUsers:{},bathroomNames:{},items:[],chores:[],bathroomSharingError:()=>null};}
{
 const gate=deferred();let creates=0;const scope={...base(),step:1,additionalHousehold:true,createdAdditionalHouseholdId:null,color:"#abc",createInviteCode:"LOCALCODE",timezone:"UTC",setHouseholdSetupStep:async()=>{},setCreatedAdditionalHouseholdId(){},setStep(){},createHousehold:async()=>{creates++;return gate.promise;}};
 const next=load("next",scope);const first=next();await next();assert.equal(creates,1,"rapid Continue taps must create exactly one household before the next render");gate.resolve("new-home");await first;assert.equal(scope.navigationPendingRef.current,false);
}
{
 const gate=deferred();let joins=0,completed=0;const scope={...base(),inviteCode:"LOCALCODE",color:"#abc",joinHousehold:async()=>{joins++;return gate.promise;},onComplete:()=>completed++,Haptics:{notificationAsync:async()=>{},NotificationFeedbackType:{Success:"success"}}};
 const join=load("submitJoin",scope);const first=join();await join();assert.equal(joins,1);gate.reject(Error("network failed"));await first;assert.equal(scope.navigationPendingRef.current,false);assert.equal(completed,0);assert(scope.errors.includes("network failed"));
}
for(const backendFails of [false,true]){
 const gate=deferred();let saves=0,cleanup=0,completed=0;const scope={...base(),resumeExistingHousehold:true,savedHomeProfile:{additionalChores:[]},bedroomCount:1,removedGeneratedKeys:new Set(),recurrenceOverrides:{},generatedTaskOverrides:{},setStep(){},completeHouseholdSetup:async()=>{saves++;return gate.promise;},AsyncStorage:{removeItem:async()=>{cleanup++;throw Error("disk cleanup failed");}},onComplete:()=>completed++,router:{replace(){}},console};
 const save=load("submitCreate",scope);const first=save();await save();assert.equal(saves,1,"finish setup must not submit twice while the backend is pending");if(backendFails)gate.reject(Error("server save failed"));else gate.resolve();await first;
 assert.equal(completed,backendFails?0:1,"cleanup failure cannot turn a confirmed household save into a failed setup");assert.equal(cleanup,backendFails?0:1,"failed backend saves retain the original draft");assert.equal(scope.navigationPendingRef.current,false);
}
console.log("Real setup callbacks prevent double create/join/finish; backend failures keep drafts and cleanup failures keep confirmed success.");
const {setupCustomTaskId} = await import("./householdSetupChores.ts");
const {normalizeFeatureId} = await import("../constants/featureChoreRegistry.ts");
{
 let selected:string[]=[],custom:Record<string,string[]>={},errors:string[]=[];
 const scope={customItemDrafts:{kitchen:" Fridge "},customItems:{},ITEM_SECTIONS:[{key:"kitchen",items:["Mini fridge"]}],normalizeFeatureId,itemKey:(s:string,i:string)=>`${s}:${i}`,setItems:(update:any)=>{selected=update(selected);},setCustomItems:(update:any)=>{custom=update(custom);},setCustomItemDrafts:()=>{}};
 const add=load("addCustomItem",scope);add("kitchen");add("kitchen");assert.deepEqual([...selected],["kitchen:Mini fridge"]);assert.deepEqual(custom,{},"adding an alias must select the existing item without duplicate UI entries");
 let titles:string[]=[];const addChore=load("addCustomChore",{householdId:"home",customChore:"  Wash   towels ",chores:[],setupCustomTaskId,setError:(e:string)=>errors.push(e),setChores:(update:any)=>{titles=update(titles);},setCustomChoreSettings:()=>{},customCategory:"laundry",customRecurrence:"weekly",customPoints:15,setCustomChore:()=>{}});addChore();addChore();assert.deepEqual([...titles],["Wash towels"],"repeated Enter presses before rerender cannot duplicate a custom chore");
 const duplicate=load("addCustomChore",{householdId:"home",customChore:"wash towels",chores:["Wash towels"],setupCustomTaskId,setError:(e:string)=>errors.push(e)});duplicate();assert(errors.includes("That custom chore is already included."));
 const unicode=load("addCustomChore",{householdId:"home",customChore:"🛁".repeat(60),chores:[],setupCustomTaskId,setError:(e:string)=>errors.push(e)});unicode();assert(errors.some(e=>e.includes("shorter chore name")),"long Unicode names must not produce IDs the server rejects");
}
console.log("Duplicate Enter events, case/whitespace duplicates, built-in aliases and oversized Unicode IDs are handled before saving.");

let initialStepExpression="";
function findInitialStep(node:ts.Node){if(ts.isVariableDeclaration(node)&&ts.isArrayBindingPattern(node.name)&&node.name.elements[0]?.getText(ast)==="step"&&node.initializer&&ts.isCallExpression(node.initializer))initialStepExpression=node.initializer.arguments[0].getText(ast);ts.forEachChild(node,findInitialStep);}findInitialStep(ast);
const stepExport:any={};runInNewContext(ts.transpileModule(`exports.value=(${initialStepExpression})();`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,{exports:stepExport,resumeExistingHousehold:false,additionalHousehold:true,householdSetupStep:"review",householdSetupStepNumber:()=>5});
assert.equal(stepExport.value,1,"starting another household must begin at Details even if the current household has unfinished setup");
