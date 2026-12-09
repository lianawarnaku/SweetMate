import { FormDisclosure, FormRowGroup } from "@/components/FormDisclosure";
import { CalendarDateField } from "@/components/CalendarDateField";
import { OutstandingItemsSection } from "@/components/OutstandingItemsSection";
import { setupChipShape, setupChipText, setupChipColors } from "@/lib/setupChips";
import { borrowDateInput, borrowDaysUntil } from "@/lib/borrowDates";
import { AppSwitch } from "@/components/AppSwitch";
import { HistoryDisclosure } from "@/components/HistoryDisclosure";
import { CompletionMotion, CompletionText } from "@/components/CompletionMotion";
import { KEYBOARD_BEHAVIOR } from "@/lib/keyboard";
// grabbing a specific named export from a package
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState } from "@/components/EmptyState";
import { ActionMenuModal } from "@/components/ActionMenuModal";
import { FloatingActionButton, useFloatingActionMetrics } from "@/components/FloatingActionButton";
import { ScreenHeader } from "@/components/ScreenHeader";
import { InlineFeedback } from "@/components/InlineFeedback";
import { RoommateAvatar } from "@/components/RoommateAvatar";
import { Surface } from "@/components/Surface";
import { useAppContextSelector, type BorrowItem } from "@/context/AppContext";
import { useTheme } from "@/constants/colors";
import { success as hapticSuccess, tapLight } from "@/lib/haptics";
import { historyPage, isHistoricalResolution } from "@/lib/resolutionHistory";
import { isBeforeLocalCalendarDay } from "@/lib/choreOccurrences";
import {
  canManageBorrowItem,
  canSaveBorrowDraft,
  OTHER_BORROW_OWNER,
  isBorrowReturnOwner,
} from "@/lib/borrowValidation";

// Due date for borrowing function
function formatDue(dueDate: string) {
  const diff = borrowDaysUntil(dueDate);
  if (!Number.isFinite(diff)) return "Due date unavailable";
  if (diff < -1) return `${Math.abs(diff)}d overdue`;
  if (diff === -1) return "Due yesterday";
  if (diff === 0) return "Due today";
  if (diff === 1) return "Due tomorrow";
  return `Due in ${diff}d`;
}

function dateInput(daysFromToday = 0) {
  return borrowDateInput(new Date(), daysFromToday);
}

function parseDateInput(value: string, endOfDay = false) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    endOfDay ? 23 : 12,
    endOfDay ? 59 : 0,
  );
  return Number.isFinite(date.getTime()) &&
    date.getFullYear() === Number(match[1]) &&
    date.getMonth() === Number(match[2]) - 1 &&
    date.getDate() === Number(match[3])
    ? date.toISOString()
    : null;
}

// The borrow screen? How it looks?

export default function BorrowScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const { scrollBottomPadding } = useFloatingActionMetrics();
  const {
    householdId,
    borrowItems,
    roommates,
    currentUserId,
    addBorrowItem,
    updateBorrowItem,
    returnBorrowItem,
    deleteBorrowItem,
    isHost,
  } = useAppContextSelector((context) => ({
    householdId: context.householdId,
    borrowItems: context.borrowItems,
    roommates: context.roommates,
    currentUserId: context.currentUserId,
    addBorrowItem: context.addBorrowItem,
    updateBorrowItem: context.updateBorrowItem,
    returnBorrowItem: context.returnBorrowItem,
    deleteBorrowItem: context.deleteBorrowItem,
    isHost: context.isHost,
  }));

  const [showModal, setShowModal] = useState(false);
  // `editingId` = null → modal is in ADD mode. Otherwise the id of the borrow
  // being edited; the same modal UI is reused for both flows.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [item, setItem] = useState("");
  const [borrowedFrom, setBorrowedFrom] = useState("");
  const [externalOwnerName, setExternalOwnerName] = useState("");
  const draftIdRef = useRef(Crypto.randomUUID());
  const [borrowedBy, setBorrowedBy] = useState(currentUserId);
  const [borrowedDate, setBorrowedDate] = useState(() => dateInput());
  const [dueDate, setDueDate] = useState(() => dateInput(7));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savePendingRef = useRef(false);
  const [notes, setNotes] = useState("");
  const [privateEntry, setPrivateEntry] = useState(false);
  // Collapse the "Returned" section into a single tile when there are more
  // than 3 returned items. Tap the tile to expand.
  const [showAllReturned, setShowAllReturned] = useState(false);
  const [historyPages, setHistoryPages] = useState(1);
  const [actionBorrowId, setActionBorrowId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const deletePendingRef = useRef(false);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : 0;

  const { activeBorrows, returnedBorrows, overdue } = useMemo(() => {
    const history = borrowItems.filter(
      (borrow) =>
        borrow.returned &&
        isHistoricalResolution(borrow.returnedAt),
    );
    const active = borrowItems.filter(
      (borrow) =>
        !borrow.returned ||
        !isHistoricalResolution(borrow.returnedAt),
    );
    return {
      activeBorrows: active.sort((a, b) => Number(a.returned) - Number(b.returned)),
      returnedBorrows: history,
      overdue: active.filter((borrow) => !borrow.returned && isBeforeLocalCalendarDay(borrow.dueDate)),
    };
  }, [borrowItems]);
  const visibleReturnedBorrows = useMemo(
    () =>
      showAllReturned
        ? historyPage(returnedBorrows, (borrow) => borrow.returnedAt, historyPages)
        : [],
    [historyPages, returnedBorrows, showAllReturned],
  );
  const actionBorrow = actionBorrowId
    ? borrowItems.find((borrow) => borrow.id === actionBorrowId)
    : undefined;
  const canManageActionBorrow = actionBorrow
    ? canManageBorrowItem(actionBorrow, currentUserId, isHost)
    : false;

  const resetForm = () => {
    setItem("");
    setNotes("");
    setBorrowedFrom("");
    setExternalOwnerName("");
    draftIdRef.current = Crypto.randomUUID();
    setBorrowedBy(currentUserId);
    setBorrowedDate(dateInput());
    setDueDate(dateInput(7));
    setPrivateEntry(false);
    setFormError(null);
    setEditingId(null);
  };

  const closeModal = () => {
    if (savePendingRef.current) return;
    Keyboard.dismiss();
    setShowModal(false);
    resetForm();
  };

  const openAdd = () => {
    resetForm();
    savePendingRef.current = false;
    setSaving(false);
    setShowModal(true);
  };

  // Home's quick-add menu navigates here with a fresh `add` token to open the form.
  const { add: addToken } = useLocalSearchParams<{ add?: string }>();
  useEffect(() => {
    if (!addToken) return;
    openAdd();
    router.setParams({ add: undefined } as never);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addToken]);

  const openEdit = (b: BorrowItem) => {
    setEditingId(b.id);
    setItem(b.item);
    setBorrowedFrom(b.borrowedFrom);
    setExternalOwnerName(b.externalOwnerName ?? "");
    setBorrowedBy(b.borrowedBy ?? currentUserId);
    setBorrowedDate(borrowDateInput(b.borrowedAt));
    setDueDate(borrowDateInput(b.dueDate));
    setNotes(b.notes ?? "");
    setPrivateEntry(b.visibility === "private");
    setShowModal(true);
  };

  const openBorrowActions = (borrowId: string) => {
    if (
      actionBorrowId &&
      borrowItems.some((entry) => entry.id === actionBorrowId)
    ) return;
    const borrow = borrowItems.find((entry) => entry.id === borrowId);
    if (!borrow || !canManageBorrowItem(borrow, currentUserId, isHost)) return;
    setActionError(null);
    setActionBorrowId(borrowId);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleDeleteBorrow = async (borrowId: string) => {
    if (deletePendingRef.current) return;
    deletePendingRef.current = true;
    try {
      const deleted = await deleteBorrowItem(borrowId);
      if (deleted) return;
      setActionError("This borrowing record could not be deleted.");
    } catch {
      setActionError("This borrowing record could not be deleted.");
    } finally {
      deletePendingRef.current = false;
    }
  };

  const handleSave = async () => {
    if (savePendingRef.current) return;
    const borrowedAt = parseDateInput(borrowedDate);
    const due = parseDateInput(dueDate, true);
    if (!canSaveBorrowDraft({ item, ownerId: borrowedFrom, borrowerId: borrowedBy, externalOwnerName, householdMemberIds: roommates.map(member => member.id) })) {
      setFormError("Choose an owner, borrower, and item. Enter a name when the owner is Other.");
      return;
    }
    if (!borrowedAt || !due || new Date(due) < new Date(borrowedAt)) {
      setFormError("Enter valid dates, with the due date on or after the borrowed date.");
      return;
    }
    savePendingRef.current = true;
    setSaving(true);
    setFormError(null);
    try {
      const entry = { item: item.trim(), borrowedFrom, borrowedBy, borrowedAt, dueDate: due,
        externalOwnerName: borrowedFrom === OTHER_BORROW_OWNER ? externalOwnerName.trim() : undefined,
        notes: notes.trim() || undefined, visibility: privateEntry ? "private" as const : "shared" as const };
      const saved = editingId
        ? await updateBorrowItem(editingId, entry)
        : await addBorrowItem({ ...entry, returned: false }, draftIdRef.current);
      if (!saved) throw new Error("This borrowing record could not be saved. Check the participants and try again.");
      savePendingRef.current = false;
      closeModal();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "This borrowing record could not be saved. Please try again.");
    } finally {
      savePendingRef.current = false;
      setSaving(false);
    }
  };

  const handleReturn = (id: string) => {
    const borrow = borrowItems.find((item) => item.id === id);
    if (!borrow) return;
    returnBorrowItem(id);
    if (borrow.returned) tapLight();
    else hapticSuccess();
  };

  const reminderRoute=useLocalSearchParams<{borrowId?:string;householdId?:string}>();
  const openedReminder=useRef<string|undefined>(undefined);
  useEffect(()=>{
    const id=reminderRoute.borrowId;
    if(!id){openedReminder.current=undefined;return;}
    if(reminderRoute.householdId&&reminderRoute.householdId!==householdId)return;
    if(openedReminder.current===id||!borrowItems.some(b=>b.id===id))return;
    openedReminder.current=id;openBorrowActions(id);router.setParams({borrowId:undefined,householdId:undefined});
  },[reminderRoute.borrowId,reminderRoute.householdId,householdId,borrowItems]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Borrowing"
        topPadding={topPad + 16}
      />

      {overdue.length > 0 ? (
        <View
          style={[
            styles.overdueAlert,
            {
              backgroundColor: colors.primary + "12",
              borderColor: colors.border,
            },
          ]}
        >
          <Feather name="alert-circle" size={16} color={colors.primary} />
          <Text style={[styles.overdueText, { color: colors.primary }]}>
            {overdue.length} item{overdue.length > 1 ? "s" : ""} overdue — time to return!
          </Text>
        </View>
      ) : null}
      {actionError ? (
        <InlineFeedback message={actionError} tone="error" style={styles.actionError} />
      ) : null}

      <FlatList
        // History rows stay virtualized with the active list when expanded.
        data={[
          ...activeBorrows,
          ...visibleReturnedBorrows,
        ]}
        keyExtractor={(b) => b.id}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: Math.max(scrollBottomPadding, 90 + botPad) },
        ]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          returnedBorrows.length > 0 && !showAllReturned && activeBorrows.length === 0 ? null : (
            <EmptyState
              icon="repeat"
            title="Nothing borrowed"
            subtitle="Privately or publicly track any item between any two Sweetmates"
            />
          )
        }
        ListHeaderComponent={<View>
          <OutstandingItemsSection kind="borrow" inset={false} onOpen={item=>openBorrowActions(item.id)} onReturn={async id=>{await returnBorrowItem(id);hapticSuccess();}}/>
          {activeBorrows.length > 0 ? (
            <Text
              style={[
                styles.sectionHeader,
                { color: colors.mutedForeground },
              ]}
            >
              Active ({activeBorrows.length})
            </Text>
          ) : null}
        </View>}
        ListFooterComponent={
          !showAllReturned ? (
            <HistoryDisclosure
              count={returnedBorrows.length}
              expanded={false}
              onToggle={() => {
                setHistoryPages(1);
                setShowAllReturned(true);
              }}
            />
          ) : (
            <View style={styles.historyFooter}>
              {returnedBorrows.length === 0 ? (
                <HistoryDisclosure
                  count={0}
                  expanded
                  onToggle={() => setShowAllReturned(false)}
                >
                  <EmptyState
                    icon="archive"
                    title="No returned items"
                    subtitle="Returned items move here after seven days"
                  />
                </HistoryDisclosure>
              ) : null}
              {visibleReturnedBorrows.length < returnedBorrows.length ? (
                <TouchableOpacity
                  style={[styles.hideReturnedBtn, { borderColor: colors.border }]}
                  accessibilityRole="button"
                  accessibilityLabel="Load more borrowing history"
                  onPress={() => setHistoryPages((page) => page + 1)}
                  activeOpacity={0.7}
                >
                  <Feather name="plus" size={14} color={colors.primary} />
                  <Text style={[styles.hideReturnedText, { color: colors.primary }]}>
                    Load more
                  </Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                style={[styles.hideReturnedBtn, { borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityState={{ expanded: true }}
                aria-expanded={true}
                accessibilityLabel={`Hide borrowing history, ${returnedBorrows.length} records`}
                hitSlop={{ top: 6, bottom: 6 }}
                onPress={() => setShowAllReturned(false)}
                activeOpacity={0.7}
              >
                <Feather name="chevron-up" size={14} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>
          )
        }
        renderItem={({ item: borrow, index }) => {
          const showReturnedHeader =
            returnedBorrows.length > 0 &&
            index === activeBorrows.length &&
            returnedBorrows.length > 0;
          const owner = roommates.find((r) => r.id === borrow.borrowedFrom);
          const borrower = roommates.find((r) => r.id === borrow.borrowedBy);
          const ownerName = borrow.externalOwnerName ?? owner?.name ?? borrow.ownerName ?? "Former Sweetmate";
          const borrowerName = borrower?.name ?? borrow.borrowerName ?? "Former Sweetmate";
          const isSelfBorrow = borrow.borrowedFrom === borrow.borrowedBy;
          const isOverdueItem =
            !borrow.returned && isBeforeLocalCalendarDay(borrow.dueDate);
          const dueText = borrow.returned
            ? `Returned ${new Date(borrow.returnedAt ?? "").toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
            : formatDue(borrow.dueDate);
          const isOwner = isBorrowReturnOwner(borrow, currentUserId);
          const isBorrower = borrow.borrowedBy === currentUserId;
          const isPrivate = borrow.visibility === "private";
          const canManage = canManageBorrowItem(
            borrow,
            currentUserId,
            isHost,
          );
          const canUndoReturn = borrow.returned && (isPrivate || isOwner || isHost);
          const canConfirmReturn =
            !borrow.returned &&
            Boolean(borrow.returnRequestedAt) &&
            (isPrivate || isOwner || isHost);
          const canRequestReturn =
            !borrow.returned &&
            !borrow.returnRequestedAt &&
            (isPrivate || isBorrower || isOwner || isHost);
          const showReturnAction =
            canUndoReturn || canConfirmReturn || canRequestReturn || (isBorrower && Boolean(borrow.returnRequestedAt));
          const returnActionDisabled =
            !isPrivate &&
            isBorrower &&
            !isOwner &&
            !isHost &&
            Boolean(borrow.returnRequestedAt);
          const returnLabel = borrow.returned
            ? "Undo"
            : canConfirmReturn
              ? "Confirm"
              : borrow.returnRequestedAt
                ? "Awaiting owner"
                : isPrivate || isOwner || isHost
                  ? "Mark returned"
                  : "Request return";

          return (
            <>
              {showReturnedHeader ? (
                <HistoryDisclosure
                  count={returnedBorrows.length}
                  expanded={showAllReturned}
                  onToggle={() => setShowAllReturned(false)}
                />
              ) : null}
              <CompletionMotion motionKey={`borrow:${currentUserId}:${householdId}:${borrow.id}`} completed={borrow.returned}>
              <Surface
                style={[
                  styles.borrowCard,
                  {
                    borderColor: colors.border,
                    opacity: borrow.returned ? 0.65 : 1,
                  },
                ]}
              >
                <TouchableOpacity
                  style={styles.cardContent}
                  activeOpacity={canManage ? 0.7 : 1}
                  delayLongPress={450}
                  onPress={canManage ? () => openBorrowActions(borrow.id) : undefined}
                  onLongPress={
                    canManage
                      ? () => openBorrowActions(borrow.id)
                      : undefined
                  }
                  accessible
                  accessibilityRole={canManage ? "button" : undefined}
                  accessibilityLabel={`${borrow.item}. ${borrowerName} borrowed from ${ownerName}. ${dueText}`}
                  accessibilityHint={
                    canManage
                      ? "Tap for Edit and Delete actions"
                      : undefined
                  }
                  accessibilityActions={
                    canManage
                      ? [{ name: "activate", label: "More actions" }]
                      : undefined
                  }
                  onAccessibilityAction={
                    canManage
                      ? (event) => {
                          if (event.nativeEvent.actionName === "activate") {
                            openBorrowActions(borrow.id);
                          }
                        }
                      : undefined
                  }
                >
                  <CompletionText
                    completed={borrow.returned}
                    style={[
                      styles.borrowItemName,
                      {
                        color: borrow.returned
                          ? colors.mutedForeground
                          : colors.foreground,
                      },
                    ]}
                    numberOfLines={2}
                  >
                    {borrow.item}
                  </CompletionText>
                  {isPrivate ? (
                    <View
                      style={[styles.privateBadge, { backgroundColor: colors.primary + "12" }]}
                      accessibilityLabel="Private entry. Only you can see this record."
                    >
                      <Feather name="lock" size={11} color={colors.primary} />
                      <Text style={[styles.privateBadgeText, { color: colors.primary }]}>
                        Private
                      </Text>
                    </View>
                  ) : null}
                  {isSelfBorrow ? (
                    <Text
                      style={[styles.ownerText, { color: colors.mutedForeground }]}
                      accessibilityLabel={`Owner and borrower: ${isOwner ? "You" : ownerName}`}
                    >
                      {isOwner ? "Borrowing from yourself" : `Self-borrow · ${ownerName}`}
                    </Text>
                  ) : owner ? (
                    <View style={styles.ownerRow}>
                      <RoommateAvatar
                        name={owner.name}
                        color={owner.color}
                        size={18}
                        imageUri={owner.avatarUri}
                      />
                      <Text
                        style={[
                          styles.ownerText,
                          { color: colors.mutedForeground },
                        ]}
                      >
                        {borrowerName} borrowed from {ownerName}
                      </Text>
                    </View>
                  ) : (
                    <Text style={[styles.ownerText, { color: colors.mutedForeground }]}>
                      {borrowerName} borrowed from {ownerName}
                    </Text>
                  )}
                  {borrow.notes ? (
                    <Text
                      style={[styles.notesText, { color: colors.mutedForeground }]}
                      numberOfLines={1}
                    >
                      {borrow.notes}
                    </Text>
                  ) : null}
                  <Text
                    style={[
                      styles.dueText,
                      {
                        color: borrow.returned
                          ? colors.success
                          : isOverdueItem
                          ? colors.primary
                          : colors.mutedForeground,
                        fontFamily: isOverdueItem
                          ? "Inter_600SemiBold"
                          : "Inter_400Regular",
                      },
                    ]}
                  >
                    {dueText}
                  </Text>
                </TouchableOpacity>

                {showReturnAction ? (
                <View style={styles.cardActions}>
                  <TouchableOpacity
                    style={[
                      styles.returnBtn,
                      borrow.returned
                        ? { backgroundColor: colors.muted, borderColor: colors.border }
                        : { backgroundColor: colors.success + "18", borderColor: colors.success + "44" },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`${returnLabel}: ${borrow.item}`}
                    onPress={() => handleReturn(borrow.id)}
                    disabled={returnActionDisabled}
                  >
                    <Feather
                      name={borrow.returned ? "rotate-ccw" : "check"}
                      size={14}
                      color={borrow.returned ? colors.mutedForeground : colors.success}
                    />
                    <Text
                      style={[
                        styles.returnBtnText,
                        { color: borrow.returned ? colors.mutedForeground : colors.success },
                      ]}
                    >
                      {returnLabel}
                    </Text>
                  </TouchableOpacity>
                </View>
                ) : null}
              </Surface>
              </CompletionMotion>
            </>
          );
        }}
      />

      <FloatingActionButton
        accessibilityLabel="Add borrowed item"
        onPress={openAdd}
      />

      <ActionMenuModal
        visible={Boolean(actionBorrow && canManageActionBorrow)}
        title={actionBorrow?.item ?? "Borrowing record"}
        subtitle="Manage this borrowing record"
        onClose={() => setActionBorrowId(null)}
        actions={
          actionBorrow && canManageActionBorrow
            ? [
                {
                  key: "edit",
                  label: "Edit",
                  icon: "edit-2",
                  runAfterDismiss: true,
                  onPress: () => openEdit(actionBorrow),
                },
                {
                  key: "delete",
                  label: "Delete",
                  icon: "trash-2",
                  destructive: true,
                  confirmation: {
                    title: `Delete “${actionBorrow.item}”?`,
                    message: "This permanently removes the borrowing record.",
                    confirmLabel: "Delete",
                  },
                  onPress: () => {
                    void handleDeleteBorrow(actionBorrow.id);
                  },
                },
              ]
            : []
        }
      />

      <Modal visible={showModal} transparent animationType="slide" onRequestClose={closeModal}>
        <KeyboardAvoidingView behavior={KEYBOARD_BEHAVIOR} style={[styles.editorKeyboard, { paddingTop: insets.top + 12 }]} pointerEvents="box-none">
        <Pressable style={styles.overlay} onPress={closeModal} disabled={saving} accessibilityRole="button" accessibilityLabel="Close borrowing editor" />
        <Surface
          level="modal"
          style={[
            styles.sheet,
            {
              paddingBottom: insets.bottom + 24,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Text style={[styles.sheetTitle, { color: colors.foreground, flex: 1 }]}>
              {editingId ? "Edit borrowing" : "Log borrowing"}
            </Text>
            <TouchableOpacity onPress={closeModal} disabled={saving} accessibilityState={{ disabled: saving }} accessibilityRole="button" accessibilityLabel="Close borrowing editor" style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}>
              <Feather name="x" size={20} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheetContent}>
          <Text style={[styles.label, { color: colors.mutedForeground }]}>
            Item
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.secondary,
                color: colors.foreground,
                borderColor: colors.border,
              },
            ]}
            editable={!saving}
            accessibilityLabel="Borrowed item"
            placeholder="e.g. Phone charger"
            placeholderTextColor={colors.mutedForeground}
            value={item}
            onChangeText={setItem}
          />

              <FormRowGroup>
<FormDisclosure grouped icon="user" title="Owner" summary={borrowedFrom === OTHER_BORROW_OWNER ? externalOwnerName || "Other" : roommates.find(person => person.id === borrowedFrom)?.name ?? "Choose person"}>
          <Text style={[styles.label, { color: colors.mutedForeground }]}>
            Owner
          </Text>
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingVertical: 4 }}
          >
            {roommates.map((r) => (
                <TouchableOpacity
                  key={r.id}
                  disabled={saving}
                  accessibilityRole="radio"
                  accessibilityLabel={`Owner: ${r.name}`}
                  accessibilityState={{ checked: borrowedFrom === r.id, disabled: saving }}
                  aria-checked={borrowedFrom === r.id}
                  style={[
                    styles.roommateChip,
                    setupChipColors(colors, borrowedFrom === r.id),
                  ]}
                  onPress={() => setBorrowedFrom(r.id)}
                >
                  <RoommateAvatar name={r.name} color={r.color} size={22} imageUri={r.avatarUri} />
                  <Text
                    style={[setupChipText, { color: colors.foreground }]}
                  >
                    {r.name}
                  </Text>
                  {borrowedFrom === r.id && <Feather name="check" size={14} color={colors.foreground} />}
                </TouchableOpacity>
              ))}
            <TouchableOpacity disabled={saving} accessibilityRole="radio" accessibilityLabel="Owner: Other" aria-checked={borrowedFrom === OTHER_BORROW_OWNER} accessibilityState={{ checked: borrowedFrom === OTHER_BORROW_OWNER, disabled: saving }}
              onPress={() => setBorrowedFrom(OTHER_BORROW_OWNER)}
              style={[styles.roommateChip, setupChipColors(colors, borrowedFrom === OTHER_BORROW_OWNER)]}>
              <Text style={[setupChipText, { color: colors.foreground }]}>Other</Text>
              {borrowedFrom === OTHER_BORROW_OWNER && <Feather name="check" size={14} color={colors.foreground} />}
            </TouchableOpacity>
          </View>
          {borrowedFrom === OTHER_BORROW_OWNER && <>
            <Text style={[styles.label, { color: colors.mutedForeground }]}>Owner name</Text>
            <TextInput editable={!saving} accessibilityLabel="Other owner name" value={externalOwnerName} onChangeText={setExternalOwnerName} maxLength={100}
              placeholder="e.g. Alex or a repair shop" placeholderTextColor={colors.mutedForeground}
              style={[styles.input, { backgroundColor: colors.secondary, color: colors.foreground, borderColor: colors.border }]} />
          </>}

              </FormDisclosure>
              <FormDisclosure grouped last icon="users" title="Borrower" summary={roommates.find(person => person.id === borrowedBy)?.name ?? "Choose person"}>
          <Text style={[styles.label, { color: colors.mutedForeground }]}>
            Borrower
          </Text>
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingVertical: 4 }}
          >
            {roommates.map((r) => (
              <TouchableOpacity
                key={r.id}
                disabled={saving}
                accessibilityRole="radio"
                accessibilityLabel={`Borrower: ${r.name}`}
                accessibilityState={{ checked: borrowedBy === r.id, disabled: saving }}
                aria-checked={borrowedBy === r.id}
                style={[
                  styles.roommateChip,
                  setupChipColors(colors, borrowedBy === r.id),
                ]}
                onPress={() => setBorrowedBy(r.id)}
              >
                <RoommateAvatar name={r.name} color={r.color} size={22} imageUri={r.avatarUri} />
                <Text
                  style={[setupChipText, { color: colors.foreground }]}
                >
                  {r.id === currentUserId ? `${r.name} (You)` : r.name}
                </Text>
                {borrowedBy === r.id && <Feather name="check" size={14} color={colors.foreground} />}
              </TouchableOpacity>
            ))}
          </View>

              </FormDisclosure>
              </FormRowGroup>
              <FormDisclosure title="Dates" summary={`${borrowedDate} · Due ${dueDate || "No date"}`}>
          <View style={styles.dateRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Borrowed date</Text>
              <CalendarDateField accessibilityLabel="Borrowed date" value={borrowedDate} onChange={setBorrowedDate} disabled={saving} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Due date</Text>
              <CalendarDateField accessibilityLabel="Borrowing due date" value={dueDate} onChange={setDueDate} disabled={saving} optional />
            </View>
          </View>

              </FormDisclosure>
          <View
            style={[
              styles.privacyRow,
              { backgroundColor: colors.secondary, borderColor: colors.border },
            ]}
          >
            <View style={[styles.privacyIcon, { backgroundColor: colors.primary + "14" }]}>
              <Feather name="lock" size={17} color={colors.primary} />
            </View>
            <View style={styles.privacyCopy}>
              <Text style={[styles.privacyTitle, { color: colors.foreground }]}>
                Private entry
              </Text>
              <Text style={[styles.privacyDescription, { color: colors.mutedForeground }]}>
                {editingId
                  ? `${privateEntry ? "Only you can see this entry." : "Your household can see this entry."} Visibility is fixed after creation.`
                  : privateEntry ? "Only you can see this in your personal borrowing log." : "Your household can see this borrowing entry."}
              </Text>
            </View>
            <AppSwitch
              value={privateEntry}
              onValueChange={setPrivateEntry}
              disabled={editingId !== null || saving}
              accessibilityLabel="Private entry"
              accessibilityHint="When enabled, only you can retrieve and view this borrowing entry"
            />
          </View>

              <FormDisclosure title="Add a note" summary={notes.trim() ? "Added" : "Optional"}>
          <Text style={[styles.label, { color: colors.mutedForeground }]}>
            Notes (optional)
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.secondary,
                color: colors.foreground,
                borderColor: colors.border,
              },
            ]}
            editable={!saving}
            placeholder="Any details..."
            placeholderTextColor={colors.mutedForeground}
            value={notes}
            onChangeText={setNotes}
          />

              </FormDisclosure>
          </ScrollView>
          {formError && (
            <InlineFeedback message={formError} tone="error" />
          )}

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Save borrowing transaction"
            style={[
              styles.saveBtn,
              {
                backgroundColor: canSaveBorrowDraft({
                  item,
                  ownerId: borrowedFrom,
                  borrowerId: borrowedBy,
                  externalOwnerName,
                  householdMemberIds: roommates.map((member) => member.id),
                }) && !saving
                  ? colors.action
                  : colors.muted,
              },
            ]}
            disabled={
              saving ||
              !canSaveBorrowDraft({
                item,
                ownerId: borrowedFrom,
                borrowerId: borrowedBy,
                externalOwnerName,
                householdMemberIds: roommates.map((member) => member.id),
              })
            }
            onPress={handleSave}
          >
            {saving ? (
              <ActivityIndicator color={colors.actionForeground} />
            ) : (
              <Text style={[styles.saveBtnText, { color: colors.actionForeground }]}>Save</Text>
            )}
          </TouchableOpacity>
        </Surface>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  dateRow: { flexDirection: "row", gap: 10 },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  title: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 30, lineHeight: 36 },
  subtitle: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 13, marginTop: 2 },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headerButtons: { flexDirection: "row", alignItems: "center", gap: 8 },
  overdueAlert: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  overdueText: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 13, flex: 1 },
  actionError: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  list: { paddingHorizontal: 16, gap: 12 },
  sectionHeader: {
    fontFamily: "Inter_600SemiBold", includeFontPadding: false,
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  borrowCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: 16,
    borderRadius: 22,
    borderWidth: 1,
    gap: 12,
  },
  cardContent: { flex: 1, minWidth: 0, gap: 3 },
  borrowItemName: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 15 },
  privateBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  privateBadgeText: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 11 },
  ownerRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  ownerText: { flexShrink: 1, fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 12 },
  notesText: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 12, fontStyle: "italic" },
  dueText: { fontSize: 12, marginTop: 2 },
  cardActions: { alignItems: "flex-end", gap: 8 },
  returnBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  returnBtnText: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 12 },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.35)" },
  editorKeyboard: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingTop: 12,
    gap: 4,
    maxHeight: "100%",
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    flexShrink: 1,
  },
  sheetContent: { paddingBottom: 4, gap: 16 },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 16,
  },
  sheetTitle: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 20, marginBottom: 12 },
  label: { fontFamily: "Inter_500Medium", includeFontPadding: false, fontSize: 13, marginTop: 8, marginBottom: 6 },
  input: {
    borderRadius: 14,
    borderWidth: 0,
    paddingHorizontal: 14,
    paddingVertical: 15,
    fontSize: 15,
    fontFamily: "Inter_400Regular", includeFontPadding: false,
  },
  roommateChip: { ...setupChipShape, maxWidth: "100%" },
  privacyRow: {
    minHeight: 72,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  privacyIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  privacyCopy: { flex: 1, minWidth: 0 },
  privacyTitle: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 14 },
  privacyDescription: {
    fontFamily: "Inter_400Regular", includeFontPadding: false,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  dueChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  saveBtn: { marginTop: 12, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  saveBtnText: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 16 },

  historyFooter: { gap: 8 },
  hideReturnedBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    marginTop: 12,
  },
  hideReturnedText: { fontFamily: "Inter_500Medium", includeFontPadding: false, fontSize: 12 },
});
