# Resolve retained rejected saves — December 1, 2026

After the backend constraint patch, the owner confirms build 59 can open the
household. Its bottom notice remains because rejected local operations are
retained for review. Build 59 offers Retry only, which cannot fix an item that
references a missing list. No access-settings change is prescribed for that case.

Added an explicit Review action for rejected integrity failures and rejected
atomic batches. The confirmation identifies available item names, explains that
the attempts were not saved, and offers Keep saved household data. Opening the
review or cancelling does nothing. Confirming archives only captured rejected
operation IDs in the current account/household. Original IDs, request payloads
and rejection responses remain in the device journal with resolved=true; no
server mutation, fabricated success receipt or deletion of household records.
The notice disappears after the archive write succeeds. Failed disk writes leave
the operation and warning in place. Another household, a changed operation,
completion CAS conflict or stale confirmation is not silently resolved.

Automatic foreground Retry skips reviewable rejections. Transient failures
retain Retry. Account/household generations and feedback tokens guard stale
popups; archival shares journal network/storage locks with sends and peer tabs.
A subsequent corrected item can be added normally; this action does not recover
the rejected item into the live database or recreate its missing list.

Validation includes workspace typecheck; actual notice confirmation/cancellation;
store stale-token/scope isolation and auto-retry exclusion; actual transport
resolution without network sends; original request preservation; other-household
isolation; disk-write failure and repeat/stale archive rejection. Full mobile
suite: 126/126 test files passed. Physical-device acceptance remains pending a
separately authorized candidate: update in place, Review the bottom warning,
confirm only the intended attempts, verify notice stays gone after app restart,
and check normal saves. Existing data and earlier backups are untouched.

No backend deployment, native build or TestFlight distribution was started for
this UI correction. Current installed build 59 does not contain these controls.
