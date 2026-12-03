import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import ts from "typescript";
import * as sections from "./settingsDrawer.ts";
const state:any[]=[],effects:any[]=[],frames=new Map<number,()=>void>();let cursor=0,id=0;
const exports:any={};
runInNewContext(ts.transpileModule(readFileSync("hooks/useSettingsSectionNavigation.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,requestAnimationFrame:(fn:()=>void)=>{frames.set(++id,fn);return id;},cancelAnimationFrame:(n:number)=>frames.delete(n),require:(name:string)=>{
 if(name==="react")return{useRef:(value:any)=>{const i=cursor++;return state[i]??(state[i]={current:value});},useEffect:(fn:any,deps:any[])=>{const i=cursor++,old=effects[i];if(!old||deps.some((v,j)=>v!==old.deps[j])){old?.cleanup?.();effects[i]={deps,cleanup:fn()};}}};
 if(name==="@/lib/settingsDrawer")return sections;throw Error(name);
}});
const render=(section:any)=>{cursor=0;return exports.useSettingsSectionNavigation(section);};
const flush=()=>{const tasks=[...frames.values()];frames.clear();tasks.forEach(fn=>fn());};
const scrolls:any[]=[];
const destinations = [...sections.SETTINGS_DRAWER_SECTIONS, { id: "household", label: "Household management" }];
for(const [i,section]of destinations.entries()){
 const view=render(section.id);view.settingsScroll.current={scrollTo:(v:any)=>scrolls.push(v)};
 view.recordSection(section.id)({nativeEvent:{layout:{y:100+i*80}}});flush();
 assert.equal(scrolls.at(-1).y,88+i*80,`${section.label} navigates to its own measured anchor`);
 view.recordSection(section.id)({nativeEvent:{layout:{y:160+i*80}}});flush();
 assert.equal(scrolls.at(-1).y,148+i*80,"late household layout changes must adjust the requested destination");
 view.onSettingsScrollBeginDrag();const before=scrolls.length;
 view.recordSection(section.id)({nativeEvent:{layout:{y:200+i*80}}});flush();assert.equal(scrolls.length,before,"manual scrolling stops automatic repositioning");
}
const before=scrolls.length;render("delete-household");flush();assert.equal(scrolls.length,before,"unknown routes cannot select an action or stale anchor");render(["profile"]);flush();assert.equal(scrolls.length,before);
// Household management lives inside Profile. Its child's y alone must never
// be used as an absolute scroll destination, including late profile layout.
{
 const view=render("household");view.settingsScroll.current={scrollTo:(v:any)=>scrolls.push(v)};
 view.recordSection("profile")({nativeEvent:{layout:{y:30}}});
 view.recordContentOffset("profile")({nativeEvent:{layout:{y:76}}});
 view.recordSection("household","profile")({nativeEvent:{layout:{y:320}}});flush();
 assert.equal(scrolls.at(-1).y,414);
 view.recordContentOffset("profile")({nativeEvent:{layout:{y:96}}});flush();assert.equal(scrolls.at(-1).y,434);
 view.recordSection("profile")({nativeEvent:{layout:{y:80}}});flush();assert.equal(scrolls.at(-1).y,484);
 view.onSettingsScrollBeginDrag();const count=scrolls.length;
 view.recordSection("household","profile")({nativeEvent:{layout:{y:400}}});flush();assert.equal(scrolls.length,count);
}
console.log("Every settings category scrolls correctly through late layout changes, respects manual scrolling and rejects invalid routes");

// Exercise the actual collapsible destination component, not a copied model.
const settingsSource=readFileSync("app/settings.tsx","utf8");
const parsed=ts.createSourceFile("settings.tsx",settingsSource,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const component=parsed.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==="CollapsibleSettingsSection");assert(component);
let expanded:any,priorDefault:any;let currentDefault=false;
const viewExports:any={};const jsx=(type:any,props:any)=>({type,props});
runInNewContext(ts.transpileModule(component.getText(parsed)+"\nexports.Component=CollapsibleSettingsSection;",{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{
 exports:viewExports,styles:{},View:"View",Text:"Text",TouchableOpacity:"Button",Feather:"Feather",useTheme:()=>({}),
 useState:(value:any)=>{if(expanded===undefined)expanded=value;return[expanded,(next:any)=>{expanded=typeof next==="function"?next(expanded):next;}];},
 useEffect:(fn:any,deps:any[])=>{if(deps[0]!==priorDefault){priorDefault=deps[0];fn();}},
 require:(name:string)=>{assert.equal(name,"react/jsx-runtime");return{jsx,jsxs:jsx};}
});
const renderDestination=()=>viewExports.Component({title:"Fixture category",icon:"home",defaultOpen:currentDefault,children:"CATEGORY_CONTROLS"});
assert.equal(renderDestination().props.children[1],null);
currentDefault=true;renderDestination();assert(renderDestination().props.children[1],"routing into a category expands its actual controls");
const button=renderDestination().props.children[0].props.children[0];button.props.onPress();assert.equal(renderDestination().props.children[1],null,"category remains manually collapsible");
currentDefault=false;renderDestination();currentDefault=true;renderDestination();assert(renderDestination().props.children[1]);
for(const section of sections.SETTINGS_DRAWER_SECTIONS){assert(settingsSource.includes(`recordSection("${section.id}")`),`${section.label} has a measured destination in the real screen`);}
for(const section of ["profile","household","planning","preferences","help","notifications","privacy","account"]){assert(settingsSource.includes(`section === "${section}"`),`${section} opens when selected from the drawer`);}
console.log("All real settings anchors are wired; collapsible destinations expand and remain manually toggleable");
