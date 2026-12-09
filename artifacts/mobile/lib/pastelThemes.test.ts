import assert from "node:assert/strict";
import {resolveThemeTokens,normalizeColorScheme} from "../constants/themeTokens.ts";
const expected={pinkWhite:"#E52B83",blueWhite:"#17304F",brown:"#593B2B"} as const;
for(const scheme of Object.keys(expected) as (keyof typeof expected)[]){
 const t=resolveThemeTokens("dark",scheme);
 assert.equal(t.accent,expected[scheme]);
 for(const ink of [t.foreground,t.text,t.textPrimary,t.cardForeground,t.secondaryForeground])assert.equal(ink,"#F5F5F7");
 assert.equal(t.background,"#000000");assert.equal(t.card,t.background);assert.equal(t.surfaceModalOpaque,t.background);
 assert.equal(t.actionForeground,"#FFFFFF");
 assert.equal(normalizeColorScheme(scheme),scheme);
 assert(t.border.includes("255,255,255"),"neutral grouping strokes");
}
const mono=resolveThemeTokens("dark","mono");assert.equal(mono.foreground,"#F5F5F7");assert.equal(mono.action,"#35353C");
console.log("Focused accents retain neutral content, strong chosen hues and compatible saved palette IDs.");
