# Isolated Auth, REST and Realtime acceptance

November 28, 2026, America/New_York. Actual installed Supabase service images were
run against a newly initialized local database with three synthetic accounts.
No production requests, existing QA writes, live data copies, builds, image
downloads, deployments, App Store Connect actions or public release occurred.

## Isolation and bootstrap

The harness creates its own internal Docker network, PostgreSQL, GoTrue Auth,
PostgREST, Realtime and Node observer containers. No ports are published. The
observer uses Node already present in the installed Storage image; the repository
is mounted read-only, and no Storage server is launched. No existing app session,
Liana account, user consent, analytics history or PostHog deletion is touched.

All credentials/signing keys are generated for the fixture. Auth creates and
signs in disposable users itself; assertions use those issued access/refresh
tokens rather than hand-invented user identities. Synthetic admin/anonymous JWTs
are used only for local service access/bootstrap. Email addresses use
`example.invalid`; confirmations are automatic in this fixture. The internal
network cannot deliver external email, call Google or reach production.

Auth and Realtime run their own database migrations. All 69 prepared app
migrations are applied only to the new database. Standard `auth.uid()`/`auth.role()`
definitions are read from the existing local QA catalog; no rows are copied and
that database is unchanged. Extension scheduling/Vault access remain substitutes.
The fixture supplies normal Supabase roles, schema setup and the table grants
needed by its participants; those are not a production grant audit.

Initial fixture failures exposed missing platform schema/search-path/extension
setup and a missing membership SELECT grant. Those were corrected only in the
harness. Connected sockets were not counted as delivery success: the final test
also waits for actual database subscriptions and verifies received payloads.
No application/backend production fix was inferred from those bootstrap failures.

## Checks

Final run **PASS**, November 28 at **6:45:11 p.m. Eastern**. Three disposable
users; 69 app migrations; five expected member events and zero outsider events.
Private structured evidence (0600 inside a 0700 directory):
`/var/folders/p5/03v61xrd27qgn88g8w87k_k00000gn/T/sweetmate-isolated-services-0qH0GM/verification.json`.
Run output: `/tmp/sweetmate-isolated-auth-realtime.log`. Temporary files are not
durable release artifacts. Repository syntax and whitespace checks also pass.

| Scenario | Required and verified result |
| --- | --- |
| Real Auth account creation/password login | Three disposable accounts receive valid sessions; wrong password rejected |
| Member and outsider subscriptions | Both connect with actual Auth JWTs; database CDC subscriptions exist |
| Auth refresh during protected-write pause | Refresh succeeds, `/user` resolves the same member, and refreshed credentials are applied to Realtime |
| Paused app write / reads | Chore mutation returns HTTP 503 / `SM_WRITE_PAUSED`; member can read, outsider reads no household chores |
| Guard activation and compatible completion | Activation occurs while paused; after resume, compatible completion succeeds |
| Canonical convergence | Member receives chore revision 1 and the owner's 5-point balance through Realtime; REST agrees |
| Outsider isolation | No subscribed household payloads received across the exercised transitions |
| Stale undo | HTTP 409; no resulting Realtime change |
| Valid undo | Revision 2 and the opening balance return through Realtime |
| Membership revocation | Member receives their own removed status, loses REST household access, and retains their Auth account |
| Events after revocation | Later chore and household-state updates are not delivered to the removed member |
| Committed operation replay during pause | Original HTTP receipt returned unchanged, one receipt retained, no duplicate points effect |
| Password sign-in during pause | Auth remains available while protected app writes are closed |
| Sign-out | The signed-out session's refresh token is rejected; immediate invalidation of every issued access JWT is not claimed |
| Disposable Auth deletion | Deleted user's former JWT no longer resolves through Auth `/user` |

Negative-event checks are bounded observations after canonical state/readback,
not a proof about all possible future events. Coverage concerns chore and
household-state updates and own membership revocation; no blanket claim about
all Realtime event types, tables or DELETE visibility is made.

## Reproduction and limits

```sh
node scripts/reliability/test-isolated-auth-realtime.mjs
```

The companion `isolated-realtime-observer.mjs` runs only inside the disposable
network and accepts only the harness's local Realtime hostname. Source images
are identified from the already-running local QA containers. The harness removes
only its own containers/network and saves sanitized fixture diagnostics privately
on failure. It does not reset or migrate the existing QA stack.

Installed versions: PostgreSQL 17.6, GoTrue v2.192.0, PostgREST 14.14 and Realtime
v2.112.6. The earlier production health read returned GoTrue v2.199.0. Therefore
this is **actual-service local acceptance, not certification of Supabase Cloud's
current versions, configuration, signing-key mode or operational guarantees**.
The fixture uses HS256 keys; hosted key configuration was not changed or tested.

Still open: production-equivalent managed configuration/version checks, native
upgrade and storage/network acceptance, email confirmation/recovery delivery and
callbacks, real Google/Apple flows, MFA, external credential expiry/revocation,
and full hosted-service recovery. Phone and App Store acceptance rows remain
unpassed. No build or deployment is authorized by this report.

Related: [non-store progress](../release/non-store-preparation-2026-11-28.md),
[rollout safeguards](local-rollout-safeguards-2026-11-28.md),
[phone acceptance](../release/reliability-phone-acceptance-2026-11-28.md).
