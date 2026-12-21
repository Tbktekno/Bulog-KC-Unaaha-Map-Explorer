import { Router } from 'express';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { FieldValue } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import type { Profile } from '../src/access';
import sites from '../src/data/sites.json' with { type: 'json' };
import legacyMitra from '../src/data/legacyMitra.json' with { type: 'json' };
import {
  balance,
  descriptions,
  modules,
  products,
  quantities,
  today,
  type Kind,
  type Entry,
  type Order,
} from '../src/maklon';

class Invalid extends Error {}
function check(ok: unknown, message = 'Data tidak valid.'): asserts ok {
  if (!ok) throw new Invalid(message);
}
function str(v: unknown, optional = false) {
  check(typeof v === 'string' && v.length <= 150 && (optional || v.trim().length > 0));
  return v.trim();
}
function amount(v: unknown, integer = false, zero = false) {
  check(typeof v === 'number' || typeof v === 'string');
  check(/^\d+(\.\d{1,3})?$/.test(String(v)));
  const n = Number(v);
  check(n <= 1e9 && (n > 0 || zero) && (!integer || Number.isInteger(n)));
  return integer ? n : Math.round(n * 1000);
}
function date(v: string) {
  check(
    /^\d{4}-\d\d-\d\d$/.test(v) &&
      Number.isFinite(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v,
  );
  return v;
}
function parseEntry(data: Record<string, string>, id: string): Entry {
  check(Object.hasOwn(modules, data.kind));
  const kind = data.kind as Kind;
  const qty: Record<string, number> = {},
    info: Record<string, string> = {};
  for (const key of Object.keys(quantities[kind])) {
    const optional = kind === 'hgl' && key !== 'kuantumGkg' && key !== 'beras';
    qty[key] = amount(optional ? data[key] || 0 : data[key], key === 'sak', optional);
  }
  for (const key of Object.keys(descriptions[kind])) info[key] = str(data[key] ?? '', kind !== 'kirim');
  if (kind === 'dryer') check(qty.hasil <= qty.kuantum, 'Hasil GKG melebihi GKP.');
  if (kind === 'hgl')
    check(products.reduce((s, k) => s + qty[k], 0) <= qty.kuantumGkg, 'Hasil giling melebihi GKG.');
  return { id, kind, date: date(data.date), qty, info };
}

export function maklon(db: Firestore) {
  const router = Router();
  const orders = db.collection('map-orders'),
    rows = db.collection('map-entries'),
    dest = db.collection('map-destinations'), requests=db.collection('map-delete-requests');
  const assigned = async (tx: Transaction, actor: Profile, site: string, warehouse = false) => {
    const kind = warehouse ? 'warehouse' : 'mill';
    check(sites.some((s) => s.id === site && s.kind === kind));
    if (actor.role === 'admin') return;
    check(
      actor.role === (warehouse ? 'gudang' : 'maklon') &&
        (await tx.get(db.collection('map-assignments').doc(site))).get('uid') === actor.uid,
      'Di luar penugasan Anda.',
    );
  };
  // Legacy reports remain read only. Match exact names to avoid mixing mills with similar names.
  router.get('/legacy', async (req, res) => {
    const actor: Profile = res.locals.actor;
    const site = String(req.query.site || '');
    if (!sites.some((s) => s.id === site && s.kind === 'mill')) return void res.sendStatus(400);
    if (actor.role === 'gudang') return void res.sendStatus(403);
    try {
      if (actor.role === 'maklon') {
        const link = await db.collection('map-assignments').doc(site).get();
        if (link.get('uid') !== actor.uid) return void res.sendStatus(403);
      }
      const names = (legacyMitra as Record<string, string[]>)[site] ?? [];
      if (!names.length) return void res.json({ linked: false, orders: [] });
      const collections = ['data-po', 'input-gkp', 'input-dryer', 'input-hgl', 'input-mutasi-hgl'];
      const results = await Promise.all(collections.map(async (collection) => {
        const pages = await Promise.all(names.map((name) => db.collection(collection).where('namaMitra', '==', name).limit(200).get()));
        return pages.flatMap((page) => page.docs.map((doc): Record<string, unknown> => ({ id: doc.id, ...doc.data() })));
      }));
      const [po, ...reports] = results;
      const orders = po.map((order) => ({
        ...order,
        reports: Object.fromEntries(collections.slice(1).map((collection, index) => [
          collection,
          reports[index].filter((row) => row.noPo === order.noPo),
        ])),
      }));
      res.set('Cache-Control', 'no-store').json({ linked: true, orders });
    } catch {
      res.sendStatus(503);
    }
  });
  router.get('/', async (req, res) => {
    const actor: Profile = res.locals.actor;
    try {
      const result = await db.runTransaction(async (tx) => {
        const site = String(req.query.site || '');
        if (actor.role === 'gudang' || (actor.role === 'admin' && sites.some((s) => s.id === site && s.kind === 'warehouse'))) {
          await assigned(tx, actor, site, true);
          return {
            shipments: (await tx.get(rows.where('warehouse', '==', site))).docs.map((d) => d.data()),
          };
        }
        if (actor.role !== 'pimpinan') await assigned(tx, actor, site);
        const list = (await tx.get(orders.where('site', '==', site))).docs.map((d) => d.data());
        const selected = list.find((o) => o.id === req.query.order) ?? list[0];
        const entries = selected
          ? (await tx.get(rows.where('order', '==', selected.id))).docs.map((d) => d.data())
          : [];
        return {
          list,
          selected: selected?.id ?? '',
          entries,
          destinations: (await tx.get(dest)).docs.map((d) => d.data()),
        };
      });
      res.json(result);
    } catch (e) {
      res.sendStatus(e instanceof Invalid ? 403 : 503);
    }
  });
  router.get('/requests',async(req,res)=>{
    const actor:Profile=res.locals.actor;
    try {
      const snap=await requests.get();
      const list=snap.docs.map(d=>({id:d.id,...d.data()}));
      if(actor.role==='admin')return void res.json(list);
      if(actor.role!=='maklon')return void res.sendStatus(403);
      const assignedSites=(await db.collection('map-assignments').where('uid','==',actor.uid).get()).docs.map(d=>d.id);
      res.json(list.filter(r=>assignedSites.includes(String((r as {site?:string}).site))));
    }catch{res.sendStatus(503)}
  });
  router.post('/', async (req, res) => {
    const actor: Profile = res.locals.actor;
    const b = req.body ?? {};
    try {
      const result = await db.runTransaction(async (tx) => {
        if (b.action === 'request-delete') {
          check(actor.role === 'maklon' || actor.role === 'admin');
          check(typeof b.order === 'string' && /^[0-9a-f]{64}$/.test(b.order));
          const order=(await tx.get(orders.doc(b.order))).data() as Order;
          check(order && !order.closed);
          await assigned(tx,actor,order.site);
          const entries=(await tx.get(rows.where('order','==',order.id))).docs.map(d=>d.data() as Entry);
          const target=b.id?entries.find(e=>e.id===b.id):undefined;
          check(!b.id || target);
          if(!target && entries.length===0){
            tx.delete(orders.doc(order.id));
            tx.create(db.collection('map-audit').doc(),{actor:actor.uid,action:'delete-empty-po',order:order.id,at:FieldValue.serverTimestamp()});
            return {deleted:true};
          }
          check(!b.id || target?.accepted===undefined,'Penerimaan terkunci hanya dapat dikoreksi admin.');
          const request=requests.doc();
          tx.create(request,{order:order.id,entry:b.id??null,site:order.site,requester:actor.uid,reason:str(b.reason),status:'pending',at:FieldValue.serverTimestamp()});
          return {requested:true};
        }
        if(b.action==='decide-delete'){
          check(actor.role==='admin');
          const request=requests.doc(str(b.request));
          const record=(await tx.get(request)).data();
          check(record?.status==='pending');
          const orderRef=orders.doc(record.order);
          const order=(await tx.get(orderRef)).data() as Order;
          check(order&&!order.closed);
          const entries=(await tx.get(rows.where('order','==',order.id))).docs.map(d=>d.data() as Entry);
          const old=record.entry?entries.find(e=>e.id===record.entry):undefined;
          check(!record.entry||old);
          check(typeof b.approve==='boolean');
          if(b.approve){
            if(old){
              check(old.accepted===undefined);
              const next=entries.filter(e=>e.id!==old.id);
              const stock=balance(next);
              check(stock.gkp>=0&&stock.gkg>=0&&stock.hgl>=0&&stock.received<=order.totalGkp,'Penghapusan akan menyebabkan saldo negatif.');
              tx.delete(rows.doc(old.id));
            }else{
              for(const entry of entries)check(entry.accepted===undefined,'PO memiliki penerimaan gudang yang terkunci.');
              for(const entry of entries)tx.delete(rows.doc(entry.id));
              tx.delete(orderRef);
            }
            if(old)tx.update(orderRef,{revision:order.revision+1});
          }
          tx.update(request,{status:b.approve?'approved':'rejected',admin:actor.uid,decidedAt:FieldValue.serverTimestamp()});
          tx.create(db.collection('map-audit').doc(),{actor:actor.uid,action:'decide-delete',request:request.id,approve:b.approve,at:FieldValue.serverTimestamp()});
          return {decided:true};
        }
        const audit = (detail: object) =>
          tx.create(db.collection('map-audit').doc(), {
            actor: actor.uid,
            action: b.action,
            at: FieldValue.serverTimestamp(),
            ...detail,
          });
        if (b.action === 'destination') {
          check(
            actor.role === 'admin' &&
              sites.some((s) => s.id === b.site && s.kind === 'warehouse') &&
              typeof b.open === 'boolean',
          );
          const value = { site: b.site, open: b.open, limit: amount(b.limit, true, true) };
          tx.set(dest.doc(b.site), value);
          audit(value);
          return {};
        }
        if (b.action === 'create') {
          await assigned(tx, actor, b.site);
          const noPo = str(b.noPo);
          const id = createHash('sha256').update(noPo.toUpperCase()).digest('hex');
          const order: Order = {
            site: b.site,
            id,
            noPo,
            totalGkp: amount(b.totalGkp),
            tanggalPo: date(b.tanggalPo),
            tahapKe: amount(b.tahapKe, true),
            revision: 0,
            closed: false,
          };
          check(!(await tx.get(orders.doc(id))).exists, 'Nomor PO sudah terdaftar.');
          tx.create(orders.doc(id), { ...order, creator: actor.uid });
          audit(order);
          return { id };
        }
        check(typeof b.order === 'string' && /^[0-9a-f]{64}$/.test(b.order));
        const ref = orders.doc(b.order);
        const order = (await tx.get(ref)).data() as Order;
        check(order);
        const receipt = b.action === 'receive';
        if (!receipt) await assigned(tx, actor, order.site);
        const entries = (await tx.get(rows.where('order', '==', order.id))).docs.map(
          (d) => d.data() as Entry,
        );
        const old = entries.find((r) => r.id === b.id);
        if (receipt) {
          check(old?.kind==='kirim' && old.warehouse);
          await assigned(tx, actor, old.warehouse, true);
        } else check(order.revision === b.revision, 'Data telah berubah. Muat ulang sebelum menyimpan.');
        const revision = order.revision + 1;
        if(b.action==='admin-correct'){
          check(actor.role==='admin'&&typeof b.id==='string');
          check(old?.kind==='kirim'&&old.accepted!==undefined&&order.closed===false);
          const accepted=amount(b.accepted,true,true);
          check(accepted<=old.qty.sak);
          const replacement={...old,accepted,reason:accepted<old.qty.sak?str(b.reason):'',returned:accepted===old.qty.sak?false:old.returned};
          const stock=balance([...entries.filter(e=>e.id!==old.id),replacement]);
          check(stock.hgl>=0,'Koreksi menyebabkan stok negatif.');
          tx.set(rows.doc(old.id),{...replacement,updatedAt:FieldValue.serverTimestamp(),modifiedBy:actor.uid});
          tx.update(ref,{revision});
          audit({order:order.id,before:old,after:replacement,reason:str(b.reason)});
          return {};
        }
        if (b.action === 'reopen') {
          check(actor.role === 'admin' && order.closed);
          audit({ order: order.id, reason: str(b.reason) });
          tx.update(ref, { closed: false, revision });
          return {};
        }
        check(!order.closed, 'PO telah selesai.');
        if (b.action === 'finish') {
          const a = balance(entries);
          check(
            a.received === order.totalGkp &&
              a.hgl === 0 &&
              a.gkp === 0 &&
              a.gkg === 0 &&
              !a.pending &&
              !a.returnedDue &&
              a.accepted === a.output.beras,
            'PO belum seimbang. Periksa target, stok, pengiriman dan tolakan.',
          );
          tx.update(ref, { closed: true, revision });
          audit({ order: order.id });
          return {};
        }
        let entry: Entry;
        if (receipt || b.action === 'return') {
          check(old?.kind === 'kirim');
          if (receipt) {
            check(old.accepted === undefined, 'Penerimaan sudah terkunci.');
            const accepted = amount(b.accepted, true, true);
            check(accepted <= old.qty.sak);
            entry = { ...old, accepted, reason: accepted < old.qty.sak ? str(b.reason) : '' };
          } else {
            check(old.accepted !== undefined && old.accepted < old.qty.sak && !old.returned);
            entry = { ...old, returned: true, returnDate: today() };
          }
        } else {
          check(b.action === 'save' && (!b.id || old));
          entry = parseEntry(b, old?.id ?? rows.doc().id);
          check(!old || old.kind === entry.kind);
          if (entry.kind === 'kirim' && old) {
            check(
              old.accepted === undefined && b.warehouse === old.warehouse,
              'Tujuan atau konfirmasi sudah terkunci.',
            );
            entry.date = old.date;
            entry.warehouse = old.warehouse;
          } else if (entry.kind === 'kirim') {
            check(sites.some((s) => s.kind === 'warehouse' && s.id === b.warehouse));
            const target = (await tx.get(dest.doc(b.warehouse))).data();
            check(target?.open, 'Gudang belum dibuka.');
            entry.warehouse = b.warehouse;
            entry.date = today();
            const counter = db
              .collection('map-quota')
              .doc([order.site, b.warehouse, entry.date].join('_'));
            const used = (await tx.get(counter)).get('used') ?? 0;
            check(!target.limit || used < target.limit, 'Kuota mobil mitra hari ini habis.');
            tx.set(counter, { used: used + 1 });
          }
        }
        entry.sequence = old?.sequence ?? revision;
        if (b.action === 'return') entry.returnSequence = revision;
        const updated = [...entries.filter((r) => r.id !== entry.id), entry];
        const a = balance(updated);
        check(a.received <= order.totalGkp, 'Penerimaan melebihi target PO.');
        check(a.gkp >= 0 && a.gkg >= 0 && a.hgl >= 0, 'Stok GKP, GKG atau HGL tidak cukup.');
        tx.set(
          rows.doc(entry.id),
          {
            ...entry,
            order: order.id,
            noPo: order.noPo,
            site: order.site,
            modifiedBy: actor.uid,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
        tx.update(ref, { revision });
        audit({ order: order.id, before: old ?? null, after: entry });
        return {};
      });
      res.json(result);
    } catch (e) {
      if (e instanceof Invalid) res.status(422).json({ message: e.message });
      else res.sendStatus(503);
    }
  });
  return router;
}
