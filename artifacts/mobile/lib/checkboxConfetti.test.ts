import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { emitCheckboxConfetti, subscribeCheckboxConfetti } from './checkboxConfetti.ts';
const received: any[] = [];
const stop = subscribeCheckboxConfetti(p => received.push(p));
emitCheckboxConfetti({x:NaN,y:0}); assert.equal(received.length,0);
emitCheckboxConfetti({x:1,y:2}); stop(); emitCheckboxConfetti({x:3,y:4}); assert.equal(received.length,1);
const code=ts.transpileModule(readFileSync('components/GlassCheckCircle.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
function fixture(){
 const slots:any[]=[],effects:any[]=[],bursts:any[]=[];let cursor=0,reduced=false;
 const ref=(value:any)=>slots[cursor++]??={current:value};
 const jsx=(type:any,props:any)=>{if(props.ref)props.ref.current={measureInWindow:(done:any)=>done(20,40,24,24)};return {type,props};};
 const modules:any={react:{useRef:ref,useEffect:(fn:any)=>effects.push(fn)},'react/jsx-runtime':{jsx,jsxs:jsx},
 'react-native':{View:'View',StyleSheet:{create:(x:any)=>x}},'@expo/vector-icons':{Feather:'Feather'},'expo-blur':{BlurView:'BlurView'},
 '@/constants/colors':{useTheme:()=>({primary:'#abc',success:'#def',foreground:'#fff',mutedForeground:'#888'})},
 '@/hooks/useAccessibilityPreferences':{useAccessibilityPreferences:()=>({reduceMotion:reduced})},
 '@/lib/checkboxConfetti':{emitCheckboxConfetti:(p:any)=>bursts.push(p)},
 'react-native-reanimated':{default:{View:'Animated.View'},cancelAnimation:()=>{},Easing:{out:(x:any)=>x,cubic:1},
 useSharedValue:(v:any)=>ref({value:v}).current,useAnimatedStyle:()=>({}),withTiming:()=>1,withSpring:()=>1,withSequence:()=>1}};
 const exports:any={};runInNewContext(code,{exports,require:(name:string)=>{assert(name in modules,name);return modules[name];}});
 return {bursts,reduce:()=>{reduced=true;},render:(state:string)=>{cursor=0;exports.GlassCheckCircle({state});while(effects.length)effects.shift()();}};
}
const f=fixture();f.render('idle');assert.equal(f.bursts.length,0);f.render('checked');assert.equal(f.bursts.length,1);
assert.equal(f.bursts[0].x,32);assert.equal(f.bursts[0].y,52,'origin is the measured checkbox center');
f.render('checked');f.render('idle');assert.equal(f.bursts.length,1,'rerender and undo do not replay');
f.render('checked');assert.equal(f.bursts.length,2,'re-completing celebrates again');
f.reduce();f.render('idle');f.render('checked');assert.equal(f.bursts.length,2,'Reduce Motion suppresses bursts');
const history=fixture();history.render('checked');assert.equal(history.bursts.length,0,'completed history mounts silently');
const overdue=fixture();overdue.render('overdue');overdue.render('checked');assert.equal(overdue.bursts.length,1);

// Render the actual burst with a chosen accent: every shape is split 50/50.
const burstSource = readFileSync('components/CheckboxConfetti.tsx','utf8') + '\nexports.renderBurst = Burst;';
const burstJs = ts.transpileModule(burstSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const makeNode=(type:any,props:any)=>({type,props});
const burstModules:any={
 react:{useRef:(value:any)=>({current:value}),useEffect:()=>{}},
 'react/jsx-runtime':{jsx:makeNode,jsxs:makeNode},
 'react-native':{Animated:{Value:class{interpolate(value:any){return value;}},View:'Animated.View'},View:'View',StyleSheet:{create:(x:any)=>x}},
 'react-native-screens':{},'@/hooks/useAccessibilityPreferences':{},'@/context/AppContext':{},'@/lib/checkboxConfetti':{},'@/constants/colors':{},
};
const burstExports:any={};runInNewContext(burstJs,{exports:burstExports,require:(name:string)=>{assert(name in burstModules,name);return burstModules[name];}});
for(const accent of ['#E52B83','#17304F','#593B2B']){
 const tree=burstExports.renderBurst({x:50,y:100,accent});const pieces=tree.props.children;
 assert.equal(pieces.length,48);
 const colors=pieces.map((piece:any)=>piece.props.style.borderBottomColor??piece.props.style.backgroundColor);
 assert.equal(colors.filter((c:string)=>c==='#FFFFFF').length,24);
 assert.equal(colors.filter((c:string)=>c===accent).length,24);
}
