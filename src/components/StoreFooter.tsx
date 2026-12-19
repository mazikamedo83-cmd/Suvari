import React from 'react';
import { Language, StorefrontRoute, StoreSettings } from '../types/index.ts';
import { DemoFooterLink, DemoStoreSettings } from '../types/demoCms.ts';
import { COPY } from '../i18n/translations.ts';
import { SuvariLogo } from './SuvariLogo.tsx';

interface StoreFooterProps {
  lang: Language;
  settings: StoreSettings | DemoStoreSettings | null;
  footerLinks?: DemoFooterLink[];
  onNavigate: (route: StorefrontRoute) => void;
}

export const StoreFooter: React.FC<StoreFooterProps> = ({
  lang,
  settings,
  footerLinks,
  onNavigate,
}) => {
  const t = COPY[lang].footer;
  const nav = COPY[lang].nav;
  const demoSettings = settings as DemoStoreSettings | null;
  const brandName = settings?.brandName || 'SUVARI';

  const exploreLinks = (footerLinks || []).filter((l) => l.group === 'explore' && l.enabled);
  const policyLinks = (footerLinks || []).filter((l) => l.group === 'policies' && l.enabled);

  return (
    <footer className="bg-[#070709] border-t hairline-gold mt-20">
      <div className="max-w-7xl mx-auto px-5 md:px-8 py-14 grid grid-cols-1 md:grid-cols-4 gap-10">
        <div className="md:col-span-1">
          <SuvariLogo logoUrl={settings?.logoUrl} brandName={brandName} size="sm" />
          <p className="mt-4 text-xs text-[#8F897E] leading-relaxed max-w-xs">
            {lang === 'ar'
              ? settings?.taglineAr || 'مرحباً بكم في SUVARI — بدل رجالي فاخرة وقمصان قطن مصري بأناقة عصرية'
              : settings?.taglineEn || 'Welcome to SUVARI — refined menswear suits and Egyptian cotton shirts.'}
          </p>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-[#C9A45C] mb-4">{t.explore}</h3>
          <ul className="space-y-2.5 text-sm text-[#C8C1B3]">
            {exploreLinks.length > 0 ? (
              exploreLinks.map((lnk) => (
                <li key={lnk.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: lnk.target })}
                    className="hover:text-[#F5F1E8] cursor-pointer"
                  >
                    {lang === 'ar' ? lnk.labelAr : lnk.labelEn}
                  </button>
                </li>
              ))
            ) : (
              <>
                <li><button type="button" onClick={() => onNavigate({ page: 'collections' })} className="hover:text-[#F5F1E8] cursor-pointer">{nav.collections}</button></li>
                <li><button type="button" onClick={() => onNavigate({ page: 'home' })} className="hover:text-[#F5F1E8] cursor-pointer">{nav.atelier}</button></li>
                <li><button type="button" onClick={() => onNavigate({ page: 'track' })} className="hover:text-[#F5F1E8] cursor-pointer">{nav.track}</button></li>
                <li><button type="button" onClick={() => onNavigate({ page: 'about' })} className="hover:text-[#F5F1E8] cursor-pointer">{nav.about}</button></li>
              </>
            )}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-[#C9A45C] mb-4">{t.policies}</h3>
          <ul className="space-y-2.5 text-sm text-[#C8C1B3]">
            {policyLinks.length > 0 ? (
              policyLinks.map((lnk) => (
                <li key={lnk.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: lnk.target })}
                    className="hover:text-[#F5F1E8] cursor-pointer"
                  >
                    {lang === 'ar' ? lnk.labelAr : lnk.labelEn}
                  </button>
                </li>
              ))
            ) : (
              <>
                <li><button type="button" onClick={() => onNavigate({ page: 'terms' })} className="hover:text-[#F5F1E8] cursor-pointer">{t.terms}</button></li>
                <li><button type="button" onClick={() => onNavigate({ page: 'privacy' })} className="hover:text-[#F5F1E8] cursor-pointer">{t.privacy}</button></li>
                <li><button type="button" onClick={() => onNavigate({ page: 'returns' })} className="hover:text-[#F5F1E8] cursor-pointer">{t.returns}</button></li>
              </>
            )}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-[#C9A45C] mb-4">{t.connect}</h3>
          <ul className="space-y-2 text-xs text-[#C8C1B3]">
            <li>{lang === 'ar' ? settings?.addressAr || 'الزمالك، القاهرة، مصر' : settings?.addressEn || 'Zamalek, Cairo, Egypt'}</li>
            <li dir="ltr" className="text-start">{settings?.contactPhone || '+20 100 000 0000'}</li>
            <li dir="ltr" className="text-start">{settings?.contactEmail || 'atelier@suvari-egypt.com'}</li>
            <li className="flex flex-wrap gap-3 pt-1">
              {settings?.instagramUrl && (
                <a href={settings.instagramUrl} target="_blank" rel="noopener noreferrer" className="text-[#C9A45C] hover:underline">Instagram</a>
              )}
              {settings?.facebookUrl && (
                <a href={settings.facebookUrl} target="_blank" rel="noopener noreferrer" className="text-[#C9A45C] hover:underline">Facebook</a>
              )}
              {demoSettings?.tiktokUrl && (
                <a href={demoSettings.tiktokUrl} target="_blank" rel="noopener noreferrer" className="text-[#C9A45C] hover:underline">TikTok</a>
              )}
            </li>
            <li className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'admin' })}
                className="text-[#8F897E] hover:text-[#C9A45C] transition-colors cursor-pointer"
              >
                {nav.admin}
              </button>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t hairline-ivory py-5 px-5 md:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#8F897E]">
          <span>
            © {new Date().getFullYear()} {brandName}.{' '}
            {lang === 'ar'
              ? demoSettings?.copyrightAr || t.rights
              : demoSettings?.copyrightEn || t.rights}
          </span>
          <span>Egypt · {settings?.currency || 'EGP'}</span>
        </div>
      </div>
    </footer>
  );
};
