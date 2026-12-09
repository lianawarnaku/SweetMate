import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { clockToWheel, wheelToClock } from './timeWheel.ts';
for(let h=0;h<24;h++)for(let m=0;m<60;m++){const value=`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`,v=clockToWheel(value);assert.equal(wheelToClock(v.hour,v.minute,v.period),value);}
const compile=(p:string)=>ts.transpileModule(readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
function nodes(v:any):any[]{if(!v||typeof v!=='object')return[];if(Array.isArray(v))return v.flatMap(nodes);if(v.type==='Modal'&&!v.props.visible)return[v];return[v,...nodes(v.props?.children)];}
const action=(tree:any,label:string)=>{const n=nodes(tree).find(n=>n.props?.accessibilityLabel===label);assert(n,label);return n;};
function fixture(){let cursor=0;const slots:any[]=[],applied:string[]=[];const jsx=(type:any,props:any)=>({type,props});let props:any={value:'00:00',accessibilityLabel:'Task time',optional:true};
const react={useState:(initial:any)=>{const i=cursor++;if(!(i in slots))slots[i]=initial;return[slots[i],(v:any)=>slots[i]=typeof v==='function'?v(slots[i]):v];}};
const mods:any={react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':{Keyboard:{dismiss(){}},Modal:'Modal',Pressable:'Pressable',Text:'Text',View:'View',useWindowDimensions:()=>({height:800}),StyleSheet:{create:(v:any)=>v}},'@expo/vector-icons':{Feather:'Feather'},'@/constants/colors':{useTheme:()=>({})},'@/hooks/useAccessibilityPreferences':{useAccessibilityPreferences:()=>({reduceMotion:true})},'@/components/GlassModalSurface':{GlassModalBackdrop:'Backdrop',GlassModalSurface:'Surface'},'@/components/GlassButton':{GlassButton:'GlassButton'},'@/components/TaskTimeWheel':{TaskTimeWheel:'TaskTimeWheel'},'@/lib/timeWheel':{clockToWheel}};
const exports:any={};runInNewContext(compile('components/TimeWheelField.tsx'),{exports,require:(name:string)=>{assert(name in mods,name);return mods[name];}});
return{applied,label:exports.timeWheelLabel,render:(patch:any={})=>{props={...props,...patch};cursor=0;return exports.TimeWheelField({...props,onChange:(v:string)=>applied.push(v)});}};}
const f=fixture();assert.equal(f.label('00:00'),'12:00 AM');assert.equal(f.label('12:00'),'12:00 PM');assert.equal(f.label('23:59'),'11:59 PM');
action(f.render(),'Task time').props.onPress();let tree=f.render();let wheel=nodes(tree).find(n=>n.type==='TaskTimeWheel');assert.equal(wheel.props.value,'00:00');wheel.props.onChange('23:59');assert.equal(f.applied.length,0,'scroll changes only the draft');action(f.render(),'Cancel time picker').props.onPress();assert.equal(f.applied.length,0,'cancel preserves original time');
action(f.render(),'Task time').props.onPress();tree=f.render();wheel=nodes(tree).find(n=>n.type==='TaskTimeWheel');assert.equal(wheel.props.value,'00:00','reopen restores saved value');wheel.props.onChange('12:30');wheel.props.onScrollingChange(true);assert.equal(action(f.render(),'Confirm time selection').props.disabled,true,'cannot confirm before wheels settle');wheel.props.onScrollingChange(false);action(f.render(),'Confirm time selection').props.onPress();assert.deepEqual(f.applied,['12:30']);
action(f.render(),'Task time').props.onPress();action(f.render(),'Clear task time').props.onPress();assert.equal(f.applied.at(-1),'');
action(f.render({disabled:true}),'Task time').props.onPress();assert(!nodes(f.render()).some(n=>n.type==='Modal'&&n.props.visible));
action(f.render({disabled:false,value:'',defaultTime:'10:00'}),'Task time').props.onPress();assert.equal(nodes(f.render()).find(n=>n.type==='TaskTimeWheel').props.value,'10:00');
console.log('Time picker converts every minute correctly, confirms drafts only after settling, cancels safely, restores values, clears optional times and respects disabled state.');
// The actual wheel must translate scroll offsets and accessible adjustments,
// rather than only changing a simulated field in the confirmation test.
const timers=new Map<number,()=>void>();let nextTimer=0;const changes:string[]=[],moving:boolean[]=[];const jsx=(type:any,props:any)=>({type,props});
const wheelMods:any={react:{useRef:(current:any)=>({current}),useEffect:()=>{}},'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':{FlatList:'FlatList',Platform:{OS:'web'},StyleSheet:{create:(s:any)=>s},Text:'Text',TouchableOpacity:'TouchableOpacity',View:'View'},'@/constants/colors':{useTheme:()=>({})},'@/lib/timeWheel':{clockToWheel,wheelToClock}};
const wheelExports:any={};runInNewContext(compile('components/TaskTimeWheel.tsx'),{exports:wheelExports,setTimeout:(fn:()=>void)=>{const id=++nextTimer;timers.set(id,fn);return id;},clearTimeout:(id:number)=>timers.delete(id),require:(name:string)=>{assert(name in wheelMods,name);return wheelMods[name];}});
const wheels=nodes(wheelExports.TaskTimeWheel({value:'09:00',onChange:(value:string)=>changes.push(value),onScrollingChange:(active:boolean)=>moving.push(active)})).filter(n=>typeof n.type==='function'&&n.type.name==='Wheel');
const minuteTree=wheels[1].type(wheels[1].props),list=nodes(minuteTree).find(n=>n.type==='FlatList');list.props.onScroll({nativeEvent:{contentOffset:{y:14*44}}});assert.equal(moving.at(-1),true);for(const fn of timers.values())fn();timers.clear();assert.equal(changes.at(-1),'09:14');assert.equal(moving.at(-1),false);
const hourTree=wheels[0].type(wheels[0].props),adjustable=nodes(hourTree).find(n=>n.props?.accessibilityRole==='adjustable');adjustable.props.onKeyDown({nativeEvent:{key:'ArrowDown'},preventDefault(){}});assert.equal(changes.at(-1),'10:00');assert.equal(adjustable.props['aria-valuetext'],'9');
console.log('Real wheel scrolling snaps to a minute, reports settling, supports keyboard adjustment and exposes its selected value.');
