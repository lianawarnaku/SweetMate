# IOU keyboard handling — December 1, 2026

The IOU save footer is now in normal layout inside KeyboardAvoidingView instead of absolutely positioned. The form scrolls in the remaining space, so its action stays above the keyboard. Dragging dismisses interactively on iOS and on drag elsewhere. Send/Save dismisses the keyboard and runs the existing guarded submission immediately, with no timer or second tap. Closing also dismisses it.

Single-line fields expose Done; iOS single-line inputs, including decimal amount and exact split fields, share a Done keyboard accessory. Notes retain multiline behavior. No amounts are reformatted or cleared on blur, and the existing immediate equal-split calculation, validation, duplicate-submit guard, draft recovery and persistence paths remain intact.

Workspace typecheck and all 131 mobile test files passed. Physical-iPhone keyboard animation, small-screen/landscape layout, decimal entry, exact splits, multiline notes, failed-save retention and keyboard-open one-tap save remain phone acceptance checks. No build/deployment or live data change performed.
