import React, { useRef, useState } from "react";
import { Text as BaseText, type TextProps, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Crypto from "expo-crypto";
import { GlassButton } from "./GlassButton";
import { useTheme } from "@/constants/colors";
import { useAppContextSelector, type Expense } from "@/context/AppContext";
import { expenseRemainingCents } from "@/lib/expensePolicy";
import { supabase } from "@/lib/supabase";

function Text({ style, ...props }: TextProps) {
  return (
    <BaseText {...props} style={[{ fontFamily: "Inter_400Regular" }, style]} />
  );
}

export function ExpenseNudgeActions({
  expense,
  disabled,
}: {
  expense: Expense;
  disabled: boolean;
}) {
  const colors = useTheme();
  const { currentUserId, roommates } = useAppContextSelector((c) => ({
    currentUserId: c.currentUserId,
    roommates: c.roommates,
  }));
  const [expanded, setExpanded] = useState(false),
    [sending, setSending] = useState<string | null>(null),
    [message, setMessage] = useState("");
  const intents = useRef(new Map<string, string>()),
    sent = useRef(new Set<string>());
  if (expense.paidBy !== currentUserId || expense.settled || expense.voidedAt)
    return null;
  const recipients = roommates.filter(
    (r) => r.id !== currentUserId && expenseRemainingCents(expense, r.id) > 0,
  );
  if (!recipients.length) return null;
  const send = async (recipientId: string) => {
    if (sending || disabled || sent.current.has(recipientId)) return;
    setSending(recipientId);
    setMessage("");
    const id = intents.current.get(recipientId) ?? Crypto.randomUUID();
    intents.current.set(recipientId, id);
    try {
      const { error } = await supabase.rpc("send_expense_nudge", {
        p_expense_id: expense.id,
        p_recipient_id: recipientId,
        p_nudge_id: id,
      });
      if (error) throw error;
      sent.current.add(recipientId);
      setMessage(
        "Nudge saved. Phone alerts depend on their notification settings.",
      );
    } catch (error) {
      const e = error as { code?: string; message?: string };
      setMessage(
        e.code === "P0001"
          ? "A nudge was already sent recently. Please give them time to respond."
          : e.code === "42501"
            ? "This member no longer has an outstanding share you can nudge. Refresh the expense."
            : "Could not confirm this nudge. Retry checks the same request; no payment or expense was changed.",
      );
    } finally {
      setSending(null);
    }
  };
  return (
    <View style={{ width: "100%", gap: 10 }}>
      <GlassButton
        tone="neutral"
        disabled={disabled || !!sending}
        accessibilityLabel="Nudge someone about this expense"
        onPress={() => setExpanded((v) => !v)}
      >
        <Feather name="bell" size={16} color={colors.primary} />
        <Text style={{ fontFamily: "Inter_400Regular", color: colors.primary }}>Nudge…</Text>
      </GlassButton>
      {expanded ? (
        <View style={{ gap: 10 }}>
          <Text style={{ fontFamily: "Inter_400Regular", color: colors.mutedForeground }}>
            Send a friendly nudge to someone who still owes a share. No money is
            transferred.
          </Text>
          {recipients.map((r) => (
            <View
              key={r.id}
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <Text style={{ fontFamily: "Inter_400Regular", flex: 1, color: colors.foreground }}>
                {r.name}
              </Text>
              <GlassButton
                tone="neutral"
                disabled={disabled || !!sending || sent.current.has(r.id)}
                onPress={() => {
                  void send(r.id);
                }}
                accessibilityLabel={`Nudge ${r.name} about this expense`}
              >
                <Text style={{ fontFamily: "Inter_400Regular", color: colors.primary }}>
                  {sending === r.id
                    ? "Sending…"
                    : sent.current.has(r.id)
                      ? "Nudged"
                      : "Send nudge"}
                </Text>
              </GlassButton>
            </View>
          ))}
        </View>
      ) : null}
      {message ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ fontFamily: "Inter_400Regular", color: colors.foreground }}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}
