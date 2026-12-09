import { connectGoogleCalendar, disconnectGoogleCalendar, isGoogleCalendarConnected } from "./googleCalendarConnection";
import { createCalendarConnectionStore } from "./googleCalendarConnectionStore";

// Shared by the connection controls and My Sweet's private schedule cache.
export const googleCalendarConnectionState = createCalendarConnectionStore({
  check: isGoogleCalendarConnected,
  connect: connectGoogleCalendar,
  disconnect: disconnectGoogleCalendar,
});
