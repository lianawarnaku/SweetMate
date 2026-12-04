import type { SupabaseClient } from "npm:@supabase/supabase-js@2.110.0";
/** Claims are consumed once even if Expo's acknowledgement is lost. */
export async function processOutstandingReminders(
  admin: SupabaseClient,
  accessToken?: string,
  request: typeof fetch = fetch,
) {
  const { data, error } = await admin.rpc("claim_outstanding_reminders");
  if (error) throw new Error("outstanding_claim_failed");
  let sent = 0;
  for (const job of data ?? []) {
    let ticket: string | undefined;
    try {
      const { data: payload, error: invalid } = await admin.rpc(
        "outstanding_delivery_payload",
        { p_id: job.id },
      );
      if (invalid) throw invalid;
      if (payload) {
        const response = await request("https://exp.host/--/api/v2/push/send", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify([
            {
              to: payload.expoToken,
              title: "A little nudge",
              body: `You have ${payload.count} outstanding ${payload.count === 1 ? "item" : "items"} to review. Take a look when you have a moment.`,
              sound: "default",
              channelId: "nudges",
              ttl: 3600,
              data: { type: "outstanding-reminder", deliveryId: job.id },
            },
          ]),
        });
        if (!response.ok) throw new Error("expo_unavailable");
        const result = (await response.json()).data?.[0];
        if (result?.status === "ok" && result.id) {
          ticket = result.id;
          sent++;
        } else if (result?.details?.error === "DeviceNotRegistered")
          await admin
            .from("push_devices")
            .update({ enabled: false })
            .eq("id", job.device_id)
            .eq("user_id", job.user_id);
      }
    } catch {
      /* Do not retry an ambiguous send and risk duplicate notifications. */
    }
    const { error: finishError } = await admin
      .from("outstanding_reminder_deliveries")
      .update({
        state: ticket ? "sent" : "failed",
        ticket_id: ticket ?? null,
        finished_at: new Date().toISOString(),
      })
      .eq("id", job.id)
      .eq("state", "claimed");
    if (finishError) throw new Error("outstanding_finish_failed");
  }
  return { claimed: data?.length ?? 0, sent };
}
