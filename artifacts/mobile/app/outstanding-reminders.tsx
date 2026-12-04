import React from "react";
import { ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/constants/colors";
import { useAppContext } from "@/context/AppContext";
import { OutstandingItemsSection } from "@/components/OutstandingItemsSection";
import { GlassButton } from "@/components/GlassButton";
import { useOutstandingReminders } from "@/lib/outstandingReminderStore";
import type { OutstandingItem } from "@/lib/outstandingReminders";
export default function OutstandingRemindersScreen() {
  const colors = useTheme(),
    insets = useSafeAreaInsets(),
    { switchSweet, currentUserId } = useAppContext(),
    state = useOutstandingReminders();
  const open = (item: OutstandingItem) => {
    switchSweet(item.household_id);
    router.push(
      item.kind === "expense"
        ? {
            pathname: "/(tabs)/expenses",
            params: { expenseId: item.id, householdId: item.household_id },
          }
        : {
            pathname: "/(tabs)/borrow",
            params: { borrowId: item.id, householdId: item.household_id },
          },
    );
  };
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + 16,
        paddingBottom: insets.bottom + 24,
      }}
    >
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        <GlassButton tone="neutral" onPress={() => router.canGoBack() ? router.back() : router.replace("/")}>
          <Text style={{ fontFamily: "Inter_400Regular", color: colors.foreground }}>Done</Text>
        </GlassButton>
        <Text
          accessibilityRole="header"
          style={{
            color: colors.foreground,
            fontFamily: "Inter_700Bold",
            fontSize: 26,
          }}
        >
          Still outstanding
        </Text>
        {state.userId === currentUserId &&
          state.ready &&
          !state.items.length && (
            <Text style={{ fontFamily: "Inter_400Regular", color: colors.mutedForeground }}>
              You’re all caught up.
            </Text>
          )}
      </View>
      <OutstandingItemsSection kind="expense" allHouseholds onOpen={open} />
      <OutstandingItemsSection kind="borrow" allHouseholds onOpen={open} />
    </ScrollView>
  );
}
