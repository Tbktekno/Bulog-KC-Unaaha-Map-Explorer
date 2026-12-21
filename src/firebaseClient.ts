import { initializeApp } from 'firebase/app';
import {
  browserSessionPersistence,
  connectAuthEmulator,
  initializeAuth,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';

const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const local = projectId === 'demo-unaaha' && import.meta.env.DEV;
const config = {
  projectId,
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
export const auth =
  projectId && config.apiKey
    ? initializeAuth(initializeApp(config), {
        persistence: browserSessionPersistence,
      })
    : null;
if (auth && local) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });

export async function login(email: string, password: string) {
  if (!auth) throw new Error('Firebase belum dikonfigurasi.');
  await signInWithEmailAndPassword(auth, email.trim(), password);
}
export async function logout() {
  if (auth) await signOut(auth);
  location.replace('/login');
}
export async function internal(path: string, options: RequestInit = {}) {
  const token = await auth?.currentUser?.getIdToken();
  if (!token) throw new Error('Silakan masuk kembali.');
  const res = await fetch('/api/' + path, {
    ...options,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
  });
  if (res.status === 422) throw new Error((await res.json()).message);
  if (!res.ok)
    throw Object.assign(
      new Error(
        res.status === 403
          ? 'Akun tidak aktif atau belum mendapat akses.'
          : res.status === 401
            ? 'Sesi berakhir. Silakan masuk kembali.'
            : res.status === 409
              ? 'Email sudah terdaftar atau penugasan sudah berubah. Muat ulang data.'
              : res.status === 400
                ? 'Periksa kembali data yang dimasukkan.'
                : 'Layanan sementara tidak tersedia.',
      ),
      { status: res.status },
    );
  return res;
}
