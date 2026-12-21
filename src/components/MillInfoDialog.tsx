import React from 'react';
import { Crosshair, Lock, MapPin, Unlock, X } from 'lucide-react';
import type { KonaweBuildingLandmark } from '../data/konaweLandmarks';
import sites from '../data/sites.json';

interface MillInfoDialogProps {
  landmark: KonaweBuildingLandmark | null;
  isLocked: boolean;
  onClose: () => void;
  onFocusLocation: (landmark: KonaweBuildingLandmark) => void;
  onToggleLock?: (label: string) => void;
  canOpenReports?: boolean;
}

function getMillScaleDescription(label: string): string {
  const upper = label.trim().toUpperCase();
  if (upper.startsWith('PT.')) {
    return 'Penggilingan padi skala industri (Rice Milling Unit) untuk pengolahan gabah menjadi beras mutu komersial, pengeringan, pengemasan, serta penyaluran stok pangan di Kabupaten Konawe.';
  }
  if (upper.startsWith('CV.')) {
    return 'Unit penggilingan dan pengolahan padi (Rice Milling Unit) yang menangani penggilingan gabah petani, penyosohan beras, dan distribusi pasokan pangan tingkat kabupaten.';
  }
  if (upper.startsWith('UD.') || upper.startsWith('UD ')) {
    return 'Usaha penggilingan padi (Rice Milling Unit) yang melayani penggilingan gabah hasil panen petani lokal menjadi beras siap konsumsi dan pasokan mitra pangan daerah.';
  }
  return 'Penggilingan padi (Rice Milling Unit) untuk proses pengeringan, pengupasan sekam, dan penyosohan gabah petani menjadi beras siap konsumsi serta cadangan pangan lokal.';
}

export const MillInfoDialog: React.FC<MillInfoDialogProps> = ({
  landmark,
  isLocked,
  onClose,
  onFocusLocation,
  onToggleLock,
  canOpenReports = false,
}) => {
  if (!landmark) return null;
  const site = sites.find((item) => item.kind === 'mill' && item.label === landmark.label);

  return (
    <aside
      role="dialog"
      aria-labelledby="mill-info-title"
      className="pointer-events-auto fixed top-4 right-4 z-[520] flex w-[min(368px,92vw)] flex-col rounded-2xl border-2 border-slate-900 bg-[#fffdf7] shadow-[4px_4px_0_#0f172a] transition-opacity duration-200"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b-2 border-slate-200 px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
            <span>Penggilingan Padi</span>
            <span aria-hidden="true">·</span>
            <span>Kabupaten Konawe</span>
          </div>
          <h2
            id="mill-info-title"
            className="mt-0.5 text-base font-extrabold leading-snug text-slate-900"
          >
            {landmark.label}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-xl border-2 border-slate-900 bg-slate-100 p-1.5 text-slate-800 transition-colors hover:bg-rose-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          aria-label="Tutup informasi penggilingan"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="space-y-4 px-4 py-4 text-sm text-slate-800">
        <div>
          <h3 className="text-xs font-extrabold tracking-wide text-slate-500">
            Nama Penggilingan
          </h3>
          <p className="mt-1 font-bold text-slate-900">{landmark.label}</p>
        </div>

        <div className="border-t border-slate-200 pt-3">
          <h3 className="text-xs font-extrabold tracking-wide text-slate-500">
            Fungsi
          </h3>
          <p className="mt-1 text-[13px] leading-relaxed text-slate-700">
            {getMillScaleDescription(landmark.label)}
          </p>
        </div>

        <div className="border-t border-slate-200 pt-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold tracking-wide text-slate-500">
              Lokasi Sekarang
            </h3>
            <span className="text-xs font-bold text-slate-700">
              {isLocked ? 'Posisi Terkunci' : 'Dapat Digeser'}
            </span>
          </div>

          <div className="mt-1.5 flex items-start gap-2 text-[13px] text-slate-800">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-mono text-xs font-bold tabular-nums text-slate-900">
                {landmark.lat.toFixed(6)}, {landmark.lon.toFixed(6)}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Kabupaten Konawe, Sulawesi Tenggara
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center gap-2 border-t-2 border-slate-200 bg-amber-50/50 px-4 py-3 rounded-b-2xl">
        {canOpenReports && site && <a href={'/dashboard/maklon?site=' + encodeURIComponent(site.id)} className="rounded-xl border-2 border-slate-900 bg-white px-3 py-2 text-xs font-extrabold hover:bg-amber-200">Laporan</a>}
        <button
          type="button"
          onClick={() => onFocusLocation(landmark)}
          className="flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-slate-900 bg-amber-300 px-3 py-2 text-xs font-extrabold text-slate-950 transition-colors hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <Crosshair className="h-3.5 w-3.5 shrink-0" />
          <span>Fokus Lokasi</span>
        </button>
        {onToggleLock && <button
          type="button"
          onClick={() => onToggleLock(landmark.label)}
          className={`flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-slate-900 px-3 py-2 text-xs font-extrabold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
            isLocked
              ? 'bg-emerald-300 text-slate-950 hover:bg-emerald-200'
              : 'bg-white text-slate-900 hover:bg-slate-100'
          }`}
        >
          {isLocked ? (
            <>
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>Terkunci</span>
            </>
          ) : (
            <>
              <Unlock className="h-3.5 w-3.5 shrink-0" />
              <span>Kunci Titik</span>
            </>
          )}
        </button>}
      </div>
    </aside>
  );
};
