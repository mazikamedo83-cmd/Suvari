import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import {
  Category,
  Language,
  OccasionCollection,
  Product,
  RewardCampaignConfig,
  StorefrontRoute,
  StoreSettings,
} from '../../types/index.ts';
import { DemoHomepageConfig, HomepageSectionId } from '../../types/demoCms.ts';
import { COPY } from '../../i18n/translations.ts';
import { SUVARI_MEDIA } from '../../data/seedCatalog.ts';
import { ProductCard } from '../ProductCard.tsx';
import { ImageWithFallback } from '../ImageWithFallback.tsx';
import { SuvariCinematicFilm } from '../three/SuvariCinematicFilm.tsx';

gsap.registerPlugin(ScrollTrigger);

interface HomePageProps {
  lang: Language;
  settings: StoreSettings | null;
  homepage?: DemoHomepageConfig | null;
  categories: Category[];
  occasions?: OccasionCollection[];
  rewardConfig?: RewardCampaignConfig;
  products: Product[];
  loading: boolean;
  onNavigate: (route: StorefrontRoute) => void;
  onQuickAdd: (product: Product) => void;
}

const DEFAULT_ORDER: HomepageSectionId[] = [
  'hero',
  'banners',
  'categories',
  'occasions',
  'featured',
  'offers',
  'rewards',
  'story',
  'fitting',
];

export const HomePage: React.FC<HomePageProps> = ({
  lang,
  settings,
  homepage,
  categories,
  occasions = [],
  rewardConfig,
  products,
  loading,
  onNavigate,
  onQuickAdd,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const t = COPY[lang];
  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !rootRef.current) return;

    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('.suvari-chapter').forEach((el) => {
        gsap.from(el, {
          y: 28,
          opacity: 0,
          duration: 0.72,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: el,
            start: 'top 86%',
            once: true,
          },
        });
      });
    }, rootRef);

    return () => ctx.revert();
  }, [products.length]);

  const featuredProducts = products.filter((p) => p.featured).slice(0, 6);
  const displayedProducts = featuredProducts.length > 0 ? featuredProducts : products.slice(0, 6);
  const featuredOccasions = occasions
    .filter((o) => o.active && o.featured)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .slice(0, 6);
  const offerProducts = products
    .filter((p) => p.compareAtPrice && p.compareAtPrice > p.sellingPrice)
    .slice(0, 6);
  const activeCategories = [...categories]
    .filter((c) => c.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const getCategoryLabel = (slug: string) => {
    const cat = categories.find((c) => c.slug === slug);
    if (!cat) return slug;
    return isAr ? cat.nameAr : cat.nameEn;
  };

  const lookbookPanels = [
    {
      title: isAr ? 'بدل كلاسيك فاخرة' : 'Classic Suits',
      meta: isAr ? 'صوف إيطالي · قصّة مظبوطة' : 'Italian Wool · Clean Fit',
      img: SUVARI_MEDIA.jacketHero,
    },
    {
      title: isAr ? 'بدل ثلاث قطع' : 'Three-Piece Suits',
      meta: isAr ? 'جاكيت + صديري + بنطلون' : 'Jacket · Waistcoat · Trousers',
      img: SUVARI_MEDIA.waistcoatHero,
    },
    {
      title: isAr ? 'توكسيدو سهرات' : 'Evening Tuxedos',
      meta: isAr ? 'ياقة ساتان · شياكة الحفلات' : 'Silk Satin Lapel · Formal Style',
      img: SUVARI_MEDIA.suitCuffModel,
    },
  ];

  const orderedSections: Array<{ id: HomepageSectionId; enabled: boolean }> = homepage?.sections?.length
    ? [...homepage.sections].sort((a, b) => a.sortOrder - b.sortOrder).map((s) => ({ id: s.id, enabled: s.enabled }))
    : DEFAULT_ORDER.map((id) => ({ id, enabled: true }));

  const storyChapters = homepage?.storyChapters?.length
    ? homepage.storyChapters.map((c) => ({
        index: c.index,
        title: isAr ? c.titleAr : c.titleEn,
        body: isAr ? c.bodyAr : c.bodyEn,
      }))
    : t.story.chapters;

  const renderBannerCta = (target: string) => {
    if (target === 'offers') onNavigate({ page: 'collections', filter: 'offers' });
    else if (target === 'fitting') onNavigate({ page: 'fitting' });
    else if (target === 'track') onNavigate({ page: 'track' });
    else if (target === 'about') onNavigate({ page: 'about' });
    else if (target === 'contact') onNavigate({ page: 'contact' });
    else onNavigate({ page: 'collections' });
  };

  const renderSection = (id: HomepageSectionId) => {
    switch (id) {
      case 'hero':
        return (
          <SuvariCinematicFilm
            key="sec-hero"
            lang={lang}
            heroImageUrl={settings?.heroImageUrl}
            heroCopyOverride={homepage?.heroCopy}
            onNavigate={onNavigate}
          />
        );

      case 'banners': {
        const activeBanners = (homepage?.banners || []).filter((b) => b.active);
        if (activeBanners.length === 0) return null;
        return (
          <section key="sec-banners" className="max-w-7xl mx-auto px-5 md:px-10 pt-14 pb-4 space-y-6">
            {activeBanners.map((b) => {
              const vis = b.device === 'desktop' ? 'hidden md:grid' : b.device === 'mobile' ? 'grid md:hidden' : 'grid';
              return (
                <div key={b.id} className={`${vis} grid-cols-1 md:grid-cols-12 border hairline-gold bg-[#0E0D11] overflow-hidden`}>
                  {b.imageUrl && (
                    <div className="md:col-span-5 aspect-[16/10] md:aspect-auto md:min-h-[260px] overflow-hidden bg-[#070607]">
                      <ImageWithFallback src={b.imageUrl} alt={isAr ? b.titleAr : b.titleEn} className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className={`${b.imageUrl ? 'md:col-span-7' : 'md:col-span-12'} p-7 md:p-10 flex flex-col justify-center gap-4`}>
                    <h2 className="font-display text-2xl md:text-4xl text-[#F5F1E8]">{isAr ? b.titleAr : b.titleEn}</h2>
                    <p className="text-xs md:text-sm text-[#C8C1B3] max-w-xl leading-relaxed">{isAr ? b.subtitleAr : b.subtitleEn}</p>
                    <div>
                      <button
                        type="button"
                        onClick={() => renderBannerCta(b.ctaTarget)}
                        className="px-7 py-3 bg-[#C9A45C] text-[#09090B] text-xs font-semibold hover:bg-[#DFBF7E] transition-colors cursor-pointer"
                      >
                        {isAr ? b.ctaLabelAr : b.ctaLabelEn}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        );
      }

      case 'categories':
        if (activeCategories.length === 0) return null;
        return (
          <section key="sec-categories" className="max-w-7xl mx-auto px-5 md:px-10 pt-16 pb-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 border-b hairline-ivory pb-4">
              <div>
                <p className="text-[11px] tracking-[0.26em] uppercase text-[#C9A45C] mb-1.5">
                  {isAr ? homepage?.categoriesKickerAr || 'أقسام الدار' : homepage?.categoriesKickerEn || 'Departments'}
                </p>
                <h2 className="font-display text-3xl md:text-4xl text-[#F5F1E8]">
                  {isAr ? homepage?.categoriesTitleAr || 'تسوّق حسب القسم' : homepage?.categoriesTitleEn || 'Shop by Category'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'collections' })}
                className="inline-flex items-center gap-2 text-xs tracking-[0.18em] uppercase text-[#C9A45C] hover:text-[#DFBF7E] whitespace-nowrap cursor-pointer"
              >
                <span>{isAr ? 'عرض الكل' : 'View All'}</span>
                <ArrowIcon className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {activeCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onNavigate({ page: 'collections', category: cat.slug })}
                  className="group bg-[#0E0D11] border hairline-ivory hover:border-[#C9A45C] transition-colors text-start overflow-hidden cursor-pointer flex flex-col"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#080709]">
                    {cat.imageUrl ? (
                      <ImageWithFallback
                        src={cat.imageUrl}
                        alt={isAr ? cat.nameAr : cat.nameEn}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.05]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-[#C9A45C]/60">
                        {isAr ? cat.nameAr : cat.nameEn}
                      </div>
                    )}
                  </div>
                  <div className="p-3.5 border-t hairline-ivory">
                    <p className="text-sm font-medium text-[#F5F1E8] group-hover:text-[#C9A45C] transition-colors truncate">
                      {isAr ? cat.nameAr : cat.nameEn}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        );

      case 'occasions':
        if (featuredOccasions.length === 0) return null;
        return (
          <section key="sec-occasions" className="max-w-7xl mx-auto px-5 md:px-10 pt-20 pb-8 bg-[#050404]">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10 border-b hairline-ivory pb-5">
              <div>
                <p className="text-[11px] tracking-[0.26em] uppercase text-[#C9A45C] mb-2">
                  {isAr ? homepage?.occasionsKickerAr || 'إطلالتك حسب المناسبة' : homepage?.occasionsKickerEn || 'Curated Dressing'}
                </p>
                <h2 className="font-display text-3xl md:text-5xl text-[#F5F1E8]">
                  {isAr ? homepage?.occasionsTitleAr || 'تسوّق حسب مناسبتك' : homepage?.occasionsTitleEn || 'Shop by Occasion'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'collections' })}
                className="inline-flex items-center gap-2 text-xs tracking-[0.18em] uppercase text-[#C9A45C] hover:text-[#DFBF7E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{isAr ? 'عرض كل التشكيلات' : 'Explore All'}</span>
                <ArrowIcon className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6">
              {featuredOccasions.map((occ) => (
                <button
                  key={occ.id}
                  type="button"
                  onClick={() => onNavigate({ page: 'collections', occasion: occ.slug })}
                  className="group relative aspect-[4/3] overflow-hidden border hairline-ivory hover:border-[#C9A45C] bg-[#0B0A0D] text-start cursor-pointer transition-colors"
                >
                  <ImageWithFallback
                    src={occ.coverImageUrl}
                    alt={isAr ? occ.nameAr : occ.nameEn}
                    className="w-full h-full object-cover object-top transition-transform duration-700 group-hover:scale-[1.04]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-5 space-y-1">
                    <h3 className="font-display text-2xl text-[#F5F1E8] group-hover:text-[#C9A45C] transition-colors">
                      {isAr ? occ.nameAr : occ.nameEn}
                    </h3>
                    <p className="text-xs text-[#C8C1B3] line-clamp-2">
                      {isAr ? occ.descriptionAr : occ.descriptionEn}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        );

      case 'featured':
        return (
          <section key="sec-featured" className="max-w-7xl mx-auto px-5 md:px-10 py-20 md:py-24 bg-[#050404]">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12 border-b hairline-ivory pb-6">
              <div>
                <p className="text-[11px] tracking-[0.26em] uppercase text-[#C9A45C] mb-2">
                  {isAr ? homepage?.featuredKickerAr || 'تشكيلة SUVARI' : homepage?.featuredKickerEn || 'SUVARI Collection'}
                </p>
                <h2 className="font-display text-3xl md:text-5xl text-[#F5F1E8] mb-2">
                  {isAr ? homepage?.featuredTitleAr || t.catalog.title : homepage?.featuredTitleEn || t.catalog.title}
                </h2>
                <p className="text-sm text-[#8F897E] max-w-xl">
                  {isAr ? homepage?.featuredSubtitleAr || t.catalog.subtitle : homepage?.featuredSubtitleEn || t.catalog.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'collections' })}
                className="inline-flex items-center gap-2 text-xs tracking-[0.18em] uppercase text-[#C9A45C] hover:text-[#DFBF7E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t.hero.primaryCta}</span>
                <ArrowIcon className="w-4 h-4" />
              </button>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="aspect-[4/3] bg-[#100F12] border hairline-ivory animate-pulse" />
                ))}
              </div>
            ) : displayedProducts.length === 0 ? (
              <div className="space-y-10">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
                  {lookbookPanels.map((panel) => (
                    <button
                      key={panel.title}
                      type="button"
                      onClick={() => onNavigate({ page: 'fitting' })}
                      className="group text-start flex flex-col bg-[#0C0B0D] border hairline-ivory hover:border-[#C9A45C]/55 transition-colors cursor-pointer"
                    >
                      <div className="aspect-[4/5] w-full overflow-hidden bg-[#090809]">
                        <ImageWithFallback
                          src={panel.img}
                          alt={panel.title}
                          className="w-full h-full object-cover object-top transition-transform duration-700 group-hover:scale-[1.03]"
                        />
                      </div>
                      <div className="p-5 border-t hairline-ivory space-y-1">
                        <h3 className="font-display text-2xl text-[#F5F1E8] group-hover:text-[#C9A45C] transition-colors">
                          {panel.title}
                        </h3>
                        <p className="text-xs text-[#8F897E]">{panel.meta}</p>
                      </div>
                    </button>
                  ))}
                </div>
                <div className="border hairline-gold bg-[#0C0B0D] p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <p className="text-xs md:text-sm text-[#C8C1B3] max-w-2xl">{t.catalog.emptyStore}</p>
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'admin' })}
                    className="px-6 py-2.5 border border-[#C9A45C] text-[#C9A45C] text-xs tracking-[0.18em] uppercase hover:bg-[#C9A45C] hover:text-[#060505] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.nav.admin}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
                {displayedProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    categoryName={getCategoryLabel(product.categorySlug)}
                    lang={lang}
                    onSelect={(slug) => onNavigate({ page: 'product', slug })}
                    onQuickAdd={onQuickAdd}
                  />
                ))}
              </div>
            )}
          </section>
        );

      case 'offers':
        if (offerProducts.length === 0) return null;
        return (
          <section key="sec-offers" className="max-w-7xl mx-auto px-5 md:px-10 pb-20">
            <div className="flex items-end justify-between gap-4 mb-8 border-b hairline-ivory pb-4">
              <h2 className="font-display text-3xl text-[#F5F1E8]">
                {isAr ? homepage?.offersTitleAr || 'العروض الحالية' : homepage?.offersTitleEn || 'Current Offers'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'collections', filter: 'offers' })}
                className="text-xs text-[#C9A45C] hover:underline cursor-pointer"
              >
                {isAr ? 'كل العروض' : 'View All Offers'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {offerProducts.slice(0, 3).map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  categoryName={getCategoryLabel(product.categorySlug)}
                  lang={lang}
                  onSelect={(slug) => onNavigate({ page: 'product', slug })}
                  onQuickAdd={onQuickAdd}
                />
              ))}
            </div>
          </section>
        );

      case 'rewards':
        if (!rewardConfig?.enabled) return null;
        return (
          <section key="sec-rewards" className="max-w-7xl mx-auto px-5 md:px-10 pb-16">
            <div className="border hairline-gold bg-[#0E0D11] px-7 py-10 md:px-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <p className="text-[11px] tracking-[0.24em] uppercase text-[#C9A45C]">
                  {isAr ? 'برنامج ولاء SUVARI' : 'SUVARI Rewards'}
                </p>
                <h2 className="font-display text-2xl md:text-4xl text-[#F5F1E8]">
                  {isAr
                    ? `اشترِ ${rewardConfig.requiredSuitCount} بدل واحصل على كود خصم ${rewardConfig.rewardType === 'percentage' ? `${rewardConfig.rewardValue}%` : `${rewardConfig.rewardValue} ج.م`}`
                    : `Buy ${rewardConfig.requiredSuitCount} Qualifying Suits — Earn ${rewardConfig.rewardType === 'percentage' ? `${rewardConfig.rewardValue}%` : `${rewardConfig.rewardValue} EGP`} Off`}
                </h2>
                <p className="text-xs md:text-sm text-[#C8C1B3] leading-relaxed">
                  {isAr
                    ? 'مشترياتك بتتجمع تلقائياً برقم هاتفك عبر الطلبات المكتملة، وأول ما توصل للعدد المطلوب بيصدرلك كود خصم فريد لمرة واحدة.'
                    : 'Qualifying purchases accumulate across delivered orders linked to your phone number, issuing a unique single-use coupon automatically.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'collections' })}
                className="px-7 py-3.5 bg-[#C9A45C] text-[#09090B] text-xs font-semibold hover:bg-[#DFBF7E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isAr ? 'ابدأ التسوق' : 'Shop Suits'}
              </button>
            </div>
          </section>
        );

      case 'story':
        return (
          <section key="sec-story" id="craftsmanship" className="max-w-7xl mx-auto px-5 md:px-10 py-20 md:py-24 border-t hairline-ivory">
            <div className="max-w-2xl mb-14">
              <p className="text-[11px] tracking-[0.26em] uppercase text-[#C9A45C] mb-2">
                {isAr ? homepage?.storyKickerAr || 'مميزات SUVARI' : homepage?.storyKickerEn || 'Why SUVARI'}
              </p>
              <h2 className="font-display text-3xl md:text-4xl text-[#F5F1E8] mb-3">
                {isAr ? homepage?.storyTitleAr || t.story.sectionTitle : homepage?.storyTitleEn || t.story.sectionTitle}
              </h2>
              <p className="text-sm md:text-[15px] text-[#8F897E] leading-relaxed">
                {isAr ? homepage?.storySubtitleAr || t.story.sectionSubtitle : homepage?.storySubtitleEn || t.story.sectionSubtitle}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 border-t hairline-gold pt-10">
              {storyChapters.map((ch) => (
                <div key={ch.index} className="suvari-chapter flex flex-col gap-3">
                  <span className="font-mono text-xs text-[#C9A45C] tabular-nums">{ch.index}</span>
                  <h3 className="font-display text-2xl text-[#F5F1E8]">{ch.title}</h3>
                  <p className="text-sm text-[#C8C1B3] leading-relaxed">{ch.body}</p>
                </div>
              ))}
            </div>
          </section>
        );

      case 'fitting':
        return (
          <section key="sec-fitting" className="max-w-7xl mx-auto px-5 md:px-10 pb-20">
            <div className="suvari-chapter border hairline-gold bg-[#0C0B0D] px-7 py-12 md:px-14 md:py-16 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="max-w-xl space-y-3">
                <p className="text-[11px] tracking-[0.26em] uppercase text-[#C9A45C]">
                  {isAr ? homepage?.fittingKickerAr || t.fitting.kicker : homepage?.fittingKickerEn || t.fitting.kicker}
                </p>
                <h2 className="font-display text-3xl md:text-5xl text-[#F5F1E8] leading-[1.06]">
                  {isAr ? homepage?.fittingTitleAr || t.film.finale.lines.join(' ') : homepage?.fittingTitleEn || t.film.finale.lines.join(' ')}
                </h2>
                <p className="text-sm text-[#C8C1B3] leading-relaxed">
                  {isAr ? homepage?.fittingBodyAr || t.fitting.subtitle : homepage?.fittingBodyEn || t.fitting.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'fitting' })}
                className="px-9 py-4 border border-[#C9A45C] text-[#F5F1E8] text-xs tracking-[0.24em] uppercase hover:bg-[#C9A45C] hover:text-[#060505] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isAr ? homepage?.fittingCtaAr || t.nav.fitting : homepage?.fittingCtaEn || t.nav.fitting}
              </button>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <div ref={rootRef} className="w-full bg-[#050404]">
      {orderedSections.filter((s) => s.enabled).map((s) => renderSection(s.id))}
    </div>
  );
};
