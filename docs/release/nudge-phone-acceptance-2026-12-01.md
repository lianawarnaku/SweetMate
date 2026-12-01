# Nudge notification phone acceptance — NOT RUN

No USB iPhone/iPad was detected during preparation. The owner lifted the backend
and TestFlight hold on December 1; build 58 from `ca6b364` is now
VALID, beta APPROVED and IN_BETA_TESTING for both existing tester groups. Every physical-phone case below remains NOT RUN. Existing build 57
cannot validate this new source. Browser mocks, SQL tests and provider receipts
do not establish phone display, sound or whether a person read an alert.

Current candidate: **1.0.0 (59)**, source `d7593c4`, VALID / beta APPROVED /
IN_BETA_TESTING for both existing groups. All physical-phone cases below remain
NOT RUN. Build 59 includes startup recovery prepared after the reported build-58
logo stall; that outcome still needs the owner’s phone observation.

Owner-reported device: iPhone 17, iOS 27.2.1. Liana has real household data and
no unsynced work reported. Update in place; do not reinstall, clear storage or
modify real expenses/chores for acceptance. Obtain a consenting second tester
and disposable household/targets for send, cooldown, payment and membership cases.
Fresh-permission and sign-out checks require a separate disposable setup.

Record phone model, iOS, exact candidate build/source, account/household fixture,
OS alert settings, Focus/Scheduled Summary state, timezone, backend migration and
worker identity. Prefer two consenting testers with disposable accounts/household
and synthetic expenses. Liana is not assumed disposable. Preserve real queues and
data; do not uninstall, clear storage, remove a real member, or sign out a real
account with unconfirmed work merely to prepare this test.

| Case | Phone check | Status |
| --- | --- | --- |
| N01 | Fresh permission state: explanation appears after launch/setup; Not now leaves app usable and is remembered; no OS request occurs without Enable. | NOT RUN |
| N02 | Enable opens Apple's dialog. Test Allow and Don't Allow separately. Denied/quiet state offers Open phone settings; returning refreshes registration/status without repeatedly prompting. | NOT RUN |
| N03 | Send one manual chore nudge between fixtures. Creating/completing chores, dates passing and creating expenses must never independently create notifications. | NOT RUN |
| N04 | While recipient is using SweetMate (including an open sheet/modal), exactly one in-app nudge appears with no simultaneous system banner or notification sound. Seen nudges do not pop again on app reopen. | NOT RUN |
| N05 | Background app, then lock phone: manually nudge and observe banner/Lock Screen/sound with those OS settings enabled. Repeat with Focus/Silent/Scheduled Summary; record OS effects without promising bypass. | NOT RUN |
| N06 | Tap a background/cold-start expense notification: correct household and exact expense open after loading, no second toast. Repeat while another household is selected and while another account is signed in; unauthorized nudge must not open. | NOT RUN |
| N07 | Expense three-dot → Nudge… lists only unpaid shares for the payer. Send one, check recipient inbox and phone. Test non-payer, self, zero/fully paid/settled/voided and removed-member cases. No expense/payment change. | NOT RUN |
| N08 | Retry a lost acknowledgement/double tap: one saved nudge, same intent ID on retry, clear confirmation. New sends within cooldown rejected. Notification delivery is not described as confirmed merely because saved. | NOT RUN |
| N09 | Expand Notifications and toggle Allow nudge notifications from two devices. Turning off cancels queued sends; turning on explicitly enables chore and expense nudges. Unrelated edits preserve existing opt-outs. Inbox remains accessible. | NOT RUN |
| N10 | No app quiet-hours controls or suppression remain, including for accounts with legacy quiet settings. Verify a valid manual nudge can deliver at those times. Phone Focus/Silent settings may still suppress alerts. Complete/pay/read a queued target and verify suppression. | NOT RUN |
| N11 | Member bells: on after successful recent registration, crossed off after denial/disabled preferences/device cleanup, unknown when never checked/stale/offline. Other accounts see summary only. | NOT RUN |
| N12 | Sign out of a disposable fixture, switch account, revoke membership and rotate token. Retired installation cannot receive new sends or open another account's data. Already provider-accepted/in-flight notifications may still arrive generically. | NOT RUN |
| N13 | VoiceOver, large text, small phone: labels announced, controls usable, prompt scrolls and Not now stays reachable. Verify expense menu and bell meanings without relying on color alone. | NOT RUN |
| N14 | Network outage/registration failure/settings save failure: previous preferences and saved work remain; retry controls work, app remains usable, unknown status never becomes a false enabled bell. | NOT RUN |

The owner operates real device settings/sign-in. Do not request passwords, tokens
or MFA codes. Do not mark a case passed until model/build/configuration and the
observed result are recorded. No new build or production change is authorized by
this checklist itself.
