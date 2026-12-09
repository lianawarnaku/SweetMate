# Completion jiggle reliability

The latest recorded phone release is TestFlight 1.0.0 (69), source 0dec9bf.
It contains CompletionMotion, but the effect only detects unchecked-to-checked
changes within one mounted row. A row replaced while completing starts with
completed=true and skips that transition. This is a code-confirmed failure path;
the owner's physical iPhone has not been instrumented to establish its exact cause.

CompletionMotion now accepts a stable key scoped to the account, household,
screen and record. A bounded, in-memory handoff retains the detached row's state
for 800ms, allowing its replacement to animate once. Old completed history stays
still, unchecking does not celebrate, and Reduce Motion continues to suppress
animation. My Sweet chores, personal/imported schedule items, Group, Shopping,
Borrowing and expense rows use scoped keys. Rotation and sideways displacement
are slightly stronger to make feedback clearer.

Validation: component regression tests cover remount, normal completion, undo,
repeat completion, old history, stale handoffs, separate rows and Reduce Motion.
The actual six-person browser demo showed a non-identity row transform immediately
after checking a Group chore, then an identity transform after it settled.
The test chore was restored to its original completed state. This verifies the web
runtime; native iPhone verification remains necessary in a future explicitly
requested TestFlight release. No native release was started for this fix.
