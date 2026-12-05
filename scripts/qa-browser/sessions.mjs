/** Reuse valid local sessions across iframe reloads. Queue cold password logins
 * so six preview panes cannot overload the local Auth service at once. */
export function personaSessionCache(login, now = Date.now) {
  const sessions = new Map();
  let tail = Promise.resolve();
  return (persona, fresh = false) => {
    const key = persona.id ?? persona.email;
    const existing = sessions.get(key);
    if (existing && (existing.pending || (!fresh && existing.expiresAt > now() + 120_000))) return existing.promise;
    const entry = { pending: true, expiresAt: 0, promise: null };
    const work = async () => {
      try {
        const session = await login(persona);
        entry.expiresAt = typeof session.expires_at === 'number' ? session.expires_at * 1000
          : typeof session.expires_in === 'number' ? now() + session.expires_in * 1000 : 0;
        return session;
      } catch (error) {
        if (sessions.get(key) === entry) sessions.delete(key);
        throw error;
      } finally { entry.pending = false; }
    };
    entry.promise = tail.then(work, work);
    tail = entry.promise.catch(() => {});
    sessions.set(key, entry);
    return entry.promise;
  };
}
