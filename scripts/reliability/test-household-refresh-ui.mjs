// node scripts/reliability/test-household-refresh-ui.mjs /path/to/test/node_modules
// Real React/RN-web/AuthGate/HouseTransition and the actual preferences effect.
// Backend responses, native splash and Reanimated timing are controlled adapters.
// No credentials, production requests, saved app data or native builds are used.
import { createRequire } from "node:module";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";

const root = resolve(import.meta.dirname, "../..");
const mobile = resolve(root, "artifacts/mobile");
const native = createRequire(resolve(mobile, "package.json"));
const deps = createRequire(resolve(process.argv[2], "../package.json"));
const { build } = deps("esbuild"), { chromium } = deps("playwright"), ts = native("typescript");
const source = await readFile(resolve(mobile, "context/AppContext.tsx"), "utf8");
const parsed = ts.createSourceFile("AppContext.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let preferencesEffect, readiness;
function visit(node) {
  if (ts.isCallExpression(node) && node.expression.getText(parsed) === "useEffect" && node.arguments[0]?.getText(parsed).includes("household-preferences:")) preferencesEffect = node.arguments[0].getText(parsed);
  if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === "householdPreferencesReady") readiness = node.initializer.getText(parsed);
  ts.forEachChild(node, visit);
}
visit(parsed); assert(preferencesEffect && readiness);
const temp = await mkdtemp("/tmp/sweetmate-refresh-ui-");
const stubs = {
  "@/context/AppContext": `import React,{createContext,useContext} from 'react';export const Context=createContext(null);export const useAppContext=()=>useContext(Context);`,
  "@/constants/colors": `export const useTheme=()=>({background:'#000',foreground:'#f5f5f7',mutedForeground:'#aaa',action:'#333',actionForeground:'#fff'});`,
  "@/hooks/useAccessibilityPreferences": `export const useAccessibilityPreferences=()=>({reduceMotion:new URLSearchParams(location.search).has('reduceMotion')});`,
  "./HouseholdSetupScreen": `import React from 'react';export const HouseholdSetupScreen=()=> <div>Household setup</div>;`,
  "./PreferencesOnboardingScreen": `import React from 'react';export const PreferencesOnboardingScreen=()=> <div>Preferences onboarding</div>;`,
  "./SignInScreen": `import React from 'react';export const SignInScreen=()=> <div>Sign in</div>;`,
  "./HouseLoader": `import React,{useEffect} from 'react';export function BubbleHouseMark({onComplete}){useEffect(()=>{const timer=setTimeout(onComplete,30);return()=>clearTimeout(timer);},[onComplete]);return <div>House animation</div>;}`,
  "expo-splash-screen": `export const hideAsync=async()=>{};`,
  "react-native-reanimated": `import React,{useRef} from 'react';import{View}from'react-native';export default {View};export const cancelAnimation=()=>{};export const Easing={ease:null,inOut:value=>value};export const runOnJS=fn=>fn;export const useSharedValue=value=>useRef({value}).current;export const useAnimatedStyle=fn=>fn();export const withTiming=(value,config,callback)=>{queueMicrotask(()=>callback?.(true));return value;};`,
};
const fixture = `import React,{useCallback,useEffect,useRef,useState}from'react';import{createRoot}from'react-dom/client';import{View}from'react-native';import{AuthGate}from'${mobile}/components/AuthGate.tsx';import{Context}from'@/context/AppContext';import{isTransientHouseholdReadError}from'${mobile}/lib/householdRefresh.ts';
window.pendingRequests=[];window.formMounts=0;window.formUnmounts=0;window.launchCount=0;
const query={select:()=>query,eq:()=>query,maybeSingle:()=>new Promise(resolve=>window.pendingRequests.push(resolve))};
const makeChannel=()=>{const channel={on:()=>channel,subscribe:()=>channel};return channel;};
const supabase={channel:makeChannel,removeChannel:()=>{},from:()=>query};const AppState={addEventListener:()=>({remove(){}})};const reportSupabaseError=()=>{},reportRuntimeError=()=>{};
function Draft(){const[value,setValue]=useState('');useEffect(()=>{window.formMounts++;return()=>window.formUnmounts++;},[]);return <div style={{color:'#fff',padding:24}}><h2>Open household form</h2><input aria-label="Unfinished chore name" value={value} onChange={event=>setValue(event.target.value)}/></div>;}
function App(){const[session,setSession]=useState({user:{id:'avery'}}),[householdId,setHouseholdId]=useState('home-a'),[version,setVersion]=useState(0),[householdPreferencesScope,setHouseholdPreferencesScope]=useState(null),[householdError,setHouseholdError]=useState(null);
 const localPreferencesLoaded=true,householdPreferencesReady=${readiness},setHouseholdCompleteState=()=>{};
 const refreshHousehold=()=>{setHouseholdError(null);setVersion(value=>value+1);};
 useEffect(${preferencesEffect},[householdId,session?.user.id,version]);
 const onLaunchStateChange=useCallback(pending=>{if(pending)window.launchCount++;},[]);
 const respond=error=>{const pending=window.pendingRequests.splice(0);pending.forEach(resolve=>resolve(error?{data:null,error}:{data:{household_complete:true},error:null}));};
 return <><div style={{padding:16,background:'#222',display:'flex',gap:8,flexWrap:'wrap'}}><button onClick={refreshHousehold}>Background refresh</button><button onClick={()=>respond(null)}>Finish request</button><button onClick={()=>respond({status:503,message:'Temporary service outage'})}>Fail request</button><button onClick={()=>respond({code:'42501',status:403,message:'Permission denied'})}>Deny access</button><button onClick={()=>setSession({user:{id:'avery'},token:'renewed'})}>Refresh token</button><button onClick={()=>setHouseholdId('home-b')}>Switch household</button></div><View style={{height:600}}><Context.Provider value={{householdId,householdLoading:false,householdError,refreshHousehold,preferencesLoaded:localPreferencesLoaded&&householdPreferencesReady,preferencesOnboardingPending:false,householdSetupStep:null}}><AuthGate session={session} sessionLoading={false} onLaunchStateChange={onLaunchStateChange}><Draft key={householdId}/></AuthGate></Context.Provider></View></>;}
createRoot(document.getElementById('root')).render(<App/>);`;
await build({ stdin: { contents: fixture, loader: "tsx", resolveDir: mobile }, outfile: resolve(temp, "bundle.js"), bundle: true, jsx: "automatic", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true", global: "globalThis" }, plugins: [{ name: "refresh-adapters", setup(builder) {
  builder.onResolve({ filter: /.*/ }, args => {
    if (args.path in stubs) return { path: args.path, namespace: "stub" };
    if (args.path === "react-native") return { path: native.resolve("react-native-web") };
    if (args.path === "react" || args.path === "react/jsx-runtime" || args.path.startsWith("react-dom")) return { path: native.resolve(args.path) };
    if (args.path.startsWith("@/")) { const path = resolve(mobile, args.path.slice(2)); return { path: [".ts", ".tsx", ".js"].map(extension => path + extension).find(candidate => existsSync(candidate)) ?? path }; }
  });
  builder.onLoad({ filter: /.*/, namespace: "stub" }, args => ({ contents: stubs[args.path], loader: "tsx", resolveDir: mobile }));
} }] });
const server = createServer(async (req, res) => {
  const bundle = req.url.startsWith("/bundle.js"); res.setHeader("Content-Type", bundle ? "application/javascript" : "text/html");
  res.end(bundle ? await readFile(resolve(temp, "bundle.js")) : '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#000;font-family:Arial}button,input{padding:12px}</style><div id="root"></div><script src="/bundle.js"></script>');
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ headless: true, channel: "chrome" }); const errors = [];
try {
  for (const reduced of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } }); page.on("pageerror", error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/${reduced ? "?reduceMotion=1" : ""}`);
    const pending = () => page.waitForFunction(() => window.pendingRequests.length > 0);
    const loading = page.getByRole("progressbar", { name: "Loading SweetMate" });
    await pending(); await loading.waitFor(); await page.getByRole("button", { name: "Finish request", exact: true }).click(); await loading.waitFor({ state: "detached" });
    const draft = page.getByRole("textbox", { name: "Unfinished chore name", exact: true }); await draft.fill("Keep this unfinished draft");
    const mounts = await page.evaluate(() => window.formMounts), launches = await page.evaluate(() => window.launchCount);
    for (let i = 0; i < 6; i++) {
      await page.getByRole("button", { name: "Background refresh", exact: true }).click(); await pending();
      assert.equal(await loading.count(), 0); assert.equal(await draft.inputValue(), "Keep this unfinished draft");
      await page.getByRole("button", { name: i % 2 ? "Fail request" : "Finish request", exact: true }).click();
      await page.getByRole("button", { name: "Refresh token", exact: true }).click();
      assert.equal(await draft.inputValue(), "Keep this unfinished draft"); assert.equal(await page.evaluate(() => window.formMounts), mounts); assert.equal(await page.evaluate(() => window.launchCount), launches);
    }
    await page.getByRole("button", { name: "Switch household", exact: true }).click(); await pending(); await loading.waitFor();
    assert.equal(await draft.count(), 0, "a different household stays protected until it is ready");
    await page.getByRole("button", { name: "Finish request", exact: true }).click(); await loading.waitFor({ state: "detached" }); await draft.waitFor(); assert.equal(await draft.inputValue(), "");
    await page.getByRole("button", { name: "Background refresh", exact: true }).click(); await pending(); await page.getByRole("button", { name: "Deny access", exact: true }).click();
    await page.getByText("Households unavailable", { exact: true }).waitFor(); assert.equal(await draft.count(), 0, "a real authorization failure must remove protected content");
    console.log(`PASS background refresh, temporary failures, token updates and draft preservation; household switch and access denial still gate content; Reduce Motion ${reduced}`);
    await page.close();
  }
  assert.deepEqual(errors, []); console.log("PASS browser continuity checks; no production data accessed or modified.");
} finally { await browser.close(); await new Promise(resolve => server.close(resolve)); await rm(temp, { recursive: true, force: true }); }
