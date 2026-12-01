# Shopping calendar and completion celebrations — December 1, 2026

Shopping's add-item and create-list forms no longer expose calendar controls. Each existing list's three-dot menu now offers Add to calendar (or Change calendar date). The calendar sheet edits/removes only that list's planned date/time through the existing normalized persistence/journal pipeline; it preserves list identity, assignment, pinning, ordering and item dates. Cancel does not save. Existing schedules are retained.

My Sweet celebrates when its current day's chores and visible personal agenda tasks transition from pending to fully completed. Group celebrates completion of all chores in its household week, matching the existing house monitor's scope. Grey confetti lasts briefly with the existing smooth grey checkmark; Group adds a teamwork message and a fuller confetti fall. No replay button, sound or notification is added. Reduced Motion shows the static congratulations without falling confetti. The overlay does not intercept touches.

A nonempty, unchanged task-ID set must transition to completed. Initial load, reopening a completed list, task deletion, changing task sets, and account/household/date scope changes do not trigger celebration. Undo removes the finish state and a later final completion may celebrate again.

Verification includes workspace typecheck, mobile suite, completion transition regression cases, and actual shopping persistence callbacks covering calendar edits/removal, metadata retention, missing-list refusal and account guards. Phone appearance/motion checks remain pending. No build, deployment, live data migration or release is performed.
