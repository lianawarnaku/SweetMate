import { normalizeSetupRoomCount } from "./householdSetupValidation.ts";
import {
  buildFeatureChorePlan,
  normalizeFeatureId,
  RECURRENCE_COMPATIBILITY,
} from "../constants/featureChoreRegistry.ts";
import { isItemCategory, resolveItemDifficulty, type ItemCategory, type ItemDifficultyDefault } from "../constants/itemDifficulty.ts";
import type {
  CustomTask,
  GeneratedTask,
  HousingType,
  HomeProfile,
} from "@/context/AppContext";

export interface SelectedAmenity {
  category: ItemCategory;
  item: string;
  roomInstanceId?: string;
}

export function parseHouseholdAmenities(items: string[]): SelectedAmenity[] {
  return items.flatMap((value) => {
    const separator = value.indexOf(":");
    if (separator < 1) return [];
    const category = value.slice(0, separator);
    if (!isItemCategory(category)) return [];
    return [{ category, item: value.slice(separator + 1) }];
  });
}

export function buildHouseholdTasks(
  amenities: readonly SelectedAmenity[],
  housingType: HousingType,
  customTasks: readonly CustomTask[] = [],
  itemDifficulties: readonly ItemDifficultyDefault[] = [],
): GeneratedTask[] {
  const amenityKey = (amenity: SelectedAmenity) =>
    `${amenity.roomInstanceId ?? `${amenity.category}-1`}:${normalizeFeatureId(amenity.category, amenity.item)}`;
  const amenityByRoomFeature = new Map(amenities.map((amenity) => [amenityKey(amenity), amenity]));
  const generated: GeneratedTask[] = buildFeatureChorePlan(
    amenities.map((amenity) => ({
      roomInstanceId: amenity.roomInstanceId ?? `${amenity.category}-1`,
      featureId: normalizeFeatureId(amenity.category, amenity.item),
    })),
    housingType,
  ).map((task) => {
    const amenity = amenityByRoomFeature.get(`${task.roomInstanceId}:${task.featureId}`);
    const itemCategory = amenity?.category ?? "other";
    const item = amenity?.item ?? task.featureId;
    return {
      id: task.sourceKey,
      itemCategory,
      item,
      title: task.title,
      frequency: RECURRENCE_COMPATIBILITY[task.recurrence],
      timeOfDay: task.timeOfDay ?? "any",
      keepTogetherGroup: task.keepTogetherGroup,
      difficulty: resolveItemDifficulty(itemCategory, item, itemDifficulties),
    };
  });

  return [
    ...generated,
    ...customTasks.map((task): GeneratedTask => ({
      ...task,
      itemCategory: task.itemCategory ?? "other",
      item: task.item,
    })),
  ];
}

/** Compatibility wrapper for callers that already await household generation. */
export async function generateHouseholdTasks(
  _householdId: string,
  amenities: readonly SelectedAmenity[],
  housingType: HousingType,
  customTasks: readonly CustomTask[] = [],
  itemDifficulties: readonly ItemDifficultyDefault[] = [],
): Promise<GeneratedTask[]> {
  return buildHouseholdTasks(amenities, housingType, customTasks, itemDifficulties);
}

/** Apply per-chore edits without changing the stable generated task identity. */
export function applyGeneratedTaskSettings(
  tasks: readonly GeneratedTask[],
  profile: Pick<HomeProfile, "removedGeneratedKeys" | "recurrenceOverrides" | "generatedTaskOverrides">,
): GeneratedTask[] {
  const removed = new Set(profile.removedGeneratedKeys ?? []);
  return tasks.filter((task) => !removed.has(task.id)).map((task) => {
    const override = profile.generatedTaskOverrides?.[task.id];
    return {
      ...task,
      title: override?.title?.trim() || task.title,
      difficulty: override?.difficulty ?? task.difficulty,
      frequency: profile.recurrenceOverrides?.[task.id] ?? task.frequency,
    };
  });
}

/** Attach bathroom membership without changing stable generated chore IDs. */
export function applyBathroomGroups(
  tasks: readonly GeneratedTask[],
  profile: Pick<HomeProfile, "roomCounts" | "bathroomUsers" | "bathroomNames">,
): GeneratedTask[] {
  if (normalizeSetupRoomCount(profile.roomCounts?.bathroom) <= 1) return [...tasks];
  return tasks.map(task => {
    const room = /^setup:(bathroom-\d+):/.exec(task.id)?.[1];
    if (!room) return task;
    const users = profile.bathroomUsers?.[room];
    const name = profile.bathroomNames?.[room]?.trim();
    const title = name ? task.title.replace(/ \(Bathroom \d+\)$/, () => ` (${name})`) : task.title;
    return { ...task, title, ...(Array.isArray(users) ? { eligibleMemberIds: [...new Set(users)] } : {}) };
  });
}

/** Shared source for the generated-task editor and the chart preview. */
export function buildConfiguredHouseholdTasks(
  profile: HomeProfile,
  customTasks: readonly CustomTask[] = [],
  itemDifficulties: readonly ItemDifficultyDefault[] = [],
): GeneratedTask[] {
  const amenities = parseHouseholdAmenities(profile.items).flatMap((amenity) => {
    const count = normalizeSetupRoomCount(profile.roomCounts?.[amenity.category]);
    return Array.from({ length: count }, (_, index) => ({
      ...amenity, roomInstanceId: `${amenity.category}-${index + 1}`,
    }));
  });
  return applyGeneratedTaskSettings(
    applyBathroomGroups(buildHouseholdTasks(amenities, profile.housingType, customTasks, itemDifficulties), profile),
    profile,
  );
}
