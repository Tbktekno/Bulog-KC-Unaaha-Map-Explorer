// Adapted from Tbktekno/Laporan-maklon, LaporanPage.jsx (dac7c4a).
import sites from './data/sites.json';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
const isCompleted = (po) => po?.status === 'selesai' || po?.selesai === true || po?.completed === true;

const exportFileName = (po) => {
  const mitra = po?.namaMitra || 'Mitra';
  const tahap = po?.tahapKe ? `Tahap ke ${po.tahapKe}` : 'Tahap ke -';
  const base = `Laporan Harian ( ${mitra} ${tahap} )`;
  return isCompleted(po) ? `${base} selesai` : base;
};
const columnsByModule = {
  gkp: [
    { key: 'tanggal', title: 'Tanggal' },
    { key: 'kuantum', title: 'Kuantum', render: (v) => `${v} Kg` },
  ],
  dryer: [
    { key: 'tanggal', title: 'Tanggal' },
    { key: 'kuantum', title: 'Kuantum', render: (v) => `${v} Kg` },
  ],
  hgl: [
    { key: 'tanggal', title: 'Tanggal' },
    {
      key: 'kuantumGkg',
      title: 'Kuantum GKG',
      render: (v) => `${Number(v).toLocaleString('id-ID')} Kg`,
    },
    { key: 'beras', title: 'Beras Medium', render: (v) => `${Number(v).toLocaleString('id-ID')} Kg` },
    { key: 'bekatul', title: 'Bekatul', render: (v) => `${Number(v).toLocaleString('id-ID')} Kg` },
    { key: 'broken', title: 'Broken', render: (v) => `${Number(v).toLocaleString('id-ID')} Kg` },
    { key: 'menir', title: 'Menir', render: (v) => `${Number(v).toLocaleString('id-ID')} Kg` },
    { key: 'rijek', title: 'Rijek', render: (v) => `${Number(v).toLocaleString('id-ID')} Kg` },
  ],
  'mutasi-hgl': [
    { key: 'tanggal', title: 'Tanggal' },
    { key: 'kuantum', title: 'Kuantum', render: (v) => `${v} Kg` },
    { key: 'gudang', title: 'Gudang' },
    { key: 'plat', title: 'Plat' },
    { key: 'sopir', title: 'Sopir' },
  ],
  'mutasi-bekatul': [
    { key: 'tanggal', title: 'Tanggal' },
    { key: 'bekatul', title: 'Bekatul', render: (v) => `${v} Kg` },
    { key: 'pengeluaran', title: 'Pengeluaran' },
    { key: 'ket', title: 'Ket' },
  ],
};

export function exportReport(order, entries) {
  const po = {
    ...order,
    totalGkp: order.totalGkp / 1000,
    namaMitra: sites.find((s) => s.id === order.site).label,
    selesai: order.closed,
  };
  const select = (kind) =>
    entries
      .filter((e) => e.kind === kind)
      .map((e) => ({
        ...e.info,
        noPo: po.noPo,
        sequence: e.sequence ?? 0,
        tanggal: e.date,
        ...Object.fromEntries(Object.entries(e.qty).map(([k, v]) => [k, v / 1000])),
      }))
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  const gkp = select('gkp'),
    dryer = select('dryer'),
    hgl = select('hgl');
  const mutasiBekatul = select('samping').map((r) => ({ ...r, bekatul: r.kuantum }));
  const shipments = entries.filter((e) => e.kind === 'kirim');
  const mutasiHgl = shipments.map((e) => ({
    ...e.info,
    noPo: po.noPo,
    sequence: e.sequence ?? 0,
    tanggal: e.date,
    kuantum: e.qty.sak * 50,
    gudang: sites.find((s) => s.id === e.warehouse)?.label,
  }));
  const returns = shipments
    .filter((e) => e.returned)
    .map((e) => ({
      sequence: e.returnSequence ?? 0,
      tanggal: e.returnDate || e.date,
      type: 'masuk',
      masuk: (e.qty.sak - e.accepted) * 50,
      keluar: 0,
      plat: e.info.plat,
      gudang: 'Retur tolakan',
    }));
  const byPo = (list, po) => list.filter((r) => r.noPo === po);
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFontSize(16);
  doc.text('LAPORAN HARIAN', pageWidth / 2, 15, { align: 'center' });
  doc.setFontSize(10);
  doc.text(`No PO: ${po.noPo}`, 14, 24);
  doc.text(`Kuantum PO: ${po.totalGkp} Kg`, 14, 30);
  doc.text(`Nama Mitra: ${po.namaMitra}`, pageWidth - 14, 24, { align: 'right' });
  doc.text(`Tanggal PO: ${po.tanggalPo}`, pageWidth - 14, 30, { align: 'right' });

  const plainCols = (cols) => cols.map((c) => ({ title: c.title, key: c.key }));

  const addTable = (title, cols, rows, startY, narrow = false) => {
    if (startY > 250) {
      doc.addPage();
      startY = 18;
    }
    doc.setFontSize(11);
    doc.text(title, 14, startY);
    const tableTop = startY + 3;
    autoTable(doc, {
      startY: tableTop,
      theme: 'grid',
      tableWidth: narrow ? 'wrap' : undefined,
      head: [cols.map((c) => c.title)],
      body: rows.map((r) =>
        cols.map((c) => {
          const v = r[c.key];
          if (v === null || v === undefined || v === '') return '-';
          if (typeof v === 'string' && v.includes('Kg')) return v;
          const n = Number(v);
          if (!isNaN(n)) return n.toLocaleString('id-ID');
          return v;
        }),
      ),
      styles: { fontSize: 8, lineColor: [203, 213, 225], lineWidth: 0.1 },
      headStyles: { fillColor: [16, 185, 129], textColor: 255 },
    });
    const finalY = doc.lastAutoTable?.finalY || tableTop;
    const width = narrow ? doc.lastAutoTable?.table?.width || 60 : doc.internal.pageSize.getWidth() - 26;
    doc.setDrawColor(16, 185, 129);
    doc.setLineWidth(0.3);
    if (finalY > tableTop) doc.roundedRect(13, tableTop - 1, width, finalY - tableTop + 2, 2, 2);
    return finalY + 8;
  };

  let y = 40;
  const gkpList = byPo(gkp, po.noPo);
  const dryerList = byPo(dryer, po.noPo);
  const gkpDryerEntries = [
    ...gkpList.map((r) => ({
      sequence: r.sequence,
      tanggal: r.tanggal,
      type: 'gkp',
      q: Number(r.kuantum) || 0,
      plat: r.plat || '',
      mitra: r.mitra || '-',
    })),
    ...dryerList.map((r) => ({
      sequence: r.sequence,
      tanggal: r.tanggal,
      type: 'dryer',
      q: Number(r.kuantum) || 0,
      plat: '',
      mitra: r.mitra || '-',
    })),
  ].sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)) || a.sequence - b.sequence);
  let runningPdf = 0;
  const gkpDryerRows = gkpDryerEntries.map((e) => {
    const g = e.type === 'gkp' ? e.q : 0;
    const dr = e.type === 'dryer' ? e.q : 0;
    const plats = e.type === 'gkp' ? (e.plat ? [e.plat] : []) : [];
    runningPdf += g - dr;
    return {
      tanggal: e.tanggal,
      mitra: e.mitra || '-',
      plat: plats.join(', ') || (e.type === 'gkp' ? e.plat || '-' : '-'),
      gkp: g ? `${g.toLocaleString('id-ID')} Kg` : '-',
      pengeluaran: dr ? `${dr.toLocaleString('id-ID')} Kg` : '-',
      sisa: `${runningPdf.toLocaleString('id-ID')} Kg`,
    };
  });
  y = addTable(
    '1. Dokumen Pemasukan GKP',
    [
      { title: 'Tanggal', key: 'tanggal' },
      { title: 'Mitra', key: 'mitra' },
      { title: 'NO Plat', key: 'plat' },
      { title: 'GKP', key: 'gkp' },
      { title: 'Pengeluaran GKP untuk Dryer', key: 'pengeluaran' },
      { title: 'Sisa Stok GKP Belum di keringkan', key: 'sisa' },
    ],
    gkpDryerRows,
    y,
  );
  const hglMasukList = byPo(hgl, po.noPo);
  const hglKeluarList = byPo(mutasiHgl, po.noPo);
  const hglEntries = [
    ...returns,
    ...hglMasukList.map((r) => ({
      sequence: r.sequence,
      tanggal: r.tanggal,
      type: 'masuk',
      masuk: Number(r.beras) || 0,
      keluar: 0,
      plat: '',
      gudang: '',
    })),
    ...hglKeluarList.map((r) => ({
      sequence: r.sequence,
      tanggal: r.tanggal,
      type: 'keluar',
      masuk: 0,
      keluar: Number(r.kuantum) || 0,
      plat: r.plat || r.Plat || '',
      gudang: r.gudang || r.Gudang || '',
      sopir: r.sopir || r.Sopir || r.supir || '',
    })),
  ].sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)) || a.sequence - b.sequence);
  let hglRunning = 0;
  const hglMutasiRows = hglEntries.map((e) => {
    hglRunning += e.masuk - e.keluar;
    return {
      tanggal: e.tanggal,
      masuk: e.masuk ? `${e.masuk.toLocaleString('id-ID')} Kg` : '-',
      keluar: e.keluar ? `${e.keluar.toLocaleString('id-ID')} Kg` : '-',
      saldo: `${hglRunning.toLocaleString('id-ID')} Kg`,
      plat: e.plat || '-',
      gudang: e.gudang || '-',
      sopir: e.sopir || '-',
    };
  });
  y = addTable('2. Dokumen Pemasukan HGL', plainCols(columnsByModule.hgl), byPo(hgl, po.noPo), y);

  const gkpSumR = byPo(gkp, po.noPo).reduce((s, r) => s + (Number(r.kuantum) || 0), 0);
  const berasR = byPo(hgl, po.noPo).reduce((s, r) => s + (Number(r.beras) || 0), 0);
  const bekatulR = byPo(hgl, po.noPo).reduce((s, r) => s + (Number(r.bekatul) || 0), 0);
  const menirR = byPo(hgl, po.noPo).reduce((s, r) => s + (Number(r.menir) || 0), 0);
  const brokenR = byPo(hgl, po.noPo).reduce((s, r) => s + (Number(r.broken) || 0), 0);
  const rijekR = byPo(hgl, po.noPo).reduce((s, r) => s + (Number(r.rijek) || 0), 0);
  const pctR = (v) => (gkpSumR ? ((v / gkpSumR) * 100).toFixed(2) + ' %' : '0 %');
  const rendemenRows = [
    { komoditi: 'GKP', kuantum: `${gkpSumR.toLocaleString('id-ID')} Kg`, rendemen: '-' },
    { komoditi: 'HGL', kuantum: `${berasR.toLocaleString('id-ID')} Kg`, rendemen: pctR(berasR) },
    { komoditi: 'Bekatul', kuantum: `${bekatulR.toLocaleString('id-ID')} Kg`, rendemen: pctR(bekatulR) },
    { komoditi: 'Menir', kuantum: `${menirR.toLocaleString('id-ID')} Kg`, rendemen: pctR(menirR) },
    { komoditi: 'Broken', kuantum: `${brokenR.toLocaleString('id-ID')} Kg`, rendemen: pctR(brokenR) },
    { komoditi: 'Rijek', kuantum: `${rijekR.toLocaleString('id-ID')} Kg`, rendemen: pctR(rijekR) },
  ];
  y = addTable(
    'Rendemen',
    [
      { title: 'Komoditi', key: 'komoditi' },
      { title: 'Kuantum', key: 'kuantum' },
      { title: '% Rendemen', key: 'rendemen' },
    ],
    rendemenRows,
    y,
    true,
  );

  y = addTable(
    '3. Mutasi Beras Medium / HGL',
    [
      { title: 'Tanggal', key: 'tanggal' },
      { title: 'Masuk', key: 'masuk' },
      { title: 'Keluar', key: 'keluar' },
      { title: 'Saldo', key: 'saldo' },
      { title: 'Plat Nomor', key: 'plat' },
      { title: 'Gudang', key: 'gudang' },
      { title: 'Sopir', key: 'sopir' },
    ],
    hglMutasiRows,
    y,
  );
  y = addTable(
    '4. Mutasi Bekatul',
    plainCols(columnsByModule['mutasi-bekatul']),
    byPo(mutasiBekatul, po.noPo),
    y,
  );

  doc.save(`${exportFileName(po)}.pdf`);
}
