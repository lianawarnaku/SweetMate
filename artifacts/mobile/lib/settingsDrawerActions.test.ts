import * as alertInbox from "./alertInbox.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as policy from "./settingsDrawer.ts";
const compile = (p: string) => ts.transpileModule(readFileSync(p,"utf8"), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:false}}).outputText;
const nodes=(n:any):any[]=>!n||typeof n!=="object"?[]:Array.isArray(n)?n.flatMap(nodes):[n,...nodes(n.props?.children)];
function fixture({reduceMotion=true,finishAnimations=true,platform="ios",initialPath="/"}={}) {
 const state:any[]=[],effects:any[]=[],pending:(()=>void)[]=[],timers=new Map<number,{fn:()=>void,ms:number}>();let cursor=0,timer=0,path=initialPath,back:(()=>boolean)|null=null;
 const useState=(initial:any)=>{const i=cursor++;if(!(i in state))state[i]=typeof initial==="function"?initial():initial;return[state[i],(v:any)=>state[i]=typeof v==="function"?v(state[i]):v];};
 const useMemo=(fn:any,deps:any[])=>{const i=cursor++;if(!state[i]||deps.some((x,j)=>!Object.is(x,state[i].deps[j])))state[i]={deps,value:fn()};return state[i].value;};
 const react={useState,useRef:(v:any)=>useState(()=>({current:v}))[0],useMemo,useCallback:(fn:any,deps:any[])=>useMemo(()=>fn,deps),createContext:()=>({Provider:"Provider"}),useContext:()=>null,
 useEffect:(fn:any,deps:any[])=>{const i=cursor++,old=effects[i];if(!old||deps.some((x,j)=>!Object.is(x,old.deps[j])))pending.push(()=>{old?.cleanup?.();effects[i]={deps,cleanup:fn()};});}};
 class Value{value:number;constructor(v:number){this.value=v;}setValue(v:number){this.value=v;}stopAnimation(){}interpolate(v:any){return v;}}
 const calls:any[]=[],exports:any={};const jsx=(type:any,props:any)=>({type,props});
 runInNewContext(compile("components/SettingsDrawer.tsx"),{exports,setTimeout:(fn:()=>void,ms:number)=>{timers.set(++timer,{fn,ms});return timer;},clearTimeout:(id:number)=>timers.delete(id),require:(name:string)=>{
 if(name==="react")return{...react,default:react};if(name==="react/jsx-runtime")return{jsx,jsxs:jsx};
 if(name==="react-native")return{Animated:{Value,View:"AnimatedView",timing:(v:Value,o:any)=>({start:(cb:any)=>{v.setValue(o.toValue);if(finishAnimations)cb({finished:true});}})},BackHandler:{addEventListener:(_e:any,fn:any)=>{back=fn;return{remove:()=>{back=null;}};}},PanResponder:{create:(h:any)=>({panHandlers:h})},Platform:{OS:platform},Pressable:"Pressable",ScrollView:"ScrollView",Text:"Text",View:"View",StyleSheet:{create:(v:any)=>v,absoluteFill:{}},useWindowDimensions:()=>({width:390}),findNodeHandle:()=>null,AccessibilityInfo:{setAccessibilityFocus:()=>{}}};
 if(name==="expo-router")return{router:{push:(value:any)=>calls.push(value)},usePathname:()=>path};
 if(name==="react-native-safe-area-context")return{useSafeAreaInsets:()=>({top:20,bottom:20})};
 if(name==="@/constants/colors")return{useTheme:()=>({background:"#000",foreground:"#fff",mutedForeground:"#aaa",border:"#333",muted:"#222",card:"#111"})};
 if(name==="@/hooks/useAccessibilityPreferences")return{useAccessibilityPreferences:()=>({reduceMotion})};
 if(name==="@/lib/settingsDrawer")return policy;throw Error(name);
 }});
 const render=()=>{cursor=0;const tree=exports.SettingsDrawer({children:"ACTIVE_TAB"});pending.splice(0).forEach(fn=>fn());return tree;};
 const action=(label:string)=>{const button=nodes(render()).find(n=>n.props?.accessibilityLabel===label);assert(button,label);return button;};
 const isOpen=()=>nodes(render()).some(n=>n.props?.accessibilityLabel==="Close settings drawer");
 const show=()=>{render().props.value();render();};
 return{render,show,action,isOpen,calls,timers,setPath:(value:string)=>{path=value;render();},back:()=>{assert(back);return back();},gesture:()=>nodes(render()).find(n=>n.props?.onPanResponderGrant).props};
}
for(const section of policy.SETTINGS_DRAWER_SECTIONS){
 const f=fixture();f.show();const b=f.action(`Open ${section.label} settings`);b.props.onPress();b.props.onPress();
 assert.equal(f.calls.length,1,`${section.label}: rapid taps must push one route`);
 assert.equal(f.calls[0].pathname,"/settings");assert.equal(f.calls[0].params.section,section.id);assert(!f.isOpen());
}
for(const label of ["Close settings drawer","Close settings menu"]){const f=fixture();f.show();f.action(label).props.onPress();assert(!f.isOpen());assert.equal(f.calls.length,0);}
{const f=fixture();f.show();const modal=nodes(f.render()).find(n=>n.props?.accessibilityViewIsModal);modal.props.onAccessibilityEscape();assert(!f.isOpen());}
{const f=fixture();f.show();assert.equal(f.back(),true);assert(!f.isOpen());}
{const f=fixture({platform:"web"});f.show();let prevented=false;nodes(f.render()).find(n=>n.props?.accessibilityViewIsModal).props.onKeyDown({nativeEvent:{key:"Escape"},preventDefault:()=>{prevented=true;}});assert(prevented);assert(!f.isOpen());}
for(const path of ["/","/group","/expenses","/shopping","/borrow","/leaderboard"]){const f=fixture({initialPath:path});f.show();assert(f.isOpen(),path);f.setPath("/settings");assert(!f.isOpen(),"route changes close the old drawer");}
{const f=fixture();let g=f.gesture();g.onPanResponderGrant();g.onPanResponderMove(null,{dx:170});g.onPanResponderRelease(null,{dx:170,vx:0});assert(f.isOpen());g=f.gesture();g.onPanResponderGrant();g.onPanResponderMove(null,{dx:-250});g.onPanResponderRelease(null,{dx:-250,vx:0});assert(!f.isOpen());g=f.gesture();g.onPanResponderGrant();g.onPanResponderTerminate();assert(!f.isOpen());}
{const f=fixture({reduceMotion:false,finishAnimations:false});f.show();f.action("Close settings drawer").props.onPress();const fallback=[...f.timers.values()].find(t=>t.ms===400);assert(fallback);fallback.fn();assert(!f.isOpen(),"a missed native completion callback must not trap the tab behind an invisible drawer");f.show();assert(f.isOpen());fallback.fn();assert(f.isOpen(),"stale close timers must not close a reopened drawer");}
console.log("All drawer destinations, duplicate taps, close/outside/back/escape, all tab paths, swipe/cancel and missing-animation recovery pass");

// Existing header entry points must open the shared drawer, with a safe fallback
// outside the tabs. The alerts button must retain its own destination.
for (const drawerAvailable of [true,false]) {
 const routed:string[]=[],opens:string[]=[],exports:any={};const jsx=(type:any,props:any)=>({type,props});
 runInNewContext(compile("components/HeaderActions.tsx"),{exports,require:(name:string)=>{
  if(name==="@/lib/alertInbox")return alertInbox;
  if(name==="react")return{default:{},useSyncExternalStore:(_:any,get:any)=>get()};
  if(name==="@/lib/saveFeedback")return{saveFeedback:{subscribe:()=>()=>{},getSnapshot:()=>({scope:"",issues:[]})}};if(name==="react/jsx-runtime")return{jsx,jsxs:jsx};
  if(name==="@/components/SettingsDrawer")return{useOpenSettingsDrawer:()=>drawerAvailable?()=>opens.push("drawer"):null};
  if(name==="expo-router")return{router:{push:(route:string)=>routed.push(route)}};
  if(name==="react-native")return{StyleSheet:{create:(v:any)=>v,absoluteFill:{}},View:"View"};
  if(name==="@expo/vector-icons")return{Feather:"Feather"};
  if(name==="@/constants/colors")return{useTheme:()=>({})};
  if(name==="@/context/AppContext")return{useAppContextSelector:(fn:any)=>fn({currentProposedChart:null,currentUserId:"fixture",nudges:[],appAlerts:[]})};
  if(name==="@/components/SmoothPressable")return{SmoothPressable:"SmoothPressable"};
  if(name==="@/components/GlassControlSurface")return{GlassControlSurface:"GlassControlSurface"};throw Error(name);
 }});
 const tree=exports.HeaderActions();nodes(tree).find(n=>n.props?.accessibilityLabel==="Open settings").props.onPress();
 assert.equal(opens.length,drawerAvailable?1:0);assert.deepEqual(routed,drawerAvailable?[]:["/settings"]);
 nodes(tree).find(n=>n.props?.accessibilityLabel==="Open household alerts").props.onPress();assert.equal(routed.at(-1),"/alerts");
}
console.log("Header settings opens the drawer or settings fallback; alerts remain independent");
