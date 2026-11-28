import type { Chore } from "../context/AppContext";

/**
 * Row shape for the normalized `chores` table (see the
 * 202608260001_chores_table migration). This is Phase 1 of moving chores off
 * the household_states JSON blob: the app still reads from the blob, but
 * every local chore change is also shadow-written here so the schema and
 * data can be verified before any read path switches over.
 */
export type ChoreRow = {
  chore_definition_id?: string | null;
  chore_definition?: Chore["choreDefinition"] | null;
  skipped_at?: string | null;
  skipped_reason?: Chore["skippedReason"] | null;
  id: string;
  household_id: string;
  title: string;
  description: string | null;
  creator_id: string | null;
  assigned_to: string | null;
  assignment_mode: "specific-person" | "round-robin" | "unassigned";
  round_robin_participant_ids: string[];
  round_robin_all_members: boolean;
  round_robin_cursor: number;
  excluded_participant_ids: string[];
  due_date: string;
  initial_due_date: string | null;
  next_due_date: string | null;
  scheduled_date: string | null;
  initial_scheduled_date: string | null;
  monthly_anchor_day: number | null;
  excluded_occurrence_dates: string[];
  materialization_starts_on: string | null;
  recurrence_ends_on: string | null;
  completed: boolean;
  completion_revision?: number;
  completed_at: string | null;
  completed_by_user_id: string | null;
  points: number;
  category: string;
  recurring: string | null;
  recurrence_series_id: string | null;
  occurrence_index: number | null;
  next_occurrence_id: string | null;
  source_key: string | null;
  time_of_day?: "morning" | "night" | "any";
  assignment_locked?: boolean;
  created_at: string;
  updated_at: string;
};

/** Returns null for chores that cannot be shadow-written yet (no household assigned). */
export function choreToRow(chore: Chore): ChoreRow | null {
  if (!chore.householdId) return null;
  return {
    chore_definition_id: chore.choreDefinitionId ?? null,
    chore_definition: chore.choreDefinition ?? null,
    skipped_at: chore.skippedAt ?? null,
    skipped_reason: chore.skippedReason ?? null,
    id: chore.id,
    household_id: chore.householdId,
    title: chore.title,
    description: chore.description ?? null,
    creator_id: chore.creatorId ?? null,
    // assignedTo uses "" to mean unassigned; the column is a real uuid FK,
    // so that has to become null rather than an invalid empty-string uuid.
    assigned_to: chore.assignedTo || null,
    assignment_mode: chore.assignmentMode ?? "specific-person",
    round_robin_participant_ids: chore.roundRobinParticipantIds ?? [],
    round_robin_all_members: chore.roundRobinAllMembers ?? false,
    round_robin_cursor: chore.roundRobinCursor ?? 0,
    excluded_participant_ids: chore.excludedParticipantIds ?? [],
    due_date: chore.dueDate,
    initial_due_date: chore.initialDueDate ?? null,
    next_due_date: chore.nextDueDate ?? null,
    scheduled_date: chore.scheduledDate ?? null,
    initial_scheduled_date: chore.initialScheduledDate ?? null,
    monthly_anchor_day: chore.monthlyAnchorDay ?? null,
    excluded_occurrence_dates: chore.excludedOccurrenceDates ?? [],
    materialization_starts_on: chore.materializationStartsOn ?? null,
    recurrence_ends_on: chore.recurrenceEndsOn ?? null,
    completed: chore.completed,
    ...(chore.completionRevision !== undefined ? { completion_revision: chore.completionRevision } : {}),
    completed_at: chore.completedAt ?? null,
    completed_by_user_id: chore.completedByUserId ?? null,
    points: chore.points,
    category: chore.category,
    recurring: chore.recurring ?? null,
    recurrence_series_id: chore.recurrenceSeriesId ?? null,
    occurrence_index: chore.occurrenceIndex ?? null,
    next_occurrence_id: chore.nextOccurrenceId ?? null,
    source_key: chore.sourceKey ?? null,
    time_of_day: chore.timeOfDay ?? "any",
    assignment_locked: chore.assignmentLocked ?? false,
    created_at: chore.createdAt ?? new Date().toISOString(),
    updated_at: chore.updatedAt ?? new Date().toISOString(),
  };
}

/** Inverse of choreToRow, for the future read-path cutover. */
export function rowToChore(row: ChoreRow): Chore {
  return {
    choreDefinitionId: row.chore_definition_id ?? undefined,
    choreDefinition: row.chore_definition ?? undefined,
    skippedAt: row.skipped_at ?? undefined,
    skippedReason: row.skipped_reason ?? undefined,
    id: row.id,
    householdId: row.household_id,
    title: row.title,
    description: row.description ?? undefined,
    creatorId: row.creator_id ?? undefined,
    assignedTo: row.assigned_to ?? "",
    assignmentMode: row.assignment_mode,
    roundRobinParticipantIds: row.round_robin_participant_ids.length
      ? row.round_robin_participant_ids
      : undefined,
    roundRobinAllMembers: row.round_robin_all_members,
    roundRobinCursor: row.round_robin_cursor,
    excludedParticipantIds: row.excluded_participant_ids.length
      ? row.excluded_participant_ids
      : undefined,
    dueDate: row.due_date,
    initialDueDate: row.initial_due_date ?? undefined,
    nextDueDate: row.next_due_date ?? undefined,
    scheduledDate: row.scheduled_date ?? undefined,
    initialScheduledDate: row.initial_scheduled_date ?? undefined,
    monthlyAnchorDay: row.monthly_anchor_day ?? undefined,
    excludedOccurrenceDates: row.excluded_occurrence_dates.length
      ? row.excluded_occurrence_dates
      : undefined,
    materializationStartsOn: row.materialization_starts_on ?? undefined,
    recurrenceEndsOn: row.recurrence_ends_on ?? undefined,
    completed: row.completed,
    ...(row.completion_revision !== undefined ? { completionRevision: row.completion_revision } : {}),
    completedAt: row.completed_at ?? undefined,
    completedByUserId: row.completed_by_user_id ?? undefined,
    points: row.points,
    category: row.category as Chore["category"],
    recurring: (row.recurring ?? undefined) as Chore["recurring"],
    recurrenceSeriesId: row.recurrence_series_id ?? undefined,
    occurrenceIndex: row.occurrence_index ?? undefined,
    nextOccurrenceId: row.next_occurrence_id ?? undefined,
    sourceKey: row.source_key ?? undefined,
    timeOfDay: row.time_of_day ?? "any",
    assignmentLocked: row.assignment_locked ?? false,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
