import { Router } from "express";
import {
  configuredCalendarId,
  googleCalendarRequest,
  GoogleCalendarError,
} from "../lib/googleCalendar";
import { requireUser } from "../middlewares/requireUser";

const router = Router();

// Legacy clients receive an explicit import-only response; never call Google.
router.post("/calendar/add-chore", requireUser, async (_req, res) => {
  res.status(410).json({code: "GOOGLE_IMPORT_ONLY", error: "Google Calendar is import-only. SweetMate does not add or change Google events."});
});

// GET /api/calendar/availability?weekStart=YYYY-MM-DD
// Returns the current user's busy time slots for the week from Google Calendar
router.get("/calendar/availability", async (req, res) => {
  const weekStart = req.query.weekStart as string | undefined;
  if (!weekStart) {
    res.status(400).json({ error: "weekStart is required" });
    return;
  }

  const start = new Date(weekStart);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(start.getDate() + 7);

  try {
    const calendarId = configuredCalendarId();
    const response = await googleCalendarRequest("/freeBusy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timeMin: start.toISOString(),
        timeMax: end.toISOString(),
        items: [{ id: calendarId }],
      }),
    });

    const data = (await response.json()) as {
      calendars: Record<
        string,
        { busy: Array<{ start: string; end: string }> }
      >;
    };

    const busySlots = data.calendars?.[calendarId]?.busy ?? [];
    const busyDays = new Set<string>();
    for (const slot of busySlots) {
      const slotStart = new Date(slot.start);
      const slotEnd = new Date(slot.end);
      const d = new Date(slotStart);
      d.setHours(0, 0, 0, 0);
      while (d < slotEnd) {
        busyDays.add(d.toISOString().slice(0, 10));
        d.setDate(d.getDate() + 1);
      }
    }

    res.json({ busyDays: [...busyDays], connected: true });
  } catch (err) {
    if (err instanceof GoogleCalendarError) {
      req.log.error(
        { err, code: err.code, diagnostic: err.diagnostic },
        "Google Calendar availability failed",
      );
      res
        .status(err.httpStatus)
        .json({
          code: err.code,
          error: err.userMessage,
          detail: err.diagnostic,
        });
      return;
    }
    req.log.error({ err }, "Failed to fetch Google Calendar availability");
    res.status(500).json({
      code: "GOOGLE_CALENDAR_ERROR",
      error: "Google Calendar availability failed unexpectedly.",
      detail: err instanceof Error ? err.message : String(err),
    });
  }
});

export default router;
