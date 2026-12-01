import { setupChipColors, setupChipText } from "./setupChips.ts";
import { saveRequest } from "./saveFeedback.ts";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import ts from "typescript";
const compile=(s:string)=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const source=readFileSync("app/(tabs)/expenses.tsx","utf8"),parsed=ts.createSourceFile("expenses.tsx",source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function expression(name:string){let found:ts.Expression|undefined;function visit(n:ts.Node){if(ts.isVariableDeclaration(n)&&n.name.getText(parsed)===name)found=n.initializer;ts.forEachChild(n,visit);}visit(parsed);assert(found,name);return found.getText(parsed);}
for(const placement of ["payer","split"]){
 let selectedPayer="frank",participants=["frank"],mode:any=null;const calls:any[]=[];
 const bindings:any={setupChipColors,setupChipText,exports:{},guestSaving:false,guestName:"Sam",addingGuest:placement,guestRequest:{current:null},guestGeneration:{current:0},Crypto:{randomUUID:()=>"stable-guest"},
  setGuestSaving:()=>{},setGuestError:()=>{},setGuestName:()=>{},setAddingGuest:(v:any)=>{mode=v;},setExpPaidBy:(id:string)=>{selectedPayer=id;},setExpParticipants:(fn:any)=>{participants=fn(participants);},
  guestDirectory:{create:async(id:string,name:string)=>{calls.push({id,name});return{id,name,household_id:"home"};}},
  financialFieldsLocked:false,formBusy:false,colors:{},styles:{},TouchableOpacity:"Button",Text:"Text",Feather:"Feather"};
 const jsx=(type:any,props:any)=>({type,props});
 runInNewContext(compile(`exports.save=${expression("saveGuest")};exports.button=${expression("otherPersonButton")};`),{...bindings,require:(name:string)=>{assert.equal(name,"react/jsx-runtime");return{jsx,jsxs:jsx};}});
 const button=bindings.exports.button(placement);assert.equal(button.props.accessibilityRole,"button");button.props.onPress();assert.equal(mode,placement);assert.equal(calls.length,0,"Other opens the name entry; it must not create a person automatically");
 await bindings.exports.save();assert.deepEqual(calls,[{id:"stable-guest",name:"Sam"}]);
 if(placement==="payer"){assert.equal(selectedPayer,"stable-guest");assert.deepEqual(participants,["frank"]);}else{assert.equal(selectedPayer,"frank");assert.deepEqual(JSON.parse(JSON.stringify(participants)),["frank","stable-guest"]);}
 assert.equal(mode,null);
}
assert(!source.includes('"All categories"'));
assert(!source.includes('otherCategoryOnly'));
assert(source.includes('guestEntry("payer")')&&source.includes('guestEntry("split")'));
// Real hook: private scopes, stable-ID create/retry, no phantom people on error.
const state:any[]=[],effects:any[]=[],calls:any[]=[];let cursor=0,rows:any[]=[{id:"sam",name:"Sam",household_id:"home"}],fail=false;
const useState=(initial:any)=>{const i=cursor++;if(!(i in state))state[i]=typeof initial==="function"?initial():initial;return[state[i],(v:any)=>state[i]=typeof v==="function"?v(state[i]):v];};
const react={useState,useRef:(v:any)=>useState(()=>({current:v}))[0],useCallback:(fn:any,deps:any[])=>{const i=cursor++;if(!state[i]||deps.some((v,j)=>v!==state[i].deps[j]))state[i]={deps,value:fn};return state[i].value;},useEffect:(fn:any,deps:any[])=>{const i=cursor++;if(!effects[i]||deps.some((v,j)=>v!==effects[i][j])){effects[i]=deps;fn();}}};
const out:any={};runInNewContext(compile(readFileSync("hooks/useExpenseGuests.ts","utf8")),{exports:out,require:(name:string)=>{
 if(name==="react")return react;if(name==="@/lib/saveFeedback")return{saveRequest};if(name==="@/lib/supabase")return{supabase:{rpc:(name:string,args:any)=>{calls.push({name,args});return{abortSignal:async()=>fail?{data:null,error:{code:"offline"}}:{error:null,data:name==="get_expense_guests"?rows:{id:args.p_guest_id,name:args.p_name,household_id:args.p_household_id}}};}}};throw Error(name);
}});
const render=(home="home",user="frank")=>{cursor=0;return out.useExpenseGuests(home,user);};
render();for(let i=0;i<4;i++)await Promise.resolve();let hook=render();assert.equal(hook.people[0].name,"Sam");
await hook.create("alex"," Alex ");hook=render();assert.equal(hook.people.length,2);assert.equal(hook.people.find((p:any)=>p.id==="alex").name,"Alex");
fail=true;await assert.rejects(hook.create("missing","Not saved"));assert.equal(render().people.length,2);
rows=[];const switched=render("another-home","another-user");assert.equal(switched.people.length,0,"another account/household must not see previous guest names");
console.log("Other payer/split buttons, name confirmation, real guest hook persistence, failure retention and scope isolation pass");
