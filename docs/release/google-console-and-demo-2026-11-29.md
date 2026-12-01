# Google console read-only review and demonstration preparation

## Later owner-authorized logo update — November 29

The owner explicitly authorized replacing Google's saved logo, superseding the
read-only boundary for that one setting. Uploaded the prepared 120×120 opaque
white-house-on-black `sweetmate-google-logo.png` to the existing `homie-502522`
Branding page and saved. Google displayed **Branding changes saved!**. Reloading
the page showed the white house on black as **Current App logo**, with Save and
Discard disabled. Name, contacts, domains and links were unchanged.

After reload Google states **Your branding needs to be verified before it can be
shown to users**, with a Verify branding button. No verification request was
submitted and approval is not claimed. No permissions, clients, credentials,
builds, deployments, App Store Connect or public-release settings were touched.
Earlier statements below that Google's logo remains unchanged describe the
initial read-only inspection, not this later explicitly authorized save.

November 29, 2026, America/New_York. Existing project `homie-502522` inspected
through the owner's signed-in Chrome session. No console field was edited or
saved, logo uploaded, scope changed, credential revealed/rotated, review submitted,
build/deployment started or existing household/Google data modified. App Store
Connect and public release were not opened or changed.

## Observed console state

| Surface | November 29 observation |
| --- | --- |
| Audience | External / In production; 1 user / 100 unverified-user cap |
| Branding | SweetMate name; current logo present; homepage `https://sweetmate.info`; privacy `https://sweetmate.info/privacy`; support/developer contact configured; terms URL blank |
| Authorized domains | `sweetmate.info` and the existing Supabase project domain |
| Branding finding | “Your logo does not uniquely identify your brand and identity.” Neither re-verification nor additional-review option selected |
| Verification Center | Branding is not shown to users; data access not verified; branding must be verified/published before data-access verification; Prepare button disabled |
| Non-sensitive declarations | `openid`, `userinfo.email`, `userinfo.profile`, `calendar.calendarlist.readonly` |
| Sensitive declarations | `calendar.events.owned`, `calendar.events.readonly`, `tasks.readonly`, legacy `calendar.events`; all displayed as not yet verified |
| Restricted scopes | No rows |
| Scope explanation | Existing 902-character justification visible, including narrower-candidate versus legacy-build distinction; no edits made |
| Demo field | YouTube URL empty; Save disabled in the observed form |
| OAuth clients | Two Web application clients: SweetMate Calendar Server and Homie Client |

Client rows show a two-secrets warning. Secret values and individual client-edit
pages were not opened. This observation does not establish credential expiry,
which secret is active, or a need to rotate it. Preserve working credentials and
the callback. Enabled-API status was not newly audited in this pass; prior
Calendar/Tasks-enabled evidence is separate from functional sync acceptance.

The already-open Data Access tab showed an old “changes saved” notification.
No Save action occurred in this review, and that notification is not treated as
proof of a new save or an independently persisted demonstration draft.

## Logo follow-up requested during this review

The owner requested the existing mark as a white house on black everywhere.
Local icon, splash, in-app brand marks, website mark and favicons now use that
palette, preserving the current house geometry. Android foreground transparency
is retained over a black adaptive background. Native launch remains intentionally
blank before the existing JS house animation; its backing is now pure black.

Prepared Google upload: `artifacts/mobile/assets/images/sweetmate-google-logo.png`
(120×120, opaque RGB), derived from the same SVG geometry as the 1024×1024 icon.
Google's saved logo remains unchanged under the current read-only instruction.
The new colors do **not** establish that Google's uniqueness finding is resolved.
Any future review must truthfully identify the uploaded version; no registered
trademark or Google approval is claimed. Do not submit the old black-house appeal
wording for the newly inverted asset.

## Recording plan — prepared, not executed

Use an actually approved app/version and dummy Google data. No app or Google
connection was launched here, so existing queues, sessions and calendar/task
records were not exercised. Liana is an available acceptance account, but is not
assumed to be disposable. The owner has no outside-test-list account available.

| Shot | What to show / narration | Evidence required |
| --- | --- | --- |
| 1. Identity and version | “SweetMate combines shared-home chores with a user's selected schedule.” Show app name/build, matching public homepage/privacy/support/deletion pages and the actual logo version | Record the exact artifact/build, OS and environment; do not imply the new logo is live before authorized publication |
| 2. Basic sign-in | Show Google sign-in separately from Calendar/Tasks connection | Record the actual OAuth client used; distinguish basic identity access from optional schedule permissions |
| 3. Explicit connection | Open the actual Google schedule Connect control and show the full consent flow in English | Show exact permission text and any unverified-app warning; do not replace it with a simulated screen |
| 4. Source selection | Select only a disposable calendar and Tasks list containing dummy entries | Demonstrate why calendar-list and Tasks read access is needed; keep real calendar titles/details off-screen |
| 5. Imported content | Show dummy event/task titles and dates in SweetMate; check an imported item | Show that the corresponding Google original remains unchanged; do not claim Google Task/event writeback |
| 6. Explicit export | Export one disposable dated chore to the review user's primary calendar, then repeat the same export | Show one resulting event with the correct date, not a duplicate; this writes dummy Google data and requires separate approval |
| 7. Scope/privacy boundaries | Show optional Busy sharing and household-specific import choices | Busy/end-time sharing should not disclose imported titles; Google content is excluded from chore/item-name analytics |
| 8. Recovery | Show cancellation/denial, appropriately handled partial grants, disconnect and reconnect | Use a dummy account and record actual results; refresh/revoke/reconnect changes authorization and is not part of today's read-only work |
| 9. Privacy and deletion | Show disconnect/deletion help and support contact; explain exported copies remain in Google | Stop before deleting any non-disposable account; no claim that optional analytics erasure is immediate |

Suggested opening narration: “This is SweetMate [actual version/build] on [device],
using a dedicated demonstration account. Google sign-in identifies the account.
Calendar and Tasks access is optional and starts only when the user connects it.
The demonstration uses dummy records and the exact permissions shown here.”

Capture a client-coverage sheet during recording: each of the two registered Web
clients, the actual flow that uses it, requested scopes and video time range.
The console explicitly asks the video to include all OAuth clients assigned to
the project. Do not assume the older Homie Client is unused or delete it to
simplify review; verify actual routing before making any future client change.
Never record client secrets, passwords, access/refresh tokens, authorization codes,
reset links or MFA codes. Google—not this preparation—decides evidence sufficiency.

## Legacy and next-candidate lanes

- Historical build 54 requests broad `calendar.events` plus calendar-list/Tasks
  permissions. Its demonstration cannot prove that the narrower source is shipped.
- Prepared source requests `calendar.events.readonly` plus `calendar.events.owned`,
  calendar-list and Tasks read permissions. Recording that flow requires an
  authorized, accepted candidate containing it; none was built here.
- Keep the scope explanation matched to the actual recorded candidate and chosen
  legacy support plan. Do not remove the broad console declaration or revoke
  existing grants during this read-only review.

The optional name-analytics decision does not authorize collection of imported
Google data. The existing source excludes it regardless of name-sharing consent.

## Future verification sequence

1. Decide which logo version will be published under separate authorization.
2. Recheck the branding finding for that exact asset; use the applicable truthful
   re-verification/additional-review route, without claiming a color inversion
   alone solves identity concerns.
3. Obtain an approved candidate and disposable Google fixtures; record actual
   consent and each requested capability with all applicable client coverage.
4. Review/upload a real reviewer-accessible video and supply its real YouTube URL
   under separate authorization. No video was recorded/uploaded or URL fabricated.
5. Reconcile legacy scope support; complete branding/data-access review in the
   order Google's current console permits. No submission made today.
6. After approval, run the outside-test-list account acceptance when one is
   available. Production audience alone is not verification or a passed test.

## Local logo verification

- Current icon/foreground/splash vector paths and transforms preserved; only
  their palette changed. Legacy fallback names now resolve to the current mark.
- 1024px icon and 120px Google asset are opaque RGB, white on pure black.
- No app/site build was used to render assets; existing local SVG raster tooling
  generated only PNG files.
- In-app full brand mark uses fixed white/black rather than the chosen accent;
  functional monitor glyphs continue accepting their existing semantic colors.
- Workspace typechecks and **119/119 mobile tests pass**. Actual homepage server
  render and shared SVG reference pass without a site build. The generated icon
  was visually inspected. `git diff --check` and local report links pass.
  Logs: `/tmp/sweetmate-brand-types.log`, `/tmp/sweetmate-brand-mobile.log`.

Related: [existing scope package](google-verification-submission-2026-11-27.md),
[A–V status](checklist-status-2026-11-28.md),
[phone sheet](reliability-phone-acceptance-2026-11-28.md).
