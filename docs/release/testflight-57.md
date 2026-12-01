# SweetMate TestFlight 1.0.0 (57)

Authorized December 1, 2026, America/New_York. Public App Store release excluded.

## Source and validation

- App/source changes: `78bfd4b8b19d750484ddd79dfc507b7bf48d537e`.
- Build source (includes backend execution report):
  `336a5b8b572ba5aebf81209fd6223989570f0e1f`, pushed to main.
- Workspace typechecks and 119/119 mobile tests passed before the release.
- Includes white-house-on-black branding; explicit separate consent for optional
  chore/item-name analytics (production build flag enabled); prepared shared-tab
  journal/recovery and completion intent changes; points accounting support.
- Backend schema/ledger expansion was separately authorized and verified before
  this replacement build. See [execution evidence](backend-rollout-2026-12-01.md).
  Existing records and opening scores were preserved. Writes are open.
  **Completion guard remains inactive pending coordinated device acceptance.**
  Do not describe all conflicting-intent protection as active or device-tested.

## Native build

- [EAS build](https://expo.dev/accounts/lianawarnakulasooriyas-team/projects/homie/builds/e4313ff8-53e7-49c9-ba97-90ec7d0f7b21): FINISHED.
- [EAS submission](https://expo.dev/accounts/lianawarnakulasooriyas-team/projects/homie/submissions/14604722-ffd1-417f-b4ad-e30d00dbe724): CANCELLED while still queued; the same signed IPA was uploaded directly to Apple, as recorded below.
- Signed IPA inspected: bundle `com.homieapplication.homie`, version `1.0.0`,
  build `57`, SDK `iphoneos27.2`, Xcode `2720`, minimum iOS `16.4`;
  `sweetmate` callback present and non-exempt encryption declaration false.
- Cancelled build 56 has no signed artifact and was not uploaded. Its missing
  backend prerequisite is now resolved; it is not the candidate.

## TestFlight availability and remaining phone checks

Apple processing, beta review and external-group assignment were verified complete
at approximately 10:58 a.m. Eastern on December 1. Existing internal group is Sweet Mates!;
existing external group is Sweet mate Tester. No new tester group or public link
is created for this release.

No USB iOS device was detected during this task. Phone acceptance is NOT RUN.
Record actual phone model/iOS/installed build and pending work before testing.
Preserve existing accounts and queues; do not uninstall or clear storage to test.
Use disposable household/Google fixtures for complete/undo, points, cross-device
sync, offline recovery, consent and sign-in checks. See
[phone and Google handoff](../qa/read-only-follow-up-2026-11-29.md).
Google branding/scope verification and real consent/demo acceptance remain open.
Guard activation/old-writer cutoff awaits inventory and acceptance; it was not
performed merely to get a compatible TestFlight candidate installed.

## Direct Apple upload

EAS Submit remained queued for more than 20 minutes with no started worker or
reported error. Its submission was cancelled and cancellation confirmed before
switching routes. No duplicate build or simultaneous submission was started.
The same EAS-signed IPA (28,994,357 bytes) was uploaded through Apple's documented
[Build Uploads API](https://developer.apple.com/documentation/appstoreconnectapi/build-uploads).

- Apple upload: `5d55ecb5-0097-467e-8533-413a5c1d455e`.
- Upload file: `f3a0fb77-9f25-4bc5-b3d5-3ff46149a3b7`.
- IPA SHA256: `8a062c6d44ee89c44ce0723b6b5226fb1dc4d76367583a42d7180becfd3c61a1`.
- Six upload parts accepted. Apple accepted the file commit with MD5 transport
  checksum; its rejected SHA_256 declaration did not change the IPA. The SHA256
  above independently pins the artifact bytes.
- Apple file delivery and build upload COMPLETE, without reported errors or
  warnings. Uploaded December 1 at 10:42:41 a.m. Eastern; final processing was
  confirmed complete before external distribution.

Only TestFlight metadata/group/review operations are authorized after processing;
no public App Store version submission is part of this release.

## Final verified distribution

- Apple build `5d55ecb5-0097-467e-8533-413a5c1d455e`: **VALID**.
- Beta review: **APPROVED**.
- External state: **IN_BETA_TESTING**, assigned to existing Sweet mate Tester.
- Existing invitation: https://testflight.apple.com/join/Ee5PRBzr . Its public-link
  settings were not changed and no additional group was created.
- English What to Test notes saved for this build; automatic beta notifications
  enabled. Only beta metadata/review/group operations were performed.
- Internal state returned READY_FOR_BETA_TESTING. Existing Sweet Mates! group
  retains hasAccessToAllBuilds=true. An attempted explicit internal association
  was rejected by Apple's API (internal groups cannot be added to a build);
  no group settings/membership changed. External availability is the verified
  installation route; internal IN_BETA_TESTING is not claimed.
- The EAS submission record remains CANCELLED because Apple received the exact
  signed IPA through the direct upload API. This is not a failed native build or
  a missing Apple upload. Source and native build IDs above remain unchanged.
- Device acceptance is NOT RUN, the completion guard is inactive, and no public
  App Store version/review/release was submitted.
