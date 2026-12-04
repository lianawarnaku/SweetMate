import type { Chore } from '../context/AppContext';
import { projectChoreChartSchedule } from './choreChartSchedule.ts';
import { choreDefinitionId } from './choreIdentity.ts';
import { householdDateKey, householdDueDate } from './choreTimezone.ts';
import { addPlanningDays, planningWeekStart, isFlexibleWeeklyChore, type ChoreDayPreference, type ChoreDayOverride } from './choreDayPlanning.ts';
export function weeklyChoreReminders(input:{chores:Chore[];memberIds:string[];memberId:string;householdId:string;timezone:string;preferences:ChoreDayPreference[];overrides:ChoreDayOverride[];now:Date}) {
 const {chores,memberIds,memberId,householdId,timezone,preferences,overrides,now}=input;
 const today=householdDateKey(now,timezone),end=addPlanningDays(today,28);
 return projectChoreChartSchedule(chores.filter(c=>c.householdId===householdId),memberIds,planningWeekStart(today),end,today,{dayPreferences:preferences,dayOverrides:overrides,timezone}).flatMap(occurrence=>{
  if(occurrence.assignedTo!==memberId||occurrence.completed||!occurrence.plannedDate)return [];
  const seed=chores.find(c=>c.id===occurrence.id||JSON.stringify([c.householdId,choreDefinitionId(c)])===occurrence.seriesId||JSON.stringify([c.householdId ?? '',c.recurrenceSeriesId ?? c.id])===occurrence.seriesId);
  if(!seed||!isFlexibleWeeklyChore(seed))return [];
  const at=householdDueDate(occurrence.plannedDate,seed.timeOfDay==='morning'?9:seed.timeOfDay==='night'?20:12,timezone);
  if(new Date(at).getTime()<=now.getTime())return [];
  return [{id:`weekly-plan:${memberId}:${householdId}:${occurrence.seriesId}:${occurrence.scheduledDate}`,title:occurrence.title,at,body:`Your planned chore day. Complete this turn by ${occurrence.weeklyWindowEnd}.`,householdId}];
 }).sort((a,b)=>a.at.localeCompare(b.at)).slice(0,32);
}
