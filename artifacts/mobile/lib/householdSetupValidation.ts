/** Setup currently offers one to three rooms of each supported type. */
export function normalizeSetupRoomCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(1, Math.min(3, Math.floor(value))) : 1;
}

export function householdSetupDraftKey(
  userId: string,
  householdId: string | null,
  resumeExisting: boolean,
  additional: boolean,
): string {
  if (resumeExisting) return `sweetmate:household-setup-recovery:v1:${userId}:${householdId}`;
  if (additional) return `sweetmate:additional-household-setup-draft:v1:${userId}`;
  return `sweetmate:household-setup-draft:v2:${userId}`;
}

export function canRestoreHouseholdSetupDraft(
  draft: { householdId?: string; householdName?: string },
  householdId: string | null,
  resumeExisting: boolean,
  householdName: string | null,
  matchingHouseholdNames: number,
): boolean {
  if (draft.householdId) return !householdId || draft.householdId === householdId;
  // Old unscoped drafts are only safe to recover by an unambiguous name.
  return !resumeExisting || Boolean(draft.householdName && draft.householdName === householdName && matchingHouseholdNames === 1);
}
