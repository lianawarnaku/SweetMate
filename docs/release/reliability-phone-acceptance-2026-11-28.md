# Points, conflicting intents and journals: device acceptance

Prepared November 28, 2026, America/New_York. **NOT RUN — no candidate/build or
deployment is authorized by this checklist.** Use with the
[coordinated rollout plan](coordinated-reliability-rollout-2026-11-28.md) and retain
the [full phone release sheet](phone-acceptance-2026-11-27.md) for other features.

Local-only follow-up: [staged activation, pause and historical-journal recovery](../qa/local-rollout-safeguards-2026-11-28.md)
now pass their database/transport rehearsal. This does not pass any phone row.
The historical engine tested is `ddbacfc`, not proof of installed build 54; a
binary without an acknowledged journal cannot recover unrecorded work.

## Session record

| Field | Record before testing |
| --- | --- |
| Operator / date / Eastern time | Pending |
| Environment / backend migration IDs / guard active? | Pending; identify isolated vs production canary explicitly |
| Source SHA / artifact ID / app version / build | Pending; `ddbacfc` plus a dirty tree is not a candidate identity |
| iPhone A model / iOS / installed starting build | Pending; verify build 54 rather than assuming it |
| Phone/peer B model / OS / app or browser version | Pending |
| Auxiliary same-account peer / origin / profile / tab versions | Pending; two browser tabs must share origin/profile/storage |
| Network and fault controls / storage acknowledgement evidence | Pending; never drop production responses for testing |
| Initial persisted settings, accounts and household roles | Pending; include compact calendar setting and sign-in state |
| Opening total/weekly balances and existing records | Pending; private detailed evidence, disposable labels in this sheet |
| Pending/failed journals before test | Pending; preserve IDs and original payloads privately |

Use a clearly disposable household with A as host and B as member. Add an
auxiliary session for the **same account** where specified. If two phones are not
available, label phone + browser observations accurately; they do not pass the
two-native-device case. Missing equipment/control is BLOCKED, not PASS.

Use explicit fixture names, such as `QA concurrency X`, never real household
A63BDD11 or real chores/payments. Isolated pre-migration history is fixture data,
not real history to manipulate. Account removal/deletion applies only to a named
disposable account in the approved test scope.

For each case record PASS / FAIL / BLOCKED, expected and actual final state,
timestamps/network, fixture IDs privately, server completion/score versions,
reward/receipt/payment evidence and relaunch result. A checkmark or success toast
alone is not persistence evidence. An expected conflict is a PASS only if the
canonical state and review/recovery behavior are correct.

## Native checks — required

Write opening total/weekly scores as `A=(TA,WA)` and `B=(TB,WB)`. Use fresh/reset
**disposable fixtures** for independent rows below and record each baseline.
All deltas apply to both total and weekly scores; no weekly rollover is introduced.

| ID | Procedure | Required result |
| --- | --- | --- |
| N01 Upgrade / identity | Upgrade an already-signed-in disposable account from its recorded old build to the authorized candidate. Force quit/reopen and refresh the session. | Same account, households, memberships, settings and private/shared records; no unexpected signout, duplicates or data reset. |
| N02 Ordinary round trip | A completes a new 5-point chore assigned to A, waits for acknowledged sync, then undoes it. Relaunch after each state. | Complete: A +5, B unchanged, one active award; undo: exact baseline, one reversal. Completion version advances once per transition. |
| N03 Independent recipients | A completes X worth 5 assigned to A while B completes Y worth 7 assigned to B. Repeat with opposite acknowledgement order. | Both completed after sync/reopen; A +5 and B +7, neither reward erased by later snapshot saves. |
| N04 Same recipient | A's phone and an auxiliary A session complete different A-assigned chores worth 5 and 7 concurrently. | A +12; B unchanged; both chores persist. This uses two sessions of A, so it is not a pickup test. |
| N05 Same chore | A and B race to complete the same open A-assigned 5-point chore from the same version. Record which transition won. | Exactly one award/author: A-first yields A +5; B-first pickup yields B +30. No sum of both rewards; later identical desired-state writes do not relabel the winner. |
| N06 Rapid offline intent | On A's phone, offline, check → undo → check an A-assigned 5-point chore. Confirm each staged write before termination, reopen offline, then reconnect. | Versions/intents retain order; final completed state and A +5 exactly once. Replay does not repeat celebration/haptic callbacks. |
| N07 Lost acknowledgement | On an approved isolated fault path, let completion commit but drop its response. Terminate/reopen and Retry the original request. | Same operation ID/receipt, one award, no duplicate recurrence; canonical completed state survives relaunch. No claim about lost data before storage acknowledged staging. |
| N08 Stale completion | Keep B offline after queuing pickup of X from incomplete version 0. Online A completes then undoes X, reaching incomplete version 2. Reconnect B. | Old completion is rejected; X stays incomplete, both balances at baseline. A visible reviewable conflict appears and canonical state reloads. |
| N09 Stale undo | A phone queues undo offline from completed version 1. Auxiliary A session undoes then completes online, reaching completed version 3. Reconnect the phone. | Old undo is rejected; X remains completed with one active 5-point reward. No stale reversal or automatic version rebasing. |
| N10 Conflict chain / independent work | Queue A's complete → undo → complete offline; an auxiliary A session advances X's cycle first. Also queue an independent shopping action in its own request. Reconnect, Retry and relaunch. | Conflicting X intent and dependent X requests remain reviewable and are not sent again; separate shopping request syncs. Rows inside a failed atomic chore batch are not falsely declared saved. |
| N11 Reviewed new choice | After N08/N09/N10, review refreshed state and deliberately choose a new action. Check exact affected request resources. | A new valid version/new ID can succeed once. Old rejected payload/response is retained locally rather than silently replayed. Large batch leftovers remain visible until reviewed; do not erase the journal to hide them. |
| N12 Pickup reversal | B picks up A's new 5-point chore. After sync, A (assignee) undoes it. | B +30 on pickup; undo returns B to baseline and does not charge A. Confirm canonical balances after sync/reopen; record any wrong transient score display as a UI failure. |
| N13 Edited award | After N12 pickup, change that fixture's points to 99 and assign it to B. B, now assignee, undoes completion. | Reverse the stored original 30-point award from B, not 99 or a recalculated bonus. No persistent or unexplained score drift. |
| N14 New occurrence | Complete a recurring fixture, materialize its next occurrence, complete that occurrence, then restart/review a chart. | Old completed occurrence/history/version preserved; new occurrence begins version 0 and can complete once. Chart status/approvals/due dates remain valid. |
| N15 Historical opening | In an approved isolated restore only, upgrade a seeded pre-cutover completed fixture with a known base award to its assignee. Undo that fixture. | Opening total/weekly scores unchanged by migration. Historical undo follows the documented old base-to-assignee rule; it does not invent an unverifiable old pickup bonus. |
| N16 Scope isolation | Stage offline work for A, then switch household/account and reopen. Return to A and reconnect. | No replay under another account/household, no inherited pending notices or score revisions; A's original IDs/work remain available. |
| N17 Revocation | Remove only disposable B while B has a staged completion. Reconnect B, then test the approved reinvitation path separately. | Access is denied and no reward added while removed; the real account is not deleted by removal, and shared history/other households persist. |
| N18 Disposable deletion history | Delete only the specifically approved disposable account after its recorded award; inspect from a surviving member. | Original identity scrubbed, shared scores/history retained under the deleted-member alias; no other account/household deleted. No claim that optional vendor erasure is immediate. |
| N19 Feedback / presentation | While online, delayed, offline and conflicted, exercise check/undo with reduced motion on/off. | Immediate accessible check/jiggle with actual device haptics where enabled; no network spinner replacing the check, list reload or duplicate celebration on replay. Conflict/pending text is understandable. |

No arbitrary network-delay threshold is claimed. Record acknowledgement/recovery
times and agree a bound from the isolated rehearsal; a peer that never recovers
after the owning tab closes is a failure. Do not treat an unsubmitted form or a
terminated, unfinished storage write as an accepted durable operation.

## Same-origin browser companion — required, separate from phone proof

| ID | Procedure | Required result |
| --- | --- | --- |
| W01 Upgrade inventory | Preserve legitimate old pending work, close all old code for that origin/profile, then open two compatible tabs. | Both pinned to intended source; existing journal keys/records retained. No mixed old/new writer or storage clearing. |
| W02 Overlapping appends | In approved isolated real app sessions, stall a supported generic send in tab A and stage a different action in B. | Both actions reach durable storage without one cached array replacing the other. Independent operations later commit once each. |
| W03 Peer drain / receipt | Let B drain work staged by A; then have A request its original outcome and reload both tabs. | Original result/operation ID returned, no invented success or duplicate effect; pending status updates through storage notifications. |
| W04 Termination / reopen | Close the lock-owning tab after confirmed staging, then allow a peer to drain; reopen the first tab. Repeat owner-worker closure in the mechanism fixture. | Locks release without a lease-based split-brain writer; stored work survives and stable receipts prevent a second effect. Browser fixture proof does not replace real app Auth/REST coverage. |
| W05 Freeze / timeout | Rehearse a suspended/throttled owner and a bounded failed send, then foreground/close it. | Peer data remains intact, timeout/recovery behavior is recorded, no unsafe lock stealing. A delayed peer cannot lose another tab's append. |
| W06 Expense outbox | B owes 300 cents on each of two disposable expenses. In two B tabs, record separate 100-cent repayments offline, then reconnect/retry. | Both requests retained; each corresponding remaining debt becomes 200 cents with one payment/activity record. Two distinct operation IDs must not be deduplicated just because amounts match. |
| W07 Financial lost response | Drop the acknowledgement of one isolated disposable repayment after commit, then retry from the peer. | Original ID reused; exactly one payment/activity entry. A stale expense version is retained for review, not silently replayed as another payment. |
| W08 Unsupported browser | Use a controlled fixture without Web Locks, then a supported browser. | Saving fails closed with useful feedback; no unsafe fallback, journal reset or false success. Existing data remains intact. |
| W09 Corrupt/unavailable storage | Corrupt only a disposable journal or deny its storage write in the isolated fixture. | No unjournaled network mutation, no overwrite of unreadable records, recoverable failure feedback. Do not corrupt actual app/user storage. |

The financial engine holds its existing serialized send sequence under its shared
lock, so another tab may wait for the bounded request before its expense is
acknowledged on disk. Do not require W02's early generic staging behavior from the
financial path or claim that a waiting, unfinished expense submission is durable.

## Compatibility and preservation gates

- [ ] Real PostgREST maps the SQL conflict to the expected reviewable HTTP response;
  Realtime and a follow-up read converge on the same state/versions/points.
- [ ] On the isolated system, unversioned old-client completion is blocked after
  guard activation without silently dropping its pending data. The approved
  update/review procedure works; no new receipt ID is fabricated for an old retry.
- [ ] The proposed schema-only intermediate stage works with the compatible client
  before activation on the actual candidate. The source split and local SQL
  rehearsal now exist; this candidate/managed-service check remains NOT RUN.
- [ ] On the actual approved device/API target, a committed pause returns the
  retryable response, leaves staged generic/expense IDs and payloads intact and
  permits reads/committed receipt replay. Activation without pause is denied;
  activation leaves writes paused until the operator explicitly resumes.
- [ ] Opening accounts/memberships/households, score vectors, financial facts,
  shopping/borrowing/order/preferences and completed history match the private
  baseline, excluding explicitly recorded disposable test changes.
- [ ] Existing general release checks remain valid: saved sign-in, calendar-header
  dismissal, exact-black content, first-visit quick-add, approval/restart and list
  deletion/borrowing persistence. These fixes must not regress them.
- [ ] Optional telemetry choices stay unchanged. The owner selected name sharing
  as an available feature for the next candidate; it remains off per user until
  separate consent. Verify no name capture before consent, on opt-out, or from
  Google imports/peer content; use dummy labels only. No Google credentials,
  imported content or location enters diagnostic evidence.

## Evidence and exit decision

Use one row per case; expand/repeat rows for each commit order/device/configuration.

| Case / run | Device + build + environment | Expected / actual final state | Canonical/receipt evidence (private link) | PASS / FAIL / BLOCKED / NOT RUN |
| --- | --- | --- | --- | --- |
| All cases at preparation | No candidate supplied | Not executed | None | NOT RUN |

Any missing/duplicate reward or payment, erased journal, wrong identity, unexplained
record change, stale automatic replay or unauthorized access is a stop condition.
Record UI-only failures too; do not convert them into a data-integrity pass. Failures
need reproduction, a reviewed fix and a rerun of affected cases before sign-off.
Private screenshots/traces must exclude passwords, tokens, personal calendars and
real content. No failure should be “fixed” by clearing data or reinstalling over
an unsynced journal.

Owner/operator acceptance: **PENDING**. Build/deployment/distribution permissions:
**NOT GRANTED by this document**. A passed isolated candidate still needs the
separately authorized production canary, coordinated rollout and broader release
decision described in the plan.
