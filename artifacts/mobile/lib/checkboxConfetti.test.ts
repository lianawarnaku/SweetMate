import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { emitCheckboxConfetti, subscribeCheckboxConfetti, measureCheckboxCenter } from './checkboxConfetti.ts';
const received: any[] = [];
const stop = subscribeCheckboxConfetti(p => received.push(p));
emitCheckboxConfetti({x:NaN,y:0}); assert.equal(received.length,0);
emitCheckboxConfetti({x:1,y:2}); stop(); emitCheckboxConfetti({x:3,y:4}); assert.equal(received.length,1);
const code=ts.transpileModule(readFileSync('components/GlassCheckCircle.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
function fixture(){
 const slots:any[]=[],effects:any[]=[],bursts:any[]=[];let cursor=0,reduced=false;const burstRef:any={current:null};let delayed=false;const measurements:any[]=[];
 const ref=(value:any)=>slots[cursor++]??={current:value};
 const jsx=(type:any,props:any)=>{if(props.ref)props.ref.current={measureInWindow:(done:any)=>{if(delayed)measurements.push(done);else done(20,40,24,24);}};return {type,props};};
 const modules:any={react:{useImperativeHandle:(ref:any,create:any)=>{if(ref)ref.current=create();},useRef:ref,useEffect:(fn:any)=>effects.push(fn)},'react/jsx-runtime':{jsx,jsxs:jsx},
 'react-native':{View:'View',StyleSheet:{create:(x:any)=>x}},'@expo/vector-icons':{Feather:'Feather'},'expo-blur':{BlurView:'BlurView'},
 '@/constants/colors':{useTheme:()=>({primary:'#abc',success:'#def',foreground:'#fff',mutedForeground:'#888'})},
 '@/hooks/useAccessibilityPreferences':{useAccessibilityPreferences:()=>({reduceMotion:reduced})},
 '@/lib/checkboxConfetti':{measureCheckboxCenter,emitCheckboxConfetti:(p:any)=>bursts.push(p)},
 'react-native-reanimated':{default:{View:'Animated.View'},cancelAnimation:()=>{},Easing:{out:(x:any)=>x,cubic:1},
 useSharedValue:(v:any)=>ref({value:v}).current,useAnimatedStyle:()=>({}),withTiming:()=>1,withSpring:()=>1,withSequence:()=>1}};
 const exports:any={};runInNewContext(code,{exports,require:(name:string)=>{assert(name in modules,name);return modules[name];}});
 return {bursts,tap:()=>burstRef.current.celebrate(),defer:()=>{delayed=true;},flush:()=>{while(measurements.length)measurements.shift()(20,40,24,24);},reduce:()=>{reduced=true;},render:(state:string)=>{cursor=0;exports.GlassCheckCircle({state,burstRef});while(effects.length)effects.shift()();}};
}
const f=fixture();f.render('idle');assert.equal(f.bursts.length,0);f.tap();f.render('checked');assert.equal(f.bursts.length,1);
assert.equal(f.bursts[0].x,32);assert.equal(f.bursts[0].y,52,'origin is the measured checkbox center');
f.tap();f.render('checked');f.render('idle');assert.equal(f.bursts.length,1,'rerender, checked tap and undo do not replay');
f.tap();f.render('checked');assert.equal(f.bursts.length,2,'re-completing celebrates again');
f.reduce();f.render('idle');f.tap();f.render('checked');assert.equal(f.bursts.length,2,'Reduce Motion suppresses bursts');
const history=fixture();history.render('checked');assert.equal(history.bursts.length,0,'completed history mounts silently');
const overdue=fixture();overdue.render('overdue');overdue.tap();overdue.render('checked');assert.equal(overdue.bursts.length,1);
const departing=fixture();departing.render('idle');departing.defer();departing.tap();
// The old checkbox can disappear while its replacement mounts already checked.
const replacement=fixture();replacement.render('checked');departing.flush();
assert.equal(departing.bursts.length,1,'an accepted tap survives a row remount before measurement returns');
assert.equal(replacement.bursts.length,0,'the replacement does not double-celebrate');

// React Native Web's deferred measurement sees zero after the old row detaches.
let attached=true;const webOrigins:any[]=[];
measureCheckboxCenter({getBoundingClientRect:()=>({left:20,top:40,width:attached?24:0,height:attached?24:0}),
 measureInWindow:done=>{attached=false;done(0,0,0,0);}},p=>webOrigins.push(p));
attached=false;
assert.deepEqual(webOrigins,[{x:32,y:52}],"web captures the center before the completion update removes the checkbox");
measureCheckboxCenter({getBoundingClientRect:()=>({left:0,top:0,width:0,height:0}),measureInWindow:()=>{}},p=>webOrigins.push(p));
assert.equal(webOrigins.length,1,"hidden and detached checkboxes do not emit at the top-left");

// Render the actual burst with a chosen accent: every shape is split 50/50.
const burstSource = readFileSync('components/CheckboxConfetti.tsx','utf8') + '\nexports.renderBurst = Burst;';
const burstJs = ts.transpileModule(burstSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const makeNode=(type:any,props:any)=>({type,props});
const burstModules:any={
 react:{useRef:(value:any)=>({current:value}),useEffect:()=>{}},
 'react/jsx-runtime':{jsx:makeNode,jsxs:makeNode},
 'react-native':{useWindowDimensions:()=>({width:390,height:844}),Animated:{Value:class{interpolate(value:any){return value;}},View:'Animated.View'},View:'View',StyleSheet:{create:(x:any)=>x}},
 'react-native-screens':{},'@/hooks/useAccessibilityPreferences':{},'@/context/AppContext':{},'@/lib/checkboxConfetti':{},'@/constants/colors':{},
};
const burstExports:any={};runInNewContext(burstJs,{exports:burstExports,require:(name:string)=>{assert(name in burstModules,name);return burstModules[name];}});
for(const accent of ['#E52B83','#17304F','#593B2B']){
 const tree=burstExports.renderBurst({x:50,y:100,accent});const pieces=tree.props.children;
 assert.equal(pieces.length,64);
 const triangles=pieces.filter((piece:any)=>piece.props.style.borderBottomWidth>0);
 const squares=pieces.filter((piece:any)=>!piece.props.style.borderBottomWidth);
 assert.equal(triangles.length,32);assert.equal(squares.length,32);
 assert(squares.every((piece:any)=>piece.props.style.width===piece.props.style.height&&piece.props.style.borderRadius===0));
 assert(triangles.every((piece:any)=>piece.props.style.width===0&&piece.props.style.height===0&&piece.props.style.borderRadius===0));
 const paths=pieces.map((piece:any)=>piece.props.style.transform[1].translateY.outputRange);
 assert(paths.every((path:number[])=>path[2]<-100),"swift discharge travels upward within 160ms");
 assert(paths.every((path:number[])=>Math.min(...path)<-150),"every piece clears the row on launch");
 assert(paths.filter((path:number[])=>Math.min(...path)<-230).length>=paths.length/2,"the main fountain reaches well above the task");
 assert(paths.every((path:number[])=>path.at(-1)!>path[20]),"paper falls after the apex");
 const colors=pieces.map((piece:any)=>piece.props.style.borderBottomColor??piece.props.style.backgroundColor);
 assert.equal(colors.filter((c:string)=>c==='#FFFFFF').length,32);
 assert.equal(colors.filter((c:string)=>c===accent).length,32);
 for(const shape of [triangles,squares]){
  const ink=shape.map((piece:any)=>piece.props.style.borderBottomColor??piece.props.style.backgroundColor);
  assert.equal(ink.filter((c:string)=>c==="#FFFFFF").length,16);
  assert.equal(ink.filter((c:string)=>c===accent).length,16);
 }
}
