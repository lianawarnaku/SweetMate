/** Bridge a completion across a row replacement, without animating old history. */
const detached = new Map<string, { completed: boolean; at: number }>();
const HANDOFF_MS = 800;
export function rememberDetachedCompletion(key: string, completed: boolean, now = Date.now()) {
  detached.delete(key);
  detached.set(key, { completed, at: now });
  if (detached.size > 256) detached.delete(detached.keys().next().value!);
}
export function takeDetachedCompletion(key: string, completed: boolean, now = Date.now()) {
  const previous = detached.get(key);
  detached.delete(key);
  return Boolean(completed && previous && !previous.completed && now >= previous.at && now - previous.at <= HANDOFF_MS);
}
