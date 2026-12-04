import { expenseOutstandingCents } from "@/lib/expensePolicy";
import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useAppContext } from "@/context/AppContext";
import { useTheme } from "@/constants/colors";
import { GlassButton } from "./GlassButton";
import {
  outstandingReminders,
  useOutstandingReminders,
} from "@/lib/outstandingReminderStore";
import {
  outstandingDescription,
  reminderSnoozed,
  type OutstandingItem,
} from "@/lib/outstandingReminders";
export function OutstandingItemsSection({
  kind,
  onOpen,
  onReturn,
  allHouseholds = false,
  inset = true,
}: {
  kind: "expense" | "borrow";
  onOpen: (item: OutstandingItem) => void;
  onReturn?: (id: string) => Promise<unknown>;
  allHouseholds?: boolean;
  inset?: boolean;
}) {
  const { householdId, roommates, currentUserId, expenses, borrowItems } =
    useAppContext();
  const colors = useTheme(),
    state = useOutstandingReminders();
  const running = useRef(false);
  const [visibleLimit, setVisibleLimit] = useState(3);
  useEffect(() => setVisibleLimit(3), [householdId, currentUserId, kind]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  if (state.userId !== currentUserId) return null;
  const items = state.items
    .filter(
      (i) =>
        i.kind === kind && (allHouseholds || i.household_id === householdId),
    )
    .filter((i) => {
      // Hide resolved local items immediately, before realtime refresh arrives.
      if (i.household_id !== householdId) return true;
      if (kind === "expense") {
        const e = expenses.find((e) => e.id === i.id);
        return (
          !e ||
          (!e.settled &&
            !e.voidedAt &&
            (i.role === "owner" ||
              expenseOutstandingCents(e, currentUserId) > 0))
        );
      }
      const b = borrowItems.find((b) => b.id === i.id);
      return !b || !b.returned;
    });
  const run = async (id: string, action: () => Promise<unknown>) => {
    if (running.current) return;
    running.current = true;
    setBusy(id);
    setError("");
    try {
      await action();
      await outstandingReminders.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      running.current = false;
      setBusy(null);
    }
  };
  if (!items.length && !state.error) return null;
  return (
    <View style={[styles.section, !inset && { marginHorizontal: 0 }]}>
      {items.length > 0 && (
        <Text
          accessibilityRole="header"
          style={[styles.heading, { color: colors.foreground }]}
        >
          {allHouseholds
            ? kind === "expense"
              ? "Expenses"
              : "Borrowed items"
            : "Still outstanding"}
        </Text>
      )}
      {items.slice(0, visibleLimit).map((item) => (
        <View
          key={item.id}
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.title, { color: colors.foreground }]}>
            {item.title}
          </Text>
          <Text style={[styles.body, { color: colors.foreground }]}>
            {outstandingDescription(item, roommates)}
          </Text>
          {kind === "expense" && (
            <Text style={[styles.caption, { color: colors.mutedForeground }]}>
              Outstanding for {item.age_days} days
            </Text>
          )}
          <View style={styles.actions}>
            <GlassButton
              tone="neutral"
              accessibilityLabel={`View ${kind === "expense" ? "expense" : "borrowed item"} ${item.title}`}
              onPress={() => onOpen(item)}
            >
              <Text style={[styles.button, { color: colors.foreground }]}>
                {kind === "expense" ? "View expense" : "View item"}
              </Text>
            </GlassButton>
            {item.role === "recipient" && kind === "borrow" && onReturn && (
              <GlassButton
                disabled={!!busy}
                onPress={() => void run(item.id, () => onReturn(item.id))}
              >
                <Text
                  style={[styles.button, { color: colors.actionForeground }]}
                >
                  {busy === item.id ? "Saving…" : "Mark returned"}
                </Text>
              </GlassButton>
            )}
            {item.role === "recipient" && (
              <GlassButton
                tone="neutral"
                disabled={!!busy || state.busy || reminderSnoozed(item)}
                onPress={() =>
                  void run(item.id, () => outstandingReminders.snooze(item))
                }
              >
                <Text style={[styles.button, { color: colors.foreground }]}>
                  {reminderSnoozed(item)
                    ? "Snoozed for 7 days"
                    : busy === item.id
                      ? "Saving…"
                      : "Remind me later"}
                </Text>
              </GlassButton>
            )}
          </View>
        </View>
      ))}
      {items.length > visibleLimit && (
        <GlassButton
          tone="neutral"
          onPress={() => setVisibleLimit((n) => n + 8)}
        >
          <Text style={{ fontFamily: "Inter_400Regular", color: colors.foreground }}>
            Show more outstanding ({items.length - visibleLimit})
          </Text>
        </GlassButton>
      )}
      {!!(error || state.error) && (
        <>
          <Text
            accessibilityRole="alert"
            style={[styles.caption, { color: colors.destructive }]}
          >
            {error || state.error}
          </Text>
          <GlassButton
            tone="neutral"
            onPress={() => void outstandingReminders.refresh()}
          >
            <Text style={{ fontFamily: "Inter_400Regular", color: colors.foreground }}>Retry reminders</Text>
          </GlassButton>
        </>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  section: { gap: 12, marginHorizontal: 16, marginVertical: 16 },
  heading: { fontFamily: "Inter_600SemiBold", fontSize: 17 },
  card: { borderWidth: 1, borderRadius: 18, padding: 16, gap: 9 },
  title: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  body: { fontFamily: "Inter_400Regular", fontSize: 14 },
  caption: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 18 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: { fontFamily: "Inter_500Medium", fontSize: 13, flexShrink: 1 },
});
