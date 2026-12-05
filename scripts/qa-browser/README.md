# SweetMate six-person browser preview

This runs the actual SweetMate web build from this checkout with an isolated local Supabase stack. It never connects to the production project. It creates:

- Liana (`avery@sweetmate.test`), household owner.
- Sumi (`blake@sweetmate.test`), regular member.
- Roha (`roha@sweetmate.test`), regular member.
- Esha (`esha@sweetmate.test`), regular member.
- Shay (`shay@sweetmate.test`), regular member.
- Safa (`safa@sweetmate.test`), regular member.
- `QA Sweet 1`, with all six people joined and household setup completed.

The accounts have locally generated passwords and confirmed local emails. They are not real email accounts. The launcher signs each persona in automatically on a separate port. Normal and incognito windows are not necessary: ports 4173–4178 keep their browser sessions separate. All six use the same local database and Realtime service.

## Start on your laptop

Prerequisites: **Node.js 22 or later**, **Git**, and **Docker Desktop**, with its engine running. Allow several GB for Docker images and app dependencies. Internet is required for first-run downloads; Expo or Apple account access is not required.

Download this branch's source ZIP, unzip it, and open a terminal in the unzipped folder:

```sh
node scripts/qa-browser/start.mjs
```

On macOS, you can also run `scripts/qa-browser/start.command`. On Windows, use the same Node command in PowerShell, or run `scripts/qa-browser/start.ps1`.

First run clones current GitHub `main` into a managed checkout inside `.sweetmate-qa/`, starts Supabase, applies the repository migrations, creates the local fixtures, installs pinned app dependencies and exports the browser build. Later runs reuse local records. It never resets or modifies your own working checkout. The browser opens when ready:

- Side-by-side launcher: http://127.0.0.1:4172
- Liana: http://127.0.0.1:4173/qa-login
- Sumi: http://127.0.0.1:4174/qa-login
- Roha: http://127.0.0.1:4175/qa-login
- Esha: http://127.0.0.1:4176/qa-login
- Shay: http://127.0.0.1:4177/qa-login
- Safa: http://127.0.0.1:4178/qa-login

Keep the terminal open. Add `QA — wash dishes` in Liana's My Sweet view, then inspect Sumi's Group view. Add a second chore as Sumi, assign it to Liana, and complete it in Liana's session. For a two-person $24.60 expense split between Liana and Sumi, Sumi should owe Liana $12.30. Select participants explicitly now that there are six roommates. The launcher includes the full 38-scenario checklist and stores its results in your browser.

## Scope and cleanup

These are real app screens, local auth users, database migrations and shared records—not a UI simulation. Browser/device differences still apply. This local fixture does not configure Google/Apple OAuth, real email delivery, push notifications, or production Edge Function secrets. Those checks need a separate connected test project and, for native behavior, TestFlight devices. The checklist marks unsupported features as blocked rather than passed.

`Ctrl+C` stops the seven browser servers. Local Supabase containers and data remain, so the next run can resume. To stop only this QA stack while retaining data:

```sh
npm exec --yes --package=supabase@2.109.1 -- supabase stop --workdir .sweetmate-qa/backend
```

The `.sweetmate-qa/` folder contains local fixture passwords, caches and exports. It is gitignored. Do not publish or share that folder. No production secrets are required. The local service-role key is used only by the Node launcher and is never included in served JavaScript.

While the launcher is running, it checks GitHub `main` every 30 seconds. After a push or PR merge to main, it fetches the new commit, applies new migrations only to the local QA database, rebuilds the app, and refreshes all six browser profiles. Changes on an unmerged feature branch do not appear. The launcher shows the running SHA and update status. Ordinary updates retain accounts, sessions and records; a migration that explicitly deletes or transforms data still has its defined effect on local QA records. Failed builds keep the last successful browser bundle and report the error in the terminal. Failed migrations can leave local schema changes already applied, so resolve migration failures before continuing that test run. Keep the terminal and Docker running; stopped/offline previews cannot receive pushes.

To force a frontend rebuild without changing the source, stop the browser servers, delete only `.sweetmate-qa/web`, then restart the launcher. To start from a completely fresh database, use the Supabase CLI's local reset procedure against `.sweetmate-qa/backend` and remove `.sweetmate-qa/fixtures.json`; this destroys only local QA records. Recreating deleted personas/households also requires a fresh fixture run.

## Verification in the Codex environment

The main-source Expo web export succeeded. Launcher syntax and a startup/server smoke check passed with a simulated local Auth/REST service: fixture calls, distinct sessions, one household, all three servers, public-key substitution, the checklist and origin restrictions. This smoke check does not establish real Supabase integration. A full local Supabase startup in the cloud environment failed while extracting Docker images with `no space left on device`; the attempt was stopped. Thus authenticated end-to-end behavior of this launcher has not been established here. The local-only migration preparer also handles the historical optional `avatar_color` field: fresh tables use the default and legacy custom colors are retained. A later real startup exposed a second local-runner difference: the expense migration needs an explicit transaction for LOCK TABLE. The preparer now wraps migrations containing top-level table locks when they do not already declare a transaction. The regression check first reproduces SQLSTATE 25P01 for a standalone lock, then runs all 45 ordered migrations statement-by-statement in disposable PostgreSQL-WASM, with Supabase extension loading/scheduling substituted; this does not establish full Supabase service startup. Production migration files are not modified.

The actual Git updater was also checked against an isolated local remote: initial clone, detection of multiple pushed commits, fast-forward and an unchanged main all passed. The launcher will report a dependency, Docker, migration or fixture error in the terminal instead of pretending the preview is ready.


## Updating a previously downloaded launcher

Update the entire `scripts/qa-browser/` directory together, including `personas.mjs` and `sessions.mjs`, then run the launcher again. This does not reset your local QA database or reinstall Docker:

```sh
node scripts/qa-browser/start.mjs
```

The corrections include the local fresh-database color migration, explicit transaction boundaries for lock-bearing migrations, narrowly scoped local client grants for fresh projects, and supported `logflare`/`mailpit` exclusion names. The launcher follows main for app code, but the launcher itself must be updated separately when its own setup logic changes.


### Fresh-project table privileges

After verifying that the API is the local 127.0.0.1:54321 project, the launcher applies explicit client grants inside the `supabase_db_sweetmate-qa` Docker container. This restores the table access that older projects inherited by default. It does not change RLS policies or grant access to Calendar credentials, push queues, erasure records, or other service-only tables. Membership role/status updates and RPC-only financial/chart writes remain restricted. The same grants run after local schema updates. No remote database command is issued.

The regression test reproduces the ungranted preferences error, then verifies owner/member fixture creation, preferences writes, shared chore/shopping reads, private borrowing isolation, outsider row filtering, forbidden membership-role updates, hidden nudge sender columns, and service-only table denial after the grants. The SQL checks use PostgreSQL-WASM, with extension scheduling substituted; they do not establish a full real-service browser run.

## Existing QA data and canonical working-tree previews

The first two stored account IDs and credentials are retained: Avery is renamed Liana and Blake is renamed Sumi. Roha, Esha, Shay and Safa join that same saved household. Restarts reuse all six accounts; a removed member is not silently readmitted. Existing chart assignments and saved records are retained. Display names change; legacy local login addresses stay unchanged.

`SWEETMATE_QA_STATE_DIR` selects an existing private QA directory, so it can be reused from the canonical checkout without copying or resetting its database. `SWEETMATE_QA_WEB_DIR` selects a prebuilt web export; compile that export with the local Supabase URL, public-key placeholder and analytics disabled. `SWEETMATE_QA_SOURCE_LABEL` labels that supplied build. This fixed working-tree export does not follow remote commits automatically.

`node --test scripts/qa-browser/personas.test.mjs` checks identity preservation, the six requested names, retry safety, interrupted account creation and removed-member protection.

For a fresh fixture set that must not inherit an older preview’s browser storage, set
`SWEETMATE_QA_PERSONA_PORT_OFFSET=10` alongside its new `SWEETMATE_QA_STATE_DIR`.
The launcher stays on port 4172; the six accounts use ports 4183–4188. Existing
origins and their saved-operation journals remain intact.

The launcher shares valid in-memory sessions across repeated persona reloads and
serializes cold local password sign-ins. Explicit sign-in after signing out gets
a fresh session. This avoids concurrent six-pane reloads overwhelming local Auth.
`node --test scripts/qa-browser/sessions.test.mjs` checks expiry, concurrent
reloads, explicit sign-in and timeout recovery.
