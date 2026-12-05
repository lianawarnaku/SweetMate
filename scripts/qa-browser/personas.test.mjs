import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QA_PERSONAS, ensureAdditionalPersonas, ensurePersonaNames } from './personas.mjs';

function setup() {
  const fixtures = { ready: true, householdId: 'saved-home', a: { id: 'original-a', name: 'Avery', email: 'avery@sweetmate.test', password: 'retain-a' }, b: { id: 'original-b', name: 'Blake', email: 'blake@sweetmate.test', password: 'retain-b' } };
  const users = new Map(['a', 'b'].map(key => [fixtures[key].id, { id: fixtures[key].id, email: fixtures[key].email, user_metadata: { name: fixtures[key].name, full_name: fixtures[key].name, keep: 'metadata' } }]));
  const members = new Map(['a', 'b'].map(key => [fixtures[key].id, { user_id: fixtures[key].id, display_name: fixtures[key].name, status: 'active', role: key === 'a' ? 'owner' : 'member' }]));
  const calls = [];
  async function request(path, options = {}) {
    calls.push({ path, ...options });
    const url = new URL(path, 'http://local.test');
    if (url.pathname === '/rest/v1/households') return [{ id: fixtures.householdId, name: 'Saved home', invite_code: 'CURRENT-CODE' }];
    if (url.pathname === '/auth/v1/admin/users' && options.method === 'POST') {
      const user = { id: `added-${users.size}`, ...options.body }; users.set(user.id, user); return user;
    }
    if (url.pathname === '/auth/v1/admin/users') return { users: [...users.values()] };
    if (url.pathname.startsWith('/auth/v1/admin/users/')) {
      const user = users.get(url.pathname.split('/').at(-1));
      if (options.method === 'PUT') Object.assign(user, options.body);
      return user;
    }
    if (url.pathname === '/rest/v1/household_members') {
      assert.equal(url.searchParams.get('household_id'), 'eq.saved-home');
      const member = members.get(url.searchParams.get('user_id').slice(3));
      if (options.method === 'PATCH') { Object.assign(member, options.body); return null; }
      return member ? [member] : [];
    }
    if (url.pathname === '/rest/v1/rpc/join_household') {
      assert.equal(options.body.code, 'CURRENT-CODE');
      members.set(options.token, { user_id: options.token, display_name: options.body.member_name, status: 'active', role: 'member' });
      return fixtures.householdId;
    }
    throw new Error(`Unexpected request ${path}`);
  }
  const options = { fixtures, request, login: async p => ({ access_token: p.id }), save: async () => {}, makePassword: () => 'new-private-password' };
  return { ...options, options, users, members, calls };
}

test('six named sessions retain the original identities, credentials and roles; retries add nothing', async () => {
  const f = setup();
  await ensureAdditionalPersonas(f.options);
  await ensurePersonaNames(f.options);
  assert.deepEqual(QA_PERSONAS.map(p => f.members.get(f.fixtures[p.key].id).display_name), ['Liana', 'Sumi', 'Roha', 'Esha', 'Shay', 'Safa']);
  assert.equal(f.fixtures.a.id, 'original-a'); assert.equal(f.fixtures.b.id, 'original-b');
  assert.equal(f.fixtures.a.password, 'retain-a'); assert.equal(f.fixtures.b.password, 'retain-b');
  assert.equal(f.members.get('original-a').role, 'owner');
  assert.equal(f.users.get('original-a').user_metadata.keep, 'metadata');
  assert.equal(f.users.size, 6); assert.equal(f.members.size, 6);
  const mutations = f.calls.filter(c => c.method).length;
  await ensureAdditionalPersonas(f.options); await ensurePersonaNames(f.options);
  assert.equal(f.calls.filter(c => c.method).length, mutations);
});

test('lost account-creation response recovers existing identity and never duplicates it', async () => {
  const f = setup(); await ensureAdditionalPersonas(f.options);
  const id = f.fixtures.c.id; delete f.fixtures.c.id;
  await ensureAdditionalPersonas(f.options);
  assert.equal(f.fixtures.c.id, id); assert.equal(f.users.size, 6);
});

test('removed roommates cannot bypass fresh invitation requirements', async () => {
  const f = setup(); await ensureAdditionalPersonas(f.options);
  f.members.get(f.fixtures.c.id).status = 'removed';
  const count = f.calls.filter(c => c.path.endsWith('/join_household')).length;
  await assert.rejects(ensureAdditionalPersonas(f.options), /fresh invitation/);
  assert.equal(f.calls.filter(c => c.path.endsWith('/join_household')).length, count);
});

test('missing saved household fails without creating a replacement', async () => {
  const f = setup(); f.options.request = async () => [];
  await assert.rejects(ensureAdditionalPersonas(f.options), /Refusing to create a replacement/);
  assert.equal(f.users.size, 2);
});
