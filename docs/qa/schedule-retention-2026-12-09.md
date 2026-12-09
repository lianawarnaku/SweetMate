# My Sweet personal schedule retention

Personal tasks, Google Tasks, Google Calendar events and Apple Calendar events now use the chore retention policy. Completed items stay in Completed for 24 elapsed hours; incomplete items move into Archive seven days after their due time. Today's view carries unfinished older obligations until that archive cutoff. Undated tasks do not become overdue.

Timed events use their end; point tasks use their scheduled time; date-only tasks use 23:59 in the agenda timezone. All-day calendar end dates are exclusive, so their last included day's end is used. Archive does not delete a source event or write to an external calendar. Long-press the My Day/Completed/Archive heading to undo older retained completions. Undo preserves the original due date and therefore restores an item to Today, its scheduled day, or Archive as appropriate.

The same policy filters calendar markers, caught-up state and widget counts. Foreground lifecycle timers and widget timeline entries refresh at retention boundaries. Apple refresh retains imports outside fetched authoritative windows, while events removed inside a fetched window and disconnected/deselected calendars are removed normally.

Validation: lifecycle regression coverage for all four sources, exact 24-hour and seven-day boundaries, undated/invalid dates, all-day exclusive ends, carryover, source immutability, widget deadlines and Apple authoritative-window retention. Full repository typecheck, mobile suite and local web export are required for this change. No native build or physical-device verification was performed.

Six-person demo refreshed at http://127.0.0.1:4172/ using the local Supabase backend and existing personas.
