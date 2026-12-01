# TestFlight 56 attempt — December 1, 2026

Follow-up: the owner authorized the [compatible backend rollout](backend-rollout-2026-12-01.md);
the missing column is resolved. [Build 57](testflight-57.md) is the replacement candidate.

The owner authorized pushing the latest version to GitHub and TestFlight.
Production database deployment and public App Store release were not authorized.

- Source `78bfd4b8b19d750484ddd79dfc507b7bf48d537e` pushed to canonical main.
  GitHub reports the repository has moved from homiev2 to SweetMate; the existing
  remote push succeeded and the remote main SHA was verified.
- Workspace typechecks and 119/119 mobile tests passed. Diff whitespace and
  isolated-service script syntax checks passed.
- EAS assigned version 1.0.0 build 56, ID
  `48a6cd27-e1e6-41d1-9455-9c4da1ad4343`. Automatic submission was scheduled as
  `0ef09283-c61d-401c-8617-14fd99edd2bb`.
- Build cancelled before completion/submission after discovering an unmet backend
  dependency. The initial release preflight should have checked it before launch.
- Read-only live REST request selecting completion_revision with limit=0 returned
  HTTP 400 / PostgreSQL 42703: column chores.completion_revision does not exist.
  No household records were returned or changed. The new complete/undo callback
  increments completionRevision and serializes it to that column.
- Stripping the revision would bypass the intended conflict protection and was
  not used as a release workaround. No production migrations, pause, guard
  activation, website deployment or public release was performed.

Next: obtain separate production rollout authorization and execute the reviewed
[coordinated rollout](coordinated-reliability-rollout-2026-11-28.md), including a
current backup, controlled write pause, data-preserving ledger/schema expansion,
inactive guard and coordinated client acceptance. Guard activation is a separate
controlled stage; do not automatically activate it or run a blanket migration
push. Alternatively, use an approved device-accessible isolated backend for a
separate test candidate. After resolving the target compatibility dependency,
start a replacement build and verify TestFlight processing/distribution.

Existing unrelated uncommitted docs/private evidence were preserved and were not
bulk-published to GitHub. The app source, branding, service rehearsal and safe
handoff documentation are committed.
