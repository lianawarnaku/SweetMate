# Simplified notification settings — December 1, 2026

Notifications is a collapsed settings card with one Allow nudge notifications switch. The drawer's Notifications destination opens it. Alerts are only for manual chore/expense nudges, with no automatic reminders. Phone permission status, permission/settings action, and genuine registration errors remain visible inside the card.

Turning off changes only the master preference, preserving legacy category opt-outs. Explicitly turning on enables both nudge types and clears the legacy quiet-enabled preference. No existing preference rows or history are deleted. Existing legacy category opt-outs remain effective until the user explicitly enables nudges.

Migration 202612010004 removes app quiet-time suppression while retaining legacy fields/API compatibility. It changes the default and delivery helper without rewriting existing rows. This migration is staged, not deployed; coordinate it with the next authorized app rollout. iOS Focus, Silent mode and system notification settings remain outside the app's control.

Validation: workspace typecheck and all 130 mobile test files passed. Actual panel runtime tests cover collapse, one-switch semantics, permission action, busy state and route expansion. Physical-phone delivery and the next native build remain pending. No live data changes or builds performed for this work.
