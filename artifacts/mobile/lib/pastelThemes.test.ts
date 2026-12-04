import assert from "node:assert/strict";
import {resolveThemeTokens,normalizeColorScheme} from "../constants/themeTokens.ts";
const expected={pinkWhite:"#F9DCE8",blueWhite:"#D8EEFC",brown:"#F0E2CC"} as const;
for(const scheme of Object.keys(expected) as (keyof typeof expected)[]){
 const t=resolveThemeTokens("dark",scheme);
 assert.equal(t.foreground,expected[scheme]);
 for(const alias of [t.text,t.textPrimary,t.cardForeground,t.secondaryForeground,t.actionForeground,t.primary,t.tint])assert.equal(alias,expected[scheme]);
 assert.equal(t.background,"#000000");assert.equal(t.card,t.background);assert.equal(t.surfaceModalOpaque,t.background);
 assert(!t.mutedForeground.includes("255,255,255"),"muted copy follows the pastel, not neutral white");
 assert(!t.border.includes("255,255,255"),"light strokes follow the pastel");
 assert.equal(normalizeColorScheme(scheme),scheme,"existing saved palette IDs are retained");
 const rgb=expected[scheme].slice(1).match(/../g)!.map(v=>parseInt(v,16));
 assert(rgb.every(c=>c>=200),"foreground must remain a soft light pastel");
}
const mono=resolveThemeTokens("dark","mono");assert.equal(mono.foreground,"#F5F5F7");assert.equal(mono.action,"#35353C");assert.equal(mono.actionForeground,"#FFFFFF");
console.log("Pink, baby blue and beige tint app copy, icons, actions, strokes and surfaces while preserving black content and saved preferences.");
