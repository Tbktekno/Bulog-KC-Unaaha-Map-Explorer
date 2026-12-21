import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import sites from '../data/sites.json';
import { roles, type Directory } from '../access';

const field = 'rounded-xl border-2 bg-white p-2 text-sm min-w-0';
const action =
  field +
  ' cursor-pointer bg-amber-300! font-bold shadow-[2px_2px_0_#0f172a] hover:bg-amber-200! disabled:opacity-50';
export function StaffPanel({ close, initialTab = 'assignments' }: { close: () => void; initialTab?: 'assignments' | 'users' }) {
  const [directory, setDirectory] = useState<Directory>({ users: [], assignments: [] });
  const [site, setSite] = useState(sites[0].id);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(true);
  const [adding, setAdding] = useState(initialTab === 'users');
  const selected = sites.find((s) => s.id === site)!;
  const role = selected.kind === 'mill' ? 'maklon' : 'gudang';
  const assigned = directory.assignments.find((a) => a.site === site)?.uid || '';
  const person = directory.users.find((u) => u.uid === assigned);
  async function refresh() {
    const { internal } = await import('../firebaseClient');
    setDirectory(await (await internal('staff')).json());
  }
  useEffect(() => {
    refresh()
      .catch((e) => setMessage(e.message))
      .finally(() => setBusy(false));
  }, []);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-black">Petugas dan penugasan</h2>
        <button className={action} onClick={close} aria-label="Tutup">
          <X size={18} />
        </button>
      </div>
      <div className="my-4 flex gap-3">
        {['Atur lokasi', 'Tambah akun'].map((label, i) => (
          <button
            key={label}
            disabled={busy}
            aria-pressed={adding === !!i}
            className={adding === !!i ? action : field}
            onClick={() => {
              setAdding(!!i);
              setMessage('');
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <form
        key={adding ? 'new' : site + assigned}
        className="grid gap-3 rounded-2xl border-2 bg-sky-100 p-4 text-sm font-bold"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = e.currentTarget;
          const data = Object.fromEntries(new FormData(form));
          if (
            !adding &&
            assigned &&
            !confirm(
              'Ubah penugasan ' + selected.label + '? Akses petugas lama ke lokasi ini akan dicabut.',
            )
          )
            return;
          setMessage('');
          setBusy(true);
          try {
            const { internal } = await import('../firebaseClient');
            await internal(adding ? 'staff' : 'assignments/' + site, {
              method: adding ? 'POST' : 'PUT',
              body: JSON.stringify(adding ? data : { uid: data.uid, previous: assigned }),
            });
            form.reset();
            setMessage(adding ? 'Akun berhasil dibuat.' : 'Penugasan disimpan.');
            await refresh();
          } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Penyimpanan gagal');
          } finally {
            setBusy(false);
          }
        }}
      >
        {adding ? (
          <>
            <label className="grid gap-1">
              Nama lengkap
              <input className={field} required name="name" maxLength={100} />
            </label>
            <label className="grid gap-1">
              Email
              <input className={field} required name="email" type="email" />
            </label>
            <label className="grid gap-1">
              Kata sandi awal (minimal 10 karakter)
              <input
                className={field}
                required
                autoComplete="new-password"
                type="password"
                name="password"
                minLength={10}
              />
            </label>
            <label className="grid gap-1">
              Peran
              <select className={field} name="role">
                {(['maklon', 'gudang', 'pimpinan'] as const).map((r) => (
                  <option key={r} value={r}>
                    {roles[r]}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <>
            <label className="grid gap-1">
              Lokasi penugasan
              <select
                className={field}
                value={site}
                disabled={busy}
                onChange={(e) => {
                  setSite(e.target.value);
                  setMessage('');
                }}
              >
                {sites
                  .filter((s) => s.kind !== 'office')
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
              </select>
            </label>
            <p>Petugas saat ini · {person?.name || 'Belum ditugaskan'}</p>
            <label className="grid gap-1">
              {roles[role]}
              <select className={field} name="uid" defaultValue={assigned}>
                <option value="">Tanpa petugas</option>
                {directory.users
                  .filter((u) => u.role === role)
                  .map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.name}
                    </option>
                  ))}
              </select>
            </label>
          </>
        )}
        <button className={action} disabled={busy}>
          {busy ? 'Memuat…' : adding ? 'Buat akun' : 'Simpan penugasan'}
        </button>
      </form>
      <p role="status" className="my-3 text-sm font-bold">
        {message}
      </p>
      <h3 className="font-black">Daftar petugas ({directory.users.length})</h3>
      <ul className="divide-y divide-slate-300 text-sm">
        {directory.users.map((u) => (
          <li className="py-2" key={u.uid}>
            <strong>{u.name}</strong> · {roles[u.role]}
            <p className="text-xs">
              {directory.assignments
                .filter((a) => a.uid === u.uid)
                .map((a) => sites.find((s) => s.id === a.site)?.label)
                .join(' · ')}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
