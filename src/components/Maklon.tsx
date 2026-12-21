import { useState, useEffect, useRef, type FormEvent } from 'react';
import { internal } from '../firebaseClient';
import type { Session } from '../access';
import sites from '../data/sites.json';
import {
  balance,
  modules,
  kg,
  yieldPct,
  products,
  quantities,
  descriptions,
  today,
  type Destination,
  type Kind,
  type Entry,
  type Order,
} from '../maklon';

const input = 'block w-full rounded-xl border-2 border-slate-900 bg-white p-2 mt-1';
const button =
  'rounded-xl border-2 border-slate-900 bg-amber-300 px-3 py-2 font-bold shadow-[2px_2px_0_#0f172a] hover:bg-amber-200 cursor-pointer disabled:opacity-50';
const card = 'rounded-2xl border-2 border-slate-900 bg-[#fffdf7] p-4 shadow-[3px_3px_0_#0f172a]';
const grid = 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end';
const name = (id?: string) => sites.find((s) => s.id === id)?.label;
type Shipment = Entry & { order: string; site: string; noPo: string };
type Data = {
  list?: Order[];
  selected?: string;
  entries?: Entry[];
  destinations?: Destination[];
  shipments?: Shipment[];
};
type LegacyOrder = { id: string; noPo: string; tanggalPo?: string; totalGkp?: string; selesai?: boolean; reports: Record<string, Array<Record<string, unknown>>> };
function Receipt({
  item,
  submit,
}: {
  item: Shipment;
  submit?: (e: FormEvent<HTMLFormElement>) => void;
}) {
  const rejected = item.qty.sak - (item.accepted ?? item.qty.sak);
  return (
    <>
      <p>
        {item.qty.sak} sak · {kg(item.qty.sak * 50000)} · {name(item.warehouse)}
      </p>
      {item.accepted === undefined ? (
        <>
          <p className="text-amber-800">Menunggu pemeriksaan</p>
          {submit && (
            <form className={grid} onSubmit={submit}>
              <label>
                Sak diterima
                <input
                  required
                  name="accepted"
                  type="number"
                  min="0"
                  max={item.qty.sak}
                  className={input}
                />
              </label>
              <label>
                Alasan jika ada tolakan
                <input className={input} name="reason" />
              </label>
              <button className={button}>Konfirmasi dan kunci</button>
            </form>
          )}
        </>
      ) : (
        <p className="font-bold text-teal-900">
          Diterima {item.accepted} sak · Ditolak {rejected} sak{' '}
          {rejected > 0 &&
            ' · ' + item.reason + (item.returned ? ' · Sudah kembali' : ' · Menunggu kembali')}
        </p>
      )}
    </>
  );
}

export default function Maklon({ session, mode, initialKind = 'gkp' }: { session: Session; mode?: 'warehouse'; initialKind?: Kind }) {
  const store = session.role === 'gudang' || mode === 'warehouse',
    admin = session.role === 'admin',
    readOnly = session.role === 'pimpinan';
  const choices = sites.filter(
    (s) =>
      s.kind === (store ? 'warehouse' : 'mill') && (admin || readOnly || session.sites.includes(s.id)),
  );
  const warehouses = sites.filter((s) => s.kind === 'warehouse');
  const requestedSite = new URLSearchParams(location.search).get('site');
  const [site, setSite] = useState(choices.some((s) => s.id === requestedSite) ? requestedSite! : choices[0]?.id ?? '');
  const [legacy, setLegacy] = useState<{ linked: boolean; orders: LegacyOrder[] } | null>(null);
  const [legacyError, setLegacyError] = useState('');
  const [warehouse, setWarehouse] = useState(warehouses[0].id);
  const [data, setData] = useState<Data>({});
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<Kind>(initialKind);
  const [edit, setEdit] = useState<Entry>();
  const [formKey, setFormKey] = useState(0);
  const [requests,setRequests]=useState<Array<{id:string;order:string;entry:string|null;site:string;reason:string;status:string}>>([]);
  async function refreshRequests(){
    try {setRequests(await (await internal('maklon/requests')).json())}catch{setRequests([])}
  }
  useEffect(()=>{void refreshRequests()},[site]);
  async function deletion(entry?:string){
    const reason=prompt('Alasan penghapusan');
    if(!reason)return;
    await load(order?.id,{action:'request-delete',id:entry,reason});
    await refreshRequests();
  }
  const section = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const { list = [], entries = [], destinations = [], shipments = [] } = data;
  const order = list.find((o) => o.id === data.selected);
  const canWrite = !order?.closed && !readOnly;
  const destination = destinations.find((d) => d.site === warehouse);
  const a = balance(entries);
  async function load(id = '', payload?: object) {
    setBusy(true);
    setError('');
    try {
      if (payload) {
        const saved = await (
          await internal('maklon', {
            method: 'POST',
            body: JSON.stringify({ order: order?.id, revision: order?.revision, ...payload }),
          })
        ).json();
        if (saved.id) id = saved.id;
        if(saved.deleted)id='';
      }
      setData(await (await internal('maklon?site=' + site + '&order=' + id)).json());
      setAdding(false);
      setEdit(undefined);
      setFormKey((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat data.');
      if (!payload) setData({});
      section.current?.scrollTo(0, 0);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (site) void load();
  }, [site]);
  useEffect(() => {
    if (!site || store) return;
    let active = true;
    setLegacy(null);
    setLegacyError('');
    internal('maklon/legacy?site=' + encodeURIComponent(site))
      .then((response) => response.json())
      .then((value) => { if (active) setLegacy(value); })
      .catch((error) => { if (active) setLegacyError(error instanceof Error ? error.message : 'Arsip gagal dimuat.'); });
    return () => { active = false; };
  }, [site, store]);
  function submit(action: string, extra: object = {}) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (
        (action === 'receive' || (kind === 'kirim' && action === 'save')) &&
        !confirm('Simpan transaksi ini? Periksa jumlah dan tujuan terlebih dahulu.')
      )
        return;
      const fields = Object.fromEntries(new FormData(e.currentTarget));
      void load(order?.id, { ...fields, action, ...extra });
    };
  }
  if (!site)
    return <p className="m-5 font-bold">Belum ada lokasi yang ditugaskan. Hubungi admin kantor.</p>;
  return (
    <div ref={section} className="h-full overflow-auto bg-sky-100 p-4 text-sm lg:p-6">
      <fieldset disabled={busy} className="mx-auto max-w-6xl min-w-0 space-y-5 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-black">{store ? 'Penerimaan HGL' : 'Laporan Maklon'}</h1>
          <button className={button} onClick={() => load(order?.id)}>
            {busy ? 'Memuat…' : 'Muat ulang'}
          </button>
        </div>
        {error && (
          <p role="alert" className="rounded-xl border-2 bg-rose-100 p-3 font-bold">
            {error}
          </p>
        )}
        <div className={card + ' ' + grid}>
          <label>
            {store ? 'Gudang' : 'Penggilingan'}
            <select
              className={input}
              value={site}
              onChange={(e) => {
                setData({});
                setSite(e.target.value);
              }}
            >
              {choices.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          {!store && (
            <>
              <label>
                Nomor PO
                <select className={input} value={order?.id ?? ''} onChange={(e) => load(e.target.value)}>
                  {!list.length && <option>Belum ada PO</option>}
                  {list.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.noPo} · {o.closed ? 'Selesai' : 'Aktif'}
                    </option>
                  ))}
                </select>
              </label>
              {!readOnly && (
                <button className={button} onClick={() => setAdding(!adding)}>
                  {adding ? 'Batal' : '+ Tambah PO'}
                </button>
              )}
            </>
          )}
        </div>
        {!store && <details className={card}>
          <summary className="cursor-pointer font-black">Arsip Laporan Maklon lama · hanya baca</summary>
          {legacyError && <p role="alert" className="mt-3 text-rose-700">{legacyError}</p>}
          {!legacy && !legacyError && <p className="mt-3">Memuat arsip…</p>}
          {legacy && !legacy.linked && <p className="mt-3">Penggilingan ini belum dipasangkan dengan nama mitra pada aplikasi laporan lama.</p>}
          {legacy?.linked && <div className="mt-3 space-y-3">
            {!legacy.orders.length && <p>Belum ada PO pada arsip lama.</p>}
            {legacy.orders.map((item) => <details key={item.id} className="rounded-xl border border-slate-400 bg-white p-3">
              <summary className="cursor-pointer font-bold">PO {item.noPo} · {item.tanggalPo || 'Tanggal tidak tersedia'} · {item.selesai ? 'Selesai' : 'Aktif'}</summary>
              <p className="mt-2">Target GKP: {item.totalGkp || '—'} kg</p>
              {Object.entries(item.reports).map(([collection, records]) => <div key={collection} className="mt-2">
                <strong>{collection.replace('input-', '').toUpperCase()}: {records.length}</strong>
                {records.map((record) => <p key={String(record.id)} className="border-b border-slate-200 py-1 text-xs">
                  {String(record.tanggal || 'Tanpa tanggal')} · {String(record.kuantum || record.beras || '—')} kg
                  {record.gudang ? ' · ' + String(record.gudang) : ''}
                </p>)}
              </div>)}
            </details>)}
          </div>}
        </details>}
        {admin && (
          <details className={card}>
            <summary className="cursor-pointer font-bold">Pengaturan penerimaan gudang</summary>
            <form
              className={grid + ' mt-4'}
              key={warehouse + formKey}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void load(order?.id, {
                  action: 'destination',
                  site: warehouse,
                  open: f.has('open'),
                  limit: f.get('limit'),
                });
              }}
            >
              <label>
                Gudang
                <select
                  className={input}
                  value={warehouse}
                  onChange={(e) => setWarehouse(e.target.value)}
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.label} · {destinations.find((d) => d.site === w.id)?.open ? 'Buka' : 'Tutup'}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Mobil / mitra / hari (0 tanpa batas)
                <input
                  required
                  name="limit"
                  type="number"
                  min="0"
                  defaultValue={destination?.limit ?? 0}
                  className={input}
                />
              </label>
              <label className="p-2">
                <input type="checkbox" name="open" defaultChecked={destination?.open} /> Buka penerimaan
              </label>
              <button className={button}>Simpan pengaturan</button>
            </form>
          </details>
        )}
        {admin&&requests.filter(r=>r.status==='pending').map(r=><section key={r.id} className={card}>
        <h3 className="font-black">Permohonan hapus · {name(r.site)}</h3>
        <p>{r.reason} · {r.entry?'Transaksi':'PO'}</p>
        {[true,false].map(approve=><button key={String(approve)} className={button+' mr-3 mt-2'} onClick={async()=>{
          if(!confirm((approve?'Setujui':'Tolak')+' permohonan ini?'))return;
          try{await internal('maklon',{method:'POST',body:JSON.stringify({action:'decide-delete',request:r.id,approve})});await refreshRequests();await load(order?.id)}catch(e){setError(e instanceof Error?e.message:'Gagal memproses')}
        }}>{approve?'Setujui':'Tolak'}</button>)}
      </section>)}
      {store && !shipments.length && !busy && <p>Belum ada pengiriman.</p>}
        {shipments
          .sort((a, b) => b.date.localeCompare(a.date))
          .map((s) => (
            <section key={s.id} className={card}>
              <h2 className="font-black">
                {name(s.site)} · {s.noPo} · {s.date}
              </h2>
              <p>
                {s.info.plat} · {s.info.sopir}
              </p>
              <Receipt item={s} submit={submit('receive', { order: s.order, id: s.id })} />
            </section>
          ))}
        {adding && (
          <form className={card + ' ' + grid} onSubmit={submit('create', { site })}>
            <label>
              Nomor PO
              <input name="noPo" required className={input} />
            </label>
            <label>
              Tanggal PO
              <input name="tanggalPo" required type="date" defaultValue={today()} className={input} />
            </label>
            <label>
              Tahap ke
              <input name="tahapKe" required type="number" min="1" defaultValue="1" className={input} />
            </label>
            <label>
              Total GKP (kg)
              <input name="totalGkp" required type="number" step="0.001" min="0.001" className={input} />
            </label>
            <button className={button}>Simpan PO</button>
          </form>
        )}
        {order && !adding && (
          <>
            <section className={card}>
              <button
                className={button + ' float-right'}
                onClick={async () => {
                  try {
                    (await import('../exportMaklon.js')).exportReport(order, entries);
                  } catch {
                    setError('PDF gagal dibuat. Muat ulang dan coba lagi.');
                  }
                }}
              >
                Unduh PDF
              </button>
              <h2 className="font-black text-lg">
                {order.noPo} · Tahap {order.tahapKe} · {order.tanggalPo}
              </h2>
              <p className="mb-4">
                Penerimaan {kg(a.received)} dari {kg(order.totalGkp)} · Sisa target{' '}
                {kg(order.totalGkp - a.received)}
              </p>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                {Object.entries({
                  'Stok GKP': a.gkp,
                  'Stok GKG': a.gkg,
                  'Stok HGL': a.hgl,
                  'Dalam pengiriman': a.pending,
                  'Diterima gudang': a.accepted,
                  'Tolakan belum kembali': a.returnedDue,
                }).map(([label, v]) => (
                  <div key={label} className="rounded-xl border-2 bg-sky-100 p-3">
                    {label}
                    <strong className="block text-lg">{kg(v)}</strong>
                  </div>
                ))}
              </div>
              <h3 className="mt-4 font-black">Rendemen dari GKP diterima</h3>
              <div className="flex flex-wrap gap-3">
                {products.map((k) => (
                  <div className="capitalize" key={k}>
                    {k} · {kg(a.output[k])} <b>{yieldPct(a.output[k], a.received)}</b>
                  </div>
                ))}
              </div>
            </section>
            {canWrite && (
              <form
                ref={form}
                key={formKey + kind + (edit?.id ?? '')}
                className={card + ' ' + grid}
                onSubmit={submit('save', { kind, id: edit?.id })}
              >
                <label>
                  Jenis transaksi
                  <select
                    className={input}
                    disabled={!!edit}
                    value={kind}
                    onChange={(e) => setKind(e.target.value as Kind)}
                  >
                    {Object.entries(modules).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Tanggal
                  <input
                    required
                    type="date"
                    readOnly={kind === 'kirim'}
                    name="date"
                    className={input}
                    defaultValue={edit?.date ?? today()}
                  />
                </label>
                {Object.entries(quantities[kind]).map(([k, v]) => {
                  const optional = kind === 'hgl' && !['kuantumGkg', 'beras'].includes(k);
                  return (
                    <label key={k}>
                      {v} {k === 'sak' ? '(50 kg/sak)' : '(kg)'}
                      <input
                        className={input}
                        name={k}
                        type="number"
                        step={k === 'sak' ? 1 : 0.001}
                        min={optional ? 0 : k === 'sak' ? 1 : 0.001}
                        required={!optional}
                        defaultValue={edit ? edit.qty[k] / (k === 'sak' ? 1 : 1000) : undefined}
                      />
                    </label>
                  );
                })}
                {Object.entries(descriptions[kind]).map(([k, v]) => (
                  <label key={k}>
                    {v}
                    <input
                      className={input}
                      name={k}
                      required={kind === 'kirim'}
                      defaultValue={edit?.info[k]}
                    />
                  </label>
                ))}
                {kind === 'kirim' && (
                  <label>
                    Gudang tujuan
                    <select name="warehouse" className={input} required defaultValue={edit?.warehouse}>
                      <option value="">
                        {destinations.some((d) => d.open) ? 'Pilih gudang' : 'Tidak ada gudang terbuka'}
                      </option>
                      {destinations
                        .filter((d) => (edit ? d.site === edit.warehouse : d.open))
                        .map((d) => (
                          <option key={d.site} value={d.site}>
                            {name(d.site)}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <button className={button}>{edit ? 'Simpan perubahan' : 'Simpan transaksi'}</button>
                {edit && (
                  <button type="button" onClick={() => setEdit(undefined)}>
                    Batal
                  </button>
                )}
              </form>
            )}
            <section className={card}>
              <h2 className="font-black text-lg">Riwayat transaksi</h2>
              {!entries.length && <p>Belum ada transaksi.</p>}
              {entries
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((e) => (
                  <div className="border-b py-3 space-y-2" key={e.id}>
                    <strong>
                      {e.date} · {modules[e.kind]}
                    </strong>
                    <p>{Object.values(e.info).filter(Boolean).join(' · ')}</p>
                    {e.kind === 'kirim' ? (
                      <>
                        <Receipt item={e as Shipment} />
                        {canWrite && e.accepted === undefined && (
                          <button
                            className="underline font-bold"
                            onClick={() => {
                              setKind(e.kind);
                              setEdit(e);
                              form.current?.scrollIntoView();
                            }}
                          >
                            Edit pengiriman
                          </button>
                        )}
                        {canWrite &&
                          e.accepted !== undefined &&
                          e.accepted < e.qty.sak &&
                          !e.returned && (
                            <button
                              className={button}
                              onClick={() =>
                                confirm(
                                  'Seluruh sak yang ditolak sudah kembali dan beratnya sudah dikoreksi menjadi 50 kg per sak?',
                                ) && load(order.id, { action: 'return', id: e.id })
                              }
                            >
                              Konfirmasi pengembalian
                            </button>
                          )}
                      </>
                    ) : (
                      <>
                        <p>
                          {Object.entries(quantities[e.kind])
                            .map(([k, v]) => v + ' ' + kg(e.qty[k]))
                            .join(' · ')}
                        </p>
                        {canWrite&&e.accepted===undefined&&<button className="font-bold underline mr-3" onClick={()=>void deletion(e.id)}>Ajukan hapus</button>}
                  {canWrite && (
                          <button
                            className="font-bold underline"
                            onClick={() => {
                              setKind(e.kind);
                              setEdit(e);
                              form.current?.scrollIntoView();
                            }}
                          >
                            Edit
                          </button>
                        )}
                      </>
                    )}
                  </div>
                ))}
            </section>
            {canWrite && (
              <button
                className={button}
                onClick={() =>
                  confirm('Selesaikan PO dan kunci seluruh transaksi?') &&
                  load(order.id, { action: 'finish' })
                }
              >
                Selesaikan PO
              </button>
            )}
            {canWrite&&<button className={button+' mr-3'} onClick={()=>void deletion()}>Ajukan hapus PO</button>}
      {admin && order.closed && (
              <button
                className={button}
                onClick={() => {
                  const reason = prompt('Alasan membuka kembali PO');
                  if (reason) void load(order.id, { action: 'reopen', reason });
                }}
              >
                Buka kembali PO
              </button>
            )}
          </>
        )}
      </fieldset>
    </div>
  );
}
