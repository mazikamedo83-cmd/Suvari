import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { EGYPT_GOVERNORATES } from '../data/egyptGovernorates.ts';
import {
  DEFAULT_STORE_SETTINGS,
  SEED_CATEGORIES,
  SEED_PRIVATE_PRODUCTS,
  SEED_PROMOTIONS,
  SEED_PUBLIC_PRODUCTS,
  SUVARI_MEDIA,
} from '../data/seedCatalog.ts';
import { COPY } from '../i18n/translations.ts';
import {
  AdminDemoCmsStatePayload,
  DemoBanner,
  DemoCmsStore,
  DemoFooterLink,
  DemoHeroCopyOverride,
  DemoOrder,
  DemoOrderItem,
  DemoProduct,
  HomepageSectionConfig,
  PublicDemoCmsPayload,
} from '../types/demoCms.ts';
import { Category, MediaAsset, OccasionCollection, Promotion, ShippingZone, SizeChart, WarehouseLocation } from '../types/index.ts';

const DEMO_DIR_NAME = '.demo-data';
const DEMO_FILE_NAME = 'suvari-demo-store.json';

export function getDemoStorePaths(rootDir: string): { baseDir: string; filePath: string } {
  const baseDir = path.resolve(rootDir, DEMO_DIR_NAME);
  const filePath = path.resolve(baseDir, DEMO_FILE_NAME);
  if (!filePath.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid demo store path');
  }
  return { baseDir, filePath };
}

export function isSafeCmsMediaUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  if (!s) return true; // empty allowed for optional slots
  if (s.length > 4_000_000) return false;
  if (s.startsWith('/src/assets/images/') && !s.includes('..')) return true;
  if (s.startsWith('/')) return !s.includes('..') && !s.startsWith('//');
  if (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) return true;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:') return false;
    return true;
  } catch {
    return false;
  }
}

export function isSafeExternalLinkUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  if (!s) return true;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'mailto:' || u.protocol === 'tel:';
  } catch {
    return false;
  }
}

export function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const s = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fallback;
}

export function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function slugifyDemoText(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || `item-${Date.now()}`;
}

export function buildDefaultHeroCopy(): DemoHeroCopyOverride {
  const ar = COPY.ar.film;
  const en = COPY.en.film;
  return {
    opening: {
      kickerAr: ar.opening.kicker,
      kickerEn: en.opening.kicker,
      linesAr: [...ar.opening.lines],
      linesEn: [...en.opening.lines],
    },
    shirt: {
      kickerAr: '',
      kickerEn: '',
      linesAr: [...ar.shirt.lines],
      linesEn: [...en.shirt.lines],
      captionAr: ar.shirt.caption,
      captionEn: en.shirt.caption,
    },
    waistcoat: {
      kickerAr: ar.waistcoat.kicker,
      kickerEn: en.waistcoat.kicker,
      linesAr: [...ar.waistcoat.lines],
      linesEn: [...en.waistcoat.lines],
      bodyAr: ar.waistcoat.body,
      bodyEn: en.waistcoat.body,
      captionAr: ar.waistcoat.caption,
      captionEn: en.waistcoat.caption,
    },
    jacket: {
      kickerAr: '',
      kickerEn: '',
      linesAr: [...ar.jacket.lines],
      linesEn: [...en.jacket.lines],
      captionAr: ar.jacket.caption,
      captionEn: en.jacket.caption,
      rightLinesAr: [...ar.jacket.rightLines],
      rightLinesEn: [...en.jacket.rightLines],
    },
    silhouette: {
      kickerAr: ar.silhouette.kicker,
      kickerEn: en.silhouette.kicker,
      linesAr: [...ar.silhouette.lines],
      linesEn: [...en.silhouette.lines],
    },
    colour: {
      kickerAr: '',
      kickerEn: '',
      linesAr: [...ar.colour.lines],
      linesEn: [...en.colour.lines],
    },
    macro: {
      kickerAr: ar.macro.kicker,
      kickerEn: en.macro.kicker,
      linesAr: [...ar.macro.lines],
      linesEn: [...en.macro.lines],
      bodyAr: ar.macro.body,
      bodyEn: en.macro.body,
      captionAr: ar.macro.caption,
      captionEn: en.macro.caption,
    },
    finale: {
      kickerAr: ar.finale.kicker,
      kickerEn: en.finale.kicker,
      linesAr: [...ar.finale.lines],
      linesEn: [...en.finale.lines],
      bodyAr: ar.finale.body,
      bodyEn: en.finale.body,
    },
    primaryCtaAr: COPY.ar.nav.fitting,
    primaryCtaEn: COPY.en.nav.fitting,
    secondaryCtaAr: COPY.ar.hero.primaryCta,
    secondaryCtaEn: COPY.en.hero.primaryCta,
  };
}

export function buildSeedDemoStore(): DemoCmsStore {
  const now = Date.now();

  const sections: HomepageSectionConfig[] = [
    { id: 'hero', enabled: true, sortOrder: 1, labelAr: 'الافتتاحية السينمائية (Hero)', labelEn: 'Cinematic Hero' },
    { id: 'banners', enabled: true, sortOrder: 2, labelAr: 'بانرات العروض والإعلانات', labelEn: 'Promo Banners' },
    { id: 'categories', enabled: true, sortOrder: 3, labelAr: 'أقسام المتجر', labelEn: 'Shop Categories' },
    { id: 'occasions', enabled: true, sortOrder: 4, labelAr: 'تسوّق حسب المناسبة', labelEn: 'Shop by Occasion' },
    { id: 'featured', enabled: true, sortOrder: 5, labelAr: 'المنتجات المميزة', labelEn: 'Featured Products' },
    { id: 'offers', enabled: true, sortOrder: 6, labelAr: 'العروض الحالية', labelEn: 'Current Offers' },
    { id: 'rewards', enabled: true, sortOrder: 7, labelAr: 'برنامج ولاء SUVARI', labelEn: 'SUVARI Rewards' },
    { id: 'story', enabled: true, sortOrder: 8, labelAr: 'مميزات وقصة البراند', labelEn: 'Brand Story & Pillars' },
    { id: 'fitting', enabled: true, sortOrder: 9, labelAr: 'دعوة غرفة القياس', labelEn: 'Fitting Room CTA' },
  ];

  const baseCategories: Category[] = SEED_CATEGORIES.map((c, idx) => ({
    ...c,
    id: `cat-${c.slug}`,
    sortOrder: idx + 1,
    createdAt: now,
    updatedAt: now,
  }));

  const accessoryCategories: Category[] = [
    {
      id: 'cat-leather-belts',
      slug: 'leather-belts',
      nameAr: 'الأحزمة الجلدية',
      nameEn: 'Leather Belts',
      descriptionAr: 'أحزمة جلد طبيعي بإبزيم معدني أنيق تكمّل البدلة الرسمية والكلاسيك.',
      descriptionEn: 'Full-grain leather dress belts with refined metal buckles.',
      imageUrl: SUVARI_MEDIA.beltOnyx,
      sortOrder: 5,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cat-neckties',
      slug: 'neckties',
      nameAr: 'الكرافتات',
      nameEn: 'Neckties',
      descriptionAr: 'ربطات عنق حرير طبيعي بألوان كلاسيكية ولمعة هادئة.',
      descriptionEn: 'Pure silk neckties woven in timeless formal shades.',
      imageUrl: SUVARI_MEDIA.necktieSilk,
      sortOrder: 6,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cat-lapel-pins',
      slug: 'lapel-pins',
      nameAr: 'دبابيس البدلات',
      nameEn: 'Lapel Pins',
      descriptionAr: 'دبابيس ياقة فاخرة بتشطيب ذهبي ومعدني لإطلالة مميزة.',
      descriptionEn: 'Signature metallic lapel pins crafted for formal jackets.',
      imageUrl: SUVARI_MEDIA.lapelPocket,
      sortOrder: 7,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cat-cufflinks',
      slug: 'cufflinks',
      nameAr: 'أزرار الأكمام',
      nameEn: 'Cufflinks',
      descriptionAr: 'أزرار أكمام أنيقة تناسب القمصان الفرنسية وبدل السهرة.',
      descriptionEn: 'Architectural gold-tone cufflinks made for French-cuff shirts.',
      imageUrl: SUVARI_MEDIA.cufflinksGold,
      sortOrder: 8,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cat-pocket-squares',
      slug: 'pocket-squares',
      nameAr: 'مناديل الجيب',
      nameEn: 'Pocket Squares',
      descriptionAr: 'مناديل جيب حريرية وقطنية بحواف مشغولة تضيف لمسة راقية للجاكيت.',
      descriptionEn: 'Hand-rolled silk pocket squares for tailored suiting.',
      imageUrl: SUVARI_MEDIA.lapelPocket,
      sortOrder: 9,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const categories = [...baseCategories, ...accessoryCategories];

  const suitProducts: DemoProduct[] = SEED_PUBLIC_PRODUCTS.map((p, idx) => {
    const priv = SEED_PRIVATE_PRODUCTS[p.slug];
    return {
      ...p,
      id: `prod-${p.slug}`,
      sortOrder: idx + 1,
      stockQuantity: priv?.stockQuantity ?? 12,
      tryOnEligible: true,
      tryOnCategory: 'tops',
      tryOnGarmentImageUrl: p.images[0],
      occasionSlugs: idx % 2 === 0 ? ['weddings', 'business'] : ['evening', 'formal'],
      isNewArrival: idx < 3,
      isBestSeller: idx === 0 || idx === 2 || idx === 5,
      createdAt: now,
      updatedAt: now,
    };
  });

  const accessoryProducts: DemoProduct[] = [
    {
      id: 'prod-onyx-leather-belt',
      sku: 'SUV-BLT-001',
      slug: 'onyx-italian-leather-belt',
      categorySlug: 'leather-belts',
      nameAr: 'حزام جلد طبيعي أسود أونيكس',
      nameEn: 'Onyx Italian Leather Belt',
      descriptionAr: 'حزام جلد طبيعي أسود ناعم مع إبزيم معدني مطفي يناسب البدل الرسمية والاجتماعات.',
      descriptionEn: 'Smooth full-grain black leather belt finished with a brushed metal buckle.',
      sellingPrice: 1450,
      compareAtPrice: 1750,
      available: true,
      lowStock: false,
      status: 'active',
      featured: false,
      isNewArrival: true,
      isBestSeller: true,
      sortOrder: 7,
      stockQuantity: 30,
      tryOnEligible: false,
      tryOnCategory: 'auto',
      images: [SUVARI_MEDIA.beltOnyx, SUVARI_MEDIA.beltCognac],
      variants: [
        { id: 'v-blt-100', colorNameAr: 'أسود', colorNameEn: 'Onyx Black', colorHex: '#151517', size: '100', skuSuffix: 'BLK-100', available: true, stockQty: 10 },
        { id: 'v-blt-110', colorNameAr: 'أسود', colorNameEn: 'Onyx Black', colorHex: '#151517', size: '110', skuSuffix: 'BLK-110', available: true, stockQty: 12 },
        { id: 'v-blt-115', colorNameAr: 'كونياك', colorNameEn: 'Cognac', colorHex: '#7A4728', size: '115', skuSuffix: 'COG-115', available: true, stockQty: 8 },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-royal-silk-necktie',
      sku: 'SUV-TIE-001',
      slug: 'royal-silk-necktie',
      categorySlug: 'neckties',
      nameAr: 'كرافتة حرير كلاسيك فاخرة',
      nameEn: 'Royal Silk Necktie',
      descriptionAr: 'كرافتة من الحرير الطبيعي بعقدة متماسكة ولمعة راقية تليق بالبدل السوداء والكحلي.',
      descriptionEn: 'Hand-finished silk tie tailored for crisp knots and understated sheen.',
      sellingPrice: 950,
      available: true,
      status: 'active',
      featured: false,
      isNewArrival: true,
      sortOrder: 8,
      stockQuantity: 25,
      tryOnEligible: false,
      tryOnCategory: 'auto',
      images: [SUVARI_MEDIA.necktieSilk],
      variants: [
        { id: 'v-tie-nvy', colorNameAr: 'كحلي داكن', colorNameEn: 'Deep Navy', colorHex: '#162238', size: 'STD', skuSuffix: 'NVY-STD', available: true, stockQty: 15 },
        { id: 'v-tie-gld', colorNameAr: 'ذهبي هادئ', colorNameEn: 'Muted Gold', colorHex: '#A6874A', size: 'STD', skuSuffix: 'GLD-STD', available: true, stockQty: 10 },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-signature-gold-cufflinks',
      sku: 'SUV-CUF-001',
      slug: 'signature-gold-cufflinks',
      categorySlug: 'cufflinks',
      nameAr: 'أزرار أكمام ذهبية SUVARI',
      nameEn: 'Signature Gold Cufflinks',
      descriptionAr: 'أزرار أكمام أنيقة بلمسة ذهبية مصقولة لقمصان الأكمام الفرنسية والمناسبات الرسمية.',
      descriptionEn: 'Polished gold-tone cufflinks crafted to anchor French-cuff shirting.',
      sellingPrice: 1250,
      available: true,
      status: 'active',
      featured: false,
      sortOrder: 9,
      stockQuantity: 20,
      tryOnEligible: false,
      tryOnCategory: 'auto',
      images: [SUVARI_MEDIA.cufflinksGold],
      variants: [
        { id: 'v-cuf-gld', colorNameAr: 'ذهبي', colorNameEn: 'Gold', colorHex: '#C9A45C', size: 'STD', skuSuffix: 'GLD-STD', available: true, stockQty: 20 },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-lapel-pin-pocket-set',
      sku: 'SUV-ACC-001',
      slug: 'lapel-pin-pocket-square-set',
      categorySlug: 'lapel-pins',
      nameAr: 'طقم دبوس ياقة ومنديل جيب حرير',
      nameEn: 'Lapel Pin & Pocket Square Set',
      descriptionAr: 'تفاصيل صغيرة تصنع فرقًا كبيرًا في أناقتك — دبوس بدلة أنيق مع منديل جيب متناسق.',
      descriptionEn: 'Paired metallic lapel pin and silk pocket square for formal tailoring.',
      sellingPrice: 890,
      available: true,
      status: 'active',
      featured: false,
      sortOrder: 10,
      stockQuantity: 22,
      tryOnEligible: false,
      tryOnCategory: 'auto',
      images: [SUVARI_MEDIA.lapelPocket],
      variants: [
        { id: 'v-lpl-gld', colorNameAr: 'ذهبي / عاجي', colorNameEn: 'Gold / Ivory', colorHex: '#C9A45C', size: 'STD', skuSuffix: 'GLD-IVR', available: true, stockQty: 22 },
      ],
      createdAt: now,
      updatedAt: now,
    },
  ];

  const products = [...suitProducts, ...accessoryProducts];

  const media: MediaAsset[] = Object.entries(SUVARI_MEDIA).map(([key, url], idx) => ({
    id: `media-${idx + 1}`,
    url,
    fileName: `${key}.jpg`,
    slot: key.includes('hero') || key.includes('Hero') ? 'hero' : key.includes('suit') || key.includes('belt') || key.includes('necktie') || key.includes('cufflinks') || key.includes('lapel') ? 'product' : 'banner',
    altAr: `صورة SUVARI - ${key}`,
    altEn: `SUVARI Studio - ${key}`,
    createdAt: now,
  }));

  const promotions: Promotion[] = SEED_PROMOTIONS.map((p, idx) => ({
    ...p,
    id: `promo-${p.code || idx}`,
    createdAt: now,
    updatedAt: now,
  }));

  const occasions: OccasionCollection[] = [
    {
      id: 'occ-weddings',
      slug: 'weddings',
      nameAr: 'بدل أفراح وزفاف',
      nameEn: 'Weddings & Gala',
      descriptionAr: 'إطلالات ملكية للزفاف والخطوبة والسهرات الكبرى.',
      descriptionEn: 'Refined ceremonial tailoring for weddings and black-tie evenings.',
      coverImageUrl: SUVARI_MEDIA.suitCuffModel,
      productIds: ['prod-midnight-atelier-tuxedo', 'prod-ivory-signature-three-piece'],
      sortOrder: 1,
      active: true,
      featured: true,
      updatedAt: now,
    },
    {
      id: 'occ-business',
      slug: 'business',
      nameAr: 'اجتماعات وعمل',
      nameEn: 'Executive & Business',
      descriptionAr: 'بدل كلاسيك بخامات لا تتجعد تمنحك حضورًا واثقًا كل يوم.',
      descriptionEn: 'Crease-resistant worsted suiting shaped for sharp boardroom presence.',
      coverImageUrl: SUVARI_MEDIA.suitTrioWalk,
      productIds: ['prod-obsidian-full-canvas-suit', 'prod-charcoal-architect-suit'],
      sortOrder: 2,
      active: true,
      featured: true,
      updatedAt: now,
    },
    {
      id: 'occ-evening',
      slug: 'evening',
      nameAr: 'سهرات ومناسبات خاصة',
      nameEn: 'Evening Formal',
      descriptionAr: 'تفاصيل ساتان حريري وقصّات متوازنة لسهرات استثنائية.',
      descriptionEn: 'Silk-lapel evening pieces balanced for formal dinners and galas.',
      coverImageUrl: SUVARI_MEDIA.suitMacroCuff,
      productIds: ['prod-espresso-three-piece-sovereign', 'prod-midnight-atelier-tuxedo'],
      sortOrder: 3,
      active: true,
      featured: true,
      updatedAt: now,
    },
  ];

  const shippingZones: ShippingZone[] = EGYPT_GOVERNORATES.map((g, idx) => ({
    ...g,
    id: `zone-${g.code}`,
    sortOrder: idx + 1,
    updatedAt: now,
  }));

  const warehouses: WarehouseLocation[] = [
    {
      id: 'wh-zamalek',
      code: 'CAI-ZM',
      nameAr: 'فرع الزمالك الرئيسي',
      nameEn: 'Zamalek Flagship Warehouse',
      city: 'Cairo',
      address: 'Zamalek, Cairo, Egypt',
      active: true,
      isDefault: true,
    },
    {
      id: 'wh-alex',
      code: 'ALX-01',
      nameAr: 'مخزن الإسكندرية',
      nameEn: 'Alexandria Branch Stock',
      city: 'Alexandria',
      address: 'Stanley, Alexandria, Egypt',
      active: true,
      isDefault: false,
    },
  ];

  const inventory: Record<string, { physical: number; reserved: number }> = {};
  for (const p of products) {
    const priv = SEED_PRIVATE_PRODUCTS[p.slug];
    for (const v of p.variants) {
      const qty = priv?.variantStocks[v.id] ?? v.stockQty ?? 6;
      inventory[`wh-zamalek__${p.id}__${v.id}`] = { physical: qty, reserved: 0 };
    }
  }

  const sizeCharts: SizeChart[] = [
    {
      id: 'chart-suits-eu',
      nameAr: 'مقاسات البدل الرجالي (EU)',
      nameEn: 'EU Men’s Suit Sizing',
      categorySlug: 'bespoke-suits',
      noteAr: 'يمكن التعديل المجاني على الكم والبنطلون داخل فرع SUVARI.',
      noteEn: 'Complimentary sleeve and trouser adjustments included at SUVARI.',
      rows: [
        { size: '48', chestMinCm: 94, chestMaxCm: 98, waistMinCm: 80, waistMaxCm: 84, shoulderMinCm: 44, shoulderMaxCm: 45, heightMinCm: 168, heightMaxCm: 176, weightMinKg: 65, weightMaxKg: 74 },
        { size: '50', chestMinCm: 99, chestMaxCm: 103, waistMinCm: 85, waistMaxCm: 89, shoulderMinCm: 45, shoulderMaxCm: 46, heightMinCm: 173, heightMaxCm: 182, weightMinKg: 75, weightMaxKg: 83 },
        { size: '52', chestMinCm: 104, chestMaxCm: 108, waistMinCm: 90, waistMaxCm: 94, shoulderMinCm: 46, shoulderMaxCm: 48, heightMinCm: 176, heightMaxCm: 186, weightMinKg: 84, weightMaxKg: 93 },
        { size: '54', chestMinCm: 109, chestMaxCm: 114, waistMinCm: 95, waistMaxCm: 100, shoulderMinCm: 48, shoulderMaxCm: 50, heightMinCm: 178, heightMaxCm: 192, weightMinKg: 94, weightMaxKg: 106 },
      ],
      updatedAt: now,
    },
  ];

  const banners: DemoBanner[] = [
    {
      id: 'banner-main',
      titleAr: 'موسم الأناقة الجديد من SUVARI',
      titleEn: 'SUVARI New Season Tailoring',
      subtitleAr: 'اكتشف تشكيلتنا الجديدة من البدل الإيطالية والإكسسوارات الرجالية الفاخرة مع إمكانية التجربة الافتراضية.',
      subtitleEn: 'Explore tailored Italian wool suiting and refined accessories with instant virtual try-on.',
      ctaLabelAr: 'تصفّح الكولكشن',
      ctaLabelEn: 'Explore Collection',
      ctaTarget: 'collections',
      imageUrl: SUVARI_MEDIA.heroCampaign,
      active: true,
      device: 'all',
      sortOrder: 1,
    },
  ];

  const footerLinks: DemoFooterLink[] = [
    { id: 'fl-collections', group: 'explore', labelAr: 'التشكيلات', labelEn: 'Collections', target: 'collections', enabled: true },
    { id: 'fl-home', group: 'explore', labelAr: 'الرئيسية', labelEn: 'Home', target: 'home', enabled: true },
    { id: 'fl-fitting', group: 'explore', labelAr: 'غرفة القياس', labelEn: 'Fitting Room', target: 'fitting', enabled: true },
    { id: 'fl-track', group: 'explore', labelAr: 'تتبع طلبك', labelEn: 'Track Order', target: 'track', enabled: true },
    { id: 'fl-about', group: 'explore', labelAr: 'عن SUVARI', labelEn: 'About SUVARI', target: 'about', enabled: true },
    { id: 'fl-terms', group: 'policies', labelAr: 'الشروط والأحكام', labelEn: 'Terms & Conditions', target: 'terms', enabled: true },
    { id: 'fl-privacy', group: 'policies', labelAr: 'سياسة الخصوصية', labelEn: 'Privacy Policy', target: 'privacy', enabled: true },
    { id: 'fl-returns', group: 'policies', labelAr: 'الاستبدال والاسترجاع', labelEn: 'Returns Policy', target: 'returns', enabled: true },
  ];

  return {
    version: 1,
    isDemo: true,
    updatedAt: now,
    settings: {
      ...DEFAULT_STORE_SETTINGS,
      announcementActive: true,
      announcementAr: 'مرحباً بكم في SUVARI — نسخة تجريبية تفاعلية: شحن مجاني للطلبات فوق 5,000 ج.م (بدون مدفوعات حقيقية)',
      announcementEn: 'Welcome to SUVARI — Interactive Demo Store: Free shipping over 5,000 EGP (No live charges)',
      showIntro: true,
      demoBannerVisible: true,
      tiktokUrl: '',
      whatsappUrl: 'https://wa.me/201000000000',
      copyrightAr: 'جميع الحقوق محفوظة لدار SUVARI',
      copyrightEn: 'All rights reserved to House of SUVARI.',
      welcomeMessageAr: 'أهلاً بك في تجربة SUVARI المتكاملة للأناقة الرجالية.',
      welcomeMessageEn: 'Welcome to the complete SUVARI menswear experience.',
      updatedAt: now,
    },
    theme: {
      primaryGold: '#C9A45C',
      primaryGoldHover: '#DFBF7E',
      bgPrimary: '#09090B',
      bgSurface: '#111115',
      textPrimary: '#F5F1E8',
      textMuted: '#C8C1B3',
      fontDisplayAr: 'Amiri',
      fontDisplayEn: 'Cormorant Garamond',
      fontBodyAr: 'IBM Plex Sans Arabic',
      fontBodyEn: 'DM Sans',
      borderRadiusPx: 0,
      desktopHeaderTall: true,
      mobileCompactHeader: true,
    },
    homepage: {
      sections,
      heroCopy: buildDefaultHeroCopy(),
      categoriesKickerAr: 'أقسام الدار',
      categoriesKickerEn: 'Departments',
      categoriesTitleAr: 'تسوّق حسب القسم',
      categoriesTitleEn: 'Shop by Category',
      occasionsKickerAr: 'إطلالتك حسب المناسبة',
      occasionsKickerEn: 'Curated Dressing',
      occasionsTitleAr: 'تسوّق حسب مناسبتك',
      occasionsTitleEn: 'Shop by Occasion',
      featuredKickerAr: 'تشكيلة SUVARI',
      featuredKickerEn: 'SUVARI Collection',
      featuredTitleAr: COPY.ar.catalog.title,
      featuredTitleEn: COPY.en.catalog.title,
      featuredSubtitleAr: COPY.ar.catalog.subtitle,
      featuredSubtitleEn: COPY.en.catalog.subtitle,
      offersTitleAr: 'العروض الحالية',
      offersTitleEn: 'Current Offers',
      storyKickerAr: 'مميزات SUVARI',
      storyKickerEn: 'Why SUVARI',
      storyTitleAr: COPY.ar.story.sectionTitle,
      storyTitleEn: COPY.en.story.sectionTitle,
      storySubtitleAr: COPY.ar.story.sectionSubtitle,
      storySubtitleEn: COPY.en.story.sectionSubtitle,
      storyChapters: COPY.ar.story.chapters.map((ch, idx) => ({
        index: ch.index,
        titleAr: ch.title,
        titleEn: COPY.en.story.chapters[idx]?.title || ch.title,
        bodyAr: ch.body,
        bodyEn: COPY.en.story.chapters[idx]?.body || ch.body,
      })),
      fittingKickerAr: COPY.ar.fitting.kicker,
      fittingKickerEn: COPY.en.fitting.kicker,
      fittingTitleAr: COPY.ar.film.finale.lines.join(' '),
      fittingTitleEn: COPY.en.film.finale.lines.join(' '),
      fittingBodyAr: COPY.ar.fitting.subtitle,
      fittingBodyEn: COPY.en.fitting.subtitle,
      fittingCtaAr: COPY.ar.nav.fitting,
      fittingCtaEn: COPY.en.nav.fitting,
      banners,
      footerLinks,
    },
    paymentConfig: {
      codDemoEnabled: true,
      codTitleAr: 'الدفع عند الاستلام (تجريبي)',
      codTitleEn: 'Cash on Delivery (Demo)',
      codDescAr: 'وضع العرض التجريبي: لا يتم تحصيل أي مبالغ حقيقية أو إرسال طلبات لشركات الشحن.',
      codDescEn: 'Demo Mode: No real charges are processed and no external courier orders are dispatched.',
      demoNoticeAr: 'تنبيه: هذا طلب تجريبي لحفظه ومراجعته داخل لوحة الإدارة فقط.',
      demoNoticeEn: 'Notice: This is a simulated demo order stored inside the Demo Admin Dashboard.',
      allowCoupons: true,
      onlinePaymentEnabled: false,
    },
    categories,
    products,
    media,
    promotions,
    occasions,
    shippingZones,
    warehouses,
    inventory,
    stockMovements: [],
    sizeCharts,
    rewardConfig: {
      enabled: true,
      requiredSuitCount: 5,
      rewardType: 'percentage',
      rewardValue: 20,
      eligibleCategorySlugs: ['bespoke-suits', 'three-piece-suits', 'tuxedos'],
      eligibleProductIds: [],
      minOrderEgp: 0,
      expirationDays: 60,
      accumulateAcrossOrders: true,
      autoIssue: true,
      reverseOnReturn: true,
    },
    orders: [],
    customers: [],
    admins: [],
    auditLogs: [
      {
        id: `aud-${now}`,
        actor: 'system',
        action: 'demo.initialized',
        targetType: 'store',
        targetId: 'suvari-demo',
        summary: 'Initialized isolated SUVARI Dynamic Demo Store.',
        createdAt: now,
      },
    ],
  };
}

export function loadDemoCmsStore(rootDir: string): DemoCmsStore {
  const { baseDir, filePath } = getDemoStorePaths(rootDir);
  if (!fs.existsSync(filePath)) {
    const fresh = buildSeedDemoStore();
    saveDemoCmsStore(rootDir, fresh);
    return fresh;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DemoCmsStore>;
    if (!parsed || typeof parsed !== 'object' || !parsed.settings || !Array.isArray(parsed.products)) {
      const fresh = buildSeedDemoStore();
      saveDemoCmsStore(rootDir, fresh);
      return fresh;
    }
    return parsed as DemoCmsStore;
  } catch {
    if (!fs.existsSync(baseDir)) {
      fs.mkdirSync(baseDir, { recursive: true });
    }
    const fresh = buildSeedDemoStore();
    saveDemoCmsStore(rootDir, fresh);
    return fresh;
  }
}

export function saveDemoCmsStore(rootDir: string, store: DemoCmsStore): DemoCmsStore {
  const { baseDir, filePath } = getDemoStorePaths(rootDir);
  if (!fs.existsSync(baseDir)) {
    fs.mkdirSync(baseDir, { recursive: true });
  }
  const updated: DemoCmsStore = { ...store, isDemo: true, updatedAt: Date.now() };
  const tmpPath = path.resolve(baseDir, `${DEMO_FILE_NAME}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  if (!tmpPath.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid temp demo store path');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(updated, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
  return updated;
}

export function resetDemoCmsStore(rootDir: string): DemoCmsStore {
  const current = loadDemoCmsStore(rootDir);
  const fresh = buildSeedDemoStore();
  // Preserve claimed/created demo admin credentials so the owner isn't locked out mid-session!
  fresh.admins = current.admins;
  fresh.auditLogs = [
    {
      id: `aud-reset-${Date.now()}`,
      actor: 'admin',
      action: 'demo.reset',
      targetType: 'store',
      targetId: 'suvari-demo',
      summary: 'Demo store data reset to defaults (production untouched).',
      createdAt: Date.now(),
    },
  ];
  return saveDemoCmsStore(rootDir, fresh);
}

export function pushDemoAudit(
  store: DemoCmsStore,
  actor: string,
  action: string,
  targetType: string,
  targetId: string,
  summary: string
): DemoCmsStore {
  return {
    ...store,
    auditLogs: [
      {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        actor: actor.slice(0, 80),
        action: action.slice(0, 80),
        targetType: targetType.slice(0, 40),
        targetId: targetId.slice(0, 80),
        summary: summary.slice(0, 300),
        createdAt: Date.now(),
      },
      ...store.auditLogs,
    ].slice(0, 400),
  };
}

export function toPublicDemoPayload(store: DemoCmsStore): PublicDemoCmsPayload {
  const activeCategories = [...store.categories]
    .filter((c) => c.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const activeProducts = [...store.products]
    .filter((p) => p.status === 'active')
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
  const activePromotions = store.promotions.filter((p) => p.active);
  const activeOccasions = [...store.occasions]
    .filter((o) => o.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const activeZones = [...store.shippingZones]
    .filter((z) => z.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    isDemo: true,
    updatedAt: store.updatedAt,
    settings: store.settings,
    theme: store.theme,
    homepage: {
      ...store.homepage,
      sections: [...store.homepage.sections].sort((a, b) => a.sortOrder - b.sortOrder),
      banners: [...store.homepage.banners].filter((b) => b.active).sort((a, b) => a.sortOrder - b.sortOrder),
    },
    paymentConfig: store.paymentConfig,
    categories: activeCategories,
    products: activeProducts,
    media: store.media,
    promotions: activePromotions,
    occasions: activeOccasions,
    shippingZones: activeZones,
    sizeCharts: store.sizeCharts,
    rewardConfig: store.rewardConfig,
    defaultLanguage: store.settings.defaultLanguage,
  };
}

export function toAdminDemoPayload(store: DemoCmsStore): AdminDemoCmsStatePayload {
  return {
    isDemo: true,
    updatedAt: store.updatedAt,
    settings: store.settings,
    theme: store.theme,
    homepage: {
      ...store.homepage,
      sections: [...store.homepage.sections].sort((a, b) => a.sortOrder - b.sortOrder),
    },
    paymentConfig: store.paymentConfig,
    categories: [...store.categories].sort((a, b) => a.sortOrder - b.sortOrder),
    products: [...store.products].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    media: store.media,
    promotions: store.promotions,
    occasions: [...store.occasions].sort((a, b) => a.sortOrder - b.sortOrder),
    shippingZones: [...store.shippingZones].sort((a, b) => a.sortOrder - b.sortOrder),
    warehouses: store.warehouses,
    inventory: store.inventory,
    stockMovements: store.stockMovements.slice(0, 200),
    sizeCharts: store.sizeCharts,
    rewardConfig: store.rewardConfig,
    orders: store.orders,
    customers: store.customers.map(({ passwordSalt: _s, passwordHashHex: _h, ...safe }) => safe),
    admins: store.admins.map(({ salt: _s, hashHex: _h, ...safe }) => safe),
    auditLogs: store.auditLogs.slice(0, 200),
  };
}

export function computeAuthoritativeDemoOrder(
  store: DemoCmsStore,
  input: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    governorateCode: string;
    address: string;
    notes?: string;
    couponCode?: string;
    items: Array<{ productId: string; variantId: string; quantity: number }>;
  }
): { ok: true; order: DemoOrder; appliedPromo?: Promotion } | { ok: false; status: number; error: string } {
  const cleanName = input.customerName.trim();
  const cleanDigits = input.customerPhone.replace(/\D/g, '');
  const cleanAddress = input.address.trim();
  if (cleanName.length < 2) return { ok: false, status: 400, error: 'الاسم الكامل مطلوب.' };
  if (cleanDigits.length < 8) return { ok: false, status: 400, error: 'رقم الهاتف غير صحيح.' };
  if (cleanAddress.length < 5) return { ok: false, status: 400, error: 'عنوان الشحن مطلوب.' };
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return { ok: false, status: 400, error: 'سلة المشتريات فارغة.' };
  }

  const zone = store.shippingZones.find((z) => z.code === input.governorateCode && z.active);
  if (!zone) return { ok: false, status: 400, error: 'محافظة الشحن غير متاحة.' };

  const orderItems: DemoOrderItem[] = [];
  let subtotal = 0;
  for (const reqItem of input.items) {
    const qty = Math.round(Number(reqItem.quantity));
    if (!Number.isFinite(qty) || qty <= 0 || qty > 20) {
      return { ok: false, status: 400, error: 'الكمية المطلوبة غير صالحة.' };
    }
    const product = store.products.find((p) => p.id === reqItem.productId && p.status === 'active' && p.available);
    if (!product) {
      return { ok: false, status: 400, error: 'أحد المنتجات غير متاح حاليًا.' };
    }
    const variant = product.variants.find((v) => v.id === reqItem.variantId) || product.variants[0];
    if (!variant || !variant.available) {
      return { ok: false, status: 400, error: `المتغير غير متاح للمنتج: ${product.nameAr}` };
    }
    const unitPrice = Math.max(0, product.sellingPrice + (variant.priceDelta || 0));
    subtotal += unitPrice * qty;
    orderItems.push({
      productId: product.id,
      sku: `${product.sku}-${variant.skuSuffix}`,
      nameAr: product.nameAr,
      nameEn: product.nameEn,
      variantId: variant.id,
      variantLabelAr: `${variant.colorNameAr} (${variant.size})`,
      variantLabelEn: `${variant.colorNameEn} (${variant.size})`,
      colorHex: variant.colorHex,
      unitPrice,
      quantity: qty,
      imageUrl: variant.variantImageUrl || product.images[0] || '',
    });
  }

  let discount = 0;
  let appliedPromo: Promotion | undefined;
  const code = (input.couponCode || '').trim().toUpperCase();
  if (code && store.paymentConfig.allowCoupons) {
    const promo = store.promotions.find((p) => p.code.toUpperCase() === code && p.active);
    if (!promo) return { ok: false, status: 400, error: 'كود الخصم غير صالح أو متوقف.' };
    const todayIso = new Date().toISOString().slice(0, 10);
    if (promo.startsAt && todayIso < promo.startsAt.slice(0, 10)) {
      return { ok: false, status: 400, error: 'كود الخصم لم يبدأ بعد.' };
    }
    if (promo.endsAt && todayIso > promo.endsAt.slice(0, 10)) {
      return { ok: false, status: 400, error: 'كود الخصم منتهي الصلاحية.' };
    }
    if (subtotal < (promo.minOrderEgp || 0)) {
      return { ok: false, status: 400, error: `الحد الأدنى لتفعيل الكود ${promo.minOrderEgp} ج.م.` };
    }
    if (promo.maxTotalRedemptions && (promo.usageCount || 0) >= promo.maxTotalRedemptions) {
      return { ok: false, status: 400, error: 'تم استهلاك الحد الأقصى لهذا الكود.' };
    }
    const rawDisc =
      promo.type === 'percentage'
        ? Math.round((subtotal * Math.min(100, Math.max(0, promo.value))) / 100)
        : Math.round(Math.max(0, promo.value));
    discount = promo.maxDiscountEgp ? Math.min(rawDisc, promo.maxDiscountEgp) : rawDisc;
    discount = Math.min(subtotal, discount);
    appliedPromo = promo;
  }

  const threshold = store.settings.freeShippingThresholdEgp || 0;
  const shippingFee = threshold > 0 && subtotal - discount >= threshold ? 0 : Math.max(0, zone.feeEgp);
  const total = Math.max(0, subtotal - discount + shippingFee);
  const now = Date.now();
  const orderNumber = `SUV-D-${now.toString().slice(-6)}${Math.floor(Math.random() * 9)}`;

  const order: DemoOrder = {
    id: `dord-${now}-${crypto.randomBytes(3).toString('hex')}`,
    orderNumber,
    isDemo: true,
    customerId: input.customerId,
    customerName: cleanName.slice(0, 120),
    customerPhone: input.customerPhone.trim().slice(0, 28),
    phoneLast4: cleanDigits.slice(-4),
    customerEmail: input.customerEmail?.trim().slice(0, 160) || undefined,
    governorateCode: zone.code,
    governorateNameAr: zone.nameAr,
    governorateNameEn: zone.nameEn,
    address: cleanAddress.slice(0, 400),
    notes: input.notes?.trim().slice(0, 300) || undefined,
    paymentMethod: 'cod_demo',
    status: 'pending',
    couponCode: appliedPromo?.code,
    subtotalEgp: subtotal,
    discountEgp: discount,
    shippingFeeEgp: shippingFee,
    totalEgp: total,
    items: orderItems,
    statusHistory: [
      {
        status: 'pending',
        noteAr: 'تم استلام الطلب التجريبي بنجاح (الدفع عند الاستلام - تجريبي).',
        noteEn: 'Demo order received (Cash on Delivery - Demo).',
        actor: 'system:demo',
        at: new Date(now).toISOString(),
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  return { ok: true, order, appliedPromo };
}
