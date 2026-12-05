const portOffset = Number(process.env.SWEETMATE_QA_PERSONA_PORT_OFFSET ?? 0);
if (!Number.isInteger(portOffset) || portOffset < 0 || portOffset > 60000)
  throw new Error("SWEETMATE_QA_PERSONA_PORT_OFFSET must be an integer from 0 to 60000.");

export const QA_PERSONAS = [
  { key: 'a', name: 'Liana', email: 'avery@sweetmate.test', color: '#5793d6', port: 4173, role: 'owner' },
  { key: 'b', name: 'Sumi', email: 'blake@sweetmate.test', color: '#b58ad0', port: 4174, role: 'member' },
  { key: 'c', name: 'Roha', email: 'roha@sweetmate.test', color: '#89ad8a', port: 4175, role: 'member' },
  { key: 'd', name: 'Esha', email: 'esha@sweetmate.test', color: '#d2a36f', port: 4176, role: 'member' },
  { key: 'e', name: 'Shay', email: 'shay@sweetmate.test', color: '#d98ca5', port: 4177, role: 'member' },
  { key: 'f', name: 'Safa', email: 'safa@sweetmate.test', color: '#64b9b0', port: 4178, role: 'member' },
].map(persona => ({ ...persona, port: persona.port + portOffset }));

/** Add only the new local accounts. Never reset the original household/data. */
export async function ensureAdditionalPersonas({ fixtures, request, login, save, makePassword }) {
  if (!fixtures.ready || !fixtures.a?.id || !fixtures.b?.id || !fixtures.householdId)
    throw new Error('The original QA household is not ready. No saved records were reset.');
  const houses = await request(`/rest/v1/households?id=eq.${encodeURIComponent(fixtures.householdId)}&select=id,name,invite_code`);
  const home = houses[0];
  if (!home) throw new Error('The saved QA household is unavailable. Refusing to create a replacement.');
  for (const definition of QA_PERSONAS.slice(2)) {
    let persona = fixtures[definition.key];
    if (!persona) {
      persona = fixtures[definition.key] = { name: definition.name, email: definition.email, color: definition.color, password: makePassword() };
      await save();
    }
    if (!persona.id) {
      // Recover a successful account creation whose response/save was lost.
      // The saved password is never replaced on retries.
      for (let page = 1; ; page++) {
        const result = await request(`/auth/v1/admin/users?page=${page}&per_page=100`);
        const users = result.users ?? [];
        const existing = users.find(user => user.email?.toLowerCase() === persona.email.toLowerCase());
        if (existing) { persona.id = existing.id; break; }
        if (users.length < 100) break;
      }
      if (!persona.id) {
        const user = await request('/auth/v1/admin/users', { method: 'POST', body: {
          email: persona.email, password: persona.password, email_confirm: true,
          user_metadata: { full_name: persona.name, name: persona.name },
        } });
        persona.id = user.id;
      }
      await save();
    }
    const membershipPath = `/rest/v1/household_members?household_id=eq.${encodeURIComponent(home.id)}&user_id=eq.${encodeURIComponent(persona.id)}&select=user_id,status`;
    const membership = (await request(membershipPath))[0];
    if (membership?.status === 'active') continue;
    if (membership) throw new Error(`${persona.name} was removed from the QA household. Use a fresh invitation or host approval to rejoin; saved membership protections were preserved.`);
    const session = await login(persona);
    await request('/rest/v1/rpc/join_household', { token: session.access_token, method: 'POST', body: {
      code: home.invite_code, member_name: persona.name, member_color: persona.color,
    } });
    if ((await request(membershipPath))[0]?.status !== 'active')
      throw new Error(`${persona.name} has not joined the saved QA household. Check its invitation settings.`);
  }
  if (fixtures.householdName !== home.name) { fixtures.householdName = home.name; await save(); }
}

/** Rename display labels only; retain identities, login credentials and saved work. */
export async function ensurePersonaNames({ fixtures, request, save }) {
  for (const definition of QA_PERSONAS) {
    const persona = fixtures[definition.key];
    if (!persona?.id || !fixtures.householdId) throw new Error('QA accounts must exist before renaming.');
    const authPath = `/auth/v1/admin/users/${encodeURIComponent(persona.id)}`;
    const user = await request(authPath);
    const metadata = user.user_metadata ?? {};
    if (metadata.full_name !== definition.name || metadata.name !== definition.name) {
      await request(authPath, { method: 'PUT', body: { user_metadata: { ...metadata, full_name: definition.name, name: definition.name } } });
    }
    const membershipPath = `/rest/v1/household_members?household_id=eq.${encodeURIComponent(fixtures.householdId)}&user_id=eq.${encodeURIComponent(persona.id)}`;
    const membership = (await request(`${membershipPath}&select=display_name,status`))[0];
    if (membership?.status !== 'active') throw new Error(`${definition.name} is not an active QA household member.`);
    if (membership.display_name !== definition.name) {
      await request(membershipPath, { method: 'PATCH', body: { display_name: definition.name } });
    }
    if (persona.name !== definition.name) { persona.name = definition.name; await save(); }
  }
}
