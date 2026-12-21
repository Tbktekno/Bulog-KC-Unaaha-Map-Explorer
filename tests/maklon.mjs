import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { balance, yieldPct, today } from '../src/maklon.ts';
assert.equal(process.env.VITE_FIREBASE_PROJECT_ID, 'demo-unaaha');
const root = 'http://127.0.0.1:3199/api/maklon';
async function login(role) {
  const r = await fetch(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-only',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: role + '@unaaha.test',
        password: 'uji-unaaha-2026',
        returnSecureToken: true,
      }),
    },
  );
  return (await r.json()).idToken;
}
const [admin, mill, store, chief] = await Promise.all(
  ['admin', 'maklon', 'gudang', 'pimpinan'].map(login),
);
async function request(token, body, status = 200) {
  const get = typeof body === 'string';
  const res = await fetch(root + (get ? '?' + body : ''), {
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    method: get ? 'GET' : 'POST',
    body: get ? undefined : JSON.stringify(body),
  });
  const raw = await res.text();
  assert.equal(res.status, status, JSON.stringify(body) + ' ' + raw);
  if (status === 200) return JSON.parse(raw);
}
const site = 'KC-001',
  warehouse = 'KC-002',
  date = today();
const po = {
  site,
  action: 'create',
  noPo: 'PO-' + randomUUID().slice(0, 8),
  totalGkp: 10000,
  tanggalPo: date,
  tahapKe: 1,
};
await request(mill, 'site=KC-004', 403);
await request(chief, po, 422);
const { id: order } = await request(mill, po);
await request(mill, po, 422);
let revision = 0;
const save = async (kind, fields, status = 200) => {
  await request(mill, { action: 'save', date, order, revision, kind, ...fields }, status);
  if (status === 200) revision++;
};
const read = () => request(mill, 'site=' + site + '&order=' + order);
await save('gkp', { kuantum: 5000 });
await save('dryer', { kuantum: 6000, hasil: 4500 }, 422);
await save('gkp', { kuantum: 5000 });
await save('dryer', { kuantum: 10000, hasil: 8000 });
await save('hgl', { kuantumGkg: 8000, beras: 5500, bekatul: 500 });
await save('samping', { kuantum: 500 });
const destination = { action: 'destination', site: warehouse, limit: 0, open: false };
await request(mill, destination, 422);
await request(admin, destination);
const truck = { warehouse, sak: 110, plat: 'DT 1234 XX', sopir: 'Petugas uji' };
await save('kirim', truck, 422);
await request(admin, { ...destination, open: true });
await save('kirim', truck);
const { entries } = await read();
const id = entries.find((e) => e.kind === 'kirim').id;
const a = balance(entries);
assert.equal(yieldPct(a.output.beras, a.received), '55.00 %');
const receive = { action: 'receive', order, id, accepted: 108, reason: 'Berat kurang' };
await request(store, receive);
revision++;
await request(store, receive, 422);
await request(mill, { action: 'finish', order, revision }, 422);
await request(mill, { action: 'return', order, revision, id });
revision++;
await request(admin, { ...destination, open: true, limit: 1 });
await save('kirim', { ...truck, sak: 2 }, 422);
await request(admin, { ...destination, open: true });
await save('kirim', { ...truck, sak: 2 });
const again = (await read()).entries.find((e) => e.kind === 'kirim' && e.id !== id);
await request(store, { ...receive, id: again.id, accepted: 2 });
revision++;
await request(mill, { action: 'finish', order, revision });
revision++;
await save('gkp', { kuantum: 1 }, 422);
await request(mill, { action: 'reopen', order, revision, reason: 'uji' }, 422);
assert.equal(balance((await read()).entries).accepted, 5500000);
console.log('Maklon OK', po.noPo);
