# Nudge notification rollout — December 1, 2026

The owner explicitly lifted the backend and TestFlight hold. Public App Store
release and public website deployment remain untouched. No SMS or automatic
chore/expense reminders were added; push sends originate from manual nudges.

## Source and validation

App and matching backend source: `ca6b364e1492bd779f63406e1f471f905cce75ae`,
pushed to main. Workspace typecheck, all 123 mobile test files, and the isolated
70-migration Auth/PostgREST/Realtime rehearsal passed. Phone delivery is NOT RUN.

## Backup and data preservation

Fresh read-only backup captured 20:39:48–20:40:33 UTC, December 1, before rollout.
Private local directory: `/Users/lianawarnakulasooriya/Downloads/SweetMate-release-backups/2026-12-01-153945-rollout`.
Archive: 2,337,873 bytes; SHA-256
`5b289aa0b95b7de307987f641865bf54db7912776fa4cec8fdc5ccc68c8d4961`.
Isolated restore: all 97 tables matched, 113 foreign-key checks passed, five
sequences matched. The migration rehearsed against the restored copy without
changing any of the 49 pre-existing public tables. Database archive coverage does
not include Storage object bytes or an independently recoverable managed-service
configuration/credential set. Existing earlier backups were retained.

## Live backend

Applied only `202612010001_nudge_notification_preferences.sql` to project
`eqnogaftebuqfwwelbdx` in an invariant-checked transaction, committed 20:43:51 UTC.
The write barrier ran during cutover and writes resumed before commit. All 47
compared pre-existing public tables retained their data; the control/audit tables
record the pause, and the nudge comparison excludes only the newly added null
expense reference. Migration history now has 70 entries. Notification preference
and device tables were empty at cutover; no synthetic live users/nudges were made.
Direct authenticated SELECT on both private tables remains denied. Read-only
postflight confirmed writes open and the separate completion guard inactive.

Deployed only `nudge-push`, now ACTIVE version 5, retaining custom worker-token
protection (`verify_jwt=false`). Unauthenticated/invalid-auth checks returned 405
for GET and 401 for POST; no authorized worker invocation was made for testing.
The existing scheduler and Vault-name prerequisites were checked read-only. APNs
credentials are configured; Expo push-security mode is off, making the optional
Expo access token unnecessary for the existing configuration. No security setting
was changed. Prior worker source was backed up privately; temporary database
credential script was removed after SQL checks.

## TestFlight and acceptance

EAS iOS production build 58: `680c52b2-60c3-467c-a81e-41c668328262`.
EAS finished successfully at 20:53:55 UTC. Signed IPA verified: bundle
`com.homieapplication.homie`, version 1.0.0 (58), SDK iphoneos27.2,
non-exempt encryption false; provisioning has production APNs entitlement.
Artifact: 29,014,666 bytes; SHA-256
`d7c2fed27599c64e3676d5c00002f7aa110808edc9f17eee2a7db9b80ea0684c`.
Uploaded directly through Apple's Build Upload API using the existing submission
credential; all six parts completed, MD5 transport checksum accepted. Upload ID
`5707e779-4bae-423f-bf2f-a23adc4c02f9`. Apple marked the build VALID and beta review APPROVED. Both existing groups,
Sweet Mates! (internal) and Sweet mate Tester (external), are IN_BETA_TESTING;
auto-notification is enabled. Existing tester link:
https://testflight.apple.com/join/Ee5PRBzr . Apple build ID equals upload ID above.
No second build or EAS Submit job was started. Public App Store release and
public website deployment were untouched.
Phone acceptance remains NOT RUN: see `nudge-phone-acceptance-2026-12-01.md`.
Owner reports iPhone 17 / iOS 27.2.1; Liana contains real household data, with no
unsynced work reported. Preserve installation/data and use consenting disposable
fixtures for sends or destructive acceptance cases. Provider acceptance alone
cannot prove banner, sound, tap routing, or receipt by a person.
