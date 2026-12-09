import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const code=ts.transpileModule(readFileSync('lib/receiptScanner.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function fixture(os='ios'){
 let supported=true,granted=true,unavailable=false,canceled=false;
 const calls:string[]=[],deleted:string[]=[];
 const scanner={scan:async()=>{calls.push('scan');if(unavailable)throw {code:'E_SCANNER_UNAVAILABLE'};return canceled?null:'file:///cache/scan.jpg';},recognize:async()=>({lines:[]})};
 const modules:any={'react-native':{Platform:{OS:os}},expo:{requireOptionalNativeModule:()=>supported?scanner:null},'expo-image-picker':{requestCameraPermissionsAsync:async()=>{calls.push('permission');return {granted};},launchCameraAsync:async()=>{calls.push('camera');return {canceled:false,assets:[{uri:'file:///cache/photo.jpg'}]};},launchImageLibraryAsync:async()=>{calls.push('library');return {canceled:false,assets:[{uri:'file:///cache/library.jpg'}]};}},'expo-file-system':{Paths:{cache:{uri:'file:///cache/'}},File:class{exists=true;uri:string;constructor(uri:string){this.uri=uri;}delete(){deleted.push(this.uri);}}}};
 const exports:any={};runInNewContext(code,{exports,require:(name:string)=>modules[name]});
 return {api:exports,calls,deleted,deny:()=>{granted=false;},unsupported:()=>{supported=false;},unavailable:()=>{unavailable=true;},cancel:()=>{canceled=true;}};
}
const ios=fixture();assert.equal(await ios.api.captureReceipt('scan'),'file:///cache/scan.jpg');assert.deepEqual(ios.calls,['permission','scan']);
const photos=fixture();await photos.api.captureReceipt('photo');assert.deepEqual(photos.calls,['library'],'photo selection does not request broad library or camera permission');
const denied=fixture();denied.deny();await assert.rejects(denied.api.captureReceipt('scan'),/Camera access/);assert(!denied.calls.includes('scan'));
const android=fixture('android');await android.api.captureReceipt('scan');assert.deepEqual(android.calls,['scan'],'Google document scanner does not require app camera permission');
const fallback=fixture('android');fallback.unavailable();assert.equal(await fallback.api.captureReceipt('scan'),'file:///cache/photo.jpg');assert.deepEqual(fallback.calls,['scan','permission','camera'],'devices without the Google scanner can use their camera');
const cancel=fixture();cancel.cancel();assert.equal(await cancel.api.captureReceipt('scan'),null);
const old=fixture();old.unsupported();await assert.rejects(old.api.captureReceipt('photo'),/updated iPhone or Android/);
const web=fixture('web');await assert.rejects(web.api.captureReceipt('scan'));
ios.api.discardReceipt('file:///cache/scan.jpg');ios.api.discardReceipt('file:///photos/original.jpg');ios.api.discardReceipt('content://photos/original');ios.api.discardReceipt('file:///photos/sweetmate-receipts/original.jpg');
assert.deepEqual(ios.deleted,['file:///cache/scan.jpg'],'only app-cache copies may be deleted');
console.log('Receipt platform adapter handles permission denial, system photo picker, Android fallback, old builds, cancellation and cache-only cleanup.');
