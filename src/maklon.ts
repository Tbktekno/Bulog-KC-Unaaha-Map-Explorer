export const modules = {
  gkp: 'Penerimaan GKP',
  dryer: 'Dryer',
  hgl: 'Hasil giling',
  kirim: 'Mutasi HGL',
  samping: 'Mutasi bekatul',
};
export type Kind = keyof typeof modules;
export const products = ['beras', 'bekatul', 'menir', 'broken', 'rijek'] as const;
export const quantities = {
  gkp: { kuantum: 'GKP diterima' },
  dryer: { kuantum: 'GKP diproses', hasil: 'GKG dihasilkan' },
  hgl: {
    kuantumGkg: 'GKG digiling',
    beras: 'Beras medium',
    bekatul: 'Bekatul',
    menir: 'Menir',
    broken: 'Broken',
    rijek: 'Rijek',
  },
  kirim: { sak: 'Jumlah sak' },
  samping: { kuantum: 'Bekatul' },
};
export const descriptions = {
  gkp: { mitra: 'Mitra pengambilan', plat: 'Nomor kendaraan' },
  dryer: {},
  hgl: {},
  kirim: { plat: 'Nomor kendaraan', sopir: 'Sopir' },
  samping: { pengeluaran: 'Tujuan pengeluaran', ket: 'Keterangan' },
};
export type Order = {
  id: string;
  site: string;
  noPo: string;
  totalGkp: number;
  tanggalPo: string;
  tahapKe: number;
  revision: number;
  closed: boolean;
};
export type Entry = {
  id: string;
  kind: Kind;
  date: string;
  qty: Record<string, number>;
  info: Record<string, string>;
  warehouse?: string;
  accepted?: number;
  reason?: string;
  returned?: boolean;
  sequence?: number;
  returnSequence?: number;
  returnDate?: string;
};
export type Destination = { site: string; open: boolean; limit: number };
export const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Makassar' }).format(new Date());
export const kg = (grams: number) => (grams / 1000).toLocaleString('id-ID') + ' kg';
export const yieldPct = (value: number, total: number) =>
  total ? ((value / total) * 100).toFixed(2) + ' %' : '0 %';
export function balance(entries: Entry[]) {
  let received = 0,
    gkp = 0,
    gkg = 0,
    hgl = 0,
    pending = 0,
    returnedDue = 0,
    accepted = 0;
  const output = { beras: 0, bekatul: 0, menir: 0, broken: 0, rijek: 0 };
  for (const row of entries) {
    const q = row.qty;
    switch (row.kind) {
      case 'gkp':
        received += q.kuantum;
        gkp += q.kuantum;
        break;
      case 'dryer':
        gkp -= q.kuantum;
        gkg += q.hasil;
        break;
      case 'hgl':
        gkg -= q.kuantumGkg;
        hgl += q.beras;
        for (const key of products) output[key] += q[key];
        break;
      case 'kirim': {
        const sent = q.sak * 50000;
        hgl -= sent;
        if (row.accepted === undefined) pending += sent;
        else {
          accepted += row.accepted * 50000;
          const rejected = sent - row.accepted * 50000;
          if (row.returned) hgl += rejected;
          else returnedDue += rejected;
        }
        break;
      }
    }
  }
  return { received, gkp, gkg, hgl, pending, accepted, returnedDue, output };
}
