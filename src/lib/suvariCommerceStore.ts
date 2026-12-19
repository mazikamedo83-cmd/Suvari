import { SUVARI_MEDIA } from '../data/seedCatalog.ts';
import {
  CartItem,
  CouponDeliveryRecord,
  CouponUsageRecord,
  OccasionCollection,
  PlatformAuditRecord,
  PlatformOrderRecord,
  Product,
  Promotion,
  RewardCampaignConfig,
  RewardCustomerProgress,
  SizeChart,
  StockMovement,
  WarehouseLocation,
} from '../types/index.ts';

export const COMMERCE_STORAGE_KEY = 'suvari_commerce_ext_v1';
export const COMMERCE_EVENT = 'suvari:commerce-updated';

export interface InventoryCell {
  physical: number;
  reserved: number;
}

export interface CommerceState {
  occasions: OccasionCollection[];
  warehouses: WarehouseLocation[];
  // Key format: `${warehouseId}::${productId}::${variantId}`
  inventory: Record<string, InventoryCell>;
  movements: StockMovement[];
  sizeCharts: SizeChart[];
  lowStockThreshold: number;
  rewardConfig: RewardCampaignConfig;
  rewardProgress: RewardCustomerProgress[];
  couponUsage: CouponUsageRecord[];
  deliveries: CouponDeliveryRecord[];
  orders: PlatformOrderRecord[];
  auditLogs: PlatformAuditRecord[];
  updatedAt: number;
}

export function invKey(warehouseId: string, productId: string, variantId: string): string {
  return `${warehouseId}::${productId}::${variantId}`;
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '').slice(-11);
}

/** Builds a safe direct wa.me link (zero API required). Normalizes Egyptian mobile numbers (01XXXXXXXXX -> 201XXXXXXXXX). */
export function buildWhatsAppUrl(phone: string, message: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('01')) {
    digits = `20${digits.slice(1)}`;
  } else if (digits.length === 10 && digits.startsWith('1')) {
    digits = `20${digits}`;
  }
  const encodedText = encodeURIComponent(message.slice(0, 1000));
  if (digits.length < 8) return `https://wa.me/?text=${encodedText}`;
  return `https://wa.me/${digits}?text=${encodedText}`;
}

export const INITIAL_OCCASIONS: OccasionCollection[] = [
  {
    id: 'occ-wedding',
    slug: 'wedding-suits',
    nameAr: 'بدل العريس',
    nameEn: 'Wedding Suits',
    descriptionAr: 'بدل فرح وتوكسيدو فخمة تبرز حضورك في ليلة العمر.',
    descriptionEn: 'Statement tuxedos and ivory three-piece ensembles curated for grooms.',
    coverImageUrl: SUVARI_MEDIA.suitCuffModel,
    productIds: [],
    sortOrder: 1,
    active: true,
    featured: true,
  },
  {
    id: 'occ-engagement',
    slug: 'engagement-suits',
    nameAr: 'بدل الخطوبة',
    nameEn: 'Engagement Suits',
    descriptionAr: 'ألوان دافئة وقصّات أنيقة مثالية لحفلات الخطوبة والصور.',
    descriptionEn: 'Warm espresso, ivory, and classic tailored looks for engagement celebrations.',
    coverImageUrl: SUVARI_MEDIA.suitTrioWalk,
    productIds: [],
    sortOrder: 2,
    active: true,
    featured: true,
  },
  {
    id: 'occ-classic',
    slug: 'classic-suits',
    nameAr: 'البدل الكلاسيك',
    nameEn: 'Classic Suits',
    descriptionAr: 'بدل رسمية يومية للشغل والاجتماعات بخامات مريحة وثابتة.',
    descriptionEn: 'Sharp two-piece and double-breasted suits built for executive daily wear.',
    coverImageUrl: SUVARI_MEDIA.jacketHero,
    productIds: [],
    sortOrder: 3,
    active: true,
    featured: true,
  },
  {
    id: 'occ-shirts',
    slug: 'formal-shirts',
    nameAr: 'القمصان الكلاسيك',
    nameEn: 'Formal Shirts',
    descriptionAr: 'قمصان قطن مصري ناعم بياقات متماسكة تحت البدلة.',
    descriptionEn: 'Long-staple Egyptian cotton dress shirts tailored to pair with SUVARI suits.',
    coverImageUrl: SUVARI_MEDIA.shirtAssembled,
    productIds: [],
    sortOrder: 4,
    active: true,
    featured: true,
  },
  {
    id: 'occ-trousers',
    slug: 'classic-trousers',
    nameAr: 'البناطيل الكلاسيك',
    nameEn: 'Classic Trousers',
    descriptionAr: 'بناطيل بقصّة مظبوطة تكمل إطلالتك الكلاسيكية.',
    descriptionEn: 'Tailored wool dress trousers with clean tapered silhouettes.',
    coverImageUrl: SUVARI_MEDIA.suitMacroCuff,
    productIds: [],
    sortOrder: 5,
    active: true,
    featured: true,
  },
  {
    id: 'occ-complete',
    slug: 'complete-looks',
    nameAr: 'الإطلالات الكاملة',
    nameEn: 'Complete Formal Looks',
    descriptionAr: 'أطقم ثلاث قطع متناسقة جاهزة لأهم المناسبات.',
    descriptionEn: 'Curated three-piece ensembles styled together for effortless presence.',
    coverImageUrl: SUVARI_MEDIA.waistcoatHero,
    productIds: [],
    sortOrder: 6,
    active: true,
    featured: true,
  },
];

export const INITIAL_WAREHOUSES: WarehouseLocation[] = [
  {
    id: 'wh-main',
    code: 'WH-MAIN',
    nameAr: 'المخزن الرئيسي - القاهرة',
    nameEn: 'Main Warehouse - Cairo',
    city: 'Cairo',
    address: 'Cairo Central Logistics Hub',
    active: true,
    isDefault: true,
  },
  {
    id: 'br-zamalek',
    code: 'BR-ZML',
    nameAr: 'فرع الزمالك',
    nameEn: 'Zamalek Flagship',
    city: 'Cairo',
    address: 'Zamalek, Cairo',
    active: true,
    isDefault: false,
  },
];

export const INITIAL_SIZE_CHARTS: SizeChart[] = [
  {
    id: 'chart-suits-eu',
    nameAr: 'جدول مقاسات بدل SUVARI (EU 46–58)',
    nameEn: 'SUVARI Tailored Suits Chart (EU 46–58)',
    categorySlug: 'bespoke-suits',
    noteAr: 'الطول والوزن بيعطوا تقدير أولي فقط — لإدق نتيجة أضف محيط الصدر والوسط وعرض الكتف.',
    noteEn: 'Height and weight provide an initial estimate only. Add chest, waist, and shoulder measurements for higher accuracy.',
    rows: [
      { size: '46', chestMinCm: 90, chestMaxCm: 94, waistMinCm: 76, waistMaxCm: 80, shoulderMinCm: 43, shoulderMaxCm: 44.5, heightMinCm: 164, heightMaxCm: 174, weightMinKg: 58, weightMaxKg: 67 },
      { size: '48', chestMinCm: 94, chestMaxCm: 98, waistMinCm: 80, waistMaxCm: 84, shoulderMinCm: 44.5, shoulderMaxCm: 46, heightMinCm: 168, heightMaxCm: 178, weightMinKg: 66, weightMaxKg: 75 },
      { size: '50', chestMinCm: 98, chestMaxCm: 102, waistMinCm: 84, waistMaxCm: 88, shoulderMinCm: 46, shoulderMaxCm: 47.5, heightMinCm: 172, heightMaxCm: 183, weightMinKg: 74, weightMaxKg: 83 },
      { size: '52', chestMinCm: 102, chestMaxCm: 106, waistMinCm: 88, waistMaxCm: 92, shoulderMinCm: 47.5, shoulderMaxCm: 49, heightMinCm: 176, heightMaxCm: 188, weightMinKg: 82, weightMaxKg: 91 },
      { size: '54', chestMinCm: 106, chestMaxCm: 111, waistMinCm: 92, waistMaxCm: 97, shoulderMinCm: 49, shoulderMaxCm: 50.5, heightMinCm: 178, heightMaxCm: 192, weightMinKg: 90, weightMaxKg: 100 },
      { size: '56', chestMinCm: 111, chestMaxCm: 116, waistMinCm: 97, waistMaxCm: 103, shoulderMinCm: 50.5, shoulderMaxCm: 52, heightMinCm: 180, heightMaxCm: 195, weightMinKg: 98, weightMaxKg: 110 },
      { size: '58', chestMinCm: 116, chestMaxCm: 122, waistMinCm: 103, waistMaxCm: 110, shoulderMinCm: 52, shoulderMaxCm: 54, heightMinCm: 182, heightMaxCm: 200, weightMinKg: 108, weightMaxKg: 124 },
    ],
  },
  {
    id: 'chart-shirts',
    nameAr: 'جدول مقاسات قمصان SUVARI',
    nameEn: 'SUVARI Dress Shirts Chart',
    categorySlug: 'dress-shirts',
    noteAr: 'قيس محيط الصدر عند أعرض نقطة وأضف محيط الرقبة إن توفر.',
    noteEn: 'Measure chest at the fullest point for the most dependable collar/body pairing.',
    rows: [
      { size: 'S / 38', chestMinCm: 92, chestMaxCm: 97, waistMinCm: 78, waistMaxCm: 84, shoulderMinCm: 43, shoulderMaxCm: 45, heightMinCm: 165, heightMaxCm: 176, weightMinKg: 58, weightMaxKg: 70 },
      { size: 'M / 40', chestMinCm: 97, chestMaxCm: 102, waistMinCm: 84, waistMaxCm: 90, shoulderMinCm: 45, shoulderMaxCm: 47, heightMinCm: 170, heightMaxCm: 182, weightMinKg: 69, weightMaxKg: 81 },
      { size: 'L / 42', chestMinCm: 102, chestMaxCm: 108, waistMinCm: 90, waistMaxCm: 96, shoulderMinCm: 47, shoulderMaxCm: 49, heightMinCm: 175, heightMaxCm: 188, weightMinKg: 80, weightMaxKg: 92 },
      { size: 'XL / 44', chestMinCm: 108, chestMaxCm: 115, waistMinCm: 96, waistMaxCm: 104, shoulderMinCm: 49, shoulderMaxCm: 51, heightMinCm: 178, heightMaxCm: 194, weightMinKg: 90, weightMaxKg: 106 },
    ],
  },
];

export const DEFAULT_REWARD_CONFIG: RewardCampaignConfig = {
  enabled: true,
  requiredSuitCount: 5,
  rewardType: 'percentage',
  rewardValue: 20,
  eligibleCategorySlugs: ['bespoke-suits', 'three-piece-suits', 'tuxedos'],
  eligibleProductIds: [],
  minOrderEgp: 5000,
  expirationDays: 60,
  accumulateAcrossOrders: true,
  autoIssue: true,
  reverseOnReturn: true,
};

function buildInitialState(): CommerceState {
  return {
    occasions: INITIAL_OCCASIONS,
    warehouses: INITIAL_WAREHOUSES,
    inventory: {},
    movements: [],
    sizeCharts: INITIAL_SIZE_CHARTS,
    lowStockThreshold: 2,
    rewardConfig: DEFAULT_REWARD_CONFIG,
    rewardProgress: [],
    couponUsage: [],
    deliveries: [],
    orders: [],
    auditLogs: [],
    updatedAt: Date.now(),
  };
}

export function loadCommerceState(): CommerceState {
  try {
    const raw = localStorage.getItem(COMMERCE_STORAGE_KEY);
    if (!raw) return buildInitialState();
    const parsed = JSON.parse(raw) as Partial<CommerceState>;
    const base = buildInitialState();
    return {
      ...base,
      ...parsed,
      occasions: Array.isArray(parsed.occasions) && parsed.occasions.length > 0 ? parsed.occasions : base.occasions,
      warehouses: Array.isArray(parsed.warehouses) && parsed.warehouses.length > 0 ? parsed.warehouses : base.warehouses,
      sizeCharts: Array.isArray(parsed.sizeCharts) && parsed.sizeCharts.length > 0 ? parsed.sizeCharts : base.sizeCharts,
      inventory: parsed.inventory && typeof parsed.inventory === 'object' ? parsed.inventory : {},
      movements: Array.isArray(parsed.movements) ? parsed.movements : [],
      rewardConfig: parsed.rewardConfig ? { ...base.rewardConfig, ...parsed.rewardConfig } : base.rewardConfig,
      rewardProgress: Array.isArray(parsed.rewardProgress) ? parsed.rewardProgress : [],
      couponUsage: Array.isArray(parsed.couponUsage) ? parsed.couponUsage : [],
      deliveries: Array.isArray(parsed.deliveries) ? parsed.deliveries : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return buildInitialState();
  }
}

export function saveCommerceState(next: CommerceState): CommerceState {
  const saved = { ...next, updatedAt: Date.now() };
  try {
    localStorage.setItem(COMMERCE_STORAGE_KEY, JSON.stringify(saved));
    window.dispatchEvent(new CustomEvent(COMMERCE_EVENT, { detail: saved }));
  } catch {
    // Ignore storage quota errors
  }
  return saved;
}

export function pushAudit(
  state: CommerceState,
  actor: string,
  action: string,
  targetType: string,
  targetId: string,
  summary: string
): CommerceState {
  const rec: PlatformAuditRecord = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actor,
    action,
    targetType,
    targetId,
    summary,
    createdAt: Date.now(),
  };
  return { ...state, auditLogs: [rec, ...state.auditLogs].slice(0, 200) };
}

/** Ensures every variant has an inventory record in the default warehouse (additive, never overwrites existing). */
export function ensureInventorySeeded(state: CommerceState, products: Product[]): CommerceState {
  const defaultWh = state.warehouses.find((w) => w.isDefault) || state.warehouses[0];
  if (!defaultWh) return state;
  let changed = false;
  const inv = { ...state.inventory };

  for (const p of products) {
    for (const v of p.variants) {
      const k = invKey(defaultWh.id, p.id, v.id);
      if (!(k in inv)) {
        inv[k] = {
          physical: typeof v.stockQty === 'number' ? Math.max(0, v.stockQty) : 4,
          reserved: typeof v.reservedQty === 'number' ? Math.max(0, v.reservedQty) : 0,
        };
        changed = true;
      }
    }
  }
  return changed ? { ...state, inventory: inv } : state;
}

export function getVariantAvailability(
  state: CommerceState,
  productId: string,
  variantId: string
): { physical: number; reserved: number; available: number } {
  let physical = 0;
  let reserved = 0;
  let found = false;
  for (const wh of state.warehouses) {
    if (!wh.active) continue;
    const cell = state.inventory[invKey(wh.id, productId, variantId)];
    if (cell) {
      found = true;
      physical += cell.physical;
      reserved += cell.reserved;
    }
  }
  if (!found) return { physical: 4, reserved: 0, available: 4 };
  return { physical, reserved, available: Math.max(0, physical - reserved) };
}

export function adjustInventory(
  state: CommerceState,
  opts: {
    productId: string;
    productName: string;
    variantId: string;
    size: string;
    color: string;
    warehouseId: string;
    type: StockMovement['type'];
    quantityDelta: number;
    reason: string;
    actor: string;
  }
): CommerceState {
  const k = invKey(opts.warehouseId, opts.productId, opts.variantId);
  const current = state.inventory[k] || { physical: 0, reserved: 0 };
  let physical = current.physical;
  let reserved = current.reserved;

  if (opts.type === 'in' || opts.type === 'adjust' || opts.type === 'transfer') {
    physical = Math.max(0, physical + opts.quantityDelta);
  } else if (opts.type === 'out') {
    physical = Math.max(0, physical - Math.abs(opts.quantityDelta));
  } else if (opts.type === 'reserve') {
    const avail = Math.max(0, physical - reserved);
    const amount = Math.min(avail, Math.abs(opts.quantityDelta));
    reserved += amount;
  } else if (opts.type === 'release') {
    reserved = Math.max(0, reserved - Math.abs(opts.quantityDelta));
  }

  const movement: StockMovement = {
    id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: opts.productId,
    productName: opts.productName,
    variantId: opts.variantId,
    size: opts.size,
    color: opts.color,
    warehouseId: opts.warehouseId,
    type: opts.type,
    quantityDelta: opts.quantityDelta,
    physicalAfter: physical,
    reservedAfter: reserved,
    reason: opts.reason || opts.type,
    actor: opts.actor,
    createdAt: Date.now(),
  };

  let next: CommerceState = {
    ...state,
    inventory: { ...state.inventory, [k]: { physical, reserved } },
    movements: [movement, ...state.movements].slice(0, 300),
  };
  next = pushAudit(
    next,
    opts.actor,
    `stock.${opts.type}`,
    'inventory',
    k,
    `${opts.productName} (${opts.size}/${opts.color}): ${opts.type} ${opts.quantityDelta} — ${opts.reason}`
  );
  return next;
}

/** Honest product-size-chart-backed recommendation engine (never guarantees fit from height/weight alone). */
export interface DetailedSizeRecommendation {
  status: 'recommended' | 'insufficient_data';
  recommendedSize?: string;
  alternativeSize?: string;
  confidence: 'high' | 'medium' | 'low';
  explanationAr: string;
  explanationEn: string;
  chartUsed?: SizeChart;
}

export function recommendSizeFromChart(
  chart: SizeChart | undefined,
  m: {
    heightCm?: number;
    weightKg?: number;
    chestCm?: number;
    waistCm?: number;
    shoulderCm?: number;
    usualSize?: string;
  }
): DetailedSizeRecommendation {
  if (!chart || chart.rows.length === 0) {
    return {
      status: 'insufficient_data',
      confidence: 'low',
      explanationAr: 'لا يوجد جدول مقاسات مرتبط بهذه القطعة حالياً. برجاء إضافة محيط الصدر والوسط أو التواصل معنا.',
      explanationEn: 'No size chart is linked to this product yet. Please provide chest/waist measurements or contact concierge.',
    };
  }

  const hasCoreHW = Boolean(m.heightCm && m.heightCm >= 140 && m.weightKg && m.weightKg >= 40);
  const hasTape = Boolean((m.chestCm && m.chestCm >= 70) || (m.waistCm && m.waistCm >= 60) || (m.shoulderCm && m.shoulderCm >= 36));

  if (!hasCoreHW && !hasTape) {
    return {
      status: 'insufficient_data',
      confidence: 'low',
      chartUsed: chart,
      explanationAr: 'البيانات غير كافية لاقتراح مقاس موثوق. برجاء إدخال الطول والوزن، ولأدق نتيجة أضف محيط الصدر والوسط وعرض الكتف.',
      explanationEn: 'Insufficient measurements for a reliable recommendation. Enter height and weight, and add chest, waist, or shoulder measurements for accuracy.',
    };
  }

  const scored = chart.rows.map((row) => {
    let score = 0;
    let weightSum = 0;
    const dist = (val: number, min: number, max: number) => {
      if (val >= min && val <= max) return 0;
      return val < min ? min - val : val - max;
    };

    if (m.chestCm && m.chestCm >= 70) {
      score += dist(m.chestCm, row.chestMinCm, row.chestMaxCm) * 3.2;
      weightSum += 3.2;
    }
    if (m.waistCm && m.waistCm >= 60) {
      score += dist(m.waistCm, row.waistMinCm, row.waistMaxCm) * 2.2;
      weightSum += 2.2;
    }
    if (m.shoulderCm && m.shoulderCm >= 36) {
      score += dist(m.shoulderCm, row.shoulderMinCm, row.shoulderMaxCm) * 2.6;
      weightSum += 2.6;
    }
    if (m.weightKg && m.weightKg >= 40) {
      score += dist(m.weightKg, row.weightMinKg, row.weightMaxKg) * 1.4;
      weightSum += 1.4;
    }
    if (m.heightCm && m.heightCm >= 140) {
      score += dist(m.heightCm, row.heightMinCm, row.heightMaxCm) * 0.45;
      weightSum += 0.45;
    }
    if (m.usualSize && row.size.toLowerCase().includes(m.usualSize.trim().toLowerCase())) {
      score = Math.max(0, score - 1.2);
    }

    return { row, penalty: weightSum > 0 ? score / weightSum : 999 };
  });

  scored.sort((a, b) => a.penalty - b.penalty);
  const best = scored[0];
  const alt = scored[1];
  const confidence: 'high' | 'medium' | 'low' =
    hasTape && best.penalty <= 1.2
      ? 'high'
      : hasTape || best.penalty <= 1.8
        ? 'medium'
        : 'low';

  if (confidence === 'low' && !hasTape) {
    return {
      status: 'insufficient_data',
      recommendedSize: best.row.size,
      alternativeSize: alt?.row.size,
      confidence: 'low',
      chartUsed: chart,
      explanationAr:
        'الطول والوزن وحدهما لا يكفيان لضمان المقاس بدقة تامة. تشير البيانات مبدئياً لمقاس ' +
        best.row.size +
        '، برجاء إضافة محيط الصدر والوسط أو عرض الكتف للتأكد.',
      explanationEn: `Height and weight alone cannot guarantee exact suit fit. Preliminary estimate is ${best.row.size} — please add chest, waist, or shoulder width to confirm.`,
    };
  }

  return {
    status: 'recommended',
    recommendedSize: best.row.size,
    alternativeSize: alt && alt.penalty <= best.penalty + 3.5 ? alt.row.size : undefined,
    confidence,
    chartUsed: chart,
    explanationAr: hasTape
      ? `بناءً على جدول مقاسات ${chart.nameAr} وقياساتك الفعلية (الصدر/الوسط/الكتف) بجانب الطول والوزن.`
      : `تقدير مبدئي بناءً على الطول والوزن وجدول ${chart.nameAr} — يُنصح بتأكيد محيط الصدر والوسط قبل الشراء.`,
    explanationEn: hasTape
      ? `Matched against ${chart.nameEn} using your actual body measurements alongside height and weight.`
      : `Estimated from height and weight against ${chart.nameEn}. Confirm chest and waist measurements for a guaranteed tailored fit.`,
  };
}

/** Validates coupon strictly against dates, limits, customer phone binding, and eligible products/categories/occasions. */
export function evaluateCouponRules(
  promo: Promotion,
  opts: {
    cartItems: CartItem[];
    products: Product[];
    occasions: OccasionCollection[];
    customerPhone?: string;
    usageHistory: CouponUsageRecord[];
    todayIso?: string;
  }
): { valid: boolean; discountEgp: number; reasonAr: string; reasonEn: string } {
  const today = opts.todayIso || new Date().toISOString().slice(0, 10);
  if (!promo.active) {
    return { valid: false, discountEgp: 0, reasonAr: 'الكوبون غير مفعّل.', reasonEn: 'Coupon is inactive.' };
  }
  if (promo.startsAt && today < promo.startsAt) {
    return { valid: false, discountEgp: 0, reasonAr: 'العرض لم يبدأ بعد.', reasonEn: 'Promotion has not started yet.' };
  }
  if (promo.endsAt && today > promo.endsAt) {
    return { valid: false, discountEgp: 0, reasonAr: 'انتهت صلاحية الكوبون.', reasonEn: 'Coupon has expired.' };
  }

  const totalRedemptions = opts.usageHistory.filter((u) => u.code.toUpperCase() === promo.code.toUpperCase()).length;
  if (promo.maxTotalRedemptions && totalRedemptions >= promo.maxTotalRedemptions) {
    return { valid: false, discountEgp: 0, reasonAr: 'وصل الكوبون للحد الأقصى للاستخدام.', reasonEn: 'Coupon reached maximum total redemptions.' };
  }

  const normPhone = normalizePhone(opts.customerPhone || '');
  if (promo.boundCustomerPhone) {
    if (!normPhone || normalizePhone(promo.boundCustomerPhone) !== normPhone) {
      return {
        valid: false,
        discountEgp: 0,
        reasonAr: 'هذا الكوبون مخصص لرقم عميل محدد فقط.',
        reasonEn: 'This personal coupon is bound to a specific customer phone number.',
      };
    }
  }

  if (promo.perCustomerLimit && normPhone) {
    const usedByPhone = opts.usageHistory.filter(
      (u) => u.code.toUpperCase() === promo.code.toUpperCase() && normalizePhone(u.customerPhone) === normPhone
    ).length;
    if (usedByPhone >= promo.perCustomerLimit) {
      return {
        valid: false,
        discountEgp: 0,
        reasonAr: 'تم استخدام هذا الكوبون مسبقاً بهذا الرقم.',
        reasonEn: 'Per-customer redemption limit reached for this phone number.',
      };
    }
  }

  // Filter eligible cart lines
  const eligibleLines = opts.cartItems.filter((item) => {
    const prod = opts.products.find((p) => p.id === item.productId);
    if (promo.eligibleProductIds && promo.eligibleProductIds.length > 0) {
      if (!promo.eligibleProductIds.includes(item.productId)) return false;
    }
    if (promo.eligibleCategorySlugs && promo.eligibleCategorySlugs.length > 0) {
      if (!prod || !promo.eligibleCategorySlugs.includes(prod.categorySlug)) return false;
    }
    if (promo.eligibleOccasionSlugs && promo.eligibleOccasionSlugs.length > 0) {
      const occs = opts.occasions.filter((o) => promo.eligibleOccasionSlugs!.includes(o.slug));
      const inOcc =
        occs.some((o) => o.productIds.includes(item.productId)) ||
        (prod?.occasionSlugs?.some((s) => promo.eligibleOccasionSlugs!.includes(s)) ?? false);
      if (!inOcc) return false;
    }
    return true;
  });

  if (eligibleLines.length === 0) {
    return {
      valid: false,
      discountEgp: 0,
      reasonAr: 'لا توجد منتجات مؤهلة لهذا الكوبون في السلة.',
      reasonEn: 'No eligible items in cart for this coupon.',
    };
  }

  const eligibleQty = eligibleLines.reduce((s, i) => s + i.quantity, 0);
  if (promo.minQty && eligibleQty < promo.minQty) {
    return {
      valid: false,
      discountEgp: 0,
      reasonAr: `يتطلب الكوبون على الأقل ${promo.minQty} قطع مؤهلة.`,
      reasonEn: `Requires at least ${promo.minQty} eligible item(s).`,
    };
  }

  const eligibleSubtotal = eligibleLines.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  if (eligibleSubtotal < promo.minOrderEgp) {
    return {
      valid: false,
      discountEgp: 0,
      reasonAr: `الحد الأدنى لتفعيل الكوبون ${promo.minOrderEgp} ج.م.`,
      reasonEn: `Minimum eligible order value is ${promo.minOrderEgp} EGP.`,
    };
  }

  let discount =
    promo.type === 'percentage'
      ? Math.round((eligibleSubtotal * Math.min(100, promo.value)) / 100)
      : Math.round(promo.value);

  if (promo.maxDiscountEgp && promo.maxDiscountEgp > 0) {
    discount = Math.min(discount, promo.maxDiscountEgp);
  }
  discount = Math.min(eligibleSubtotal, Math.max(0, discount));

  return {
    valid: true,
    discountEgp: discount,
    reasonAr: `تم تطبيق الخصم (${promo.code})`,
    reasonEn: `Discount applied (${promo.code})`,
  };
}

export function generateUniqueCouponCode(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix.toUpperCase().replace(/[^A-Z0-9]/g, '')}-${suffix}`;
}

export function buildRewardMessageTemplates(
  customerName: string,
  code: string,
  rewardValueText: string,
  expiresAt: string
): { ar: string; en: string } {
  return {
    ar: `أهلاً ${customerName}، شكراً لاختيارك SUVARI! لقد حققت مكافأة الولاء وحصلت على كود خصم ${rewardValueText}: ${code}. صالح حتى ${expiresAt} للاستخدام لمرة واحدة على طلبك القادم.`,
    en: `Hello ${customerName}, thank you for choosing SUVARI! You earned a loyalty reward (${rewardValueText}): ${code}. Valid until ${expiresAt} for a single use on your next order.`,
  };
}

/**
 * Updates SUVARI Rewards ledger when an order transitions to delivered (counted once)
 * or is cancelled/returned (reversed if configured). Returns any newly issued reward promo.
 */
export function applyOrderRewardProgress(
  state: CommerceState,
  order: PlatformOrderRecord,
  products: Product[],
  action: 'complete' | 'reverse'
): { nextState: CommerceState; issuedPromo?: Promotion } {
  const cfg = state.rewardConfig;
  if (!cfg.enabled) return { nextState: state };

  const phone = normalizePhone(order.customerPhone);
  if (!phone) return { nextState: state };

  const qualifyingQty = order.items.reduce((sum, item) => {
    const prod = products.find((p) => p.id === item.productId);
    if (!prod) return sum;
    const catOk = cfg.eligibleCategorySlugs.length === 0 || cfg.eligibleCategorySlugs.includes(prod.categorySlug);
    const prodOk = cfg.eligibleProductIds.length === 0 || cfg.eligibleProductIds.includes(prod.id);
    return catOk && prodOk ? sum + item.quantity : sum;
  }, 0);

  if (qualifyingQty <= 0) return { nextState: state };

  const progressList = [...state.rewardProgress];
  const idx = progressList.findIndex((r) => normalizePhone(r.customerPhone) === phone);
  const existing: RewardCustomerProgress =
    idx >= 0
      ? { ...progressList[idx], associatedOrderNumbers: [...progressList[idx].associatedOrderNumbers], issuedRewards: [...progressList[idx].issuedRewards] }
      : {
          id: `rew-${phone}`,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          qualifyingCount: 0,
          associatedOrderNumbers: [],
          issuedRewards: [],
          updatedAt: Date.now(),
        };

  let issuedPromo: Promotion | undefined;
  let nextDeliveries = [...state.deliveries];

  if (action === 'complete') {
    if (existing.associatedOrderNumbers.includes(order.orderNumber)) {
      return { nextState: state };
    }
    existing.qualifyingCount += qualifyingQty;
    existing.associatedOrderNumbers.push(order.orderNumber);
    existing.customerName = order.customerName || existing.customerName;
    existing.updatedAt = Date.now();

    const earnedCountSoFar = existing.issuedRewards.length;
    const expectedRewards = Math.floor(existing.qualifyingCount / Math.max(1, cfg.requiredSuitCount));

    if (cfg.autoIssue && expectedRewards > earnedCountSoFar) {
      const code = generateUniqueCouponCode('SUVRWD');
      const exp = new Date(Date.now() + cfg.expirationDays * 86400000).toISOString().slice(0, 10);
      existing.issuedRewards.push({
        couponCode: code,
        issuedAt: Date.now(),
        expiresAt: exp,
        status: 'active',
        triggerOrderNumbers: [...existing.associatedOrderNumbers],
      });
      issuedPromo = {
        id: `promo-rwd-${Date.now()}`,
        code,
        titleAr: `مكافأة عملاء SUVARI (${cfg.rewardType === 'percentage' ? `${cfg.rewardValue}%` : `${cfg.rewardValue} ج.م`})`,
        titleEn: `SUVARI Loyalty Reward (${cfg.rewardType === 'percentage' ? `${cfg.rewardValue}%` : `${cfg.rewardValue} EGP`})`,
        type: cfg.rewardType,
        value: cfg.rewardValue,
        minOrderEgp: cfg.minOrderEgp,
        endsAt: exp,
        active: true,
        source: 'automatic_reward',
        issuedBy: 'system:rewards',
        boundCustomerPhone: order.customerPhone,
        perCustomerLimit: 1,
        maxTotalRedemptions: 1,
        stackable: false,
        eligibleCategorySlugs: cfg.eligibleCategorySlugs,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      const valueText = cfg.rewardType === 'percentage' ? `${cfg.rewardValue}%` : `${cfg.rewardValue} EGP`;
      const templates = buildRewardMessageTemplates(order.customerName, code, valueText, exp);
      nextDeliveries = [
        {
          id: `del-${Date.now()}`,
          couponCode: code,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          channel: 'manual',
          status: 'pending',
          attempts: 0,
          messagePreview: templates.ar,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        ...nextDeliveries,
      ];
    }
  } else if (action === 'reverse' && cfg.reverseOnReturn) {
    if (!existing.associatedOrderNumbers.includes(order.orderNumber)) {
      return { nextState: state };
    }
    existing.qualifyingCount = Math.max(0, existing.qualifyingCount - qualifyingQty);
    existing.associatedOrderNumbers = existing.associatedOrderNumbers.filter((n) => n !== order.orderNumber);
    existing.updatedAt = Date.now();
  }

  if (idx >= 0) progressList[idx] = existing;
  else progressList.unshift(existing);

  return {
    nextState: {
      ...state,
      rewardProgress: progressList,
      deliveries: nextDeliveries,
    },
    issuedPromo,
  };
}
