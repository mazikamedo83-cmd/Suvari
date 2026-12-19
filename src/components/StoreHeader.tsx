import React, { useState } from 'react';
import { Menu, ShoppingBag, User, X } from 'lucide-react';
import { Language, StorefrontRoute } from '../types/index.ts';
import { DemoStoreSettings, DemoThemeConfig } from '../types/demoCms.ts';
import { COPY } from '../i18n/translations.ts';
import { SuvariLogo } from './SuvariLogo.tsx';

interface StoreHeaderProps {
  lang: Language;
  logoUrl?: string;
  brandName?: string;
  settings?: DemoStoreSettings | null;
  theme?: DemoThemeConfig | null;
  cartCount: number;
  customerName?: string | null;
  route: StorefrontRoute;
  onNavigate: (route: StorefrontRoute) => void;
  onToggleLang: () => void;
  onOpenCart: () => void;
  onOpenAccount?: () => void;
}

export const StoreHeader: React.FC<StoreHeaderProps> = ({
  lang,
  logoUrl,
  brandName = 'SUVARI',
  settings,
  theme,
  cartCount,
  customerName,
  route,
  onNavigate,
  onToggleLang,
  onOpenCart,
  onOpenAccount,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const t = COPY[lang].nav;

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navItems: Array<{ label: string; target: StorefrontRoute; active: boolean }> = [
    { label: t.atelier, target: { page: 'home' }, active: route.page === 'home' },
    { label: t.collections, target: { page: 'collections' }, active: route.page === 'collections' || route.page === 'product' },
    { label: t.track, target: { page: 'track' }, active: route.page === 'track' },
  ];

  const handleNav = (target: StorefrontRoute) => {
    setMobileMenuOpen(false);
    onNavigate(target);
  };

  const isCinemaTop = route.page === 'home' && !scrolled && !mobileMenuOpen;
  const headerHeight = `${theme?.mobileCompactHeader === false ? 'h-16' : 'h-14'} ${theme?.desktopHeaderTall === false ? 'md:h-16' : 'md:h-[72px]'}`;
  const showAnnouncement = Boolean(settings?.announcementActive && (lang === 'ar' ? settings?.announcementAr : settings?.announcementEn));

  return (
    <div className={`${route.page === 'home' ? 'fixed' : 'sticky'} top-0 inset-x-0 z-40 w-full`}>
      {showAnnouncement && (
        <div
          className="px-4 py-1.5 text-center text-[11px] font-medium border-b border-black/20"
          style={{
            backgroundColor: theme?.primaryGold || '#C9A45C',
            color: '#09090B',
          }}
        >
          {lang === 'ar' ? settings?.announcementAr : settings?.announcementEn}
        </div>
      )}

      <header
        className={`w-full transition-colors duration-300 ${
          isCinemaTop
            ? 'bg-gradient-to-b from-[#060505]/75 to-transparent border-b border-transparent'
            : 'bg-[#060505]/95 border-b border-[#C9A45C]/18'
        }`}
      >
        <div className={`max-w-[1440px] mx-auto px-5 md:px-10 ${headerHeight} flex items-center justify-between gap-6`}>
          <button
            type="button"
            onClick={() => handleNav({ page: 'home' })}
            className="flex items-center cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-[#C9A45C]"
            aria-label={brandName}
          >
            <SuvariLogo logoUrl={logoUrl} brandName={brandName} size="sm" />
          </button>

          <nav className="hidden lg:flex items-center gap-8 text-[11px] uppercase tracking-[0.22em]">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNav(item.target)}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b ${
                  item.active
                    ? 'text-[#F5F1E8] border-[#C9A45C]'
                    : 'text-[#C8C1B3]/80 border-transparent hover:text-[#F5F1E8]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={onToggleLang}
              className="text-[11px] tracking-[0.14em] uppercase text-[#C8C1B3]/75 hover:text-[#C9A45C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'ar' ? 'EN' : 'عربي'}
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleNav({ page: 'fitting' })}
              className="hidden sm:inline-flex items-center px-4 py-2 border border-[#C9A45C]/75 bg-transparent text-[#F5F1E8] text-[10px] tracking-[0.22em] uppercase hover:bg-[#C9A45C] hover:text-[#060505] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.fitting}
            </button>

            {onOpenAccount && (
              <button
                type="button"
                onClick={onOpenAccount}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 border border-[#F5F1E8]/22 bg-transparent text-[#F5F1E8] text-[11px] hover:border-[#C9A45C] hover:text-[#C9A45C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                aria-label={lang === 'ar' ? 'حساب العميل' : 'Customer Account'}
              >
                <User className="w-3.5 h-3.5" />
                {customerName && <span className="hidden md:inline max-w-[90px] truncate">{customerName}</span>}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenCart}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#F5F1E8]/22 bg-transparent text-[#F5F1E8] text-[11px] tracking-[0.14em] hover:border-[#C9A45C] hover:text-[#C9A45C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={COPY[lang].cart.title}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span className="tabular-nums">{cartCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-1.5 text-[#F5F1E8] hover:text-[#C9A45C] transition-colors cursor-pointer"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t hairline-ivory bg-[#090809] px-5 py-4 flex flex-col gap-1">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNav(item.target)}
                className={`text-start py-3 text-sm border-b hairline-ivory cursor-pointer ${
                  item.active ? 'text-[#C9A45C]' : 'text-[#F5F1E8]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleNav({ page: 'fitting' })}
              className="text-start py-3 text-sm text-[#C9A45C] border-b hairline-ivory cursor-pointer"
            >
              {t.fitting}
            </button>
            <div className="flex items-center justify-between pt-3">
              <button
                type="button"
                onClick={() => {
                  onToggleLang();
                  setMobileMenuOpen(false);
                }}
                className="text-xs text-[#C8C1B3] hover:text-[#C9A45C] cursor-pointer"
              >
                {lang === 'ar' ? 'English' : 'العربية'}
              </button>
              <button
                type="button"
                onClick={() => handleNav({ page: 'admin' })}
                className="text-xs text-[#C9A45C] cursor-pointer"
              >
                {t.admin}
              </button>
            </div>
          </div>
        )}
      </header>
    </div>
  );
};
