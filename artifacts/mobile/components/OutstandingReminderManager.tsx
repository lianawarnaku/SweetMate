import { useEffect } from "react";
import { AppState } from "react-native";
import { outstandingReminders } from "@/lib/outstandingReminderStore";
import { supabase } from "@/lib/supabase";
export function OutstandingReminderManager({
  userId,
}: {
  userId: string | null;
}) {
  useEffect(() => {
    void outstandingReminders.setUser(userId);
    if (!userId) return;
    const refresh = () => void outstandingReminders.refresh();
    const foreground = AppState.addEventListener("change", (s) => {
      if (s === "active") refresh();
    });
    // RLS protects financial and private borrowing events; payloads are not retained.
    const channel = supabase
      .channel(`outstanding-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expenses" },
        refresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expense_payments" },
        refresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "shared_borrow_items" },
        refresh,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "private_borrow_items",
          filter: `owner_id=eq.${userId}`,
        },
        refresh,
      )
      .subscribe();
    const timer = setInterval(refresh, 60000);
    return () => {
      foreground.remove();
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [userId]);
  return null;
}
