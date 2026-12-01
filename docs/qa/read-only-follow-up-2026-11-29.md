# Safe follow-up and phone/Google handoff — November 29, 2026

Scope: no app/site builds, deployments, App Store Connect access, public release,
production writes, or changes to existing household data. Existing uncommitted
work is preserved. Management API inspection used existing authorization and GET
requests only. Secret values were not recorded in this report.

## Completed checks

- Existing November 28 manual backup archive still matches both its capture and
  verified-restore SHA256. Capture completed November 28 at 5:05:55 p.m. Eastern.
  Its prior isolated restore verified 92 tables, 108 foreign keys, four sequences
  and 65 migrations. Directory/archive permissions remain 0700/0600. This is a
  historical recovery point; take another backup near the eventual rollout.
  See [backup coverage and restore](fresh-manual-backup-2026-11-28.md).
- Public privacy, support and account-deletion pages return HTTP 200. The privacy
  page contains the optional chore/item-name sharing disclosure. This checks
  availability/content, not legal approval or native consent acceptance.
- Live Auth management configuration: Apple, Google and email enabled; email
  confirmation required; minimum password length 12; refresh-token rotation
  enabled with ten-second reuse interval; session expiry 3,600 seconds.
  Apple/Google secrets are present, but the masked Apple value cannot establish
  its expiry. No credentials were rotated or exposed.
- Auth health responds with GoTrue v2.199.0. Live signing metadata reports ES256
  in use and HS256 previously used. This motivated an additional isolated ES256
  rehearsal; local GoTrue is v2.192.0, so it is not hosted version parity.
- Realtime configuration GET succeeds: not suspended, presence disabled,
  concurrency limit 200, events/second 100, channels/client 100. Presence is a
  separate feature; this does not establish failure or success of chore database
  change delivery. No live subscriptions or household writes were initiated.
- REST configuration exposes public/graphql_public with public/extensions search
  path and a 1,000-row response limit. This is configuration inspection, not an
  authenticated live permissions or pagination acceptance run.
- No USB iPhone/iPad is detected on this Mac. Wireless/unplugged devices remain
  possible. No phone app was opened and no installed build number was obtained.

Earlier migration/permission observations and isolated checks remain recorded in
[the release status](../release/checklist-status-2026-11-28.md); they are not
relabelled as fresh live mutation tests here. Existing legacy/wildcard Auth
redirects were retained; review against actual supported clients before any
future cleanup.

## Additional isolated verification

`node scripts/reliability/test-isolated-auth-realtime.mjs --es256` passed at
9:28 p.m. Eastern on November 29. It used 69 migrations, three new synthetic Auth
users, preinstalled service images and an internal-only network with no host
ports. Real ES256 sessions passed Auth sign-in/refresh, write-pause HTTP 503 with
reads intact, completion/points event convergence, stale conflict rejection,
undo, member access removal, committed receipt replay, signout and synthetic
account deletion. The member received five events; the outsider received zero.
Only the run's disposable containers/network were removed; existing QA and live
services were untouched. Private evidence:
`/var/folders/p5/03v61xrd27qgn88g8w87k_k00000gn/T/sweetmate-isolated-services-BKctdT/verification.json`.

The first ES256 attempt stopped at Auth startup because the synthetic signing
JWK lacked signing operations metadata. Adding `key_ops` fixed the fixture;
the successful retry verified the actual access-token algorithm. No production
key material was copied. The optional ES256 test mode is a local script change,
not a product build or deployment. Hosted configuration/version parity and
native acceptance remain open.

## What the owner needs to provide

1. For each available phone: model, iOS version, installed SweetMate version/build,
   and whether unsynced/pending work exists (yes/no/unknown). Provide a second
   phone if possible; a browser can cover mixed-client checks but not two native
   devices. Do not uninstall or clear storage to prepare.
2. Confirm whether Liana's account/household has real data or pending changes.
   Identify a genuinely disposable account/household, or later authorize creation
   of labelled fixtures. Liana is not assumed disposable. Real account deletion,
   queue clearing and household removal are excluded.
3. Be available to operate phone sign-in, MFA and recordings. No passwords,
   access/refresh tokens, recovery codes or MFA codes should be shared.
4. Identify a Google account you control for dummy Calendar/Tasks data. An account
   on the existing test-user list can cover baseline testing. Final external-user
   acceptance still needs an account outside that list; none is currently
   available according to the owner. Later explicitly authorize fixture creation,
   connection/import/export, revocation/disconnection and cleanup: these change
   test data/settings and are not part of today's read-only checks.
5. Provide the Apple client-secret expiration date only, if available in the
   owner's credential records. Do not send the secret, private key or JWT.
6. Later authorize a candidate build when ready to test the new native fixes,
   consent flow, icon and narrowed Google scopes. Installed older builds cannot
   prove those source changes. Backend rollout authorization is separate; it is
   also needed before production can exercise the prepared migration safeguards.
7. For Google verification, record/review a real English consent and feature demo
   using disposable data, and supply the final shareable video link when ready.
   Both configured web clients must be covered. Existing broad-scope build footage
   cannot prove the new narrowed permissions. Branding and scope verification
   remain pending; the saved white-house-on-black logo is not approval.

Phone scenarios remain NOT RUN: concurrent complete/undo and points, offline
recovery, shared queues, background/foreground, reinstall/update preservation,
native OAuth callback, consent choice and name analytics, and Apple/device flows.
Use [the phone checklist](../release/reliability-phone-acceptance-2026-11-28.md)
and [the Google shot plan](../release/google-console-and-demo-2026-11-29.md).
No verification submission, public launch, App Store operation or build is
implied by this handoff.
