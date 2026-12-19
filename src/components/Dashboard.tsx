import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { PanelLeftOpen, PanelLeftClose, Warehouse, Wheat, Building2, ArrowRight, Eye, EyeOff, KeyRound, LogOut, Map, MapPin, Search, User, X } from 'lucide-react';
import type { KonaweBuildingLandmark } from '../data/konaweLandmarks';
import landscape from '../assets/unaaha.svg?inline';

const logo = '/assets/aistudio/Logo_Bulog_29a69ae8.png';
const panel = 'rounded-2xl border-2 border-slate-900 bg-[#fffdf7] shadow-[4px_4px_0_#0f172a]';
const button = 'inline-flex items-center justify-center gap-2 rounded-xl border-2 border-slate-900 px-3 py-2 text-sm font-extrabold shadow-[2px_2px_0_#0f172a] cursor-pointer hover:bg-amber-200 active:translate-y-px';
const field = 'flex items-center gap-3 rounded-xl border-2 border-slate-900 bg-white px-3 focus-within:ring-4 focus-within:ring-sky-200';
const demo = { user: 'admin', password: 'unaaha123' };
const sessionKey = 'unaaha.demo';

export function DemoLogin({ children }: { children: (logout: () => void) => ReactNode }) {
  const [inside, setInside] = useState(() => sessionStorage.getItem(sessionKey) === 'active');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState(false);
  if (inside) return children(() => {
    sessionStorage.removeItem(sessionKey);
    setInside(false);
    setVisible(false);
  });

  return <main className="grid h-dvh place-items-center overflow-auto bg-[#bce8ff] p-5"
    style={{backgroundImage:'radial-gradient(#83c9ed 1px, transparent 1px)', backgroundSize:'18px 18px'}}>
    <div className={panel + ' grid grid-cols-1 w-full max-w-[990px] overflow-hidden md:grid-cols-[1.15fr_1fr]'}>
      <section className="relative hidden overflow-hidden border-r-2 bg-[#80d5ff] md:block">
        <img src={landscape} className="absolute inset-0 h-full w-full object-fill" alt="" />
        <div className="relative p-9">
          <span className={button + ' bg-amber-300 pointer-events-none'}><MapPin size={17}/> Sulawesi Tenggara</span>
          <h1 className="mt-4 text-[clamp(33px,3.7vw,46px)] font-black leading-[1.04] tracking-tight">Peta Operasional<br/>KC Unaaha</h1>
        </div>
      </section>
      <form className="space-y-5 p-6 lg:p-11" onInput={() => setError(false)} onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (data.get('user') !== demo.user || data.get('password') !== demo.password) {
          setError(true);
          return;
        }
        sessionStorage.setItem(sessionKey, 'active');
        setInside(true);
      }}>
        <img src={logo} alt="BULOG" width="125" />
        <div><h2 className="text-3xl font-black tracking-tight">Selamat datang</h2>
          <p className="mt-1 text-sm text-slate-600">Masuk ke dashboard BULOG KC Unaaha.</p></div>
        <div><label htmlFor="user" className="mb-2 block text-sm font-bold">Nama pengguna</label>
          <div className={field}><User size={18}/><input id="user" name="user" required autoComplete="username" placeholder="Nama pengguna" className="min-w-0 flex-1 py-3 outline-none"/></div></div>
        <div><label htmlFor="password" className="mb-2 block text-sm font-bold">Kata sandi</label>
          <div className={field}><KeyRound size={18}/><input id="password" name="password" required autoComplete="current-password" type={visible?'text':'password'} placeholder="Kata sandi" className="min-w-0 flex-1 py-3 outline-none"/>
            <button type="button" aria-label={visible?'Sembunyikan kata sandi':'Lihat kata sandi'} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button></div></div>
        {error && <p role="alert" className="text-sm font-bold text-red-700">Nama pengguna atau kata sandi salah.</p>}
        <button className={button+' w-full bg-amber-300 py-3'}>Masuk <ArrowRight size={19}/></button>
        <p className="rounded-xl border-2 border-dashed border-sky-700 bg-sky-50 p-3 text-center text-sm">Akun demo <strong className="ml-2 font-mono">{demo.user} / {demo.password}</strong></p>
      </form>
    </div>
  </main>;
}

const categories = {warehouse:'Gudang', bulog:'Gudang', office:'Kantor', mill:'Penggilingan'};
export function DashboardLayout({locations, focus, logout, children}: {
  children: ReactNode;
  locations: KonaweBuildingLandmark[];
  focus: (item: KonaweBuildingLandmark) => void;
  logout: () => void;
}) {
  const directory = useRef<HTMLDialogElement>(null);
  const [query,setQuery] = useState('');
  const results = locations.filter(item => (categories[item.buildingType]+' '+item.label).toLowerCase().includes(query.trim().toLowerCase()));
  const [compact, setCompact] = useState(() => sessionStorage.getItem('unaaha.sidebar') === 'compact');
  const [mobileOpen, setMobileOpen] = useState(false);
  const wide = !compact || mobileOpen;
  const toggleLabel = wide ? 'Ciutkan sidebar' : 'Perluas sidebar';

  useLayoutEffect(() => {
    sessionStorage.setItem('unaaha.sidebar', compact ? 'compact' : 'full');
    // Both map renderers listen for viewport changes.
    window.dispatchEvent(new Event('resize'));
  }, [compact]);

  function browse(category = '') {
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
  return <div className="flex h-dvh flex-col">
    <header className="flex items-center gap-4 border-b-2 bg-[#fffdf7] px-4 py-3">
      <button className={button + ' md:hidden'} aria-label="Buka menu" aria-expanded={mobileOpen}
        aria-controls="sidebar" onClick={() => setMobileOpen(true)}><PanelLeftOpen size={19}/></button>
      <img src={logo} alt="BULOG" className="w-20 sm:w-24"/>
      <div className="border-l-2 pl-4 text-sm font-black">KC Unaaha<div className="text-xs font-bold text-slate-600">Dashboard</div></div>
      <div className="ml-auto flex items-center gap-2 text-sm font-bold">
        <User className="size-9 rounded-full border-2 bg-sky-200 p-1.5"/>
        <span className="hidden sm:inline">Admin Demo</span>
      </div>
    </header>
    <div className="relative flex min-h-0 flex-1" onKeyDown={e => {
      if (e.key === 'Escape') setMobileOpen(false);
    }}>
      {mobileOpen && <button aria-label="Tutup menu" className="absolute inset-0 z-10 bg-slate-900/40 md:hidden" onClick={() => setMobileOpen(false)}/>}
      <aside id="sidebar" className={'z-20 shrink-0 flex-col gap-5 overflow-y-auto border-r-2 bg-[#fffdf7] p-3 ' +
        (mobileOpen ? 'absolute inset-y-0 left-0 flex md:static ' : 'hidden md:flex ') + (wide ? 'w-56' : 'w-[74px]')}>
        <div className="flex items-center justify-center">
          {wide && <span className="mr-auto pl-1 text-xs font-black tracking-widest text-slate-600">NAVIGASI</span>}
          <button title={toggleLabel} aria-label={toggleLabel} aria-expanded={wide} aria-controls="map-links"
            className={button + ' bg-white'} onClick={() => mobileOpen ? setMobileOpen(false) : setCompact(!compact)}>
            {wide ? <PanelLeftClose size={19}/> : <PanelLeftOpen size={19}/>}
          </button>
        </div>
        <nav id="map-links" aria-label="Navigasi peta" className="space-y-3">
          <a href="#map" onClick={() => setMobileOpen(false)} title="Peta" aria-label="Peta" aria-current="page" className={row + ' bg-amber-300'}>
            <Map size={19}/>{wide && 'Peta'}
          </a>
          {links.map(({label, icon: Icon, category}) => (
            <button key={label} title={label} aria-label={label} onClick={() => browse(category)}
              className={row + (category ? ' bg-white' : ' bg-sky-200')}>
              <Icon size={19}/>{wide && label}
            </button>
          ))}
        </nav>
        <button aria-label="Keluar" title="Keluar" className={row + ' mt-auto bg-rose-100'} onClick={logout}>
          <LogOut size={19}/>{wide && 'Keluar'}
        </button>
      </aside>
      <div id="map" tabIndex={-1} className="min-w-0 flex-1 overflow-hidden [contain:layout]">{children}</div>
    </div>
    <dialog ref={directory} className={panel+' m-auto w-[min(92vw,440px)] p-5 backdrop:bg-slate-950/40'} onKeyDown={e=>e.stopPropagation()}>
      <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-black">Lokasi ({results.length})</h2>
        <button aria-label="Tutup" className={button} onClick={()=>directory.current?.close()}><X size={16}/></button></div>
      <div className={field}><Search size={18}/><input autoFocus aria-label="Cari lokasi" placeholder="Cari nama atau jenis lokasi" className="w-full py-3 outline-none" value={query} onChange={e=>setQuery(e.target.value)}/></div>
      <div className="mt-3 divide-y divide-slate-300 overflow-auto" style={{maxHeight:'50dvh'}}>
        {!results.length && <p className="py-3">Lokasi tidak ditemukan.</p>}
        {results.map(item=><button key={item.label} className="flex w-full items-center justify-between gap-2 p-3 text-left text-sm font-bold hover:bg-amber-100" onClick={()=>{directory.current?.close(); focus(item);}}>
          <span>{item.label}<small className="block text-slate-600">{categories[item.buildingType]}</small></span><ArrowRight size={16}/></button>)}
      </div>
    </dialog>
  </div>;
}
