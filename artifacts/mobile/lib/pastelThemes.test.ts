import assert from "node:assert/strict";
import {resolveThemeTokens,normalizeColorScheme,taskRowTheme} from "../constants/themeTokens.ts";
const pairs={pinkWhite:["#F8D9E7","#B51C61"],blueWhite:["#DCE7F3","#17304F"],brown:["#EBDDCD","#593B2B"]} as const;
function luminance(hex:string){return hex.slice(1).match(/../g)!.map(v=>parseInt(v,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);}
function contrast(a:string,b:string){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);}
for(const scheme of Object.keys(pairs) as (keyof typeof pairs)[]){
 for(const mode of ["light","dark"] as const){
  const t=resolveThemeTokens(mode,scheme),row=taskRowTheme(t);
  assert.equal(t.accentLight,pairs[scheme][0]);assert.equal(t.accentDark,pairs[scheme][1]);
  assert.equal(row.card,pairs[scheme][0]);assert.equal(t.action,pairs[scheme][1]);
  assert(contrast(row.foreground,row.card)>=4.5);assert(contrast(row.mutedForeground,row.card)>=4.5);
  assert(contrast(t.actionForeground,t.action)>=4.5);
  assert.equal(taskRowTheme(t,true),t,"completed rows retain neutral surfaces");
  assert.equal(normalizeColorScheme(scheme),scheme);
 }
 const dark=resolveThemeTokens("dark",scheme);assert.equal(dark.background,"#000000");assert.equal(dark.foreground,"#F5F5F7");
}
const mono=resolveThemeTokens("dark","mono");assert.equal(taskRowTheme(mono),mono);assert.equal(mono.action,"#35353C");
console.log("Dual accents preserve saved choices, neutral completed rows and readable row/action contrast.");
