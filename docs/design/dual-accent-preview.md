# SweetMate dual-accent design review

Owner requested these previews and subsequently authorized applying the dual-accent
scheme. This checkpoint saves the design proposals before implementation so the
following implementation commit can be reverted independently.

Existing app changes through `317667a` are already committed on main: Google
redirect candidate accepted on phone in build 69, immediate disconnect cleanup,
retired Busy UI, completion sorting and revised 50/50 white/accent confetti.
Only build 69 has been distributed; later source changes await a new release.

Dual palette proposal: pink light #F8D9E7/dark #B51C61; navy light #DCE7F3/dark
#17304F; brown light #EBDDCD/dark #593B2B. Light solid fills for active task/item
rows with dark readable text, dark accent for controls with white content,
neutral page backgrounds/body copy/settings groups, semantic warning/error colors.
Keep monochrome and saved palette IDs compatible. Previews contain synthetic data
and are design fragments, not production app screenshots.

## Focused accents selected

The owner rejected the applied dual-accent rows. Commit `fdbd700` reverts
`75abef6` independently, preserving the earlier fixes and previews. The replacement
uses neutral rows, cards, page copy and settings groups. Hot pink (#E52B83),
navy (#17304F) and brown (#593B2B) appear in filled actions, completion checks
and the existing half-white/half-accent confetti. Selected icons/controls use
a readable matching tone on black; action labels are white. Existing palette
IDs are retained, with Navy/Brown labels in appearance settings.

Settings and supporting pages continue the focused-accent treatment: section
icons, expanded-section separators, disclosure arrows, profile links/save action,
enabled switches, Google import controls, Quick Guide icons, selected planning/
setup/difficulty/assignment choices, and supporting navigation. Body copy and
solid content backgrounds stay neutral; destructive/warning/success semantics
remain separate. Brown selected ink is #BF987B for readable text on selected
gray chips; filled brown actions remain #593B2B. Contrast tests cover those chips.

Confetti demo correction (December 9): state-effect emission missed remounted
checkboxes, and React Native Web's deferred measurement returned zero after
completion detached the old row. Accepted completion taps now trigger a measured
burst before the data update; web geometry is captured synchronously. Completed
history/undo stay silent, reduced motion is respected, and native measurement
keeps its existing path. Covered chores, schedule/personal items and Shopping.
Verified real Group and My Sweet completions in the local six-person app: one
burst, 48 particles, exactly 24 white and 24 selected pink. An unchecked
“Confetti demo check” chore is available in Shay's local session for retesting.

Tiimo motion refinement (December 9): reviewed the owner's Mobbin video
https://mobbin.com/screens/c205c388-cfcd-404d-af31-37a6418911bc . The burst now
uses a swift tall upward impulse with drag, individual apexes and gentler falling
speeds, inward spread near screen edges, tumbling paper ovals/strips/curls and
a final fade. Lifetime is 3.2 seconds, a little shorter than the reference.
64 pieces remain evenly split: 32 white, 32 selected accent. Verified in the real
local app, with tests for upward launch, height, descent and color balance.
