import type { Chore } from '../context/AppContext';
import { householdDateKey } from './choreTimezone.ts';
export const CHORE_DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'] as const;
export interface ChoreDayPreference { householdId: string; memberId: string; effectiveOn: string; preferredDays: number[]; avoidDays: number[] }
export interface ChoreDayOverride { householdId: string; choreId: string; memberId: string; plannedDate: string }
export const addPlanningDays = (key: string, count: number) => { const d=new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate()+count); return d.toISOString().slice(0,10); };
export function planningWeekStart(key: string) { const d=new Date(`${key}T12:00:00Z`); return addPlanningDays(key,-((d.getUTCDay()+6)%7)); }
export function isFlexibleWeeklyChore(chore: Pick<Chore,'recurring'|'sourceKey'|'assignmentLocked'>) { return chore.recurring==='weekly' && Boolean(chore.sourceKey) && !chore.assignmentLocked; }
export function validateChoreDays(preferredDays: number[], avoidDays: number[]) {
  const valid=(days:number[])=>Array.isArray(days)&&days.every(day=>Number.isInteger(day)&&day>=0&&day<7)&&new Set(days).size===days.length;
  if(!valid(preferredDays)||!valid(avoidDays)||avoidDays.length===7||preferredDays.some(day=>avoidDays.includes(day))) throw new Error('Choose valid, non-overlapping days and leave at least one available day.');
}
export function planChoreDay(chore: Chore, preferences: readonly ChoreDayPreference[], overrides: readonly ChoreDayOverride[] = [], timezone?: string): Chore {
  if(!isFlexibleWeeklyChore(chore)) return chore;
  const scheduled=chore.scheduledDate ?? (timezone ? householdDateKey(new Date(chore.dueDate),timezone) : chore.dueDate.slice(0,10));
  if(!/^\d{4}-\d{2}-\d{2}$/.test(scheduled)) return chore;
  const start=planningWeekStart(scheduled), end=addPlanningDays(start,6);
  const preference=preferences.filter(p=>p.householdId===chore.householdId&&p.memberId===chore.assignedTo&&p.effectiveOn<=start).sort((a,b)=>b.effectiveOn.localeCompare(a.effectiveOn))[0];
  let planned=scheduled;
  if(preference) {
    const available=preference.preferredDays.length ? preference.preferredDays : [0,1,2,3,4,5,6].filter(day=>!preference.avoidDays.includes(day));
    const sorted=[...available].sort((a,b)=>a-b);
    const hash=[...(chore.sourceKey ?? chore.id)].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0);
    if(sorted.length) planned=addPlanningDays(start,sorted[hash%sorted.length]);
  }
  const override=overrides.find(o=>o.householdId===chore.householdId&&o.choreId===chore.id&&o.memberId===chore.assignedTo&&o.plannedDate>=start&&o.plannedDate<=end);
  return {...chore,plannedDate:override?.plannedDate ?? planned,weeklyWindowStart:start,weeklyWindowEnd:end};
}
export function missedChoreDaySuggestion(chores: readonly Chore[], memberId: string, now: Date, timezone: string) {
  const today=householdDateKey(now,timezone);
  const samples=chores.filter(c=>c.assignedTo===memberId&&isFlexibleWeeklyChore(c)&&c.weeklyWindowEnd&&c.weeklyWindowEnd<today&&c.skippedReason!=='schedule-replaced').sort((a,b)=>(b.weeklyWindowEnd??'').localeCompare(a.weeklyWindowEnd??''));
  for(let day=0;day<7;day++){
    const history=samples.filter(c=>((new Date(`${c.plannedDate ?? c.scheduledDate}T12:00:00Z`).getUTCDay()+6)%7)===day);
    const weeks=[...new Set(history.map(c=>c.weeklyWindowStart))].slice(0,3);
    if(weeks.length<3) continue;
    const missed=weeks.filter(week=>history.some(c=>c.weeklyWindowStart===week&&(!c.completed||Boolean(c.completedAt&&householdDateKey(new Date(c.completedAt),timezone)>c.weeklyWindowEnd!)))).length;
    if(missed>=2)return {day,missed,total:3,key:`${memberId}:${day}:${weeks[0]}`};
  }
  return null;
}
