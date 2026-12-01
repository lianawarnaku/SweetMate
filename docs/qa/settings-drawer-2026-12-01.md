# Settings drawer — December 1, 2026

Added a shared drawer around the tab navigator, including every visible tab.
An inward, single-finger horizontal drag beginning within 24 points of the left
edge opens it. A left swipe, outside tap, close button, Android Back or iOS
accessibility escape closes it. The existing settings button opens the drawer;
outside the tab provider its existing full-settings navigation remains available.
Opening/closing does not replace or remount the active tab or write household data.
Native modals remain above the tab UI and retain their normal dismissal behavior.

The reference image informs the side-panel layout, not its example content.
The panel pushes the current tab aside, retains a visible dimmed strip, and uses
SweetMate's existing theme and regular font alias. Categories are solid text
buttons, no category icons. The menu scrolls for small screens and larger text.
It includes Profile, Household, Household Preferences, Notifications, App
Preferences, Privacy & Diagnostics, Help, and Account. Selections navigate to an
allowlisted settings section and expand collapsible sections; they do not execute
sign-out, deletion or financial actions. Existing authorization checks remain.

Background content is removed from accessibility navigation while open. Focus
moves to Close, and Reduce Motion skips settling animation. Direct user-driven
drag movement still follows the finger. Settings anchors wait for layout before
scrolling to the chosen category.

Validation: workspace typecheck PASS; gesture policy regressions cover edge
origin/direction, vertical scroll and multitouch exclusion, cancellation distance,
velocity settling and category allowlisting. Existing tab interaction tests were
updated for the shared wrapper and rerun. Full mobile suite: 125/125 test files PASS.

Phone acceptance remains NOT RUN: test opening from each tab, calendar and tab-bar
gesture coexistence, vertical scrolling, cancelled drags, rotation, outside tap,
Back/escape, category destinations, keyboard/forms, VoiceOver, large text, themes
and Reduce Motion. No native build, OTA update, deployment or live data mutation
was performed for this change. It is not present in TestFlight build 58.
