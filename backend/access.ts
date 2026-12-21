import { maklon } from './maklon';
import 'dotenv/config';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { HttpsProxyAgent } from 'https-proxy-agent';
import type { Express, RequestHandler } from 'express';
import { roles, type Profile } from '../src/access';
import sites from '../src/data/sites.json' with { type: 'json' };

const projectId = process.env.VITE_FIREBASE_PROJECT_ID;
const emulator = !!process.env.FIREBASE_AUTH_EMULATOR_HOST || !!process.env.FIRESTORE_EMULATOR_HOST;
if (
  emulator &&
  (process.env.NODE_ENV === 'production' ||
    projectId !== 'demo-unaaha' ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
    process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8181')
) {
  throw new Error('Gunakan kedua emulator lokal dengan proyek demo-unaaha khusus pengujian.');
}

export function installAccess(app: Express) {
  if (!projectId) {
    const unavailable: RequestHandler = (_, res) => {
      res.sendStatus(503);
    };
    app.use(['/api/session', '/api/staff', '/api/assignments', '/api/maklon'], unavailable);
    return unavailable;
  }
  const secret = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  let credential;
  if (secret && !emulator) {
    try {
      const parsed = JSON.parse(secret);
      if (parsed.type !== 'service_account' || !parsed.client_email || !parsed.private_key || parsed.project_id !== projectId) {
        throw new Error('invalid');
      }
      credential = cert(parsed);
    } catch {
      throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON tidak valid atau project_id berbeda.');
    }
  }
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const firebase = initializeApp({
    projectId,
    ...(credential ? { credential } : {}),
    ...(proxy && !emulator ? { httpAgent: new HttpsProxyAgent(proxy) } : {}),
  });
  // Separate records from the legacy application's users and operational reports.
  const db = getFirestore(firebase);
  const staff = db.collection('map-staff');
  const assignments = db.collection('map-assignments');
  const events = db.collection('map-audit');
  const auth = getAuth(firebase);
  const profile = (doc: FirebaseFirestore.DocumentSnapshot): Profile | null => {
    const data = doc.data();
    if (
      !data ||
      data.active !== true ||
      typeof data.role !== 'string' ||
      !Object.hasOwn(roles, data.role)
    )
      return null;
    return {
      uid: doc.id,
      role: data.role as Profile['role'],
      name: String(data.name || roles[data.role as keyof typeof roles]),
    };
  };
  const authorize =
    (adminOnly: boolean): RequestHandler =>
    async (req, res, next) => {
      res.set('Cache-Control', 'no-store');
      const token = req.header('authorization')?.match(/^Bearer (\S+)$/)?.[1];
      if (!token) return void res.sendStatus(401);
      if (!auth) return void res.sendStatus(503);
      let uid: string;
      try {
        uid = (await auth.verifyIdToken(token, true)).uid;
      } catch {
        return void res.sendStatus(401);
      }
      try {
        const staffDoc = await staff.doc(uid).get();
        let actor = profile(staffDoc);
        // Existing office admins retain access through their Firebase Auth UID.
        // No other legacy role is trusted for the new operational permissions.
        if (!staffDoc.exists) {
          const legacy = (await db.collection('users').doc(uid).get()).data();
          if (legacy?.role === 'admin' && legacy.active !== false)
            actor = { uid, role: 'admin', name: String(legacy.name || roles.admin) };
        }
        if (!actor || (adminOnly && actor.role !== 'admin')) return void res.sendStatus(403);
        res.locals.actor = actor;
        next();
      } catch {
        res.sendStatus(503);
      }
    };
  const admin = authorize(true);
  app.use('/api/maklon', authorize(false), maklon(db));
  app.get('/api/session', authorize(false), async (_, res) => {
    try {
      const actor: Profile = res.locals.actor;
      const mine = await assignments.where('uid', '==', actor.uid).get();
      res.json({ ...actor, sites: mine.docs.map((d) => d.id) });
    } catch {
      res.sendStatus(503);
    }
  });
  app.get('/api/overview', authorize(false), async (_, res) => {
    try {
      const actor: Profile = res.locals.actor;
      const links = actor.role === 'admin' || actor.role === 'pimpinan'
        ? null
        : await assignments.where('uid', '==', actor.uid).get();
      const visible = links ? new Set(links.docs.map((doc) => doc.id)) : null;
      const [orderSnap, entrySnap, destinationSnap, requestSnap] = await Promise.all([
        db.collection('map-orders').get(),
        db.collection('map-entries').get(),
        db.collection('map-destinations').get(),
        actor.role === 'admin' ? db.collection('map-delete-requests').where('status', '==', 'pending').get() : Promise.resolve(null),
      ]);
      const orders = orderSnap.docs.filter((doc) => !visible || visible.has(String(doc.get('site'))));
      const entries = entrySnap.docs.filter((doc) => {
        if (!visible) return true;
        return actor.role === 'gudang'
          ? visible.has(String(doc.get('warehouse')))
          : visible.has(String(doc.get('site')));
      });
      const destinations = destinationSnap.docs.filter((doc) => actor.role !== 'gudang' || !visible || visible.has(doc.id));
      const pending = entries.filter((doc) => doc.get('kind') === 'kirim' && doc.get('accepted') === undefined).length;
      const rejected = entries.filter((doc) => doc.get('kind') === 'kirim' && typeof doc.get('accepted') === 'number' && doc.get('accepted') < doc.get('qty.sak')).length;
      const alerts = entries.filter((doc) => doc.get('kind') === 'kirim' &&
        (doc.get('accepted') === undefined || (typeof doc.get('accepted') === 'number' && doc.get('accepted') < doc.get('qty.sak'))))
        .slice(0, 30).map((doc) => ({
          id: doc.id,
          site: doc.get('site'),
          warehouse: doc.get('warehouse'),
          noPo: doc.get('noPo'),
          date: doc.get('date'),
          status: doc.get('accepted') === undefined ? 'Menunggu penerimaan' : 'Ada tolakan',
        }));
      res.set('Cache-Control', 'no-store').json({
        mills: sites.filter((site) => site.kind === 'mill' && (!visible || visible.has(site.id))).length,
        warehouses: sites.filter((site) => site.kind === 'warehouse' && (!visible || visible.has(site.id))).length,
        openWarehouses: destinations.filter((doc) => doc.get('open') === true).length,
        activeOrders: actor.role === 'gudang' ? null : orders.filter((doc) => doc.get('closed') !== true).length,
        pendingShipments: pending,
        rejectedShipments: rejected,
        pendingRequests: requestSnap?.size ?? 0,
        alerts,
      });
    } catch {
      res.sendStatus(503);
    }
  });
  app.get('/api/staff', admin, async (_, res) => {
    try {
      const [users, links] = await Promise.all([staff.get(), assignments.get()]);
      res.json({
        users: users.docs.map(profile).filter(Boolean),
        assignments: links.docs.map((d) => ({ site: d.id, uid: d.get('uid') })),
      });
    } catch {
      res.sendStatus(503);
    }
  });
  app.post('/api/staff', admin, async (req, res) => {
    const { email, password, name, role } = req.body || {};
    if (
      ![email, password, name].every((v) => typeof v === 'string' && v.trim()) ||
      password.length < 10 ||
      !['maklon', 'gudang', 'pimpinan'].includes(role)
    )
      return void res.sendStatus(400);
    try {
      const user = await auth.createUser({ email: email.trim(), password, displayName: name.trim() });
      const batch = db.batch();
      batch.create(staff.doc(user.uid), { name: name.trim(), role, active: true });
      batch.create(events.doc(), {
        action: 'create',
        uid: user.uid,
        role,
        actor: res.locals.actor.uid,
        at: FieldValue.serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (error) {
        await auth.deleteUser(user.uid);
        throw error;
      }
      res.sendStatus(201);
    } catch (error) {
      res.sendStatus(
        error instanceof Error && 'code' in error && error.code === 'auth/email-already-exists'
          ? 409
          : 400,
      );
    }
  });
  app.put('/api/assignments/:site', admin, async (req, res) => {
    const site = sites.find((s) => s.id === req.params.site);
    const { uid, previous } = req.body || {};
    if (
      !site ||
      site.kind === 'office' ||
      typeof uid !== 'string' ||
      uid.includes('/') ||
      typeof previous !== 'string'
    )
      return void res.sendStatus(400);
    try {
      const result = await db.runTransaction(async (tx) => {
        const ref = assignments.doc(site.id);
        const current = (await tx.get(ref)).data()?.uid || '';
        if (current !== previous) return 409;
        if (uid) {
          const person = profile(await tx.get(staff.doc(uid)));
          if (person?.role !== (site.kind === 'mill' ? 'maklon' : 'gudang')) return 400;
          tx.set(ref, { uid });
        } else tx.delete(ref);
        tx.create(events.doc(), {
          action: 'assign',
          actor: res.locals.actor.uid,
          site: site.id,
          previous,
          uid,
          at: FieldValue.serverTimestamp(),
        });
        return 204;
      });
      res.sendStatus(result);
    } catch {
      res.sendStatus(503);
    }
  });
  return admin;
}
