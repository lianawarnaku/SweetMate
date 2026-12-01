# Setup and chore-chart chips — December 1, 2026

Standardized compact choices on a shared solid-grey style inspired by the
owner's reference image: 6-point corner radius, semibold SweetMate font alias,
uppercase visual labels, wrapping text and a 44-point minimum interactive height.
Light mode uses #E5E5E5 / selected #D0D0D0; dark mode uses #242424 / selected
#363636. Foreground text retains the existing theme token; selected borders retain
the selected SweetMate accent. Existing check/plus markers remain where present.
No white text on pale-grey fills was copied from the reference.

Coverage: household setup item/category/frequency/effort and timezone choices;
planning/custom chore difficulty, frequency and time of day; manual chore editor
chips; task-difficulty segments; generated-chore editor choices; Always me / Never
me assignment choices; chore-chart preview detail tags. Passive preview tags use
the same typography/fill without artificially enlarging them to touch controls.
Layouts wrap; full-size cards, sliders, action buttons and color swatches retain
their separate roles. Setup state, permissions and persistence are unchanged.

Checks: workspace typecheck passed. All 125/125 mobile test files passed. Manual native appearance checks (both themes, accent selections, large text,
small phone, selected/disabled states) remain pending a future authorized build.
No native build, deployment, TestFlight submission or live data edit performed.
