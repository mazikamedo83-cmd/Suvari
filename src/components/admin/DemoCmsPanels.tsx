import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AdminDemoCmsStatePayload,
  DemoBanner,
  DemoFooterLink,
  DemoHomepageConfig,
  DemoHeroBeatText,
  DemoPaymentConfig,
  DemoStoreSettings,
  DemoThemeConfig,
} from '../../types/demoCms.ts';
import { AdminRole, Language, MediaAsset, ShippingZone } from '../../types/index.ts';
import { adminCmsRequest, compressUploadImage } from '../../lib/demoCmsClient.ts';
import { formatEgp } from '../../i18n/translations.ts';
import { ImageWithFallback } from '../ImageWithFallback.tsx';

interface PanelBaseProps {
  lang: Language;
  authToken: string;
  state: AdminDemoCmsStatePayload;
  onStateChange: (next: AdminDemoCmsStatePayload, msg: string) => void;
  onError: (msg: string) => void;
}

const FONT_OPTIONS_AR = ['Tajawal', 'Cairo', 'Amiri', 'IBM Plex Sans Arabic'];
const FONT_OPTIONS_EN = ['Cormorant Garamond', 'Playfair Display', 'Cinzel', 'Inter', 'Plus Jakarta Sans'];

/* =========================================================================
 * 2. THEME & DESIGN PANEL
 * ========================================================================= */
export const ThemeDesignPanel: React.FC<PanelBaseProps> = ({
  lang,
  authToken,
  state,
  onStateChange,
  onError,
}) => {
  const isAr = lang === 'ar';
  const [brandName, setBrandName] = useState(state.settings.brandName);
  const [logoUrl, setLogoUrl] = useState(state.settings.logoUrl || '');
  const [announcementActive, setAnnouncementActive] = useState(state.settings.announcementActive);
  const [announcementAr, setAnnouncementAr] = useState(state.settings.announcementAr);
  const [announcementEn, setAnnouncementEn] = useState(state.settings.announcementEn);
  const [showIntro, setShowIntro] = useState(state.settings.showIntro);
  const [demoBannerVisible, setDemoBannerVisible] = useState(state.settings.demoBannerVisible);
  const [theme, setTheme] = useState<DemoThemeConfig>(state.theme);
  const [saving, setSaving] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const handleUploadLogo = async (file?: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await compressUploadImage(file, 640);
      setLogoUrl(dataUrl);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر رفع الشعار.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(
        '/api/demo-cms/admin/settings',
        authToken,
        {
          method: 'PUT',
          body: {
            settings: {
              brandName,
              logoUrl,
              announcementActive,
              announcementAr,
              announcementEn,
              showIntro,
              demoBannerVisible,
            },
            theme,
          },
        }
      );
      onStateChange(next, isAr ? 'تم حفظ تصميم المتجر والألوان والشعار مباشرة' : 'Theme design & logo saved live');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر حفظ التصميم.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl text-[#F5F1E8]">
            {isAr ? 'إدارة تصميم المتجر والهوية البصرية' : 'Storefront Design & Theme'}
          </h2>
          <p className="text-[#8F897E] mt-1">
            {isAr ? 'كل تعديل يُحفظ على الخادم ويظهر فوراً على المتجر للكمبيوتر والموبايل.' : 'All changes persist on the server and apply live across desktop & mobile.'}
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#C9A45C] text-[#060505] font-semibold cursor-pointer disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : (isAr ? 'حفظ التصميم' : 'Save Design')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#0F0E12] border hairline-gold p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#C9A45C]">{isAr ? 'اسم البراند والشعار' : 'Brand Name & Logo'}</h3>
          <div className="space-y-1.5">
            <label className="text-[#C8C1B3] block">{isAr ? 'اسم البراند' : 'Brand Name'}</label>
            <input
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]"
            />
          </div>
          <div className="space-y-2">
            <label className="text-[#C8C1B3] block">{isAr ? 'صورة الشعار (Logo)' : 'Logo Image'}</label>
            <div className="flex items-center gap-3">
              <div className="w-20 h-12 bg-[#070607] border hairline-ivory flex items-center justify-center overflow-hidden shrink-0">
                {logoUrl ? (
                  <img src={logoUrl} alt="logo preview" className="max-w-full max-h-full object-contain" />
                ) : (
                  <span className="text-[10px] text-[#8F897E]">{brandName || 'SUVARI'}</span>
                )}
              </div>
              <div className="flex-1 flex flex-wrap gap-2">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handleUploadLogo(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border hairline-gold text-[#C9A45C] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isAr ? 'رفع شعار' : 'Upload Logo'}</span>
                </button>
                {logoUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoUrl('')}
                    className="px-3 py-1.5 border hairline-ivory text-red-300 cursor-pointer"
                  >
                    {isAr ? 'إزالة الشعار' : 'Clear'}
                  </button>
                )}
              </div>
            </div>
            <input
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="https://... (اختياري)"
              dir="ltr"
              className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]"
            />
          </div>

          <div className="pt-2 border-t hairline-ivory space-y-3">
            <h3 className="text-sm font-semibold text-[#C9A45C]">{isAr ? 'الشريط العلوي وإعدادات العرض' : 'Header & Intro'}</h3>
            <label className="flex items-center gap-2 cursor-pointer text-[#C8C1B3]">
              <input type="checkbox" checked={announcementActive} onChange={(e) => setAnnouncementActive(e.target.checked)} className="accent-[#C9A45C]" />
              <span>{isAr ? 'إظهار شريط الإعلان أعلى المتجر' : 'Show top announcement bar'}</span>
            </label>
            <input
              value={announcementAr}
              onChange={(e) => setAnnouncementAr(e.target.value)}
              placeholder={isAr ? 'نص الإعلان بالعربية' : 'Announcement (AR)'}
              className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]"
            />
            <input
              value={announcementEn}
              onChange={(e) => setAnnouncementEn(e.target.value)}
              placeholder="Announcement (EN)"
              dir="ltr"
              className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-[#C8C1B3]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={theme.desktopHeaderTall} onChange={(e) => setTheme({ ...theme, desktopHeaderTall: e.target.checked })} className="accent-[#C9A45C]" />
                <span>{isAr ? 'هيدر عريض للكمبيوتر' : 'Tall desktop header'}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={theme.mobileCompactHeader} onChange={(e) => setTheme({ ...theme, mobileCompactHeader: e.target.checked })} className="accent-[#C9A45C]" />
                <span>{isAr ? 'هيدر مضغوط للموبايل' : 'Compact mobile header'}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={showIntro} onChange={(e) => setShowIntro(e.target.checked)} className="accent-[#C9A45C]" />
                <span>{isAr ? 'تفعيل شاشة الافتتاحية' : 'Show intro animation'}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={demoBannerVisible} onChange={(e) => setDemoBannerVisible(e.target.checked)} className="accent-[#C9A45C]" />
                <span>{isAr ? 'إظهار شارة الوضع التجريبي' : 'Show demo mode badge'}</span>
              </label>
            </div>
          </div>
        </div>

        <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#C9A45C]">{isAr ? 'الألوان والخطوط' : 'Colors & Typography'}</h3>
          <div className="grid grid-cols-2 gap-3">
            {([
              ['primaryGold', isAr ? 'اللون الذهبي الأساسي' : 'Primary Accent'],
              ['primaryGoldHover', isAr ? 'اللون الذهبي (Hover)' : 'Accent Hover'],
              ['bgPrimary', isAr ? 'خلفية المتجر الأساسية' : 'Primary Background'],
              ['bgSurface', isAr ? 'خلفية البطاقات' : 'Surface Background'],
              ['textPrimary', isAr ? 'لون النص الأساسي' : 'Primary Text'],
              ['textMuted', isAr ? 'لون النص الثانوي' : 'Muted Text'],
            ] as const).map(([key, label]) => (
              <div key={key} className="space-y-1">
                <label className="text-[#8F897E] block text-[11px]">{label}</label>
                <div className="flex items-center gap-2 bg-[#070607] border hairline-ivory px-2 py-1.5">
                  <input
                    type="color"
                    value={theme[key]}
                    onChange={(e) => setTheme({ ...theme, [key]: e.target.value })}
                    className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                  />
                  <input
                    value={theme[key]}
                    onChange={(e) => setTheme({ ...theme, [key]: e.target.value })}
                    dir="ltr"
                    className="flex-1 bg-transparent text-[#F5F1E8] font-mono text-[11px] outline-none"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t hairline-ivory">
            <div className="space-y-1">
              <label className="text-[#8F897E] block">{isAr ? 'خط العناوين (عربي)' : 'Display Font (AR)'}</label>
              <select value={theme.fontDisplayAr} onChange={(e) => setTheme({ ...theme, fontDisplayAr: e.target.value })} className="w-full bg-[#070607] border hairline-ivory px-2.5 py-2 text-[#F5F1E8]">
                {FONT_OPTIONS_AR.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[#8F897E] block">{isAr ? 'خط العناوين (EN)' : 'Display Font (EN)'}</label>
              <select value={theme.fontDisplayEn} onChange={(e) => setTheme({ ...theme, fontDisplayEn: e.target.value })} className="w-full bg-[#070607] border hairline-ivory px-2.5 py-2 text-[#F5F1E8]">
                {FONT_OPTIONS_EN.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[#8F897E] block">{isAr ? 'خط النصوص (عربي)' : 'Body Font (AR)'}</label>
              <select value={theme.fontBodyAr} onChange={(e) => setTheme({ ...theme, fontBodyAr: e.target.value })} className="w-full bg-[#070607] border hairline-ivory px-2.5 py-2 text-[#F5F1E8]">
                {FONT_OPTIONS_AR.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[#8F897E] block">{isAr ? 'استدارة الحواف (px)' : 'Border Radius (px)'}</label>
              <input
                type="number"
                min={0}
                max={24}
                value={theme.borderRadiusPx}
                onChange={(e) => setTheme({ ...theme, borderRadiusPx: Number(e.target.value) || 0 })}
                className="w-full bg-[#070607] border hairline-ivory px-2.5 py-2 text-[#F5F1E8]"
              />
            </div>
          </div>

          <div className="p-4 border hairline-gold flex items-center justify-between gap-4" style={{ backgroundColor: theme.bgPrimary }}>
            <div>
              <p className="text-[10px] tracking-widest uppercase" style={{ color: theme.primaryGold }}>{brandName}</p>
              <p className="text-sm font-display" style={{ color: theme.textPrimary }}>{isAr ? 'معاينة فورية للألوان المختارة' : 'Live Color Preview'}</p>
              <p className="text-[11px]" style={{ color: theme.textMuted }}>{isAr ? 'ستظهر مباشرة على واجهة المتجر.' : 'Applied live to the storefront.'}</p>
            </div>
            <span className="px-3 py-1.5 text-[11px] font-semibold" style={{ backgroundColor: theme.primaryGold, color: '#060505', borderRadius: `${theme.borderRadiusPx}px` }}>
              {isAr ? 'زر رئيسي' : 'CTA'}
            </span>
          </div>
        </div>
      </div>
    </form>
  );
};

/* =========================================================================
 * 3. HOMEPAGE & CINEMATIC HERO COPY CMS
 * ========================================================================= */
const HERO_BEAT_LABELS: Array<{ key: keyof Pick<DemoHomepageConfig['heroCopy'], 'opening' | 'shirt' | 'waistcoat' | 'jacket' | 'silhouette' | 'colour' | 'macro' | 'finale'>; ar: string }> = [
  { key: 'opening', ar: 'المشهد 1 — الافتتاحية' },
  { key: 'shirt', ar: 'المشهد 2 — القميص' },
  { key: 'waistcoat', ar: 'المشهد 3 — الصديري' },
  { key: 'jacket', ar: 'المشهد 4 — الجاكيت' },
  { key: 'silhouette', ar: 'المشهد 5 — القصة' },
  { key: 'colour', ar: 'المشهد 6 — الألوان' },
  { key: 'macro', ar: 'المشهد 7 — التفاصيل' },
  { key: 'finale', ar: 'المشهد 8 — الخاتمة والدعوة للشراء' },
];

export const HomepageCmsPanel: React.FC<PanelBaseProps> = ({
  lang,
  authToken,
  state,
  onStateChange,
  onError,
}) => {
  const isAr = lang === 'ar';
  const [hp, setHp] = useState<DemoHomepageConfig>(state.homepage);
  const [saving, setSaving] = useState(false);
  const [bannerTitleAr, setBannerTitleAr] = useState('');
  const [bannerSubtitleAr, setBannerSubtitleAr] = useState('');
  const [bannerImg, setBannerImg] = useState('');
  const [bannerDevice, setBannerDevice] = useState<DemoBanner['device']>('all');
  const [bannerCtaTarget, setBannerCtaTarget] = useState<DemoBanner['ctaTarget']>('collections');
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const moveSection = (idx: number, dir: -1 | 1) => {
    const sorted = [...hp.sections].sort((a, b) => a.sortOrder - b.sortOrder);
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    [sorted[idx], sorted[targetIdx]] = [sorted[targetIdx], sorted[idx]];
    setHp({ ...hp, sections: sorted.map((s, i) => ({ ...s, sortOrder: i + 1 })) });
  };

  const toggleSection = (id: string) => {
    setHp({
      ...hp,
      sections: hp.sections.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
    });
  };

  const updateHeroBeat = (
    beatKey: (typeof HERO_BEAT_LABELS)[number]['key'],
    patch: Partial<DemoHeroBeatText>
  ) => {
    setHp({
      ...hp,
      heroCopy: {
        ...hp.heroCopy,
        [beatKey]: { ...hp.heroCopy[beatKey], ...patch },
      },
    });
  };

  const addBanner = () => {
    if (!bannerTitleAr.trim() || !bannerImg.trim()) {
      onError(isAr ? 'أدخل عنوان البانر وصورته أولاً.' : 'Enter banner title and image.');
      return;
    }
    const newBanner: DemoBanner = {
      id: `banner-${Date.now()}`,
      titleAr: bannerTitleAr.trim(),
      titleEn: bannerTitleAr.trim(),
      subtitleAr: bannerSubtitleAr.trim(),
      subtitleEn: bannerSubtitleAr.trim(),
      ctaLabelAr: 'تصفّح الآن',
      ctaLabelEn: 'Explore Now',
      ctaTarget: bannerCtaTarget,
      imageUrl: bannerImg.trim(),
      active: true,
      device: bannerDevice,
      sortOrder: hp.banners.length + 1,
    };
    setHp({ ...hp, banners: [...hp.banners, newBanner] });
    setBannerTitleAr('');
    setBannerSubtitleAr('');
    setBannerImg('');
  };

  const handleBannerUpload = async (file?: File | null) => {
    if (!file) return;
    try {
      const url = await compressUploadImage(file, 1100);
      setBannerImg(url);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر رفع صورة البانر.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(
        '/api/demo-cms/admin/homepage',
        authToken,
        { method: 'PUT', body: { homepage: hp } }
      );
      onStateChange(next, isAr ? 'تم تحديث الصفحة الرئيسية ونصوص الـ Hero والبانرات بنجاح' : 'Homepage & Hero copy saved live');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر حفظ الصفحة الرئيسية.');
    } finally {
      setSaving(false);
    }
  };

  const orderedSections = [...hp.sections].sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <form onSubmit={handleSave} className="space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl text-[#F5F1E8]">
            {isAr ? 'إدارة الصفحة الرئيسية ومشاهد الـ Hero' : 'Homepage & Hero CMS'}
          </h2>
          <p className="text-[#8F897E] mt-1">
            {isAr
              ? 'يمكنك تعديل ترتيب الأقسام وإظهارها/إخفائها وتعديل جميع النصوص دون أي تغيير في حركة الكاميرا أو مشاهد الـ Hero السينمائية.'
              : 'Reorder/toggle sections and edit copy without altering WebGL hero motion or scenes.'}
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#C9A45C] text-[#060505] font-semibold cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : (isAr ? 'حفظ الصفحة الرئيسية' : 'Save Homepage')}</span>
        </button>
      </div>

      {/* Sections Order & Visibility */}
      <div className="bg-[#0F0E12] border hairline-gold p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#C9A45C]">{isAr ? 'ترتيب وإظهار أقسام الصفحة الرئيسية' : 'Section Order & Visibility'}</h3>
        <div className="divide-y divide-[#F5F1E8]/10">
          {orderedSections.map((sec, idx) => (
            <div key={sec.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono text-[#8F897E] w-5">{idx + 1}</span>
                <span className={`truncate ${sec.enabled ? 'text-[#F5F1E8]' : 'text-[#8F897E] line-through'}`}>
                  {isAr ? sec.labelAr : sec.labelEn}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button type="button" onClick={() => moveSection(idx, -1)} disabled={idx === 0} className="p-1.5 border hairline-ivory text-[#C8C1B3] disabled:opacity-30 cursor-pointer" aria-label="Move up"><ArrowUp className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => moveSection(idx, 1)} disabled={idx === orderedSections.length - 1} className="p-1.5 border hairline-ivory text-[#C8C1B3] disabled:opacity-30 cursor-pointer" aria-label="Move down"><ArrowDown className="w-3.5 h-3.5" /></button>
                <button
                  type="button"
                  onClick={() => toggleSection(sec.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 border cursor-pointer ${sec.enabled ? 'border-[#C9A45C] text-[#C9A45C]' : 'hairline-ivory text-[#8F897E]'}`}
                >
                  {sec.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{sec.enabled ? (isAr ? 'ظاهر' : 'Visible') : (isAr ? 'مخفي' : 'Hidden')}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Section Headings */}
      <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#C9A45C]">{isAr ? 'عناوين الأقسام الرئيسية' : 'Section Headings'}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {([
            ['categoriesTitleAr', 'عنوان قسم الأقسام (عربي)'],
            ['categoriesTitleEn', 'Categories Title (EN)'],
            ['featuredTitleAr', 'عنوان التشكيلة المختارة (عربي)'],
            ['featuredTitleEn', 'Featured Title (EN)'],
            ['occasionsTitleAr', 'عنوان المناسبات (عربي)'],
            ['occasionsTitleEn', 'Occasions Title (EN)'],
            ['offersTitleAr', 'عنوان العروض (عربي)'],
            ['offersTitleEn', 'Offers Title (EN)'],
            ['storyTitleAr', 'عنوان قصة سوفاري (عربي)'],
            ['fittingTitleAr', 'عنوان قسم القياس الافتراضي (عربي)'],
          ] as const).map(([field, label]) => (
            <div key={field} className="space-y-1">
              <label className="text-[#8F897E] block">{label}</label>
              <input
                value={hp[field]}
                onChange={(e) => setHp({ ...hp, [field]: e.target.value })}
                className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Hero 8-Beat Copy Editor */}
      <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#C9A45C]">{isAr ? 'نصوص الـ Hero السينمائي (8 مشاهد — النصوص فقط)' : 'Hero Copy Overrides (8 Beats)'}</h3>
          <span className="text-[11px] text-[#8F897E]">{isAr ? 'حركة الكاميرا والصور محمية 100%' : 'Motion & 3D scenes preserved'}</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pb-3 border-b hairline-ivory">
          <input value={hp.heroCopy.primaryCtaAr} onChange={(e) => setHp({ ...hp, heroCopy: { ...hp.heroCopy, primaryCtaAr: e.target.value } })} placeholder="زر الدعوة الأساسي (عربي)" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
          <input value={hp.heroCopy.secondaryCtaAr} onChange={(e) => setHp({ ...hp, heroCopy: { ...hp.heroCopy, secondaryCtaAr: e.target.value } })} placeholder="زر الدعوة الثانوي (عربي)" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {HERO_BEAT_LABELS.map(({ key, ar }) => {
            const beat = hp.heroCopy[key];
            return (
              <div key={key} className="bg-[#080709] border hairline-ivory p-3 space-y-2">
                <p className="text-[#C9A45C] font-semibold text-[11px]">{ar}</p>
                <input
                  value={beat.kickerAr}
                  onChange={(e) => updateHeroBeat(key, { kickerAr: e.target.value })}
                  placeholder="العنوان الفرعي"
                  className="w-full bg-[#111014] border hairline-ivory px-2.5 py-1.5 text-[#F5F1E8]"
                />
                <input
                  value={beat.linesAr.join(' | ')}
                  onChange={(e) => updateHeroBeat(key, { linesAr: e.target.value.split('|').map((s) => s.trim()) })}
                  placeholder="السطور الرئيسية (افصل بـ |)"
                  className="w-full bg-[#111014] border hairline-ivory px-2.5 py-1.5 text-[#F5F1E8]"
                />
                {beat.bodyAr !== undefined && (
                  <textarea
                    rows={2}
                    value={beat.bodyAr}
                    onChange={(e) => updateHeroBeat(key, { bodyAr: e.target.value })}
                    placeholder="النص التوضيحي"
                    className="w-full bg-[#111014] border hairline-ivory px-2.5 py-1.5 text-[#F5F1E8]"
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Promo Banners */}
      <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-4">
        <h3 className="text-sm font-semibold text-[#C9A45C]">{isAr ? 'البانرات الإعلانية (كمبيوتر / موبايل)' : 'Promo Banners'}</h3>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          <input value={bannerTitleAr} onChange={(e) => setBannerTitleAr(e.target.value)} placeholder="عنوان البانر" className="bg-[#070607] border hairline-ivory px-2.5 py-2 text-[#F5F1E8]" />
          <input value={bannerSubtitleAr} onChange={(e) => setBannerSubtitleAr(e.target.value)} placeholder="وصف مختصر" className="bg-[#070607] border hairline-ivory px-2.5 py-2 text-[#F5F1E8]" />
          <select value={bannerDevice} onChange={(e) => setBannerDevice(e.target.value as DemoBanner['device'])} className="bg-[#070607] border hairline-ivory px-2.5 py-2 text-[#F5F1E8]">
            <option value="all">{isAr ? 'الكل' : 'All devices'}</option>
            <option value="desktop">{isAr ? 'كمبيوتر فقط' : 'Desktop only'}</option>
            <option value="mobile">{isAr ? 'موبايل فقط' : 'Mobile only'}</option>
          </select>
          <select value={bannerCtaTarget} onChange={(e) => setBannerCtaTarget(e.target.value as DemoBanner['ctaTarget'])} className="bg-[#070607] border hairline-ivory px-2.5 py-2 text-[#F5F1E8]">
            <option value="collections">{isAr ? 'المجموعات' : 'Collections'}</option>
            <option value="fitting">{isAr ? 'التجربة بالذكاء الاصطناعي' : 'AI Try-On'}</option>
            <option value="offers">{isAr ? 'العروض' : 'Offers'}</option>
          </select>
          <div className="flex gap-1.5">
            <input ref={bannerInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handleBannerUpload(e.target.files?.[0])} />
            <button type="button" onClick={() => bannerInputRef.current?.click()} className="px-2.5 border hairline-gold text-[#C9A45C] cursor-pointer"><ImagePlus className="w-4 h-4" /></button>
            <button type="button" onClick={addBanner} className="flex-1 bg-[#C9A45C] text-[#060505] font-semibold cursor-pointer">+ {isAr ? 'إضافة' : 'Add'}</button>
          </div>
        </div>
        {bannerImg && <input value={bannerImg} onChange={(e) => setBannerImg(e.target.value)} dir="ltr" className="w-full bg-[#070607] border hairline-ivory px-2.5 py-1.5 text-[11px] text-[#8F897E]" />}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {hp.banners.map((b) => (
            <div key={b.id} className="flex items-center gap-3 bg-[#080709] border hairline-ivory p-3">
              <ImageWithFallback src={b.imageUrl} alt={b.titleAr} className="w-20 h-14 object-cover shrink-0 border hairline-ivory" />
              <div className="min-w-0 flex-1">
                <p className="text-[#F5F1E8] font-semibold truncate">{isAr ? b.titleAr : b.titleEn}</p>
                <p className="text-[11px] text-[#8F897E]">{b.device} · {b.active ? (isAr ? 'مفعل' : 'Active') : (isAr ? 'مخفي' : 'Hidden')}</p>
              </div>
              <button type="button" onClick={() => setHp({ ...hp, banners: hp.banners.map((x) => x.id === b.id ? { ...x, active: !x.active } : x) })} className="p-1.5 border hairline-ivory text-[#C9A45C] cursor-pointer">
                {b.active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
              <button type="button" onClick={() => setHp({ ...hp, banners: hp.banners.filter((x) => x.id !== b.id) })} className="p-1.5 border hairline-ivory text-red-300 cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Footer Links */}
      <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#C9A45C]">{isAr ? 'روابط الفوتر' : 'Footer Links'}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {hp.footerLinks.map((fl: DemoFooterLink) => (
            <div key={fl.id} className="flex items-center gap-2 bg-[#080709] border hairline-ivory p-2">
              <input
                type="checkbox"
                checked={fl.enabled}
                onChange={(e) =>
                  setHp({
                    ...hp,
                    footerLinks: hp.footerLinks.map((x) => (x.id === fl.id ? { ...x, enabled: e.target.checked } : x)),
                  })
                }
                className="accent-[#C9A45C]"
              />
              <input
                value={fl.labelAr}
                onChange={(e) =>
                  setHp({
                    ...hp,
                    footerLinks: hp.footerLinks.map((x) => (x.id === fl.id ? { ...x, labelAr: e.target.value } : x)),
                  })
                }
                className="flex-1 bg-transparent text-[#F5F1E8] outline-none"
              />
              <span className="text-[10px] text-[#8F897E]">{fl.group}</span>
            </div>
          ))}
        </div>
      </div>
    </form>
  );
};

/* =========================================================================
 * 6. MEDIA LIBRARY PANEL
 * ========================================================================= */
export const MediaLibraryPanel: React.FC<PanelBaseProps> = ({
  lang,
  authToken,
  state,
  onStateChange,
  onError,
}) => {
  const isAr = lang === 'ar';
  const [urlInput, setUrlInput] = useState('');
  const [slot, setSlot] = useState<MediaAsset['slot']>('product');
  const [altAr, setAltAr] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const addAsset = async (url: string, fileName: string) => {
    const next = await adminCmsRequest<AdminDemoCmsStatePayload>('/api/demo-cms/admin/media', authToken, {
      method: 'POST',
      body: { url, fileName, slot, altAr },
    });
    onStateChange(next, isAr ? 'تمت إضافة الصورة إلى المكتبة' : 'Image added to library');
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files).slice(0, 5)) {
        const compressed = await compressUploadImage(file, 1000);
        await addAsset(compressed, file.name);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر رفع الصورة.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleAddUrl = async () => {
    if (!urlInput.trim()) return;
    try {
      await addAsset(urlInput.trim(), 'external-url.jpg');
      setUrlInput('');
      setAltAr('');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'رابط غير صالح.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/media/${id}`, authToken, { method: 'DELETE' });
      onStateChange(next, isAr ? 'تم حذف الملف من المكتبة' : 'Media deleted');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر الحذف.');
    }
  };

  return (
    <div className="space-y-6 text-xs">
      <h2 className="font-display text-2xl text-[#F5F1E8]">{isAr ? 'مكتبة الصور والملفات' : 'Media Library'}</h2>
      <div className="bg-[#0F0E12] border hairline-gold p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select value={slot} onChange={(e) => setSlot(e.target.value as MediaAsset['slot'])} className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]">
            <option value="product">{isAr ? 'صور منتجات' : 'Product'}</option>
            <option value="banner">{isAr ? 'بانرات' : 'Banner'}</option>
            <option value="category">{isAr ? 'أقسام' : 'Category'}</option>
            <option value="logo">{isAr ? 'شعارات' : 'Logo'}</option>
            <option value="hero">{isAr ? 'Hero' : 'Hero'}</option>
          </select>
          <input value={altAr} onChange={(e) => setAltAr(e.target.value)} placeholder="وصف الصورة (اختياري)" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
          <input value={urlInput} onChange={(e) => setUrlInput(e.target.value)} placeholder="https://..." dir="ltr" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
          <div className="flex gap-2">
            <button type="button" onClick={handleAddUrl} className="flex-1 border hairline-gold text-[#C9A45C] font-semibold cursor-pointer">{isAr ? 'إضافة رابط' : 'Add URL'}</button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => handleFiles(e.target.files)} />
            <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()} className="px-3 bg-[#C9A45C] text-[#060505] font-semibold inline-flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? '...' : isAr ? 'رفع' : 'Upload'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {state.media.map((m) => (
          <div key={m.id} className="bg-[#0F0E12] border hairline-ivory overflow-hidden flex flex-col">
            <div className="aspect-square bg-[#070607] overflow-hidden">
              <ImageWithFallback src={m.url} alt={m.altAr || m.fileName} className="w-full h-full object-cover" />
            </div>
            <div className="p-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] text-[#C9A45C]">{m.slot}</p>
                <p className="text-[11px] text-[#F5F1E8] truncate">{m.altAr || m.fileName}</p>
              </div>
              <button type="button" onClick={() => handleDelete(m.id)} className="text-red-300 hover:text-red-200 cursor-pointer shrink-0">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
        {state.media.length === 0 && (
          <p className="col-span-full text-[#8F897E] py-8 text-center">{isAr ? 'المكتبة فارغة حالياً.' : 'No media items yet.'}</p>
        )}
      </div>
    </div>
  );
};

/* =========================================================================
 * 11 & 12. SHIPPING & PAYMENTS PANELS
 * ========================================================================= */
export const ShippingPanel: React.FC<PanelBaseProps> = ({
  lang,
  authToken,
  state,
  onStateChange,
  onError,
}) => {
  const isAr = lang === 'ar';
  const [threshold, setThreshold] = useState(String(state.settings.freeShippingThresholdEgp));
  const [code, setCode] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [fee, setFee] = useState('90');
  const [etaAr, setEtaAr] = useState('2-4 أيام عمل');

  const saveThreshold = async () => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>('/api/demo-cms/admin/settings', authToken, {
        method: 'PUT',
        body: { settings: { freeShippingThresholdEgp: Number(threshold) || 0 } },
      });
      onStateChange(next, isAr ? 'تم تحديث حد الشحن المجاني' : 'Free shipping threshold updated');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر الحفظ.');
    }
  };

  const addZone = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>('/api/demo-cms/admin/shipping', authToken, {
        method: 'POST',
        body: { code, nameAr, nameEn: nameEn || nameAr, feeEgp: Number(fee) || 0, etaAr },
      });
      onStateChange(next, isAr ? 'تمت إضافة منطقة الشحن' : 'Shipping zone added');
      setCode('');
      setNameAr('');
      setNameEn('');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذرت الإضافة.');
    }
  };

  const updateZone = async (z: ShippingZone, patch: Partial<ShippingZone>) => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/shipping/${z.id}`, authToken, {
        method: 'PUT',
        body: patch,
      });
      onStateChange(next, isAr ? 'تم تحديث منطقة الشحن' : 'Shipping zone updated');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر التحديث.');
    }
  };

  const deleteZone = async (id: string) => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/shipping/${id}`, authToken, { method: 'DELETE' });
      onStateChange(next, isAr ? 'تم حذف المنطقة' : 'Zone deleted');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر الحذف.');
    }
  };

  return (
    <div className="space-y-6 text-xs">
      <h2 className="font-display text-2xl text-[#F5F1E8]">{isAr ? 'إدارة الشحن والمحافظات' : 'Shipping Zones'}</h2>
      <div className="bg-[#0F0E12] border hairline-gold p-5 flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label className="text-[#C8C1B3] block">{isAr ? 'حد الشحن المجاني (ج.م)' : 'Free Shipping Threshold (EGP)'}</label>
          <input type="number" min={0} value={threshold} onChange={(e) => setThreshold(e.target.value)} className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8] w-48" />
        </div>
        <button type="button" onClick={saveThreshold} className="px-4 py-2 bg-[#C9A45C] text-[#060505] font-semibold cursor-pointer">
          {isAr ? 'حفظ الحد' : 'Save Threshold'}
        </button>
      </div>

      <form onSubmit={addZone} className="bg-[#0F0E12] border hairline-ivory p-5 grid grid-cols-1 md:grid-cols-6 gap-2">
        <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code (ASW)" dir="ltr" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
        <input required value={nameAr} onChange={(e) => setNameAr(e.target.value)} placeholder="اسم المحافظة" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
        <input value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Name EN" dir="ltr" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
        <input type="number" min={0} value={fee} onChange={(e) => setFee(e.target.value)} placeholder="الرسوم" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
        <input value={etaAr} onChange={(e) => setEtaAr(e.target.value)} placeholder="مدة التوصيل" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
        <button type="submit" className="bg-[#C9A45C] text-[#060505] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"><Plus className="w-3.5 h-3.5" /> {isAr ? 'إضافة' : 'Add'}</button>
      </form>

      <div className="bg-[#0F0E12] border hairline-ivory divide-y divide-[#F5F1E8]/10">
        {state.shippingZones.map((z) => (
          <div key={z.id} className="p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-mono text-[#C9A45C] w-12">{z.code}</span>
              <span className="text-[#F5F1E8]">{isAr ? z.nameAr : z.nameEn}</span>
              <span className="text-[#8F897E]">{z.etaAr}</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                defaultValue={z.feeEgp}
                onBlur={(e) => updateZone(z, { feeEgp: Number(e.target.value) || 0 })}
                className="w-24 bg-[#070607] border hairline-ivory px-2 py-1 text-[#F5F1E8] font-mono"
              />
              <button type="button" onClick={() => updateZone(z, { active: !z.active })} className={`px-2.5 py-1 border cursor-pointer ${z.active ? 'border-[#C9A45C] text-[#C9A45C]' : 'hairline-ivory text-[#8F897E]'}`}>
                {z.active ? (isAr ? 'مفعل' : 'Active') : (isAr ? 'معطل' : 'Off')}
              </button>
              <button type="button" onClick={() => deleteZone(z.id)} className="p-1.5 border hairline-ivory text-red-300 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const PaymentsPanel: React.FC<PanelBaseProps> = ({
  lang,
  authToken,
  state,
  onStateChange,
  onError,
}) => {
  const isAr = lang === 'ar';
  const [pc, setPc] = useState<DemoPaymentConfig>(state.paymentConfig);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>('/api/demo-cms/admin/settings', authToken, {
        method: 'PUT',
        body: { paymentConfig: pc },
      });
      onStateChange(next, isAr ? 'تم حفظ إعدادات الدفع التجريبي' : 'Demo payment settings saved');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر الحفظ.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 text-xs">
      <h2 className="font-display text-2xl text-[#F5F1E8]">{isAr ? 'إدارة الدفع (وضع تجريبي آمن)' : 'Demo Payment Settings'}</h2>
      <div className="bg-amber-950/30 border border-amber-500/40 p-4 text-amber-200 flex items-start gap-3">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <p>{isAr ? 'الدفع الإلكتروني الحقيقي معطل بالكامل في النسخة التجريبية لحماية المستخدمين. يتم تسجيل الطلبات بنظام الدفع عند الاستلام التجريبي فقط دون أي خصم مالي.' : 'Live online payments are strictly disabled in demo mode. Orders use Cash-on-Delivery (Demo) only.'}</p>
      </div>
      <div className="bg-[#0F0E12] border hairline-gold p-5 space-y-4">
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 cursor-pointer text-[#F5F1E8]">
            <input type="checkbox" checked={pc.codDemoEnabled} onChange={(e) => setPc({ ...pc, codDemoEnabled: e.target.checked })} className="accent-[#C9A45C]" />
            <span>{isAr ? 'تفعيل الدفع عند الاستلام (تجريبي)' : 'Enable COD (Demo)'}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-[#F5F1E8]">
            <input type="checkbox" checked={pc.allowCoupons} onChange={(e) => setPc({ ...pc, allowCoupons: e.target.checked })} className="accent-[#C9A45C]" />
            <span>{isAr ? 'السماح باستخدام أكواد الخصم في السلة' : 'Allow Coupons at Checkout'}</span>
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input value={pc.codTitleAr} onChange={(e) => setPc({ ...pc, codTitleAr: e.target.value })} placeholder="عنوان طريقة الدفع (عربي)" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
          <input value={pc.codTitleEn} onChange={(e) => setPc({ ...pc, codTitleEn: e.target.value })} placeholder="Title (EN)" dir="ltr" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
          <textarea rows={2} value={pc.codDescAr} onChange={(e) => setPc({ ...pc, codDescAr: e.target.value })} placeholder="وصف طريقة الدفع (عربي)" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
          <textarea rows={2} value={pc.demoNoticeAr} onChange={(e) => setPc({ ...pc, demoNoticeAr: e.target.value })} placeholder="تنبيه النسخة التجريبية" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
        </div>
        <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#C9A45C] text-[#060505] font-semibold cursor-pointer">
          <Save className="w-4 h-4" />
          <span>{isAr ? 'حفظ إعدادات الدفع' : 'Save Payment Settings'}</span>
        </button>
      </div>
    </form>
  );
};

/* =========================================================================
 * 9. CUSTOMERS & ACCOUNTS PANEL
 * ========================================================================= */
export const CustomersPanel: React.FC<PanelBaseProps> = ({
  lang,
  authToken,
  state,
  onStateChange,
  onError,
}) => {
  const isAr = lang === 'ar';
  const [query, setQuery] = useState('');
  const filtered = state.customers.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [c.name, c.phone, c.email || ''].some((v) => v.toLowerCase().includes(q));
  });

  const toggleActive = async (id: string, active: boolean) => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/customers/${id}`, authToken, {
        method: 'PATCH',
        body: { active },
      });
      onStateChange(next, isAr ? 'تم تحديث حالة العميل' : 'Customer updated');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر التحديث.');
    }
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl text-[#F5F1E8]">{isAr ? `العملاء (${state.customers.length})` : `Customers (${state.customers.length})`}</h2>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={isAr ? 'ابحث بالاسم أو الهاتف أو البريد...' : 'Search name, phone, email...'} className="bg-[#0F0E12] border hairline-ivory px-3 py-2 text-[#F5F1E8] w-64" />
      </div>
      <div className="bg-[#0F0E12] border hairline-ivory overflow-x-auto">
        <table className="w-full text-start">
          <thead className="border-b hairline-ivory text-[#C9A45C]">
            <tr>
              <th className="p-3 text-start">{isAr ? 'العميل' : 'Customer'}</th>
              <th className="p-3 text-start">{isAr ? 'الهاتف' : 'Phone'}</th>
              <th className="p-3 text-start">{isAr ? 'النوع' : 'Type'}</th>
              <th className="p-3 text-start">{isAr ? 'الطلبات' : 'Orders'}</th>
              <th className="p-3 text-start">{isAr ? 'إجمالي الإنفاق' : 'Spent'}</th>
              <th className="p-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F5F1E8]/10">
            {filtered.map((c) => (
              <tr key={c.id}>
                <td className="p-3">
                  <p className="text-[#F5F1E8] font-medium">{c.name}</p>
                  <p className="text-[11px] text-[#8F897E]" dir="ltr">{c.email || '—'}</p>
                </td>
                <td className="p-3 font-mono text-[#C8C1B3]" dir="ltr">{c.phone}</td>
                <td className="p-3 text-[#8F897E]">{c.hasAccount ? (isAr ? 'حساب مسجل' : 'Registered') : (isAr ? 'ضيف' : 'Guest')}</td>
                <td className="p-3 font-mono text-[#F5F1E8]">{c.orderCount}</td>
                <td className="p-3 font-mono text-[#C9A45C]">{formatEgp(c.totalSpentEgp, lang)}</td>
                <td className="p-3">
                  <button type="button" onClick={() => toggleActive(c.id, !c.active)} className={`px-2.5 py-1 border cursor-pointer ${c.active ? 'border-[#C9A45C] text-[#C9A45C]' : 'border-red-500/40 text-red-300'}`}>
                    {c.active ? (isAr ? 'نشط' : 'Active') : (isAr ? 'موقوف' : 'Disabled')}
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={6} className="p-6 text-center text-[#8F897E]">{isAr ? 'لا يوجد عملاء مطابقون.' : 'No customers found.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* =========================================================================
 * 14. GENERAL STORE SETTINGS + SAFE RESET DEMO DATA
 * ========================================================================= */
export const GeneralSettingsResetPanel: React.FC<PanelBaseProps> = ({
  lang,
  authToken,
  state,
  onStateChange,
  onError,
}) => {
  const isAr = lang === 'ar';
  const [s, setS] = useState<DemoStoreSettings>(state.settings);
  const [saving, setSaving] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [confirmWord, setConfirmWord] = useState('');
  const [resetting, setResetting] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>('/api/demo-cms/admin/settings', authToken, {
        method: 'PUT',
        body: { settings: s },
      });
      onStateChange(next, isAr ? 'تم حفظ الإعدادات العامة للمتجر' : 'General settings saved');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر الحفظ.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    if (confirmWord.trim().toUpperCase() !== 'RESET') return;
    setResetting(true);
    try {
      const res = await adminCmsRequest<{ ok: true; state: AdminDemoCmsStatePayload }>(
        '/api/demo-cms/admin/reset',
        authToken,
        { method: 'POST', body: { confirm: 'RESET_SUVARI_DEMO' } }
      );
      onStateChange(res.state, isAr ? 'تمت إعادة ضبط البيانات التجريبية بنجاح مع الإبقاء على حساب المسؤول' : 'Demo data reset cleanly (admin preserved)');
      setShowResetModal(false);
      setConfirmWord('');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذرت إعادة الضبط.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      <form onSubmit={handleSave} className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-2xl text-[#F5F1E8]">{isAr ? 'إعدادات المتجر العامة' : 'General Store Settings'}</h2>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#C9A45C] text-[#060505] font-semibold cursor-pointer">
            <Save className="w-4 h-4" />
            <span>{isAr ? 'حفظ الإعدادات' : 'Save Settings'}</span>
          </button>
        </div>
        <div className="bg-[#0F0E12] border hairline-gold p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1"><label className="text-[#8F897E]">البريد الإلكتروني</label><input value={s.contactEmail} onChange={(e) => setS({ ...s, contactEmail: e.target.value })} dir="ltr" className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" /></div>
          <div className="space-y-1"><label className="text-[#8F897E]">رقم الهاتف</label><input value={s.contactPhone} onChange={(e) => setS({ ...s, contactPhone: e.target.value })} dir="ltr" className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" /></div>
          <div className="space-y-1"><label className="text-[#8F897E]">رقم واتساب (wa.me)</label><input value={s.whatsappNumber} onChange={(e) => setS({ ...s, whatsappNumber: e.target.value })} dir="ltr" className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" /></div>
          <div className="space-y-1"><label className="text-[#8F897E]">اللغة الافتراضية</label><select value={s.defaultLanguage} onChange={(e) => setS({ ...s, defaultLanguage: e.target.value === 'en' ? 'en' : 'ar' })} className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]"><option value="ar">العربية</option><option value="en">English</option></select></div>
          <div className="space-y-1"><label className="text-[#8F897E]">العنوان (عربي)</label><input value={s.addressAr} onChange={(e) => setS({ ...s, addressAr: e.target.value })} className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" /></div>
          <div className="space-y-1"><label className="text-[#8F897E]">العنوان (EN)</label><input value={s.addressEn} onChange={(e) => setS({ ...s, addressEn: e.target.value })} dir="ltr" className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" /></div>
          <div className="space-y-1"><label className="text-[#8F897E]">Instagram URL</label><input value={s.instagramUrl || ''} onChange={(e) => setS({ ...s, instagramUrl: e.target.value })} dir="ltr" className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" /></div>
          <div className="space-y-1"><label className="text-[#8F897E]">Facebook URL</label><input value={s.facebookUrl || ''} onChange={(e) => setS({ ...s, facebookUrl: e.target.value })} dir="ltr" className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" /></div>
          <div className="space-y-1"><label className="text-[#8F897E]">TikTok URL</label><input value={s.tiktokUrl || ''} onChange={(e) => setS({ ...s, tiktokUrl: e.target.value })} dir="ltr" className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" /></div>
          <div className="space-y-1"><label className="text-[#8F897E]">نص الحقوق (عربي)</label><input value={s.copyrightAr} onChange={(e) => setS({ ...s, copyrightAr: e.target.value })} className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" /></div>
          <div className="md:col-span-2 space-y-1"><label className="text-[#8F897E]">الرسالة الترحيبية</label><input value={s.welcomeMessageAr} onChange={(e) => setS({ ...s, welcomeMessageAr: e.target.value })} className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" /></div>
        </div>
      </form>

      {/* Safe Demo Reset */}
      <div className="bg-red-950/20 border border-red-500/40 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-red-200 flex items-center gap-2">
            <RotateCcw className="w-4 h-4" />
            <span>{isAr ? 'إعادة ضبط البيانات التجريبية (Reset Demo Data)' : 'Reset Demo Data'}</span>
          </h3>
          <p className="text-[#C8C1B3]">
            {isAr
              ? 'يعيد هذا الإجراء بيانات المتجر التجريبي فقط إلى الحالة الافتراضية، مع الحفاظ الكامل على حساب المسؤول وبيانات الإنتاج/Firebase دون أي مساس.'
              : 'Resets only isolated demo data back to defaults while keeping your admin account and production/Firebase untouched.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowResetModal(true)}
          className="px-4 py-2 border border-red-400/70 text-red-200 hover:bg-red-500/20 cursor-pointer"
        >
          {isAr ? 'إعادة ضبط التجريبي' : 'Reset Demo'}
        </button>
      </div>

      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#0F0E12] border border-red-500/50 max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-red-200">{isAr ? 'تأكيد إعادة ضبط المتجر التجريبي' : 'Confirm Demo Reset'}</h3>
            <p className="text-[#C8C1B3]">
              {isAr ? 'اكتب كلمة RESET للتأكيد. لن تتأثر بيانات Firebase أو الإنتاج أو حساب دخول المسؤول.' : 'Type RESET to confirm. Production/Firebase and admin login remain intact.'}
            </p>
            <input
              value={confirmWord}
              onChange={(e) => setConfirmWord(e.target.value)}
              placeholder="RESET"
              dir="ltr"
              className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8] font-mono"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => { setShowResetModal(false); setConfirmWord(''); }} className="px-4 py-2 border hairline-ivory text-[#C8C1B3] cursor-pointer">{isAr ? 'إلغاء' : 'Cancel'}</button>
              <button
                type="button"
                disabled={resetting || confirmWord.trim().toUpperCase() !== 'RESET'}
                onClick={handleConfirmReset}
                className="px-4 py-2 bg-red-600 text-white font-semibold disabled:opacity-40 cursor-pointer"
              >
                {resetting ? '...' : isAr ? 'تأكيد إعادة الضبط' : 'Confirm Reset'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* =========================================================================
 * 16. ADMIN ACCOUNTS & AUDIT LOG PANEL
 * ========================================================================= */
export const AdminAccountsAuditPanel: React.FC<PanelBaseProps> = ({
  lang,
  authToken,
  state,
  onStateChange,
  onError,
}) => {
  const isAr = lang === 'ar';
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AdminRole>('manager');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>('/api/demo-cms/admin/admins', authToken, {
        method: 'POST',
        body: { username, displayName: displayName || username, password, role },
      });
      onStateChange(next, isAr ? 'تم إنشاء حساب المسؤول بنجاح' : 'Admin account created');
      setUsername('');
      setDisplayName('');
      setPassword('');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر إنشاء الحساب.');
    }
  };

  const toggleActive = async (id: string, active: boolean) => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/admins/${id}`, authToken, {
        method: 'PATCH',
        body: { active },
      });
      onStateChange(next, isAr ? 'تم تحديث الحساب' : 'Admin updated');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر التحديث.');
    }
  };

  return (
    <div className="space-y-6 text-xs">
      <h2 className="font-display text-2xl text-[#F5F1E8] flex items-center gap-2">
        <ShieldCheck className="w-5 h-5 text-[#C9A45C]" />
        <span>{isAr ? 'حسابات وصلاحيات المسؤولين وسجل التعديلات' : 'Admin Accounts & Audit Log'}</span>
      </h2>

      <form onSubmit={handleCreate} className="bg-[#0F0E12] border hairline-gold p-5 grid grid-cols-1 md:grid-cols-5 gap-2">
        <input required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" dir="ltr" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder={isAr ? 'الاسم المعروض' : 'Display name'} className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
        <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={isAr ? 'كلمة المرور (6+)' : 'Password (6+)'} dir="ltr" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
        <select value={role} onChange={(e) => setRole(e.target.value as AdminRole)} className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]">
          <option value="super_admin">Super Admin</option>
          <option value="manager">Manager</option>
          <option value="staff">Staff</option>
        </select>
        <button type="submit" className="bg-[#C9A45C] text-[#060505] font-semibold cursor-pointer">+ {isAr ? 'إضافة مسؤول' : 'Add Admin'}</button>
      </form>

      <div className="bg-[#0F0E12] border hairline-ivory divide-y divide-[#F5F1E8]/10">
        {state.admins.map((a) => (
          <div key={a.id} className="p-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[#F5F1E8] font-medium">{a.displayName} <span className="text-[#C9A45C] font-mono">(@{a.username})</span></p>
              <p className="text-[11px] text-[#8F897E]">{a.role}</p>
            </div>
            <button type="button" onClick={() => toggleActive(a.id, !a.active)} className={`px-2.5 py-1 border cursor-pointer ${a.active ? 'border-[#C9A45C] text-[#C9A45C]' : 'border-red-500/40 text-red-300'}`}>
              {a.active ? (isAr ? 'مفعل' : 'Active') : (isAr ? 'معطل' : 'Disabled')}
            </button>
          </div>
        ))}
      </div>

      <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#C9A45C]">{isAr ? 'سجل آخر التعديلات (Audit Log)' : 'Recent Audit Log'}</h3>
        <div className="max-h-72 overflow-y-auto divide-y divide-[#F5F1E8]/10">
          {state.auditLogs.slice(0, 40).map((log) => (
            <div key={log.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#C9A45C] shrink-0" />
                <span className="text-[#F5F1E8] truncate">{log.summary}</span>
                <span className="text-[10px] text-[#8F897E] font-mono">({log.action})</span>
              </div>
              <span className="text-[10px] text-[#8F897E] font-mono">{log.actor} · {new Date(log.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
