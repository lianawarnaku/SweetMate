import { AppleCalendarControls } from "@/components/AppleCalendarControls";
import type { Href } from "expo-router";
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
import { GlassButton } from "@/components/GlassButton";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useSettingsSectionNavigation } from "@/hooks/useSettingsSectionNavigation";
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
import { interaction } from "@/constants/designTokens";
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
  value,
  onContentLayout,
  onLayout,
  onToggle,
}: {
  title: string;
  subtitle?: string;
  icon: React.ComponentProps<typeof Feather>["name"];
  children: ReactNode;
  defaultOpen?: boolean;
  headerAccessory?: ReactNode;
  value?: string;
  onContentLayout?: (event: LayoutChangeEvent) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  onToggle?: () => void;
}) {
  const colors = useTheme();
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => { if (defaultOpen) setOpen(true); }, [defaultOpen]);

  return (
    <View onLayout={onLayout} style={[styles.collapsibleSection, { borderBottomColor: colors.border }]}>
      <View style={styles.collapsibleHeader}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        accessibilityLabel={`${title}, ${open ? "collapse" : "expand"}`}
        onPress={() => { onToggle?.(); setOpen((current) => !current); }}
        style={[styles.collapsibleToggle, headerAccessory ? styles.collapsibleToggleWithAccessory : undefined]}
      >
        <View
          style={[
            styles.sectionIcon,
          ]}
        >
          <Feather name={icon} size={22} color={colors.primary} />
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
        {value ? <Text style={[styles.sectionValue, { color: colors.mutedForeground }]}>{value}</Text> : null}
        <Feather
          accessible={false}
          name={open ? "chevron-down" : "chevron-right"}
          size={19}
          color={open ? colors.primary : colors.mutedForeground}
        />
      </TouchableOpacity>
      {headerAccessory ? <View style={styles.collapsibleHeaderAccessory}>{headerAccessory}</View> : null}
      </View>
      {open ? <View onLayout={onContentLayout} style={styles.collapsibleContent}>{children}</View> : null}
      <View style={[styles.sectionDivider, { backgroundColor: open ? colors.primary + "55" : colors.border }]} />
    </View>
  );
}

function SettingsListRow({ label, onPress, disabled, destructive = false, accessibilityLabel, expanded }: {
  label: string; onPress: () => void; disabled?: boolean; destructive?: boolean; accessibilityLabel?: string; expanded?: boolean;
}) {
  const colors = useTheme();
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} disabled={disabled}
    accessibilityState={expanded === undefined ? undefined : { expanded }} aria-expanded={expanded}
    onPress={onPress} style={[styles.listRow, { borderBottomColor: colors.border, opacity: disabled ? 0.5 : 1 }]}>
    <Text style={[styles.listRowText, { color: destructive ? colors.destructive : colors.foreground }]}>{label}</Text>
    <Feather accessible={false} name={expanded ? "chevron-down" : "chevron-right"} size={17} color={destructive ? colors.destructive : colors.primary} />
  </TouchableOpacity>;
}

export default function SettingsScreen() {
  const params = useLocalSearchParams<{ section?: string }>();
  const { section, settingsScroll, recordSection, recordContentOffset, scheduleSectionScroll, onSettingsScrollBeginDrag } = useSettingsSectionNavigation(params.section);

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
  const [savingProfile, setSavingProfile] = useState(false);
  const profileSaveLock = useRef(false);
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
    if (!name.trim() || profileSaveLock.current) return;
    profileSaveLock.current = true; setSavingProfile(true);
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
    } finally { profileSaveLock.current = false; setSavingProfile(false); }
  };

  const notificationStatuses = useMemberNotificationStatuses(householdId);
  const collapseHouseholdSection = Boolean(householdId) && planningStatus.setupReady && planningStatus.setupComplete;
  const householdSection = (
    <View onLayout={recordSection("household", "profile")} style={styles.householdDetails}>
      <View style={[styles.householdInviteCard, { backgroundColor: colors.inviteCardSurface }]}>
        <Text style={[styles.subheading, { color: colors.foreground, marginTop: 0 }]}>Your household</Text>
        <InviteCodeCard compact list inviteCode={inviteCode} paused={!invitationsEnabled} loading={householdLoading} onRetry={refreshHousehold} />
      </View>
      {roommates.map(roommate => <View key={roommate.id} style={[styles.memberManagementRow, { borderBottomColor: colors.border }]}>
        <RoommateAvatar name={roommate.name} color={roommate.color} size={28} imageUri={roommate.avatarUri} />
        <Text style={[styles.memberManagementName, { color: colors.foreground }]}>{roommate.name}</Text>
        <MemberNotificationBell status={notificationStatuses[roommate.id]} />
        {roommate.id === currentUserId ? <Text style={[styles.memberRole, { color: colors.mutedForeground }]}>You</Text> : null}
        {isHost && roommate.id !== currentUserId ? <TouchableOpacity accessibilityRole="button"
          accessibilityLabel={`Remove ${roommate.name} from ${householdName ?? "this household"}`}
          disabled={removingRoommateId !== null} onPress={() => confirmRemoveRoommate(roommate.id, roommate.name)}
          style={styles.memberRemoveBtn}>
          <Text style={[styles.memberRemoveText, { color: colors.destructive }]}>{removingRoommateId === roommate.id ? "Removing…" : "Remove"}</Text>
        </TouchableOpacity> : null}
      </View>)}
      <SettingsListRow label="Switch household" accessibilityLabel="Switch household" onPress={() => setHouseholdSwitcherOpen(true)} />
      {!isHost && activeSweetId ? <SettingsListRow label="Leave household" destructive onPress={() =>
        confirm("leave_household", `Leave ${householdName ?? "this household"}?`, "You will lose access to this household’s shared data. Your other households are not affected.", () => leaveSweet(activeSweetId), { confirmText: "Leave", destructive: true })} /> : null}
      <SettingsListRow label={deletingHousehold ? "Deleting household…" : "Delete household"} destructive disabled={deletingHousehold} onPress={confirmDeleteHousehold} />
    </View>
  );
  const householdPreferencesSection = (
    <CollapsibleSettingsSection onToggle={onSettingsScrollBeginDrag} title="Household Preferences" icon="home" onLayout={recordSection("planning")}
      defaultOpen={section === "planning" || (!section && planningStatus.needsAttention)}
      headerAccessory={<HouseholdCompletionControl compact chartStatus={planningStatus.chartStatus} />}>
      <SettingsListRow label="Chore chart" accessibilityLabel="Open Chore Chart planning" onPress={() => router.push("/planning?type=chore-chart" as never)} />
      <SettingsListRow label="Your chore preferences" accessibilityLabel="Open your chore preferences" onPress={()=>router.push("/chore-preferences" as Href)} />
      <SettingsListRow label="Sweet essentials" accessibilityLabel="Open Sweet Essentials" onPress={() => router.push("/planning?type=home-checklist" as never)} />
      {isHost && householdId ? <HouseholdInvitationControls embedded householdId={householdId} userId={currentUserId} onChanged={refreshHousehold}
        renderHeader={(onPress, expanded) => <SettingsListRow label="Invitation controls" expanded={expanded} onPress={onPress} />} /> : null}
      <SettingsListRow label="Task difficulty" onPress={() => router.push("/task-difficulty")} />
      <SettingsListRow label={restartingChart ? "Restarting chart…" : "Restart chart process"} disabled={restartingChart} onPress={confirmRestartChart} />
    </CollapsibleSettingsSection>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 8, backgroundColor: colors.background }]}>
        <View style={styles.headerToolbar}>
          <View style={styles.iconBtn} />
          <Text style={[styles.title, { color: colors.foreground }]}>SWEETMATE SETTINGS</Text>
          <GlassButton tone="neutral" accessibilityLabel="Close settings" onPress={() => backWithFallback(router, "/(tabs)")} style={styles.iconBtn}>
            <Feather name="x" size={22} color={colors.foreground} />
          </GlassButton>
        </View>
        <View style={[styles.settingsIntro, { borderBottomColor: colors.border }]}>
          <Text accessibilityRole="header" style={[styles.settingsIntroTitle, { color: colors.foreground }]}>{householdName?.trim() || "Your household"}</Text>
        </View>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={KEYBOARD_BEHAVIOR}>
        <ScrollView ref={settingsScroll} onContentSizeChange={() => scheduleSectionScroll()} onScrollBeginDrag={onSettingsScrollBeginDrag}
          showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
          <CollapsibleSettingsSection onToggle={onSettingsScrollBeginDrag} title="Profile" icon="user" value={me?.name} onLayout={recordSection("profile")}
            onContentLayout={recordContentOffset("profile")} defaultOpen={section === "profile" || section === "household" || (!section && !collapseHouseholdSection)}>
            <View style={styles.profileFields}>
              <View style={styles.avatarRow}>
                <RoommateAvatar name={name || "?"} color={color} size={52} imageUri={avatarUri} />
                <View style={{ flex: 1 }}>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={avatarUri ? "Change profile photo" : "Choose profile photo"} onPress={pickImage} style={styles.photoBtn}>
                    <Text style={[styles.photoBtnText, { color: colors.primary }]}>{avatarUri ? "Change photo" : "Choose photo"}</Text>
                  </TouchableOpacity>
                  {avatarUri ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Remove profile photo" onPress={removePhoto} style={styles.photoBtn}>
                    <Text style={[styles.photoBtnText, { color: colors.primary }]}>Remove photo</Text>
                  </TouchableOpacity> : null}
                </View>
              </View>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Display name</Text>
              <TextInput accessibilityLabel="Display name" style={[styles.input, { color: colors.foreground, borderBottomColor: colors.border }]}
                placeholder="Your name" placeholderTextColor={colors.mutedForeground} value={name} onChangeText={setName} maxLength={32} />
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Profile color</Text>
              <View style={styles.colorRow}>
                {COLOR_PALETTE.map(c => <TouchableOpacity key={c} accessibilityRole="radio" accessibilityLabel={`Profile color ${c}`}
                  accessibilityState={{ checked: color === c }} hitSlop={6} onPress={() => { setColor(c); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
                  style={[styles.colorSwatch, { backgroundColor: c, borderColor: color === c ? colors.foreground : "transparent" }]}>
                  {color === c ? <Feather accessible={false} name="check" size={16} color={colors.actionForeground} /> : null}
                </TouchableOpacity>)}
              </View>
            </View>
            {householdSection}
            <View style={styles.googleSection}>
              <Text style={[styles.subheading, { color: colors.foreground }]}>Google Calendar</Text>
              <Text style={[styles.secondaryText, { color: colors.mutedForeground }]}>{googleCalendarConnected === null
                ? googleConnection.error ? "Connection unavailable" : "Checking connection…"
                : googleCalendarConnected ? !personalSchedule.ready ? "Checking household setup…" : !personalSchedule.configured ? "Not connected in this household"
                  : personalSchedule.prefs?.enabled ? "Connected in this household" : "Importing paused in this household" : "Not connected"}</Text>
              <GoogleScheduleControls key={`google-schedule-settings:${householdId}:${currentUserId}`} placement="settings" schedule={personalSchedule}
                householdId={householdId} day={householdDateKey(new Date(), householdTimezone)} />
              {googleCalendarConnected && personalSchedule.configured ? <SettingsListRow label={googleCalendarBusy ? "Working…" : "Disconnect Google account everywhere"}
                disabled={googleCalendarBusy || googleConnection.checking} onPress={() => void toggleGoogleCalendar()} /> : null}
              {googleConnection.error ? <Text accessibilityRole="alert" style={[styles.secondaryText, { color: colors.destructive }]}>{googleConnection.error}</Text> : null}
            </View>
            <View style={styles.googleSection}><Text style={[styles.subheading,{color:colors.foreground}]}>Apple Calendar</Text><AppleCalendarControls key={`apple-calendar:${currentUserId}:${householdId}`} connection={personalSchedule.appleCalendar} googleConnected={googleCalendarConnected === true} /></View>
            <GlassButton disabled={!dirty || !name.trim() || savingProfile} onPress={() => void save()} style={styles.saveBtn}>
              {savingProfile ? <ActivityIndicator color={colors.actionForeground} /> : <Text style={[styles.saveBtnText, { color: colors.actionForeground }]}>Save profile</Text>}
            </GlassButton>
          </CollapsibleSettingsSection>
          {householdPreferencesSection}
          <CollapsibleSettingsSection onToggle={onSettingsScrollBeginDrag} title="Display Preferences" icon="sliders" onLayout={recordSection("preferences")} defaultOpen={section === "preferences"}>
            <UserPreferencesPanel embedded />
          </CollapsibleSettingsSection>
          <CollapsibleSettingsSection onToggle={onSettingsScrollBeginDrag} title="Help" icon="message-circle" onLayout={recordSection("help")} defaultOpen={section === "help"}>
            <SettingsListRow label="Quick guide" accessibilityLabel="Open Quick guide" onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); track.quickGuideOpened({ source: "settings" }); openQuickGuide();
            }} />
            {session?.user.id ? <FeedbackSection embedded key={session.user.id} userId={session.user.id} /> : null}
          </CollapsibleSettingsSection>
          <CollapsibleSettingsSection onToggle={onSettingsScrollBeginDrag} title="Notifications" icon="bell" onLayout={recordSection("notifications")} defaultOpen={section === "notifications"}>
            {session?.user.id ? <NotificationPreferencesPanel embedded /> : null}
          </CollapsibleSettingsSection>
          <CollapsibleSettingsSection onToggle={onSettingsScrollBeginDrag} title="Privacy & Diagnostics" icon="shield" onLayout={recordSection("privacy")} defaultOpen={section === "privacy"}>
            {session?.user.id ? <AnalyticsPreferencesPanel embedded userId={session.user.id} /> : null}
          </CollapsibleSettingsSection>
          <CollapsibleSettingsSection onToggle={onSettingsScrollBeginDrag} title="Account" icon="key" onLayout={recordSection("account")} defaultOpen={section === "account"}>
            <View style={styles.accountInfo}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Signed in</Text>
              <Text style={[styles.accountEmail, { color: colors.foreground }]}>{session?.user.email ?? "—"}</Text>
            </View>
            {session?.user.id ? <ChangePasswordSection embedded key={`password-security:${session.user.id}`} userId={session.user.id} email={session.user.email ?? ""} /> : null}
            <SettingsListRow label={signingOut ? "Signing out…" : "Sign out"} disabled={signingOut} onPress={() => void handleSignOut()} />
            <SettingsListRow label={deletingAccount ? "Deleting account…" : "Delete my account"} destructive disabled={deletingAccount} onPress={confirmDeleteOwnAccount} />
          </CollapsibleSettingsSection>
        </ScrollView>
      </KeyboardAvoidingView>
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
                  accessibilityRole="button"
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
                      <View key={membership.id} style={[styles.membershipRow, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primary + "0F" : colors.background }]}>
                        <TouchableOpacity style={styles.membershipSelect} accessibilityRole="button" accessibilityState={{ selected }}
                          accessibilityLabel={`${membership.name}, ${membership.role}, ${membership.memberCount ?? 1} members${selected ? ", selected" : ""}`}
                          onPress={() => { if (!selected) switchSweet(membership.sweetId); setHouseholdSwitcherOpen(false); }}>
                          <View style={[styles.sweetIcon, { backgroundColor: colors.secondary }]}><Feather name="home" size={17} color={colors.primary} /></View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={[styles.sweetName, { color: colors.foreground }]} numberOfLines={1}>{membership.name}</Text>
                            <Text style={[styles.sweetMeta, { color: colors.mutedForeground }]}>{membership.role === "owner" ? "Host" : "Member"} · {membership.memberCount ?? 1} {(membership.memberCount ?? 1) === 1 ? "member" : "members"}</Text>
                          </View>
                          {selected ? <Feather name="check-circle" size={20} color={colors.primary} /> : null}
                        </TouchableOpacity>
                        {membership.role !== "owner" ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Leave ${membership.name}`} style={styles.memberRemoveBtn}
                          onPress={() => confirm("leave_household", `Leave ${membership.name}?`, "You will lose access to this household’s shared data. Your other households are not affected.", () => leaveSweet(membership.sweetId), { confirmText: "Leave", destructive: true })}>
                          <Feather name="log-out" size={17} color={colors.mutedForeground} />
                        </TouchableOpacity> : null}
                      </View>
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
  header: { paddingHorizontal: 20 },
  headerToolbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 52 },
  title: { flex: 1, textAlign: "center", fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 13, letterSpacing: 0.8 },
  iconBtn: { width: interaction.comfortableTouchTarget, height: interaction.comfortableTouchTarget, borderRadius: interaction.comfortableTouchTarget / 2, alignItems: "center", justifyContent: "center", padding: 0 },
  settingsIntro: { paddingTop: 18, paddingBottom: 20, borderBottomWidth: StyleSheet.hairlineWidth },
  settingsIntroTitle: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 30, lineHeight: 38, letterSpacing: -0.7 },
  collapsibleSection: {},
  sectionDivider: { marginLeft: 40, height: StyleSheet.hairlineWidth },
  collapsibleHeader: {},
  collapsibleToggle: { minHeight: 76, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 17 },
  collapsibleToggleWithAccessory: { minHeight: 52, paddingBottom: 0 },
  sectionIcon: { width: 26, alignItems: "center", justifyContent: "center" },
  collapsibleHeaderCopy: { flex: 1, minWidth: 0 },
  collapsibleTitle: { fontFamily: "Inter_500Medium", includeFontPadding: false, fontSize: 17, lineHeight: 24 },
  collapsibleSubtitle: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 12, lineHeight: 18, marginTop: 4 },
  sectionValue: { flexShrink: 1, fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 14 },
  collapsibleHeaderAccessory: { marginLeft: 40, paddingBottom: 10 },
  collapsibleContent: { marginLeft: 40, paddingBottom: 22 },
  listRow: { minHeight: 52, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", alignItems: "center", gap: 8 },
  listRowText: { flex: 1, minWidth: 0, fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 14, lineHeight: 21 },
  profileFields: { gap: 12 },
  avatarRow: { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 6 },
  photoBtn: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  photoBtnText: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 13, textDecorationLine: "underline" },
  fieldLabel: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 12, lineHeight: 18 },
  input: { minHeight: 46, width: "100%", paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 16 },
  colorRow: { flexDirection: "row", flexWrap: "wrap", gap: 12, paddingVertical: 4 },
  colorSwatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  subheading: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 14, lineHeight: 21, marginTop: 22, marginBottom: 12 },
  secondaryText: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 13, lineHeight: 20 },
  householdDetails: {},
  householdInviteCard: { borderRadius: 18, padding: 16, marginTop: 22, marginBottom: 12 },
  googleSection: { gap: 4 },
  saveBtn: { minHeight: 46, borderRadius: 12, marginTop: 20 },
  saveBtnText: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 14 },
  accountInfo: { gap: 6, paddingBottom: 10 },
  accountEmail: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 14, lineHeight: 21, flexShrink: 1 },
  memberManagementRow: { minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", alignItems: "center", gap: 9 },
  memberManagementName: { flex: 1, minWidth: 0, fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 14 },
  memberRole: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 12 },
  memberRemoveBtn: { minHeight: 44, justifyContent: "center", paddingLeft: 6 },
  memberRemoveText: { fontFamily: "Inter_500Medium", includeFontPadding: false, fontSize: 12 },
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
  membershipSelect: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 },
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
});
