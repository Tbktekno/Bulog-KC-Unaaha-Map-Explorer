import { roles, type Session } from '../access';
import sites from '../data/sites.json';
import { StaffPanel } from './StaffPanel';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  ClipboardList,
  Users,
  PanelLeftOpen,
  PanelLeftClose,
  Warehouse,
  Wheat,
  Building2,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Map,
  MapPin,
  Maximize2,
  Minimize2,
  Search,
  User,
  X,
} from 'lucide-react';
import type { KonaweBuildingLandmark } from '../data/konaweLandmarks';
import landscape from '../assets/unaaha.svg?inline';

const logo = '/assets/aistudio/Logo_Bulog_29a69ae8.png';
const panel = 'rounded-2xl border-2 border-slate-900 bg-[#fffdf7] shadow-[4px_4px_0_#0f172a]';
const button =
  'inline-flex items-center justify-center gap-2 rounded-xl border-2 border-slate-900 px-3 py-2 text-sm font-extrabold shadow-[2px_2px_0_#0f172a] cursor-pointer hover:bg-amber-200 active:translate-y-px';
const field =
  'flex items-center gap-3 rounded-xl border-2 border-slate-900 bg-white px-3 focus-within:ring-4 focus-within:ring-sky-200';
export function StaffLogin({ children }: { children: (user: Session) => ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  const [configured, setConfigured] = useState(true);
  useEffect(() => {
    let stopped = false;
    let unsubscribe: (() => void) | undefined;
    import('../firebaseClient')
      .then(({ auth, internal }) => {
        if (stopped) return;
        if (!auth) {
          setConfigured(false);
          setError('Firebase belum dikonfigurasi. Hubungi admin kantor.');
          setBusy(false);
          return;
        }
        unsubscribe = auth.onAuthStateChanged(async (user) => {
          if (!user) {
            setSession(null);
            setBusy(false);
            return;
          }
          try {
            const current: Session = await (await internal('session')).json();
            if (stopped || auth.currentUser !== user) return;
            if (location.pathname.startsWith('/login')) history.replaceState(null, '', '/dashboard');
            setSession(current);
          } catch (e) {
            if (!stopped) {
              setError(e instanceof Error ? e.message : 'Akses gagal');
              await auth.signOut();
            }
          } finally {
            if (!stopped) setBusy(false);
          }
        });
      })
      .catch(() => {
        setBusy(false);
        setError('Gagal memuat layanan login. Muat ulang halaman.');
      });
    return () => {
      stopped = true;
      unsubscribe?.();
    };
  }, []);
  useEffect(() => {
    if (!session) return;
    let live = true;
    const refresh = async () => {
      const { internal, logout } = await import('../firebaseClient');
      try {
        const next: Session = await (await internal('session')).json();
        if (live && JSON.stringify(next) !== JSON.stringify(session)) setSession(next);
      } catch (e) {
        if (live && e instanceof Error && 'status' in e && (e.status === 401 || e.status === 403))
          await logout();
      }
    };
    window.addEventListener('focus', refresh);
    return () => {
      live = false;
      window.removeEventListener('focus', refresh);
    };
  }, [session]);
  if (session) return children(session);
  return (
    <main
      className="grid h-dvh place-items-center overflow-auto bg-[#bce8ff] p-5"
      style={{
        backgroundImage: 'radial-gradient(#83c9ed 1px, transparent 1px)',
        backgroundSize: '18px 18px',
      }}
    >
      <div
        className={
          panel + ' grid grid-cols-1 w-full max-w-[990px] overflow-hidden md:grid-cols-[1.15fr_1fr]'
        }
      >
        <section className="relative hidden overflow-hidden border-r-2 bg-[#80d5ff] md:block">
          <img src={landscape} className="absolute inset-0 h-full w-full object-fill" alt="" />
          <div className="relative p-9">
            <span className={button + ' bg-amber-300 pointer-events-none'}>
              <MapPin size={17} /> Sulawesi Tenggara
            </span>
            <h1 className="mt-4 text-[clamp(33px,3.7vw,46px)] font-black leading-[1.04] tracking-tight">
              Peta Operasional
              <br />
              KC Unaaha
            </h1>
          </div>
        </section>
        <form
          className="space-y-5 p-6 lg:p-11"
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || !configured) return;
            const data = new FormData(event.currentTarget);
            setBusy(true);
            setError('');
            try {
              const { login } = await import('../firebaseClient');
              await login(String(data.get('user')), String(data.get('password')));
            } catch (e) {
              setBusy(false);
              setError(
                e instanceof Error && 'code' in e && e.code === 'auth/network-request-failed'
                  ? 'Koneksi gagal. Periksa jaringan Anda.'
                  : 'Email atau kata sandi salah, atau akses dibatasi.',
              );
            }
          }}
        >
          <img src={logo} alt="BULOG" width="125" />
          <div>
            <h2 className="text-3xl font-black tracking-tight">Selamat datang</h2>
            <p className="mt-1 text-sm text-slate-600">Masuk ke dashboard BULOG KC Unaaha.</p>
          </div>
          <div>
            <label htmlFor="user" className="mb-2 block text-sm font-bold">
              Email
            </label>
            <div className={field}>
              <User size={18} />
              <input
                id="user"
                type="email"
                name="user"
                required
                autoComplete="username"
                placeholder="Email"
                className="min-w-0 flex-1 py-3 outline-none"
              />
            </div>
          </div>
          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-bold">
              Kata sandi
            </label>
            <div className={field}>
              <KeyRound size={18} />
              <input
                id="password"
                name="password"
                required
                autoComplete="current-password"
                type={visible ? 'text' : 'password'}
                placeholder="Kata sandi"
                className="min-w-0 flex-1 py-3 outline-none"
              />
              <button
                type="button"
                aria-label={visible ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </div>
          {error && (
            <p role="alert" className="text-sm font-bold text-red-700">
              Email atau kata sandi salah.
            </p>
          )}
          <button
            disabled={busy || !configured}
            className={button + ' w-full bg-amber-300 py-3 disabled:opacity-60'}
          >
            {busy ? 'Memeriksa akses…' : 'Masuk'} <ArrowRight size={19} />
          </button>
          <a href="/" className="block text-center text-sm font-bold text-sky-800 underline">
            Buka peta publik
          </a>
        </form>
      </div>
    </main>
  );
}

const categories = { warehouse: 'Gudang', bulog: 'Gudang', office: 'Kantor', mill: 'Penggilingan' };
const Maklon = lazy(() => import('./Maklon'));
export function DashboardLayout({
  locations,
  focus,
  session,
  children,
}: {
  children: ReactNode;
  locations: KonaweBuildingLandmark[];
  focus: (item: KonaweBuildingLandmark) => void;
  session: Session;
}) {
  const [reports, setReports] = useState(location.pathname === '/dashboard/maklon');
  function switchPage(open: boolean) {
    setMobileOpen(false);
    setReports(open);
    history.replaceState(null, '', open ? '/dashboard/maklon' : '/dashboard');
  }
  const adminPanel = useRef<HTMLDialogElement>(null);
  const [managing, setManaging] = useState(false);
  const directory = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const assigned = sites.filter((s) => session.sites.includes(s.id)).map((s) => s.label);
  const [mine, setMine] = useState(false);
  const results = locations
    .filter((item) => !mine || assigned.includes(item.label))
    .filter((item) =>
      (categories[item.buildingType] + ' ' + item.label)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    );
  const [compact, setCompact] = useState(() => sessionStorage.getItem('unaaha.sidebar') === 'compact');
  const [mobileOpen, setMobileOpen] = useState(false);
  const wide = !compact || mobileOpen;
  const toggleLabel = wide ? 'Ciutkan sidebar' : 'Perluas sidebar';

  // Map-area fullscreen: native Fullscreen API with a CSS fallback for
  // browsers or iframes where the API is unavailable or blocked.
  const mapStage = useRef<HTMLDivElement>(null);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [pseudoFullscreen, setPseudoFullscreen] = useState(false);
  const fullscreen = nativeFullscreen || pseudoFullscreen;
  const fullscreenLabel = fullscreen ? 'Keluar layar penuh' : 'Tampilkan peta layar penuh';

  useEffect(() => {
    const syncFullscreen = () => {
      setNativeFullscreen(document.fullscreenElement === mapStage.current);
      // Both map renderers listen for viewport changes.
      window.dispatchEvent(new Event('resize'));
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    window.dispatchEvent(new Event('resize'));
    if (!pseudoFullscreen) return;
    const exitOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPseudoFullscreen(false);
    };
    window.addEventListener('keydown', exitOnEscape);
    return () => window.removeEventListener('keydown', exitOnEscape);
  }, [pseudoFullscreen]);

  const toggleFullscreen = useCallback(async () => {
    const stage = mapStage.current;
    if (!stage) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => setPseudoFullscreen(false));
      return;
    }
    if (pseudoFullscreen) {
      setPseudoFullscreen(false);
      return;
    }
    if (document.fullscreenEnabled && typeof stage.requestFullscreen === 'function') {
      try {
        await stage.requestFullscreen();
        return;
      } catch {
        // Fall through to the CSS fullscreen fallback (e.g. sandboxed iframe).
      }
    }
    setPseudoFullscreen(true);
  }, [pseudoFullscreen]);

  useLayoutEffect(() => {
    sessionStorage.setItem('unaaha.sidebar', compact ? 'compact' : 'full');
    // Both map renderers listen for viewport changes.
    window.dispatchEvent(new Event('resize'));
  }, [compact]);

  function browse(category = '', assignedOnly = false) {
    setMine(assignedOnly);
    setQuery(category);
    setMobileOpen(false);
    directory.current?.showModal();
  }

  const links = [
    { label: 'Lokasi', icon: MapPin, category: '' },
    { label: 'Gudang', icon: Warehouse, category: 'Gudang' },
    { label: 'Penggilingan', icon: Wheat, category: 'Penggilingan' },
    { label: 'Kantor', icon: Building2, category: 'Kantor' },
  ];
  const row = button + ' w-full min-h-11 ' + (wide ? 'justify-start! gap-3!' : 'px-0!');
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-4 border-b-2 bg-[#fffdf7] px-4 py-3">
        <button
          className={button + ' md:hidden'}
          aria-label="Buka menu"
          aria-expanded={mobileOpen}
          aria-controls="sidebar"
          onClick={() => setMobileOpen(true)}
        >
          <PanelLeftOpen size={19} />
        </button>
        <img src={logo} alt="BULOG" className="w-20 sm:w-24" />
        <div className="border-l-2 pl-4 text-sm font-black">
          KC Unaaha<div className="text-xs font-bold text-slate-600">Dashboard</div>
        </div>
        <div className="ml-auto flex items-center gap-2 text-sm font-bold">
          <button
            type="button"
            title={fullscreenLabel}
            aria-label={fullscreenLabel}
            aria-pressed={fullscreen}
            className={button + ' bg-white'}
            onClick={() => void toggleFullscreen()}
          >
            {fullscreen ? <Minimize2 size={19} /> : <Maximize2 size={19} />}
            <span className="hidden sm:inline">Layar penuh</span>
          </button>
          <User className="size-9 rounded-full border-2 bg-sky-200 p-1.5" />
          <span className="hidden sm:inline">
            {session.name}
            <small className="block text-slate-600">{roles[session.role]}</small>
          </span>
        </div>
      </header>
      <div
        className="relative flex min-h-0 flex-1"
        onKeyDown={(e) => {
          if (e.key === 'Escape') setMobileOpen(false);
        }}
      >
        {mobileOpen && (
          <button
            aria-label="Tutup menu"
            className="absolute inset-0 z-10 bg-slate-900/40 md:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}
        <aside
          id="sidebar"
          className={
            'z-20 shrink-0 flex-col gap-5 overflow-y-auto border-r-2 bg-[#fffdf7] p-3 ' +
            (mobileOpen ? 'absolute inset-y-0 left-0 flex md:static ' : 'hidden md:flex ') +
            (wide ? 'w-56' : 'w-[74px]')
          }
        >
          <div className="flex items-center justify-center">
            {wide && (
              <span className="mr-auto pl-1 text-xs font-black tracking-widest text-slate-600">
                NAVIGASI
              </span>
            )}
            <button
              title={toggleLabel}
              aria-label={toggleLabel}
              aria-expanded={wide}
              aria-controls="map-links"
              className={button + ' bg-white'}
              onClick={() => (mobileOpen ? setMobileOpen(false) : setCompact(!compact))}
            >
              {wide ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}
            </button>
          </div>
          <nav id="map-links" aria-label="Navigasi peta" className="space-y-3">
            <a
              href="/dashboard"
              onClick={(e) => {
                e.preventDefault();
                switchPage(false);
              }}
              title="Peta"
              aria-label="Peta"
              aria-current={reports ? undefined : 'page'}
              className={row + (reports ? ' bg-white' : ' bg-amber-300')}
            >
              <Map size={19} />
              {wide && 'Peta'}
            </a>
            <button
              title="Maklon"
              aria-label="Maklon"
              aria-current={reports ? 'page' : undefined}
              className={row + (reports ? ' bg-amber-300' : ' bg-white')}
              onClick={() => switchPage(true)}
            >
              <ClipboardList size={19} />
              {wide && (session.role === 'gudang' ? 'Penerimaan' : 'Maklon')}
            </button>
            {session.role === 'admin' && (
              <button
                title="Petugas dan penugasan"
                aria-label="Petugas dan penugasan"
                className={row + ' bg-emerald-200'}
                onClick={() => {
                  setMobileOpen(false);
                  setManaging(true);
                  adminPanel.current?.showModal();
                }}
              >
                <Users size={19} />
                {wide && 'Penugasan'}
              </button>
            )}
            {['maklon', 'gudang'].includes(session.role) && (
              <button
                title="Lokasi saya"
                aria-label="Lokasi saya"
                className={row + ' bg-emerald-200'}
                onClick={() => browse('', true)}
              >
                <User size={19} />
                {wide && 'Lokasi saya'}
              </button>
            )}
            {links.map(({ label, icon: Icon, category }) => (
              <button
                key={label}
                title={label}
                aria-label={label}
                onClick={() => browse(category)}
                className={row + (category ? ' bg-white' : ' bg-sky-200')}
              >
                <Icon size={19} />
                {wide && label}
              </button>
            ))}
          </nav>
          <button
            aria-label="Keluar"
            title="Keluar"
            className={row + ' mt-auto bg-rose-100'}
            onClick={async () => (await import('../firebaseClient')).logout()}
          >
            <LogOut size={19} />
            {wide && 'Keluar'}
          </button>
        </aside>
        <div
          ref={mapStage}
          id="map"
          tabIndex={-1}
          className={
            'relative min-w-0 flex-1 overflow-hidden [contain:layout]' +
            (pseudoFullscreen ? ' fixed inset-0 z-[1500]' : '')
          }
        >
          {reports ? (
            <Suspense fallback={<p className="p-5">Memuat laporan…</p>}>
              <Maklon key={session.role + session.sites.join()} session={session} />
            </Suspense>
          ) : (
            children
          )}
          {fullscreen && (
            <button
              type="button"
              title="Keluar layar penuh"
              aria-label="Keluar layar penuh"
              className={button + ' absolute left-1/2 top-4 z-[545] -translate-x-1/2 bg-amber-300'}
              onClick={() => void toggleFullscreen()}
            >
              <Minimize2 size={19} />
              <span className="hidden sm:inline">Keluar layar penuh</span>
            </button>
          )}
        </div>
      </div>
      {session.role === 'admin' && (
        <dialog
          ref={adminPanel}
          onClose={() => setManaging(false)}
          onKeyDown={(e) => e.stopPropagation()}
          className={panel + ' m-auto max-h-[90dvh] w-[min(94vw,680px)] p-5 backdrop:bg-slate-950/40'}
        >
          {managing && <StaffPanel close={() => adminPanel.current?.close()} />}
        </dialog>
      )}
      <dialog
        ref={directory}
        className={panel + ' m-auto w-[min(92vw,440px)] p-5 backdrop:bg-slate-950/40'}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-black">
            {mine ? 'Lokasi saya' : 'Lokasi'} ({results.length})
          </h2>
          <button aria-label="Tutup" className={button} onClick={() => directory.current?.close()}>
            <X size={16} />
          </button>
        </div>
        <div className={field}>
          <Search size={18} />
          <input
            autoFocus
            aria-label="Cari lokasi"
            placeholder="Cari nama atau jenis lokasi"
            className="w-full py-3 outline-none"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="mt-3 divide-y divide-slate-300 overflow-auto" style={{ maxHeight: '50dvh' }}>
          {!results.length && <p className="py-3">Lokasi tidak ditemukan.</p>}
          {results.map((item) => (
            <button
              key={item.label}
              className="flex w-full items-center justify-between gap-2 p-3 text-left text-sm font-bold hover:bg-amber-100"
              onClick={() => {
                directory.current?.close();
                switchPage(false);
                focus(item);
              }}
            >
              <span>
                {item.label}
                <small className="block text-slate-600">{categories[item.buildingType]}</small>
              </span>
              <ArrowRight size={16} />
            </button>
          ))}
        </div>
      </dialog>
    </div>
  );
}
