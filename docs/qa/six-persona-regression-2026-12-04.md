# Six-persona regression — December 4, 2026

Tested canonical main in `/Users/lianawarnakulasooriya/Downloads/Homie2-main`.
Actual local Supabase Auth/REST/database/Realtime at 127.0.0.1:54321, six existing
QA identities (Liana, Sumi, Roha, Esha, Shay, Safa), separate browser origins
4183–4188. Export rebuilt from current working tree with local-only configuration,
analytics and Sentry disabled; remote Supabase URLs rejected before installation.
Previous preview bundle and existing household records preserved.

## Result

- Workspace typecheck passed; all **150/150 mobile test programs** passed.
- **21/21 transaction-wrapped SQL scenarios** passed on the real local PostgreSQL
  stack after the fix, including the new stale-expense conflict regression.
  Disposable SQL fixtures rolled back; no existing records were reset.
- **48/48 authenticated REST/RPC scenarios** passed across the six existing users.
  New repeatable runner: `node scripts/qa-browser/regression.mjs` (defaults to the
  existing private six-person fixture directory). Refuses a remote backend, reads
  local keys in memory, never outputs passwords/tokens. Each run creates its own
  separate household and retains test records for inspection.
- **44/44 final browser assertions**, plus six final refresh checks, passed using
  actual app controls. Results distinguish transient loading from completed hydration.
- No production mutation, TestFlight build, account deletion, external message,
  real Google/Apple authorization or real push delivery was performed.

## Found and corrected

A real stale-version API failure surfaced during integration testing. The old
`mutate_expense` raised SQLSTATE40001 for missing/stale expected versions. The
local PostgREST stack repeatedly retried those business conflicts, occupied all
API pool connections, and unrelated reads/saves returned PGRST003/timeouts. A
chore save warning appeared in the browser during that failure.

Prepared migration **202612050005_expense_version_conflict.sql** changes only
that error to **PT409**, an HTTP409 application conflict. It checks the existing
function definition, fails closed on unexpected source, preserves the definition
and privileges, and is safe to rerun. The SQL regression verifies stale and null
versions cannot overwrite a saved row, advance its version, leave a receipt, or
block a subsequent valid edit. Real HTTP stale-version requests fail in under
five seconds, returning PT409; all subsequent scenarios proceed normally.

Applied **locally only**, restarting only the local REST container to release
already retrying requests. The persistent local DB and accounts were retained.
**Production deployment of this new migration remains outstanding.** This is a
backend correction and does not require a new native build. It is not represented
as fixed in the production release yet.

The initial runner also used an invalid invite-code length, omitted required
borrowing fields, and supplied net obligations in unsorted order. Those fixture
errors were corrected to match the real app contracts; they were not app bugs.
Final API run: 48/48, household85568996-296a-451d-92e5-0cdf2462afc9.

## Coverage and evidence level

| Area | Verification performed |
| --- | --- |
| Household membership/switching | Authenticated create/join with all six, six-member reads, real settings switch from original household into separate regression household; original household retained |
| Setup/chart edge cases | Executed 200 full setup/chart combinations, 16 safely rejected empty groups, corrupt counts and literal bathroom names; component/logic harness, not 200 manual browser setups |
| Split fairness and rules | 814 independently calculated scenarios: all nonempty six-person bathroom groups, Always/Never, toggle reversals, old saved charts, overlapping/separate bathrooms, everyone mode and empty eligibility |
| Chore CRUD | Every user creates/edits/completes/undoes via authenticated REST; reads verified from all peers. Every user also creates and edits a daily chore through the UI and refreshes it |
| Rollover/timezones | Deterministic household-midnight, daily reset, weekly boundary, month-end and DST tests, plus real SQL rollover rules. No host clock change or real overnight wait |
| Future calendar | Each of six UI sessions shows the daily repeat tomorrow, opens monthly view and December31, and shows the projected planned chore in that day's list |
| Preferred days | Every persona saves and updates preferred/avoid days through authenticated RPC; invalid overlap rejected. Logic verifies effective dates, moves, weekly windows, future turns and effort explanations |
| Expenses | Six personas create/edit, reject stale edits, replay operation IDs, partially/fully repay, verify exact cents and paid state across peers. Six-person reciprocal net settlement/replay/undo checks pass |
| Payment UI and History | Liana creates $50 IOU to five other personas; all five record $10 through the actual payment form. Sheets close without returning to repayment details. Paid expense moves to History; all six refresh to no active expenses |
| Borrowing | Six authenticated create/edit/return/undo checks, owner-source SQL authorization and date/editor/persistence tests. Native camera/keyboard not involved |
| Outstanding reminders | Consent toggles restored to prior values; invalid snooze rejected. SQL tests cover aging, weekly cap, initial grace, snooze and resolution. Worker harness verifies fresh eligibility, generic payloads and duplicate suppression; no real push sent |
| Offline/recovery | Executed mocked transport/storage failure, lost acknowledgment, reload hydration, concurrent outboxes/Web Locks, rejected-operation and peer-recovery cases. Not a physical airplane-mode/force-close test |
| Privacy/isolation | Personal task ownership checked against every other persona, stale revision rejected, Google credential-access SQL restrictions. No real Google data used |
| Ordering | Every Group tab places its current persona first; checked first roommate button, not only name presence |
| Layout/typography | Pink/Baby Blue/Beige controls exercised and restored. Real embedded app form measured at 320/390/768 CSS pixels with long title/$123456.78: viewport/content/dialog widths match, no document horizontal overflow. Existing Barlow Condensed font registration is aliased under Inter_* keys; rendered text consistently uses those configured aliases |
| Final stability | Refreshed all six independently after repayments: own saved chores retained, no save warning, no active fully paid expense. No API pool saturation after PT409 fix |

Browser household: `Regression · Verified Six`, ID219f2421-d57e-4db0-a85f-49f26fbadf9c.
Earlier failed/diagnostic households remain available separately; no old household
or rejected-operation archive was deleted. Private personal tasks belong to the
account across households, so disposable task fixtures can appear in its calendar.

Browser viewport override did not change the existing tab's actual content width;
those screenshots were not counted as compact-width proof. A separate temporary
HTML fixture embedded the actual app at measured widths instead. It was closed
at completion. Temporary browser viewport override was reset.

## Remaining iPhone checks

Real Apple/Google sign-in and link handoff; real email/invitation delivery; native
large text/VoiceOver and keyboards; physical airplane mode/force-close/relaunch;
locked-screen push delivery and OS permission changes; disposable account deletion
and provider revocation. This run does not certify those native or production flows.

Evidence directory:
`/Users/lianawarnakulasooriya/Downloads/SweetMate-release-evidence/2026-12-04-persona-regression`
contains mobile/typecheck logs, SQL results, final API results, browser assertions,
six final refresh outcomes and screenshots. Local fixture credentials remain in
the gitignored QA directory and are not part of the report.
