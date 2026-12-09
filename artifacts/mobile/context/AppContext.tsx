import { removeCompletedOverdueAlerts } from "@/lib/alertInbox";
import { expensePairBalances, type NetObligation } from "@/lib/expenseNetting";
import { planChoreDay, validateChoreDays, type ChoreDayPreference, type ChoreDayOverride } from "@/lib/choreDayPlanning";
import { invitationDigest, joinedHousehold } from "@/lib/householdInvitations";
import { resumePendingReminderExports } from "@/lib/externalTasks";
import { saveFeedback, saveRequest } from "@/lib/saveFeedback";
import { fetchAllRows, fetchAllRowsByIds } from "@/lib/pagination";
import { isTransientHouseholdReadError } from "@/lib/householdRefresh";
import { usePersonalSchedule } from "@/hooks/usePersonalSchedule";
import { useRandomTasks } from "@/hooks/useRandomTasks";
import type { RandomTask, RandomTaskInput } from "@/lib/randomTasks";
import { chartRestartAlerts, mergeChartRestartAlerts, type ChartRestartNotification } from "@/lib/chartRestartAlerts";
import { deleteAuthenticatedAccount, clearDeletedAccountStorage } from "@/lib/accountDeletion";
import { useChoreLifecycleNow } from "@/hooks/useChoreLifecycleNow";
import { choreDefinitionId, definitionFromChore, sameChore } from "@/lib/choreIdentity";
import { activeChores } from "@/lib/choreLifecycle";
import { setShoppingCompletion } from "@/lib/shoppingCompletion";
import AsyncStorage from "@/lib/householdStorage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { AppState, InteractionManager, Platform } from "react-native";

import { supabase, pendingOperations } from "@/lib/supabase";
import {
  type AppearanceMode,
  type ColorScheme,
} from "@/constants/themeTokens";
import type { ItemCategory } from "@/constants/itemDifficulty";
import type { Difficulty } from "@/lib/itemDifficulty";
import { reportSupabaseError, reportRuntimeError } from "@/lib/runtimeDiagnostics";
import { markVisibleAlertsRead } from "@/lib/alertReadState";
import { findAssignedLoadDeviations } from "@/lib/chartLoadBalance";
import { analyticsCountBucket, deleteLocalAnalyticsIdentity, prepareItemNameAnalytics, track } from "@/lib/analytics";
import {
  ESSENTIAL_CATALOG,
  migrateEssentialRecord,
} from "@/constants/essentialCatalog";
import {
  transferEssentialsToShopping,
  type EssentialShoppingTransferResult,
} from "@/lib/essentialShopping";
import {
  advanceScheduledDate,
} from "@/lib/choreSchedule";
import {
  choreLocalDateKey,
  isChoreOverdue,
  choreScheduledDate,
  deleteRecurringChore,
  materializeRecurringOccurrences,
  recurringOccurrenceId,
} from "@/lib/choreOccurrences";
import { choreCompletionTransition } from "@/lib/choreCompletion";
import { isActiveSweetMember, resolveChorePermissions } from "@/lib/chorePermissions";
import { logChorePermissionCheck } from "@/lib/choreDiagnostics";
import { useExpenseSync } from "@/hooks/useExpenseSync";
import { normalizeExpenseDate } from "@/lib/expenseDate";
import { summarizeMemberIous } from "@/lib/iouSummary";
import type { ExpenseSyncStatus } from "@/hooks/useExpenseSync";
import { allExpenseSharesPaid, expensePaidCents, expenseRemainingCents, expenseOutstandingCents, canonicalExpense, canEditExpense as mayEditExpense, canManageExpense as mayManageExpense, expenseFinancialSignature, hasExpensePayments } from "@/lib/expensePolicy";
import { saveBorrowRecord } from "@/lib/borrowPersistence";
import { useNormalizedCollection } from "@/hooks/useNormalizedCollection";
import { useVersionedCustomTasks, type CustomTaskSyncMeta } from "@/hooks/useVersionedCustomTasks";
import {
  compareShoppingListRows,
  withShoppingOrder,
  rowToShoppingItem,
  rowToShoppingList,
  shoppingItemToRow,
  shoppingListToRow,
  type ShoppingItemRow,
  type ShoppingListRow,
} from "@/lib/shoppingRow";
import { rowToSharedBorrow, sharedBorrowToRow, type SharedBorrowRow } from "@/lib/sharedBorrowRow";
import { sharedSnapshotFingerprint, withoutNormalizedCollections } from "@/lib/householdStatePayload";
import { choreToRow, rowToChore, type ChoreRow } from "@/lib/choreRow";
import { applyChoreRowEvent, mergeChoreSnapshot, planChoreSync, sameChoreWrite } from "@/lib/choreSync";
import { removeMappedReminderIfPresent } from "@/lib/externalTasks";
import { choreNow } from "@/lib/choreClock";
import { householdDateKey, householdDueDate } from "@/lib/choreTimezone";
import { materializeApprovedChart } from "@/lib/choreChart";
import { recurringChoreClaims } from "@/lib/recurringChoreClaims";
import type {
  ExpenseSplitMode,
  StoredExpenseAllocation,
} from "@/lib/money";
import { changeHiddenTab, type AppTabId } from "@/lib/tabVisibility";
import {
  resolveDisplayPreferenceDefaults,
  USER_PREFERENCES_VERSION,
} from "@/lib/userPreferenceDefaults";
import {
  canManageBorrowItem,
  hasValidBorrowParticipants,
  OTHER_BORROW_OWNER,
  isBorrowReturnOwner,
} from "@/lib/borrowValidation";
import {
  assignmentsFromRows,
  migrateEssentialAssignments,
  setSelfAssignment,
  type EssentialAssignments,
} from "@/lib/essentialAssignments";
import {
  shortlistFromRows,
  removedShortlistRows,
  shortlistSelectionRows,
  type EssentialShortlist,
} from "@/lib/essentialShortlist";
import {
  HOUSEHOLD_SETUP_VERSION,
  normalizeHouseholdSetupStep,
  type HouseholdSetupStep,
} from "@/lib/householdSetup";

// Legacy wire values are retained for saved household compatibility. "home"
// means Available and "away" means Do not disturb; neither represents location.
export type RoommateStatus = "home" | "away" | "asleep" | "unknown";
export type LeaderboardPeriod = "weekly" | "alltime";

export type ChoreCategory =
  | "cleaning"
  | "kitchen"
  | "bathroom"
  | "laundry"
  | "outdoor"
  | "other";

export type AssignmentMode =
  | "specific-person"
  | "round-robin"
  | "unassigned";
export type ChoreRecurrence = "daily" | "everyOtherDay" | "everyThreeDays" | "weekly" | "biweekly" | "monthly";
export type RecurringChoreDeleteScope = "occurrence" | "future" | "series";

export interface Roommate {
  id: string;
  name: string;
  color: string;
  role?: "owner" | "member";
  points: number;
  weeklyPoints: number;
  avatarUri?: string;
}

export interface SweetMembership {
  id: string;
  sweetId: string;
  userId: string;
  name: string;
  role: "owner" | "member";
  status: "active" | "invited" | "left" | "removed";
  joinedAt: string;
  memberCount?: number;
  inviteCode?: string;
  invitationsEnabled?: boolean;
  timezone?: string;
}

export interface Chore {
  /** Display-only planning metadata; occurrence identity stays on scheduledDate. */
  plannedDate?: string;
  weeklyWindowStart?: string;
  weeklyWindowEnd?: string;
  choreDefinitionId?: string;
  choreDefinition?: import("../lib/choreIdentity").ChoreDefinition;
  skippedAt?: string;
  skippedReason?: "outstanding" | "schedule-replaced";
  id: string;
  householdId?: string;
  title: string;
  description?: string;
  creatorId?: string;
  assignedTo: string;
  assignmentMode?: AssignmentMode;
  roundRobinParticipantIds?: string[];
  roundRobinAllMembers?: boolean;
  roundRobinCursor?: number;
  excludedParticipantIds?: string[];
  dueDate: string;
  initialDueDate?: string;
  nextDueDate?: string;
  /** Stable calendar identity; unlike dueDate it does not change across device timezones. */
  scheduledDate?: string;
  initialScheduledDate?: string;
  monthlyAnchorDay?: number;
  excludedOccurrenceDates?: string[];
  /** Earliest date for which an unmaterialized recurrence may still be generated. */
  materializationStartsOn?: string;
  recurrenceEndsOn?: string;
  completed: boolean;
  completionRevision?: number;
  completedAt?: string;
  completedByUserId?: string;
  points: number;
  category: ChoreCategory;
  recurring?: ChoreRecurrence;
  recurrenceSeriesId?: string;
  occurrenceIndex?: number;
  nextOccurrenceId?: string;
  sourceKey?: string;
  timeOfDay?: "morning" | "night" | "any";
  assignmentLocked?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type ExpenseCategory =
  | "groceries"
  | "utilities"
  | "rent"
  | "entertainment"
  | "other";

export type RecurringInterval = "daily" | "monthly" | "custom";

export interface ExpenseRepayment {
  settlementId?: string;
  offsetCents?: number;
  recordedBy?: string;
  id: string;
  actorId: string;
  amountCents: number;
  date?: string;
  recordedAt: string;
  reversedAt?: string;
  reversedBy?: string;
  legacy?: boolean;
}
export interface ExpenseActivity {
  id: string;
  expenseId: string;
  actorId: string | null;
  action: string;
  summary: string;
  createdAt: string;
  amountCents?: number;
  paymentId?: string;
}
export interface RecoveredExpenseDraft {
  operationId: string;
  action: "create" | "update";
  expenseId: string;
  expense: Expense;
  warning?: string;
}
export interface Expense {
  guestPeople?: Record<string, string>;
  id: string;
  title: string;
  amount: number;
  amountCents?: number;
  paidBy: string;
  sharedWith: string[];
  splits: Record<string, number>; // person id → amount they owe payer
  splitMode?: ExpenseSplitMode;
  allocations?: StoredExpenseAllocation[];
  date: string;
  category: ExpenseCategory;
  settled: boolean;
  recurring?: RecurringInterval;
  recurringCustom?: string;
  paidBack?: Record<string, boolean>; // person id → true if they've paid back
  creatorId?: string;
  createdAt?: string;
  updatedAt?: string;
  resolvedAt?: string;
  shoppingSource?: ShoppingExpenseSource;
  notes?: string;
  version?: number;
  manuallySettled?: boolean;
  repaymentCents?: Record<string, number>;
  repayments?: ExpenseRepayment[];
  financialHistory?: boolean;
  voidedAt?: string;
  voidedBy?: string;
}

export interface ShoppingExpenseSource {
  type: "shopping-item" | "shopping-list";
  householdId: string;
  shoppingListId: string;
  shoppingListName: string;
  shoppingItemIds: string[];
  shoppingItemName?: string;
  listTotalCents?: number;
  individuallyAllocatedCents?: number;
  individualAllocations?: Array<{
    itemId: string;
    itemName: string;
    expenseId: string;
    amountCents: number;
  }>;
}

export interface ShoppingList {
  id: string;
  name: string;
  assignedTo?: string;
  pinned?: boolean;
  /** Optional local calendar day (YYYY-MM-DD) for a planned shopping trip. */
  plannedDate?: string;
  /** Optional household wall-clock time (HH:MM) for the planned trip. */
  plannedTime?: string;
  sourceType?: "sweet_essentials";
  sourceCategoryId?: string;
  sourceCategoryName?: string;
  updatedAt?: string;
  /** Persisted ordering rank; the array remains in display order. */
  sortOrder?: number;
}

export interface ShoppingItem {
  sortOrder?: number;
  id: string;
  listId: string;
  name: string;
  quantity: string;
  addedBy: string;
  completed: boolean;
  // Optional per-item owners + price used when converting the list into an IOU.
  // If set, the roommates in `assignedTo` split `price` evenly for this item.
  // Legacy: earlier versions stored `assignedTo` as a plain string; readers
  // should coerce via `normalizeAssignees()` in shopping.tsx.
  assignedTo?: string[] | string;
  price?: number;
  convertedExpenseId?: string;
  /** Optional local calendar day (YYYY-MM-DD) by which the item is needed. */
  neededByDate?: string;
  /** Optional household wall-clock time (HH:MM) for this calendar item. */
  neededByTime?: string;
  /** Historical source marker retained for Shopping records created by older releases. */
  sourceEssentialItemId?: string;
  sourceType?: "sweet_essentials";
  sourceCategoryId?: string;
  updatedAt?: string;
}

interface ShoppingSyncMeta {
  listVersions: Record<string, string>;
  itemVersions: Record<string, string>;
  deletedLists: Record<string, string>;
  deletedItems: Record<string, string>;
}

// Pre-filled expense builder state — Shopping tab pushes one of these when the
// user turns a list into an IOU; the Expenses tab consumes it on next mount to
// pop the IOU builder pre-populated, then clears it.
export interface PendingIouDraft {
  title: string;
  category: ExpenseCategory;
  paidBy: string;
  totalAmount: string;
  participants: string[];
  splits: Record<string, string>;
  source?: ShoppingExpenseSource;
  notes?: string;
  date: string;
}

export interface BorrowItem {
  id: string;
  householdId?: string;
  creatorId?: string;
  ownerId?: string;
  visibility?: "shared" | "private";
  item: string;
  borrowedBy?: string;
  borrowedFrom: string;
  borrowerName?: string;
  ownerName?: string;
  externalOwnerName?: string;
  borrowedAt: string;
  dueDate: string;
  returned: boolean;
  returnedAt?: string;
  returnRequestedAt?: string;
  returnConfirmedBy?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

function normalizeSharedBorrowItems(value: unknown): BorrowItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is BorrowItem =>
      Boolean(
        entry &&
        typeof entry === "object" &&
        typeof (entry as Partial<BorrowItem>).id === "string" &&
        typeof (entry as Partial<BorrowItem>).item === "string" &&
        typeof (entry as Partial<BorrowItem>).borrowedFrom === "string",
      ),
    )
    .map((entry) => ({
      ...entry,
      ownerId: entry.ownerId ?? entry.creatorId,
      // Historical records predate this field and were household-shared.
      visibility: "shared",
    }));
}

export interface Nudge {
  id: string;
  toRoommateId: string;
  choreId: string;
  expenseId?: string;
  sentAt: string;
  seen: boolean;
  seenAt?: string;
  dismissedAt?: string;
}

export type ChoreAssignment = Record<string, string>;

export interface ChoreSlot {
  key: string;
  label: string;
  category?: ChoreCategory;
}

export interface ChoreChartData {
  slots?: ChoreSlot[];
  weeks: { week: number; assignments: ChoreAssignment }[];
  fairness_note?: string;
}

export type HousingType = "traditional" | "suite" | "apartment" | "other";

export interface HomeProfile {
  housingType: HousingType;
  items: string[];
  additionalChores: string[];
  roomCounts?: Partial<Record<ItemCategory, number>>;
  /** Missing/null means all current and future household members. */
  bathroomUsers?: Record<string, string[] | null>;
  bathroomNames?: Record<string, string>;
  removedGeneratedKeys?: string[];
  recurrenceOverrides?: Record<string, ChoreRecurrence>;
  generatedTaskOverrides?: Record<string, Partial<Pick<GeneratedTask, "title" | "difficulty">>>;
}

export interface GeneratedTask {
  id: string;
  itemCategory: ItemCategory;
  item: string;
  title: string;
  frequency: "daily" | "everyOtherDay" | "everyThreeDays" | "weekly" | "biweekly" | "monthly";
  timeOfDay: "morning" | "night" | "any";
  keepTogetherGroup?: string;
  /** A fixed bathroom user group; undefined means everyone. */
  eligibleMemberIds?: string[];
  difficulty: Difficulty;
}

export interface CustomTask {
  id: string;
  itemCategory?: ItemCategory;
  item: string;
  title: string;
  frequency: GeneratedTask["frequency"];
  timeOfDay: GeneratedTask["timeOfDay"];
  difficulty: Difficulty;
  keepTogetherGroup?: string;
}

export interface MemberPreference {
  id?: string;
  householdId: string;
  memberId: string;
  key: string;
  value: number;
}

export interface Assignment {
  memberId: string;
  taskIds: string[];
  totalLoad: number;
}

export interface MemberLoad {
  memberId: string;
  totalLoad: number;
}

export interface ProposedChart {
  id: string;
  householdId: string;
  createdBy: string;
  status: "pending" | "approved" | "cancelled";
  payload: {
    assignments: Assignment[];
    memberLoads?: MemberLoad[];
    generatedTasks?: GeneratedTask[];
    customTasks?: CustomTask[];
    version?: 2;
    existingLoads?: Record<string, number>;
    pinnedAssignments?: Record<string, string>;
    manualAssignmentTaskIds?: string[];
    excludedAssignments?: Record<string, string[]>;
    rotation?: "round-robin";
  };
  createdAt: string;
  appliedAt?: string | null;
}

export interface ChartApproval {
  id: string;
  proposedChartId: string;
  memberId: string;
  approved: boolean;
  approvedAt: string;
}

export interface AppAlert {
  id: string;
  type: "difficulty-imbalance" | "overdue-chore" | "expense" | "borrowing" | "membership" | "planner" | "nudge" | "general";
  title: string;
  message: string;
  createdAt: string;
  readAt?: string;
  relatedEntityId?: string;
  relatedEntityType?: string;
  deduplicationKey: string;
  recipientId?: string;
  severity: "info" | "attention" | "important";
}

export interface ItemDifficulty {
  id?: string;
  householdId: string;
  category: ItemCategory;
  item: string;
  difficulty: Difficulty;
}

interface AppContextType {
  choreChartApplying: boolean;
  choreChartConfigurationReady: boolean;
  retryChoreChartConfiguration: () => Promise<void>;
  itemDifficulties: ItemDifficulty[];
  setItemDifficulty: (category: ItemCategory, item: string, difficulty: Difficulty) => Promise<void>;
  resetItemDifficulties: () => Promise<void>;
  choreDayPreferences: ChoreDayPreference[];
  choreDayOverrides: ChoreDayOverride[];
  choreDayPlanningReady: boolean;
  refreshChoreDayPlanning: () => Promise<void>;
  saveChoreDays: (preferred: number[], avoid: number[]) => Promise<void>;
  moveChorePlannedDay: (choreId: string, day: string) => Promise<void>;
  memberPreferences: MemberPreference[];
  setMemberPreference: (key: string, value: number) => Promise<void>;
  currentProposedChart: ProposedChart | null;
  setCurrentProposedChart: (chart: ProposedChart | null) => Promise<void>;
  liveChart: Assignment[] | null;
  setLiveChart: (assignments: Assignment[] | null) => void;
  customTasks: CustomTask[];
  addCustomTask: (task: Omit<CustomTask, "id"> & { id?: string }) => string;
  deleteCustomTask: (id: string) => void;
  chartApprovals: ChartApproval[];
  proposeChart: (payload: ProposedChart["payload"]) => Promise<string>;
  submitChartReview: (payload: ProposedChart["payload"], expectedChartId: string | null, approveSelf: boolean) => Promise<string>;
  approveProposedChart: (chartId?: string) => Promise<void>;
  forceApproveProposedChart: (chartId?: string) => Promise<void>;
  restartChartProcess: () => Promise<void>;
  isHost: boolean;
  preferencesLoaded: boolean;
  preferencesOnboardingPending: boolean;
  finishPreferencesOnboarding: () => Promise<void>;
  householdSetupStep: HouseholdSetupStep | null;
  setHouseholdSetupStep: (step: HouseholdSetupStep | null) => Promise<void>;
  completeHouseholdSetup: (profile?: HomeProfile, options?: { preserveOnboarding?: boolean }) => Promise<void>;
  quickGuideOpen: boolean;
  quickGuideSource: "settings" | "onboarding";
  openQuickGuide: () => void;
  dismissQuickGuide: () => void;
  appAlerts: AppAlert[];
  personalSchedule: ReturnType<typeof usePersonalSchedule>;
  randomTasks: RandomTask[];
  randomTasksReady: boolean;
  randomTasksLoading: boolean;
  randomTasksError: string | null;
  randomTasksNow: number;
  createRandomTask: (input: RandomTaskInput) => Promise<void>;
  claimRandomTask: (taskId: string) => Promise<void>;
  refreshRandomTasks: () => Promise<unknown>;
  markAlertRead: (alertId: string) => void;
  markAllAlertsRead: () => void;
  householdComplete: boolean;
  setHouseholdComplete: (complete: boolean) => Promise<void>;
  householdSetupDataReady: boolean;
  colorScheme: ColorScheme;
  setColorScheme: (scheme: ColorScheme) => void;
  appearanceMode: AppearanceMode;
  setAppearanceMode: (mode: AppearanceMode) => void;
  pointsEnabled: boolean;
  setPointsEnabled: (enabled: boolean) => void;
  plantEnabled: boolean;
  setPlantEnabled: (enabled: boolean) => void;
  hiddenTabs: AppTabId[];
  setTabHidden: (tab: AppTabId, hidden: boolean) => boolean;
  roommateActivityEnabled: boolean;
  setRoommateActivityEnabled: (enabled: boolean) => void;
  leaderboardPeriod: LeaderboardPeriod;
  setLeaderboardPeriod: (period: LeaderboardPeriod) => void;
  householdId: string | null;
  memberships: SweetMembership[];
  activeSweetId: string | null;
  activeSweet: SweetMembership | null;
  householdTimezone: string;
  householdName: string | null;
  inviteCode: string | null;
  invitationsEnabled: boolean;
  householdLoading: boolean;
  householdError: string | null;
  membersLoading: boolean;
  currentMemberRole: "owner" | "member";
  refreshMembers: () => Promise<void>;
  refreshHousehold: () => void;
  createHousehold: (householdName: string, displayName: string, color: string, inviteCode: string, options?: { deferOnboarding?: boolean; timezone?: string }) => Promise<string>;
  joinHousehold: (inviteCode: string, displayName: string, color: string) => Promise<void>;
  switchSweet: (sweetId: string) => void;
  leaveSweet: (sweetId: string) => Promise<void>;
  deleteHousehold: () => Promise<void>;
  removeRoommate: (roommateId: string) => Promise<void>;
  deleteOwnAccount: () => Promise<void>;
  currentUserId: string;
  roommates: Roommate[];
  chores: Chore[];
  householdChoreSummary: {
    totalChores: number;
    completedChores: number;
  };
  expenses: Expense[];
  shoppingLists: ShoppingList[];
  shoppingItems: ShoppingItem[];
  borrowItems: BorrowItem[];
  nudges: Nudge[];
  nudgesReady: boolean;
  addChore: (chore: Omit<Chore, "id"> & { id?: string }) => string | null;
  updateChore: (id: string, updates: Partial<Omit<Chore, "id">>) => boolean;
  addChores: (chores: (Omit<Chore, "id"> & { id?: string })[]) => number;
  setChoreCompleted: (id: string, completed: boolean) => void;
  completeChore: (id: string) => void;
  pickUpChore: (choreId: string, completedById: string) => void;
  deleteChore: (id: string, scope?: RecurringChoreDeleteScope) => boolean;
  addExpense: (expense: Omit<Expense, "id">, draftId?: string) => Promise<string>;
  updateExpense: (id: string, updates: Partial<Omit<Expense, "id">>) => Promise<boolean>;
  settleExpense: (id: string) => Promise<boolean>;
  deleteExpense: (id: string) => Promise<boolean>;
  restoreExpense: (id: string) => Promise<boolean>;
  reopenExpense: (id: string) => Promise<boolean>;
  undoPersonPaid: (id: string, paymentId?: string) => Promise<boolean>;
  expenseSync: ExpenseSyncStatus;
  expenseActivity: ExpenseActivity[];
  expenseActivityLoading: boolean;
  expenseActivityError: string | null;
  loadExpenseActivity: (expenseId?: string) => Promise<void>;
  pendingExpenseIds: string[];
  canEditExpense: (expense: Expense) => boolean;
  canManageExpense: (expense: Expense) => boolean;
  settleExpensePair: (personId: string, obligations: NetObligation[], anchorId: string) => Promise<void>;
  markPersonPaid: (expenseId: string, personId: string, amountCents?: number, date?: string) => Promise<boolean>;
  addShoppingList: (name: string, plannedDate?: string, plannedTime?: string, draftId?: string) => Promise<string>;
  reorderShoppingLists: (newIds: string[]) => void;
  pinShoppingList: (id: string, pinned: boolean) => void;
  deleteShoppingList: (id: string) => void;
  addShoppingItem: (item: Omit<ShoppingItem, "id">, draftId?: string) => Promise<string>;
  addSelectedEssentialsToShopping: (
    selection: EssentialShortlist,
  ) => Promise<EssentialShoppingTransferResult>;
  toggleShoppingItem: (id: string) => void;
  setShoppingItemCompleted: (id: string, completed: boolean) => void;
  deleteShoppingItem: (id: string) => void;
  reorderShoppingItems: (listId: string, newIds: string[]) => void;
  scheduleShoppingList: (id: string, date?: string, time?: string) => Promise<void>;
  assignShoppingList: (id: string, roommateId: string | null) => void;
  assignShoppingItem: (id: string, roommateIds: string[]) => void;
  updateShoppingItemPrice: (id: string, price: number | null) => void;
  linkShoppingItemsToExpense: (itemIds: string[], expenseId: string) => void;
  pendingIouDraft: PendingIouDraft | null;
  setPendingIouDraft: (draft: PendingIouDraft | null) => void;
  addBorrowItem: (item: Omit<BorrowItem, "id">, draftId?: string) => Promise<string | null>;
  updateBorrowItem: (id: string, updates: Partial<Omit<BorrowItem, "id">>) => Promise<boolean>;
  returnBorrowItem: (id: string) => boolean;
  deleteBorrowItem: (id: string) => Promise<boolean>;
  sendNudge: (toRoommateId: string, choreId: string) => Promise<void>;
  removeNudge: (toRoommateId: string, choreId: string) => Promise<void>;
  acknowledgeNudge: (nudgeId: string) => Promise<void>;
  dismissNudge: (nudgeId: string) => Promise<void>;
  getRoommateById: (id: string) => Roommate | undefined;
  updateRoommate: (id: string, patch: Partial<Pick<Roommate, "name" | "color" | "avatarUri">>) => Promise<void>;
  getChoresByRoommate: (id: string) => Chore[];
  getBalances: () => Record<string, number>;
  essentialsAssignees: EssentialAssignments;
  setEssentialSelfAssignment: (
    sectionKey: string,
    itemId: string,
    assigned: boolean,
  ) => Promise<boolean>;
  essentialOwned: Record<string, Record<string, boolean>>;
  essentialShortlist: EssentialShortlist;
  essentialShortlistUpdatedBy: string | null;
  setEssentialOwned: (sectionKey: string, itemId: string, owned: boolean) => void;
  saveEssentialShortlist: (
    next: EssentialShortlist,
    baseline?: EssentialShortlist,
  ) => Promise<boolean>;
  suppressedAlerts: Record<string, boolean>;
  suppressAlert: (id: string) => void;
  roommateStatuses: Record<string, RoommateStatus>;
  setRoommateStatus: (id: string, status: RoommateStatus) => void;
  sleepStartedAt: Record<string, number>;
  choreChart: ChoreChartData | null;
  choreChartStartedAt: string | null;
  setChoreChart: (data: ChoreChartData | null, startedAt: string | null) => void;
  homeProfile: HomeProfile | null;
  setHomeProfile: (profile: HomeProfile | null) => void;
  saveGeneratedTaskSettings: (taskId: string, settings: Pick<GeneratedTask, "title" | "difficulty" | "frequency">) => Promise<void>;
}

const ASLEEP_AUTO_REVERT_MS = 9 * 60 * 60 * 1000;

const AppContext = createContext<AppContextType | undefined>(undefined);

interface AppContextStore {
  getSnapshot: () => AppContextType;
  setSnapshot: (value: AppContextType) => void;
  subscribe: (listener: () => void) => () => void;
}

const AppContextStoreContext = createContext<AppContextStore | undefined>(
  undefined,
);

function createAppContextStore(initialValue: AppContextType): AppContextStore {
  let snapshot = initialValue;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => snapshot,
    setSnapshot: (value) => {
      if (Object.is(snapshot, value)) return;
      snapshot = value;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function shallowEqualSelection<T>(left: T, right: T): boolean {
  if (Object.is(left, right)) return true;
  if (
    !left ||
    !right ||
    typeof left !== "object" ||
    typeof right !== "object" ||
    Array.isArray(left) ||
    Array.isArray(right)
  ) {
    return false;
  }
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const keys = Object.keys(leftRecord);
  if (keys.length !== Object.keys(rightRecord).length) return false;
  return keys.every((key) => Object.is(leftRecord[key], rightRecord[key]));
}

const CURRENT_USER_ID = "current";

function makeId(): string {
  const randomUUID = globalThis.crypto?.randomUUID?.();
  return randomUUID ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function daysFromNow(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(23, 59, 0, 0);
  return d.toISOString();
}

const STORAGE_KEY = "homebase_data_v7";
const PREFERENCES_KEY = "homie_user_preferences_v1";
const USER_PREFERENCES_KEY_PREFIX = "sweetmate:user-preferences:v1";
const userPreferencesKey = (userId: string) =>
  `${USER_PREFERENCES_KEY_PREFIX}:${userId}`;
const activeSweetKey = (userId: string) =>
  `sweetmate:user:${userId}:active-sweet`;
const sweetStateKey = (userId: string, sweetId: string) =>
  `sweetmate:user:${userId}:sweet:${sweetId}:state`;
const privateBorrowStateKey = (userId: string, sweetId: string) =>
  `sweetmate:user:${userId}:sweet:${sweetId}:private-borrows:v1`;
const userStateKey = (userId: string) =>
  `sweetmate:user:${userId}:state`;
const QUICK_GUIDE_VERSION = 2;
const EMPTY_SHOPPING_SYNC_META: ShoppingSyncMeta = {
  listVersions: {},
  itemVersions: {},
  deletedLists: {},
  deletedItems: {},
};

function mergeVersionedShopping<T extends { id: string }>(
  local: T[],
  remote: T[],
  localVersions: Record<string, string>,
  remoteVersions: Record<string, string>,
  localDeleted: Record<string, string>,
  remoteDeleted: Record<string, string>,
): T[] {
  const localById = new Map(local.map((entry) => [entry.id, entry]));
  const remoteById = new Map(remote.map((entry) => [entry.id, entry]));
  const ids = new Set([...localById.keys(), ...remoteById.keys()]);
  const merged: T[] = [];

  ids.forEach((id) => {
    const localVersion = localVersions[id] ?? "";
    const remoteVersion = remoteVersions[id] ?? "";
    const deletedVersion = [localDeleted[id] ?? "", remoteDeleted[id] ?? ""]
      .sort()
      .at(-1) ?? "";
    const winningVersion = localVersion > remoteVersion ? localVersion : remoteVersion;
    if (deletedVersion >= winningVersion && deletedVersion) return;
    const winner = localVersion > remoteVersion ? localById.get(id) : remoteById.get(id);
    if (winner) merged.push(winner);
  });
  return merged;
}

interface SharedHouseholdState {
  /** Server-owned monotonic count of awarded/reversed score entries. */
  chorePointsRevision?: number;
  roommates: Roommate[];
  chores: Chore[];
  expenses: Expense[];
  shoppingLists: ShoppingList[];
  shoppingItems: ShoppingItem[];
  shoppingSyncMeta: ShoppingSyncMeta;
  borrowItems: BorrowItem[];
  /** Legacy cache only. Cloud synchronization uses the normalized join table. */
  essentialsAssignees?: EssentialAssignments;
  essentialOwned: Record<string, Record<string, boolean>>;
  /** Legacy cache only. Cloud synchronization uses the normalized shortlist table. */
  essentialShortlist?: EssentialShortlist;
  essentialShortlistUpdatedBy: string | null;
  roommateStatuses: Record<string, RoommateStatus>;
  sleepStartedAt: Record<string, number>;
  choreChart: ChoreChartData | null;
  choreChartStartedAt: string | null;
  homeProfile: HomeProfile | null;
  liveChart: Assignment[] | null;
  customTasks: CustomTask[];
  customTaskSyncMeta?: CustomTaskSyncMeta;
}

export function AppProvider({
  children,
  session,
}: {
  children: React.ReactNode;
  session: Session | null;
}) {
  const [householdId, setHouseholdId] = useState<string | null>(null);
  const [memberships, setMemberships] = useState<SweetMembership[]>([]);
  const [householdName, setHouseholdName] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [householdLoading, setHouseholdLoading] = useState(true);
  const [householdError, setHouseholdError] = useState<string | null>(null);
  const [membershipVersion, setMembershipVersion] = useState(0);
  const [operationRecoveryVersion, setOperationRecoveryVersion] = useState(0);
  useEffect(() => pendingOperations?.subscribeRecovery(() => {
    setMembershipVersion(value => value + 1);
    setOperationRecoveryVersion(value => value + 1);
  }), []);
  const [roommates, setRoommates] = useState<Roommate[]>([]);
  const roommatesRef = useRef<Roommate[]>(roommates);
  roommatesRef.current = roommates;
  const [membersLoading, setMembersLoading] = useState(false);
  const [chores, setChores] = useState<Chore[]>([]);
  const choresRef = useRef<Chore[]>(chores);
  choresRef.current = chores;
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const expensesRef = useRef<Expense[]>(expenses);
  expensesRef.current = expenses;
  const [shoppingLists, setShoppingLists] = useState<ShoppingList[]>([]);
  const [shoppingItems, setShoppingItems] =
    useState<ShoppingItem[]>([]);
  const [shoppingSyncMeta, setShoppingSyncMeta] = useState<ShoppingSyncMeta>(
    EMPTY_SHOPPING_SYNC_META,
  );
  const shoppingListsRef = useRef(shoppingLists);
  const shoppingItemsRef = useRef(shoppingItems);
  const shoppingSyncMetaRef = useRef(shoppingSyncMeta);
  shoppingListsRef.current = shoppingLists;
  shoppingItemsRef.current = shoppingItems;
  shoppingSyncMetaRef.current = shoppingSyncMeta;
  // Only the freshly loaded legacy server document may bootstrap empty tables.
  // Device caches are never evidence that a deleted server list should exist.
  const legacyShoppingListsRef = useRef<ShoppingList[]>([]);
  const legacyShoppingItemsRef = useRef<ShoppingItem[]>([]);
  const [borrowItems, setBorrowItems] = useState<BorrowItem[]>([]);
  const borrowItemsRef = useRef<BorrowItem[]>(borrowItems);
  borrowItemsRef.current = borrowItems;
  const [privateBorrowItems, setPrivateBorrowItems] = useState<BorrowItem[]>([]);
  const visibleBorrowItems = useMemo(
    () => [...borrowItems, ...privateBorrowItems],
    [borrowItems, privateBorrowItems],
  );
  const visibleBorrowItemsRef = useRef(visibleBorrowItems);
  visibleBorrowItemsRef.current = visibleBorrowItems;
  const [nudges, setNudges] = useState<Nudge[]>([]);
  const [nudgesReady, setNudgesReady] = useState(false);
  const [essentialsAssignees, setEssentialsAssignees] =
    useState<EssentialAssignments>({});
  const [essentialOwned, setEssentialOwnedState] = useState<Record<string, Record<string, boolean>>>({});
  const [essentialShortlist, setEssentialShortlist] =
    useState<EssentialShortlist>({});
  const [essentialShortlistUpdatedBy, setEssentialShortlistUpdatedBy] = useState<string | null>(null);
  const [suppressedAlerts, setSuppressedAlerts] = useState<Record<string, boolean>>({});
  const [roommateStatuses, setRoommateStatusesState] = useState<Record<string, RoommateStatus>>({});
  const [sleepStartedAt, setSleepStartedAtState] = useState<Record<string, number>>({});
  const [choreChart, setChoreChartState] = useState<ChoreChartData | null>(null);
  const [choreChartStartedAt, setChoreChartStartedAtState] = useState<string | null>(null);
  const [homeProfile, setHomeProfileState] = useState<HomeProfile | null>(null);
  const [liveChart, setLiveChartState] = useState<Assignment[] | null>(null);
  const { items: customTasks, meta: customTaskSyncMeta, restore: restoreCustomTasks, applyRemote: applyRemoteCustomTasks, mutate: mutateCustomTask } = useVersionedCustomTasks();
  const [itemDifficulties, setItemDifficulties] = useState<ItemDifficulty[]>([]);
  const [memberPreferences, setMemberPreferences] = useState<MemberPreference[]>([]);
  const [choreDayPreferences, setChoreDayPreferences] = useState<ChoreDayPreference[]>([]);
  const [choreDayOverrides, setChoreDayOverrides] = useState<ChoreDayOverride[]>([]);
  const [dayPlanningScope, setDayPlanningScope] = useState<string | null>(null);
  const refreshDayPlanningRef = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => {
    setChoreDayPreferences([]); setChoreDayOverrides([]); setDayPlanningScope(null);
    if (!householdId || !session?.user.id) return;
    let active=true, version=0;
    const refresh=async () => {
      const request=++version;
      const [prefs, overrides]=await Promise.all([
        fetchAllRows(() => supabase.from("chore_day_preferences").select("*").eq("household_id",householdId), [{column:"member_id"},{column:"effective_on"}], {isCurrent:()=>active&&request===version}),
        fetchAllRows(() => supabase.from("chore_planned_days").select("*").eq("household_id",householdId), [{column:"chore_id"}], {isCurrent:()=>active&&request===version}),
      ]);
      if(!active || request!==version) return;
      if(prefs.error || overrides.error) { setDayPlanningScope(null); throw new Error("Unable to load chore day preferences. Please try again."); }
      setChoreDayPreferences((prefs.data ?? []).map(row=>({householdId:row.household_id,memberId:row.member_id,effectiveOn:row.effective_on,preferredDays:row.preferred_days,avoidDays:row.avoid_days})));
      setChoreDayOverrides((overrides.data ?? []).map(row=>({householdId:row.household_id,choreId:row.chore_id,memberId:row.member_id,plannedDate:row.planned_date})));
      setDayPlanningScope(householdId);
    };
    refreshDayPlanningRef.current=refresh;
    void refresh().catch(error=>reportRuntimeError("chore day preferences",error));
    const channel=supabase.channel(`chore-day-planning:${householdId}`);
    for(const table of ["chore_day_preferences","chore_planned_days"])channel.on("postgres_changes",{event:"*",schema:"public",table,filter:`household_id=eq.${householdId}`},()=>void refresh().catch(()=>{}));
    channel.subscribe();
    const appState=AppState.addEventListener("change",status=>{if(status==="active")void refresh().catch(()=>{});});
    return ()=>{active=false;version++;appState.remove();void supabase.removeChannel(channel);if(refreshDayPlanningRef.current===refresh)refreshDayPlanningRef.current=null;};
  },[householdId,session?.user.id]);
  const refreshChoreDayPlanning=useCallback(async()=>{await refreshDayPlanningRef.current?.();},[]);
  const saveChoreDays=useCallback(async (preferred: number[], avoid: number[])=>{
    validateChoreDays(preferred,avoid);
    if(!householdId || dayPlanningScope!==householdId)throw new Error("Chore day preferences are still loading. Try again.");
    const {error}=await supabase.rpc("save_chore_day_preferences",{target_household_id:householdId,preferred_days:preferred,avoid_days:avoid});
    if(error)throw error;
    await refreshDayPlanningRef.current?.();
  },[householdId,dayPlanningScope]);
  const moveChorePlannedDay=useCallback(async (choreId: string, day: string)=>{
    if(!householdId || dayPlanningScope!==householdId)throw new Error("Chore day preferences are still loading. Try again.");
    const {error}=await supabase.rpc("move_chore_planned_day",{target_chore_id:choreId,target_day:day});
    if(error)throw error;
    await refreshDayPlanningRef.current?.();
  },[householdId,dayPlanningScope]);

  const [currentProposedChart, setCurrentProposedChartState] = useState<ProposedChart | null>(null);
  const [chartConfigurationHouseholdId, setChartConfigurationHouseholdId] = useState<string | null>(null);
  const choreChartConfigurationReady = Boolean(householdId && chartConfigurationHouseholdId === householdId);
  const refreshChartStateRef = useRef<(() => Promise<void>) | null>(null);
  const retryChoreChartConfiguration = useCallback(async () => { await refreshChartStateRef.current?.(); }, []);
  const applyingChartRef = useRef(false);
  const trackedChartApplicationsRef = useRef(new Set<string>());
  const [choreChartApplying, setChoreChartApplying] = useState(false);
  const timezoneRef = useRef("UTC");
  const resolvedHouseholdTimezone = memberships.find((membership) => membership.sweetId === householdId)?.timezone ?? "UTC";
  timezoneRef.current = resolvedHouseholdTimezone;
  const [chartApprovals, setChartApprovals] = useState<ChartApproval[]>([]);
  const [currentMemberRole, setCurrentMemberRole] = useState<"owner" | "member">("member");
  const isHost = currentMemberRole === "owner";
  const invitationsEnabled = memberships.find(item => item.sweetId === householdId)?.invitationsEnabled !== false;
  const [currentUserId, setCurrentUserIdState] = useState<string>(CURRENT_USER_ID);
  const [pendingIouDraft, setPendingIouDraftState] = useState<PendingIouDraft | null>(null);
  const [colorScheme, setColorScheme] = useState<ColorScheme>("mono");
  const [appearanceMode, setAppearanceMode] = useState<AppearanceMode>("dark");
  const [pointsEnabled, setPointsEnabled] = useState(false);
  const [plantEnabled, setPlantEnabled] = useState(true);
  const [hiddenTabs, setHiddenTabs] = useState<AppTabId[]>([]);
  const hiddenTabsRef = useRef<AppTabId[]>([]);
  const [roommateActivityEnabled, setRoommateActivityEnabled] = useState(false);
  const [leaderboardPeriod, setLeaderboardPeriod] =
    useState<LeaderboardPeriod>("weekly");
  const [localPreferencesLoaded, setLocalPreferencesLoaded] = useState(false);
  const [householdPreferencesScope, setHouseholdPreferencesScope] = useState<string | null>(null);
  const householdPreferencesReady = Boolean(session?.user.id && householdId &&
    householdPreferencesScope === `${session.user.id}:${householdId}`);
  const [preferencesOnboardingPending, setPreferencesOnboardingPending] = useState(false);
  const [householdSetupStep, setHouseholdSetupStepState] =
    useState<HouseholdSetupStep | null>(null);
  const [quickGuideVersions, setQuickGuideVersions] = useState<Record<string, number>>({});
  const [quickGuideOpen, setQuickGuideOpen] = useState(false);
  const [quickGuideSource, setQuickGuideSource] = useState<"settings" | "onboarding">("onboarding");
  const [appAlerts, setAppAlerts] = useState<AppAlert[]>([]);
  const [householdComplete, setHouseholdCompleteState] = useState(false);
  const activeUserIdRef = useRef(session?.user.id);
  activeUserIdRef.current = session?.user.id;
  const activeSetupHouseholdRef = useRef(householdId);
  activeSetupHouseholdRef.current = householdId;
  const privateBorrowIntentsRef = useRef(new Map<string, BorrowItem>());
  const privateBorrowQueuesRef = useRef(new Map<string, Promise<void>>());
  const borrowSaveScopeRef = useRef("");
  borrowSaveScopeRef.current = `${session?.user.id ?? ""}:${householdId ?? ""}`;
  useLayoutEffect(() => {
    const scope = session?.user.id && householdId ? `${session.user.id}:${householdId}` : "";
    privateBorrowIntentsRef.current.clear();
    privateBorrowQueuesRef.current.clear();
    saveFeedback.setScope(scope);
    return () => { if (saveFeedback.getSnapshot().scope === scope) saveFeedback.setScope(""); };
  }, [session?.user.id, householdId]);
  useEffect(() => {
    if (session?.user.id) void resumePendingReminderExports(session.user.id).catch(error => reportRuntimeError("resume reminder exports", error));
  }, [session?.user.id, householdId]);
  const [loaded, setLoaded] = useState(false);
  const [cloudReady, setCloudReady] = useState(false);
  const [choresTableReady, setChoresTableReady] = useState(false);
  const choresTableReadyRef = useRef(false);
  const [activeCalendarDay, setActiveCalendarDay] = useState(() =>
    choreLocalDateKey(choreNow()),
  );
  const [recurrenceRefreshTick, setRecurrenceRefreshTick] = useState(0);
  const { readyRef: expensesTableReadyRef, mutate: mutateExpense, expenseSync, pendingExpenseIds, expenseActivity, expenseActivityLoading, expenseActivityError, loadExpenseActivity } = useExpenseSync({
    householdId,
    userId: session?.user.id,
    cloudReady,
    entitiesRef: expensesRef,
    setEntities: setExpenses,
  });
  const shoppingListsTableReadyRef = useNormalizedCollection<ShoppingList, ShoppingListRow>({
    table: "shopping_lists",
    compareRows: compareShoppingListRows,
    bootstrapEntitiesRef: legacyShoppingListsRef,
    deletedIds: () => Object.keys(shoppingSyncMetaRef.current.deletedLists),
    householdId,
    userId: session?.user.id,
    cloudReady,
    entities: shoppingLists,
    entitiesRef: shoppingListsRef,
    setEntities: setShoppingLists,
    toRow: shoppingListToRow,
    fromRow: rowToShoppingList,
  });
  const shoppingItemsTableReadyRef = useNormalizedCollection<ShoppingItem, ShoppingItemRow>({
    table: "shopping_items",
    beforePersist: () => shoppingListsTableReadyRef.flush(),
    bootstrapEntitiesRef: legacyShoppingItemsRef,
    deletedIds: () => Object.keys(shoppingSyncMetaRef.current.deletedItems),
    householdId,
    userId: session?.user.id,
    cloudReady: cloudReady && shoppingListsTableReadyRef.current,
    entities: shoppingItems,
    entitiesRef: shoppingItemsRef,
    setEntities: setShoppingItems,
    toRow: shoppingItemToRow,
    fromRow: rowToShoppingItem,
  });
  const sharedBorrowTableReadyRef = useNormalizedCollection<BorrowItem, SharedBorrowRow>({
    table: "shared_borrow_items",
    householdId,
    userId: session?.user.id,
    cloudReady,
    entities: borrowItems,
    entitiesRef: borrowItemsRef,
    setEntities: setBorrowItems,
    toRow: sharedBorrowToRow,
    fromRow: rowToSharedBorrow,
  });
  const normalizedCollectionsReady =
    choresTableReady &&
    expensesTableReadyRef.current &&
    shoppingListsTableReadyRef.current &&
    shoppingItemsTableReadyRef.current &&
    sharedBorrowTableReadyRef.current;
  const membershipLoadGenerationRef = useRef(0);
  const membershipAccountRef = useRef<string | undefined>(undefined);
  const sweetDataCacheRef = useRef<Record<string, SharedHouseholdState>>({});
  const applyingRemoteRef = useRef(false);
  const memberMetadataRef = useRef<Map<string, Roommate>>(new Map());
  const previousMemberIdsRef = useRef<{ householdId: string | null; ids: Set<string> }>({
    householdId: null,
    ids: new Set(),
  });
  const preferencesLoaded =
    localPreferencesLoaded && (!householdId || householdPreferencesReady);

  useEffect(() => {
    setCurrentUserIdState(session?.user.id ?? CURRENT_USER_ID);
  }, [session?.user.id]);

  useEffect(() => {
    const refreshDay = () => {
      setActiveCalendarDay(householdDateKey(choreNow(), resolvedHouseholdTimezone));
      setRecurrenceRefreshTick((current) => current + 1);
    };
    const now = choreNow();
    const today = householdDateKey(now, resolvedHouseholdTimezone);
    setActiveCalendarDay(today);
    const nextMidnight = new Date(householdDueDate(advanceScheduledDate(today, "daily"), 0, resolvedHouseholdTimezone));
    const timer = setTimeout(refreshDay, Math.max(25, nextMidnight.getTime() - now.getTime() + 25));
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshDay();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [activeCalendarDay, resolvedHouseholdTimezone]);

  useEffect(() => {
    // An empty roster during hydration is not a confirmed member departure.
    // Wait for both normalized chores and active members before reconciling.
    if (!loaded || !householdId || !activeCalendarDay || !choresTableReady || membersLoading || !roommates.length || applyingChartRef.current) return;
    const reconciled = materializeRecurringOccurrences(
      choresRef.current,
      choreNow(),
      choreNow().toISOString(),
      resolvedHouseholdTimezone,
      roommates.map((member) => member.id),
    );
    if (reconciled !== choresRef.current) {
      choresRef.current = reconciled;
      setChores(reconciled);
    }
    const claims = recurringChoreClaims(reconciled, householdId);
    if (claims.length) {
      void supabase
        .from("recurring_chore_occurrence_keys")
        .upsert(claims, {
          onConflict: "household_id,recurrence_series_id,scheduled_date",
          ignoreDuplicates: true,
        })
        .then(({ error }) => {
          if (error) {
            reportSupabaseError("claim recurring chore occurrences", error, {
              householdId,
              count: claims.length,
            });
          }
        });
    }
  }, [activeCalendarDay, choreChartApplying, chores, choresTableReady, householdId, loaded, membersLoading, recurrenceRefreshTick, resolvedHouseholdTimezone, roommates]);

  const personalSchedule = usePersonalSchedule(loaded ? session?.user.id ?? null : null, householdId);

  const preferenceUserId = session?.user.id;
  const preferenceOwnerRef = useRef(preferenceUserId);
  preferenceOwnerRef.current = preferenceUserId;

  const setTabHidden = useCallback((tab: AppTabId, hidden: boolean) => {
    // A popup opened by a previous account must never edit the next account.
    if (!preferenceUserId || preferenceOwnerRef.current !== preferenceUserId || !localPreferencesLoaded) return false;
    const next = changeHiddenTab(hiddenTabsRef.current, tab, hidden, pointsEnabled);
    if (!next) return false;
    hiddenTabsRef.current = next;
    setHiddenTabs(next);
    return true;
  }, [localPreferencesLoaded, pointsEnabled, preferenceUserId]);

  // Reset before paint when accounts change so the previous user's theme is
  // never rendered while the next user's record is loading.
  useLayoutEffect(() => {
    setLocalPreferencesLoaded(false);
    setColorScheme("mono");
    setAppearanceMode("dark");
    setPointsEnabled(false);
    setPlantEnabled(true);
    hiddenTabsRef.current = [];
    setHiddenTabs([]);
    setRoommateActivityEnabled(false);
    setLeaderboardPeriod("weekly");
    setPreferencesOnboardingPending(false);
    setHouseholdSetupStepState(null);
    setQuickGuideVersions({});
    setQuickGuideOpen(false);
  }, [preferenceUserId]);

  useEffect(() => {
    if (!preferenceUserId) return;
    let active = true;

    (async () => {
      const scopedKey = userPreferencesKey(preferenceUserId);
      const [scopedRaw, legacyRaw] = await Promise.all([
        AsyncStorage.getItem(scopedKey),
        AsyncStorage.getItem(PREFERENCES_KEY),
      ]);
      if (!active) return;

      type StoredUserPreferences = Partial<{
        colorScheme: unknown;
        appearanceMode: unknown;
        pointsEnabled: boolean;
        plantEnabled: boolean;
        hiddenTabs: unknown;
        roommateActivityEnabled: boolean;
        preferencesVersion: number;
        leaderboardPeriod: LeaderboardPeriod;
        onboardingPending: boolean;
        householdSetupStep: unknown;
        householdSetupVersion: number;
        quickGuideVersion: number;
      }>;
      let preferences: StoredUserPreferences = {};
      let markLegacyMigrated = false;

      if (scopedRaw) {
        preferences = JSON.parse(scopedRaw) as StoredUserPreferences;
      } else if (legacyRaw) {
        // One-time, first-user migration. The legacy record remains intact so
        // unrelated settings are not deleted or copied to later accounts.
        const legacy = JSON.parse(legacyRaw) as StoredUserPreferences & {
          quickGuideVersions?: Record<string, number>;
          appearanceMigratedToUserId?: string;
        };
        if (!legacy.appearanceMigratedToUserId) {
          preferences = {
            colorScheme: legacy.colorScheme,
            appearanceMode: legacy.appearanceMode,
            pointsEnabled: legacy.pointsEnabled,
            plantEnabled: legacy.plantEnabled,
            roommateActivityEnabled: legacy.roommateActivityEnabled,
            preferencesVersion: legacy.preferencesVersion,
            onboardingPending: legacy.onboardingPending,
            householdSetupStep: legacy.householdSetupStep,
            householdSetupVersion: legacy.householdSetupVersion,
            quickGuideVersion: legacy.quickGuideVersions?.[preferenceUserId],
          };
          markLegacyMigrated = true;
        }
        await AsyncStorage.setItem(scopedKey, JSON.stringify(preferences));
        if (markLegacyMigrated) {
          await AsyncStorage.mergeItem(
            PREFERENCES_KEY,
            JSON.stringify({ appearanceMigratedToUserId: preferenceUserId }),
          );
        }
      }
      if (!active) return;

      const displayPreferences = resolveDisplayPreferenceDefaults(preferences);
      setColorScheme(displayPreferences.colorScheme);
      setAppearanceMode(displayPreferences.appearanceMode);
      setPointsEnabled(displayPreferences.pointsEnabled);
      setPlantEnabled(displayPreferences.plantEnabled);
      hiddenTabsRef.current = displayPreferences.hiddenTabs;
      setHiddenTabs(displayPreferences.hiddenTabs);
      setRoommateActivityEnabled(displayPreferences.roommateActivityEnabled);
      if (
        preferences.leaderboardPeriod === "weekly" ||
        preferences.leaderboardPeriod === "alltime"
      ) {
        setLeaderboardPeriod(preferences.leaderboardPeriod);
      }
      if (typeof preferences.onboardingPending === "boolean") {
        setPreferencesOnboardingPending(preferences.onboardingPending);
      }
      setHouseholdSetupStepState(
        normalizeHouseholdSetupStep(
          preferences.householdSetupStep,
          preferences.householdSetupVersion,
        ),
      );
      if (typeof preferences.quickGuideVersion === "number") {
        setQuickGuideVersions({
          [preferenceUserId]: preferences.quickGuideVersion,
        });
      }
    })()
      .catch((error) => {
        reportRuntimeError("hydrate personal user preferences", error, {
          userId: preferenceUserId,
        });
      })
      .finally(() => {
        if (active) setLocalPreferencesLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [preferenceUserId]);

  useEffect(() => {
    if (!localPreferencesLoaded || !preferenceUserId) return;
    const interaction = InteractionManager.runAfterInteractions(() => {
      AsyncStorage.setItem(
        userPreferencesKey(preferenceUserId),
        JSON.stringify({
          colorScheme,
          appearanceMode,
          pointsEnabled,
          plantEnabled,
          hiddenTabs,
          roommateActivityEnabled,
          preferencesVersion: USER_PREFERENCES_VERSION,
          leaderboardPeriod,
          onboardingPending: preferencesOnboardingPending,
          householdSetupStep,
          householdSetupVersion: HOUSEHOLD_SETUP_VERSION,
          quickGuideVersion: quickGuideVersions[preferenceUserId] ?? 0,
        }),
      ).catch((error) => {
        reportRuntimeError("cache personal user preferences", error, {
          userId: preferenceUserId,
        });
      });
    });
    return () => interaction.cancel();
  }, [
    colorScheme,
    appearanceMode,
    leaderboardPeriod,
    localPreferencesLoaded,
    hiddenTabs,
    plantEnabled,
    pointsEnabled,
    roommateActivityEnabled,
    preferenceUserId,
    preferencesOnboardingPending,
    householdSetupStep,
    quickGuideVersions,
  ]);

  const finishPreferencesOnboarding = useCallback(async () => {
    if (preferenceUserId) {
      await AsyncStorage.mergeItem(
        userPreferencesKey(preferenceUserId),
        JSON.stringify({ onboardingPending: false }),
      );
    }
    setPreferencesOnboardingPending(false);
  }, [preferenceUserId]);

  const setHouseholdSetupStep = useCallback(
    async (step: HouseholdSetupStep | null) => {
      if (preferenceUserId) {
        await AsyncStorage.mergeItem(
          userPreferencesKey(preferenceUserId),
          JSON.stringify({
            householdSetupStep: step,
            householdSetupVersion: HOUSEHOLD_SETUP_VERSION,
          }),
        );
      }
      setHouseholdSetupStepState(step);
    },
    [preferenceUserId],
  );

  const persistCompletedHousehold = useCallback(async (profile?: HomeProfile) => {
    const target = householdId;
    const savedProfile = profile ?? homeProfile;
    if (!target || !savedProfile) throw new Error("Finish your home details before completing household setup.");
    const { error } = await supabase.rpc("finish_household_setup", {
      target_household_id: target,
      home_profile: savedProfile,
    });
    if (error) throw error;
    if (activeSetupHouseholdRef.current !== target) throw new Error("The active household changed. Return to the household you were setting up.");
    setHomeProfileState(savedProfile);
    setHouseholdCompleteState(true);
  }, [householdId, homeProfile]);

  const saveGeneratedTaskSettings = useCallback(async (
    taskId: string,
    settings: Pick<GeneratedTask, "title" | "difficulty" | "frequency">,
  ) => {
    const target = householdId;
    if (!target || !homeProfile) throw new Error("Finish your household setup first.");
    const { data, error } = await supabase.rpc("update_generated_task_settings", {
      target_household_id: target, task_id: taskId,
      task_settings: { ...settings, title: settings.title.trim() },
    });
    if (error) throw error;
    if (activeSetupHouseholdRef.current !== target) throw new Error("The active household changed. Reopen its generated tasks to edit them.");
    setHomeProfileState(data as unknown as HomeProfile);
  }, [householdId, homeProfile]);

  const completeHouseholdSetup = useCallback(async (profile?: HomeProfile, options?: { preserveOnboarding?: boolean }) => {
    await persistCompletedHousehold(profile);
    const onboardingPending = options?.preserveOnboarding ? preferencesOnboardingPending : true;
    if (preferenceUserId) {
      await AsyncStorage.mergeItem(
        userPreferencesKey(preferenceUserId),
        JSON.stringify({
          householdSetupStep: null,
          householdSetupVersion: HOUSEHOLD_SETUP_VERSION,
          onboardingPending,
        }),
      );
    }
    setHouseholdSetupStepState(null);
    setPreferencesOnboardingPending(onboardingPending);
  }, [preferenceUserId, persistCompletedHousehold, preferencesOnboardingPending]);

  const currentGuideUserId = session?.user.id;
  const openQuickGuide = useCallback(() => {
    setQuickGuideSource("settings");
    setQuickGuideOpen(true);
  }, []);

  const dismissQuickGuide = useCallback(() => {
    setQuickGuideOpen(false);
    if (!currentGuideUserId) return;

    setQuickGuideVersions((current) => {
      const next = {
        ...current,
        [currentGuideUserId]: QUICK_GUIDE_VERSION,
      };
      InteractionManager.runAfterInteractions(() => {
        AsyncStorage.mergeItem(
          userPreferencesKey(currentGuideUserId),
          JSON.stringify({ quickGuideVersion: QUICK_GUIDE_VERSION }),
        ).catch((error) => {
          reportRuntimeError("cache Quick guide completion", error);
        });
      });
      return next;
    });
  }, [currentGuideUserId]);

  // Only genuinely shared setup state uses the household preference row.
  // Appearance and display choices are private, user-scoped AsyncStorage data.
  useEffect(() => {
    const userId = session?.user.id;
    if (!localPreferencesLoaded || !userId || !householdId) {
      setHouseholdPreferencesScope(null);
      return;
    }

    let active = true;
    const preferenceScope = `${userId}:${householdId}`;
    const refreshingLoadedPreferences = householdPreferencesScope === preferenceScope;
    // Reconnects and background reads must not turn an established scope back
    // into a cold launch. A different account/household is gated immediately by
    // the scope comparison above, before its first request completes.
    const failPreferences = (error: unknown, message: string) => {
      if (!active || (refreshingLoadedPreferences && isTransientHouseholdReadError(error))) return;
      setHouseholdPreferencesScope(null);
      setHouseholdError(message);
    };
    const channel = supabase.channel(`household-preferences:${householdId}`);

    const applyPreferences = (row: { household_complete?: boolean }) => {
      if (typeof row.household_complete === "boolean") {
        setHouseholdCompleteState(row.household_complete);
      }
    };

    async function refreshCompletion() {
      const { data, error } = await supabase.from("household_preferences")
        .select("household_complete").eq("household_id", householdId).maybeSingle();
      if (active && !error && data) applyPreferences(data);
    }
    const appStateSubscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshCompletion();
    });

    async function connectPreferences() {
      const { data, error } = await supabase
        .from("household_preferences")
        .select("household_complete")
        .eq("household_id", householdId)
        .maybeSingle();

      if (!active) return;
      if (error) {
        reportSupabaseError("load household preferences", error, { householdId });
        console.warn("SweetMate preferences sync could not start:", error.message);
        failPreferences(error, "We couldn’t restore your household settings. Saved changes remain on this device. Tap Try again to reconnect and recover them.");
        return;
      }

      if (data) {
        applyPreferences(data);
      } else {
        const { error: createError } = await supabase.from("household_preferences").insert({
          household_id: householdId,
          household_complete: false,
          updated_by: userId,
          updated_at: new Date().toISOString(),
        });
        if (createError) {
          reportSupabaseError("create household preferences", createError, { householdId });
          // Another member may have won the first-row race; load that row.
          if (createError.code === "23505") {
            const { data: existing, error: reloadError } = await supabase
              .from("household_preferences")
              .select("household_complete")
              .eq("household_id", householdId)
              .maybeSingle();
            if (reloadError) {
              reportSupabaseError("reload household preferences", reloadError, { householdId });
              failPreferences(reloadError, "Household settings are unavailable. Your saved data has not been cleared. Please try again.");
              return;
            }
            if (existing) applyPreferences(existing);
          } else {
            console.warn("SweetMate preferences could not be created:", createError.message);
            failPreferences(createError, "Household settings are unavailable. Your saved data has not been cleared. Please try again.");
            return;
          }
        }
      }

      if (!active) return;
      setHouseholdPreferencesScope(preferenceScope);
      channel
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "household_preferences",
            filter: `household_id=eq.${householdId}`,
          },
          (payload) => {
            const row = payload.new as {
              household_complete?: boolean;
              updated_by?: string;
            };
            if (active) applyPreferences(row);
          },
        )
        .subscribe((status, error) => {
          if (status === "SUBSCRIBED") void refreshCompletion();
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            reportSupabaseError(
              "subscribe to household preferences",
              error ?? new Error(status),
              { householdId, status },
            );
          }
        });
    }

    connectPreferences().catch((error) => {
      reportRuntimeError("connect household preferences", error, { householdId });
      failPreferences(error, "Household settings are unavailable. Your saved data has not been cleared. Please try again.");
    });
    return () => {
      active = false;
      appStateSubscription.remove();
      supabase.removeChannel(channel);
    };
  }, [householdId, localPreferencesLoaded, session?.user.id, membershipVersion, operationRecoveryVersion]);

  // Setup completion is persisted explicitly, never echoed from a cached flag.


  useEffect(() => {
    const userId = session?.user.id;
    if (!userId) {
      membershipAccountRef.current = undefined;
      setMemberships([]);
      setHouseholdId(null);
      setHouseholdName(null);
      setInviteCode(null);
      setHouseholdLoading(false);
      return;
    }
    let active = true;
    const generation = ++membershipLoadGenerationRef.current;
    // Refreshing invite metadata must not unmount the open settings form or
    // discard a personal code that is intentionally held only in memory.
    const refreshingHousehold = membershipAccountRef.current === userId && Boolean(householdId);
    if (!refreshingHousehold) setHouseholdLoading(true);
    membershipAccountRef.current = userId;
    setHouseholdError(null);
    (async () => {
      const { data: membershipRows, error } = await fetchAllRows(() => supabase
        .from("household_members")
        .select("household_id, user_id, role, status, joined_at")
        .eq("user_id", userId)
        .eq("status", "active"), [{ column: "joined_at" }, { column: "household_id" }], { isCurrent: () => active && generation === membershipLoadGenerationRef.current });
      if (!active || generation !== membershipLoadGenerationRef.current) return;
      if (error || !membershipRows?.length) {
        if (error) {
          reportSupabaseError("load Sweet memberships", error, { userId });
          if (refreshingHousehold && isTransientHouseholdReadError(error)) {
            setHouseholdLoading(false);
            return;
          }
          setHouseholdError("We couldn't load your households. Please try again. Your saved changes have not been cleared.");
        }
        setMemberships([]);
        setHouseholdId(null);
        setHouseholdName(null);
        setInviteCode(null);
        setHouseholdLoading(false);
        return;
      }
      const sweetIds = membershipRows.map((row) => row.household_id);
      const [{ data: households, error: householdError }, { data: memberRows, error: countError }] = await Promise.all([
        fetchAllRowsByIds(sweetIds, ids => supabase
        .from("households")
        .select("id, name, invite_code, timezone, invitations_enabled")
        .in("id", ids), undefined, { isCurrent: () => active && generation === membershipLoadGenerationRef.current }),
        fetchAllRowsByIds(sweetIds, ids => supabase
          .from("household_members")
          .select("household_id, user_id")
          .in("household_id", ids)
          .eq("status", "active"), [{ column: "household_id" }, { column: "user_id" }], { isCurrent: () => active && generation === membershipLoadGenerationRef.current }),
      ]);
      if (!active || generation !== membershipLoadGenerationRef.current) return;
      if (householdError || countError) {
        reportSupabaseError("load Sweets", householdError ?? countError, { sweetIds });
        if (refreshingHousehold && isTransientHouseholdReadError(householdError ?? countError)) {
          setHouseholdLoading(false);
          return;
        }
        setHouseholdError("We couldn't load your household details. Please try again.");
        if (active) {
          setMemberships([]);
          setHouseholdId(null);
          setHouseholdName(null);
          setInviteCode(null);
          setHouseholdLoading(false);
        }
        return;
      }
      if (!active || generation !== membershipLoadGenerationRef.current) return;
      const householdById = new Map((households ?? []).map((household) => [household.id, household]));
      const counts = new Map<string, number>();
      (memberRows ?? []).forEach((row) =>
        counts.set(row.household_id, (counts.get(row.household_id) ?? 0) + 1),
      );
      const nextMemberships: SweetMembership[] = membershipRows.flatMap((row) => {
        const sweet = householdById.get(row.household_id);
        if (!sweet) return [];
        return [{
          id: `${row.household_id}:${userId}`,
          sweetId: row.household_id,
          userId,
          name: sweet.name,
          role: row.role === "owner" ? "owner" : "member",
          status: "active",
          joinedAt: row.joined_at,
          memberCount: counts.get(row.household_id) ?? 1,
          inviteCode: sweet.invite_code,
          invitationsEnabled: sweet.invitations_enabled !== false,
          timezone: sweet.timezone ?? "UTC",
        }];
      });
      const storedActiveSweetId = refreshingHousehold ? householdId : await AsyncStorage.getItem(activeSweetKey(userId));
      if (!active || generation !== membershipLoadGenerationRef.current) return;
      const selected =
        nextMemberships.find((membership) => membership.sweetId === storedActiveSweetId) ??
        nextMemberships[0];
      const selectedHousehold = selected ? householdById.get(selected.sweetId) : null;
      const restoreHousehold = !refreshingHousehold || selected?.sweetId !== householdId;
      if (selected && restoreHousehold) {
        setCloudReady(false);
        setRoommates([]);
        choresRef.current = [];
        setChores([]);
        setExpenses([]);
        setShoppingLists([]);
        setShoppingItems([]);
        setShoppingSyncMeta(EMPTY_SHOPPING_SYNC_META);
        setBorrowItems([]);
        setPrivateBorrowItems([]);
        setNudges([]);
        setNudgesReady(false);
        setEssentialsAssignees({});
        setEssentialOwnedState({});
        setEssentialShortlist({});
        setEssentialShortlistUpdatedBy(null);
        setRoommateStatusesState({});
        setSleepStartedAtState({});
        setChoreChartState(null);
        setChoreChartStartedAtState(null);
        setHomeProfileState(null);
        setHouseholdCompleteState(false);
        setLiveChartState(null);
        restoreCustomTasks([]);
      }
      const cachedRaw = selected && restoreHousehold
        ? await AsyncStorage.getItem(sweetStateKey(userId, selected.sweetId))
        : null;
      if (!active || generation !== membershipLoadGenerationRef.current) return;
      if (selected && cachedRaw) {
        try {
          const cached = JSON.parse(cachedRaw) as SharedHouseholdState;
          sweetDataCacheRef.current[selected.sweetId] = cached;
          if (Array.isArray(cached.chores)) {
            choresRef.current = cached.chores;
            setChores(cached.chores);
          }
          if ((selected.sweetId !== householdId || !expensesTableReadyRef.current) && Array.isArray(cached.expenses)) {
            expensesRef.current = cached.expenses;
            setExpenses(cached.expenses);
          }
          if (Array.isArray(cached.shoppingLists)) setShoppingLists(cached.shoppingLists);
          if (Array.isArray(cached.shoppingItems)) setShoppingItems(cached.shoppingItems);
          if (cached.shoppingSyncMeta) setShoppingSyncMeta(cached.shoppingSyncMeta);
          if (Array.isArray(cached.borrowItems)) {
            setBorrowItems(normalizeSharedBorrowItems(cached.borrowItems));
          }
          if (cached.essentialsAssignees) {
            setEssentialsAssignees(
              migrateEssentialAssignments(
                migrateEssentialRecord(cached.essentialsAssignees),
              ),
            );
          }
          if (cached.essentialOwned) setEssentialOwnedState(migrateEssentialRecord(cached.essentialOwned));
          if (cached.essentialShortlist) setEssentialShortlist(migrateEssentialRecord(cached.essentialShortlist));
          setEssentialShortlistUpdatedBy(cached.essentialShortlistUpdatedBy ?? null);
          if (cached.roommateStatuses) setRoommateStatusesState(cached.roommateStatuses);
          if (cached.sleepStartedAt) setSleepStartedAtState(cached.sleepStartedAt);
          setChoreChartState(cached.choreChart ?? null);
          setChoreChartStartedAtState(cached.choreChartStartedAt ?? null);
          setHomeProfileState(cached.homeProfile ?? null);
          setLiveChartState(cached.liveChart ?? null);
          if (Array.isArray(cached.customTasks)) restoreCustomTasks(cached.customTasks, cached.customTaskSyncMeta);
        } catch (cacheError) {
          reportRuntimeError("parse cached Sweet state", cacheError, { sweetId: selected.sweetId });
        }
      }
      setCurrentUserIdState(userId);
      setHouseholdError(null);
      setMemberships(nextMemberships);
      setCurrentMemberRole(selected?.role ?? "member");
      setHouseholdId(selected?.sweetId ?? null);
      setHouseholdName(selected?.name ?? null);
      setInviteCode(selectedHousehold?.invite_code ?? null);
      setHouseholdLoading(false);
      if (selected && selected.sweetId !== storedActiveSweetId) {
        void AsyncStorage.setItem(activeSweetKey(userId), selected.sweetId);
      }
    })().catch((error) => {
      reportRuntimeError("load current household", error, { userId });
      if (active) {
        if (refreshingHousehold && isTransientHouseholdReadError(error)) {
          setHouseholdLoading(false);
          return;
        }
        setHouseholdError("We couldn't load your households. Please try again.");
        setHouseholdId(null);
        setHouseholdName(null);
        setInviteCode(null);
        setHouseholdLoading(false);
      }
    });
    return () => { active = false; };
  }, [session?.user.id, membershipVersion]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId) return;
    let active = true;
    const refreshMemberships = () => {
      if (active) setMembershipVersion((value) => value + 1);
    };
    const channel = supabase
      .channel(`my-sweet-memberships:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "household_members",
          filter: `user_id=eq.${userId}`,
        },
        refreshMemberships,
      )
      .subscribe((status) => {
        // A revocation may have happened while this client was disconnected.
        if (status === "SUBSCRIBED") refreshMemberships();
      });
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") void (pendingOperations?.retry() ?? Promise.resolve()).finally(refreshMemberships);
    });
    return () => {
      active = false;
      appState.remove();
      void supabase.removeChannel(channel);
    };
  }, [session?.user.id]);

  useEffect(() => {
    if (!householdId || !session?.user.id) return;
    let active=true;
    const channel=supabase.channel(`household-invitation-state:${householdId}`)
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"households",filter:`id=eq.${householdId}`},()=>{if(active)setMembershipVersion(value=>value+1);}).subscribe();
    return ()=>{active=false;void supabase.removeChannel(channel);};
  },[householdId,session?.user.id]);

  const switchSweet = useCallback((sweetId: string) => {
    const membership = memberships.find((item) => item.sweetId === sweetId);
    const userId = session?.user.id;
    if (!membership || !userId || sweetId === householdId) return;
    // An older background membership request cannot undo this explicit choice.
    membershipLoadGenerationRef.current += 1;
    track.sweetSwitched({ destination: "existing" });
    setCloudReady(false);
    setRoommates([]);
    setChores([]);
    setExpenses([]);
    setShoppingLists([]);
    setShoppingItems([]);
    setShoppingSyncMeta(EMPTY_SHOPPING_SYNC_META);
    setBorrowItems([]);
    setPrivateBorrowItems([]);
    setNudges([]);
    setNudgesReady(false);
    setEssentialsAssignees({});
    setEssentialOwnedState({});
    setEssentialShortlist({});
    setEssentialShortlistUpdatedBy(null);
    setRoommateStatusesState({});
    setSleepStartedAtState({});
    setChoreChartState(null);
    setChoreChartStartedAtState(null);
    setHomeProfileState(null);
    setHouseholdCompleteState(false);
    setLiveChartState(null);
    restoreCustomTasks([]);
    setItemDifficulties([]);
    setMemberPreferences([]);
    setCurrentProposedChartState(null);
    setChartApprovals([]);
    setHouseholdPreferencesScope(null);
    const cached = sweetDataCacheRef.current[membership.sweetId];
    if (cached) {
      setChores(cached.chores);
      choresRef.current = cached.chores;
      setExpenses(cached.expenses);
      setShoppingLists(cached.shoppingLists);
      setShoppingItems(cached.shoppingItems);
      setShoppingSyncMeta(cached.shoppingSyncMeta);
      setBorrowItems(normalizeSharedBorrowItems(cached.borrowItems));
      setEssentialsAssignees(
        migrateEssentialAssignments(
          migrateEssentialRecord(cached.essentialsAssignees),
        ),
      );
      setEssentialOwnedState(migrateEssentialRecord(cached.essentialOwned));
      setEssentialShortlist(migrateEssentialRecord(cached.essentialShortlist));
      setEssentialShortlistUpdatedBy(cached.essentialShortlistUpdatedBy ?? null);
      setRoommateStatusesState(cached.roommateStatuses);
      setSleepStartedAtState(cached.sleepStartedAt);
      setChoreChartState(cached.choreChart);
      setChoreChartStartedAtState(cached.choreChartStartedAt);
      setHomeProfileState(cached.homeProfile);
      setLiveChartState(cached.liveChart);
      restoreCustomTasks(cached.customTasks, cached.customTaskSyncMeta);
    }
    setCurrentMemberRole(membership.role);
    setHouseholdId(membership.sweetId);
    setHouseholdName(membership.name);
    setInviteCode(membership.inviteCode ?? null);
    void AsyncStorage.setItem(activeSweetKey(userId), membership.sweetId);
  }, [householdId, memberships, session?.user.id]);

  const [deletedMembers, setDeletedMembers] = useState<Roommate[]>([]);

  const refreshMembers = useCallback(async () => {
    const userId = session?.user.id;
    const inScope = () => activeSetupHouseholdRef.current === householdId && activeUserIdRef.current === userId;
    if (!householdId || !userId) {
      setRoommates([]);
      setDeletedMembers([]);
      return;
    }
    setMembersLoading(true);
    try {
      const { data, error } = await fetchAllRows(() => supabase
        .from("household_members")
        .select("user_id, display_name, color, role, joined_at")
        .eq("household_id", householdId)
        .eq("status", "active"), [{ column: "joined_at" }, { column: "user_id" }], { isCurrent: inScope });
      if (error) {
        reportSupabaseError("refresh household members", error, { householdId });
        return;
      }
      const former = await fetchAllRows(() => supabase.from("former_household_members")
        .select("id, display_name").eq("household_id", householdId), undefined, { isCurrent: inScope });
      if (former.error || !inScope()) {
        if (former.error) reportSupabaseError("refresh former household members", former.error, { householdId });
        return;
      }
      setDeletedMembers((former.data ?? []).map((member) => ({
        id: member.id, name: "Deleted member", color: "#808080",
        role: "member" as const, points: 0, weeklyPoints: 0,
      })));
      setRoommates((current) => {
        const existingById = new Map([
          ...memberMetadataRef.current,
          ...current.map((member) => [member.id, member] as const),
        ]);
        return (data ?? []).map((member) => {
          const existing = existingById.get(member.user_id);
          return {
            id: member.user_id,
            name: member.display_name,
            color: member.color,
            role: member.role === "owner" ? "owner" : "member",
            points: existing?.points ?? 0,
            weeklyPoints: existing?.weeklyPoints ?? 0,
            avatarUri: existing?.avatarUri,
          };
        });
      });
    } finally {
      if (inScope()) setMembersLoading(false);
    }
  }, [householdId, session?.user.id]);

  useEffect(() => {
    if (!householdId) return;
    void refreshMembers();
    const channel = supabase
      .channel(`household-members:${householdId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "household_members",
          filter: `household_id=eq.${householdId}`,
        },
        () => void refreshMembers(),
      )
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          reportSupabaseError(
            "subscribe to household members",
            error ?? new Error(status),
            { householdId, status },
          );
        }
      });
    const appStateSubscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshMembers();
    });
    return () => {
      appStateSubscription.remove();
      void supabase.removeChannel(channel);
    };
  }, [householdId, refreshMembers]);

  const createHousehold = useCallback(async (
    name: string,
    displayName: string,
    color: string,
    code: string,
    options?: { deferOnboarding?: boolean; timezone?: string },
  ) => {
    const { data, error } = await supabase.rpc("create_household", {
      household_name: name.trim(), member_name: displayName.trim(), member_color: color,
      requested_invite_code: "", // server generates the code; old installed clients remain compatible
      household_timezone: options?.timezone?.trim() || "UTC",
    });
    if (error) {
      reportSupabaseError("create household", error);
      throw error;
    }
    const userId = session?.user.id;
    const createdSweetId = Array.isArray(data) ? data[0]?.household_id : undefined;
    if (!createdSweetId) throw new Error("The new Sweet was created without an identifier.");
    const issuedCode = Array.isArray(data) ? data[0]?.invite_code : undefined;
    if (typeof issuedCode !== "string") throw new Error("The new household invitation could not be confirmed.");
    const isFirstSweet = memberships.length === 0;
    if (userId) {
      await AsyncStorage.setItem(activeSweetKey(userId), createdSweetId);
      if (isFirstSweet) {
        await AsyncStorage.mergeItem(
          userPreferencesKey(userId),
          JSON.stringify({ onboardingPending: !options?.deferOnboarding }),
        );
      }
    }
    if (isFirstSweet) setPreferencesOnboardingPending(!options?.deferOnboarding);
    setHouseholdCompleteState(false);
    if (userId) {
      setRoommates([{ id: userId, name: displayName.trim(), color, points: 0, weeklyPoints: 0 }]);
      choresRef.current = [];
      setChores([]); setExpenses([]); setShoppingLists([]); setShoppingItems([]);
      setShoppingSyncMeta(EMPTY_SHOPPING_SYNC_META);
      setBorrowItems([]); setPrivateBorrowItems([]); setNudges([]); setCurrentUserIdState(userId);
      setHouseholdId(createdSweetId);
      setHouseholdName(name.trim());
      setInviteCode(issuedCode);
      setCurrentMemberRole("owner");
      setMemberships((current) => [
        ...current.filter((membership) => membership.sweetId !== createdSweetId),
        {
          id: `${createdSweetId}:${userId}`,
          sweetId: createdSweetId,
          userId,
          name: name.trim(),
          role: "owner",
          status: "active",
          timezone: options?.timezone?.trim() || "UTC",
          joinedAt: new Date().toISOString(),
          memberCount: 1,
          inviteCode: issuedCode,
          invitationsEnabled: true,
        },
      ]);
    }
    setMembershipVersion((value) => value + 1);
    track.sweetCreated({ source: "setup" });
    return createdSweetId;
  }, [memberships.length, session?.user.id]);

  const refreshHousehold = useCallback(() => {
    setMembershipVersion((value) => value + 1);
    void (pendingOperations?.retry() ?? Promise.resolve()).catch(error => reportRuntimeError("retry household recovery", error));
  }, []);

  const joinHousehold = useCallback(async (code: string, displayName: string, color: string) => {
    const actor=session?.user.id;
    const invitationHash=await invitationDigest(code);
    const assertActor=()=>{if(!actor||activeUserIdRef.current!==actor)throw new Error("Your account changed. Reopen Join Household before continuing.");};
    assertActor();
    const { data, error } = await supabase.rpc("redeem_household_invite", {
      invitation_hash: invitationHash, member_name: displayName.trim(), member_color: color,
    });
    if (error) {
      reportSupabaseError("join household", error);
      throw error;
    }
    assertActor();
    const joinedId = joinedHousehold(data);
    const isFirstSweet = memberships.length === 0;
    if (session?.user.id) {
      await AsyncStorage.setItem(activeSweetKey(session.user.id), joinedId);
      if (isFirstSweet) {
        await AsyncStorage.mergeItem(
          userPreferencesKey(session.user.id),
          JSON.stringify({ onboardingPending: true }),
        );
      }
    }
    assertActor();
    if (isFirstSweet) setPreferencesOnboardingPending(true);
    if (session?.user.id) setCurrentUserIdState(session.user.id);
    setMembershipVersion((value) => value + 1);
    track.sweetJoined({ source: "invite" });
  }, [memberships.length, session?.user.id]);

  const leaveSweet = useCallback(async (sweetId: string) => {
    const { error } = await supabase.rpc("leave_household", {
      target_household_id: sweetId,
    });
    if (error) {
      reportSupabaseError("leave Sweet", error, { sweetId });
      throw error;
    }
    const remaining = memberships.filter((membership) => membership.sweetId !== sweetId);
    if (session?.user.id) {
      const fallback = remaining[0]?.sweetId;
      if (fallback) await AsyncStorage.setItem(activeSweetKey(session.user.id), fallback);
      else await AsyncStorage.removeItem(activeSweetKey(session.user.id));
    }
    if (sweetId === householdId) {
      if (remaining[0]) switchSweet(remaining[0].sweetId);
      else {
        setMemberships([]);
        setHouseholdId(null);
        setHouseholdName(null);
        setInviteCode(null);
      }
    }
    setMembershipVersion((value) => value + 1);
  }, [householdId, memberships, session?.user.id, switchSweet]);

  const deleteHousehold = useCallback(async () => {
    if (!householdId) throw new Error("No household is selected.");
    if (!isHost) {
      throw new Error("Only the household host can delete this household.");
    }
    const deletedHouseholdId = householdId;
    const userId = session?.user.id;
    const { error } = await supabase.rpc("delete_household", {
      target_household_id: deletedHouseholdId,
    });
    if (error) {
      reportSupabaseError("delete household", error, {
        householdId: deletedHouseholdId,
      });
      throw new Error("The household could not be deleted. Please try again.");
    }

    const remainingMemberships = memberships.filter(
      (membership) => membership.sweetId !== deletedHouseholdId,
    );
    membershipLoadGenerationRef.current += 1;
    delete sweetDataCacheRef.current[deletedHouseholdId];
    if (userId) {
      await AsyncStorage.multiRemove([
        sweetStateKey(userId, deletedHouseholdId),
        privateBorrowStateKey(userId, deletedHouseholdId),
      ]);
    }
    if (remainingMemberships[0] && userId) {
      setMemberships(remainingMemberships);
      await AsyncStorage.setItem(
        activeSweetKey(userId),
        remainingMemberships[0].sweetId,
      );
      switchSweet(remainingMemberships[0].sweetId);
      setMembershipVersion((value) => value + 1);
      return;
    }

    await AsyncStorage.removeItem(STORAGE_KEY);
    if (userId) {
      await AsyncStorage.removeItem(activeSweetKey(userId));
      await AsyncStorage.mergeItem(
        userPreferencesKey(userId),
        JSON.stringify({ onboardingPending: false }),
      );
    }
    setMemberships([]);
    setHouseholdId(null);
    setHouseholdName(null);
    setInviteCode(null);
    setCurrentMemberRole("member");
    setCloudReady(false);
    setHouseholdPreferencesScope(null);
    setPreferencesOnboardingPending(false);
    setHouseholdSetupStepState(null);
    setHouseholdCompleteState(false);
    setRoommates([]);
    setChores([]);
    setExpenses([]);
    setShoppingLists([]);
    setShoppingItems([]);
    setShoppingSyncMeta(EMPTY_SHOPPING_SYNC_META);
    setBorrowItems([]);
    setPrivateBorrowItems([]);
    setNudges([]);
    setAppAlerts([]);
    setSuppressedAlerts({});
    setEssentialsAssignees({});
    setEssentialOwnedState({});
    setEssentialShortlist({});
    setEssentialShortlistUpdatedBy(null);
    setRoommateStatusesState({});
    setSleepStartedAtState({});
    setChoreChartState(null);
    setChoreChartStartedAtState(null);
    setHomeProfileState(null);
    setHouseholdCompleteState(false);
    setLiveChartState(null);
    restoreCustomTasks([]);
    setItemDifficulties([]);
    setMemberPreferences([]);
    setCurrentProposedChartState(null);
    setChartApprovals([]);
    setPendingIouDraftState(null);
    setMembershipVersion((value) => value + 1);
  }, [householdId, isHost, memberships, session?.user.id, switchSweet]);

  const removeRoommate = useCallback(async (roommateId: string) => {
    if (!householdId) throw new Error("No household is selected.");
    if (!isHost) throw new Error("Only the household host can remove a roommate.");
    if (roommateId === currentUserId) throw new Error("You cannot remove yourself.");
    const { error } = await supabase.rpc("remove_household_member", {
      target_household_id: householdId,
      target_user_id: roommateId,
    });
    if (error) {
      reportSupabaseError("remove household member", error, {
        householdId,
        roommateId,
      });
      throw error;
    }
    setRoommates((current) => current.filter((roommate) => roommate.id !== roommateId));
    setChores((current) => {
      const next = current.map((chore) => {
        if (chore.completed || chore.assignedTo !== roommateId) return chore;
        return {
          ...chore,
          assignedTo: "",
          assignmentMode: "unassigned" as const,
          updatedAt: new Date().toISOString(),
        };
      });
      choresRef.current = next;
      return next;
    });
    setMemberPreferences((current) => current.filter((entry) => entry.memberId !== roommateId));
    setCurrentProposedChartState(null);
    setChartApprovals([]);
  }, [currentUserId, householdId, isHost, roommates]);

  const deleteOwnAccount = useCallback(async () => {
    await deleteAuthenticatedAccount();
    // Server deletion has committed. Always end the local session, even when
    // the device storage layer is temporarily unavailable.
    try {
      if (session?.user.id) {
        await clearDeletedAccountStorage(session.user.id);
        await deleteLocalAnalyticsIdentity(session.user.id);
      }
    } catch {
      // Never report a committed server deletion as a failed account deletion.
    }
    try { await supabase.auth.signOut({ scope: "local" }); } catch { /* reset UI below */ }
    sweetDataCacheRef.current = {};
    memberMetadataRef.current.clear();
    setMemberships([]);
    setDeletedMembers([]);
    setAppAlerts([]);
    setSuppressedAlerts({});
    setHouseholdId(null);
    setHouseholdName(null);
    setInviteCode(null);
    setRoommates([]);
    setChores([]);
    setExpenses([]);
    setShoppingLists([]);
    setShoppingItems([]);
    setShoppingSyncMeta(EMPTY_SHOPPING_SYNC_META);
    setBorrowItems([]);
    setPrivateBorrowItems([]);
    setNudges([]);
    setLiveChartState(null);
    restoreCustomTasks([]);
    setItemDifficulties([]);
    setMemberPreferences([]);
    setCurrentProposedChartState(null);
    setChartApprovals([]);
  }, [session?.user.id]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId) {
      setLoaded(true);
      return;
    }
    setLoaded(false);
    AsyncStorage.getItem(userStateKey(userId))
      .then((raw) => {
        if (raw) {
          try {
          const data = JSON.parse(raw);
          // The legacy record is now treated as personal-only. Shared domain
          // collections are never hydrated without an explicit Sweet key.
          if (Array.isArray(data.appAlerts)) setAppAlerts(data.appAlerts);
          if (data.suppressedAlerts) setSuppressedAlerts(data.suppressedAlerts);
          // Identity is never restored from app storage. The authenticated
          // Supabase session is the only authority for the current user.
          } catch (error) {
            reportRuntimeError("parse cached household state", error);
          }
        }
      })
      .catch((error) => {
        reportRuntimeError("hydrate cached household state", error);
      })
      .finally(() => setLoaded(true));
  }, [session?.user.id]);

  useEffect(() => {
    if (!loaded || !session?.user.id) return;
    // Coalesce rapid mutations and move the full-state serialization off the
    // interaction frame. This is especially important when a user completes
    // a chore and immediately switches tabs.
    let interaction: ReturnType<typeof InteractionManager.runAfterInteractions> | null = null;
    const timer = setTimeout(() => {
      interaction = InteractionManager.runAfterInteractions(() => {
        const userId = session.user.id;
        const writes = [
          AsyncStorage.setItem(
            userStateKey(userId),
            JSON.stringify({ appAlerts, suppressedAlerts }),
          ),
        ];
        if (householdId) {
          writes.push(
            AsyncStorage.setItem(
              sweetStateKey(userId, householdId),
              JSON.stringify({
                roommates,
                chores,
                expenses,
                shoppingLists,
                shoppingItems,
                shoppingSyncMeta,
                borrowItems,
                essentialsAssignees,
                essentialOwned,
                essentialShortlist,
                essentialShortlistUpdatedBy,
                roommateStatuses,
                sleepStartedAt,
                choreChart,
                choreChartStartedAt,
                homeProfile,
                liveChart,
                customTasks,
                customTaskSyncMeta,
              } satisfies SharedHouseholdState),
            ),
          );
        }
        Promise.all(writes).catch((error) =>
          reportRuntimeError("cache Sweet state", error, { householdId }),
        );
      });
    }, 120);
    return () => {
      clearTimeout(timer);
      interaction?.cancel();
    };
  }, [appAlerts, borrowItems, choreChart, choreChartStartedAt, chores, currentUserId, customTasks, customTaskSyncMeta, essentialOwned, essentialShortlist, essentialShortlistUpdatedBy, essentialsAssignees, expenses, homeProfile, householdId, liveChart, loaded, roommateStatuses, roommates, session?.user.id, shoppingItems, shoppingLists, shoppingSyncMeta, sleepStartedAt, suppressedAlerts]);

  useEffect(() => {
    if (!loaded || !choresTableReady) return;
    setAppAlerts(current => removeCompletedOverdueAlerts(current, chores));
  }, [loaded, choresTableReady, chores]);

  const upsertInformationalAlerts = useCallback((incoming: AppAlert[]) => {
    if (!incoming.length) return;
    setAppAlerts((current) => {
      const existingKeys = new Set(current.map((alert) => alert.deduplicationKey));
      const additions = incoming.filter((alert) => !existingKeys.has(alert.deduplicationKey));
      return additions.length ? [...additions, ...current] : current;
    });
  }, []);

  const markAlertRead = useCallback((alertId: string) => {
    const readAt = new Date().toISOString();
    setAppAlerts((current) =>
      current.map((alert) => alert.id === alertId && !alert.readAt ? { ...alert, readAt } : alert),
    );
    if (householdId && currentUserId && alertId.startsWith("chart-restart:")) {
      void Promise.resolve(supabase.from("chore_chart_restart_notifications").update({ read_at: readAt })
        .eq("id", alertId.slice("chart-restart:".length)).eq("household_id", householdId).eq("recipient_id", currentUserId))
        .then(({ error }) => { if (error) reportSupabaseError("mark chart restart alert read", error, { householdId }); })
        .catch((error) => reportRuntimeError("mark chart restart alert read", error, { householdId }));
    }
  }, [householdId, currentUserId]);

  const markAllAlertsRead = useCallback(() => {
    const readAt = new Date().toISOString();
    setAppAlerts((current) => markVisibleAlertsRead(current, currentUserId, readAt));
    if (householdId && currentUserId) {
      void Promise.resolve(supabase.from("chore_chart_restart_notifications").update({ read_at: readAt })
        .eq("household_id", householdId).eq("recipient_id", currentUserId).is("read_at", null))
        .then(({ error }) => { if (error) reportSupabaseError("mark chart restart alerts read", error, { householdId }); })
        .catch((error) => reportRuntimeError("mark chart restart alerts read", error, { householdId }));
    }
  }, [householdId, currentUserId]);

  useEffect(() => {
    if (!loaded || !householdId || !currentUserId || currentUserId === CURRENT_USER_ID) return;
    let active = true;
    let version = 0;
    const refresh = async () => {
      const request = ++version;
      try {
        const { data, error } = await fetchAllRows(() => supabase.from("chore_chart_restart_notifications")
          .select("id, household_id, chart_id, actor_id, actor_name, recipient_id, created_at, read_at")
          .eq("household_id", householdId).eq("recipient_id", currentUserId), [{ column: "created_at", ascending: false }, { column: "id", ascending: false }], { isCurrent: () => active && request === version });
        if (!active || request !== version) return;
        if (error) throw error;
        const alerts = chartRestartAlerts((data ?? []) as ChartRestartNotification[], householdId, currentUserId);
        setAppAlerts((current) => mergeChartRestartAlerts(current, alerts));
      } catch (error) {
        if (active && request === version) reportRuntimeError("load chart restart alerts", error, { householdId });
      }
    };
    void refresh();
    const channel = supabase.channel(`chart-restart-alerts:${householdId}:${currentUserId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "chore_chart_restart_notifications", filter: `household_id=eq.${householdId}` }, () => { if (active) void refresh(); })
      .subscribe((status) => { if (status === "SUBSCRIBED" && active) void refresh(); });
    const appState = AppState.addEventListener("change", (status) => { if (status === "active") void refresh(); });
    const onFocus = () => { if (active) void refresh(); };
    if (Platform.OS === "web" && typeof window !== "undefined") window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      appState.remove();
      if (Platform.OS === "web" && typeof window !== "undefined") window.removeEventListener("focus", onFocus);
      void supabase.removeChannel(channel);
    };
  }, [loaded, householdId, currentUserId]);

  useEffect(() => {
    if (!nudgesReady || !householdId || !currentUserId) return;
    const receivedAlerts = nudges
      .filter((nudge) => nudge.toRoommateId === currentUserId)
      .map((nudge): AppAlert => {
        const chore = chores.find((candidate) => candidate.id === nudge.choreId);
        return {
          id: `nudge:${nudge.id}`,
          type: "nudge",
          title: nudge.expenseId ? "You received an expense nudge" : "You received a nudge",
          message: nudge.expenseId ? "Someone in your Sweet sent you a reminder about a shared expense." : chore
            ? `Someone in your Sweet sent you a reminder about “${chore.title}”.`
            : "Someone in your Sweet sent you a reminder.",
          createdAt: nudge.sentAt,
          relatedEntityId: nudge.expenseId ?? nudge.choreId,
          relatedEntityType: nudge.expenseId ? "expense" : "chore",
          deduplicationKey: `nudge:${householdId}:${currentUserId}:${nudge.id}`,
          recipientId: currentUserId,
          severity: "info",
        };
      });
    upsertInformationalAlerts(receivedAlerts);
  }, [
    chores,
    currentUserId,
    householdId,
    nudges,
    nudgesReady,
    upsertInformationalAlerts,
  ]);

  useEffect(() => {
    if (!loaded || !householdId || !currentUserId || currentUserId === CURRENT_USER_ID) return;
    const now = new Date();
    const createdAt = now.toISOString();
    const incoming: AppAlert[] = [];
    chores
      .filter((chore) => chore.assignedTo === currentUserId && isChoreOverdue(chore, now, resolvedHouseholdTimezone))
      .forEach((chore) => incoming.push({
        id: `overdue-chore:${chore.id}`,
        type: "overdue-chore",
        title: "Chore overdue",
        message: `“${chore.title}” is past its due date.`,
        createdAt,
        relatedEntityId: chore.id,
        relatedEntityType: "chore",
        deduplicationKey: `overdue-chore:${householdId}:${currentUserId}:${chore.id}:${chore.dueDate}`,
        severity: "attention",
      }));
    expenses
      .filter((expense) =>
        !expense.voidedAt && !expense.settled &&
        (expenseOutstandingCents(expense, currentUserId) > 0 || (expense.paidBy === currentUserId && expense.sharedWith.some(id => expenseOutstandingCents(expense, id) > 0))),
      )
      .forEach((expense) => incoming.push({
        id: `expense:${expense.id}`,
        type: "expense",
        title: "IOU still unsettled",
        message: `“${expense.title}” still has an outstanding balance.`,
        createdAt,
        relatedEntityId: expense.id,
        relatedEntityType: "expense",
        deduplicationKey: `expense:${householdId}:${currentUserId}:${expense.id}`,
        severity: "attention",
      }));
    visibleBorrowItems
      .filter((item) =>
        !item.returned &&
        (item.borrowedBy === currentUserId || isBorrowReturnOwner(item, currentUserId)) &&
        new Date(item.dueDate).getTime() <= now.getTime(),
      )
      .forEach((item) => incoming.push({
        id: `borrowing:${item.id}`,
        type: "borrowing",
        title: "Borrowed item due",
        message: `“${item.item}” is due to be returned.`,
        createdAt,
        relatedEntityId: item.id,
        relatedEntityType: "borrow-item",
        deduplicationKey: `borrowing:${householdId}:${currentUserId}:${item.id}:${item.dueDate}`,
        severity: "attention",
      }));
    visibleBorrowItems
      .filter((item) =>
        !item.returned &&
        Boolean(item.returnRequestedAt) &&
        isBorrowReturnOwner(item, currentUserId),
      )
      .forEach((item) => incoming.push({
        id: `borrowing-return:${item.id}`,
        type: "borrowing",
        title: "Confirm item return",
        message: `Confirm that “${item.item}” was returned.`,
        createdAt,
        relatedEntityId: item.id,
        relatedEntityType: "borrow-item",
        deduplicationKey: `borrowing-return:${householdId}:${currentUserId}:${item.id}:${item.returnRequestedAt}`,
        severity: "attention",
      }));
    const approvedChart = currentProposedChart?.status === "approved" ? currentProposedChart : null;
    if ((approvedChart?.payload.assignments.length ?? 0) >= 2 && (approvedChart?.payload.generatedTasks?.length ?? 0) >= 3) {
      findAssignedLoadDeviations(
        approvedChart!.payload.assignments,
        approvedChart!.payload.generatedTasks ?? [],
        undefined, undefined, approvedChart!.payload.existingLoads,
      ).filter((deviation) => deviation.direction === "above").forEach((deviation) => {
        const member = memberMetadataRef.current.get(deviation.memberId);
        incoming.push({
          id: `difficulty-imbalance:${approvedChart!.id}:${deviation.memberId}`,
          type: "difficulty-imbalance",
          title: "Chore workload may be uneven",
          message: `${member?.name ?? "A Sweetmate"} has been assigned more chore difficulty than the Sweet average. You may want to rebalance upcoming tasks.`,
          createdAt,
          relatedEntityId: approvedChart!.id,
          relatedEntityType: "chore-chart",
          deduplicationKey: `difficulty-imbalance:${householdId}:${approvedChart!.id}:${deviation.memberId}`,
          severity: "attention",
        });
      });
    }
    upsertInformationalAlerts(incoming);
  }, [resolvedHouseholdTimezone, chores, currentProposedChart, currentUserId, expenses, householdId, loaded, upsertInformationalAlerts, visibleBorrowItems]);

  const memberRosterKey = useMemo(
    () => roommates.map((member) => `${member.id}:${member.name}`).sort().join("|"),
    [roommates],
  );

  useEffect(() => {
    if (!loaded || !householdId || membersLoading || !roommates.length) return;
    const currentIds = new Set(roommates.map((member) => member.id));
    const previous = previousMemberIdsRef.current;
    if (previous.householdId !== householdId || previous.ids.size === 0) {
      previousMemberIdsRef.current = { householdId, ids: currentIds };
      return;
    }
    const createdAt = new Date().toISOString();
    const joined = roommates.filter(
      (member) => member.id !== currentUserId && !previous.ids.has(member.id),
    );
    previousMemberIdsRef.current = { householdId, ids: currentIds };
    upsertInformationalAlerts(joined.map((member) => ({
      id: `membership:${householdId}:${member.id}`,
      type: "membership",
      title: "New Sweetmate joined",
      message: `${member.name} joined ${householdName ?? "your Sweet"}.`,
      createdAt,
      relatedEntityId: member.id,
      relatedEntityType: "member",
      deduplicationKey: `membership:${householdId}:${member.id}`,
      severity: "info",
    })));
  }, [currentUserId, householdId, householdName, loaded, memberRosterKey, membersLoading, upsertInformationalAlerts]);

  const sharedState = useMemo<SharedHouseholdState>(() => ({
    // Kept only for score/avatar synchronization. Active membership identity
    // always comes from household_members and snapshot-only IDs are ignored.
    roommates,
    chores,
    expenses,
    shoppingLists,
    shoppingItems,
    shoppingSyncMeta,
    borrowItems,
    essentialOwned,
    essentialShortlistUpdatedBy,
    roommateStatuses,
    sleepStartedAt,
    choreChart,
    choreChartStartedAt,
    homeProfile,
    liveChart,
    customTasks,
    customTaskSyncMeta,
  }), [roommates, chores, expenses, shoppingLists, shoppingItems, shoppingSyncMeta, borrowItems, essentialOwned, essentialShortlistUpdatedBy, roommateStatuses, sleepStartedAt, choreChart, choreChartStartedAt, homeProfile, liveChart, customTasks, customTaskSyncMeta]);

  const latestSharedStateRef = useRef(sharedState);
  const canonicalPointsRevisionRef = useRef({ scope: "", revision: -1 });
  latestSharedStateRef.current = sharedState;
  const chorePersistenceQueueRef = useRef<Promise<void>>(Promise.resolve());
  const persistedChoreRowsRef = useRef<Map<string, ChoreRow>>(new Map());
  const uncertainChoreWritesRef = useRef(new Set<string>());
  const sharedSnapshotAckRef = useRef<{ scope: string; payload: string; uncertain: boolean }>({ scope: "", payload: "", uncertain: false });
  const normalizedSnapshotReadyRef = useRef(normalizedCollectionsReady);
  normalizedSnapshotReadyRef.current = normalizedCollectionsReady;
  const sharedSnapshotFlightRef = useRef<{ scope: string; promise: Promise<void> } | null>(null);
  const persistSharedSnapshot = useCallback((): Promise<void> => {
    const userId = session?.user.id, target = householdId;
    if (!userId || !target || !cloudReady) return Promise.reject(new Error("Your household is still loading."));
    const scope = `${userId}:${target}`;
    if (sharedSnapshotFlightRef.current?.scope === scope) return sharedSnapshotFlightRef.current.promise;
    const assertScope = () => { if (activeUserIdRef.current !== userId || activeSetupHouseholdRef.current !== target) throw new Error("Your account or household changed."); };
    const currentState = () => normalizedSnapshotReadyRef.current ? withoutNormalizedCollections(latestSharedStateRef.current) : latestSharedStateRef.current;
    const previous = sharedSnapshotAckRef.current;
    if (previous.scope === scope && !previous.uncertain && previous.payload === sharedSnapshotFingerprint(currentState())) return Promise.resolve();
    const work = async () => {
      // Coalesce render/realtime bursts into one flight, then save any newer
      // local state that arrived while its predecessor was being acknowledged.
      while (true) {
        assertScope();
        const state = currentState(), payload = sharedSnapshotFingerprint(state), previous = sharedSnapshotAckRef.current;
        if (previous.scope === scope && previous.payload === payload && !previous.uncertain) return;
        sharedSnapshotAckRef.current = { scope, payload: previous.scope === scope ? previous.payload : "", uncertain: true };
        const write = () => supabase.from("household_states").upsert({
          household_key: target, household_id: target, state,
          updated_by: userId, updated_at: new Date().toISOString(),
        });
        // The journal already bounds each network send. An outer timeout must
        // not expire while this request waits behind earlier durable writes.
        const { error } = pendingOperations ? await write() : await saveRequest(signal => write().abortSignal(signal));
        assertScope();
        if (error) throw error;
        sharedSnapshotAckRef.current = { scope, payload, uncertain: false };
      }
    };
    // Keep the caller's status separate from the journal's retained failures.
    const operation = saveFeedback.run(scope, "household-snapshot", "Household", () => persistSharedSnapshot(),
      () => pendingOperations ? work() : chorePersistenceQueueRef.current.then(work, work));
    sharedSnapshotFlightRef.current = { scope, promise: operation };
    const clearFlight = () => { if (sharedSnapshotFlightRef.current?.promise === operation) sharedSnapshotFlightRef.current = null; };
    void operation.then(clearFlight, clearFlight);
    chorePersistenceQueueRef.current = operation.catch(() => {});
    return operation;
  }, [cloudReady, householdId, normalizedCollectionsReady, session?.user.id]);


  useEffect(() => {
    if (!householdId || !cloudReady) return;
    sweetDataCacheRef.current[householdId] = sharedState;
  }, [cloudReady, householdId, sharedState]);

  const applySharedState = useCallback((next: Partial<SharedHouseholdState>) => {
    // currentUserId, suppressedAlerts, and pendingIouDraft remain private to
    // this device. Shared tab collections all come from the cloud snapshot.
    // Snapshot roommates carry scores/avatars only. They can update active
    // members but can never add or remove membership identities.
    // The blob stays writable as a rollback copy, but normalized rows become
    // authoritative after their initial hydration.
    const remoteChores = !choresTableReadyRef.current && Array.isArray(next.chores)
      ? next.chores
      : null;
    const remoteChoresById = new Map(
      (remoteChores ?? []).map((chore) => [chore.id, chore]),
    );
    const localChoresById = new Map(
      choresRef.current.map((chore) => [chore.id, chore]),
    );
    const keepLocalChore = (local: Chore, remote: Chore) => {
      const revisionDifference = (local.completionRevision ?? 0) - (remote.completionRevision ?? 0);
      return revisionDifference > 0 || (revisionDifference === 0 && (local.updatedAt ?? "") > (remote.updatedAt ?? ""));
    };
    const hasNewerLocalChoreChange = remoteChores
      ? choresRef.current.some((local) => {
          const remote = remoteChoresById.get(local.id);
          return (
            (remote && keepLocalChore(local, remote)) ||
            (!remote && local.id.startsWith("occurrence:"))
          );
        })
      : false;
    const progressSaveOutstanding = saveFeedback.getSnapshot().scope === `${activeUserIdRef.current}:${activeSetupHouseholdRef.current}` &&
      saveFeedback.getSnapshot().issues.some(issue => issue.key === "household-state" || issue.key === "household-snapshot");
    const pointsScope = `${activeUserIdRef.current}:${activeSetupHouseholdRef.current}`;
    const knownPointsRevision = canonicalPointsRevisionRef.current.scope === pointsScope
      ? canonicalPointsRevisionRef.current.revision : -1;
    const serverPoints = Number.isSafeInteger(next.chorePointsRevision) && next.chorePointsRevision! >= 0;
    // Canonical server balances must not be discarded just because a stale
    // whole-household save is pending. Older responses must not roll them back.
    const acceptPoints = serverPoints
      ? next.chorePointsRevision! >= knownPointsRevision
      : knownPointsRevision < 0 && !hasNewerLocalChoreChange && !progressSaveOutstanding;
    if (Array.isArray(next.roommates) && acceptPoints) {
      if (serverPoints) canonicalPointsRevisionRef.current = { scope: pointsScope, revision: next.chorePointsRevision! };
      const snapshotById = new Map(next.roommates.map((member) => [member.id, member]));
      memberMetadataRef.current = snapshotById;
      setRoommates((activeMembers) =>
        activeMembers.map((member) => {
          const snapshot = snapshotById.get(member.id);
          return snapshot
            ? {
                ...member,
                points: snapshot.points ?? member.points,
                weeklyPoints: snapshot.weeklyPoints ?? member.weeklyPoints,
                avatarUri: snapshot.avatarUri ?? member.avatarUri,
              }
            : member;
        }),
      );
    }
    if (remoteChores) {
      const mergedChores = remoteChores.map((remote) => {
        const local = localChoresById.get(remote.id);
        return local && keepLocalChore(local, remote)
          ? local
          : remote;
      });
      const mergedIds = new Set(mergedChores.map((chore) => chore.id));
      choresRef.current.forEach((local) => {
        if (local.id.startsWith("occurrence:") && !mergedIds.has(local.id)) {
          mergedChores.push(local);
        }
      });
      choresRef.current = mergedChores;
      setChores(mergedChores);
    }
    // Expenses are read from normalized rows only. Replaying a household blob or
    // an empty-table cache must never restore deleted expenses or overwrite payments.
    const remoteMeta = next.shoppingSyncMeta ?? EMPTY_SHOPPING_SYNC_META;
    const localMeta = shoppingSyncMetaRef.current;
    const hasNewerLocalShoppingChange = (
      [
        ["listVersions", "deletedLists"],
        ["itemVersions", "deletedItems"],
      ] as const
    ).some(([versionKey, deletedKey]) => {
      const ids = new Set([
        ...Object.keys(localMeta[versionKey]),
        ...Object.keys(localMeta[deletedKey]),
      ]);
      return [...ids].some((id) => {
        const localVersion = localMeta[versionKey][id] ?? localMeta[deletedKey][id] ?? "";
        const remoteVersion = [
          remoteMeta[versionKey][id] ?? "",
          remoteMeta[deletedKey][id] ?? "",
        ].sort().at(-1) ?? "";
        return localVersion > remoteVersion;
      });
    });
    // A remote snapshot normally suppresses the persistence echo. If it raced
    // with a newer local shopping mutation, however, the merged snapshot must
    // be written back so the other member receives the local addition too.
    const hasNewerLocalCustomTasks = applyRemoteCustomTasks(
      Array.isArray(next.customTasks) ? next.customTasks : undefined, next.customTaskSyncMeta,
    );
    applyingRemoteRef.current =
      !hasNewerLocalShoppingChange && !hasNewerLocalChoreChange && !hasNewerLocalCustomTasks;
    const maxVersions = (
      local: Record<string, string>,
      remote: Record<string, string>,
    ) => {
      const merged = { ...local };
      Object.entries(remote).forEach(([id, version]) => {
        if (!merged[id] || version > merged[id]) merged[id] = version;
      });
      return merged;
    };
    if (!shoppingListsTableReadyRef.current && Array.isArray(next.shoppingLists)) {
      setShoppingLists((local) => mergeVersionedShopping(
        local,
        next.shoppingLists!,
        localMeta.listVersions,
        remoteMeta.listVersions,
        localMeta.deletedLists,
        remoteMeta.deletedLists,
      ));
    }
    if (!shoppingItemsTableReadyRef.current && Array.isArray(next.shoppingItems)) {
      setShoppingItems((local) => mergeVersionedShopping(
        local,
        next.shoppingItems!,
        localMeta.itemVersions,
        remoteMeta.itemVersions,
        localMeta.deletedItems,
        remoteMeta.deletedItems,
      ));
    }
    const mergedMeta: ShoppingSyncMeta = {
      listVersions: maxVersions(localMeta.listVersions, remoteMeta.listVersions),
      itemVersions: maxVersions(localMeta.itemVersions, remoteMeta.itemVersions),
      deletedLists: maxVersions(localMeta.deletedLists, remoteMeta.deletedLists),
      deletedItems: maxVersions(localMeta.deletedItems, remoteMeta.deletedItems),
    };
    shoppingSyncMetaRef.current = mergedMeta;
    setShoppingSyncMeta(mergedMeta);
    if (!sharedBorrowTableReadyRef.current && Array.isArray(next.borrowItems)) {
      setBorrowItems(normalizeSharedBorrowItems(next.borrowItems));
    }
    // Essential assignments use atomic rows in
    // sweet_essential_item_assignments. Never apply the legacy snapshot field:
    // doing so could replace assignments created concurrently by another user.
    if (next.essentialOwned) {
      setEssentialOwnedState(migrateEssentialRecord(next.essentialOwned));
    }
    // The saved shortlist uses sweet_essential_shortlist_items. Ignore the
    // legacy snapshot field to avoid stale whole-document replacement.
    if ("essentialShortlistUpdatedBy" in next) {
      setEssentialShortlistUpdatedBy(next.essentialShortlistUpdatedBy ?? null);
    }
    if (next.roommateStatuses) setRoommateStatusesState(next.roommateStatuses);
    if (next.sleepStartedAt) setSleepStartedAtState(next.sleepStartedAt);
    if ("choreChart" in next) setChoreChartState(next.choreChart ?? null);
    if ("choreChartStartedAt" in next) setChoreChartStartedAtState(next.choreChartStartedAt ?? null);
    if ("homeProfile" in next) setHomeProfileState(next.homeProfile ?? null);
    if ("liveChart" in next) setLiveChartState(next.liveChart ?? null);

  }, [applyRemoteCustomTasks]);

  // Private borrowing records live outside the household-readable snapshot.
  // RLS returns only rows owned by the authenticated user, even if another
  // household member guesses an entry ID and queries the table directly.
  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || !householdId) {
      setPrivateBorrowItems([]);
      return;
    }
    let active = true;
    // The cache read and the network fetch race independently; without this
    // flag, a slow AsyncStorage read that resolves after the network fetch
    // would silently overwrite fresh data with a stale local snapshot.
    let networkLoaded = false;
    const cacheKey = privateBorrowStateKey(userId, householdId);
    const channel = supabase.channel(`private-borrows:${userId}:${householdId}`);
    const normalizeRow = (row: {
      id: string;
      household_id: string;
      owner_id: string;
      entry: unknown;
    }): BorrowItem | null => {
      if (!row.entry || typeof row.entry !== "object") return null;
      const entry = row.entry as Partial<BorrowItem>;
      if (
        typeof entry.item !== "string" ||
        typeof entry.borrowedFrom !== "string" ||
        typeof entry.dueDate !== "string"
      ) return null;
      return {
        ...entry,
        id: row.id,
        item: entry.item,
        borrowedFrom: entry.borrowedFrom,
        dueDate: entry.dueDate,
        householdId: row.household_id,
        creatorId: row.owner_id,
        ownerId: row.owner_id,
        visibility: "private",
        returned: Boolean(entry.returned),
        borrowedAt: entry.borrowedAt ?? new Date().toISOString(),
      };
    };

    const overlayPrivateIntent = (incoming: BorrowItem[]) => {
      const pending = [...privateBorrowIntentsRef.current.values()].filter(entry => entry.householdId === householdId && entry.ownerId === userId);
      const ids = new Set(pending.map(entry => entry.id));
      return [...incoming.filter(entry => !ids.has(entry.id)), ...pending];
    };
    void AsyncStorage.getItem(cacheKey)
      .then((raw) => {
        if (!active || !raw || networkLoaded) return;
        const cached = JSON.parse(raw) as BorrowItem[];
        setPrivateBorrowItems(
          overlayPrivateIntent(cached.filter(
            (entry) =>
              entry.ownerId === userId &&
              entry.householdId === householdId &&
              entry.visibility === "private",
          )),
        );
      })
      .catch((error) =>
        reportRuntimeError("hydrate private borrowing cache", error, { householdId }),
      );

    void fetchAllRows(() => supabase
      .from("private_borrow_items")
      .select("id, household_id, owner_id, entry")
      .eq("household_id", householdId), undefined, { isCurrent: () => active })
      .then(({ data, error }) => {
        if (!active) return;
        networkLoaded = true;
        if (error) {
          reportSupabaseError("load private borrowing entries", error, { householdId });
          return;
        }
        setPrivateBorrowItems(
          overlayPrivateIntent((data ?? [])
            .map((row) => normalizeRow(row))
            .filter((entry): entry is BorrowItem => entry !== null)),
        );
      });

    channel
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "private_borrow_items",
          filter: `owner_id=eq.${userId}`,
        },
        (payload) => {
          if (!active) return;
          if (payload.eventType === "DELETE") {
            const deleted = payload.old as { id?: string };
            if (deleted.id) {
              privateBorrowIntentsRef.current.delete(deleted.id);
              saveFeedback.discard(`${userId}:${householdId}`, `private-borrow:${deleted.id}`);
              setPrivateBorrowItems((current) =>
                current.filter((entry) => entry.id !== deleted.id),
              );
            }
            return;
          }
          const normalized = normalizeRow(payload.new as {
            id: string;
            household_id: string;
            owner_id: string;
            entry: unknown;
          });
          if (!normalized || normalized.householdId !== householdId) return;
          setPrivateBorrowItems((current) => overlayPrivateIntent([
            ...current.filter((entry) => entry.id !== normalized.id),
            normalized,
          ]));
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [householdId, session?.user.id, operationRecoveryVersion]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || !householdId) return;
    void AsyncStorage.setItem(
      privateBorrowStateKey(userId, householdId),
      JSON.stringify(privateBorrowItems),
    ).catch((error) =>
      reportRuntimeError("cache private borrowing entries", error, { householdId }),
    );
  }, [householdId, privateBorrowItems, session?.user.id]);

  // Sweet Essential assignments are atomic member/item relationships. Load
  // them in one query and apply realtime row changes so concurrent users never
  // replace one another through the shared JSON snapshot.
  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || !householdId) {
      setEssentialsAssignees({});
      return;
    }
    let active = true;
    type AssignmentRow = {
      household_id: string;
      section_key: string;
      item_id: string;
      user_id: string;
    };
    const channel = supabase.channel(`essential-assignments:${householdId}`);

    void fetchAllRows(() => supabase
      .from("sweet_essential_item_assignments")
      .select("household_id, section_key, item_id, user_id")
      .eq("household_id", householdId), [{ column: "section_key" }, { column: "item_id" }, { column: "user_id" }], { isCurrent: () => active })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          reportSupabaseError("load Sweet Essential assignments", error, {
            householdId,
          });
          return;
        }
        setEssentialsAssignees(
          migrateEssentialRecord(
            assignmentsFromRows((data ?? []) as AssignmentRow[]),
          ),
        );
      });

    channel
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "sweet_essential_item_assignments",
          filter: `household_id=eq.${householdId}`,
        },
        (payload) => {
          if (!active) return;
          const row = (payload.eventType === "DELETE"
            ? payload.old
            : payload.new) as Partial<AssignmentRow>;
          if (
            row.household_id !== householdId ||
            !row.section_key ||
            !row.item_id ||
            !row.user_id
          ) return;
          setEssentialsAssignees((current) =>
            setSelfAssignment(
              current,
              row.section_key!,
              row.item_id!,
              row.user_id!,
              payload.eventType !== "DELETE",
            ),
          );
        },
      )
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          reportSupabaseError(
            "subscribe to Sweet Essential assignments",
            error ?? new Error(status),
            { householdId, status },
          );
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [householdId, session?.user.id, operationRecoveryVersion]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || !householdId) {
      setEssentialShortlist({});
      setEssentialShortlistUpdatedBy(null);
      return;
    }
    let active = true;
    type ShortlistRow = {
      household_id: string;
      section_key: string;
      item_id: string;
      added_by: string | null;
    };
    const channel = supabase.channel(`essential-shortlist:${householdId}`);

    void fetchAllRows(() => supabase
      .from("sweet_essential_shortlist_items")
      .select("household_id, section_key, item_id, added_by")
      .eq("household_id", householdId), [{ column: "section_key" }, { column: "item_id" }], { isCurrent: () => active })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          reportSupabaseError("load Sweet Essential shortlist", error, {
            householdId,
          });
          return;
        }
        const rows = (data ?? []) as ShortlistRow[];
        setEssentialShortlist(
          migrateEssentialRecord(shortlistFromRows(rows)),
        );
        setEssentialShortlistUpdatedBy(rows.at(-1)?.added_by ?? null);
      });

    channel
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "sweet_essential_shortlist_items",
          filter: `household_id=eq.${householdId}`,
        },
        (payload) => {
          if (!active) return;
          const row = (payload.eventType === "DELETE"
            ? payload.old
            : payload.new) as Partial<ShortlistRow>;
          if (
            row.household_id !== householdId ||
            !row.section_key ||
            !row.item_id
          ) return;
          setEssentialShortlist((current) => {
            const section = { ...(current[row.section_key!] ?? {}) };
            if (payload.eventType === "DELETE") delete section[row.item_id!];
            else section[row.item_id!] = true;
            return { ...current, [row.section_key!]: section };
          });
          if (payload.eventType !== "DELETE") {
            setEssentialShortlistUpdatedBy(row.added_by ?? null);
          }
        },
      )
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          reportSupabaseError(
            "subscribe to Sweet Essential shortlist",
            error ?? new Error(status),
            { householdId, status },
          );
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [householdId, session?.user.id, operationRecoveryVersion]);

  // Load the shared household document and subscribe to other devices.
  useEffect(() => {
    const userId = session?.user.id;
    if (!loaded || !userId || !householdId) {
      setCloudReady(false);
      return;
    }

    let active = true;
    const channel = supabase.channel(`household:${householdId}`);

    async function connect() {
      legacyShoppingListsRef.current = [];
      legacyShoppingItemsRef.current = [];
      const { data, error } = await supabase
        .from("household_states")
        .select("state")
        .eq("household_id", householdId)
        .maybeSingle();

      if (!active) return;
      if (error) {
        reportSupabaseError("load shared household state", error, { householdId });
        console.warn("SweetMate cloud sync could not start:", error.message);
        return;
      }

      if (data?.state) {
        applyingRemoteRef.current = true;
        const remote = data.state as Partial<SharedHouseholdState>;
        legacyShoppingListsRef.current = remote.shoppingLists ?? [];
        legacyShoppingItemsRef.current = remote.shoppingItems ?? [];
        applySharedState(remote);
      } else {
        const { error: createError } = await supabase.from("household_states").upsert({
          household_key: householdId,
          household_id: householdId,
          state: normalizedCollectionsReady
            ? withoutNormalizedCollections(latestSharedStateRef.current)
            : latestSharedStateRef.current,
          updated_by: userId,
          updated_at: new Date().toISOString(),
        });
        if (createError) {
          reportSupabaseError("create shared household state", createError, { householdId });
          console.warn("SweetMate household could not be created:", createError.message);
          return;
        }
      }

      if (!active) return;
      setCloudReady(true);
      channel
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "household_states",
            filter: `household_id=eq.${householdId}`,
          },
          (payload) => {
            const row = payload.new as { state?: Partial<SharedHouseholdState>; updated_by?: string };
            if (!active || !row.state) return;
            applyingRemoteRef.current = true;
            applySharedState(row.state);
          }
        )
        .subscribe((status, error) => {
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            reportSupabaseError(
              "subscribe to shared household state",
              error ?? new Error(status),
              { householdId, status },
            );
          }
        });
    }

    connect().catch((error) => {
      reportRuntimeError("connect shared household state", error, { householdId });
    });
    return () => {
      active = false;
      setCloudReady(false);
      supabase.removeChannel(channel);
    };
  }, [applySharedState, householdId, loaded, session?.user.id, operationRecoveryVersion]);

  // Journal shared mutations as soon as React commits; do not defer them behind a UI timer.
  useEffect(() => {
    if (!loaded || !cloudReady || !session?.user.id || !householdId) return;
    if (applyingRemoteRef.current) { applyingRemoteRef.current = false; return; }
    void persistSharedSnapshot().catch(error => reportRuntimeError("save shared household state", error, { householdId }));
  }, [cloudReady, householdId, loaded, normalizedCollectionsReady, session?.user.id, sharedState, persistSharedSnapshot]);

  // Hydrate chores from normalized rows and subscribe to row-level changes.
  // An empty table is bootstrapped once from the rollback blob, allowing the
  // migration to be exercised immediately without a multi-day shadow window.
  useEffect(() => {
    const userId = session?.user.id;
    choresTableReadyRef.current = false;
    setChoresTableReady(false);
    persistedChoreRowsRef.current = new Map();
    uncertainChoreWritesRef.current = new Set();
    if (!loaded || !cloudReady || !userId || !householdId) return;
    let active = true;
    const channel = supabase.channel(`chores:${householdId}`);

    let reading = false,
      readAgain = false,
      eventVersion = 0;
    const inScope = () =>
      active &&
      activeSetupHouseholdRef.current === householdId &&
      activeUserIdRef.current === userId;
    const connect = async () => {
      if (!inScope()) return;
      if (reading) {
        readAgain = true;
        return;
      }
      reading = true;
      const version = eventVersion;
      const wasLoaded = choresTableReadyRef.current;
      const baseline = wasLoaded
        ? new Map(persistedChoreRowsRef.current)
        : new Map(
            choresRef.current.flatMap((chore) => {
              const row = choreToRow(chore);
              return row ? [[row.id, row] as const] : [];
            }),
          );
      try {
        const { data, error } = await fetchAllRows(
          () =>
            supabase.from("chores").select("*").eq("household_id", householdId),
          [{ column: "created_at" }, { column: "id" }],
          { isCurrent: inScope },
        );
        if (!inScope()) return;
        if (version !== eventVersion) {
          readAgain = true;
          return;
        }
        if (error) {
          reportSupabaseError("load normalized chores", error, { householdId });
          return;
        }
        const rows = (data ?? []) as ChoreRow[];
        if (rows.length || wasLoaded) {
          const normalized = mergeChoreSnapshot(
            choresRef.current,
            baseline,
            rows,
            uncertainChoreWritesRef.current,
          );
          persistedChoreRowsRef.current = new Map(
            rows.map((row) => [row.id, row]),
          );
          choresRef.current = normalized;
          setChores(normalized);
        } else {
          const bootstrap = planChoreSync(choresRef.current, new Set()).upserts;
          if (bootstrap.length) {
            const { error: bootstrapError } = await supabase
              .from("chores")
              .upsert(bootstrap, { onConflict: "id" });
            if (!inScope()) return;
            if (bootstrapError) {
              reportSupabaseError(
                "bootstrap normalized chores",
                bootstrapError,
                {
                  householdId,
                  count: bootstrap.length,
                },
              );
              return;
            }
            persistedChoreRowsRef.current = new Map(
              bootstrap.map((row) => [row.id, row]),
            );
          }
        }
        choresTableReadyRef.current = true;
        setChoresTableReady(true);
        if (version !== eventVersion) readAgain = true;
      } finally {
        reading = false;
        if (readAgain && inScope()) {
          readAgain = false;
          void connect().catch((error) =>
            reportRuntimeError("refresh normalized chores", error, {
              householdId,
            }),
          );
        }
      }
    };

    channel
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chores",
          filter: `household_id=eq.${householdId}`,
        },
        (payload) => {
          if (!inScope()) return;
          eventVersion++;
          // Any event during a multi-page read invalidates that candidate.
          // Before hydration, the next full read supplies the authoritative row.
          if (!choresTableReadyRef.current) return;
          const row = (
            payload.eventType === "DELETE" ? payload.old : payload.new
          ) as ChoreRow;
          if (!row?.id) return;
          const current = choresRef.current.find(chore => chore.id === row.id);
          const localRow = current ? choreToRow(current) : null;
          const pending = planChoreSync(choresRef.current, persistedChoreRowsRef.current, uncertainChoreWritesRef.current);
          const keepLocal = payload.eventType !== "DELETE" && (pending.deleteIds.includes(row.id) ||
            (pending.upserts.some(value => value.id === row.id) && localRow && !sameChoreWrite(localRow, row)));
          if (payload.eventType === "DELETE") {
            persistedChoreRowsRef.current.delete(row.id);
            uncertainChoreWritesRef.current.delete(row.id);
          }
          else persistedChoreRowsRef.current.set(row.id, row);
          if (keepLocal) return;
          const next = applyChoreRowEvent(
            choresRef.current,
            payload.eventType as "INSERT" | "UPDATE" | "DELETE",
            row,
          );
          choresRef.current = next;
          setChores(next);
        },
      )
      .subscribe((status, subscriptionError) => {
        if (status === "SUBSCRIBED")
          void connect().catch((error) =>
            reportRuntimeError("reconnect normalized chores", error, {
              householdId,
            }),
          );
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          reportSupabaseError(
            "subscribe to normalized chores",
            subscriptionError ?? new Error(status),
            {
              householdId,
              status,
            },
          );
        }
      });
    void connect().catch((error) =>
      reportRuntimeError("connect normalized chores", error, { householdId }),
    );
    return () => {
      active = false;
      choresTableReadyRef.current = false;
      setChoresTableReady(false);
      void supabase.removeChannel(channel);
    };
  }, [cloudReady, householdId, loaded, session?.user.id, operationRecoveryVersion]);

  // Retry persistence of the latest intent, never replay completion/points logic.
  const choreWriteFlightRef = useRef<{ scope: string; promise: Promise<void> } | null>(null);
  const persistChoreChanges = useCallback((): Promise<void> => {
    const userId = session?.user.id;
    if (!choresTableReadyRef.current || !householdId || !userId || applyingChartRef.current) return Promise.reject(new Error("Chores are still loading. Try again shortly."));
    const scope = `${userId}:${householdId}`;
    if (choreWriteFlightRef.current?.scope === scope) return choreWriteFlightRef.current.promise;
    const assertScope = () => { if (activeSetupHouseholdRef.current !== householdId || activeUserIdRef.current !== userId || !choresTableReadyRef.current) throw new Error("Your account or household changed."); };
    const persist = async () => {
      while (true) {
      // Calculate after earlier queued mutations finish so a rapid create then
      // delete still observes (and removes) the row created by the first job.
      assertScope();
      // Include server-created random chores and Realtime changes that arrived
      // while an earlier write was queued; an older render must not delete them.
      const plan = planChoreSync(choresRef.current, persistedChoreRowsRef.current, uncertainChoreWritesRef.current);
      if (!plan.upserts.length && !plan.deleteIds.length) return;
      if (plan.upserts.length) {
        plan.upserts.forEach(row => uncertainChoreWritesRef.current.add(row.id));
        const { data: savedRows, error } = await (async () => {
          const write = () => supabase.from("chores").upsert(plan.upserts, { onConflict: "id" });
          const saved = pendingOperations ? await write() : await saveRequest(signal => write().abortSignal(signal));
          if (saved.error) return { data: null, error: saved.error };
          // Write once, then read every saved row without relying on a large
          // mutation representation or replaying the write for each page.
          return fetchAllRowsByIds(plan.upserts.map(row => row.id), ids => supabase.from("chores").select("*").eq("household_id", householdId).in("id", ids), undefined,
            { isCurrent: () => activeSetupHouseholdRef.current === householdId && activeUserIdRef.current === userId && choresTableReadyRef.current });
        })();
        if (error) {
          reportSupabaseError("persist normalized chores", error, {
            householdId,
            count: plan.upserts.length,
          });
          throw error;
        }
        assertScope();
        for (const row of (savedRows ?? []) as ChoreRow[]) {
          const attempted = plan.upserts.find(value => value.id === row.id);
          const current = choresRef.current.find(value => value.id === row.id);
          const local = current ? choreToRow(current) : null;
          persistedChoreRowsRef.current.set(row.id, row);
          uncertainChoreWritesRef.current.delete(row.id);
          // A same-millisecond check/undo still has a newer intent. Its older
          // acknowledgement must not restore the check or revive a deletion.
          if (attempted && local && sameChoreWrite(local, attempted)) choresRef.current = applyChoreRowEvent(choresRef.current, "UPDATE", row);
        }
        setChores(choresRef.current);
      }
      if (plan.deleteIds.length) {
        const remove = () => supabase.from("chores").delete().eq("household_id", householdId).in("id", plan.deleteIds);
        const { error } = pendingOperations ? await remove() : await saveRequest(signal => remove().abortSignal(signal));
        if (error) {
          reportSupabaseError("delete normalized chores", error, {
            householdId,
            count: plan.deleteIds.length,
          });
          throw error;
        }
        assertScope();
        plan.deleteIds.forEach((id) => { persistedChoreRowsRef.current.delete(id); uncertainChoreWritesRef.current.delete(id); });
      }
      }
    };
    const operation = saveFeedback.run(scope, "chore-writes", "Chores", () => persistChoreChanges(), () => pendingOperations ? persist() : chorePersistenceQueueRef.current.then(persist, persist));
    choreWriteFlightRef.current = { scope, promise: operation };
    const clearFlight = () => { if (choreWriteFlightRef.current?.promise === operation) choreWriteFlightRef.current = null; };
    void operation.then(clearFlight, clearFlight);
    chorePersistenceQueueRef.current = operation.catch(() => {});
    return operation;
  }, [householdId, session?.user.id, operationRecoveryVersion]);
  useEffect(() => {
    if (!choresTableReady || !householdId || !session?.user.id || applyingChartRef.current) return;
    void persistChoreChanges().catch(error => reportRuntimeError("persist chores", error, { householdId }));
  }, [chores, choresTableReady, householdId, session?.user.id, persistChoreChanges]);

  const receiveRandomTaskChores = useCallback((rows: ChoreRow[], target: string) => {
    if (activeSetupHouseholdRef.current !== target || !choresTableReadyRef.current) return;
    let next = choresRef.current;
    for (const row of rows) {
      if (row.household_id !== target) continue;
      const existing = next.find((chore) => chore.id === row.id);
      if (existing && Date.parse(existing.updatedAt ?? "") > Date.parse(row.updated_at)) continue;
      const normalized = rowToChore(row);
      persistedChoreRowsRef.current.set(row.id, choreToRow(normalized)!);
      next = applyChoreRowEvent(next, "UPDATE", row);
    }
    if (next !== choresRef.current) { choresRef.current = next; setChores(next); }
  }, []);
  const { tasks: randomTasks, ready: randomTasksReady, loading: randomTasksLoading, error: randomTasksError,
    now: randomTasksNow, create: createRandomTask, claim: claimRandomTask, refresh: refreshRandomTasks } = useRandomTasks(
    loaded && cloudReady && choresTableReady ? householdId : null, session?.user.id ?? null, receiveRandomTaskChores,
  );

  // Nudges live in their own table so acknowledgement is per row and updates
  // immediately on every signed-in device. Never select sent_by: received
  // reminders are deliberately anonymous in the client.
  useEffect(() => {
    if (!householdId || !session?.user.id) {
      setNudges([]);
      setNudgesReady(false);
      return;
    }
    let active = true;
    const channel = supabase.channel(`nudges:${householdId}`);

    const refreshNudges = async () => {
      const { data, error } = await fetchAllRows(() => supabase
        .from("nudges")
        .select("id, to_member_id, chore_id, expense_id, sent_at, seen, seen_at, dismissed_at")
        .eq("household_id", householdId)
        .is("dismissed_at", null), [{ column: "sent_at", ascending: false }, { column: "id", ascending: false }], { isCurrent: () => active });
      if (!active) return;
      if (error) {
        // Preserve the chore inbox and its read/dismiss state until the
        // additive expense target column has been installed.
        if (error.code === "42703") {
          const legacyResult = await fetchAllRows(() => supabase
            .from("nudges")
            .select("id, to_member_id, chore_id, sent_at, seen, seen_at, dismissed_at")
            .eq("household_id", householdId).is("dismissed_at", null), [{ column: "sent_at", ascending: false }, { column: "id", ascending: false }], { isCurrent: () => active });
          if (!active) return;
          if (legacyResult.error) {
            reportSupabaseError("load legacy household nudges", legacyResult.error, { householdId });
            return;
          }
          setNudges((legacyResult.data ?? []).map((row) => ({
            id: row.id,
            toRoommateId: row.to_member_id,
            choreId: row.chore_id,
            sentAt: row.sent_at,
            seen: row.seen ?? false,
            seenAt: row.seen_at ?? undefined,
            dismissedAt: row.dismissed_at ?? undefined,
          })));
          setNudgesReady(true);
          return;
        }
        reportSupabaseError("load household nudges", error, { householdId });
        return;
      }
      setNudges((data ?? []).map((row) => ({
        id: row.id,
        toRoommateId: row.to_member_id,
        choreId: row.chore_id ?? "",
        expenseId: row.expense_id ?? undefined,
        sentAt: row.sent_at,
        seen: row.seen,
        seenAt: row.seen_at ?? undefined,
        dismissedAt: row.dismissed_at ?? undefined,
      })));
      setNudgesReady(true);
    };

    void refreshNudges();
    channel
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "nudges",
          filter: `household_id=eq.${householdId}`,
        },
        () => {
          void refreshNudges();
        }
      )
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          reportSupabaseError(
            "subscribe to household nudges",
            error ?? new Error(status),
            { householdId, status },
          );
        }
      });
    const appStateSubscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshNudges();
    });

    return () => {
      active = false;
      appStateSubscription.remove();
      setNudgesReady(false);
      void supabase.removeChannel(channel);
    };
  }, [householdId, session?.user.id, operationRecoveryVersion]);

  // Load deterministic-chart configuration and keep it live across roommates.
  useEffect(() => {
    if (!householdId || !session?.user.id) {
      setItemDifficulties([]);
      setMemberPreferences([]);
      setCurrentProposedChartState(null);
      setChartApprovals([]);
      return;
    }
    let active = true;
    let requestVersion = 0;
    let deferredApply = false;
    let hydratedAppliedChartId: string | null = null;
    const channel = supabase.channel(`chore-foundation:${householdId}`);

    const refresh = async () => {
      const version = ++requestVersion;
      const [difficultyResult, preferenceResult, chartResult] = await Promise.all([
        fetchAllRows(() => supabase.from("item_difficulty").select("id, household_id, category, item, difficulty").eq("household_id", householdId), undefined, { isCurrent: () => active && version === requestVersion }),
        fetchAllRows(() => supabase.from("member_task_preferences").select("id, household_id, member_id, key, value").eq("household_id", householdId), undefined, { isCurrent: () => active && version === requestVersion }),
        supabase.from("proposed_charts").select("id, household_id, created_by, status, payload, created_at, applied_at").eq("household_id", householdId).in("status", ["pending", "approved"]).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (!active || version !== requestVersion) return;
      if (difficultyResult.error) {
        reportSupabaseError("load item difficulties", difficultyResult.error, { householdId });
      }
      if (preferenceResult.error) {
        reportSupabaseError("load member task preferences", preferenceResult.error, { householdId });
      }
      if (chartResult.error) {
        reportSupabaseError("load proposed chart", chartResult.error, { householdId });
      }
      if (difficultyResult.error || preferenceResult.error || chartResult.error) {
        setChartConfigurationHouseholdId(null);
        throw new Error("Unable to load chore settings. Check your connection and try again.");
      }
      setChartConfigurationHouseholdId(householdId);
      setItemDifficulties((difficultyResult.data ?? []).map((row) => ({
        id: row.id,
        householdId: row.household_id,
        category: row.category as ItemCategory,
        item: row.item,
        difficulty: row.difficulty as Difficulty,
      })));
      setMemberPreferences((preferenceResult.data ?? []).map((row) => ({
        id: row.id,
        householdId: row.household_id,
        memberId: row.member_id,
        key: row.key,
        value: row.value,
      })));
      const row = chartResult.data;
      const chart = row ? {
        id: row.id,
        householdId: row.household_id,
        createdBy: row.created_by,
        status: row.status as ProposedChart["status"],
        payload: row.payload as ProposedChart["payload"],
        createdAt: row.created_at,
        appliedAt: row.applied_at,
      } as ProposedChart : null;
      setCurrentProposedChartState(chart);
      if (chart) {
        const { data: approvalRows, error: approvalsError } = await fetchAllRows(() => supabase
          .from("proposed_chart_approvals")
          .select("id, proposed_chart_id, member_id, approved, approved_at")
          .eq("proposed_chart_id", chart.id), undefined, { isCurrent: () => active && version === requestVersion });
        if (approvalsError) {
          reportSupabaseError("load proposed chart approvals", approvalsError, {
            householdId,
            chartId: chart.id,
          });
          if (!active || version !== requestVersion) return;
          setChartConfigurationHouseholdId(null);
          throw new Error("Unable to load all chart approvals. Please try again.");
        }
        if (!active || version !== requestVersion) return;
        setChartApprovals((approvalRows ?? []).map((approval) => ({
          id: approval.id,
          proposedChartId: approval.proposed_chart_id,
          memberId: approval.member_id,
          approved: approval.approved,
          approvedAt: approval.approved_at,
        })));
      } else {
        setChartApprovals([]);
      }

      if (chart?.status === "approved") {
        setLiveChartState(chart.payload.assignments);
        if (!choresTableReadyRef.current || !roommatesRef.current.length) return;
        if (chart.appliedAt) {
          // Another member may have applied the chart while this connection
          // missed its chore events. "Already applied" must still hydrate it.
          if (hydratedAppliedChartId !== chart.id) {
            const baseline = new Map(persistedChoreRowsRef.current);
            const { data, error } = await fetchAllRows(() => supabase.from("chores").select("*").eq("household_id", householdId), [{ column: "created_at" }, { column: "id" }], { isCurrent: () => active && version === requestVersion });
            if (error) throw error;
            if (!active || version !== requestVersion) return;
            const rows = (data ?? []) as ChoreRow[];
            const merged = mergeChoreSnapshot(choresRef.current, baseline, rows, uncertainChoreWritesRef.current);
            persistedChoreRowsRef.current = new Map(rows.map(record => [record.id, record]));
            choresRef.current = merged;
            setChores(merged);
            hydratedAppliedChartId = chart.id;
          }
          return;
        }
        if (applyingChartRef.current) { deferredApply = true; return; }
        if (chart.payload.version !== 2) return; // Legacy charts require an explicit rebuild.
        applyingChartRef.current = true;
        setChoreChartApplying(true);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 20_000);
        try {
          await Promise.race([
            chorePersistenceQueueRef.current,
            new Promise<never>((_, reject) => controller.signal.addEventListener("abort", () => reject(new Error("Saving the chart timed out. Check your connection and try again.")), { once: true })),
          ]);
          if (!active) return;
          const anchors = materializeApprovedChart({
            payload: chart.payload, chores: choresRef.current, members: roommatesRef.current,
            householdId, chartId: chart.id, creatorId: chart.createdBy,
            now: choreNow(), timezone: timezoneRef.current,
          });
          const { error } = await supabase.rpc("apply_approved_chore_chart", {
            target_chart_id: chart.id,
            chore_rows: anchors.map(choreToRow),
          }).abortSignal(controller.signal);
          if (error) throw error;
          const { data, error: loadError } = await fetchAllRows(() => supabase.from("chores").select("*").eq("household_id", householdId), [{ column: "created_at" }, { column: "id" }], { signal: controller.signal, isCurrent: () => active });
          if (loadError) throw loadError;
          if (!active) return;
          const rows = (data ?? []) as ChoreRow[];
          persistedChoreRowsRef.current = new Map(rows.map((record) => [record.id, record]));
          choresRef.current = rows.map(rowToChore);
          setChores(choresRef.current);
          hydratedAppliedChartId = chart.id;
          // This is a successful apply RPC on this device, rather than a
          // unique household-wide chart count (the RPC is idempotent).
          if (!trackedChartApplicationsRef.current.has(chart.id)) {
            trackedChartApplicationsRef.current.add(chart.id);
            track.chorePlanApplied({
              source: "generated",
              chore_count_bucket: analyticsCountBucket(anchors.length),
            });
          }
          setAppAlerts((alerts) => alerts.filter((alert) => alert.id !== `chart-apply:${chart.id}`));
          if (version === requestVersion) setCurrentProposedChartState({ ...chart, appliedAt: new Date().toISOString() });
        } catch (error) {
          reportRuntimeError("apply approved chore chart", error, { householdId, chartId: chart.id });
          upsertInformationalAlerts([{
            id: `chart-apply:${chart.id}`, type: "planner", title: "Chore chart needs attention",
            message: error && typeof error === "object" && "message" in error ? String(error.message) : "Reopen the planner to review and rebuild this chart.",
            createdAt: new Date().toISOString(), relatedEntityId: chart.id,
            relatedEntityType: "chore-chart", deduplicationKey: `chart-apply:${chart.id}`, severity: "attention",
          }]);
          throw error;
        } finally {
          clearTimeout(timeout);
          applyingChartRef.current = false;
          setChoreChartApplying(false);
          // An effect/household change may have deferred its own application.
          if (!active || deferredApply) {
            deferredApply = false;
            void refreshChartStateRef.current?.().catch((error) => {
              reportRuntimeError("refresh deferred chore chart", error);
            });
          }
        }
      }
    };

    const refreshSafely = () => { void refresh().catch(error => reportRuntimeError("refresh chore settings", error, { householdId })); };
    refreshChartStateRef.current = refresh;
    if (Platform.OS === "web" && typeof window !== "undefined") window.addEventListener("focus", refreshSafely);
    const chartAppStateSubscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh().catch((error) => reportRuntimeError("refresh chore settings", error, { householdId }));
    });
    refresh().catch((error) => {
      reportRuntimeError("refresh deterministic chart state", error, { householdId });
    });
    for (const table of ["item_difficulty", "member_task_preferences", "proposed_charts", "proposed_chart_approvals"] as const) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `household_id=eq.${householdId}` },
        () => {
          refresh().catch((error) => {
            reportRuntimeError("refresh deterministic chart state", error, {
              householdId,
              table,
            });
          });
        },
      );
    }
    channel.subscribe((status, error) => {
      if (status === "SUBSCRIBED") refreshSafely();
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        reportSupabaseError("subscribe to deterministic chart state", error ?? new Error(status), {
          householdId,
          status,
        });
      }
    });
    return () => {
      active = false;
      chartAppStateSubscription.remove();
      if (Platform.OS === "web" && typeof window !== "undefined") window.removeEventListener("focus", refreshSafely);
      if (refreshChartStateRef.current === refresh) refreshChartStateRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [choresTableReady, householdId, memberRosterKey, session?.user.id, upsertInformationalAlerts, operationRecoveryVersion]);

  const addChore = useCallback((chore: Omit<Chore, "id"> & { id?: string }) => {
    if (applyingChartRef.current) return null;
    const activeMemberIds = new Set(roommates.map((roommate) => roommate.id));
    if (
      !chore.title.trim() ||
      !Number.isFinite(new Date(chore.dueDate).getTime()) ||
      (chore.assignedTo && !activeMemberIds.has(chore.assignedTo)) ||
      (chore.householdId && chore.householdId !== householdId)
    ) {
      return null;
    }
    if (
      chore.assignmentMode === "round-robin" &&
      !(chore.roundRobinParticipantIds ?? []).some((id) => activeMemberIds.has(id))
    ) {
      return null;
    }
    if (
      chore.sourceKey &&
      choresRef.current.some((item) => item.sourceKey === chore.sourceKey)
    ) {
      return null;
    }

    const id = chore.id ?? makeId();
    const now = new Date().toISOString();
    const next: Chore = {
      ...chore,
      id,
      householdId: chore.householdId ?? householdId ?? undefined,
      creatorId: chore.creatorId ?? session?.user.id ?? currentUserId,
      assignmentMode: chore.assignmentMode ?? "specific-person",
      initialDueDate: chore.initialDueDate ?? chore.dueDate,
      nextDueDate: chore.nextDueDate ?? chore.dueDate,
      scheduledDate: chore.scheduledDate ?? choreLocalDateKey(chore.dueDate),
      initialScheduledDate:
        chore.initialScheduledDate ??
        choreLocalDateKey(chore.initialDueDate ?? chore.dueDate),
      monthlyAnchorDay:
        chore.monthlyAnchorDay ??
        Number(choreLocalDateKey(chore.initialDueDate ?? chore.dueDate).slice(-2)),
      roundRobinCursor: chore.roundRobinCursor ?? 0,
      occurrenceIndex: chore.occurrenceIndex ?? 0,
      recurrenceSeriesId: chore.recurring
        ? chore.recurrenceSeriesId ?? id
        : undefined,
      createdAt: chore.createdAt ?? now,
      updatedAt: now,
    };
    next.choreDefinitionId = choreDefinitionId(next);
    next.choreDefinition = { ...definitionFromChore(next), updatedAt: now };
    const related = choresRef.current.filter(item => sameChore(item, next));
    if (related.length && !isHost && !related.some(item => item.assignedTo === currentUserId || item.creatorId === currentUserId)) return null;
    const existingOpen = related.filter(item => !item.completed && !item.skippedAt).sort((a,b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id))[0];
    const updated = materializeRecurringOccurrences(
      [...choresRef.current.map(item => sameChore(item, next) ? { ...item, choreDefinition: next.choreDefinition, updatedAt: now } : item),
        ...(existingOpen ? [] : [next])], choreNow(), now, resolvedHouseholdTimezone, roommates.map(member => member.id),
    );
    choresRef.current = updated;
    setChores(updated);
    track.choreCreated({ recurring: Boolean(chore.recurring) });
    if (!existingOpen && (!chore.creatorId || chore.creatorId === currentUserId)) prepareItemNameAnalytics("chore", "manual", [chore.title])();
    return existingOpen?.id ?? id;
  }, [currentUserId, householdId, isHost, roommates, resolvedHouseholdTimezone, session?.user.id]);

  const activeSweet = useMemo(
    () => memberships.find((membership) => membership.sweetId === householdId) ?? null,
    [householdId, memberships],
  );

  const permissionsForChore = useCallback((chore: Chore) =>
    resolveChorePermissions({
      currentUserId: session?.user.id ?? "",
      isActiveMember: isActiveSweetMember(activeSweet, householdId, session?.user.id),
      isOwner: isHost,
      chore,
    }),
  [activeSweet, householdId, isHost, session?.user.id]);

  const canManageChore = useCallback((chore: Chore) =>
    permissionsForChore(chore).canEdit,
  [permissionsForChore]);

  const updateChore = useCallback((
    id: string,
    updates: Partial<Omit<Chore, "id">>,
  ): boolean => {
    if (applyingChartRef.current) return false;
    const current = choresRef.current.find((chore) => chore.id === id);
    if (!current || current.completed || !canManageChore(current)) return false;
    const candidate: Chore = {
      ...current,
      ...updates,
      id: current.id,
      householdId: current.householdId ?? householdId ?? undefined,
      creatorId: current.creatorId,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
      assignmentLocked: current.assignmentLocked || ["assignedTo", "assignmentMode", "roundRobinParticipantIds", "excludedParticipantIds", "dueDate", "recurring"].some((key) => Object.prototype.hasOwnProperty.call(updates, key)),
    };
    if (updates.dueDate && updates.dueDate !== current.dueDate) {
      const previousScheduledDate = choreScheduledDate(current);
      candidate.scheduledDate = updates.scheduledDate ?? householdDateKey(new Date(updates.dueDate), resolvedHouseholdTimezone);
      // Moving a recurring occurrence to a different calendar date orphans
      // it from the series' regular walk: the next materialization pass
      // would otherwise see the original slot as still empty and generate
      // a phantom duplicate there. Excluding the vacated date prevents that.
      if (candidate.recurring && candidate.scheduledDate !== previousScheduledDate) {
        candidate.excludedOccurrenceDates = [
          ...new Set([...(candidate.excludedOccurrenceDates ?? []), previousScheduledDate]),
        ];
      }
    }
    const activeMemberIds = new Set(roommates.map((roommate) => roommate.id));
    if (
      !candidate.title.trim() ||
      !Number.isFinite(new Date(candidate.dueDate).getTime()) ||
      (candidate.assignedTo && !activeMemberIds.has(candidate.assignedTo)) ||
      (candidate.householdId && candidate.householdId !== householdId) ||
      (candidate.assignmentMode === "round-robin" &&
        !(candidate.roundRobinParticipantIds ?? []).some((memberId) =>
          activeMemberIds.has(memberId),
        ))
    ) {
      return false;
    }
    candidate.choreDefinitionId = choreDefinitionId(candidate);
    candidate.choreDefinition = {
      ...definitionFromChore(candidate),
      anchorDate: candidate.scheduledDate ?? choreScheduledDate(candidate),
      anchorDueDate: candidate.dueDate,
      updatedAt: candidate.updatedAt!,
    };
    const merged = choresRef.current.map(chore => {
      if (chore.id !== id && !sameChore(chore, current) && !sameChore(chore, candidate)) return chore;
      const next = chore.id === id ? candidate : chore;
      return { ...next, choreDefinitionId: candidate.choreDefinitionId,
        choreDefinition: candidate.choreDefinition,
        // This is an explicit manual edit of the selected obligation. Preserve
        // other occurrences; do not silently undo its requested assignee/date.
        updatedAt: candidate.updatedAt };
    });
    const next = materializeRecurringOccurrences(merged, choreNow(), candidate.updatedAt, resolvedHouseholdTimezone, [...activeMemberIds]);
    choresRef.current = next;
    setChores(next);
    return true;
  }, [canManageChore, householdId, roommates, resolvedHouseholdTimezone]);

  const addChores = useCallback((newChores: (Omit<Chore, "id"> & { id?: string })[]): number => {
    if (applyingChartRef.current) return 0;
    const current = choresRef.current;
    const sourceKeys = new Set(current.flatMap((chore) => chore.sourceKey ? [chore.sourceKey] : []));
    const definitionIds = new Set(current.map(chore => choreDefinitionId(chore)));
    const accepted: Chore[] = [];
    for (const chore of newChores) {
      if ((chore.sourceKey && sourceKeys.has(chore.sourceKey)) || (chore.choreDefinitionId && definitionIds.has(chore.choreDefinitionId))) continue;
      if (chore.sourceKey) sourceKeys.add(chore.sourceKey);
      if (chore.choreDefinitionId) definitionIds.add(chore.choreDefinitionId);
      const id = chore.id ?? makeId();
      const now = new Date().toISOString();
      accepted.push({
        ...chore,
        id,
        householdId: chore.householdId ?? householdId ?? undefined,
        creatorId: chore.creatorId ?? session?.user.id ?? currentUserId,
        assignmentMode: chore.assignmentMode ?? "specific-person",
        initialDueDate: chore.initialDueDate ?? chore.dueDate,
        nextDueDate: chore.nextDueDate ?? chore.dueDate,
        scheduledDate: chore.scheduledDate ?? choreLocalDateKey(chore.dueDate),
        initialScheduledDate:
          chore.initialScheduledDate ??
          choreLocalDateKey(chore.initialDueDate ?? chore.dueDate),
        monthlyAnchorDay:
          chore.monthlyAnchorDay ??
          Number(choreLocalDateKey(chore.initialDueDate ?? chore.dueDate).slice(-2)),
        roundRobinCursor: chore.roundRobinCursor ?? 0,
        occurrenceIndex: chore.occurrenceIndex ?? 0,
        recurrenceSeriesId: chore.recurring
          ? chore.recurrenceSeriesId ?? id
          : undefined,
        createdAt: chore.createdAt ?? now,
        updatedAt: now,
      });
    }
    if (accepted.length) {
      const next = materializeRecurringOccurrences([...current, ...accepted], choreNow(), new Date().toISOString(), resolvedHouseholdTimezone, roommatesRef.current.map(member => member.id));
      choresRef.current = next;
      setChores(next);
      track.choreBatchCreated({
        source: "bulk",
        chore_count_bucket: analyticsCountBucket(accepted.length),
      });
    }
    return accepted.length;
  }, [currentUserId, householdId, resolvedHouseholdTimezone, session?.user.id]);

  // Apply an explicit desired state. Repeated completion intents are no-ops,
  // preventing delayed presses/realtime rerenders from reversing the result or
  // awarding points twice.
  const setChoreCompleted = useCallback((id: string, completed: boolean, pickupBy?: string) => {
    if (applyingChartRef.current) return;
    const chore = choresRef.current.find((c) => c.id === id);
    const allowed = Boolean(chore) && permissionsForChore(chore!).canComplete;
    logChorePermissionCheck("complete", {
      choreId: id,
      currentUserId: session?.user.id,
      householdId,
      isActiveMember: isActiveSweetMember(activeSweet, householdId, session?.user.id),
      isOwner: isHost,
      allowed,
    });
    if (!chore || chore.skippedAt || !allowed || (pickupBy && pickupBy !== currentUserId)) return;
    const transition = choreCompletionTransition(
      chore.completed,
      completed,
      chore.points,
    );
    if (!transition.changed) return;
    if (completed) {
      track.choreCompleted({ recurring: Boolean(chore.recurring) });
    } else {
      track.choreUndone({ recurring: Boolean(chore.recurring) });
    }
    if (completed) {
      void removeMappedReminderIfPresent(currentUserId, id).catch(error => reportRuntimeError("remove completed chore reminder", error, { choreId: id }));
    }
    const delta = transition.pointsDelta;
    const completedAt = choreNow().toISOString();

    const nextChores = materializeRecurringOccurrences(
      choresRef.current.map(candidate => candidate.id === id ? {
        ...candidate, completed, completionRevision: (candidate.completionRevision ?? 0) + 1,
        completedAt: completed ? completedAt : undefined,
        completedByUserId: completed ? currentUserId : undefined,
        nextOccurrenceId: undefined, updatedAt: completedAt,
      } : candidate), choreNow(), completedAt, resolvedHouseholdTimezone,
      roommatesRef.current.map(member => member.id),
    );
    choresRef.current = nextChores;
    setChores(nextChores);
    const nextRoommates = roommatesRef.current.map((r) => {
      const earned = pickupBy && completed
        ? (r.id === pickupBy ? chore.points + 25 : 0)
        : (r.id === chore.assignedTo ? delta : 0);
      return earned ? { ...r, points: r.points + earned, weeklyPoints: r.weeklyPoints + earned } : r;
    });
    roommatesRef.current = nextRoommates;
    setRoommates(nextRoommates);

    // Completion is a high-value interaction: update the canonical cloud
    // snapshot immediately instead of waiting for the generic deferred cache
    // writer. The queue keeps rapid completions ordered and always writes the
    // newest combined chore/score state.
    latestSharedStateRef.current = {
      ...latestSharedStateRef.current,
      chores: nextChores,
      roommates: nextRoommates,
    };
    if (cloudReady && householdId && session?.user.id) {
      if (pendingOperations) {
        const state = normalizedCollectionsReady ? withoutNormalizedCollections(latestSharedStateRef.current) : latestSharedStateRef.current;
        const rows = planChoreSync(nextChores, persistedChoreRowsRef.current, uncertainChoreWritesRef.current).upserts;
        const steps = [
          { name: "chores", rpc: false, method: "POST", body: rows, query: [["on_conflict", "id"]] as [string, string][], prefer: "resolution=merge-duplicates", accept: "" },
          { name: "household_states", rpc: false, method: "POST", body: { household_key: householdId, household_id: householdId, state, updated_by: session.user.id, updated_at: completedAt }, query: [] as [string, string][], prefer: "resolution=merge-duplicates", accept: "" },
        ];
        void pendingOperations.submitBatch(steps, `${session.user.id}:${householdId}`).then(result => {
          if (result.status >= 300) throw new Error("Your completion is saved on this device and waiting to sync.");
        }).catch(error => reportRuntimeError("save completed chore state", error, { householdId, choreId: id }));
      } else void persistSharedSnapshot().catch(error => reportRuntimeError("save completed chore state", error, { householdId, choreId: id }));
    }
  }, [activeSweet, cloudReady, currentUserId, householdId, isHost, normalizedCollectionsReady, permissionsForChore, roommates, resolvedHouseholdTimezone, session?.user.id, persistSharedSnapshot]);

  const completeChore = useCallback((id: string) => {
    if (applyingChartRef.current) return;
    const chore = choresRef.current.find((candidate) => candidate.id === id);
    if (chore) setChoreCompleted(id, !chore.completed);
  }, [setChoreCompleted]);

  const pickUpChore = useCallback((choreId: string, completedById: string) => {
    if (applyingChartRef.current) return;
    const chore = choresRef.current.find((candidate) => candidate.id === choreId);
    if (!chore || chore.completed || chore.skippedAt) return;
    // Compute the pickup reward before the completion batch reaches device storage.
    setChoreCompleted(choreId, true, completedById);
  }, [setChoreCompleted]);

  const deleteChore = useCallback((
    id: string,
    scope: RecurringChoreDeleteScope = "occurrence",
  ): boolean => {
    if (applyingChartRef.current) return false;
    const target = choresRef.current.find((chore) => chore.id === id);
    if (!target || !permissionsForChore(target).canDelete) return false;
    const changedAt = choreNow().toISOString();
    const next = deleteRecurringChore(
      choresRef.current,
      target,
      scope,
      changedAt,
    );
    choresRef.current = next;
    setChores(next);
    track.choreDeleted({ recurring: Boolean(target.recurring) });
    return true;
  }, [permissionsForChore]);

  const canManageExpense = useCallback(
    (expense: Expense) => mayManageExpense(expense, currentUserId, isHost),
    [currentUserId, isHost],
  );
  const canEditExpense = useCallback(
    (expense: Expense) => mayEditExpense(expense, currentUserId),
    [currentUserId],
  );
  const addExpense = useCallback(async (input: Omit<Expense, "id">, draftId?: string) => {
    if (!householdId || !session?.user.id) throw new Error("Your Sweet is still loading.");
    if (input.shoppingSource && input.shoppingSource.householdId !== householdId) throw new Error("This Shopping source belongs to a different Sweet.");
    const expense = canonicalExpense({ ...input, id: draftId ?? makeId(), creatorId: currentUserId, paidBack: {}, repaymentCents: {}, repayments: [], financialHistory: false, manuallySettled: false, voidedAt: undefined, voidedBy: undefined, settled: false }, new Set([...roommates.map(member => member.id), ...Object.keys(input.guestPeople ?? {})]));
    // Server owns identity metadata and timestamps. Keeping these out of the
    // payload also lets a repeated Send reuse a durable pending create command.
    const { id, creatorId: _creator, createdAt: _created, updatedAt: _updated, version: _version, resolvedAt: _resolved, ...payload } = expense;
    payload.settled = allExpenseSharesPaid(expense);
    // A shopping conversion can contain another roommate's entries. Only names
    // authored by this actor are eligible; list titles/peer entries are excluded.
    const itemIds = new Set(input.shoppingSource?.shoppingItemIds ?? []);
    const ownItemNames = shoppingItemsRef.current.filter(item => itemIds.has(item.id) && item.addedBy === currentUserId).map(item => item.name);
    const reportNames = prepareItemNameAnalytics("expense", input.shoppingSource ? "shopping" : "manual",
      input.shoppingSource ? ownItemNames : [expense.title]);
    const result = await mutateExpense("create", id, payload);
    reportNames();
    return result.id;
  }, [currentUserId, householdId, roommates, session?.user.id, mutateExpense]);
  const updateExpense = useCallback(async (id: string, updates: Partial<Omit<Expense, "id">>) => {
    const current = expensesRef.current.find(expense => expense.id === id);
    if (!current || current.voidedAt || !canEditExpense(current)) throw new Error("You can’t edit this expense. It may have changed or been removed.");
    if (updates.version !== undefined && updates.version !== current.version) throw new Error("This expense changed while you were editing. Close the form and reopen the latest details before saving.");
    const candidate = { ...current, ...updates };
    if (JSON.stringify(candidate.shoppingSource) !== JSON.stringify(current.shoppingSource)) throw new Error("The Shopping source cannot be changed after creating an IOU.");
    const financialChange = expenseFinancialSignature(current) !== expenseFinancialSignature(candidate);
    if (current.shoppingSource && (candidate.amountCents !== current.amountCents || candidate.amount !== current.amount)) throw new Error("The purchase total is linked to Shopping and cannot be changed after conversion.");
    if (hasExpensePayments(current) && financialChange) throw new Error("Payment details are locked after a repayment or settlement. You can still edit the title, category, or notes.");
    if (candidate.shoppingSource && candidate.shoppingSource.householdId !== householdId) throw new Error("This Shopping source belongs to a different Sweet.");
    const normalized = financialChange ? canonicalExpense(candidate, new Set([...roommates.map(member => member.id), ...Object.keys(candidate.guestPeople ?? {})])) : candidate;
    const payload: Record<string, unknown> = { title: normalized.title, category: normalized.category, notes: normalized.notes ?? "" };
    if (financialChange) Object.assign(payload, {
      amount: normalized.amount, amountCents: normalized.amountCents, paidBy: normalized.paidBy,
      sharedWith: normalized.sharedWith, splits: normalized.splits, allocations: normalized.allocations,
      splitMode: normalized.splitMode, date: normalized.date,
    });
    await mutateExpense("update", id, payload, current.version ?? null);
    return true;
  }, [canEditExpense, householdId, roommates, mutateExpense]);
  const settleExpense = useCallback(async (id: string) => {
    const current = expensesRef.current.find(expense => expense.id === id);
    if (!current || current.voidedAt || !canManageExpense(current)) throw new Error("You can’t settle this expense. It may have changed or been removed.");
    if (current.settled) return false;
    await mutateExpense("settle", id, {}, current.version ?? null);
    return true;
  }, [canManageExpense, mutateExpense]);
  const deleteExpense = useCallback(async (id: string) => {
    const current = expensesRef.current.find(expense => expense.id === id);
    if (!current || !canManageExpense(current)) throw new Error("You can’t void this expense. It may have changed or been removed.");
    if (current.voidedAt) return false;
    await mutateExpense("delete", id, {}, current.version ?? null);
    return true;
  }, [canManageExpense, mutateExpense]);
  const restoreExpense = useCallback(async (id: string) => {
    const current = expensesRef.current.find(expense => expense.id === id);
    if (!current || !canManageExpense(current)) throw new Error("You can’t restore this expense.");
    if (!current.voidedAt) return false;
    await mutateExpense("restore", id, {}, current.version ?? null);
    return true;
  }, [canManageExpense, mutateExpense]);
  const settleExpensePair = useCallback(async (personId: string, obligations: NetObligation[], anchorId: string) => {
    if (!expensesTableReadyRef.current || !currentUserId || personId === currentUserId || !roommates.some(person => person.id === personId)) throw new Error("Refresh Expenses before settling with this roommate.");
    const pair = expensePairBalances(expensesRef.current, currentUserId).find(pair => pair.personId === personId);
    if (!pair || JSON.stringify(pair.obligations) !== JSON.stringify(obligations) || !obligations.some(item => item.expenseId === anchorId)) throw new Error("These balances changed. Close this sheet and review the current amounts.");
    await mutateExpense("net_settle", anchorId, { personId, obligations, amountCents: Math.abs(pair.netCents), title: `Settle up with ${roommates.find(person => person.id === personId)?.name ?? "roommate"}` });
  }, [currentUserId, roommates, mutateExpense]);
  const markPersonPaid = useCallback(async (expenseId: string, personId: string, amountCents?: number, date?: string) => {
    const current = expensesRef.current.find(expense => expense.id === expenseId);
    if (!current || (personId !== currentUserId && !(current.guestPeople?.[personId] && canManageExpense(current)))) throw new Error("You can record only your own repayment or an outside person’s repayment on an expense you manage.");
    if (current.voidedAt || current.settled || expenseRemainingCents(current, personId) <= 0) return false;
    const amount = amountCents ?? expenseRemainingCents(current, personId);
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > expenseRemainingCents(current, personId)) throw new Error("Enter a positive repayment no larger than your remaining share.");
    if (date !== undefined && (normalizeExpenseDate(date) !== date)) throw new Error("Enter the repayment date as YYYY-MM-DD.");
    await mutateExpense("repay", expenseId, { amountCents: amount, ...(date ? { date } : {}), ...(personId !== currentUserId ? { participantId: personId } : {}) });
    return true;
  }, [currentUserId, mutateExpense, canManageExpense]);
  const reopenExpense = useCallback(async (id: string) => {
    const current = expensesRef.current.find(expense => expense.id === id);
    if (!current || current.voidedAt || !canManageExpense(current)) throw new Error("You can’t reopen this expense.");
    if (!current.manuallySettled) return false;
    await mutateExpense("reopen", id, {}, current.version ?? null);
    return true;
  }, [canManageExpense, mutateExpense]);
  const undoPersonPaid = useCallback(async (id: string, paymentId?: string) => {
    const current = expensesRef.current.find(expense => expense.id === id);
    if (!current || current.voidedAt || !current.repayments?.some(payment => (payment.recordedBy ?? payment.actorId) === currentUserId && !payment.reversedAt && expensePaidCents(current, payment.actorId) > 0)) return false;
    if (current.manuallySettled) throw new Error("This IOU was settled in full. Ask its payer, creator, or host to reopen it before correcting your repayment.");
    const selectedPaymentId = paymentId ?? current.repayments?.filter(payment => (payment.recordedBy ?? payment.actorId) === currentUserId && !payment.reversedAt).sort((left, right) => right.recordedAt.localeCompare(left.recordedAt) || right.id.localeCompare(left.id))[0]?.id;
    if (!selectedPaymentId) throw new Error("Refresh your repayment records before choosing one to reverse.");
    if (!current.repayments?.some(payment => payment.id === selectedPaymentId && (payment.recordedBy ?? payment.actorId) === currentUserId && !payment.reversedAt)) throw new Error("Only one of your own recorded repayments can be reversed.");
    const payment = current.repayments!.find(entry => entry.id === selectedPaymentId)!;
    if (payment.settlementId) {
      await mutateExpense("net_undo", id, { settlementId: payment.settlementId, title: "Reverse net settlement" });
      return true;
    }
    await mutateExpense("undo_repay", id, { paymentId: selectedPaymentId, ...(current.guestPeople?.[payment.actorId] ? { participantId: payment.actorId } : {}) });
    return true;
  }, [currentUserId, mutateExpense]);

  const recordShoppingVersions = useCallback((
    kind: "list" | "item",
    ids: string[],
    deleted = false,
  ) => {
    if (!ids.length) return;
    const actor = session?.user.id ?? "local";
    const version = `${Date.now().toString().padStart(13, "0")}:${actor}:${Math.random()
      .toString(36)
      .slice(2, 9)}`;
    const current = shoppingSyncMetaRef.current;
    const versionKey = kind === "list" ? "listVersions" : "itemVersions";
    const deletedKey = kind === "list" ? "deletedLists" : "deletedItems";
    const next: ShoppingSyncMeta = {
      ...current,
      [versionKey]: { ...current[versionKey] },
      [deletedKey]: { ...current[deletedKey] },
    };
    ids.forEach((id) => {
      if (deleted) {
        next[deletedKey][id] = version;
        delete next[versionKey][id];
      } else {
        next[versionKey][id] = version;
        delete next[deletedKey][id];
      }
    });
    shoppingSyncMetaRef.current = next;
    setShoppingSyncMeta(next);
  }, [session?.user.id]);

  const addShoppingList = useCallback(async (name: string, plannedDate?: string, plannedTime?: string, draftId?: string) => {
    const actor = session?.user.id, target = householdId;
    const assertScope = () => {
      if (!actor || !target || activeUserIdRef.current !== actor || activeSetupHouseholdRef.current !== target)
        throw new Error("Your account or household changed. Reopen Shopping and try again.");
    };
    assertScope();
    if (!shoppingListsTableReadyRef.current) throw new Error("Shopping is still loading. Please try again.");
    const id = draftId ?? makeId();
    recordShoppingVersions("list", [id]);
    const existing = shoppingListsRef.current.find(list => list.id === id);
    const newList: ShoppingList = { ...existing, id, name, plannedDate, plannedTime };
    const others = shoppingListsRef.current.filter(list => list.id !== id);
    const next = existing ? shoppingListsRef.current.map(list => list.id === id ? newList : list)
      : withShoppingOrder([...others.filter(list => list.pinned), newList, ...others.filter(list => !list.pinned)]);
    shoppingListsRef.current = next;
    setShoppingLists(next);
    await shoppingListsTableReadyRef.flush();
    assertScope();
    track.shoppingListCreated();
    return id;
  }, [recordShoppingVersions, householdId, session?.user.id]);

  // Accept whatever id order the DraggableFlatList emits, then re-partition
  // pinned-first / unpinned-second while preserving the user's relative order
  // within each group. `shoppingLists` is the ONLY source of truth for the
  // rendered order — consumers pass it directly to DraggableFlatList (no
  // per-render re-sort).
  const reorderShoppingLists = useCallback((newIds: string[]) => {
    recordShoppingVersions("list", newIds);
    setShoppingLists((prev) => {
      const byId = new Map(prev.map((l) => [l.id, l]));
      // Rebuild in the exact order the drag emitted, keeping every list.
      const reordered: ShoppingList[] = [];
      newIds.forEach((id) => {
        const l = byId.get(id);
        if (l) {
          reordered.push(l);
          byId.delete(id);
        }
      });
      // Defensive: append any list that wasn't in newIds (shouldn't happen).
      byId.forEach((l) => reordered.push(l));
      // Enforce the pinned-first partition after the drag.
      const pinnedArr = reordered.filter((l) => l.pinned);
      const unpinnedArr = reordered.filter((l) => !l.pinned);
      return withShoppingOrder([...pinnedArr, ...unpinnedArr]);
    });
  }, [recordShoppingVersions]);

  const pinShoppingList = useCallback((id: string, pinned: boolean) => {
    recordShoppingVersions("list", [id]);
    setShoppingLists((prev) => {
      const target = prev.find((l) => l.id === id);
      if (!target) return prev;
      const updated: ShoppingList = { ...target, pinned };
      const others = prev.filter((l) => l.id !== id);
      const pinnedArr = others.filter((l) => l.pinned);
      const unpinnedArr = others.filter((l) => !l.pinned);
      // Pin: move to the TOP of the pinned partition.
      // Unpin: move to the TOP of the unpinned partition.
      return withShoppingOrder(pinned
        ? [updated, ...pinnedArr, ...unpinnedArr]
        : [...pinnedArr, updated, ...unpinnedArr]);
    });
  }, [recordShoppingVersions]);

  const deleteShoppingList = useCallback((id: string) => {
    recordShoppingVersions("list", [id], true);
    recordShoppingVersions(
      "item",
      shoppingItemsRef.current.filter((item) => item.listId === id).map((item) => item.id),
      true,
    );
    shoppingListsRef.current = shoppingListsRef.current.filter((list) => list.id !== id);
    shoppingItemsRef.current = shoppingItemsRef.current.filter((item) => item.listId !== id);
    setShoppingLists(shoppingListsRef.current);
    setShoppingItems(shoppingItemsRef.current);
  }, [recordShoppingVersions]);

  const addShoppingItem = useCallback(async (item: Omit<ShoppingItem, "id">, draftId?: string) => {
    const actor = session?.user.id, target = householdId;
    const assertScope = () => {
      if (!actor || !target || activeUserIdRef.current !== actor || activeSetupHouseholdRef.current !== target)
        throw new Error("Your account or household changed. Reopen Shopping and try again.");
    };
    assertScope();
    if (!shoppingListsTableReadyRef.current || !shoppingItemsTableReadyRef.current)
      throw new Error("Shopping is still loading. Please try again.");
    if (!shoppingListsRef.current.some(list => list.id === item.listId)) throw new Error("This list is no longer available.");
    const id = draftId ?? makeId();
    const reportName = item.addedBy === actor ? prepareItemNameAnalytics("shopping", "manual", [item.name]) : () => {};
    recordShoppingVersions("item", [id]);
    const existing = shoppingItemsRef.current.some(entry => entry.id === id);
    const next = existing ? shoppingItemsRef.current.map(entry => entry.id === id ? { ...entry, ...item, id } : entry)
      : withShoppingOrder([...shoppingItemsRef.current, { ...item, id }]);
    shoppingItemsRef.current = next;
    setShoppingItems(next);
    await shoppingListsTableReadyRef.flush();
    assertScope();
    await shoppingItemsTableReadyRef.flush();
    assertScope();
    track.shoppingItemAdded();
    reportName();
    return id;
  }, [recordShoppingVersions, householdId, session?.user.id]);

  const addSelectedEssentialsToShopping = useCallback(
    async (selection: EssentialShortlist): Promise<EssentialShoppingTransferResult> => {
      const transferScope = householdId;
      if (!transferScope || !shoppingListsTableReadyRef.current || !shoppingItemsTableReadyRef.current)
        throw new Error("Shopping is still loading. Please try again.");
      const transfer = transferEssentialsToShopping({
        selection,
        catalog: ESSENTIAL_CATALOG,
        lists: shoppingListsRef.current,
        items: shoppingItemsRef.current,
        addedBy: currentUserId,
        makeId,
      });
      const newItemIds = new Set(transfer.createdItemIds);
      const reportNames = prepareItemNameAnalytics("shopping", "essentials", transfer.items.filter(item => newItemIds.has(item.id)).map(item => item.name));
      if (transfer.createdListIds.length) {
        recordShoppingVersions("list", transfer.createdListIds);
      }
      if (transfer.createdItemIds.length) {
        recordShoppingVersions("item", transfer.createdItemIds);
      }
      if (
        transfer.createdListIds.length ||
        transfer.createdItemIds.length
      ) {
        shoppingListsRef.current = withShoppingOrder(transfer.lists);
        shoppingItemsRef.current = withShoppingOrder(transfer.items);
        setShoppingLists(shoppingListsRef.current);
        setShoppingItems(shoppingItemsRef.current);
      }
      await shoppingListsTableReadyRef.flush();
      if (activeSetupHouseholdRef.current !== transferScope) throw new Error("Your household changed before saving finished.");
      await shoppingItemsTableReadyRef.flush();
      if (activeSetupHouseholdRef.current !== transferScope) throw new Error("Your household changed before saving finished.");
      if (transfer.createdItemIds.length) track.shortlistSentToShopping({
        item_count_bucket: analyticsCountBucket(transfer.createdItemIds.length),
        list_count_bucket: analyticsCountBucket(transfer.createdListIds.length),
      });
      reportNames();
      return transfer.result;
    },
    [currentUserId, householdId, recordShoppingVersions],
  );

  const setShoppingItemCompleted = useCallback((id: string, completed: boolean) => {
    const next = setShoppingCompletion(shoppingItemsRef.current, id, completed, new Date().toISOString());
    if (next === shoppingItemsRef.current) return;
    recordShoppingVersions("item", [id]);
    shoppingItemsRef.current = next;
    setShoppingItems(next);
    if (completed) track.shoppingItemCompleted();
    else track.shoppingItemReopened();
  }, [recordShoppingVersions]);

  const toggleShoppingItem = useCallback((id: string) => {
    const item = shoppingItemsRef.current.find((candidate) => candidate.id === id);
    if (item) setShoppingItemCompleted(id, !item.completed);
  }, [setShoppingItemCompleted]);

  const deleteShoppingItem = useCallback((id: string) => {
    recordShoppingVersions("item", [id], true);
    shoppingItemsRef.current = shoppingItemsRef.current.filter((item) => item.id !== id);
    setShoppingItems(shoppingItemsRef.current);
  }, [recordShoppingVersions]);

  // Accept the visible order emitted by NestableDraggableFlatList and rewrite
  // the items belonging to `listId` in that order, then enforce the unchecked-
  // first / checked-last partition so users can drag freely within either
  // partition without the sort snapping items back on the next render.
  const reorderShoppingItems = useCallback((listId: string, newIds: string[]) => {
    recordShoppingVersions("item", newIds);
    setShoppingItems((prev) => {
      const inList = prev.filter((s) => s.listId === listId);
      const byId = new Map(inList.map((s) => [s.id, s]));
      const reordered: ShoppingItem[] = [];
      newIds.forEach((id) => {
        const s = byId.get(id);
        if (s) {
          reordered.push(s);
          byId.delete(id);
        }
      });
      byId.forEach((s) => reordered.push(s));
      const unchecked = reordered.filter((s) => !s.completed);
      const checked = reordered.filter((s) => s.completed);
      const finalListItems = [...unchecked, ...checked];
      // Splice the reordered items back into the flat array at the position of
      // this list's first item so other lists' relative ordering is preserved.
      const firstIdx = prev.findIndex((s) => s.listId === listId);
      const others = prev.filter((s) => s.listId !== listId);
      if (firstIdx === -1) return prev;
      return withShoppingOrder([
        ...others.slice(0, firstIdx),
        ...finalListItems,
        ...others.slice(firstIdx),
      ]);
    });
  }, [recordShoppingVersions]);

  const scheduleShoppingList = useCallback(async (id: string, plannedDate?: string, plannedTime?: string) => {
    const scope = activeSetupHouseholdRef.current;
    if (!session?.user.id || activeUserIdRef.current !== session.user.id || !scope || scope !== householdId || !shoppingListsTableReadyRef.current)
      throw new Error("Shopping is still loading. Please try again.");
    if (!shoppingListsRef.current.some(list => list.id === id)) throw new Error("This shopping list is no longer available.");
    recordShoppingVersions("list", [id]);
    const next = shoppingListsRef.current.map(list => list.id === id ? { ...list, plannedDate, plannedTime } : list);
    shoppingListsRef.current = next;
    setShoppingLists(next);
    await shoppingListsTableReadyRef.flush();
    if (activeSetupHouseholdRef.current !== scope || activeUserIdRef.current !== session.user.id)
      throw new Error("Your account or household changed. Reopen Shopping and try again.");
  }, [recordShoppingVersions, householdId, session?.user.id]);

  const assignShoppingList = useCallback((id: string, roommateId: string | null) => {
    recordShoppingVersions("list", [id]);
    setShoppingLists((prev) =>
      prev.map((l) =>
        l.id === id
          ? { ...l, assignedTo: roommateId ?? undefined }
          : l
      )
    );
  }, [recordShoppingVersions]);

  const assignShoppingItem = useCallback((id: string, roommateIds: string[]) => {
    recordShoppingVersions("item", [id]);
    setShoppingItems((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, assignedTo: roommateIds.length > 0 ? roommateIds : undefined } : s
      )
    );
  }, [recordShoppingVersions]);

  const updateShoppingItemPrice = useCallback((id: string, price: number | null) => {
    recordShoppingVersions("item", [id]);
    setShoppingItems((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, price: price ?? undefined } : s
      )
    );
  }, [recordShoppingVersions]);

  const linkShoppingItemsToExpense = useCallback((itemIds: string[], expenseId: string) => {
    recordShoppingVersions("item", itemIds);
    const ids = new Set(itemIds);
    setShoppingItems((current) =>
      current.map((item) =>
        ids.has(item.id)
          ? { ...item, convertedExpenseId: expenseId }
          : item,
      ),
    );
  }, [recordShoppingVersions]);

  const persistPrivateBorrowItem = useCallback((entry: BorrowItem): Promise<void> => {
    const userId = session?.user.id, target = householdId;
    if (!userId || !target || entry.ownerId !== userId || entry.visibility !== "private") return Promise.reject(new Error("This borrowing record is unavailable."));
    const scope = `${userId}:${target}`, key = `private-borrow:${entry.id}`;
    privateBorrowIntentsRef.current.set(entry.id, entry);
    const assertScope = () => { if (activeUserIdRef.current !== userId || activeSetupHouseholdRef.current !== target) throw new Error("Your account or household changed."); };
    const persist = async () => {
      assertScope();
      const desired = privateBorrowIntentsRef.current.get(entry.id);
      if (!desired) return;
      const { error } = await saveRequest(signal => supabase.from("private_borrow_items").upsert({
        id: desired.id, household_id: target, owner_id: userId, entry: desired,
        updated_at: desired.updatedAt ?? new Date().toISOString(),
      }).abortSignal(signal));
      assertScope();
      if (error) throw error;
      if (privateBorrowIntentsRef.current.get(entry.id) === desired) privateBorrowIntentsRef.current.delete(entry.id);
    };
    const operation = saveFeedback.run(scope, key, "Borrowing", () => {
      const latest = privateBorrowIntentsRef.current.get(entry.id);
      return latest ? persistPrivateBorrowItem(latest) : Promise.resolve();
    }, () => pendingOperations ? persist() : (privateBorrowQueuesRef.current.get(entry.id) ?? Promise.resolve()).then(persist, persist));
    privateBorrowQueuesRef.current.set(entry.id, operation.catch(() => {}));
    return operation;
  }, [householdId, session?.user.id]);

  const persistAndPublishBorrow = useCallback(async (entry: BorrowItem) => {
    const scope = `${session?.user.id ?? ""}:${householdId ?? ""}`;
    if (!session?.user.id || !householdId || entry.householdId !== householdId || borrowSaveScopeRef.current !== scope)
      throw new Error("Your household changed. Reopen Borrowing and try again.");
    const saved = await saveBorrowRecord(entry);
    if (borrowSaveScopeRef.current !== scope) throw new Error("Saved in the previous household. Return there to view this borrowing record.");
    if (saved.visibility === "private") {
      setPrivateBorrowItems(previous => [...previous.filter(item => item.id !== saved.id), saved]);
    } else {
      borrowItemsRef.current = [...borrowItemsRef.current.filter(item => item.id !== saved.id), saved];
      setBorrowItems(borrowItemsRef.current);
    }
    return saved;
  }, [householdId, session?.user.id]);

  const addBorrowItem = useCallback(async (item: Omit<BorrowItem, "id">, draftId?: string) => {
    const owner = roommates.find(member => member.id === item.borrowedFrom);
    const borrower = roommates.find(member => member.id === item.borrowedBy);
    const userId = session?.user.id;
    if (!userId || !householdId || !borrower ||
        !hasValidBorrowParticipants(item.borrowedFrom, borrower.id, roommates.map(member => member.id), item.externalOwnerName) ||
        !item.item.trim() || !Number.isFinite(Date.parse(item.borrowedAt)) || !Number.isFinite(Date.parse(item.dueDate)) ||
        Date.parse(item.dueDate) < Date.parse(item.borrowedAt) || (item.householdId && item.householdId !== householdId)) return null;
    const id = draftId ?? makeId();
    const now = new Date().toISOString();
    const externalOwnerName = item.borrowedFrom === OTHER_BORROW_OWNER ? item.externalOwnerName!.trim() : undefined;
    const entry: BorrowItem = {
      ...item, id, householdId, creatorId: userId, ownerId: userId,
      visibility: item.visibility === "private" ? "private" : "shared",
      externalOwnerName, ownerName: externalOwnerName ?? owner?.name, borrowerName: borrower.name,
      createdAt: visibleBorrowItemsRef.current.find(existing => existing.id === id)?.createdAt ?? now, updatedAt: now,
    };
    await persistAndPublishBorrow(entry);
    track.borrowingItemAdded();
    return id;
  }, [householdId, persistAndPublishBorrow, roommates, session?.user.id]);

  const updateBorrowItem = useCallback(async (id: string, updates: Partial<Omit<BorrowItem, "id">>): Promise<boolean> => {
    const current = visibleBorrowItemsRef.current.find(item => item.id === id);
    if (!current || !canManageBorrowItem(current, currentUserId, isHost)) return false;
    const ownerId = updates.borrowedFrom ?? current.borrowedFrom;
    const borrowerId = updates.borrowedBy ?? current.borrowedBy;
    const owner = roommates.find(member => member.id === ownerId);
    const borrower = roommates.find(member => member.id === borrowerId);
    const nextItem = updates.item ?? current.item;
    const borrowedAt = updates.borrowedAt ?? current.borrowedAt;
    const dueDate = updates.dueDate ?? current.dueDate;
    const externalOwnerName = ownerId === OTHER_BORROW_OWNER ? (updates.externalOwnerName ?? current.externalOwnerName)?.trim() : undefined;
    if (!borrower || !hasValidBorrowParticipants(ownerId, borrower.id, roommates.map(member => member.id), externalOwnerName) ||
        !nextItem.trim() || !Number.isFinite(Date.parse(borrowedAt)) || !Number.isFinite(Date.parse(dueDate)) || Date.parse(dueDate) < Date.parse(borrowedAt)) return false;
    await persistAndPublishBorrow({
      ...current, ...updates, id, externalOwnerName, ownerName: externalOwnerName ?? owner?.name, borrowerName: borrower.name,
      creatorId: current.creatorId ?? currentUserId, ownerId: current.ownerId ?? currentUserId,
      householdId: current.householdId ?? householdId ?? undefined,
      visibility: current.visibility === "private" ? "private" : "shared", updatedAt: new Date().toISOString(),
    });
    return true;
  }, [currentUserId, householdId, isHost, persistAndPublishBorrow, roommates]);

  const returnBorrowItem = useCallback((id: string) => {
    const rendered = visibleBorrowItems.find((item) => item.id === id);
    const current = visibleBorrowItemsRef.current.find((item) => item.id === id);
    if (!current || !rendered) return false;
    // A second press on the same rendered action must not invert its first
    // result. The updated Undo/Confirm action becomes available on rerender.
    if (
      Boolean(current.returned) !== Boolean(rendered.returned) ||
      Boolean(current.returnRequestedAt) !== Boolean(rendered.returnRequestedAt)
    ) return false;
    const isPrivate = current.visibility === "private";
    if (isPrivate && current.ownerId !== currentUserId) return false;
    const isOwner = isBorrowReturnOwner(current, currentUserId);
    const isBorrower = current.borrowedBy === currentUserId;
    if (!isPrivate && !isOwner && !isBorrower && !isHost) return false;
    if (current.returned && !isPrivate && !isOwner && !isHost) return false;
    if (!current.returned && current.returnRequestedAt && !isPrivate && !isOwner && !isHost) return false;
    const now = new Date().toISOString();
    const identity = {
      creatorId: current.creatorId ?? currentUserId,
      ownerId: current.ownerId ?? currentUserId,
      householdId: current.householdId ?? householdId ?? undefined,
      ownerName: current.ownerName ?? roommates.find((member) => member.id === current.borrowedFrom)?.name,
      borrowerName: current.borrowerName ?? roommates.find((member) => member.id === current.borrowedBy)?.name,
    };
    const updated: BorrowItem = current.returned
      ? {
          ...current,
          ...identity,
          returned: false,
          returnedAt: undefined,
          returnRequestedAt: undefined,
          returnConfirmedBy: undefined,
          updatedAt: now,
        }
      : isPrivate || isOwner || isHost
        ? {
            ...current,
            ...identity,
            returned: true,
            returnedAt: now,
            returnRequestedAt: current.returnRequestedAt ?? now,
            returnConfirmedBy: currentUserId,
            updatedAt: now,
          }
        : { ...current, ...identity, returnRequestedAt: now, updatedAt: now };
    visibleBorrowItemsRef.current = visibleBorrowItemsRef.current.map((item) => item.id === id ? updated : item);
    if (current.returned) track.borrowingReturnUndone();
    else if (updated.returned) track.borrowingItemReturned();
    else track.borrowingReturnRequested();
    if (isPrivate) {
      setPrivateBorrowItems((prev) =>
        prev.map((entry) => entry.id === id ? updated : entry),
      );
      void persistPrivateBorrowItem(updated).catch(error => reportRuntimeError("save private borrowing return", error, { householdId }));
    } else {
      setBorrowItems((prev) =>
        prev.map((entry) => entry.id === id ? updated : entry),
      );
    }
    return true;
  }, [currentUserId, householdId, isHost, persistPrivateBorrowItem, roommates, visibleBorrowItems]);

  const deleteBorrowItem = useCallback(async (id: string) => {
    const current = visibleBorrowItems.find((item) => item.id === id);
    if (
      !current ||
      !canManageBorrowItem(current, currentUserId, isHost)
    ) return false;
    const isPrivate = current.visibility === "private";
    if (isPrivate) {
      setPrivateBorrowItems((prev) => prev.filter((entry) => entry.id !== id));
      const { error } = await supabase
        .from("private_borrow_items")
        .delete()
        .eq("id", id);
      if (error) {
        reportSupabaseError("delete private borrowing entry", error, { householdId });
        setPrivateBorrowItems((prev) => [
          ...prev.filter((entry) => entry.id !== current.id),
          current,
        ]);
        return false;
      }
    } else {
      setBorrowItems((prev) => prev.filter((entry) => entry.id !== id));
    }
    return true;
  }, [currentUserId, householdId, isHost, visibleBorrowItems]);

  const setEssentialSelfAssignment = useCallback(async (
    sectionKey: string,
    itemId: string,
    assigned: boolean,
  ) => {
    const userId = session?.user.id;
    if (!userId || !householdId) return false;
    if (!isActiveSweetMember(activeSweet, householdId, userId)) return false;
    setEssentialsAssignees((current) =>
      setSelfAssignment(current, sectionKey, itemId, userId, assigned),
    );
    const query = assigned
      ? supabase.from("sweet_essential_item_assignments").upsert(
          {
            household_id: householdId,
            section_key: sectionKey,
            item_id: itemId,
            user_id: userId,
          },
          { onConflict: "household_id,section_key,item_id,user_id" },
        )
      : supabase
          .from("sweet_essential_item_assignments")
          .delete()
          .eq("household_id", householdId)
          .eq("section_key", sectionKey)
          .eq("item_id", itemId)
          .eq("user_id", userId);
    const { error } = await query;
    if (error) {
      reportSupabaseError(
        assigned ? "assign Sweet Essential" : "unassign Sweet Essential",
        error,
        { householdId, sectionKey, itemId },
      );
      setEssentialsAssignees((current) =>
        setSelfAssignment(current, sectionKey, itemId, userId, !assigned),
      );
      return false;
    }
    return true;
  }, [activeSweet, householdId, session?.user.id]);

  const setEssentialOwned = useCallback((sectionKey: string, itemId: string, owned: boolean) => {
    setEssentialOwnedState((current) => ({
      ...current,
      [sectionKey]: { ...(current[sectionKey] ?? {}), [itemId]: owned },
    }));
  }, []);

  const saveEssentialShortlist = useCallback(async (
    next: EssentialShortlist,
    baseline: EssentialShortlist = essentialShortlist,
  ) => {
    const userId = session?.user.id;
    if (!userId || !householdId) return false;
    const previous = essentialShortlist;
    setEssentialShortlist(next);
    setEssentialShortlistUpdatedBy(userId);
    const { error } = await supabase.rpc("save_sweet_essential_shortlist", {
      target_household_id: householdId,
      selected_items: shortlistSelectionRows(next),
      removed_items: removedShortlistRows(baseline, next),
    });
    if (error) {
      reportSupabaseError("save Sweet Essential shortlist", error, { householdId });
      setEssentialShortlist(previous);
      return false;
    }
    // The mutating RPC's SETOF response is capped. Re-read rather than replay
    // the save or replacing the full shortlist with only its first response page.
    const { data, error: readError } = await fetchAllRows(() => supabase.from("sweet_essential_shortlist_items")
      .select("section_key, item_id").eq("household_id", householdId), [{ column: "section_key" }, { column: "item_id" }],
      { isCurrent: () => activeSetupHouseholdRef.current === householdId && activeUserIdRef.current === userId });
    if (activeSetupHouseholdRef.current !== householdId || activeUserIdRef.current !== userId) return true;
    if (readError) { reportSupabaseError("refresh saved Sweet Essential shortlist", readError, { householdId }); return true; }
    setEssentialShortlist(migrateEssentialRecord(shortlistFromRows(data ?? [])));
    return true;
  }, [essentialShortlist, householdId, session?.user.id]);

  const sendNudge = useCallback(async (toRoommateId: string, choreId: string) => {
    if (!householdId || !session?.user.id) {
      throw new Error("Your household is still loading.");
    }
    const { error } = await supabase.from("nudges").insert({
      household_id: householdId,
      to_member_id: toRoommateId,
      chore_id: choreId,
      sent_by: session.user.id,
    });
    if (error) {
      reportSupabaseError("send anonymous nudge", error, {
        householdId,
        choreId,
        recipientId: toRoommateId,
      });
      throw error;
    }
    track.nudgeSent({ channel: "in_app" });
  }, [householdId, session?.user.id]);

  const suppressAlert = useCallback((id: string) => {
    setSuppressedAlerts((prev) => ({ ...prev, [id]: true }));
  }, []);

  const setRoommateStatus = useCallback((id: string, status: RoommateStatus) => {
    setRoommateStatusesState((prev) => ({ ...prev, [id]: status }));
    setSleepStartedAtState((prev) => {
      if (status === "asleep") {
        return { ...prev, [id]: Date.now() };
      }
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  // Auto-revert Sleeping → Available after 9 hours; schedules the next-due timer
  // and runs an immediate sweep on load (covers app being closed past expiry).
  useEffect(() => {
    if (!loaded) return;
    const now = Date.now();
    const expired: string[] = [];
    let nextExpiry = Infinity;
    for (const [id, startedAt] of Object.entries(sleepStartedAt)) {
      if (roommateStatuses[id] !== "asleep") continue;
      const expiresAt = startedAt + ASLEEP_AUTO_REVERT_MS;
      if (expiresAt <= now) expired.push(id);
      else if (expiresAt < nextExpiry) nextExpiry = expiresAt;
    }
    if (expired.length > 0) {
      setRoommateStatusesState((prev) => {
        const next = { ...prev };
        for (const id of expired) if (next[id] === "asleep") next[id] = "home";
        return next;
      });
      setSleepStartedAtState((prev) => {
        const next = { ...prev };
        for (const id of expired) delete next[id];
        return next;
      });
      return;
    }
    if (nextExpiry === Infinity) return;
    const t = setTimeout(() => {
      setSleepStartedAtState((prev) => ({ ...prev }));
    }, nextExpiry - now);
    return () => clearTimeout(t);
  }, [loaded, sleepStartedAt, roommateStatuses]);

  const setChoreChart = useCallback(
    (data: ChoreChartData | null, startedAt: string | null) => {
      setChoreChartState(data);
      setChoreChartStartedAtState(startedAt);
    },
    []
  );

  const setLiveChart = useCallback((assignments: Assignment[] | null) => {
    setLiveChartState(assignments);
  }, []);

  const addCustomTask = useCallback((task: Omit<CustomTask, "id"> & { id?: string }) => {
    const id = task.id ?? makeId();
    applyingRemoteRef.current = false;
    mutateCustomTask(id, { ...task, id });
    if (!customTasks.some(entry => entry.id === id)) prepareItemNameAnalytics("chore", "custom", [task.title])();
    return id;
  }, [mutateCustomTask, customTasks]);

  const deleteCustomTask = useCallback((id: string) => {
    applyingRemoteRef.current = false;
    mutateCustomTask(id);
  }, [mutateCustomTask]);

  const setHouseholdComplete = useCallback(async (complete: boolean) => {
    if (!complete) throw new Error("Completed household setup cannot be reset.");
    await persistCompletedHousehold();
  }, [persistCompletedHousehold]);

  useEffect(() => {
    if (!householdComplete || !householdId) return;
    Promise.resolve(
      supabase.rpc("seed_item_difficulty", { target_household_id: householdId }),
    ).then(
      ({ error }) => {
        if (error) {
          reportSupabaseError("seed item difficulties", error, { householdId });
          console.warn("Item difficulties could not be seeded:", error.message);
        }
      },
    ).catch((error) => {
      reportRuntimeError("seed item difficulties", error, { householdId });
    });
  }, [householdComplete, householdId]);

  const setItemDifficulty = useCallback(async (
    category: ItemCategory,
    item: string,
    difficulty: Difficulty,
  ) => {
    if (!householdId) throw new Error("No household is selected.");
    const { error } = await supabase.from("item_difficulty").upsert(
      { household_id: householdId, category, item, difficulty },
      { onConflict: "household_id,category,item" },
    );
    if (error) {
      reportSupabaseError("save item difficulty", error, { householdId, category, item });
      throw error;
    }
    setItemDifficulties((current) => {
      const next = current.filter((entry) => !(entry.category === category && entry.item === item));
      return [...next, { householdId, category, item, difficulty }];
    });
  }, [householdId]);

  const resetItemDifficulties = useCallback(async () => {
    if (!householdId) throw new Error("No household is selected.");
    const { error: deleteError } = await supabase
      .from("item_difficulty")
      .delete()
      .eq("household_id", householdId);
    if (deleteError) {
      reportSupabaseError("clear item difficulties", deleteError, { householdId });
      throw deleteError;
    }
    const { error: seedError } = await supabase.rpc("seed_item_difficulty", {
      target_household_id: householdId,
    });
    if (seedError) {
      reportSupabaseError("reset item difficulties", seedError, { householdId });
      throw seedError;
    }
  }, [householdId]);

  const setMemberPreference = useCallback(async (key: string, value: number) => {
    const memberId = session?.user.id;
    if (!householdId || !memberId) throw new Error("No household member is selected.");
    const normalizedValue = Math.max(0, Math.min(100, Math.round(value)));
    const { error } = await supabase.from("member_task_preferences").upsert(
      {
        household_id: householdId,
        member_id: memberId,
        key,
        value: normalizedValue,
      },
      { onConflict: "household_id,member_id,key" },
    );
    if (error) {
      reportSupabaseError("save member task preference", error, {
        householdId,
        memberId,
        key,
      });
      throw error;
    }
    setMemberPreferences((current) => [
      ...current.filter((entry) => !(entry.memberId === memberId && entry.key === key)),
      { householdId, memberId, key, value: normalizedValue },
    ]);
  }, [householdId, session?.user.id]);

  const setCurrentProposedChart = useCallback(async (chart: ProposedChart | null) => {
    if (!householdId) throw new Error("No household is selected.");
    if (chart && chart.status !== "pending") throw new Error("Approve charts through the approval controls.");
    const { error } = chart
      ? await supabase.rpc("replace_proposed_chart", { target_household_id: householdId, chart_payload: chart.payload })
      : await supabase.rpc("cancel_proposed_charts", { target_household_id: householdId });
    if (error) throw error;
    if (chart) track.chorePlanCreated({
      source: "generated",
      chore_count_bucket: analyticsCountBucket(chart.payload.generatedTasks?.length ?? 0),
    });
    await refreshChartStateRef.current?.();
  }, [householdId]);

  const proposeChart = useCallback(async (payload: ProposedChart["payload"]) => {
    if (!householdId) throw new Error("No household is selected.");
    const { data, error } = await supabase.rpc("replace_proposed_chart", {
      target_household_id: householdId,
      chart_payload: payload,
    });
    if (error) {
      reportSupabaseError("replace proposed chart", error, { householdId });
      throw error;
    }
    track.chorePlanCreated({
      source: "generated",
      chore_count_bucket: analyticsCountBucket(payload.generatedTasks?.length ?? 0),
    });
    await refreshChartStateRef.current?.();
    return String(data);
  }, [householdId]);

  const submitChartReview = useCallback(async (
    payload: ProposedChart["payload"], expectedChartId: string | null, approveSelf: boolean,
  ) => {
    const target = householdId;
    if (!target) throw new Error("No household is selected.");
    const { data, error } = await supabase.rpc("submit_chore_chart_review", {
      target_household_id: target, chart_payload: payload,
      expected_chart_id: expectedChartId, approve_self: approveSelf,
    });
    if (error) {
      reportSupabaseError("submit chore chart for review", error, { householdId: target });
      void refreshChartStateRef.current?.().catch(() => {});
      throw error;
    }
    if (activeSetupHouseholdRef.current !== target) throw new Error("The active household changed. Reopen the chart in its household.");
    track.chorePlanCreated({ source: "generated", chore_count_bucket: analyticsCountBucket(payload.generatedTasks?.length ?? 0) });
    await refreshChartStateRef.current?.();
    return String(data);
  }, [householdId]);

  const approveProposedChart = useCallback(async (chartId?: string) => {
    const target = householdId;
    const actor = session?.user.id;
    const assertTarget = () => {
      if (!target || !actor || activeUserIdRef.current !== actor || activeSetupHouseholdRef.current !== target)
        throw new Error("Your account or household changed. Reopen the chart in its household.");
    };
    assertTarget();
    const targetChartId = chartId ?? currentProposedChart?.id;
    if (!targetChartId) throw new Error("Reopen the latest chart before approving.");
    const { error } = await supabase.rpc("approve_proposed_chart", {
      target_chart_id: targetChartId,
    });
    if (error) {
      reportSupabaseError("approve proposed chart", error, { chartId: targetChartId });
      if (activeUserIdRef.current === actor && activeSetupHouseholdRef.current === target)
        await refreshChartStateRef.current?.().catch(() => {});
      throw error;
    }
    assertTarget();
    await refreshChartStateRef.current?.();
    assertTarget();
  }, [currentProposedChart, householdId, session?.user.id]);

  const forceApproveProposedChart = useCallback(async (chartId?: string) => {
    const targetChartId = chartId ?? currentProposedChart?.id;
    if (!targetChartId) throw new Error("Reopen the latest chart before approving.");
    const { error } = await supabase.rpc("force_approve_proposed_chart", {
      target_chart_id: targetChartId,
    });
    if (error) {
      reportSupabaseError("force approve proposed chart", error, {
        chartId: targetChartId,
      });
      throw error;
    }
    await refreshChartStateRef.current?.();
  }, [currentProposedChart]);

  const restartChartProcess = useCallback(async () => {
    const target = householdId;
    if (!target) throw new Error("No household is selected.");
    const { error } = await supabase.rpc("restart_chore_chart_review", {
      target_household_id: target,
    });
    if (error) {
      reportSupabaseError("restart chart process", error, { householdId: target });
      throw error;
    }
    if (activeSetupHouseholdRef.current !== target) throw new Error("The active household changed. Reopen chore planning in its household.");
    await refreshChartStateRef.current?.();
  }, [householdId]);

  const setPendingIouDraft = useCallback((draft: PendingIouDraft | null) => {
    setPendingIouDraftState(draft);
  }, []);

  const removeNudge = useCallback(async (toRoommateId: string, choreId: string) => {
    if (!householdId) throw new Error("Your household is still loading.");
    const { error } = await supabase
      .from("nudges")
      .delete()
      .eq("household_id", householdId)
      .eq("to_member_id", toRoommateId)
      .eq("chore_id", choreId)
      .eq("seen", false);
    if (error) {
      reportSupabaseError("remove anonymous nudge", error, {
        householdId,
        choreId,
        recipientId: toRoommateId,
      });
      throw error;
    }
    setNudges((current) =>
      current.filter((nudge) => !(nudge.toRoommateId === toRoommateId && nudge.choreId === choreId))
    );
  }, [householdId]);

  const acknowledgeNudge = useCallback(async (nudgeId: string) => {
    if (!householdId || !session?.user.id) {
      throw new Error("Your household is still loading.");
    }
    const { error } = await supabase
      .from("nudges")
      .update({ seen: true, seen_at: new Date().toISOString() })
      .eq("id", nudgeId)
      .eq("household_id", householdId)
      .eq("to_member_id", session.user.id);
    if (error) {
      reportSupabaseError("acknowledge received nudge", error, {
        householdId,
        nudgeId,
      });
      throw error;
    }
    setNudges((current) =>
      current.map((nudge) =>
        nudge.id === nudgeId
          ? { ...nudge, seen: true, seenAt: new Date().toISOString() }
          : nudge,
      )
    );
  }, [householdId, session?.user.id]);

  const dismissNudge = useCallback(async (nudgeId: string) => {
    if (!householdId || !session?.user.id) {
      throw new Error("Your household is still loading.");
    }
    const dismissedAt = new Date().toISOString();
    const { data, error } = await supabase
      .from("nudges")
      .update({ dismissed_at: dismissedAt })
      .eq("id", nudgeId)
      .eq("household_id", householdId)
      .eq("to_member_id", session.user.id)
      .select("id")
      .maybeSingle();
    if (error) {
      reportSupabaseError("dismiss received nudge", error, {
        householdId,
        nudgeId,
      });
      throw error;
    }
    if (!data) {
      throw new Error("Only the recipient can dismiss this nudge.");
    }
    setNudges((current) =>
      current.filter((nudge) => nudge.id !== nudgeId),
    );
  }, [householdId, session?.user.id]);

  const getRoommateById = useCallback(
    (id: string) => roommates.find((r) => r.id === id) ?? deletedMembers.find((r) => r.id === id),
    [roommates, deletedMembers]
  );

  const updateRoommate = useCallback(
    async (id: string, patch: Partial<Pick<Roommate, "name" | "color" | "avatarUri">>) => {
      if (id !== session?.user.id || !householdId) {
        throw new Error("You can only update your own active Sweetmate profile.");
      }
      const membershipPatch: { display_name?: string; color?: string } = {};
      if (patch.name !== undefined) membershipPatch.display_name = patch.name.trim();
      if (patch.color !== undefined) membershipPatch.color = patch.color;
      if (Object.keys(membershipPatch).length > 0) {
        const { error } = await supabase
          .from("household_members")
          .update(membershipPatch)
          .eq("household_id", householdId)
          .eq("user_id", id);
        if (error) {
          reportSupabaseError("update household member profile", error, { householdId });
          throw error;
        }
      }
      setRoommates((prev) =>
        prev.map((r) => (r.id === id ? { ...r, ...patch } : r))
      );
    },
    [householdId, session?.user.id]
  );

  const getChoresByRoommate = useCallback(
    (id: string) => chores.filter((c) => c.assignedTo === id),
    [chores]
  );

  const getBalances = useCallback((): Record<string, number> => {
    const ids = new Set(roommates.map(member => member.id));
    expenses.forEach(expense => { ids.add(expense.paidBy); expense.sharedWith.forEach(id => ids.add(id)); });
    return Object.fromEntries([...ids].map(id => [id, summarizeMemberIous(expenses, id).netCents / 100]));
  }, [expenses, roommates]);

  // AppProvider also owns synchronization-only state (hydration flags,
  // realtime readiness, auth token refreshes). Those updates should not
  // broadcast a brand-new context object to every mounted tab when none of
  // the values that screens consume changed.
  const visibleAppAlerts = useMemo(
    () => householdId
      ? removeCompletedOverdueAlerts(appAlerts, chores).filter((alert) => alert.deduplicationKey.includes(`:${householdId}:`))
      : [],
    [appAlerts, householdId, chores],
  );
  const plannedChores = useMemo(() => chores.map(chore=>planChoreDay(chore,choreDayPreferences,choreDayOverrides,resolvedHouseholdTimezone)),[chores,choreDayPreferences,choreDayOverrides,resolvedHouseholdTimezone]);
  const householdSummaryClock = useChoreLifecycleNow(plannedChores);
  const householdChoreSummary = useMemo(() => {
    const visible = activeChores(plannedChores, choreNow(), resolvedHouseholdTimezone);
    return { totalChores: visible.length, completedChores: visible.filter(chore => chore.completed).length };
  }, [plannedChores, activeCalendarDay, householdSummaryClock, resolvedHouseholdTimezone]);

  const contextValue = useMemo<AppContextType>(() => ({
    choreDayPreferences, choreDayOverrides, choreDayPlanningReady: dayPlanningScope===householdId && Boolean(householdId), refreshChoreDayPlanning, saveChoreDays, moveChorePlannedDay,
    choreChartApplying, choreChartConfigurationReady, retryChoreChartConfiguration,
    itemDifficulties,
    setItemDifficulty,
    resetItemDifficulties,
    memberPreferences,
    setMemberPreference,
    currentProposedChart,
    setCurrentProposedChart,
    liveChart,
    setLiveChart,
    customTasks,
    addCustomTask,
    deleteCustomTask,
    chartApprovals,
    proposeChart,
    submitChartReview,
    approveProposedChart,
    forceApproveProposedChart,
    restartChartProcess,
    isHost,
    preferencesLoaded,
    preferencesOnboardingPending,
    finishPreferencesOnboarding,
    householdSetupStep,
    setHouseholdSetupStep,
    completeHouseholdSetup,
    quickGuideOpen,
    quickGuideSource,
    openQuickGuide,
    dismissQuickGuide,
    appAlerts: visibleAppAlerts,
    personalSchedule,
    randomTasks, randomTasksReady, randomTasksLoading, randomTasksError, randomTasksNow, createRandomTask, claimRandomTask, refreshRandomTasks,
    markAlertRead,
    markAllAlertsRead,
    householdComplete,
    setHouseholdComplete,
    householdSetupDataReady: householdPreferencesReady && cloudReady,
    colorScheme,
    setColorScheme,
    appearanceMode,
    setAppearanceMode,
    pointsEnabled,
    setPointsEnabled,
    plantEnabled,
    setPlantEnabled,
    hiddenTabs,
    setTabHidden,
    roommateActivityEnabled,
    setRoommateActivityEnabled,
    leaderboardPeriod,
    setLeaderboardPeriod,
    householdId,
    memberships,
    activeSweetId: householdId,
    activeSweet,
    householdTimezone: activeSweet?.timezone ?? "UTC",
    householdName,
    inviteCode,
    invitationsEnabled,
    householdLoading,
    householdError,
    membersLoading,
    currentMemberRole,
    refreshMembers,
    refreshHousehold,
    createHousehold,
    joinHousehold,
    switchSweet,
    leaveSweet,
    deleteHousehold,
    removeRoommate,
    deleteOwnAccount,
    currentUserId,
    roommates,
    chores: plannedChores,
    householdChoreSummary,
    expenses,
    shoppingLists,
    shoppingItems,
    borrowItems: visibleBorrowItems,
    nudges,
    nudgesReady,
    addChore,
    updateChore,
    addChores,
    setChoreCompleted,
    completeChore,
    pickUpChore,
    deleteChore,
    addExpense,
    updateExpense,
    settleExpense,
    deleteExpense,
    restoreExpense,
    expenseActivity,
    expenseActivityLoading,
    expenseActivityError,
    loadExpenseActivity,
    canEditExpense,
    canManageExpense,
    settleExpensePair,
    markPersonPaid,
    reopenExpense,
    undoPersonPaid,
    expenseSync,
    pendingExpenseIds,
    addShoppingList,
    reorderShoppingLists,
    pinShoppingList,
    deleteShoppingList,
    addShoppingItem,
    addSelectedEssentialsToShopping,
    toggleShoppingItem,
    setShoppingItemCompleted,
    deleteShoppingItem,
    reorderShoppingItems,
    scheduleShoppingList,
    assignShoppingList,
    assignShoppingItem,
    updateShoppingItemPrice,
    linkShoppingItemsToExpense,
    pendingIouDraft,
    setPendingIouDraft,
    addBorrowItem,
    updateBorrowItem,
    returnBorrowItem,
    deleteBorrowItem,
    sendNudge,
    removeNudge,
    acknowledgeNudge,
    dismissNudge,
    getRoommateById,
    updateRoommate,
    getChoresByRoommate,
    getBalances,
    essentialsAssignees,
    setEssentialSelfAssignment,
    essentialOwned,
    essentialShortlist,
    essentialShortlistUpdatedBy,
    setEssentialOwned,
    saveEssentialShortlist,
    suppressedAlerts,
    suppressAlert,
    roommateStatuses,
    setRoommateStatus,
    sleepStartedAt,
    choreChart,
    choreChartStartedAt,
    setChoreChart,
    homeProfile,
    setHomeProfile: setHomeProfileState,
    saveGeneratedTaskSettings,
  }), [
    plannedChores, choreDayPreferences, choreDayOverrides, dayPlanningScope, refreshChoreDayPlanning, saveChoreDays, moveChorePlannedDay,
    personalSchedule,
    randomTasks, randomTasksReady, randomTasksLoading, randomTasksError, randomTasksNow, createRandomTask, claimRandomTask, refreshRandomTasks,
    itemDifficulties, setItemDifficulty, resetItemDifficulties, saveGeneratedTaskSettings,
    memberPreferences, setMemberPreference, currentProposedChart,
    choreChartApplying, choreChartConfigurationReady, retryChoreChartConfiguration, setCurrentProposedChart, liveChart, setLiveChart, customTasks,
    addCustomTask, deleteCustomTask, chartApprovals, proposeChart, submitChartReview,
    approveProposedChart, forceApproveProposedChart, restartChartProcess,
    isHost, preferencesLoaded, preferencesOnboardingPending,
    finishPreferencesOnboarding, householdSetupStep, setHouseholdSetupStep,
    completeHouseholdSetup, quickGuideOpen, quickGuideSource, openQuickGuide,
    dismissQuickGuide, visibleAppAlerts, markAlertRead, markAllAlertsRead,
    householdComplete, setHouseholdComplete,
    colorScheme, appearanceMode, pointsEnabled, plantEnabled, hiddenTabs, setTabHidden, roommateActivityEnabled, leaderboardPeriod, householdId, memberships, activeSweet, householdName,
    inviteCode, invitationsEnabled, householdLoading, householdError, membersLoading, currentMemberRole, householdPreferencesReady, cloudReady,
    refreshMembers, refreshHousehold, createHousehold, joinHousehold, switchSweet, leaveSweet,
    deleteHousehold, removeRoommate, deleteOwnAccount, currentUserId,
    roommates, chores, householdChoreSummary, expenses, shoppingLists, shoppingItems,
    visibleBorrowItems, nudges, nudgesReady, addChore, updateChore, addChores, setChoreCompleted, completeChore, pickUpChore, deleteChore,
    addExpense, updateExpense, settleExpense, deleteExpense, restoreExpense, expenseActivity, expenseActivityLoading, expenseActivityError, loadExpenseActivity, canEditExpense, canManageExpense, settleExpensePair, markPersonPaid, reopenExpense, undoPersonPaid, expenseSync, pendingExpenseIds,
    addShoppingList, reorderShoppingLists, pinShoppingList, deleteShoppingList,
    addShoppingItem, addSelectedEssentialsToShopping, toggleShoppingItem, setShoppingItemCompleted, deleteShoppingItem,
    reorderShoppingItems, scheduleShoppingList, assignShoppingList, assignShoppingItem,
    updateShoppingItemPrice, linkShoppingItemsToExpense, pendingIouDraft, setPendingIouDraft, addBorrowItem,
    updateBorrowItem, returnBorrowItem, deleteBorrowItem, sendNudge,
    removeNudge, acknowledgeNudge, dismissNudge, getRoommateById, updateRoommate,
    getChoresByRoommate, getBalances, essentialsAssignees, essentialOwned,
    essentialShortlist, essentialShortlistUpdatedBy, setEssentialOwned, saveEssentialShortlist,
    setEssentialSelfAssignment, suppressedAlerts, suppressAlert, roommateStatuses,
    setRoommateStatus, sleepStartedAt,
    choreChart, choreChartStartedAt, setChoreChart, homeProfile,
  ]);

  const selectorStoreRef = useRef<AppContextStore | null>(null);
  if (!selectorStoreRef.current) {
    selectorStoreRef.current = createAppContextStore(contextValue);
  }
  const selectorStore = selectorStoreRef.current;
  useLayoutEffect(() => {
    selectorStore.setSnapshot(contextValue);
  }, [contextValue, selectorStore]);

  return (
    <AppContextStoreContext.Provider value={selectorStore}>
      <AppContext.Provider value={contextValue}>
        {children}
      </AppContext.Provider>
    </AppContextStoreContext.Provider>
  );
}

export function useAppContext(): AppContextType {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppContext must be used within AppProvider");
  return ctx;
}

/**
 * Subscribe to only the context fields a component actually consumes.
 * This keeps an expense edit from rerendering Shopping/Borrowing, and keeps
 * theme-only changes from rebuilding domain selectors. AppContext remains the
 * single state owner; this is a selective subscription layer, not a new store.
 */
export function useAppContextSelector<T>(
  selector: (context: AppContextType) => T,
): T {
  const store = useContext(AppContextStoreContext);
  if (!store) {
    throw new Error("useAppContextSelector must be used within AppProvider");
  }
  const selectorRef = useRef(selector);
  selectorRef.current = selector;
  const hasSelectionRef = useRef(false);
  const selectionRef = useRef<T>(undefined);
  const getSelection = useCallback(() => {
    const next = selectorRef.current(store.getSnapshot());
    if (
      hasSelectionRef.current &&
      shallowEqualSelection(selectionRef.current, next)
    ) {
      return selectionRef.current as T;
    }
    hasSelectionRef.current = true;
    selectionRef.current = next;
    return next;
  }, [store]);
  return useSyncExternalStore(store.subscribe, getSelection, getSelection);
}
