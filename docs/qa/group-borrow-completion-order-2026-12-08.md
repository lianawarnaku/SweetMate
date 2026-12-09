# Group and Borrow completion order

Group chore sections now sort unfinished first, then completed, retaining due-date
and ID order within each bucket. Undo returns a chore to the unfinished bucket.
Borrow's current list keeps unreturned items ahead of recently returned items,
preserving the existing order within each bucket. The older Returned history
section and its retention/pagination behavior are unchanged. Both sorts operate
on derived arrays, preserving stored item identities and source state.

Workspace typecheck and all 156 mobile test programs passed. No backend change
or new TestFlight build was started. Phone layout/reorder acceptance remains
pending in the next explicitly requested release.
