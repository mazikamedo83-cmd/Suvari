import {
  AdminRole,
  OrderStatus,
  OrderTracking,
  Product,
  ProductPrivate,
  Promotion,
  PublicStatusHistoryEntry,
  ShippingZone,
} from '../types/index.ts';

export const OWNER_ADMIN_EMAIL = 'medomazika388@gmail.com';
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;
export const ALLOWED_MEDIA_SLOTS = ['product', 'hero', 'banner', 'logo', 'category'] as const;
export const MAX_ORDER_LINE_QTY = 20;
export const MAX_ORDER_LINES = 30;
export const TRACKING_MAX_ATTEMPTS = 5;
export const TRACKING_WINDOW_MS = 15 * 60 * 1000;

export const PRIVATE_PRODUCT_FIELDS = [
  'costPrice',
  'stockQuantity',
  'soldCount',
  'internalNotes',
  'supplierInfo',
  'variantStocks',
  'profitMargin',
  'margin',
] as const;

export function hasPrivateProductFields(record: Record<string, unknown>): string[] {
  const leaks: string[] = [];
  for (const field of PRIVATE_PRODUCT_FIELDS) {
    if (field in record && record[field] !== undefined) {
      leaks.push(field);
    }
  }
  if (Array.isArray(record.variants)) {
    for (const v of record.variants) {
      if (v && typeof v === 'object' && 'stock' in (v as Record<string, unknown>)) {
        leaks.push('variants[].stock');
        break;
      }
    }
  }
  return leaks;
}

export function isSafeAssetUrl(url: string): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed === '') return true;
  if (trimmed.length > 600) return false;
  if (trimmed.includes('..') || /[\x00-\x1f\x7f]/.test(trimmed)) return false;

  if (trimmed.startsWith('/src/assets/images/')) {
    return /^\/src\/assets\/images\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

export function isSafeExternalUrl(url: string): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed === '') return true;
  if (trimmed.length > 300) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

export function getLowerExtension(fileName: string): string {
  const base = fileName.trim().split(/[\\/]/).pop() || '';
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return '';
  return base.slice(dot).toLowerCase();
}

export function sanitizeStorageFileName(fileName: string): string {
  const base = (fileName || 'image.jpg').split(/[\\/]/).pop() || 'image.jpg';
  const ext = getLowerExtension(base);
  const safeExt = (ALLOWED_IMAGE_EXTENSIONS as readonly string[]).includes(ext) ? ext : '';
  const stem = (safeExt ? base.slice(0, -ext.length) : base)
    .replace(/\.\.+/g, '_')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 80) || 'image';
  return `${stem}${safeExt || '.jpg'}`;
}

export function validateMediaFileInput(input: {
  name: string;
  type: string;
  size: number;
  slot: string;
}): { ok: boolean; error?: string; safeName?: string } {
  if (!(ALLOWED_MEDIA_SLOTS as readonly string[]).includes(input.slot)) {
    return { ok: false, error: 'Invalid media slot.' };
  }
  const mime = (input.type || '').toLowerCase();
  if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime)) {
    return { ok: false, error: 'Only JPEG, PNG, and WebP images are allowed.' };
  }
  const ext = getLowerExtension(input.name);
  if (!(ALLOWED_IMAGE_EXTENSIONS as readonly string[]).includes(ext)) {
    return { ok: false, error: 'Invalid file extension. Allowed: .jpg, .jpeg, .png, .webp.' };
  }
  if (!Number.isFinite(input.size) || input.size <= 0) {
    return { ok: false, error: 'Image file appears empty.' };
  }
  if (input.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: 'Image size must be 5 MB or smaller.' };
  }
  const safeName = sanitizeStorageFileName(input.name);
  if (safeName.includes('..') || safeName.includes('/') || safeName.includes('\\')) {
    return { ok: false, error: 'Unsafe file name.' };
  }
  return { ok: true, safeName };
}

export function isSafeStoragePath(path: string): boolean {
  if (typeof path !== 'string') return false;
  if (path.includes('..') || path.includes('\\')) return false;
  return /^suvari-media\/(product|hero|banner|logo|category)\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(
    path
  );
}

export async function hashTrackingVerification(
  orderNumber: string,
  phoneLast4: string
): Promise<string> {
  const normalizedOrder = orderNumber.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const normalizedDigits = phoneLast4.replace(/\D/g, '').slice(-4);
  const input = `suvari-track-v1:${normalizedOrder}:${normalizedDigits}`;
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function sanitizePublicStatusHistory(
  entries: Array<{ status: OrderStatus; noteAr: string; noteEn: string; at: string }>
): PublicStatusHistoryEntry[] {
  return (entries || []).slice(-20).map((entry) => ({
    status: entry.status,
    noteAr: String(entry.noteAr || '').slice(0, 200),
    noteEn: String(entry.noteEn || '').slice(0, 200),
    at: String(entry.at || ''),
  }));
}

export function sanitizePublicTracking(raw: Record<string, unknown>): OrderTracking {
  const historyRaw = Array.isArray(raw.statusHistory) ? raw.statusHistory : [];
  return {
    orderNumber: String(raw.orderNumber || ''),
    governorateNameAr: String(raw.governorateNameAr || ''),
    governorateNameEn: String(raw.governorateNameEn || ''),
    etaAr: typeof raw.etaAr === 'string' ? raw.etaAr : undefined,
    etaEn: typeof raw.etaEn === 'string' ? raw.etaEn : undefined,
    status: (raw.status as OrderStatus) || 'pending',
    itemCount: Number(raw.itemCount) || 0,
    statusHistory: sanitizePublicStatusHistory(
      historyRaw as Array<{ status: OrderStatus; noteAr: string; noteEn: string; at: string }>
    ),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function validatePromotionForOrder(
  promo: Promotion | null | undefined,
  subtotalEgp: number,
  todayIsoDate: string = new Date().toISOString().slice(0, 10)
): { valid: boolean; discountEgp: number; reason?: string } {
  if (!promo) return { valid: false, discountEgp: 0, reason: 'Promotion not found.' };
  if (!promo.active) return { valid: false, discountEgp: 0, reason: 'Promotion is inactive.' };
  if (promo.startsAt && todayIsoDate < promo.startsAt) {
    return { valid: false, discountEgp: 0, reason: 'Promotion has not started.' };
  }
  if (promo.endsAt && todayIsoDate > promo.endsAt) {
    return { valid: false, discountEgp: 0, reason: 'Promotion has expired.' };
  }
  if (!Number.isFinite(subtotalEgp) || subtotalEgp < promo.minOrderEgp) {
    return { valid: false, discountEgp: 0, reason: 'Order does not meet minimum subtotal.' };
  }
  if (promo.type === 'percentage') {
    const pct = Math.max(0, Math.min(100, Number(promo.value) || 0));
    return {
      valid: pct > 0,
      discountEgp: Math.min(subtotalEgp, Math.round((subtotalEgp * pct) / 100)),
    };
  }
  if (promo.type === 'fixed') {
    const amount = Math.max(0, Number(promo.value) || 0);
    return {
      valid: amount > 0,
      discountEgp: Math.min(subtotalEgp, Math.round(amount)),
    };
  }
  return { valid: false, discountEgp: 0, reason: 'Unsupported promotion type.' };
}

export interface CanonicalOrderLineInput {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface CanonicalOrderCalculation {
  ok: boolean;
  error?: string;
  subtotalEgp?: number;
  discountEgp?: number;
  shippingFeeEgp?: number;
  totalEgp?: number;
  costTotalEgp?: number;
  itemCount?: number;
}

export function calculateAuthoritativeOrder(input: {
  lines: CanonicalOrderLineInput[];
  productsById: Map<string, Product>;
  privateById?: Map<string, ProductPrivate>;
  shippingZone: ShippingZone | null | undefined;
  promotion?: Promotion | null;
  couponCode?: string;
  freeShippingThresholdEgp: number;
  todayIsoDate?: string;
}): CanonicalOrderCalculation {
  if (!Array.isArray(input.lines) || input.lines.length === 0 || input.lines.length > MAX_ORDER_LINES) {
    return { ok: false, error: 'Order must include between 1 and 30 items.' };
  }
  if (!input.shippingZone || !input.shippingZone.active) {
    return { ok: false, error: 'Selected governorate is unavailable.' };
  }

  let subtotalEgp = 0;
  let costTotalEgp = 0;
  let itemCount = 0;

  for (const line of input.lines) {
    const qty = Math.floor(Number(line.quantity));
    if (!Number.isFinite(qty) || qty < 1 || qty > MAX_ORDER_LINE_QTY) {
      return { ok: false, error: `Invalid quantity for product ${line.productId}.` };
    }
    const product = input.productsById.get(line.productId);
    if (!product || product.status !== 'active' || !product.available) {
      return { ok: false, error: `Product ${line.productId} is unavailable.` };
    }
    const variant =
      product.variants.find((v) => v.id === line.variantId) ||
      (line.variantId === 'default' && product.variants.length === 0 ? null : undefined);
    if (variant === undefined) {
      return { ok: false, error: `Variant ${line.variantId} not found for ${product.sku}.` };
    }
    if (variant && !variant.available) {
      return { ok: false, error: `Variant ${line.variantId} is out of stock.` };
    }

    if (input.privateById) {
      const priv = input.privateById.get(line.productId);
      if (!priv) {
        return { ok: false, error: `Inventory record missing for ${product.sku}.` };
      }
      const availableQty =
        variant && variant.id in (priv.variantStocks || {})
          ? priv.variantStocks[variant.id]
          : priv.stockQuantity;
      if (qty > availableQty) {
        return { ok: false, error: `Insufficient stock for ${product.sku}.` };
      }
      costTotalEgp += Math.max(0, Number(priv.costPrice) || 0) * qty;
    }

    const unitPrice = Math.max(0, Number(product.sellingPrice) + (variant?.priceDelta || 0));
    subtotalEgp += unitPrice * qty;
    itemCount += qty;
  }

  subtotalEgp = Math.round(subtotalEgp);
  let discountEgp = 0;
  if (input.couponCode && input.couponCode.trim()) {
    const promoCheck = validatePromotionForOrder(
      input.promotion,
      subtotalEgp,
      input.todayIsoDate
    );
    if (!promoCheck.valid) {
      return { ok: false, error: promoCheck.reason || 'Invalid coupon code.' };
    }
    discountEgp = promoCheck.discountEgp;
  }

  const threshold = Math.max(0, Number(input.freeShippingThresholdEgp) || 0);
  const shippingFeeEgp =
    threshold > 0 && subtotalEgp - discountEgp >= threshold
      ? 0
      : Math.max(0, Math.round(Number(input.shippingZone.feeEgp) || 0));
  const totalEgp = Math.max(0, subtotalEgp - discountEgp + shippingFeeEgp);

  return {
    ok: true,
    subtotalEgp,
    discountEgp,
    shippingFeeEgp,
    totalEgp,
    costTotalEgp: Math.round(costTotalEgp),
    itemCount,
  };
}

export function isOrderStatusTransitionAllowed(
  currentStatus: OrderStatus,
  nextStatus: OrderStatus,
  isSuperAdmin: boolean
): boolean {
  if (currentStatus === nextStatus) return true;
  if (currentStatus === 'delivered' || currentStatus === 'cancelled') {
    return isSuperAdmin;
  }
  return true;
}

export function canModifyAdminAccount(params: {
  actorIsSuperAdmin: boolean;
  actorEmail: string | null;
  targetEmail: string;
  targetActive: boolean;
  nextRole: AdminRole;
}): boolean {
  if (!params.actorIsSuperAdmin) return false;
  if (
    params.targetEmail.toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase() &&
    params.actorEmail?.toLowerCase() !== OWNER_ADMIN_EMAIL.toLowerCase()
  ) {
    return false;
  }
  if (
    params.targetEmail.toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase() &&
    (!params.targetActive || params.nextRole !== 'super_admin')
  ) {
    return false;
  }
  return true;
}

interface RateLimitBucket {
  failures: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, RateLimitBucket>();

export function createTrackingRateLimiter(
  maxAttempts: number = TRACKING_MAX_ATTEMPTS,
  windowMs: number = TRACKING_WINDOW_MS
) {
  return {
    check(key: string, now: number = Date.now()): { allowed: boolean; retryAfterSec: number } {
      const normalized = key.trim().toUpperCase() || 'GLOBAL';
      const bucket = memoryBuckets.get(normalized);
      if (!bucket || now >= bucket.resetAt) {
        return { allowed: true, retryAfterSec: 0 };
      }
      if (bucket.failures >= maxAttempts) {
        return {
          allowed: false,
          retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
        };
      }
      return { allowed: true, retryAfterSec: 0 };
    },
    recordFailure(key: string, now: number = Date.now()): void {
      const normalized = key.trim().toUpperCase() || 'GLOBAL';
      const bucket = memoryBuckets.get(normalized);
      if (!bucket || now >= bucket.resetAt) {
        memoryBuckets.set(normalized, { failures: 1, resetAt: now + windowMs });
      } else {
        bucket.failures += 1;
        memoryBuckets.set(normalized, bucket);
      }
    },
    recordSuccess(key: string): void {
      const normalized = key.trim().toUpperCase() || 'GLOBAL';
      memoryBuckets.delete(normalized);
    },
    resetAll(): void {
      memoryBuckets.clear();
    },
  };
}

export const trackingRateLimiter = createTrackingRateLimiter();
