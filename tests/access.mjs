import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { randomUUID } from 'node:crypto';
import sites from '../src/data/sites.json' with { type: 'json' };
import data from '../src/data/konaweLandmarksDefault.json' with { type: 'json' };

assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8181');
assert.equal(process.env.VITE_FIREBASE_PROJECT_ID, 'demo-unaaha');
assert.equal(new Set(sites.map((s) => s.id)).size, sites.length);
assert.deepEqual(sites.map((s) => s.label).sort(), data.landmarks.map((s) => s.label).sort());
const app = initializeApp({ projectId: 'demo-unaaha' });
const db = getFirestore(app);
const auth = getAuth(app);
const password = 'uji-unaaha-2026';
const api = async (path, token, status, method = 'GET', body) => {
  const response = await fetch('http://127.0.0.1:3199/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, status, path);
  return response;
};
const signIn = async (email) => {
  const result = await fetch(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-only',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  assert.equal(result.status, 200);
  return (await result.json()).idToken;
};
async function create(role) {
  const email = role + '@unaaha.test';
  const u = await auth.getUserByEmail(email).catch(() => auth.createUser({ email, password }));
  await db.collection('map-staff').doc(u.uid).set({ role, name: role, active: true });
  return { uid: u.uid, token: await signIn(email) };
}
const admin = await create('admin');
const mill = await create('maklon');
const store = await create('gudang');
const chief = await create('pimpinan');
await api('staff', 'invalid', 401);
await api('landmarks-default', 'invalid', 401, 'POST', {});
for (const u of [mill, store, chief]) {
  await api('staff', u.token, 403);
  await api('landmarks-default', u.token, 403, 'POST', {});
  await api('assignments/KC-001', u.token, 403, 'PUT', { uid: mill.uid, previous: '' });
}
const request = {
  email: randomUUID() + '@unaaha.test',
  name: 'Petugas Pengganti',
  password,
  role: 'maklon',
};
await api('staff', admin.token, 201, 'POST', request);
await api('staff', admin.token, 409, 'POST', request);
const next = await auth.getUserByEmail(request.email);
const assign = (site, uid, previous, status) =>
  api('assignments/' + site, admin.token, status, 'PUT', { uid, previous });
const mine = async (token) => (await (await api('session', token, 200)).json()).sites;
const { assignments } = await (await api('staff', admin.token, 200)).json();
for (const { site, uid } of assignments) await assign(site, '', uid, 204);
await assign('KC-001', store.uid, '', 400);
await assign('KC-002', mill.uid, '', 400);
await assign('KC-001', mill.uid, '', 204);
await assign('KC-003', mill.uid, '', 204);
await assign('KC-002', store.uid, '', 204);
assert.deepEqual((await mine(mill.token)).sort(), ['KC-001', 'KC-003']);
assert.deepEqual(await mine(store.token), ['KC-002']);
await assign('KC-001', next.uid, '', 409);
await assign('KC-001', next.uid, mill.uid, 204);
assert.deepEqual(await mine(mill.token), ['KC-003']);
await assign('KC-001', mill.uid, next.uid, 204);
assert.ok((await db.collection('map-audit').where('previous', '==', next.uid).get()).size);
await db.collection('map-staff').doc(next.uid).update({ active: false });
await api('session', await signIn(request.email), 403);
console.log('Access, assignment transfer, concurrency, audit and isolation OK');
await db.terminate();
