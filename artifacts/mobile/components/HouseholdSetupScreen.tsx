import { HomeInventoryChoice, HomeTypeChoices } from "@/components/HomeSetupChoices";
import { setupChipShape, setupChipText, setupChipColors } from "@/lib/setupChips";
import { signOutWithPushCleanup } from "@/lib/pushRegistration";
import { LEADERBOARD_ENABLED } from "@/constants/featureAvailability";
import { KEYBOARD_BEHAVIOR } from "@/lib/keyboard";
import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Modal, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassButton } from "@/components/GlassButton";
import { GlassModalBackdrop, GlassModalSurface } from "@/components/GlassModalSurface";
import { BrandMark } from "@/components/BrandMark";
import { type HousingType, useAppContext } from "@/context/AppContext";
import { useTheme } from "@/constants/colors";
import { supabase } from "@/lib/supabase";
import { reportSupabaseError, reportRuntimeError } from "@/lib/runtimeDiagnostics";
import { error as hapticError } from "@/lib/haptics";
import { useSupabaseSession } from "@/hooks/useSupabaseSession";
import { useAccessibilityPreferences } from "@/hooks/useAccessibilityPreferences";
import { useOnboardingAnalytics } from "@/hooks/useOnboardingAnalytics";
import { HOUSEHOLD_SETUP_STEPS } from "@/lib/householdSetup";
import {
  normalizeFeatureId,
  type PersistedRecurrence,
} from "@/constants/featureChoreRegistry";
import type { ChoreCategory } from "@/context/AppContext";
import { CHORE_RECURRENCE_LABELS } from "@/lib/choreSchedule";
import { pointsForDifficulty } from "@/lib/choreChart";
import { normalizeSetupRoomCount, householdSetupDraftKey, canRestoreHouseholdSetupDraft } from "@/lib/householdSetupValidation";
import { bathroomSharingError } from "@/lib/bathroomSharing";
import { buildHouseholdSetupChores, setupCustomTaskId } from "@/lib/householdSetupChores";
import {
  householdSetupStepNumber,
  type HouseholdSetupStep,
} from "@/lib/householdSetup";

const COLORS = ["#7B563B", "#A66A3F", "#C58B57", "#7D8B6A", "#B36A6A", "#8C6D80"];
// Common household timezones. The picker also always includes whatever the
// device itself detected, even if it isn't one of these presets, so no
// household is stuck with an inaccurate default.
const TIMEZONE_PRESETS: { value: string; label: string }[] = [
  { value: "America/New_York", label: "Eastern" },
  { value: "America/Chicago", label: "Central" },
  { value: "America/Denver", label: "Mountain" },
  { value: "America/Los_Angeles", label: "Pacific" },
  { value: "America/Anchorage", label: "Alaska" },
  { value: "Pacific/Honolulu", label: "Hawaii" },
  { value: "UTC", label: "UTC" },
];
function detectDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}
const makeInviteCode = () => Crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
const ITEM_SECTIONS = [
  { key: "kitchen", title: "Kitchen", icon: "coffee", items: ["Mini fridge", "Trash can", "Microwave", "Kettle", "Floor", "Coffee machine", "Dishwasher", "Stove"] },
  { key: "bathroom", title: "Bathroom", icon: "droplet", items: ["Bathroom sink", "Mirror", "Shower", "Bathtub", "Toilet", "Bath mat", "Floor", "Trash can"] },
  { key: "living", title: "Living Space", icon: "home", items: ["Trash can", "Vacuum", "Laundry basket", "Washing machine", "Dryer"] },
  { key: "bedroom", title: "Bedrooms", icon: "moon", items: ["Carpet", "Bed linens"] },
  { key: "other", title: "Other", icon: "more-horizontal", items: ["Floor", "Trash can"] },
] as const;

export function HouseholdSetupScreen({
  onComplete,
  onCancel,
  initialMode = "create",
  additionalHousehold = false,
  resumeExistingHousehold = false,
}: {
  onComplete?: (destination?: "essentials" | "chore-chart" | "app") => void;
  onCancel?: () => void;
  initialMode?: "create" | "join";
  additionalHousehold?: boolean;
  resumeExistingHousehold?: boolean;
} = {}) {
  const colors = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const insets = useSafeAreaInsets();
  const {
    createHousehold,
    joinHousehold,
    homeProfile: savedHomeProfile,
    householdName: savedHouseholdName,
    memberships,
    addCustomTask,
    deleteCustomTask,
    customTasks: existingCustomTasks,
    roommates,
    itemDifficulties,
    householdId,
    householdSetupStep,
    setHouseholdSetupStep,
    completeHouseholdSetup,
    switchSweet,
  } = useAppContext();
  const { session } = useSupabaseSession();
  const setupDraftKey = session?.user.id
    ? householdSetupDraftKey(session.user.id, householdId, resumeExistingHousehold, additionalHousehold)
    : null;
  const [mode, setMode] = useState<"create" | "join">(initialMode);
  const [step, setStep] = useState(() =>
    resumeExistingHousehold ? 2 : additionalHousehold ? 1 : householdSetupStep
      ? householdSetupStepNumber(householdSetupStep)
      : 1,
  );
  const onboarding = useOnboardingAnalytics({
    userId: session?.user.id ?? null,
    flow: mode,
    context: additionalHousehold ? "additional_household" : "first_household",
    step: mode === "join" ? "join" : HOUSEHOLD_SETUP_STEPS[step - 1] ?? "details",
    resumed: Boolean(householdSetupStep),
  });
  const [householdName, setHouseholdName] = useState(resumeExistingHousehold ? savedHouseholdName ?? "" : "");
  const [displayName, setDisplayName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [createInviteCode] = useState(makeInviteCode);
  const [color, setColor] = useState(COLORS[0]);
  const [timezone, setTimezone] = useState(detectDeviceTimezone);
  const [housingType, setHousingType] = useState<HousingType | null>(resumeExistingHousehold ? savedHomeProfile?.housingType ?? null : null);
  const [bathroomCount, setBathroomCount] = useState(resumeExistingHousehold ? normalizeSetupRoomCount(savedHomeProfile?.roomCounts?.bathroom) : 1);
  const [bathroomUsers, setBathroomUsers] = useState<Record<string, string[] | null>>(resumeExistingHousehold ? savedHomeProfile?.bathroomUsers ?? {} : {});
  const [bathroomNames, setBathroomNames] = useState<Record<string, string>>(resumeExistingHousehold ? savedHomeProfile?.bathroomNames ?? {} : {});
  const [differentBathroomUsers, setDifferentBathroomUsers] = useState(resumeExistingHousehold && Object.values(savedHomeProfile?.bathroomUsers ?? {}).some(Array.isArray));
  const selectedBathroomUsers = useMemo(() => bathroomCount > 1 && differentBathroomUsers ? bathroomUsers : {}, [bathroomCount, differentBathroomUsers, bathroomUsers]);
  const [bedroomCount, setBedroomCount] = useState(resumeExistingHousehold ? normalizeSetupRoomCount(savedHomeProfile?.roomCounts?.bedroom) : 1);
  const [items, setItems] = useState<string[]>(resumeExistingHousehold ? savedHomeProfile?.items ?? [] : []);
  const [customItems, setCustomItems] = useState<Record<string, string[]>>({});
  const [customItemDrafts, setCustomItemDrafts] = useState<Record<string, string>>({});
  const [chores, setChores] = useState<string[]>(resumeExistingHousehold ? savedHomeProfile?.additionalChores ?? [] : []);
  const [customChore, setCustomChore] = useState("");
  const [customCategory, setCustomCategory] = useState<ChoreCategory>("other");
  const [customRecurrence, setCustomRecurrence] = useState<PersistedRecurrence>("weekly");
  const [customPoints, setCustomPoints] = useState(15);
  const [customChoreSettings, setCustomChoreSettings] = useState<Record<string, {
    category: ChoreCategory;
    recurrence: PersistedRecurrence;
    points: number;
  }>>({});
  const [removedGeneratedKeys, setRemovedGeneratedKeys] = useState<Set<string>>(new Set(resumeExistingHousehold ? savedHomeProfile?.removedGeneratedKeys ?? [] : []));
  const [recurrenceOverrides, setRecurrenceOverrides] = useState<Record<string, PersistedRecurrence>>(resumeExistingHousehold ? savedHomeProfile?.recurrenceOverrides ?? {} : {});
  const [generatedChoreNames, setGeneratedChoreNames] = useState<Record<string, string>>({});
  const [renameTarget, setRenameTarget] = useState<{ kind: "generated"; sourceKey: string; title: string } | { kind: "custom"; title: string } | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const generatedTaskOverrides = useMemo(() => {
    const overrides = { ...(resumeExistingHousehold ? savedHomeProfile?.generatedTaskOverrides : {}) };
    for (const [sourceKey, title] of Object.entries(generatedChoreNames)) {
      overrides[sourceKey] = { ...overrides[sourceKey], title };
    }
    return overrides;
  }, [resumeExistingHousehold, savedHomeProfile?.generatedTaskOverrides, generatedChoreNames]);
  const [frequencyTarget, setFrequencyTarget] = useState<{ sourceKey: string; title: string } | null>(null);
  const [frequencyDraft, setFrequencyDraft] = useState<PersistedRecurrence>("weekly");
  const [showCustomFrequency, setShowCustomFrequency] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hydratedDraftRef = useRef<string | null>(null);
  const [draftHydrated, setDraftHydrated] = useState(false);
  const navigationPendingRef = useRef(false);
  const originalHouseholdIdRef = useRef(additionalHousehold ? householdId : null);
  const [createdAdditionalHouseholdId, setCreatedAdditionalHouseholdId] = useState<string | null>(null);

  const setupChores = useMemo(
    () => buildHouseholdSetupChores({
      householdId: householdId ?? "draft",
      housingType: housingType ?? "traditional",
      items,
      roomCounts: { bathroom: bathroomCount, bedroom: bedroomCount },
      bathroomUsers: selectedBathroomUsers, bathroomNames,
      itemDifficulties: itemDifficulties.filter((entry) => entry.householdId === householdId),
      customChores: chores,
      customChoreSettings,
      removedGeneratedKeys: [...removedGeneratedKeys],
      recurrenceOverrides,
      generatedTaskOverrides,
    }),
    [householdId, housingType, items, bathroomCount, selectedBathroomUsers, bathroomNames, bedroomCount, itemDifficulties, chores, customChoreSettings, removedGeneratedKeys, recurrenceOverrides, generatedTaskOverrides],
  );
  const generatedPlan = useMemo(() => setupChores.generatedTasks.map((task) => ({
    ...task,
    sourceKey: task.id,
    persistedRecurrence: task.frequency,
    points: pointsForDifficulty(task.difficulty),
    category: task.itemCategory === "living" || task.itemCategory === "bedroom" ? "cleaning" : task.itemCategory,
  })), [setupChores.generatedTasks]);

  useEffect(() => {
    if (!setupDraftKey || hydratedDraftRef.current === setupDraftKey) return;
    let active = true;
    setDraftHydrated(false);
    AsyncStorage.getItem(setupDraftKey)
      .then(async (raw) => {
        if (!raw && resumeExistingHousehold && session?.user.id) {
          raw = await AsyncStorage.getItem(`sweetmate:household-setup-draft:v2:${session.user.id}`);
        }
        if (!active || !raw) return;
        const draft = JSON.parse(raw) as Partial<{
          householdId: string;
          createdAdditionalHouseholdId: string;
          step: number;
          householdName: string;
          displayName: string;
          color: string;
          timezone: string;
          housingType: HousingType;
          bathroomCount: number;
          bathroomUsers: Record<string, string[] | null>;
          bathroomNames: Record<string, string>;
          differentBathroomUsers: boolean;
          bedroomCount: number;
          items: string[];
          customItems: Record<string, string[]>;
          chores: string[];
          customChoreSettings: typeof customChoreSettings;
          recurrenceOverrides: Record<string, PersistedRecurrence>;
          generatedChoreNames: Record<string, string>;
          removedGeneratedKeys: string[];
        }>;
        if (!canRestoreHouseholdSetupDraft(draft, householdId, resumeExistingHousehold, savedHouseholdName,
          memberships.filter(membership => membership.name === savedHouseholdName).length)) return;
        if (resumeExistingHousehold && [2, 4, 5].includes(draft.step ?? 0) && (draft.housingType || savedHomeProfile?.housingType)) setStep(draft.step!);
        if (additionalHousehold && draft.createdAdditionalHouseholdId && draft.createdAdditionalHouseholdId === householdId) {
          setCreatedAdditionalHouseholdId(draft.createdAdditionalHouseholdId);
          if ([2, 3, 4, 5].includes(draft.step ?? 0)) setStep(draft.step!);
        }
        if (draft.householdName) setHouseholdName(draft.householdName);
        if (draft.displayName) setDisplayName(draft.displayName);
        if (draft.color) setColor(draft.color);
        if (draft.timezone) setTimezone(draft.timezone);
        if (draft.housingType) setHousingType(draft.housingType);
        if (draft.bathroomCount) setBathroomCount(normalizeSetupRoomCount(draft.bathroomCount));
        if (draft.bathroomUsers) setBathroomUsers(draft.bathroomUsers);
        if (draft.bathroomNames) setBathroomNames(draft.bathroomNames);
        if (typeof draft.differentBathroomUsers === "boolean") setDifferentBathroomUsers(draft.differentBathroomUsers);
        if (draft.bedroomCount) setBedroomCount(normalizeSetupRoomCount(draft.bedroomCount));
        if (draft.items) setItems(draft.items);
        if (draft.customItems) setCustomItems(draft.customItems);
        if (draft.chores) setChores(draft.chores);
        if (draft.customChoreSettings) setCustomChoreSettings(draft.customChoreSettings);
        if (draft.recurrenceOverrides) setRecurrenceOverrides(draft.recurrenceOverrides);
        if (draft.generatedChoreNames) setGeneratedChoreNames(draft.generatedChoreNames);
        if (draft.removedGeneratedKeys) {
          setRemovedGeneratedKeys(new Set(draft.removedGeneratedKeys));
        }
      })
      .catch((draftError) => reportRuntimeError("restore household setup draft", draftError))
      .finally(() => { if (active) { hydratedDraftRef.current = setupDraftKey; setDraftHydrated(true); } });
    return () => { active = false; };
  }, [setupDraftKey]);

  useEffect(() => {
    if (!setupDraftKey || hydratedDraftRef.current !== setupDraftKey || !draftHydrated || mode !== "create") return;
    const draft = {
      householdId,
      createdAdditionalHouseholdId,
      step,
      householdName,
      displayName,
      color,
      timezone,
      housingType,
      bathroomCount, bathroomUsers, bathroomNames, differentBathroomUsers,
      bedroomCount,
      items,
      customItems,
      chores,
      customChoreSettings,
      recurrenceOverrides,
      generatedChoreNames,
      removedGeneratedKeys: [...removedGeneratedKeys],
    };
    void AsyncStorage.setItem(setupDraftKey, JSON.stringify(draft)).catch((draftError) =>
      reportRuntimeError("save household setup draft", draftError),
    );
  }, [
    bathroomCount, bathroomUsers, bathroomNames, differentBathroomUsers,
    bedroomCount,
    chores,
    color,
    customChoreSettings,
    customItems,
    displayName,
    draftHydrated,
    householdName,
    housingType,
    items,
    mode,
    recurrenceOverrides,
    generatedChoreNames,
    removedGeneratedKeys,
    setupDraftKey,
    timezone,
    householdId,
    createdAdditionalHouseholdId,
    step,
  ]);

  useEffect(() => {
    if (resumeExistingHousehold || !householdSetupStep) return;
    const restoredStep = householdSetupStepNumber(householdSetupStep);
    setStep((current) => (current === restoredStep ? current : restoredStep));
  }, [householdSetupStep, resumeExistingHousehold]);

  const changeMode = (next: "create" | "join") => {
    setMode(next);
    setStep(1);
    setError(null);
  };
  const toggle = (value: string, values: string[], setter: (next: string[]) => void) =>
    setter(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);

  const goToStep = async (
    nextStep: HouseholdSetupStep,
    completedStep?: HouseholdSetupStep,
    outcome: "continued" | "skipped" = "continued",
  ) => {
    if (navigationPendingRef.current) return;
    navigationPendingRef.current = true;
    try {
      if (!resumeExistingHousehold) await setHouseholdSetupStep(nextStep);
      if (completedStep) onboarding.completeStep(completedStep, outcome);
      setStep(householdSetupStepNumber(nextStep));
    } finally {
      navigationPendingRef.current = false;
    }
  };

  const cancelAdditionalSetup = async () => {
    if (loading || navigationPendingRef.current) return;
    await setHouseholdSetupStep(null);
    if (!resumeExistingHousehold && setupDraftKey) await AsyncStorage.removeItem(setupDraftKey);
    const originalHouseholdId = originalHouseholdIdRef.current;
    if (originalHouseholdId && householdId !== originalHouseholdId) {
      switchSweet(originalHouseholdId);
    }
    onboarding.cancel();
    onCancel?.();
  };

  const next = async () => {
    Keyboard.dismiss();
    setError(null);
    if (step === 1 && !displayName.trim()) return setError("Enter the name your roommates will see.");
    if (step === 1 && !householdName.trim()) return setError("Give your household a name.");
    if (step === 2 && !housingType) return setError("Choose the type of home you live in.");
    if (step === 1) {
      if (loading || navigationPendingRef.current) return;
      navigationPendingRef.current = true;
      setLoading(true);
      try {
        if (!additionalHousehold) await setHouseholdSetupStep("home");
        if (!householdId || (additionalHousehold && !createdAdditionalHouseholdId)) {
          const createdHouseholdId = await createHousehold(
            householdName,
            displayName,
            color,
            createInviteCode,
            { deferOnboarding: true, timezone },
          );
          if (additionalHousehold) {
            setCreatedAdditionalHouseholdId(createdHouseholdId);
            await setHouseholdSetupStep("home");
          }
        }
        onboarding.completeStep("details");
        setStep(2);
      } catch (createError) {
        if (!additionalHousehold) await setHouseholdSetupStep(null);
        reportRuntimeError("create draft household", createError);
        setError("We couldn't start your household setup.");
      } finally {
        navigationPendingRef.current = false;
        setLoading(false);
      }
      return;
    }
    if (step === 2) await goToStep(resumeExistingHousehold ? "items" : "essentials", "home");
    else if (step === 4) {
      const sharingError = bathroomSharingError(bathroomCount, selectedBathroomUsers, roommates);
      if (sharingError) return setError(sharingError);
      await goToStep("review", "items");
    }
  };

  const submitJoin = async () => {
    if (loading || navigationPendingRef.current) return;
    Keyboard.dismiss();
    setError(null);
    if (!displayName.trim()) return setError("Enter the name your roommates will see.");
    if (inviteCode.trim().length < 6) return setError("Enter the invite code from your roommate.");
    navigationPendingRef.current = true;
    setLoading(true);
    try {
      await joinHousehold(inviteCode, displayName, color);
      onboarding.completeStep("join");
      onboarding.complete();
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onComplete?.();
    } catch (e) {
      reportRuntimeError("join household", e);
      hapticError();
      setError(e && typeof e === "object" && "message" in e && typeof e.message === "string" ? e.message : "We couldn't connect you to that household.");
    } finally { navigationPendingRef.current = false; setLoading(false); }
  };

  const submitCreate = async (destination: "chore-chart" | "app" = "app") => {
    if (loading || navigationPendingRef.current) return;
    if (!householdId) return setError("Select the household you want to finish.");
    if (!housingType) { setStep(2); setError("Choose the type of home you live in."); return; }
    const sharingError = bathroomSharingError(bathroomCount, selectedBathroomUsers, roommates);
    if (sharingError) { setStep(4); setError(sharingError); return; }
    Keyboard.dismiss();
    navigationPendingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      if (resumeExistingHousehold) {
        // Repair setup metadata only. Existing chores, charts, custom tasks,
        // shopping, borrowing, expenses and household memberships are untouched.
        await completeHouseholdSetup({
          ...savedHomeProfile,
          housingType, items,
          additionalChores: [...new Set([...(savedHomeProfile?.additionalChores ?? []), ...chores])],
          roomCounts: { ...savedHomeProfile?.roomCounts, bathroom: bathroomCount, bedroom: bedroomCount },
          bathroomUsers: selectedBathroomUsers, bathroomNames,
          removedGeneratedKeys: [...removedGeneratedKeys], recurrenceOverrides, generatedTaskOverrides,
        }, { preserveOnboarding: true });
        if (setupDraftKey) await AsyncStorage.removeItem(setupDraftKey).catch(error => reportRuntimeError("clear completed setup draft", error));
        if (onComplete) onComplete(destination);
        else router.replace((destination === "chore-chart" ? "/planning?type=chore-chart" : "/(tabs)") as never);
        return;
      }
      const creatorId = session?.user.id;
      if (!creatorId) throw new Error("Your session expired before chores could be created.");
      const completedProfile = {
        housingType, items, additionalChores: chores,
        roomCounts: { bathroom: bathroomCount, bedroom: bedroomCount },
        bathroomUsers: selectedBathroomUsers, bathroomNames,
        removedGeneratedKeys: [...removedGeneratedKeys], recurrenceOverrides, generatedTaskOverrides,
      };
      const selectedCustomIds = new Set(setupChores.customTasks.map((task) => task.id));
      existingCustomTasks.forEach((task) => {
        if (task.id.startsWith(`setup-custom:${householdId}:`) && !selectedCustomIds.has(task.id)) deleteCustomTask(task.id);
      });
      setupChores.customTasks.forEach((task) => addCustomTask(task));
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await completeHouseholdSetup(completedProfile);
      onboarding.completeStep("review");
      onboarding.complete();
      if (setupDraftKey) await AsyncStorage.removeItem(setupDraftKey).catch(error => reportRuntimeError("clear completed setup draft", error));
      onComplete?.();
    } catch (e) {
      reportRuntimeError("create household", e);
      hapticError();
      setError(e && typeof e === "object" && "message" in e && typeof e.message === "string" ? e.message : "We couldn't create your household.");
    } finally { navigationPendingRef.current = false; setLoading(false); }
  };

  const openRename = (target: NonNullable<typeof renameTarget>) => {
    setRenameTarget(target);
    setRenameDraft(target.title);
    setRenameError(null);
  };
  const closeRename = () => { Keyboard.dismiss(); setRenameTarget(null); setRenameError(null); };
  const saveRename = () => {
    if (!renameTarget) return;
    const title = renameDraft.trim().replace(/\s+/g, " ");
    if (!title) { setRenameError("Enter a chore name."); return; }
    if (renameTarget.kind === "generated") {
      setGeneratedChoreNames((current) => ({ ...current, [renameTarget.sourceKey]: title }));
    } else {
      if (chores.some((chore) => chore !== renameTarget.title && chore.trim().replace(/\s+/g, " ").toLowerCase() === title.toLowerCase())) {
        setRenameError("A custom chore already uses this name.");
        return;
      }
      setChores((current) => current.map((chore) => chore === renameTarget.title ? title : chore));
      setCustomChoreSettings((current) => {
        const next = { ...current };
        const settings = next[renameTarget.title];
        delete next[renameTarget.title];
        if (settings) next[title] = settings;
        return next;
      });
    }
    closeRename();
  };

  const addCustomChore = () => {
    const value = customChore.trim().replace(/\s+/g, " ");
    if (!value) return;
    if (value.length > 120 || setupCustomTaskId(householdId ?? "draft", value).length > 512) {
      setError("Use a shorter chore name, up to 120 characters.");
      return;
    }
    if (chores.some(title => setupCustomTaskId(householdId ?? "draft", title) === setupCustomTaskId(householdId ?? "draft", value))) {
      setError("That custom chore is already included.");
      return;
    }
    setChores(current => current.some(title => setupCustomTaskId(householdId ?? "draft", title) === setupCustomTaskId(householdId ?? "draft", value)) ? current : [...current, value]);
    setCustomChoreSettings((current) => ({
      ...current,
      [value]: { category: customCategory, recurrence: customRecurrence, points: customPoints },
    }));
    setCustomChore("");
  };

  const itemKey = (section: string, item: string) => `${section}:${item}`;
  const addCustomItem = (section: string) => {
    const value = (customItemDrafts[section] ?? "").trim().replace(/\s+/g, " ");
    if (!value) return;
    const existing = [...(ITEM_SECTIONS.find(item => item.key === section)?.items ?? []), ...(customItems[section] ?? [])]
      .find(item => normalizeFeatureId(section, item) === normalizeFeatureId(section, value));
    if (existing) {
      const key = itemKey(section, existing);
      setItems(current => current.includes(key) ? current : [...current, key]);
      setCustomItemDrafts(current => ({ ...current, [section]: "" }));
      return;
    }
    setCustomItems(current => (current[section] ?? []).some(item => normalizeFeatureId(section, item) === normalizeFeatureId(section, value))
      ? current : { ...current, [section]: [...(current[section] ?? []), value] });
    setCustomItemDrafts((current) => ({ ...current, [section]: "" }));
    setItems(current => current.includes(itemKey(section, value)) ? current : [...current, itemKey(section, value)]);
  };

  return (
    <KeyboardAvoidingView style={[styles.root, { backgroundColor: colors.background }]} behavior={KEYBOARD_BEHAVIOR}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 28 }]} keyboardShouldPersistTaps="handled">
        {additionalHousehold || resumeExistingHousehold ? (
          <View style={styles.setupTopRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel household setup"
              disabled={loading}
              hitSlop={10}
              onPress={cancelAdditionalSetup}
              style={[styles.cancelSetupButton, { backgroundColor: colors.muted, opacity: loading ? 0.6 : 1 }]}
            >
              <Feather name="x" size={20} color={colors.foreground} />
            </Pressable>
            <Text style={[styles.cancelSetupText, { color: colors.mutedForeground }]}>Cancel setup</Text>
          </View>
        ) : null}
        {mode === "create" && <Progress step={step} colors={colors} recovery={resumeExistingHousehold} />}
        <View style={styles.brand}><BrandMark transition size={58} /></View>
        <Text style={[styles.eyebrow, { color: colors.primary }]}>{resumeExistingHousehold ? `FINISH ${savedHouseholdName ?? "YOUR SWEET"}` : mode === "create" ? `CREATE YOUR SWEET · STEP ${step} OF 5` : "JOIN YOUR SWEET"}</Text>
        <Text style={[styles.title, { color: colors.foreground }]}>
          {resumeExistingHousehold && step === 5 ? "Review your home details" : mode === "join" ? "Join your roommates" : step === 1 ? "Start your household" : step === 2 ? "What kind of home is it?" : step === 3 ? "Buying for your Sweet?" : step === 4 ? "What’s in your home?" : "Your chore plan"}
        </Text>
        {(mode === "join" || step !== 2) && <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {resumeExistingHousehold && step === 5 ? "Review the chore suggestions for your home. Saving these details keeps your existing chores and other records." : mode === "join" ? "Enter the invite code a roommate shared with you." : step === 1 ? "Set up your private household and invite your roommates." : step === 3 ? "Review a short list suggested for your home, or skip it for later." : step === 4 ? "Choose what your household shares. We’ll use these details to suggest relevant chores." : "These chore suggestions come from what is in your Sweet. Remove any you do not want or add your own. Your chart is created only when you choose to set it up."}
        </Text>}

        {step === 1 && !householdId && !additionalHousehold && (
          <View style={[styles.segment, { backgroundColor: colors.muted }]}>
            {(["create", "join"] as const).map((item) => (
              <Pressable key={item} onPress={() => changeMode(item)} style={[styles.segmentButton, mode === item && { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Feather name={item === "create" ? "home" : "user-plus"} size={16} color={mode === item ? colors.primary : colors.mutedForeground} />
                <Text style={[styles.segmentText, { color: mode === item ? colors.foreground : colors.mutedForeground }]}>{item === "create" ? "Create a Sweet" : "Join a Sweet"}</Text>
              </Pressable>
            ))}
          </View>
        )}

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, mode === "create" && (step === 2 || step === 4) && { backgroundColor: colors.background, borderWidth: 0, padding: 0 }, mode === "create" && step === 2 && styles.homeTypeSpacing]}>
          {mode === "join" ? (
            <>
              <Field label="YOUR DISPLAY NAME" icon="user" value={displayName} onChangeText={setDisplayName} placeholder="e.g. Liana" colors={colors} />
              <Field label="INVITE CODE" icon="key" value={inviteCode} onChangeText={(v: string) => setInviteCode(v.toUpperCase())} placeholder="Household or personal invitation code" autoCapitalize="characters" colors={colors} />
              <Text style={[styles.label, { color: colors.mutedForeground }]}>PROFILE COLOR</Text>
              <ColorPicker value={color} onChange={setColor} colors={colors} />
            </>
          ) : step === 1 ? (
            <>
              <Field label="YOUR DISPLAY NAME" icon="user" value={displayName} onChangeText={setDisplayName} editable={!householdId || (additionalHousehold && !createdAdditionalHouseholdId)} placeholder="e.g. Liana" colors={colors} />
              <Field label="HOUSEHOLD NAME" icon="home" value={householdName} onChangeText={setHouseholdName} editable={!householdId || (additionalHousehold && !createdAdditionalHouseholdId)} placeholder="e.g. The Maple House" colors={colors} />
              <Text style={[styles.label, { color: colors.mutedForeground }]}>PROFILE COLOR</Text>
              <ColorPicker value={color} onChange={setColor} colors={colors} />
              <Text style={[styles.label, { color: colors.mutedForeground, marginTop: 14 }]}>HOUSEHOLD TIMEZONE</Text>
              <Text style={{ fontFamily: "Inter_400Regular", color: colors.mutedForeground, fontSize: 13, marginBottom: 8 }}>
                We detected {timezone}. Everyone in this household will share this timezone for due dates and overdue chores.
              </Text>
              <View style={styles.timezoneRow}>
                {TIMEZONE_PRESETS.map((option) => (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: timezone === option.value }}
                    onPress={() => setTimezone(option.value)}
                    disabled={!(!householdId || (additionalHousehold && !createdAdditionalHouseholdId))}
                    style={[
                      styles.timezoneChip,
                      setupChipColors(colors, timezone === option.value),
                    ]}
                  >
                    <Text accessibilityRole="text" style={[styles.timezoneChipText, { color: colors.foreground }]}>
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : step === 2 ? (
            <HomeTypeChoices value={housingType} onChange={setHousingType} disabled={loading} />
          ) : step === 3 ? (
            <View style={styles.essentialsDecision}>
              <View style={[styles.decisionIllustration, { backgroundColor: colors.primary + "12" }]}>
                <Feather name="shopping-bag" size={30} color={colors.primary} />
              </View>
              <Text style={[styles.decisionTitle, { color: colors.foreground }]}>
                Need a hand setting up?
              </Text>
              <Text style={[styles.decisionBody, { color: colors.mutedForeground }]}>
                Browse a practical checklist and save only what your Sweet needs. Nothing is added unless you choose it.
              </Text>
              <Pressable
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel="Browse Sweet Essentials"
                onPress={() => {
                  if (navigationPendingRef.current) return;
                  navigationPendingRef.current = true;
                  router.push(`/planning?type=home-checklist&setup=household&housingType=${housingType}` as never);
                }}
                style={[styles.decisionButton, { backgroundColor: colors.action, opacity: loading ? 0.65 : 1 }]}
              >
                <Feather name="shopping-bag" size={18} color={colors.actionForeground} />
                <Text style={[styles.decisionPrimaryText, { color: colors.actionForeground }]}>Browse Sweet Essentials</Text>
              </Pressable>
              <Pressable
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel="Skip Sweet Essentials for now"
                onPress={() => void goToStep("items", "essentials", "skipped")}
                style={[styles.decisionButton, { borderColor: colors.border, borderWidth: 1, opacity: loading ? 0.65 : 1 }]}
              >
                <Feather name="arrow-right" size={18} color={colors.primary} />
                <Text style={[styles.decisionSecondaryText, { color: colors.foreground }]}>
                  Skip for now
                </Text>
              </Pressable>
            </View>
          ) : step === 4 ? (
            <View style={styles.itemSections}>
              <Text accessibilityRole="header" style={[styles.itemSectionTitle, { color: colors.foreground }]}>Home type</Text>
              <HomeTypeChoices value={housingType} onChange={setHousingType} disabled={loading} />
              <Text accessibilityRole="header" style={[styles.itemSectionTitle, { color: colors.foreground, marginTop: 16 }]}>Include in your chore suggestions</Text>
              {ITEM_SECTIONS.map((section) => (
                <View key={section.key} style={[styles.itemSection, { borderColor: colors.border }]}>
                  <View style={styles.itemSectionHeader}>
                    <View style={styles.itemSectionIcon}>
                      <Feather name={section.icon} size={20} color={colors.mutedForeground} />
                    </View>
                    <Text accessibilityRole="header" style={[styles.itemSectionTitle, { color: colors.foreground }]}>{section.title}</Text>
                  </View>
                  {section.key === "bathroom" ? (
                    <View style={styles.chips}>
                      {[1, 2, 3].map((count) => (
                        <Chip
                          key={count}
                          label={`${count} ${count === 1 ? "bathroom" : "bathrooms"}`}
                          selected={bathroomCount === count}
                          onPress={() => setBathroomCount(count)}
                          colors={colors}
                        />
                      ))}
                    </View>
                  ) : null}
                  {section.key === "bathroom" && bathroomCount > 1 ? (
                    <View style={styles.bathroomSharing}>
                      <Text accessibilityRole="header" style={[styles.selectionTitle, { color: colors.foreground }]}>Who shares each bathroom?</Text>
                      <Text style={[styles.selectionSub, { color: colors.mutedForeground }]}>Does everyone use all the bathrooms? Cleaning automatically rotates among the people who use each one.</Text>
                      <View style={styles.chips}>
                        <Chip label="Everyone uses all bathrooms" selected={!differentBathroomUsers} onPress={() => setDifferentBathroomUsers(false)} colors={colors} />
                        <Chip label="Different people use different bathrooms" selected={differentBathroomUsers} onPress={() => {
                          if (!differentBathroomUsers && !Object.values(bathroomUsers).some(Array.isArray)) {
                            setBathroomUsers(Object.fromEntries(Array.from({ length: bathroomCount }, (_, i) => [`bathroom-${i + 1}`, []])));
                          }
                          setDifferentBathroomUsers(true);
                        }} colors={colors} />
                      </View>
                      {differentBathroomUsers ? Array.from({ length: bathroomCount }, (_, index) => {
                        const room = `bathroom-${index + 1}`;
                        const selected = bathroomUsers[room];
                        return <View key={room} style={[styles.bathroomGroup, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                          <Text accessibilityRole="header" style={[styles.customChoreText, { color: colors.foreground }]}>Bathroom {index + 1}</Text>
                          <TextInput accessibilityLabel={`Bathroom ${index + 1} name`} placeholder="Optional name, e.g. Upstairs" placeholderTextColor={colors.mutedForeground} value={bathroomNames[room] ?? ""} maxLength={60} onChangeText={name => setBathroomNames(current => ({ ...current, [room]: name }))} style={[styles.bathroomName, { color: colors.foreground, borderColor: colors.border }]} />
                          <HomeInventoryChoice label={`Everyone uses Bathroom ${index + 1}`} selected={selected == null} disabled={loading} onPress={() => setBathroomUsers(current => ({ ...current, [room]: null }))} />
                          {roommates.map(member => <HomeInventoryChoice key={member.id} label={member.name} selected={selected == null || selected.includes(member.id)} disabled={loading} onPress={() => {
                            const current = selected ?? roommates.map(person => person.id);
                            setBathroomUsers(users => ({ ...users, [room]: current.includes(member.id) ? current.filter(id => id !== member.id) : [...current, member.id] }));
                          }} />)}
                          <Text style={[styles.reviewMeta, { color: colors.mutedForeground }]}>You can select someone for more than one bathroom.</Text>
                        </View>;
                      }) : null}
                    </View>
                  ) : null}
                  {section.key === "bedroom" ? (
                    <View style={styles.chips}>
                      {[1, 2, 3].map((count) => (
                        <Chip
                          key={count}
                          label={`${count} ${count === 1 ? "bedroom" : "bedrooms"}`}
                          selected={bedroomCount === count}
                          onPress={() => setBedroomCount(count)}
                          colors={colors}
                        />
                      ))}
                    </View>
                  ) : null}
                  <View>
                    {[...section.items, ...(customItems[section.key] ?? [])].map((item) => {
                      const key = itemKey(section.key, item);
                      return <HomeInventoryChoice key={key} label={section.key === "kitchen" && item === "Mini fridge" ? "Fridge" : item} selected={items.includes(key)} onPress={() => toggle(key, items, setItems)} disabled={loading} />;
                    })}
                  </View>
                  <View style={[styles.customRow, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                    <TextInput
                      value={customItemDrafts[section.key] ?? ""}
                      onChangeText={(value) => setCustomItemDrafts((current) => ({ ...current, [section.key]: value }))}
                      onSubmitEditing={() => addCustomItem(section.key)}
                      placeholder={`Add an item to ${section.title}`}
                      placeholderTextColor={colors.mutedForeground}
                      style={[styles.input, { color: colors.foreground }]}
                    />
                    <Pressable onPress={() => addCustomItem(section.key)} style={[styles.addButton, { backgroundColor: colors.action }]}>
                      <Feather name="plus" color={colors.actionForeground} size={18} />
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <>
              {bathroomCount > 1 ? <View style={styles.bathroomSharing}>
                <Text accessibilityRole="header" style={[styles.selectionTitle, { color: colors.foreground }]}>Bathroom cleaning rotations</Text>
                {Array.from({ length: bathroomCount }, (_, index) => {
                  const room = `bathroom-${index + 1}`;
                  const users = selectedBathroomUsers[room];
                  const members = Array.isArray(users) ? roommates.filter(member => users.includes(member.id)) : roommates;
                  return <View key={room} style={[styles.bathroomGroup, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                    <Text style={[styles.customChoreText, { color: colors.foreground }]}>{bathroomNames[room]?.trim() || `Bathroom ${index + 1}`}</Text>
                    <Text style={[styles.selectionSub, { color: colors.mutedForeground }]}>{users == null ? "Everyone" : members.map(member => member.name).join(", ") || "Choose bathroom users"}</Text>
                    <Text style={[styles.reviewMeta, { color: colors.mutedForeground }]}>{members.length === 1 ? `${members[0].name} handles this bathroom’s chores.` : "Cleaning rotates among these Sweetmates."}</Text>
                  </View>;
                })}
                {resumeExistingHousehold ? <Text style={[styles.reviewMeta, { color: colors.mutedForeground }]}>New groups apply when your next Chore Chart is approved. Existing completed chores and manual assignments are preserved.</Text> : null}
              </View> : null}
              {setupChores.unsupportedItems.length ? (
                <Text style={[styles.reviewMeta, { color: colors.mutedForeground }]}>
                  {resumeExistingHousehold ? "Add a custom chore in Chore Chart for" : "Add a custom chore below for"}: {setupChores.unsupportedItems.join(", ")}.
                </Text>
              ) : null}
              <View style={styles.reviewList}>
                {generatedPlan.length ? generatedPlan.map((chore) => (
                  <View key={chore.sourceKey} style={[styles.reviewRow, { borderColor: colors.border }]}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.choreTitleRow}>
                        <Text style={[styles.customChoreText, { color: colors.foreground }]}>{chore.title}</Text>
                        <Pressable accessibilityRole="button" accessibilityLabel={`Rename ${chore.title}`} onPress={() => openRename({ kind: "generated", sourceKey: chore.sourceKey, title: chore.title })} style={styles.renameButton}>
                          <Feather name="edit-2" size={16} color={colors.mutedForeground} />
                        </Pressable>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Change recurrence for ${chore.title}`}
                        accessibilityHint="Opens chore frequency options"
                        style={{ minHeight: 44, justifyContent: "center" }}
                        onPress={() => {
                          setFrequencyTarget({ sourceKey: chore.sourceKey, title: chore.title });
                          setFrequencyDraft(chore.persistedRecurrence);
                          setShowCustomFrequency(["everyOtherDay", "everyThreeDays"].includes(chore.persistedRecurrence));
                        }}
                      >
                        <Text style={[styles.reviewMeta, { color: colors.primary }]}>
                          {CHORE_RECURRENCE_LABELS[chore.persistedRecurrence]}{LEADERBOARD_ENABLED ? ` · ${chore.points} points` : ""} · {chore.category} · Change frequency ▾
                        </Text>
                      </Pressable>
                    </View>
                    <Pressable
                      accessibilityLabel={`Remove ${chore.title}`}
                      onPress={() => setRemovedGeneratedKeys((current) => new Set([...current, chore.sourceKey]))}
                    >
                      <Feather name="x" size={18} color={colors.mutedForeground} />
                    </Pressable>
                  </View>
                )) : <Text style={[styles.reviewMeta, { color: colors.mutedForeground }]}>Select household features to create mapped chores.</Text>}
              </View>
              {!resumeExistingHousehold ? <>
              <Text style={[styles.label, { color: colors.mutedForeground, marginTop: 4 }]}>ADD A CUSTOM CHORE</Text>
              <Text style={[styles.optionSectionTitle, { color: colors.foreground }]}>Chore type</Text>
              <View style={styles.chips}>
                {(["kitchen", "bathroom", "cleaning", "laundry", "other"] as ChoreCategory[]).map((category) => (
                  <Chip key={category} label={`${category.charAt(0).toUpperCase()}${category.slice(1)}`} selected={customCategory === category} onPress={() => setCustomCategory(category)} colors={colors} />
                ))}
              </View>
              <Text style={[styles.optionSectionTitle, { color: colors.foreground }]}>Frequency</Text>
              <View style={styles.chips}>
                {(Object.keys(CHORE_RECURRENCE_LABELS) as PersistedRecurrence[]).map((recurrence) => (
                  <Chip key={recurrence} label={CHORE_RECURRENCE_LABELS[recurrence]} selected={customRecurrence === recurrence} onPress={() => setCustomRecurrence(recurrence)} colors={colors} />
                ))}
              </View>
              <View style={styles.optionSectionHeader}>
                <Text style={[styles.optionSectionTitle, { color: colors.foreground }]}>Difficulty</Text>
                <Text style={[styles.optionSectionNote, { color: colors.mutedForeground }]}>This will be used to auto-allocate chores evenly among Sweetmates.</Text>
              </View>
              <View style={styles.chips}>
                {([
                  { points: 5, label: "Very easy" },
                  { points: 10, label: "Easy" },
                  { points: 15, label: "Moderate" },
                  { points: 25, label: "Hard" },
                  { points: 30, label: "Very hard" },
                ]).map(({ points, label }) => (
                  <Chip key={points} label={LEADERBOARD_ENABLED ? `${points} pts` : label} selected={customPoints === points} onPress={() => setCustomPoints(points)} colors={colors} />
                ))}
              </View>
              <View style={[styles.customRow, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                <TextInput value={customChore} maxLength={120} onChangeText={setCustomChore} onSubmitEditing={addCustomChore} placeholder="e.g. Water the plants" placeholderTextColor={colors.mutedForeground} style={[styles.input, { color: colors.foreground }]} />
                <Pressable onPress={addCustomChore} style={[styles.addButton, { backgroundColor: colors.action }]}><Feather name="plus" color={colors.actionForeground} size={18} /></Pressable>
              </View>
              {chores.map((chore) => (
                <View key={chore} style={styles.customChore}>
                  <Feather name="check-circle" size={16} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.choreTitleRow}>
                      <Text style={[styles.customChoreText, { color: colors.foreground }]}>{chore}</Text>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Rename ${chore}`} onPress={() => openRename({ kind: "custom", title: chore })} style={styles.renameButton}>
                        <Feather name="edit-2" size={16} color={colors.mutedForeground} />
                      </Pressable>
                    </View>
                    <Text style={[styles.reviewMeta, { color: colors.mutedForeground }]}>
                      {CHORE_RECURRENCE_LABELS[customChoreSettings[chore]?.recurrence ?? "weekly"]}{LEADERBOARD_ENABLED ? ` · ${customChoreSettings[chore]?.points ?? 15} points` : ""} · {customChoreSettings[chore]?.category ?? "other"}
                    </Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${chore}`} onPress={() => setChores(chores.filter((item) => item !== chore))} style={styles.renameButton}>
                    <Feather name="x" size={16} color={colors.mutedForeground} />
                  </Pressable>
                </View>
              ))}
              </> : null}
            </>
          )}

          {error && <View style={[styles.error, { backgroundColor: colors.destructive + "12" }]}><Feather name="alert-circle" size={15} color={colors.destructive} /><Text style={[styles.errorText, { color: colors.destructive }]}>{error}</Text></View>}
          <View style={styles.actions}>
            {mode === "create" && step > (resumeExistingHousehold ? 2 : 1) && <Pressable onPress={() => {
              const previous = step === 2 ? "details" : step === 3 ? "home" : step === 4 ? (resumeExistingHousehold ? "home" : "essentials") : "items";
              void goToStep(previous);
              setError(null);
            }} style={[styles.back, { borderColor: colors.border }]}><Feather name="arrow-left" size={18} color={colors.primary} /><Text style={[styles.backText, { color: colors.foreground }]}>Back</Text></Pressable>}
            {resumeExistingHousehold && step === 5 ? (
              <View style={{ flex: 1, gap: 10 }}>
                <GlassButton style={{ borderRadius: 12 }} disabled={loading} onPress={() => void submitCreate("chore-chart")} accessibilityLabel="Set up chore chart now">
                  <Text style={[styles.backText, { color: colors.actionForeground, flexShrink: 1, textAlign: "center" }]}>Set up chore chart now</Text>
                </GlassButton>
                <Pressable accessibilityRole="button" disabled={loading} onPress={() => void submitCreate("app")} accessibilityLabel="Skip and do later" style={{ minHeight: 44, alignSelf: "flex-end", alignItems: "flex-end", justifyContent: "flex-start", paddingTop: 4, marginTop: -8, opacity: loading ? 0.5 : 1 }}>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: colors.mutedForeground, textDecorationLine: "underline", textAlign: "right" }}>Skip and do later</Text>
                </Pressable>
              </View>
            ) : (step !== 3 || mode === "join") ? (
              <Pressable disabled={loading} onPress={mode === "join" ? submitJoin : step === 5 ? () => void submitCreate() : next} style={[styles.primary, { backgroundColor: colors.action, opacity: loading ? .65 : 1 }]}>
                {loading ? <ActivityIndicator color={colors.actionForeground} /> : <><Text style={[styles.primaryText, { color: colors.actionForeground }]}>{mode === "join" ? "Join household" : resumeExistingHousehold && step === 5 ? "Save household setup" : step === 4 ? "Use these details" : "Continue"}</Text><Feather name="arrow-right" size={17} color={colors.actionForeground} /></>}
              </Pressable>
            ) : null}
          </View>
        </View>
        {!resumeExistingHousehold && !additionalHousehold && <Pressable
          onPress={async () => {
            try {
              const { error: signOutError } = await signOutWithPushCleanup();
              if (signOutError) {
                reportSupabaseError("sign out from household setup", signOutError);
                setError(signOutError.message);
              }
            } catch (signOutError) {
              reportRuntimeError("sign out from household setup", signOutError);
              setError("We couldn't sign you out. Please try again.");
            }
          }}
          style={styles.signOut}
        ><Text style={[styles.signOutText, { color: colors.mutedForeground }]}>Signed in with the wrong account? Sign out</Text></Pressable>}
      </ScrollView>
      <Modal visible={renameTarget !== null} transparent animationType={reduceMotion ? "none" : "fade"} onRequestClose={closeRename}>
        <KeyboardAvoidingView behavior={KEYBOARD_BEHAVIOR} style={[styles.frequencyOverlay, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
          <GlassModalBackdrop onPress={closeRename} accessibilityLabel="Cancel chore rename" />
          <GlassModalSurface style={styles.frequencySheet}>
            <View style={styles.frequencyHeader}>
              <Text accessibilityRole="header" style={[styles.frequencyTitle, { color: colors.foreground }]}>Rename chore</Text>
              <GlassButton tone="neutral" accessibilityLabel="Close chore name editor" onPress={closeRename} style={{ width: 44 }}>
                <Feather name="x" size={20} color={colors.foreground} />
              </GlassButton>
            </View>
            <TextInput
              accessibilityLabel="Chore name"
              value={renameDraft}
              onChangeText={(value) => { setRenameDraft(value); setRenameError(null); }}
              maxLength={120} autoFocus selectTextOnFocus returnKeyType="done" onSubmitEditing={saveRename}
              style={[styles.renameInput, { color: colors.foreground, backgroundColor: colors.muted, borderColor: colors.border }]}
            />
            {renameError && <Text accessibilityRole="alert" style={[styles.reviewMeta, { color: colors.destructive, marginBottom: 12 }]}>{renameError}</Text>}
            <View style={{ flexDirection: "row", gap: 12 }}>
              <GlassButton tone="neutral" onPress={closeRename} style={{ flex: 1, borderRadius: 12 }}><Text style={[styles.frequencyOption, { color: colors.foreground }]}>Cancel</Text></GlassButton>
              <GlassButton onPress={saveRename} disabled={!renameDraft.trim()} accessibilityLabel="Save chore name" style={{ flex: 1, borderRadius: 12 }}><Text style={[styles.frequencyOption, { color: colors.actionForeground }]}>Save</Text></GlassButton>
            </View>
          </GlassModalSurface>
        </KeyboardAvoidingView>
      </Modal>
      <Modal visible={frequencyTarget !== null} transparent animationType="fade" onRequestClose={() => setFrequencyTarget(null)}>
        <View style={[styles.frequencyOverlay, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
          <GlassModalBackdrop onPress={() => setFrequencyTarget(null)} accessibilityLabel="Cancel frequency changes" />
          <GlassModalSurface style={styles.frequencySheet}>
            <View style={styles.frequencyHeader}>
              <Text accessibilityRole="header" style={[styles.frequencyTitle, { color: colors.foreground }]}>Chore frequency</Text>
              <GlassButton tone="neutral" accessibilityLabel="Close frequency picker" onPress={() => setFrequencyTarget(null)} style={{ width: 44 }}>
                <Feather name="x" size={20} color={colors.foreground} />
              </GlassButton>
            </View>
            <Text style={[styles.reviewMeta, { color: colors.mutedForeground }]}>{frequencyTarget?.title}</Text>
            <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 8, paddingVertical: 16 }}>
              {(["daily", "weekly", "biweekly", "monthly"] as PersistedRecurrence[]).map((frequency) => (
                <GlassButton key={frequency} tone="neutral" accessibilityRole="radio" accessibilityState={{ checked: !showCustomFrequency && frequencyDraft === frequency }}
                aria-checked={!showCustomFrequency && frequencyDraft === frequency} onPress={() => { setFrequencyDraft(frequency); setShowCustomFrequency(false); }}>
                  <Text style={[styles.frequencyOption, { color: colors.foreground }]}>{CHORE_RECURRENCE_LABELS[frequency]}</Text>
                  {!showCustomFrequency && frequencyDraft === frequency ? <Feather name="check" size={18} color={colors.primary} /> : null}
                </GlassButton>
              ))}
              <GlassButton tone="neutral" accessibilityRole="radio" accessibilityState={{ checked: showCustomFrequency }}
              aria-checked={showCustomFrequency} onPress={() => { setShowCustomFrequency(true); if (!["everyOtherDay", "everyThreeDays"].includes(frequencyDraft)) setFrequencyDraft("everyOtherDay"); }}>
                <Text style={[styles.frequencyOption, { color: colors.foreground }]}>Custom…</Text>
                <Feather name={showCustomFrequency ? "check" : "chevron-down"} size={18} color={colors.primary} />
              </GlassButton>
              {showCustomFrequency ? <View style={{ gap: 8, paddingTop: 8 }}>
                <Text style={[styles.reviewMeta, { color: colors.mutedForeground }]}>Choose a supported custom interval.</Text>
                {(["everyOtherDay", "everyThreeDays"] as PersistedRecurrence[]).map((frequency) => (
                  <GlassButton key={frequency} tone="neutral" accessibilityRole="radio" accessibilityState={{ checked: frequencyDraft === frequency }}
                  aria-checked={frequencyDraft === frequency} onPress={() => setFrequencyDraft(frequency)}>
                    <Text style={[styles.frequencyOption, { color: colors.foreground }]}>{CHORE_RECURRENCE_LABELS[frequency]}</Text>
                    {frequencyDraft === frequency ? <Feather name="check" size={18} color={colors.primary} /> : null}
                  </GlassButton>
                ))}
              </View> : null}
            </ScrollView>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <GlassButton tone="neutral" onPress={() => setFrequencyTarget(null)} style={{ flex: 1 }}><Text style={[styles.frequencyOption, { color: colors.foreground }]}>Cancel</Text></GlassButton>
              <GlassButton onPress={() => {
                if (!frequencyTarget) return;
                setRecurrenceOverrides((current) => ({ ...current, [frequencyTarget.sourceKey]: frequencyDraft }));
                setFrequencyTarget(null);
              }} style={{ flex: 1 }}><Text style={[styles.frequencyOption, { color: colors.actionForeground }]}>Save frequency</Text></GlassButton>
            </View>
          </GlassModalSurface>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

function Progress({ step, colors, recovery = false }: any) {
  const stages = recovery
    ? [{ step: 1, label: "Details" }, { step: 2, label: "Home" }, { step: 4, label: "Items" }, { step: 5, label: "Review" }]
    : [{ step: 1, label: "Details" }, { step: 2, label: "Home" }, { step: 3, label: "Essentials" }, { step: 4, label: "Items" }, { step: 5, label: "Review" }];
  const current = stages.filter((stage) => stage.step <= step).length;
  return (
    <View style={styles.progressWrap}>
      <View style={styles.progressLabels}>
        <Text style={[styles.progressText, { color: colors.foreground }]}>Household setup</Text>
        <Text style={[styles.progressCount, { color: colors.mutedForeground }]}>{current}/{stages.length}</Text>
      </View>
      <View style={[styles.progressTrack, { backgroundColor: colors.muted }]}>
        <View style={[styles.progressFill, { backgroundColor: colors.primary, width: `${current / stages.length * 100}%` }]} />
      </View>
      <View style={styles.progressDots}>
        {stages.map((stage) => (
          <Text key={stage.label} style={[styles.progressDotLabel, { flex: 1, color: stage.step <= step ? colors.primary : colors.mutedForeground }]}>{stage.label}</Text>
        ))}
      </View>
    </View>
  );
}

function Field({ label, icon, colors, ...props }: any) { return <View><Text style={[styles.label, { color: colors.mutedForeground }]}>{label}</Text><View style={[styles.inputWrap, { backgroundColor: colors.muted, borderColor: colors.border }]}><Feather name={icon} size={16} color={colors.mutedForeground} /><TextInput {...props} placeholderTextColor={colors.mutedForeground} style={[styles.input, { color: colors.foreground }]} /></View></View>; }
function ColorPicker({ value, onChange, colors }: any) { return <View style={styles.swatches}>{COLORS.map((item) => <Pressable key={item} onPress={() => onChange(item)} style={[styles.swatch, { backgroundColor: item }, value === item && { borderColor: colors.foreground, borderWidth: 3 }]}>{value === item && <Feather name="check" size={16} color={colors.actionForeground} />}</Pressable>)}</View>; }
function SelectionCard({ title, subtitle, icon, selected, onPress, colors }: any) { return <Pressable onPress={onPress} style={[styles.selectionCard, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primary + "10" : colors.card }]}><View style={[styles.selectionIcon, { backgroundColor: selected ? colors.action : colors.muted }]}><Feather name={icon} size={20} color={selected ? colors.actionForeground : colors.mutedForeground} /></View><View style={{ flex: 1 }}><Text style={[styles.selectionTitle, { color: selected ? colors.primary : colors.foreground }]}>{title}</Text><Text style={[styles.selectionSub, { color: colors.mutedForeground }]}>{subtitle}</Text></View><Feather name={selected ? "check-circle" : "circle"} size={21} color={selected ? colors.primary : colors.border} /></Pressable>; }
function Chip({ label, selected, onPress, colors }: any) { return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, setupChipColors(colors, selected)]}><Feather name={selected ? "check" : "plus"} size={14} color={colors.foreground} /><Text style={[styles.chipText, { color: selected ? colors.primary : colors.foreground }]}>{label}</Text></Pressable>; }

const styles = StyleSheet.create({
  choreTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  renameButton: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  renameInput: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, marginVertical: 16, fontFamily: "Inter_500Medium", fontSize: 16 },
  frequencyOverlay: { flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 20 },
  frequencySheet: { width: "100%", maxWidth: 440, maxHeight: "100%", borderRadius: 24, padding: 20 },
  frequencyHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  frequencyTitle: { flex: 1, fontFamily: "Inter_700Bold", fontSize: 21 },
  frequencyOption: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  root: { flex: 1 }, scroll: { paddingHorizontal: 22 }, brand: { alignItems: "center", marginBottom: 12 }, eyebrow: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 12, letterSpacing: 1.5, textAlign: "center" }, title: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 32, lineHeight: 36, textAlign: "center", marginTop: 5 }, subtitle: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 16, lineHeight: 21, textAlign: "center", marginTop: 8, marginBottom: 20 },
  homeTypeSpacing: { marginTop: 28, marginBottom: 12 },
  setupTopRow: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 8 },
  cancelSetupButton: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  cancelSetupText: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 14 },
  progressWrap: { marginBottom: 16 }, progressLabels: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }, progressText: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 14 }, progressCount: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 13 }, progressTrack: { height: 7, borderRadius: 4, overflow: "hidden" }, progressFill: { height: "100%", borderRadius: 4 }, progressDots: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 }, progressDotLabel: { textAlign: "center", fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 10 },
  segment: { borderRadius: 16, padding: 4, flexDirection: "row", marginBottom: 14 }, segmentButton: { flex: 1, height: 48, borderRadius: 13, borderWidth: 1, borderColor: "transparent", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }, segmentText: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 15 },
  card: { borderWidth: 1, borderRadius: 22, padding: 18, gap: 16 }, label: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 12, letterSpacing: 1, marginBottom: 7 }, inputWrap: { height: 52, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10 }, input: { flex: 1, fontFamily: "Inter_500Medium", includeFontPadding: false, fontSize: 16 },
  swatches: { flexDirection: "row", justifyContent: "space-between" },
  timezoneRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  timezoneChip: { ...setupChipShape },
  timezoneChipText: { ...setupChipText }, swatch: { width: 39, height: 39, borderRadius: 20, alignItems: "center", justifyContent: "center", borderColor: "transparent" }, optionList: { gap: 10 }, selectionCard: { borderWidth: 1.5, borderRadius: 16, padding: 14, flexDirection: "row", alignItems: "center", gap: 12 }, selectionIcon: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center" }, selectionTitle: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 18 }, selectionSub: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 14, lineHeight: 18, marginTop: 2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 9 }, chip: { ...setupChipShape }, chipText: { ...setupChipText }, customRow: { height: 52, borderWidth: 1, borderRadius: 14, paddingLeft: 14, paddingRight: 6, flexDirection: "row", alignItems: "center" }, addButton: { width: 40, height: 40, borderRadius: 11, alignItems: "center", justifyContent: "center" }, customChore: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 5 }, customChoreText: { flex: 1, fontFamily: "Inter_500Medium", includeFontPadding: false, fontSize: 15 },
  optionSectionHeader: { gap: 4 }, optionSectionTitle: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 15 }, optionSectionNote: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 13, lineHeight: 18 },
  bathroomSharing: { gap: 12, marginVertical: 12 },
  bathroomGroup: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
  bathroomName: { minHeight: 44, borderBottomWidth: 1, fontFamily: "Inter_500Medium", fontSize: 15 },
  itemSections: { gap: 14 }, itemSection: { borderBottomWidth: 1, paddingBottom: 14, gap: 12 }, itemSectionHeader: { flexDirection: "row", alignItems: "center", gap: 9 }, itemSectionIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" }, itemSectionTitle: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 20 },
  reviewList: { gap: 8 },
  reviewRow: { minHeight: 58, borderWidth: 1, borderRadius: 13, padding: 11, flexDirection: "row", alignItems: "center", gap: 8 },
  reviewMeta: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 12, marginTop: 3 },
  essentialsDecision: { alignItems: "center", gap: 12, paddingVertical: 8 },
  decisionIllustration: { width: 64, height: 64, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  decisionTitle: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 21, textAlign: "center" },
  decisionBody: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 14, lineHeight: 20, textAlign: "center", marginBottom: 4 },
  decisionButton: { width: "100%", minHeight: 54, borderRadius: 15, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 9, paddingHorizontal: 14 },
  decisionPrimaryText: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 16 },
  decisionSecondaryText: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 16 },
  error: { padding: 12, borderRadius: 12, flexDirection: "row", gap: 8 }, errorText: { flex: 1, fontFamily: "Inter_500Medium", includeFontPadding: false, fontSize: 14 }, actions: { flexDirection: "row", gap: 10 }, back: { height: 54, borderRadius: 15, borderWidth: 1, paddingHorizontal: 18, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 7 }, backText: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 16 }, primary: { flex: 1, height: 54, borderRadius: 15, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10 }, primaryText: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 17 }, signOut: { padding: 18, alignItems: "center" }, signOutText: { fontFamily: "Inter_500Medium", includeFontPadding: false, fontSize: 14 },
});
