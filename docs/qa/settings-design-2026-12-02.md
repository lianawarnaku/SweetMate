# Approved SweetMate settings design — December 2, 2026

The owner approved the combined preview: flat icon rows and inset dividers from
the first reference, with the black SweetMate Settings / household-name header
and circular close button from the second. Implementation is in the canonical
checkout on `main`. The existing Inter 400, 500, 600 and 700 font families and
font assets are retained; no replacement font was introduced.

[Implemented overview with dummy data](settings-design-2026-12-02/overview.png)

The seven expandable sections stay in this order: Profile, Household Preferences,
Display Preferences, Help, Notifications, Privacy & Diagnostics, Account.
Household management and Google Calendar sit inside Profile. Child panels have
an embedded presentation to remove their card wrappers while retaining existing
save, consent, invitation, notification and account handlers. The household
planning links retain their requested order. Setup/chart status controls remain
clickable for all members, with incomplete states red.

Drawer destinations open and scroll to the proper section. Nested household
management uses its measured position inside Profile. Manual section toggles
stop automatic scrolling toward a previously requested destination. Profile
drafts survive collapse/reopen. Profile saves have a duplicate-tap guard.
Household selection and leaving use separate controls, and the household
selector close button has an explicit accessibility role.

Validation:

- `pnpm run typecheck`
- `pnpm --filter @workspace/mobile run test` — 133/133 test files passed.
- `node scripts/reliability/test-settings-design-ui.mjs /path/to/test/node_modules`
  — 30 browser scenarios with the real settings screen/child components,
  React Native Web and the bundled Inter/Feather fonts. Includes all seven
  sections, drawer targets, nested anchors, planning links, profile save/photo
  entry, clipboard entry, Google source picker, feedback form, notification and
  analytics toggles, household selection/leave entry, incomplete status colors,
  non-host controls, a circular close target, and dark/light layouts at
  320/390/430 px. Checks report no page errors or console errors.
  Chromium software rendering is used for stable font capture in screenshots.
- Expo web export completed at `/tmp/sweetmate-approved-settings-web`.
- `git diff --check`

Browser checks use isolated authentication, network, device and native-material
adapters with dummy Avery/Blake data. They do not change real accounts, household
records, analytics preferences, Google grants, or device permissions. They do not
verify native iPhone rendering, haptics, keyboard presentation, Google consent or
OS permission dialogs. Physical-device acceptance remains for the next
explicitly authorized native release. No native build, TestFlight upload, paid
upgrade or production backend deployment was performed for this design change.
