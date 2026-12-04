import { normalizeSetupRoomCount } from "./householdSetupValidation.ts";
import type { HomeProfile } from "../context/AppContext";

export function bathroomSharingError(
  count: number,
  users: HomeProfile["bathroomUsers"],
  members: readonly { id: string }[],
): string | null {
  count = normalizeSetupRoomCount(count);
  if (count <= 1) return null;
  const active = new Set(members.map(member => member.id));
  for (let index = 1; index <= count; index++) {
    const selected = users?.[`bathroom-${index}`];
    if (Array.isArray(selected) && !selected.some(id => active.has(id)))
      return `Choose at least one current Sweetmate for Bathroom ${index}, or select Everyone.`;
  }
  return null;
}
