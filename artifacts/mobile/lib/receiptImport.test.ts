import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {parseReceipt,validateReceiptReview} from './receipt.ts';
const code=ts.transpileModule(readFileSync('components/ReceiptImport.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:false}}).outputText;
function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(done=>{resolve=done;});return {promise,resolve};}
function fixture(){
 let cursor=0,props:any={visible:true,disabled:false,scope:'me:home:draft'};
 const slots:any[]=[],effects:Array<()=>void>=[],applied:any[]=[],discarded:any[]=[],reviews:boolean[]=[];
 let captureCount=0,recognition:Promise<any>=Promise.resolve({lines:[{text:'A Store',x:0,y:0,width:1,height:.05},{text:'TOTAL 24.00',x:0,y:.5,width:1,height:.05}]});
 let captureValue:string|null='file:///cache/receipt.jpg',captureError:Error|null=null;
 const react={useState:(initial:any)=>{const i=cursor++;slots[i]??={value:typeof initial==='function'?initial():initial};return [slots[i].value,(value:any)=>{slots[i].value=typeof value==='function'?value(slots[i].value):value;}];},useRef:(initial:any)=>{const i=cursor++;return slots[i]??={current:initial};},useEffect:(fn:any,deps:any[])=>{const i=cursor++,before=slots[i];if(!before||deps.some((value,index)=>value!==before.deps[index]))effects.push(()=>{before?.cleanup?.();slots[i]={deps,cleanup:fn()};});}};
 const jsx=(type:any,props:any)=>({type,props});
 const modules:any={react:{...react,default:react},'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':{View:'View',Text:'Text',TextInput:'TextInput',Image:'Image',ActivityIndicator:'ActivityIndicator',Platform:{OS:'ios'},StyleSheet:{create:(x:any)=>x}},'@expo/vector-icons':{Feather:'Feather'},'@/components/GlassButton':{GlassButton:'GlassButton'},'@/components/CalendarDateField':{CalendarDateField:'CalendarDateField'},'@/constants/colors':{useTheme:()=>({})},'@/lib/expenseDate':{expenseDateInputValue:()=> '2026-12-09'},'@/lib/receipt':{parseReceipt,validateReceiptReview},'@/lib/receiptScanner':{receiptScannerAvailable:()=>true,captureReceipt:async()=>{captureCount++;if(captureError)throw captureError;return captureValue;},recognizeReceipt:()=>recognition,discardReceipt:(uri:any)=>{if(uri)discarded.push(uri);}}};
 const exports:any={};runInNewContext(code,{exports,require:(key:string)=>{assert(key in modules,key);return modules[key];}});
 const render=(patch:any={})=>{props={...props,...patch};cursor=0;const tree=exports.ReceiptImport({...props,onReviewChange:(value:boolean)=>reviews.push(value),onApply:(value:any)=>applied.push(value)});while(effects.length)effects.shift()!();return tree;};
 return {render,applied,discarded,reviews,get captureCount(){return captureCount;},hold:(promise:Promise<any>)=>{recognition=promise;},cancelCapture:()=>{captureValue=null;},failCapture:()=>{captureError=new Error('Permission denied');},unmount:()=>slots.forEach(slot=>slot?.cleanup?.())};
}
function nodes(value:any):any[]{if(!value||typeof value!=='object')return [];if(Array.isArray(value))return value.flatMap(nodes);return [value,...nodes(value.props?.children)];}
function button(tree:any,name:string){const match=nodes(tree).find(node=>node.props?.accessibilityLabel===name||node.type==='GlassButton'&&nodes(node.props?.children).some(child=>child.props?.children===name));assert(match,`missing ${name}`);return match;}
async function tick(){for(let i=0;i<20;i++)await Promise.resolve();}
const f=fixture();button(f.render(),'Scan receipt').props.onPress();await tick();let tree=f.render();
assert.equal(f.applied.length,0,'recognition cannot mutate an IOU before confirmation');
assert(nodes(tree).some(node=>node.props?.children==='Review receipt'));
button(tree,'Use receipt details').props.onPress();
assert.deepEqual(JSON.parse(JSON.stringify(f.applied)),[{merchant:'A Store',date:'2026-12-09',total:'24.00',notes:''}]);assert(f.discarded.includes('file:///cache/receipt.jpg'));
const cancel=fixture();button(cancel.render(),'Choose receipt photo').props.onPress();await tick();button(cancel.render(),'Cancel receipt').props.onPress();assert.equal(cancel.applied.length,0);assert(cancel.discarded.length);
const late=fixture(),held=deferred<any>();late.hold(held.promise);button(late.render(),'Scan receipt').props.onPress();await tick();late.render({scope:'someone-else:home:draft'});held.resolve({lines:[]});await tick();assert.equal(late.applied.length,0);assert(!nodes(late.render()).some(node=>node.props?.children==='Review receipt'),'a late OCR result cannot appear in another account/draft');
const locked=fixture();button(locked.render({disabled:true}),'Scan receipt').props.onPress();await tick();assert.equal(locked.captureCount,0,'locked financial fields cannot start a scanner');
const canceled=fixture();canceled.cancelCapture();button(canceled.render(),'Scan receipt').props.onPress();await tick();assert.equal(canceled.reviews.at(-1),false);assert.equal(canceled.applied.length,0);
const failed=fixture();failed.failCapture();button(failed.render(),'Scan receipt').props.onPress();await tick();assert.equal(failed.reviews.at(-1),false,'permission failure restores manual IOU entry');
console.log('Receipt review requires confirmation, cleans temporary copies, preserves cancel, isolates late results and respects financial locks.');

const retry=fixture(),first=deferred<any>(),second=deferred<any>();
retry.hold(first.promise);button(retry.render(),'Scan receipt').props.onPress();await tick();
button(retry.render(),'Cancel receipt').props.onPress();retry.hold(second.promise);
button(retry.render(),'Scan receipt').props.onPress();await tick();assert.equal(retry.captureCount,2,'cancel allows immediate retry while old OCR finishes');
first.resolve({lines:[]});await tick();assert(!nodes(retry.render()).some(node=>node.props?.children==='Review receipt'),'canceled OCR cannot overwrite a retry');
second.resolve({lines:[{text:'New Store',x:0,y:0,width:1,height:.05},{text:'TOTAL 12.00',x:0,y:.5,width:1,height:.05}]});await tick();
button(retry.render(),'Use receipt details').props.onPress();assert.equal(retry.applied[0].merchant,'New Store');
