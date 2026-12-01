import { NotificationPreferencesPanel, MemberNotificationBell, useMemberNotificationStatuses } from "@/components/NotificationControls";
import { HouseholdInvitationControls } from "@/components/HouseholdInvitationControls";
import { backWithFallback } from "@/lib/navigation";
import { ChangePasswordSection } from "@/components/PasswordRecoveryScreen";
import { GoogleScheduleControls } from "@/components/GoogleScheduleControls";
import { householdDateKey } from "@/lib/choreTimezone";
import { useHouseholdPlanningStatus } from "@/hooks/useHouseholdPlanningStatus";
import { signOutWithPushCleanup } from "@/lib/pushRegistration";
import { KEYBOARD_BEHAVIOR } from "@/lib/keyboard";
import { Surface } from "@/components/Surface";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { isSettingsSection, type SettingsSectionId } from "@/lib/settingsDrawer";
import React, { ReactNode, useEffect, useRef, useState } from "react";
import {
  type LayoutChangeEvent,
  ActivityIndicator,
  KeyboardAvoidingView,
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

import { RoommateAvatar } from "@/components/RoommateAvatar";
import { FeedbackSection } from "@/components/FeedbackSection";
import { ActionMenuModal } from "@/components/ActionMenuModal";
import { useAppContext } from "@/context/AppContext";
import { useTheme } from "@/constants/colors";
import { UserPreferencesPanel } from "@/components/UserPreferencesPanel";
import { AnalyticsPreferencesPanel } from "@/components/AnalyticsConsentManager";
import { HouseholdCompletionControl } from "@/components/HouseholdCompletionControl";
import { InviteCodeCard } from "@/components/InviteCodeCard";
import { useSupabaseSession } from "@/hooks/useSupabaseSession";
import { useConfirm } from "@/hooks/useConfirm";
import { supabase } from "@/lib/supabase";
import { error as hapticError } from "@/lib/haptics";
import {
  reportSupabaseError,
  reportRuntimeError,
} from "@/lib/runtimeDiagnostics";
import { track } from "@/lib/analytics";
import { useGoogleCalendarConnection } from "@/hooks/useGoogleCalendarConnection";
const COLOR_PALETTE = [
  "#7B563B",
  "#A66A3F",
  "#C58B57",
  "#9A7B5A",
  "#7D8B6A",
  "#B36A6A",
  "#8C6D80",
  "#6F7D78",
  "#A47C64",
  "#5F493A",
];

function CollapsibleSettingsSection({
  title,
  subtitle,
  icon,
  children,
  defaultOpen = false,
  headerAccessory,
  onLayout,
}: {
  title: string;
  subtitle?: string;
  icon: React.ComponentProps<typeof Feather>["name"];
  children: ReactNode;
  defaultOpen?: boolean;
  headerAccessory?: ReactNode;
  onLayout?: (event: LayoutChangeEvent) => void;
}) {
  const colors = useTheme();
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => { if (defaultOpen) setOpen(true); }, [defaultOpen]);

  return (
    <View onLayout={onLayout} style={styles.collapsibleSection}>
      <View style={[styles.collapsibleHeader, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        accessibilityLabel={`${title}, ${open ? "collapse" : "expand"}`}
        onPress={() => setOpen((current) => !current)}
        style={[styles.collapsibleToggle, headerAccessory ? styles.collapsibleToggleWithAccessory : undefined]}
      >
        <View
          style={[
            styles.linkIcon,
            { backgroundColor: colors.primary + "18" },
          ]}
        >
          <Feather name={icon} size={18} color={colors.primary} />
        </View>
        <View style={styles.collapsibleHeaderCopy}>
          <Text style={[styles.collapsibleTitle, { color: colors.foreground }]}>
            {title}
          </Text>
          {subtitle ? <Text
            style={[
              styles.collapsibleSubtitle,
              { color: colors.mutedForeground },
            ]}
          >
            {subtitle}
          </Text> : null}
        </View>
        <Feather
          accessible={false}
          name={open ? "chevron-down" : "chevron-right"}
          size={19}
          color={colors.mutedForeground}
        />
      </TouchableOpacity>
      {headerAccessory ? <View style={styles.collapsibleHeaderAccessory}>{headerAccessory}</View> : null}
      </View>
      {open ? <View style={styles.collapsibleContent}>{children}</View> : null}
    </View>
  );
}

export default function SettingsScreen() {
  const params = useLocalSearchParams<{ section?: string }>();
  const section = isSettingsSection(params.section) ? params.section : null;
  const settingsScroll = useRef<ScrollView>(null);
  const positions = useRef<Partial<Record<SettingsSectionId, number>>>({});
  const scrolledSection = useRef<string | null>(null);
  const scrollFrame = useRef<number | null>(null);
  const scrollToSection = () => {
    if (!settingsScroll.current || !section || scrolledSection.current === section || positions.current[section] === undefined) return;
    settingsScroll.current?.scrollTo({ y: Math.max(0, positions.current[section]! - 12), animated: false });
    scrolledSection.current = section;
  };
  const scheduleSectionScroll = () => {
    if (scrollFrame.current !== null) cancelAnimationFrame(scrollFrame.current);
    scrollFrame.current = requestAnimationFrame(() => { scrollFrame.current = null; scrollToSection(); });
  };
  useEffect(() => () => { if (scrollFrame.current !== null) cancelAnimationFrame(scrollFrame.current); }, []);
  const recordSection = (id: SettingsSectionId) => (event: LayoutChangeEvent) => {
    positions.current[id] = event.nativeEvent.layout.y;
    scheduleSectionScroll();
  };
  useEffect(() => { scrolledSection.current = null; scrollToSection(); }, [section]);

  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const planningStatus = useHouseholdPlanningStatus();
  const {
    roommates,
    currentUserId,
    updateRoommate,
    householdName,
    householdId,
    householdTimezone,
    personalSchedule,
    inviteCode,
    invitationsEnabled,
    householdLoading,
    refreshHousehold,
    deleteHousehold,
    restartChartProcess,
    isHost,
    householdComplete,
    removeRoommate,
    deleteOwnAccount,
    openQuickGuide,
    memberships,
    activeSweetId,
    switchSweet,
    leaveSweet,
  } = useAppContext();
  const { confirm, info } = useConfirm();
  const me = roommates.find((r) => r.id === currentUserId);
  // Supabase session is guaranteed non-null here — AuthGate would have rendered
  // the sign-in screen instead of Settings otherwise.
  const { session } = useSupabaseSession();
  const [signingOut, setSigningOut] = useState(false);
  const [deletingHousehold, setDeletingHousehold] = useState(false);
  const [deleteHouseholdMenuOpen, setDeleteHouseholdMenuOpen] = useState(false);
  const [restartingChart, setRestartingChart] = useState(false);
  const [removingRoommateId, setRemovingRoommateId] = useState<string | null>(
    null,
  );
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [householdSwitcherOpen, setHouseholdSwitcherOpen] = useState(false);
  const googleConnection = useGoogleCalendarConnection(session?.user.id ?? null);
  const googleCalendarConnected = googleConnection.connected;
  const googleCalendarBusy = googleConnection.busy;
  const toggleGoogleCalendar = async () => {
    if (googleCalendarBusy) return;
    try {
      await googleConnection.disconnect();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      reportRuntimeError("toggle Google Calendar connection", error);
      info("google-calendar-error", "Google Calendar", error instanceof Error ? error.message : "Something went wrong. Please try again.");
      hapticError();
    }
  };
  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      const { error } = await signOutWithPushCleanup();
      if (error) {
        reportSupabaseError("sign out from settings", error);
        info("sign_out_error", "Unable to sign out", "Please check your connection and try again.");
      }
      // AuthGate reacts to onAuthStateChange and swaps back to SignInScreen —
      // this component will unmount, so no need to reset state locally.
    } catch (error) {
      reportRuntimeError("sign out from settings", error);
      info("sign_out_error", "Unable to sign out", "Please check your connection and try again.");
    } finally {
      setSigningOut(false);
    }
  };

  const confirmDeleteHousehold = () => {
    if (!deletingHousehold) setDeleteHouseholdMenuOpen(true);
  };

  const performDeleteHousehold = async () => {
    if (deletingHousehold) return;
    setDeletingHousehold(true);
    try {
      await deleteHousehold();
      await Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      );
      router.replace("/");
    } catch (error) {
      hapticError();
      throw error;
    } finally {
      setDeletingHousehold(false);
    }
  };

  const confirmRestartChart = () => {
    confirm("restart_chart", "Restart chore planning?", "This resets every Sweetmate to Pending so everyone can review and approve again. Your current chores and saved household settings stay in place.", () => {
          void (async () => {
            setRestartingChart(true);
            try {
              await restartChartProcess();
              router.push("/planning?type=chore-chart" as never);
            } catch {
              hapticError();
              info("restart_chart_error", "Could not restart", "Please check your connection and try again.");
            } finally {
              setRestartingChart(false);
            }
          })();
        }, { confirmText: "Restart", destructive: true });
  };

  const confirmRemoveRoommate = (roommateId: string, roommateName: string) => {
    confirm(
      `remove-roommate-${roommateId}`,
      `Remove ${roommateName}?`,
      `${roommateName} will lose household access. The shared invitation code will be replaced and pending invitations and approvals will be revoked. Returning will require a fresh personal invitation or host approval.`,
      () => {
        void (async () => {
          setRemovingRoommateId(roommateId);
          try {
            await removeRoommate(roommateId);
            await Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Success,
            );
          } catch (error) {
            hapticError();
            const message =
              error &&
              typeof error === "object" &&
              "message" in error &&
              typeof error.message === "string"
                ? error.message
                : "The roommate could not be removed.";
            info("remove_roommate_error", "Unable to remove roommate", message);
          } finally {
            setRemovingRoommateId(null);
          }
        })();
      },
      { confirmText: "Remove roommate", destructive: true },
    );
  };

  const confirmDeleteOwnAccount = () => {
    confirm(
      "delete-own-account",
      "Delete your account permanently?",
      "This permanently deletes your SweetMate account, profile, private items, feedback, and connected credentials. Shared records remain as Deleted member. Ownership transfers to another active roommate when needed; Sweets with no other members are deleted. Apple users will confirm with Apple. Previously exported reminders and calendar events remain in those services. Optional analytics erasure is requested separately.",
      () => {
        void (async () => {
          setDeletingAccount(true);
          try {
            await deleteOwnAccount();
            await Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Success,
            );
            router.replace("/");
          } catch (error) {
            hapticError();
            const rawMessage =
              error &&
              typeof error === "object" &&
              "message" in error &&
              typeof error.message === "string"
                ? error.message
                : "";
            const message = rawMessage.includes("Remove all other roommates")
              ? "As the host, remove every other roommate before deleting your account."
              : rawMessage || "Your account could not be deleted.";
            info("delete_account_error", "Unable to delete account", message);
          } finally {
            setDeletingAccount(false);
          }
        })();
      },
      { confirmText: "Delete my account", destructive: true },
    );
  };

  const [name, setName] = useState(me?.name ?? "");
  const [color, setColor] = useState(me?.color ?? COLOR_PALETTE[0]);
  const [avatarUri, setAvatarUri] = useState(me?.avatarUri);

  // Re-sync profile editor when the active roommate changes (after switch user)
  useEffect(() => {
    setName(me?.name ?? "");
    setColor(me?.color ?? COLOR_PALETTE[0]);
    setAvatarUri(me?.avatarUri);
  }, [me?.id]);

  const topPad = Platform.OS === "web" ? 16 : insets.top;
  const dirty =
    name.trim() !== (me?.name ?? "") ||
    color !== (me?.color ?? "") ||
    avatarUri !== me?.avatarUri;

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setAvatarUri(result.assets[0].uri);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const removePhoto = () => {
    setAvatarUri(undefined);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const save = async () => {
    if (!name.trim()) return;
    try {
      await updateRoommate(currentUserId, {
        name: name.trim(),
        color,
        avatarUri,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      backWithFallback(router, "/(tabs)");
    } catch (error) {
      reportRuntimeError("save Sweetmate profile", error);
      info("profile_save_error", "Unable to save profile", "Please check your connection and try again.");
    }
  };

  const notificationStatuses = useMemberNotificationStatuses(householdId);
  const collapseHouseholdSection = Boolean(householdId) && planningStatus.setupReady && planningStatus.setupComplete;
  const householdCard = (
    <View
      style={[
        styles.card,
        styles.householdCard,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        <Text style={[styles.householdSummaryText, { color: colors.mutedForeground }]}>
          {householdComplete ? "Setup complete" : "Setup in progress"}
        </Text>
        {householdComplete && <Feather name="check-square" size={14} color={colors.mutedForeground} />}
      </View>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Switch household"
        accessibilityHint="View, switch, join, or create a household"
        style={[
          styles.householdSwitchButton,
          { borderColor: colors.border },
        ]}
        onPress={() => setHouseholdSwitcherOpen(true)}
      >
        <Feather name="repeat" size={17} color={colors.primary} />
        <Text
          style={[
            styles.householdSwitchButtonText,
            { color: colors.foreground },
          ]}
        >
          {memberships.length > 1
            ? "Switch household"
            : "Manage households"}
        </Text>
        <Feather
          name="chevron-right"
          size={17}
          color={colors.mutedForeground}
        />
      </TouchableOpacity>
      <View style={styles.accountRow}>
        <RoommateAvatar
          name={me?.name ?? "?"}
          color={me?.color ?? colors.primary}
          size={48}
          imageUri={me?.avatarUri}
        />
        <View style={{ flex: 1 }}>
          <Text style={[styles.currentUserLabel, { color: colors.mutedForeground }]}>YOU</Text>
          <Text
            style={[styles.accountName, { color: colors.foreground }]}
          >
            {me?.name ?? "Unknown"}
          </Text>
          <Text
            style={[
              styles.accountUsername,
              { color: colors.mutedForeground },
            ]}
          >
            {isHost ? "Household host" : "Household member"}
          </Text>
        </View>
      </View>
      <View style={styles.householdTileGroup}>
        <InviteCodeCard
          compact
          inviteCode={inviteCode}
          paused={!invitationsEnabled}
          loading={householdLoading}
          onRetry={refreshHousehold}
        />
      </View>
      {isHost && householdId ? <HouseholdInvitationControls householdId={householdId} userId={currentUserId} onChanged={refreshHousehold} /> : null}
      {roommates.length > 0 ? (
        <View
          style={[
            styles.memberManagement,
            { borderTopColor: colors.border },
          ]}
        >
          <Text
            style={[
              styles.memberManagementTitle,
              { color: colors.foreground },
            ]}
          >
            HOUSEHOLD MEMBERS
          </Text>
          <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>Enable nudge alerts so your Sweetmates can reach you. Bells show the last checked device status; phone-setting changes sync when SweetMate opens.</Text>
          {roommates
            .map((roommate) => (
              <View key={roommate.id} style={styles.memberManagementRow}>
                <RoommateAvatar
                  name={roommate.name}
                  color={roommate.color}
                  size={36}
                  imageUri={roommate.avatarUri}
                />
                <Text
                  style={[
                    styles.memberManagementName,
                    { color: colors.foreground },
                  ]}
                >
                  {roommate.name}
                </Text>
                <MemberNotificationBell status={notificationStatuses[roommate.id]} />
                <Text style={[styles.memberRole, { color: colors.mutedForeground }]}>{roommate.id === currentUserId ? "You" : roommate.role === "owner" ? "Owner" : "Member"}</Text>
                {isHost && roommate.id !== currentUserId ? <TouchableOpacity
                  onPress={() =>
                    confirmRemoveRoommate(roommate.id, roommate.name)
                  }
                  disabled={removingRoommateId !== null}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${roommate.name} from ${householdName ?? "this household"}`}
                  style={[
                    styles.memberRemoveBtn,
                    {
                      borderColor: colors.destructive,
                      opacity: removingRoommateId !== null ? 0.55 : 1,
                    },
                  ]}
                >
                  <Feather
                    name="user-minus"
                    size={13}
                    color={colors.destructive}
                  />
                  <Text
                    style={[
                      styles.memberRemoveText,
                      { color: colors.destructive },
                    ]}
                  >
                    {removingRoommateId === roommate.id
                      ? "Removing…"
                      : "Remove"}
                  </Text>
                </TouchableOpacity> : null}
              </View>
            ))}
        </View>
      ) : null}
      <TouchableOpacity
        disabled={deletingHousehold}
        onPress={confirmDeleteHousehold}
        style={[
          styles.switchUserBtn,
          {
            backgroundColor: colors.destructive,
            opacity: deletingHousehold ? 0.6 : 1,
          },
        ]}
      >
        <Feather name="trash-2" size={15} color="#fff" />
        <Text style={styles.switchUserBtnText}>
          {deletingHousehold ? "Deleting household…" : "Delete household"}
        </Text>
      </TouchableOpacity>
    </View>
  );
  const householdSection = collapseHouseholdSection ? (
    <CollapsibleSettingsSection key={`household:${householdId}`} title="YOUR HOUSEHOLD" icon="home" defaultOpen={section === "household"}>
      {householdCard}
    </CollapsibleSettingsSection>
  ) : (
    <>
        <Text
          style={[styles.sectionLabel, { color: colors.mutedForeground }]}
        >
          YOUR HOUSEHOLD
        </Text>
      {householdCard}
    </>
  );

  const householdPreferencesSection = (
    <>
      {/* Planning section */}
      <Text
        style={[styles.sectionLabel, { color: colors.mutedForeground }]}
      >
        HOUSEHOLD PLANNING TOOLS
      </Text>
      <CollapsibleSettingsSection
        title="HOUSEHOLD PREFERENCES"
        defaultOpen={section === "planning"}
        subtitle="Setup, task difficulty, and household planning"
        icon="home"
        headerAccessory={<HouseholdCompletionControl compact chartStatus={planningStatus.chartStatus} />}
      >
        <View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open Chore Chart planning"
            style={[
              styles.linkRow,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
            onPress={() => router.push("/planning?type=chore-chart" as never)}
          >
            <View
              style={[
                styles.linkIcon,
                { backgroundColor: colors.primary + "18" },
              ]}
            >
              <Feather name="calendar" size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.linkTitle, { color: colors.foreground }]}>
                CHORE CHART
              </Text>
              <Text style={[styles.linkSub, { color: colors.mutedForeground }]}>
                Build a fair shared schedule for household chores
              </Text>
            </View>
            <Feather
              name="chevron-right"
              size={18}
              color={colors.mutedForeground}
            />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open Sweet Essentials"
            style={[
              styles.linkRow,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
            onPress={() => router.push("/planning?type=home-checklist" as never)}
          >
            <View
              style={[
                styles.linkIcon,
                { backgroundColor: colors.accent + "18" },
              ]}
            >
              <Feather name="shopping-bag" size={20} color={colors.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.linkTitle, { color: colors.foreground }]}>
                SWEET ESSENTIALS
              </Text>
              <Text style={[styles.linkSub, { color: colors.mutedForeground }]}>
                Browse the optional checklist for setting up your Sweet
              </Text>
            </View>
            <Feather
              name="chevron-right"
              size={18}
              color={colors.mutedForeground}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.linkRow,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
            onPress={() => router.push("/task-difficulty")}
          >
            <View
              style={[
                styles.linkIcon,
                { backgroundColor: colors.accent + "18" },
              ]}
            >
              <Feather name="bar-chart-2" size={19} color={colors.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.linkTitle, { color: colors.foreground }]}>
                TASK DIFFICULTY
              </Text>
              <Text style={[styles.linkSub, { color: colors.mutedForeground }]}>
                Review and edit shared difficulty levels
              </Text>
            </View>
            <Feather
              name="chevron-right"
              size={18}
              color={colors.mutedForeground}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.linkRow,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: restartingChart ? 0.6 : 1,
              },
            ]}
            onPress={confirmRestartChart}
            disabled={restartingChart}
          >
            <View
              style={[
                styles.linkIcon,
                { backgroundColor: colors.warning + "18" },
              ]}
            >
              <Feather name="rotate-ccw" size={18} color={colors.warning} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.linkTitle, { color: colors.foreground }]}>
                RESTART CHART PROCESS
              </Text>
              <Text style={[styles.linkSub, { color: colors.mutedForeground }]}>
                Reset everyone's approval and revise the chart
              </Text>
            </View>
            <Feather
              name="chevron-right"
              size={18}
              color={colors.mutedForeground}
            />
          </TouchableOpacity>
        </View>
      </CollapsibleSettingsSection>
    </>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          { paddingTop: topPad + 12, borderBottomColor: colors.border },
        ]}
      >
        <View style={styles.iconBtn} />
        <Text style={[styles.title, { color: colors.foreground }]}>
          SWEETMATE SETTINGS
        </Text>
        <TouchableOpacity
          onPress={() => backWithFallback(router, "/(tabs)")}
          style={[styles.iconBtn, { backgroundColor: colors.muted }]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Close settings"
        >
          <Feather name="x" size={22} color={colors.foreground} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={KEYBOARD_BEHAVIOR}
      >
        <ScrollView
          ref={settingsScroll}
          onContentSizeChange={() => scheduleSectionScroll()}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={[styles.settingsIntro, { borderBottomColor: colors.border }]}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.settingsIntroTitle,
                  { color: colors.foreground },
                ]}
              >
                {householdName?.trim() || "Your household"}
              </Text>
            </View>
          </View>
          {planningStatus.needsAttention && <View onLayout={recordSection("planning")}>{householdPreferencesSection}</View>}
          {!collapseHouseholdSection && <View onLayout={recordSection("household")}>{householdSection}</View>}

          <Modal
            visible={householdSwitcherOpen}
            transparent
            animationType="slide"
            onRequestClose={() => setHouseholdSwitcherOpen(false)}
          >
            <Pressable
              style={styles.switcherBackdrop}
              onPress={() => setHouseholdSwitcherOpen(false)}
            />
            <Surface
              level="modal"
              style={[
                styles.switcherSheet,
                {
                  borderColor: colors.border,
                  paddingBottom: insets.bottom + 18,
                },
              ]}
            >
              <View
                style={[
                  styles.switcherHandle,
                  { backgroundColor: colors.border },
                ]}
              />
              <View style={styles.switcherHeader}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.switcherTitle, { color: colors.foreground }]}
                  >
                    Manage Households
                  </Text>
                  <Text
                    style={[
                      styles.switcherSubtitle,
                      { color: colors.mutedForeground },
                    ]}
                  >
                    View, switch, create, or join your households
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setHouseholdSwitcherOpen(false)}
                  style={[
                    styles.switcherCloseButton,
                    { backgroundColor: colors.muted },
                  ]}
                  accessibilityLabel="Close household selector"
                >
                  <Feather name="x" size={18} color={colors.foreground} />
                </TouchableOpacity>
              </View>
              <ScrollView
                style={styles.membershipListViewport}
                contentContainerStyle={styles.membershipList}
                showsVerticalScrollIndicator={false}
              >
                {householdLoading ? (
                  <View style={styles.membershipLoading}>
                    <ActivityIndicator color={colors.primary} />
                    <Text style={[styles.emptyMembershipText, { color: colors.mutedForeground }]}>Loading your households…</Text>
                  </View>
                ) : memberships.length === 0 ? (
                  <Text
                    style={[
                      styles.emptyMembershipText,
                      { color: colors.mutedForeground },
                    ]}
                  >
                    You do not belong to a household yet.
                  </Text>
                ) : (
                  memberships.map((membership) => {
                    const selected = membership.sweetId === activeSweetId;
                    return (
                      <TouchableOpacity
                        key={membership.id}
                        style={[
                          styles.membershipRow,
                          {
                            borderColor: selected
                              ? colors.primary
                              : colors.border,
                            backgroundColor: selected
                              ? colors.primary + "0F"
                              : colors.background,
                          },
                        ]}
                        onPress={() => {
                          if (!selected) switchSweet(membership.sweetId);
                          setHouseholdSwitcherOpen(false);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`${membership.name}, ${membership.role}, ${membership.memberCount ?? 1} members${selected ? ", selected" : ""}`}
                      >
                        <View
                          style={[
                            styles.sweetIcon,
                            { backgroundColor: colors.secondary },
                          ]}
                        >
                          <Feather
                            name="home"
                            size={17}
                            color={colors.primary}
                          />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text
                            style={[
                              styles.sweetName,
                              { color: colors.foreground },
                            ]}
                            numberOfLines={1}
                          >
                            {membership.name}
                          </Text>
                          <Text
                            style={[
                              styles.sweetMeta,
                              { color: colors.mutedForeground },
                            ]}
                          >
                            {membership.role === "owner" ? "Host" : "Member"} ·{" "}
                            {membership.memberCount ?? 1}{" "}
                            {(membership.memberCount ?? 1) === 1
                              ? "member"
                              : "members"}
                          </Text>
                        </View>
                        {selected && (
                          <Feather
                            name="check-circle"
                            size={20}
                            color={colors.primary}
                          />
                        )}
                        {membership.role !== "owner" ? <TouchableOpacity
                          onPress={(event) => {
                            event.stopPropagation();
                            confirm("leave_household", `Leave ${membership.name}?`, "You will lose access to this household’s shared data. Your other households are not affected.", () =>
                              leaveSweet(membership.sweetId), { confirmText: "Leave", destructive: true });
                          }}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={`Leave ${membership.name}`}
                        >
                          <Feather
                            name="log-out"
                            size={17}
                            color={colors.mutedForeground}
                          />
                        </TouchableOpacity> : null}
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
              <View style={styles.switcherActionRow}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Create a household"
                style={[
                  styles.switcherActionButton,
                  { borderColor: colors.border },
                ]}
                onPress={() => {
                  setHouseholdSwitcherOpen(false);
                  router.push("/sweet-setup?mode=create&additional=1" as never);
                }}
              >
                <Feather name="plus-circle" size={18} color={colors.primary} />
                <Text
                  style={[
                    styles.switcherActionText,
                    { color: colors.foreground },
                  ]}
                >
                  Create Household
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Join a household"
                style={[styles.switcherActionButton, { borderColor: colors.border }]}
                onPress={() => {
                  setHouseholdSwitcherOpen(false);
                  router.push("/sweet-setup?mode=join&additional=1" as never);
                }}
              >
                <Feather name="user-plus" size={18} color={colors.primary} />
                <Text style={[styles.switcherActionText, { color: colors.foreground }]}>Join Household</Text>
              </TouchableOpacity>
              </View>
            </Surface>
          </Modal>

          <Text
            style={[styles.sectionLabel, { color: colors.mutedForeground }]}
            onLayout={recordSection("profile")}
          >
            YOUR PROFILE
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            {/* Avatar preview + photo controls */}
            <View style={styles.avatarRow}>
              <RoommateAvatar
                name={name || "?"}
                color={color}
                size={84}
                imageUri={avatarUri}
              />
              <View style={{ flex: 1, gap: 8 }}>
                <TouchableOpacity
                  style={[
                    styles.photoBtn,
                    {
                      backgroundColor: colors.action,
                      borderColor: colors.primary,
                    },
                  ]}
                  onPress={pickImage}
                >
                  <Feather name="camera" size={14} color={colors.actionForeground} />
                  <Text style={[styles.photoBtnText, { color: colors.actionForeground }]}>
                    {avatarUri ? "Change Photo" : "Choose Photo"}
                  </Text>
                </TouchableOpacity>
                {avatarUri ? (
                  <TouchableOpacity
                    style={[
                      styles.photoSecondaryBtn,
                      { borderColor: colors.border },
                    ]}
                    onPress={removePhoto}
                  >
                    <Feather
                      name="x"
                      size={13}
                      color={colors.mutedForeground}
                    />
                    <Text
                      style={[
                        styles.photoSecondaryText,
                        { color: colors.mutedForeground },
                      ]}
                    >
                      Remove
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {/* Name input */}
            <Text
              style={[styles.fieldLabel, { color: colors.mutedForeground }]}
            >
              DISPLAY NAME
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: colors.muted,
                  color: colors.foreground,
                  borderColor: colors.border,
                },
              ]}
              placeholder="Your name"
              placeholderTextColor={colors.mutedForeground}
              value={name}
              onChangeText={setName}
              maxLength={32}
            />

            {/* Color picker */}
            <Text
              style={[styles.fieldLabel, { color: colors.mutedForeground }]}
            >
              PROFILE COLOR
            </Text>
            <View style={styles.colorRow}>
              {COLOR_PALETTE.map((c) => {
                const selected = color === c;
                return (
                  <TouchableOpacity
                    key={c}
                    onPress={() => {
                      setColor(c);
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    }}
                    style={[
                      styles.colorSwatch,
                      {
                        backgroundColor: c,
                        borderColor: selected
                          ? colors.foreground
                          : "transparent",
                        borderWidth: selected ? 3 : 0,
                      },
                    ]}
                  >
                    {selected && (
                      <Feather name="check" size={16} color="#fff" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {session?.user.id ? <View onLayout={recordSection("notifications")}><NotificationPreferencesPanel /></View> : null}
          {session?.user.id ? <ChangePasswordSection key={`password-security:${session.user.id}`} userId={session.user.id} email={session.user.email ?? ""} /> : null}

          {collapseHouseholdSection && <View onLayout={recordSection("household")}>{householdSection}</View>}

          {!planningStatus.needsAttention && <View onLayout={recordSection("planning")}>{householdPreferencesSection}</View>}

          <Text
            style={[styles.sectionLabel, { color: colors.mutedForeground }]}
          >
            PERSONAL
          </Text>
          <CollapsibleSettingsSection
            title="APP PREFERENCES"
            onLayout={recordSection("preferences")}
            defaultOpen={section === "preferences"}
            subtitle="Appearance, features, and behavior"
            icon="sliders"
          >
            <UserPreferencesPanel />
          </CollapsibleSettingsSection>

          {session?.user.id ? (
            <CollapsibleSettingsSection
              title="PRIVACY & DIAGNOSTICS"
            onLayout={recordSection("privacy")}
            defaultOpen={section === "privacy"}
              icon="shield"
            >
              <AnalyticsPreferencesPanel userId={session.user.id} />
            </CollapsibleSettingsSection>
          ) : null}

          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border, marginTop: 20 },
            ]}
          >
            <View style={styles.activeHouseholdRow}>
              <View
                style={[
                  styles.linkIcon,
                  { backgroundColor: colors.primary + "18" },
                ]}
              >
                <Feather name="calendar" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  style={[styles.fieldLabel, { color: colors.mutedForeground }]}
                >
                  GOOGLE CALENDAR
                </Text>
                <Text
                  style={[styles.accountName, { color: colors.foreground }]}
                  numberOfLines={1}
                >
                  {googleCalendarConnected === null
                    ? googleConnection.error ? "Connection unavailable" : "Checking connection…"
                    : googleCalendarConnected
                      ? !personalSchedule.ready ? "Checking household setup…"
                        : !personalSchedule.configured ? "Not connected in this household"
                        : personalSchedule.prefs?.enabled ? "Connected in this household" : "Importing paused in this household"
                      : "Not connected"}
                </Text>
              </View>
            </View>
            <GoogleScheduleControls
              key={`google-schedule-settings:${householdId}:${currentUserId}`}
              placement="settings" schedule={personalSchedule} householdId={householdId}
              day={householdDateKey(new Date(), householdTimezone)}
            />
            {googleCalendarConnected && personalSchedule.configured && <TouchableOpacity
              disabled={googleCalendarBusy || googleConnection.checking}
              accessibilityRole="button"
              accessibilityLabel="Disconnect Google account everywhere"
              style={[styles.householdSwitchButton, { borderColor: colors.border, opacity: googleCalendarBusy ? 0.6 : 1 }]}
              onPress={toggleGoogleCalendar}
            >
              <Feather name="x-circle" size={17} color={colors.primary} />
              <Text style={[styles.householdSwitchButtonText, { color: colors.foreground }]}>
                {googleCalendarBusy ? "Working…" : "Disconnect Google account everywhere"}
              </Text>
            </TouchableOpacity>}
            {googleConnection.error && <Text accessibilityRole="alert" style={{ color: colors.destructive, fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19 }}>{googleConnection.error}</Text>}
          </View>

          <Text
            style={[styles.sectionLabel, { color: colors.mutedForeground }]}
            onLayout={recordSection("help")}
          >
            HELP
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open Quick guide"
            style={[
              styles.linkRow,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              track.quickGuideOpened({ source: "settings" });
              openQuickGuide();
            }}
          >
            <View
              style={[
                styles.linkIcon,
                { backgroundColor: colors.primary + "18" },
              ]}
            >
              <Feather name="info" size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.linkTitle, { color: colors.foreground }]}>
                QUICK GUIDE
              </Text>
              <Text style={[styles.linkSub, { color: colors.mutedForeground }]}>
                Revisit a few helpful SweetMate features
              </Text>
            </View>
            <Feather
              name="chevron-right"
              size={18}
              color={colors.mutedForeground}
            />
          </TouchableOpacity>

          {session?.user.id ? (
            <FeedbackSection key={session.user.id} userId={session.user.id} />
          ) : null}

          <CollapsibleSettingsSection
            title="ACCOUNT"
            onLayout={recordSection("account")}
            defaultOpen={section === "account"}
            subtitle={session?.user.email ?? "Sign-in and account controls"}
            icon="user"
          >
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.accountRow}>
                <View
                  style={[
                    styles.accountIcon,
                    { backgroundColor: colors.primary + "18" },
                  ]}
                >
                  <Feather name="cloud" size={20} color={colors.primary} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={[styles.accountName, { color: colors.foreground }]}
                  >
                    Signed in
                  </Text>
                  <Text
                    style={[
                      styles.accountUsername,
                      { color: colors.mutedForeground },
                    ]}
                    numberOfLines={1}
                  >
                    {session?.user.email ?? "—"}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={[
                  styles.switchUserBtn,
                  {
                    backgroundColor: colors.destructive,
                    opacity: signingOut ? 0.6 : 1,
                  },
                ]}
                onPress={handleSignOut}
                disabled={signingOut}
              >
                <Feather name="log-out" size={14} color="#fff" />
                <Text style={styles.switchUserBtnText}>
                  {signingOut ? "Signing out…" : "Sign out"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.outlineDangerBtn,
                  {
                    borderColor: colors.destructive,
                    opacity: deletingAccount ? 0.6 : 1,
                  },
                ]}
                onPress={confirmDeleteOwnAccount}
                disabled={deletingAccount}
              >
                <Feather name="user-x" size={14} color={colors.destructive} />
                <Text
                  style={[
                    styles.outlineDangerBtnText,
                    { color: colors.destructive },
                  ]}
                >
                  {deletingAccount
                    ? "Deleting account…"
                    : "Delete my account"}
                </Text>
              </TouchableOpacity>
              <Text
                style={[styles.accountHint, { color: colors.mutedForeground }]}
              >
                Permanently deletes your login. This is separate from leaving
                or removing someone from a household.
              </Text>
            </View>
          </CollapsibleSettingsSection>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Sticky save button */}
      {dirty && (
        <View
          style={[
            styles.stickyBottom,
            {
              backgroundColor: colors.background,
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.saveBtn,
              { backgroundColor: name.trim() ? colors.action : colors.muted },
            ]}
            disabled={!name.trim()}
            onPress={save}
          >
            <Text style={styles.saveBtnText}>Save Changes</Text>
          </TouchableOpacity>
        </View>
      )}

      <ActionMenuModal
        visible={deleteHouseholdMenuOpen}
        title={householdName ?? "This household"}
        subtitle="Deleting this household permanently removes its chores, expenses, shopping lists, borrowing records, and memberships."
        onClose={() => setDeleteHouseholdMenuOpen(false)}
        actions={[
          {
            key: "delete-household",
            label: deletingHousehold
              ? "Deleting household…"
              : "Delete household",
            icon: "trash-2",
            destructive: true,
            confirmation: {
              title: `Delete ${householdName ?? "this household"}?`,
              message:
                "This cannot be undone. Your other households are not affected.",
              confirmLabel: "Delete permanently",
            },
            onPress: performDeleteHousehold,
          },
        ]}
      />


    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomWidth: 2,
  },
  title: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 23, letterSpacing: 1.8 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionLabel: {
    fontFamily: "Inter_600SemiBold", includeFontPadding: false,
    fontSize: 14,
    textTransform: "uppercase",
    letterSpacing: 1.5,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 10,
  },
  card: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 14,
    shadowColor: "#4A3426",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 2,
  },
  householdCard: {
    gap: 18,
  },
  householdStatusBadge: {
    minHeight: 28,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  householdStatusDot: { width: 6, height: 6, borderRadius: 3 },
  householdStatusText: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 12 },
  householdSummaryText: { fontFamily: "Inter_500Medium", includeFontPadding: false, fontSize: 12 },
  householdTileGroup: {
    gap: 8,
  },
  activeHouseholdRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  householdSwitchButton: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  householdSwitchButtonText: {
    flex: 1,
    fontFamily: "Inter_600SemiBold", includeFontPadding: false,
    fontSize: 14,
  },
  switcherBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.38)",
  },
  switcherSheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    padding: 18,
  },
  switcherHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 14,
  },
  switcherHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  switcherTitle: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 20 },
  switcherSubtitle: {
    fontFamily: "Inter_400Regular", includeFontPadding: false,
    fontSize: 12,
    marginTop: 2,
  },
  switcherCloseButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  membershipList: { gap: 9 },
  membershipListViewport: { maxHeight: 330 },
  membershipLoading: { alignItems: "center", paddingVertical: 14 },
  membershipRow: {
    minHeight: 64,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  sweetIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  sweetName: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 14 },
  sweetMeta: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 11, marginTop: 2 },
  emptyMembershipText: {
    fontFamily: "Inter_400Regular", includeFontPadding: false,
    fontSize: 14,
    paddingVertical: 16,
    textAlign: "center",
  },
  switcherActionButton: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 14,
  },
  switcherActionRow: { gap: 9 },
  switcherActionText: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 14 },
  settingsIntro: {
    marginHorizontal: 20,
    paddingVertical: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  settingsIntroTitle: {
    fontFamily: "Inter_700Bold", includeFontPadding: false,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: 0.4,
  },
  collapsibleSection: {
    marginTop: 20,
  },
  collapsibleHeader: {
    minHeight: 72,
    marginHorizontal: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderRadius: 20,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
  },
  collapsibleToggle: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  collapsibleToggleWithAccessory: {
    flexBasis: "100%",
  },
  collapsibleHeaderAccessory: {
    width: "100%",
  },
  collapsibleHeaderCopy: {
    flex: 1,
    minWidth: 0,
  },
  collapsibleTitle: {
    fontFamily: "Inter_600SemiBold", includeFontPadding: false,
    fontSize: 15,
    letterSpacing: 1,
  },
  collapsibleSubtitle: {
    fontFamily: "Inter_400Regular", includeFontPadding: false,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  collapsibleContent: {
    gap: 10,
    paddingTop: 10,
  },
  accountIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginBottom: 4,
  },
  photoBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  photoBtnText: {
    fontFamily: "Inter_600SemiBold", includeFontPadding: false,
    fontSize: 13,
  },
  photoSecondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    justifyContent: "center",
  },
  photoSecondaryText: { fontFamily: "Inter_500Medium", includeFontPadding: false, fontSize: 12 },
  fieldLabel: {
    fontFamily: "Inter_600SemiBold", includeFontPadding: false,
    fontSize: 13,
    textTransform: "uppercase",
    letterSpacing: 1.2,
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: "Inter_500Medium", includeFontPadding: false,
    fontSize: 15,
  },
  colorRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  colorSwatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  linkRow: {
    marginVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 17,
  },
  linkIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  linkTitle: {
    fontFamily: "Inter_600SemiBold", includeFontPadding: false,
    fontSize: 16,
    letterSpacing: 1.1,
  },
  linkSub: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 13, marginTop: 2 },
  stickyBottom: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  saveBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  saveBtnText: { color: "#fff", fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 15 },

  // ── Account section ──
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  currentUserLabel: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 10, letterSpacing: 1.1 },
  accountName: {
    fontFamily: "Inter_600SemiBold", includeFontPadding: false,
    fontSize: 17,
    letterSpacing: 0.5,
  },
  accountUsername: {
    fontFamily: "Inter_400Regular", includeFontPadding: false,
    fontSize: 13,
    marginTop: 2,
  },
  switchUserBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 11,
    borderRadius: 10,
  },
  switchUserBtnText: {
    color: "#fff",
    fontFamily: "Inter_600SemiBold", includeFontPadding: false,
    fontSize: 13,
  },
  outlineDangerBtn: {
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  outlineDangerBtnText: {
    fontFamily: "Inter_600SemiBold", includeFontPadding: false,
    fontSize: 13,
  },
  accountHint: {
    fontFamily: "Inter_400Regular", includeFontPadding: false,
    fontSize: 11,
    lineHeight: 15,
    textAlign: "center",
  },
  memberManagement: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    gap: 10,
  },
  memberManagementTitle: {
    fontFamily: "Inter_700Bold", includeFontPadding: false,
    fontSize: 12,
    letterSpacing: 1.1,
  },
  memberManagementHint: {
    fontFamily: "Inter_400Regular", includeFontPadding: false,
    fontSize: 11,
    lineHeight: 15,
  },
  memberManagementRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  memberManagementName: {
    flex: 1,
    fontFamily: "Inter_600SemiBold", includeFontPadding: false,
    fontSize: 14,
  },
  memberRole: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 12 },
  memberRemoveBtn: {
    minHeight: 36,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  memberRemoveText: {
    fontFamily: "Inter_600SemiBold", includeFontPadding: false,
    fontSize: 12,
  },
  roommateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  roommateRowName: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 14 },
  linkText: {
    fontFamily: "Inter_500Medium", includeFontPadding: false,
    fontSize: 12,
    marginTop: 2,
    textDecorationLine: "underline",
  },
});
