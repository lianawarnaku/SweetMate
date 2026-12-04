import type { ChoreDayPreference } from "./choreDayPlanning.ts";
import type { Chore, Roommate } from '../context/AppContext';
import { averageWeeklyWorkloads, difficultyForPoints, type ChartPayload } from './choreChart.ts';
import { proposedChartPreviewAnchors, previewDateAfter } from './choreChartPreview.ts';
import { choreChartWeekStart, projectChoreChartSchedule } from './choreChartSchedule.ts';
import { choreDefinitionId, canonicalDefinition } from './choreIdentity.ts';
import { resolveRoundRobinParticipants } from './choreSchedule.ts';
import { householdDateKey } from './choreTimezone.ts';

export function explainChoreSplit(input: { payload: ChartPayload; members: Roommate[]; chores: Chore[]; now: Date; householdId: string; timezone: string; dayPreferences?: readonly ChoreDayPreference[] }) {
  const { payload, members, chores, now, householdId, timezone } = input;
  const averages = averageWeeklyWorkloads(input);
  if (!averages) throw new Error('Rebuild the chart to calculate the split.');
  const proposed = proposedChartPreviewAnchors(input);
  const taskIds = new Set(payload.generatedTasks?.map(task => task.id));
  const today = householdDateKey(now, timezone);
  const retained = chores.filter(chore => chore.householdId === householdId && (!chore.sourceKey || !taskIds.has(chore.sourceKey))).flatMap(chore => {
    if (!chore.sourceKey || chore.assignmentLocked) return [chore];
    // Superseded generated schedules retain only unresolved due work, not a
    // second future rotation alongside the proposed chart.
    const day = chore.scheduledDate ?? householdDateKey(new Date(chore.dueDate), timezone);
    return !chore.completed && !chore.skippedAt && day <= today
      ? [{ ...chore, recurring: undefined, choreDefinition: undefined, choreDefinitionId: `retained:${chore.id}`, recurrenceSeriesId: undefined }]
      : [];
  });
  const anchors = [...proposed, ...retained];
  const groups = new Map<string, Chore[]>();
  for (const chore of anchors) {
    const key = choreDefinitionId(chore);
    groups.set(key, [...(groups.get(key) ?? []), chore]);
  }
  const definitions = [...groups.values()].map(group => canonicalDefinition(group, timezone));
  const ids = members.map(member => member.id);
  const names = (selected: string[]) => selected.map(id => members.find(member => member.id === id)?.name ?? 'Former Sweetmate').join(', ');
  const startsOn = previewDateAfter(choreChartWeekStart(today), 7);
  const endsOn = previewDateAfter(startsOn, 6);
  // Three turns even for a monthly chore shared by a large household.
  const horizon = previewDateAfter(startsOn, Math.min(3650, Math.max(366, ids.length * 3 * 31)));
  const schedule = projectChoreChartSchedule(anchors, ids, today, horizon, today, { includePendingRecurrences: true, dayPreferences: input.dayPreferences, timezone });
  return { startsOn, endsOn, members: members.map(member => {
    const own = schedule.filter(item => item.assignedTo === member.id);
    const rules = definitions.flatMap(definition => {
      if (definition.endsOn && definition.endsOn <= today) return [];
      const chore: Chore = { ...definition, dueDate: definition.anchorDueDate, completed: false };
      const participants = definition.assignmentMode === 'round-robin' ? resolveRoundRobinParticipants(chore, ids) : ids.includes(definition.assignedTo) ? [definition.assignedTo] : [];
      const excluded = definition.excludedParticipantIds ?? [];
      if (!participants.includes(member.id) && !excluded.includes(member.id)) return [];
      const task = payload.generatedTasks?.find(task => `source:${task.id}` === definition.id || proposed.find(anchor => anchor.sourceKey === task.id && choreDefinitionId(anchor) === definition.id));
      const restriction = task?.eligibleMemberIds !== undefined ? 'Selected users only' : definition.roundRobinAllMembers ? 'Everyone rotates' : 'Selected Sweetmates rotate';
      const assignment = definition.assignmentMode === 'round-robin'
        ? `${restriction}: ${names(participants)}.`
        : `Fixed assignment: ${names(participants) || 'No active assignee'}.`;
      return [{ id: definition.id, title: definition.title, text: `${assignment}${excluded.length ? ` Excluded by assignment preferences: ${names(excluded)}.` : ''}${definition.endsOn ? ` Ends before ${definition.endsOn}.` : ''}` }];
    });
    return { id: member.id, name: member.name, weeklyAverage: averages[member.id] ?? 0,
      weekEffort: own.filter(item => item.scheduledDate >= startsOn && item.scheduledDate <= endsOn).reduce((sum,item) => {
        const definition = definitions.find(definition => JSON.stringify([householdId,definition.id]) === item.seriesId);
        return sum + difficultyForPoints(definition?.points ?? anchors.find(anchor => anchor.id === item.id)?.points ?? 0);
      },0),
      turns: own.filter(item => !item.completed).map(item => ({ id: item.id, title: item.title, date: item.plannedDate ?? item.scheduledDate })).sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title)), rules,
    };
  }) };
}
