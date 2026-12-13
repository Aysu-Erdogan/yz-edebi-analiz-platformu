import { Suspense, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { HealthStatus } from '../features/health/HealthStatus';
import { apiUrl } from '../lib/api';
import { useAuth, useLogout } from '../lib/auth';
import { Brand } from './Brand';
import { ErrorBoundary } from './ErrorBoundary';

const NAV_ITEMS = [
  { to: '/karsilastir', label: 'Karşılaştır', short: 'Karşılaştır' },
  { to: '/uretim', label: 'Üretim ve Kütüphane', short: 'Kütüphane' },
  { to: '/analiz', label: 'Sonuçlar ve Analiz', short: 'Sonuçlar' },
  { to: '/rubrik', label: 'Rubrik ve Hakkında', short: 'Rubrik' },
] as const;

// Menüde yalnızca yöneticiye görünür; giriş sayfası menüde değil, Giriş düğmesindedir.
const ADMIN_ITEM = { to: '/yonetim', label: 'Yönetim', short: 'Yönetim' } as const;
const LOGIN_ITEM = { to: '/giris', label: 'Giriş', short: 'Giriş' } as const;

/** Adresin ait olduğu sayfanın adı (alt sayfalar üst sayfanınkini alır); menüde olmayan adres 404'tür. */
function pageTitle(pathname: string): string {
  if (pathname === '/') return 'Ana sayfa';
  const item = [...NAV_ITEMS, ADMIN_ITEM, LOGIN_ITEM].find(
    (i) => pathname === i.to || pathname.startsWith(`${i.to}/`),
  );
  return item?.label ?? 'Sayfa bulunamadı';
}

/** Animasyon ancak tarayıcı destekliyorsa ve "hareketi azalt" kapalıysa; testlerde (jsdom) hep kapalı. */
const canAnimate = () =>
  typeof window.matchMedia === 'function' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex h-10 items-center rounded-full px-4 text-[15px] no-underline transition-colors ${
    isActive ? 'bg-soft text-ink font-semibold' : 'text-ink hover:bg-soft hover:text-info-ink'
  }`;

export function Layout() {
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const lastPath = useRef(pathname);
  const [scrolled, setScrolled] = useState(false);
  // "closing": menü kayarak kapanıyor, animasyon bitince sayfadan kalkar.
  const [menu, setMenu] = useState<'closed' | 'open' | 'closing'>('closed');
  const menuOpen = menu === 'open';
  const isHome = pathname === '/';
  // `user`: undefined yükleniyor (düğme gösterilmez, yanlış titreme olmasın), null girişsiz.
  const { user } = useAuth();
  const logout = useLogout();
  const items = user?.role === 'admin' ? [...NAV_ITEMS, ADMIN_ITEM] : NAV_ITEMS;

  // Tek sayfa uygulamasında sayfa yenilenmez: başlık sayfayı anlatmalı (WCAG 2.4.2) ve sayfa değişince odak
  // içeriğe taşınmalı ki ekran okuyucu ve klavye kullanıcısı yeni sayfayı fark etsin. İlk açılışta odak çalınmaz.
  useEffect(() => {
    document.title = `${pageTitle(pathname)} · Nazire`;
    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      mainRef.current?.focus({ preventScroll: true });
    }
  }, [pathname]);

  // Kaydırınca menü daralır ve gölgesi belirginleşir.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Hareket kapalıysa (ya da testlerde) animasyon beklenmez, menü hemen kalkar.
  const closeMenu = () =>
    setMenu((m) => (m === 'open' ? (canAnimate() ? 'closing' : 'closed') : m));

  // Telefon menüsü Esc ile kapanır.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeMenu();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#icerik"
        className="bg-surface sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-[60] focus:rounded focus:px-3 focus:py-2"
      >
        İçeriğe geç
      </a>

      {/* Oval, yüzen menü */}
      <header className="sticky top-4 z-50 px-4">
        <div
          className={`border-line bg-surface/85 relative mx-auto flex h-16 items-center gap-4 rounded-full border pr-2 pl-6 backdrop-blur-lg transition-[max-width,box-shadow] duration-500 ${
            scrolled
              ? 'max-w-5xl shadow-[0_10px_32px_rgb(40_26_28/0.1)]'
              : 'max-w-6xl shadow-[0_4px_18px_rgb(40_26_28/0.05)]'
          }`}
        >
          <Link
            to="/"
            aria-label="Nazire, ana sayfa"
            className="text-ink block h-12 w-36 shrink-0 no-underline"
            onClick={closeMenu}
          >
            <Brand />
          </Link>
          <nav aria-label="Ana menü" className="mx-auto hidden lg:block">
            <ul className="flex gap-1">
              {items.map((item) => (
                // shortcut: Yönetim 1280 px'ten dar masaüstünde menüde yok (yazılar iki satıra sarılır); altbilgide ve telefon menüsünde var. Daha dar sığacak bir yönetici menüsü gerekirse yükselt.
                <li key={item.to} className={item === ADMIN_ITEM ? 'hidden xl:block' : undefined}>
                  <NavLink to={item.to} className={linkClass}>
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          {user !== undefined && (
            <div className="hidden shrink-0 lg:block">
              {user ? (
                <button type="button" className="btn btn-info" onClick={() => logout.mutate()}>
                  Çıkış
                </button>
              ) : (
                <Link to={LOGIN_ITEM.to} className="btn btn-primary">
                  Giriş
                </Link>
              )}
            </div>
          )}
          <button
            type="button"
            className="border-ctrl ml-auto grid size-11 place-items-center rounded-full border lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobil-menu"
            aria-label={menuOpen ? 'Menüyü kapat' : 'Menüyü aç'}
            onClick={() => (menuOpen ? closeMenu() : setMenu('open'))}
          >
            {/* Üç çizgi: açılınca üstteki ve alttaki dönerek çarpı olur, ortadaki kaybolur. */}
            <span aria-hidden="true" className="relative block h-3.5 w-[18px]">
              <span
                className={`absolute top-0 left-0 h-0.5 w-full rounded-full bg-current transition-transform duration-300 ${
                  menuOpen ? 'translate-y-1.5 rotate-45' : ''
                }`}
              />
              <span
                className={`absolute top-1.5 left-0 h-0.5 w-full rounded-full bg-current transition-opacity duration-200 ${
                  menuOpen ? 'opacity-0' : ''
                }`}
              />
              <span
                className={`absolute top-3 left-0 h-0.5 w-full rounded-full bg-current transition-transform duration-300 ${
                  menuOpen ? '-translate-y-1.5 -rotate-45' : ''
                }`}
              />
            </span>
          </button>
          {menu !== 'closed' && (
            <nav
              id="mobil-menu"
              aria-label="Mobil menü"
              onAnimationEnd={(e) => {
                if (e.target === e.currentTarget && menu === 'closing') setMenu('closed');
              }}
              className={`${menu === 'closing' ? 'menu-out' : 'menu-in'} border-line bg-surface absolute top-[4.5rem] right-0 left-0 rounded-3xl border p-2 shadow-lg lg:hidden`}
            >
              <ul>
                {items.map((item, i) => (
                  <li key={item.to} className="menu-item-in" style={{ '--i': i } as CSSProperties}>
                    <NavLink to={item.to} className={linkClass} onClick={closeMenu}>
                      {item.label}
                    </NavLink>
                  </li>
                ))}
                {user !== undefined && (
                  <li className="menu-item-in" style={{ '--i': items.length } as CSSProperties}>
                    {user ? (
                      <button
                        type="button"
                        className={`${linkClass({ isActive: false })} w-full`}
                        onClick={() => {
                          closeMenu();
                          logout.mutate();
                        }}
                      >
                        Çıkış
                      </button>
                    ) : (
                      <NavLink to={LOGIN_ITEM.to} className={linkClass} onClick={closeMenu}>
                        {LOGIN_ITEM.label}
                      </NavLink>
                    )}
                  </li>
                )}
              </ul>
            </nav>
          )}
        </div>
      </header>

      <main
        id="icerik"
        ref={mainRef}
        tabIndex={-1}
        className={`flex-1 focus:outline-none ${isHome ? '' : 'mx-auto w-full max-w-6xl px-4 py-10'}`}
      >
        <ErrorBoundary key={pathname}>
          <Suspense
            fallback={
              <p role="status" className="text-muted py-16 text-center">
                Sayfa yükleniyor…
              </p>
            }
          >
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>

      <footer className="border-line bg-surface border-t">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 pt-16 pb-10 sm:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <p className="font-serif text-3xl font-semibold">Nazire</p>
            <p className="mt-4 font-serif text-xl italic">Üç kalem, tek hakem.</p>
            <p className="text-muted mt-1 text-sm">Yapay zekâ destekli edebi analiz platformu</p>
          </div>
          <nav aria-label="Alt menü">
            <p className="eyebrow mb-3">Sayfalar</p>
            <ul className="space-y-2">
              {items.map((item) => (
                <li key={item.to}>
                  <Link to={item.to} className="hover:text-info-ink no-underline hover:underline">
                    {item.short}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div>
            <p className="eyebrow mb-3">Veri</p>
            <ul className="space-y-2">
              <li>
                <a
                  href={apiUrl('/export?format=csv')}
                  download
                  className="hover:text-info-ink no-underline hover:underline"
                >
                  Puanları indir (CSV)
                </a>
              </li>
              <li>
                <a
                  href={apiUrl('/export?format=json')}
                  download
                  className="hover:text-info-ink no-underline hover:underline"
                >
                  Puanları indir (JSON)
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-line text-muted mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t px-4 py-5 text-sm">
          <span>© 2026 Nazire · TÜBİTAK 2209-A araştırma projesi</span>
          <span className="inline-flex items-center gap-2">
            <span className="bg-highlight text-ink rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap">
              Taslak rubrik
            </span>
            Sonuçlar uzman doğrulamasına kadar geçicidir.
          </span>
          <HealthStatus />
        </div>
      </footer>
    </div>
  );
}
