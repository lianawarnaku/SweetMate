# Objects and actions debugging — December 9, 2026

Canonical `main` checkout; actual Expo web app served from this checkout against
isolated local Supabase at 127.0.0.1:54321. No production records, external messages,
account deletion, DNS, native release, or store submission were used.

## Findings and corrections

- **Browser save blocker reproduced and fixed.** A valid New IOU failed with
  “This request couldn’t be saved on your device.” Browser logs also showed
  repeated `QuotaExceededError` from full household snapshot caching. Large
  household snapshots now use IndexedDB on web, freeing the small localStorage
  quota for existing settings/outboxes. Native AsyncStorage remains unchanged.
  Migration copies the entire snapshot, including pending sync metadata, commits
  before removing old bytes, and serializes same-key reads/writes. Account and
  household deletion include the new cache. It never clears auth or operation
  journals to free space. Failed migration retains original data.
  After migration, the same $24.60 IOU saved, survived reload and appeared in
  Sumi's session as $4.92 owed to Liana.
- **Misleading edit error corrected.** Completed/stale chore edits now say the
  chore could not be *updated* and direct the user to its current status; they no
  longer claim a new chore could not be created. An active chore edit passed.
- **Borrow privacy copy corrected.** The form previously promised “only you”
  with Private entry switched off. It now accurately describes shared/private
  visibility; editing still explains that visibility cannot be changed.
- **Accessibility labels added.** IOU description/total and borrowing return/undo
  controls have explicit labels; return controls expose button semantics.
- **Singular summary grammar corrected.** “1 chore needs attention.”

## Live browser coverage

| Area | Observed actions |
| --- | --- |
| My Sweet | Create named test chore; date popup open/confirm; complete; reload completed state; completed view; undo; action menu; edit title/save. |
| Group | Same chore appears checked; uncheck in Group; task reappears as incomplete in My Sweet. |
| Shopping | Create list; add item; check purchased; row menu; undo check-off. |
| IOUs | Empty amount disables save; custom split remains available; over-allocation blocks save; valid allocations restore save; reproduce storage failure; retest successful $24.60 save; reload; second member sees correct $4.92 share. |
| Borrow | Create shared entry with Sumi as owner and Liana as borrower; edit name; mark returned; undo return. |
| Alerts | Dismiss a transient save notice; open Alerts and confirm the unresolved notice remains there; return to Borrow. |
| Recent chart change | Prior same-session change verification covered own card initially expanded, peer cards collapsed, independent expansion, task details and week navigation. No proposal approved during this debugging pass. |

Only disposable, clearly named QA test records were created in the local demo.
They remain available for review. Existing demo records were preserved. API
regressions created a separate “Regression · Six Sweetmates” household. No real
payments or messages were sent.

## Automated evidence

- Workspace typecheck and mobile test suite; see final verification below.
- 48/48 authenticated local integration scenarios passed across six accounts:
  memberships/isolation, chore CRUD/completion/undo/retry, private personal tasks,
  shopping, IOU/repayment/replay, borrowing return/undo, net settlement/undo, and
  reminder defaults/privacy/preferences restoration.
- [Sanitized API results](action-audit-2026-12-09-api.json).
- New storage regression tests cover lossless migration, commit failure retention,
  large snapshots, non-cache key delegation, account isolation/deletion and a
  migration-versus-write race.

## Limits

This is a targeted broad regression session, not proof that every possible action,
permission combination or failure sequence works. No physical iPhone/Android or
full native compiler toolchain was available. Apple Calendar access, real Google
OAuth/imports, receipt camera/OCR, native swipes/drag/haptics, push delivery,
Reminders, widgets and native background transitions still require on-device QA.
Unsupported browser buttons were not counted as working native integrations.
Destructive account/household removal and external email/share flows were not
executed. Automated suites provide additional coverage for these boundaries.

## Final verification

- `pnpm run typecheck`: passed across workspace projects.
- `pnpm --filter @workspace/mobile run test`: 164/164 passed.
- Expo web export: passed with explicit local Supabase/public-key placeholder;
  launcher refused an incorrectly configured intermediate export before serving
  it. Final local-only bundle passed the launcher's backend-address guard.
- Final browser recheck: shared Borrow copy says the household can see it;
  toggling Private changes the copy to “Only you”; return action exposes its
  item-specific button label. Cancel restores a blank draft.
- No production save, real payment, native build or release started.
