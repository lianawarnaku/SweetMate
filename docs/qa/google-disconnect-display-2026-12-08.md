# Immediate Google disconnect display cleanup

## Cause and correction

Connection controls used a shared verified connection store, while the private
schedule hook retained its own imported-item cache and refreshed on a one-minute
poll/foreground. Successful disconnect did not invalidate that cache.

Moved the connection-store singleton to a shared library consumed by the controls
and schedule hook. The hook subscribes with useSyncExternalStore, immediately
hides Google events/tasks and import preferences on confirmed disconnection,
then clears the cached Google state. Native private personal tasks remain.
Disconnected schedules skip Google reads/sync calls; the connection launcher
remains ready for reconnect. Connection revisions change only on actual
connection transitions. Reads issued before disconnect cannot restore old items
after a rapid reconnect; routine status spinners do not invalidate valid reads.
Failed disconnect retains the existing connection/items and reports the error.
The widget already consumes this same schedule state and receives updated counts.

The source picker has no Busy-sharing toggle (removed before build 69); its
explanation now explicitly says imports appear privately in My Sweet and are
not shared with roommates. No calendar-sharing option was added.

## Validation

Workspace typecheck passed. Regression coverage exercises disconnect visibility,
preservation of personal tasks, skipped disconnected reads, stale reads spanning
disconnect/reconnect, and stable revisions for routine connection checks.
All 155 mobile test programs passed. No backend change or new
TestFlight release is part of this task. Phone acceptance requires a future
explicitly requested release.
