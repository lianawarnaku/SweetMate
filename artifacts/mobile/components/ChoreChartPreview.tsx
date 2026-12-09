import type { ChoreDayPreference } from "@/lib/choreDayPlanning";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { GlassButton } from "@/components/GlassButton";
import { useTheme } from "@/constants/colors";
import type { Chore, Roommate } from "@/context/AppContext";
import { averageWeeklyWorkloads, frequencyLabel, type ChartPayload } from "@/lib/choreChart";
import { choreChartWeekStart } from "@/lib/choreChartSchedule";
import { householdDateKey } from "@/lib/choreTimezone";
import { nextChartPreviewWeek, previewDateAfter, proposedChartPreviewAnchors, proposedChartPreviewWeek, proposedChartRotationWindow } from "@/lib/choreChartPreview";

const dateLabel = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });

function TaskDetails({ title, text }: { title: string; text: string }) {
  const colors = useTheme();
  const [expanded, setExpanded] = useState(false);
  return <View>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Details for ${title}`} accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.detailsButton}>
      <Text style={[styles.meta, { color: colors.primary }]}>Details</Text><Feather name={expanded ? "chevron-up" : "chevron-down"} size={14} color={colors.primary} />
    </TouchableOpacity>
    {expanded && <Text style={[styles.meta, { color: colors.mutedForeground }]}>{text}</Text>}
  </View>;
}

function timeOfDayLabel(value: string | undefined) {
  return value === "morning" ? "Morning" : value === "night" ? "Night" : "Any time";
}

export function ChoreChartPreview({ payload, members, chores, now, householdId, timezone, dayPreferences, currentUserId, embedded = false }: {
  currentUserId: string;
  payload: ChartPayload;
  members: Roommate[];
  chores: Chore[];
  now: Date;
  householdId: string;
  timezone: string;
  dayPreferences?: readonly ChoreDayPreference[];
  embedded?: boolean;
}) {
  const colors = useTheme();
  const [weekOffset, setWeekOffset] = useState(0);
  const [justMe, setJustMe] = useState(false);
  const [expandedMembers, setExpandedMembers] = useState<Record<string, boolean>>({});
  const projection = useMemo(() => {
    try {
      const anchors = proposedChartPreviewAnchors({ payload, members, chores, now, householdId, timezone });
      const firstWeek = previewDateAfter(choreChartWeekStart(householdDateKey(now, timezone)), 7);
      const window = proposedChartRotationWindow({ anchors, memberIds: members.map((member) => member.id), firstWeek, now, timezone });
      return { anchors, firstWeek, ...window };
    } catch {
      return null;
    }
  }, [payload, members, chores, now, householdId, timezone]);
  const weeklyAverages = useMemo(() => averageWeeklyWorkloads({ payload, members, chores, now, householdId, timezone }), [payload, members, chores, now, householdId, timezone]);
  const week = useMemo(() => projection && weekOffset > 0 ? proposedChartPreviewWeek({
    anchors: projection.anchors, memberIds: members.map((member) => member.id),
    weekOf: previewDateAfter(projection.firstWeek, (weekOffset - 1) * 7), now, timezone, dayPreferences,
  }) : null, [projection, weekOffset, members, now, timezone, dayPreferences]);
  const atEnd = Boolean(projection && weekOffset === projection.weekCount);
  const nextWeek = () => { if (projection) setWeekOffset((current) => nextChartPreviewWeek(current, projection.weekCount)); };

  const memberRows = (week ? week.members.map(member => ({
    id: member.memberId,
    workload: `Generated workload this week: ${member.workload.toFixed(1)}`,
    tasks: member.tasks.map(task => ({ id: task.id, title: task.title,
      summary: `${task.dates.map(date => dateLabel(date, { weekday: "short", day: "numeric" })).join(", ")} · ${timeOfDayLabel(task.timeOfDay)}`,
      details: `${task.dates.length} ${task.dates.length === 1 ? "turn" : "turns"} · Difficulty ${task.difficulty}/5 · Workload ${task.workload.toFixed(1)}`,
    })),
  })) : payload.assignments.map(assignment => ({
    id: assignment.memberId, workload: null,
    tasks: assignment.taskIds.flatMap(taskId => {
      const task = payload.generatedTasks?.find(entry => entry.id === taskId);
      return task ? [{ id: task.id, title: task.title,
        summary: `${frequencyLabel(task.frequency)} · ${timeOfDayLabel(task.timeOfDay)}`,
        details: `Difficulty ${task.difficulty}/5 · ${payload.manualAssignmentTaskIds?.includes(task.id) ? "Manual schedule" : payload.pinnedAssignments?.[task.id] ? "Fixed assignee" : "Rotates"}`,
      }] : [];
    }),
  }))).filter(member => !justMe || member.id === currentUserId)
    .sort((a, b) => Number(b.id === currentUserId) - Number(a.id === currentUserId));

  return <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, embedded && styles.embedded]}>
    <View style={[styles.filter, { backgroundColor: colors.inviteCardSurface }]}>
      {[false, true].map(onlyMe => <GlassButton key={String(onlyMe)} tone="neutral" accessibilityLabel={onlyMe ? "Show just my assignments" : "Show everyone's assignments"} accessibilityState={{ selected: justMe === onlyMe }} onPress={() => setJustMe(onlyMe)} style={styles.filterButton}>
        <Text style={[styles.buttonText, { color: justMe === onlyMe ? colors.primary : colors.mutedForeground }]}>{onlyMe ? "Just me" : "Everyone"}</Text>
      </GlassButton>)}
    </View>
    <View style={styles.controls}>
      <GlassButton tone="neutral" disabled={!weekOffset} onPress={() => setWeekOffset(current => Math.max(0, current - 1))} accessibilityLabel={weekOffset === 1 ? "Back to starting assignments" : "See previous week"} style={styles.navigation}><Feather name="chevron-left" size={18} color={colors.primary} /></GlassButton>
      <View style={styles.weekHeading}>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[styles.title, { color: colors.foreground }]}>{week ? `${dateLabel(week.startsOn, { month: "short", day: "numeric" })} – ${dateLabel(week.endsOn, { month: "short", day: "numeric" })}` : "Starting assignments"}</Text>
        {week && <Text style={[styles.meta, { color: colors.mutedForeground }]}>Week {weekOffset} of {projection?.weekCount} · {dateLabel(week.startsOn, { year: "numeric" })}</Text>}
      </View>
      <GlassButton tone="neutral" disabled={!projection} onPress={nextWeek} accessibilityLabel={atEnd ? "Back to starting assignments" : "See next week"} style={styles.navigation}><Feather name={atEnd ? "rotate-ccw" : "chevron-right"} size={18} color={colors.primary} /></GlassButton>
    </View>
    {weekOffset > 0 && <TouchableOpacity accessibilityRole="button" onPress={() => setWeekOffset(0)} style={styles.startLink}><Text style={[styles.meta, { color: colors.primary, textDecorationLine: "underline" }]}>Back to starting assignments</Text></TouchableOpacity>}
    {memberRows.map(member => {
      const own = member.id === currentUserId;
      const expanded = expandedMembers[member.id] ?? own;
      const name = members.find(value => value.id === member.id)?.name ?? "Sweetmate";
      return <View key={member.id} style={[styles.memberSection, { backgroundColor: colors.inviteCardSurface }]}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${name}${own ? ", you" : ""}, ${member.tasks.length} chores`} accessibilityState={{ expanded }} onPress={() => setExpandedMembers(current => ({ ...current, [member.id]: !expanded }))} style={styles.memberHeader}>
          <View style={[styles.avatar, { backgroundColor: colors.background }]}><Text style={[styles.buttonText, { color: colors.primary }]}>{name.slice(0, 1)}</Text></View>
          <Text style={[styles.memberTitle, { color: colors.foreground }]}>{name}{own ? " · You" : ""}</Text>
          <Text style={[styles.meta, { color: colors.mutedForeground }]}>{member.tasks.length} {member.tasks.length === 1 ? "chore" : "chores"}</Text>
          <Feather name={expanded ? "chevron-up" : "chevron-down"} size={18} color={colors.primary} />
        </TouchableOpacity>
        {expanded && <View style={styles.memberBody}>
          {member.workload && <Text style={[styles.meta, { color: colors.mutedForeground }]}>{member.workload}</Text>}
          <Text style={[styles.meta, { color: colors.mutedForeground }]}>{weeklyAverages ? `Average weekly workload: ${(weeklyAverages[member.id] ?? 0).toFixed(1)}` : "Rebuild to calculate weekly workload"}</Text>
          {!member.tasks.length && <Text style={[styles.meta, { color: colors.mutedForeground }]}>{week ? "No generated chores scheduled this week" : "No new starting assignments"}</Text>}
          {member.tasks.map(task => <View key={`${weekOffset}:${task.id}`} style={[styles.taskRow, { borderTopColor: colors.border }]}>
            <Text style={[styles.taskTitle, { color: colors.foreground }]}>{task.title}</Text>
            <Text style={[styles.meta, { color: colors.mutedForeground }]}>{task.summary}</Text>
            <TaskDetails title={task.title} text={task.details} />
          </View>)}
        </View>}
      </View>;
    })}
    {justMe && !memberRows.length && <Text style={[styles.meta, { color: colors.mutedForeground }]}>No assignments for you in this view.</Text>}
    {atEnd && projection?.complete && <Text style={[styles.meta, { color: colors.mutedForeground, marginTop: 14 }]}>Full rotation previewed. Back to start returns to the original proposal.</Text>}
    {atEnd && projection && !projection.complete && <Text style={[styles.meta, { color: colors.mutedForeground, marginTop: 14 }]}>Some saved schedules end or have unfinished turns; their full rotation is not projected.</Text>}
    {!projection && <Text style={[styles.meta, { color: colors.mutedForeground, marginTop: 14 }]}>Rebuild the chart to preview its upcoming weeks.</Text>}
  </View>;
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 12, borderWidth: 1, borderRadius: 18, padding: 14, gap: 16 },
  embedded: { marginHorizontal: 0, marginTop: 0, borderWidth: 0, padding: 0, backgroundColor: "transparent" },
  filter: { flexDirection: "row", borderRadius: 14, padding: 4, gap: 4 },
  filterButton: { flex: 1, borderRadius: 12 },
  title: { fontFamily: "Inter_600SemiBold", fontSize: 16, textAlign: "center" },
  controls: { flexDirection: "row", alignItems: "center", gap: 8 },
  weekHeading: { flex: 1, alignItems: "center", gap: 4 },
  navigation: { minWidth: 44, minHeight: 44, borderRadius: 12 },
  startLink: { minHeight: 44, justifyContent: "center", alignSelf: "center" },
  memberSection: { borderRadius: 20, overflow: "hidden" },
  memberHeader: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", minHeight: 64, padding: 16, gap: 10 },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  memberTitle: { flex: 1, minWidth: 70, fontFamily: "Inter_600SemiBold", fontSize: 16 },
  memberBody: { paddingHorizontal: 16, paddingBottom: 16, gap: 8 },
  taskRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, marginTop: 4, gap: 6 },
  taskTitle: { fontFamily: "Inter_500Medium", fontSize: 15 },
  detailsButton: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  meta: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 18 },
  buttonText: { fontFamily: "Inter_500Medium", fontSize: 13, flexShrink: 1 },
});
