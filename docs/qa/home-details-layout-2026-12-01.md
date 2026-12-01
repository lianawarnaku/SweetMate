# What’s in your home — December 1, 2026

Implemented the owner-selected Home details concept. Time carousels and chart
view filters were not implemented. Home types use solid two-column tiles with
icons, descriptions and selected checkmarks. The inventory step shows Home type
above clear, full-width checkbox rows grouped by room. The action is Use these
details and continues to the existing review step. All four persisted types
(traditional dorm, suite, apartment, other), existing inventory keys, room counts,
custom-item entry, setup order, recovery drafts and chore-generation logic remain.
No speculative pets/outdoor categories or new auto-reminders were added.

The setup and inventory screens use existing SweetMate type aliases, neutral
surfaces, selected accent borders, themed checkbox fills and scalable text. There
is no outer nested card on these two choice screens. Busy controls are disabled;
selection is exposed through radio/checkbox accessibility state and section
headers. Item keys remain section-prefixed even when display names repeat.

Validation: workspace typecheck passed. New runtime tests cover every persisted
home-type selection, checked/unchecked inventory callbacks and disabled selected
items. Existing setup persistence/order and generated-chore tests are included
in the full suite. Full suite: 126/126 mobile test files passed.

No live household data or backend schema was changed. Native phone acceptance
remains pending the new candidate. Update the existing installation in place;
do not clear Liana’s real household data to test setup. Use a disposable household
for creation, custom inventory and draft-resume acceptance.
