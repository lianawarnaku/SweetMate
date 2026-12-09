# Checkbox completion confetti

Each mounted GlassCheckCircle transitioning from idle/overdue to checked emits
a burst at its measured center. Covers chores in My Sweet and Group, Google
events/tasks, private personal tasks, and shopping checkmarks using the shared
control. Existing list-completion celebration remains. Initial completed history
and checked rerenders/undo do not emit. Re-completion after undo does emit.

A window overlay on iOS lets 28 colorful pieces spray upward then fall/fade
without row clipping or interruption when the row departs. Other platforms use
the root overlay. Origins are converted from window coordinates into overlay
coordinates. Bursts last 1.05 seconds, do not intercept input or appear as
accessibility elements, support concurrent checks, and clean up on user/household
changes, unmount and Reduce Motion. Burst history is bounded to six active sprays.
The existing checkbox/haptic feedback remains under Reduce Motion. No task names
or account data enter the confetti event.

Runtime regression verifies measured center, idle/overdue completion, repeat
completion after undo, no celebration on mounting checked history, Reduce Motion
and listener cleanup. Workspace typecheck and the full mobile suite passed.
Native phone appearance, modal layering and rapid-tap visual acceptance await an
explicitly requested new TestFlight build; build 69 does not contain this change.
No native build was started for this task.

## Reference-led revision

Owner rejected the initial multicolor preview and supplied a Mobbin Life Reset
completion animation. Reviewed its live animation: mixed small confetti shapes
scatter and flutter down over roughly two seconds. Revised the prepared native
burst to 48 pieces: exactly 24 white and 24 using the selected theme accent,
including triangles, circles, squares and rectangles. Faster initial scatter,
1.65-second fluttering fall, with cleanup at 1.75 seconds. Removed the separate
full-screen all-tasks-complete shower from My Sweet and Group so the final task
uses the same checkbox-origin treatment. Reduce Motion remains respected.

Typecheck and full 156-program mobile suite passed; the actual Burst render test
also verifies the exact white/accent split for pink, navy and brown inputs.
The stronger palette/color-placement mockups are proposals only; no app-wide
theme token changes were applied. Native appearance remains untested on a phone
until a new build is explicitly requested.
