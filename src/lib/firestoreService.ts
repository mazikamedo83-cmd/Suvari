import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
  deleteField,
} from 'firebase/firestore';
import {
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import {
  db,
  auth,
  storage,
  handleFirestoreError,
  OperationType,
} from './firebase.ts';
import {
  AdminProduct,
  AdminProductVariant,
  AdminRole,
  AdminUser,
  AuditLog,
  CartItem,
  Category,
  CustomerRecord,
  Inquiry,
  MediaAsset,
  Order,
  OrderStatus,
  OrderTracking,
  OrderTrackingDoc,
  Product,
  ProductPrivate,
  ProductVariant,
  Promotion,
  ShippingZone,
  StoreSettings,
} from '../types/index.ts';
import { EGYPT_GOVERNORATES } from '../data/egyptGovernorates.ts';
import {
  DEFAULT_STORE_SETTINGS,
  SEED_CATEGORIES,
  SEED_PRIVATE_PRODUCTS,
  SEED_PROMOTIONS,
  SEED_PUBLIC_PRODUCTS,
  SUVARI_MEDIA,
} from '../data/seedCatalog.ts';
import {
  OWNER_ADMIN_EMAIL,
  calculateAuthoritativeOrder,
  canModifyAdminAccount,
  constantTimeEqualHex,
  hasPrivateProductFields,
  hashTrackingVerification,
  isOrderStatusTransitionAllowed,
  isSafeAssetUrl,
  isSafeExternalUrl,
  isSafeStoragePath,
  sanitizePublicStatusHistory,
  sanitizePublicTracking,
  trackingRateLimiter,
  validateMediaFileInput,
} from './securityValidation.ts';

function clean<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
}

export function makeSafeId(prefix: string): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const rand = Array.from(bytes)
    .map((b) => b.toString(36).padStart(2, '0'))
    .join('')
    .slice(0, 6)
    .toUpperCase();
  const ts = Date.now().toString(36).toUpperCase();
  return `${prefix}-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateOrderNumber(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  const num = 100000 + (bytes[0] % 900000);
  const tail = Date.now().toString(36).slice(-2).toUpperCase();
  return `SUV-${num}${tail}`;
}

function toPublicProductProjection(id: string, raw: Record<string, unknown>): Product {
  const leaks = hasPrivateProductFields(raw);
  if (leaks.length > 0) {
    console.warn(`Stripped unexpected private fields from public product ${id}:`, leaks);
  }
  const rawVariants = Array.isArray(raw.variants) ? raw.variants : [];
  const variants: ProductVariant[] = rawVariants.slice(0, 12).map((item) => {
    const v = item as Record<string, unknown>;
    return clean({
      id: String(v.id || ''),
      colorNameAr: String(v.colorNameAr || ''),
      colorNameEn: String(v.colorNameEn || ''),
      colorHex: String(v.colorHex || '#121214'),
      size: String(v.size || 'STD'),
      skuSuffix: String(v.skuSuffix || 'STD'),
      available:
        typeof v.available === 'boolean'
          ? v.available
          : Number(v.stock ?? 1) > 0,
      priceDelta: typeof v.priceDelta === 'number' ? v.priceDelta : undefined,
    });
  });

  const stockFallback = typeof raw.stockQuantity === 'number' ? raw.stockQuantity : undefined;
  return clean({
    id,
    sku: String(raw.sku || ''),
    slug: String(raw.slug || id),
    categorySlug: String(raw.categorySlug || ''),
    nameAr: String(raw.nameAr || ''),
    nameEn: String(raw.nameEn || ''),
    descriptionAr: typeof raw.descriptionAr === 'string' ? raw.descriptionAr : undefined,
    descriptionEn: typeof raw.descriptionEn === 'string' ? raw.descriptionEn : undefined,
    craftNoteAr: typeof raw.craftNoteAr === 'string' ? raw.craftNoteAr : undefined,
    craftNoteEn: typeof raw.craftNoteEn === 'string' ? raw.craftNoteEn : undefined,
    materialAr: typeof raw.materialAr === 'string' ? raw.materialAr : undefined,
    materialEn: typeof raw.materialEn === 'string' ? raw.materialEn : undefined,
    sellingPrice: Math.max(0, Number(raw.sellingPrice) || 0),
    compareAtPrice:
      typeof raw.compareAtPrice === 'number' ? raw.compareAtPrice : undefined,
    available:
      typeof raw.available === 'boolean'
        ? raw.available
        : stockFallback !== undefined
          ? stockFallback > 0
          : true,
    lowStock:
      typeof raw.lowStock === 'boolean'
        ? raw.lowStock
        : stockFallback !== undefined
          ? stockFallback > 0 && stockFallback <= 5
          : false,
    status: (raw.status as Product['status']) || 'active',
    featured: Boolean(raw.featured),
    model3dType: (raw.model3dType as Product['model3dType']) || 'none',
    model3dUrl: typeof raw.model3dUrl === 'string' ? raw.model3dUrl : '',
    images: Array.isArray(raw.images)
      ? raw.images.filter((u): u is string => typeof u === 'string' && isSafeAssetUrl(u)).slice(0, 10)
      : [],
    variants,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  });
}

// ---------- Audit Log ----------
export async function logAdminAudit(
  action: string,
  targetType: string,
  targetId: string,
  summary: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email || !user.emailVerified) return;
  const id = makeSafeId('AUD');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      actorUid: user.uid,
      actorEmail: user.email,
      action: action.slice(0, 120),
      targetType: targetType.slice(0, 64),
      targetId: targetId.slice(0, 128),
      summary: summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Audit log write skipped:', error);
  }
}

// ---------- Public Storefront Queries ----------
export async function fetchStoreSettings(): Promise<StoreSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    if (!snap.exists()) return null;
    return snap.data() as StoreSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/store');
  }
}

export async function fetchActiveCategories(): Promise<Category[]> {
  try {
    const q = query(
      collection(db, 'categories'),
      where('active', '==', true),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  }
}

export async function fetchActiveProducts(): Promise<Product[]> {
  try {
    const q = query(
      collection(db, 'products'),
      where('status', '==', 'active'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      toPublicProductProjection(d.id, d.data() as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function fetchActiveShippingZones(): Promise<ShippingZone[]> {
  try {
    const q = query(
      collection(db, 'shippingZones'),
      where('active', '==', true),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ShippingZone, 'id'>) }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'shippingZones');
  }
}

export async function fetchActivePromotions(): Promise<Promotion[]> {
  try {
    const q = query(
      collection(db, 'promotions'),
      where('active', '==', true),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Promotion, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'promotions');
  }
}

// ---------- Order Placement ----------
// NOTE: On a Google-hosted Starter Tier project without user-managed IAM / Cloud Functions,
// totals are re-read from authoritative Firestore catalog documents client-side and
// strictly bounded by Firestore rules (no costTotalEgp allowed from clients, exact sum check).
// Full server-authoritative transactional order creation & stock decrement require upgrading
// the Firebase project to enable Cloud Functions.
export async function placeCustomerOrder(input: {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  governorateCode: string;
  address: string;
  notes?: string;
  couponCode?: string;
  cartItems: CartItem[];
}): Promise<{ orderNumber: string; phoneLast4: string }> {
  const digits = input.customerPhone.replace(/\D/g, '');
  if (digits.length < 8) {
    throw new Error('Please enter a valid phone number.');
  }
  const phoneLast4 = digits.slice(-4).padStart(4, '0');
  const orderNumber = generateOrderNumber();
  const nowIso = new Date().toISOString();

  // Re-fetch authoritative public catalog, shipping zone, settings, and optional promo
  const [settings, zoneSnap, productSnaps] = await Promise.all([
    fetchStoreSettings(),
    getDoc(doc(db, 'shippingZones', input.governorateCode.trim().toUpperCase())),
    Promise.all(
      input.cartItems.slice(0, 30).map((ci) => getDoc(doc(db, 'products', ci.productId)))
    ),
  ]);

  if (!zoneSnap.exists()) {
    throw new Error('Selected governorate is unavailable.');
  }
  const shippingZone = {
    id: zoneSnap.id,
    ...(zoneSnap.data() as Omit<ShippingZone, 'id'>),
  };

  const productsById = new Map<string, Product>();
  for (const snap of productSnaps) {
    if (snap.exists()) {
      productsById.set(
        snap.id,
        toPublicProductProjection(snap.id, snap.data() as Record<string, unknown>)
      );
    }
  }

  let promotion: Promotion | null = null;
  const normalizedCoupon = input.couponCode?.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (normalizedCoupon) {
    const promoSnap = await getDoc(doc(db, 'promotions', normalizedCoupon));
    if (promoSnap.exists()) {
      promotion = { id: promoSnap.id, ...(promoSnap.data() as Omit<Promotion, 'id'>) };
    }
  }

  const calc = calculateAuthoritativeOrder({
    lines: input.cartItems.slice(0, 30).map((ci) => ({
      productId: ci.productId,
      variantId: ci.variantId,
      quantity: ci.quantity,
    })),
    productsById,
    shippingZone,
    promotion,
    couponCode: normalizedCoupon,
    freeShippingThresholdEgp: settings?.freeShippingThresholdEgp ?? 2500,
  });

  if (!calc.ok || calc.subtotalEgp === undefined || calc.totalEgp === undefined) {
    throw new Error(calc.error || 'Order validation failed.');
  }

  const items = input.cartItems.slice(0, 30).map((ci) => {
    const prod = productsById.get(ci.productId)!;
    const variant = prod.variants.find((v) => v.id === ci.variantId);
    const unitPrice = Math.max(0, Number(prod.sellingPrice) + (variant?.priceDelta || 0));
    return {
      productId: prod.id,
      sku: variant ? `${prod.sku}-${variant.skuSuffix}` : prod.sku,
      nameAr: prod.nameAr.slice(0, 140),
      nameEn: prod.nameEn.slice(0, 140),
      variantId: variant?.id || 'default',
      variantLabelAr: variant
        ? `${variant.colorNameAr} (${variant.size})`
        : ci.variantLabelAr.slice(0, 80),
      variantLabelEn: variant
        ? `${variant.colorNameEn} (${variant.size})`
        : ci.variantLabelEn.slice(0, 80),
      colorHex: variant?.colorHex || ci.colorHex,
      unitPrice,
      quantity: Math.floor(Number(ci.quantity)),
      imageUrl: isSafeAssetUrl(prod.images[0] || '') ? prod.images[0] || '' : '',
    };
  });

  const adminStatusHistory = [
    {
      status: 'pending' as OrderStatus,
      noteAr: 'تم استلام الطلب بنجاح وجارٍ مراجعته من فريق سوفاري.',
      noteEn: 'Order received and awaiting confirmation by the SUVARI team.',
      actor: 'customer',
      at: nowIso,
    },
  ];
  const publicStatusHistory = sanitizePublicStatusHistory(adminStatusHistory);
  const verificationHash = await hashTrackingVerification(orderNumber, phoneLast4);

  const orderDoc = clean({
    orderNumber,
    userId: auth.currentUser?.uid,
    customerName: input.customerName.trim().slice(0, 120),
    customerPhone: input.customerPhone.trim().slice(0, 24),
    phoneLast4,
    customerEmail: input.customerEmail?.trim().slice(0, 160) || undefined,
    governorateCode: shippingZone.code,
    governorateNameAr: shippingZone.nameAr,
    governorateNameEn: shippingZone.nameEn,
    address: input.address.trim().slice(0, 400),
    notes: input.notes?.trim().slice(0, 500) || undefined,
    paymentMethod: 'cod',
    status: 'pending',
    couponCode: normalizedCoupon || undefined,
    subtotalEgp: calc.subtotalEgp,
    discountEgp: calc.discountEgp ?? 0,
    shippingFeeEgp: calc.shippingFeeEgp ?? 0,
    totalEgp: calc.totalEgp,
    items,
    statusHistory: adminStatusHistory,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const trackingDoc: OrderTrackingDoc = {
    orderNumber,
    verificationHash,
    governorateNameAr: shippingZone.nameAr,
    governorateNameEn: shippingZone.nameEn,
    etaAr: shippingZone.etaAr,
    etaEn: shippingZone.etaEn,
    status: 'pending',
    itemCount: calc.itemCount ?? 1,
    statusHistory: publicStatusHistory,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', orderNumber), orderDoc);
    batch.set(doc(db, 'orderTracking', orderNumber), trackingDoc);
    await batch.commit();
    return { orderNumber, phoneLast4 };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderNumber}`);
  }
}

export async function lookupOrderTracking(
  orderNumber: string,
  phoneLast4: string
): Promise<{ data: OrderTracking | null; rateLimited?: boolean; retryAfterSec?: number }> {
  const safeOrderNum = orderNumber.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const cleanDigits = phoneLast4.replace(/\D/g, '').slice(-4);
  if (safeOrderNum.length < 6 || cleanDigits.length !== 4) {
    return { data: null };
  }

  const limitCheck = trackingRateLimiter.check(safeOrderNum);
  if (!limitCheck.allowed) {
    return { data: null, rateLimited: true, retryAfterSec: limitCheck.retryAfterSec };
  }

  try {
    const snap = await getDoc(doc(db, 'orderTracking', safeOrderNum));
    if (!snap.exists()) {
      trackingRateLimiter.recordFailure(safeOrderNum);
      return { data: null };
    }
    const raw = snap.data() as Record<string, unknown>;
    const expectedHash = typeof raw.verificationHash === 'string' ? raw.verificationHash : '';
    const candidateHash = await hashTrackingVerification(safeOrderNum, cleanDigits);

    if (expectedHash) {
      if (!constantTimeEqualHex(expectedHash, candidateHash)) {
        trackingRateLimiter.recordFailure(safeOrderNum);
        return { data: null };
      }
    } else if (typeof raw.phoneLast4 === 'string') {
      // Backwards-compatibility fallback for pre-migration records only
      if (raw.phoneLast4 !== cleanDigits) {
        trackingRateLimiter.recordFailure(safeOrderNum);
        return { data: null };
      }
    } else {
      trackingRateLimiter.recordFailure(safeOrderNum);
      return { data: null };
    }

    trackingRateLimiter.recordSuccess(safeOrderNum);
    return { data: sanitizePublicTracking(raw) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `orderTracking/${safeOrderNum}`);
  }
}

export async function submitCustomerInquiry(input: {
  name: string;
  email?: string;
  phone?: string;
  subject?: string;
  message: string;
}): Promise<void> {
  const id = makeSafeId('INQ');
  try {
    await setDoc(
      doc(db, 'inquiries', id),
      clean({
        name: input.name.trim().slice(0, 120),
        email: input.email?.trim().slice(0, 160) || undefined,
        phone: input.phone?.trim().slice(0, 24) || undefined,
        subject: input.subject?.trim().slice(0, 160) || undefined,
        message: input.message.trim().slice(0, 1500),
        status: 'new',
        createdAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `inquiries/${id}`);
  }
}

// ---------- Admin Queries & Mutations ----------
export async function checkUserAdminAccess(
  uid: string,
  email: string | null,
  emailVerified: boolean
): Promise<AdminUser | null> {
  if (!emailVerified || !email) return null;
  if (email.toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase()) {
    return {
      id: uid,
      email,
      displayName: 'SUVARI Owner',
      role: 'super_admin',
      active: true,
    };
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Omit<AdminUser, 'id'>;
    if (!data.active) return null;
    return { id: snap.id, ...data };
  } catch {
    return null;
  }
}

export async function adminFetchAllProducts(): Promise<AdminProduct[]> {
  try {
    const [pubSnap, privSnap] = await Promise.all([
      getDocs(query(collection(db, 'products'), limit(200))),
      getDocs(query(collection(db, 'productPrivate'), limit(200))),
    ]);

    const privMap = new Map<string, ProductPrivate>();
    privSnap.docs.forEach((d) => {
      privMap.set(d.id, { id: d.id, ...(d.data() as Omit<ProductPrivate, 'id'>) });
    });

    return pubSnap.docs.map((d) => {
      const pub = toPublicProductProjection(d.id, d.data() as Record<string, unknown>);
      const priv = privMap.get(d.id);
      const variants: AdminProductVariant[] = pub.variants.map((v) => ({
        ...v,
        stock: Number(priv?.variantStocks?.[v.id] ?? 0),
      }));
      return {
        ...pub,
        costPrice: Number(priv?.costPrice ?? 0),
        stockQuantity: Number(priv?.stockQuantity ?? 0),
        soldCount: Number(priv?.soldCount ?? 0),
        internalNotes: priv?.internalNotes,
        supplierInfo: priv?.supplierInfo,
        variants,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products+productPrivate');
  }
}

export async function adminFetchAllCategories(): Promise<Category[]> {
  try {
    const snap = await getDocs(query(collection(db, 'categories'), limit(50)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  }
}

export async function adminFetchAllOrders(): Promise<Order[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(200))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function adminFetchAllShippingZones(): Promise<ShippingZone[]> {
  try {
    const snap = await getDocs(query(collection(db, 'shippingZones'), limit(50)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ShippingZone, 'id'>) }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'shippingZones');
  }
}

export async function adminFetchAllPromotions(): Promise<Promotion[]> {
  try {
    const snap = await getDocs(query(collection(db, 'promotions'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Promotion, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'promotions');
  }
}

export async function adminFetchAllMedia(): Promise<MediaAsset[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'media'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MediaAsset, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'media');
  }
}

export async function adminFetchAllInquiries(): Promise<Inquiry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'inquiries'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Inquiry, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'inquiries');
  }
}

export async function adminFetchAllAdmins(): Promise<AdminUser[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminUser, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function adminFetchAuditLogs(): Promise<AuditLog[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

export async function adminFetchCustomers(): Promise<CustomerRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'customers'), limit(200)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CustomerRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'customers');
  }
}

export async function adminSaveProduct(
  product: Omit<AdminProduct, 'id' | 'createdAt' | 'updatedAt' | 'available' | 'lowStock'>,
  existingId?: string
): Promise<string> {
  const id = existingId || slugify(product.slug || product.nameEn) || makeSafeId('PRD');
  const safeSku = product.sku.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40);
  const safeSlug = (slugify(product.slug || product.nameEn) || id.toLowerCase()).slice(0, 100);
  const stockQuantity = Math.max(0, Math.round(Number(product.stockQuantity) || 0));
  const safeImages = (product.images || [])
    .map((u) => u.trim())
    .filter((u) => u.length > 0 && isSafeAssetUrl(u))
    .slice(0, 10);

  if (product.model3dUrl && !isSafeAssetUrl(product.model3dUrl)) {
    throw new Error('Invalid 3D model URL. Must be HTTPS.');
  }

  const variantStocks: Record<string, number> = {};
  const publicVariants: ProductVariant[] = (product.variants || []).slice(0, 12).map((v) => {
    const vStock = Math.max(0, Math.round(Number(v.stock) || 0));
    variantStocks[v.id] = vStock;
    return clean({
      id: v.id,
      colorNameAr: v.colorNameAr.trim().slice(0, 60),
      colorNameEn: v.colorNameEn.trim().slice(0, 60),
      colorHex: /^#[0-9a-fA-F]{6}$/.test(v.colorHex) ? v.colorHex : '#121214',
      size: v.size.trim().slice(0, 24),
      skuSuffix: v.skuSuffix.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24) || 'STD',
      available: vStock > 0,
      priceDelta: typeof v.priceDelta === 'number' ? v.priceDelta : undefined,
    });
  });

  const publicPayload = clean({
    sku: safeSku,
    slug: safeSlug,
    categorySlug: product.categorySlug,
    nameAr: product.nameAr.trim().slice(0, 140),
    nameEn: product.nameEn.trim().slice(0, 140),
    descriptionAr: product.descriptionAr?.trim().slice(0, 2000) || undefined,
    descriptionEn: product.descriptionEn?.trim().slice(0, 2000) || undefined,
    craftNoteAr: product.craftNoteAr?.trim().slice(0, 600) || undefined,
    craftNoteEn: product.craftNoteEn?.trim().slice(0, 600) || undefined,
    materialAr: product.materialAr?.trim().slice(0, 160) || undefined,
    materialEn: product.materialEn?.trim().slice(0, 160) || undefined,
    sellingPrice: Math.max(0, Number(product.sellingPrice) || 0),
    compareAtPrice: product.compareAtPrice ? Number(product.compareAtPrice) : undefined,
    available: stockQuantity > 0,
    lowStock: stockQuantity > 0 && stockQuantity <= 5,
    status: product.status,
    featured: Boolean(product.featured),
    model3dType: product.model3dType || 'none',
    model3dUrl: product.model3dUrl?.trim() || '',
    images: safeImages,
    variants: publicVariants,
  });

  const privatePayload = clean({
    sku: safeSku,
    costPrice: Math.max(0, Number(product.costPrice) || 0),
    stockQuantity,
    soldCount: Math.max(0, Math.round(Number(product.soldCount) || 0)),
    internalNotes: product.internalNotes?.trim().slice(0, 1000) || undefined,
    supplierInfo: product.supplierInfo?.trim().slice(0, 500) || undefined,
    variantStocks,
    updatedAt: serverTimestamp(),
  });

  try {
    const batch = writeBatch(db);
    const pubRef = doc(db, 'products', id);
    const privRef = doc(db, 'productPrivate', id);
    if (existingId) {
      batch.update(pubRef, {
        ...publicPayload,
        costPrice: deleteField(),
        stockQuantity: deleteField(),
        soldCount: deleteField(),
        updatedAt: serverTimestamp(),
      });
      batch.set(privRef, privatePayload, { merge: true });
      await batch.commit();
      await logAdminAudit('product.update', 'product', id, `Updated ${safeSku} (${publicPayload.nameEn})`);
    } else {
      batch.set(pubRef, {
        ...publicPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(privRef, privatePayload);
      await batch.commit();
      await logAdminAudit('product.create', 'product', id, `Created ${safeSku} (${publicPayload.nameEn})`);
    }
    return id;
  } catch (error) {
    handleFirestoreError(
      error,
      existingId ? OperationType.UPDATE : OperationType.CREATE,
      `products/${id}`
    );
  }
}

export async function adminArchiveProduct(id: string, sku: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'products', id), {
      status: 'archived',
      available: false,
      updatedAt: serverTimestamp(),
    });
    await logAdminAudit('product.archive', 'product', id, `Archived ${sku}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${id}`);
  }
}

export async function adminSaveCategory(
  cat: Omit<Category, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || slugify(cat.slug || cat.nameEn) || makeSafeId('CAT');
  if (cat.imageUrl && !isSafeAssetUrl(cat.imageUrl)) {
    throw new Error('Invalid category image URL.');
  }
  const payload = clean({
    slug: slugify(cat.slug || cat.nameEn).slice(0, 64),
    nameAr: cat.nameAr.trim().slice(0, 80),
    nameEn: cat.nameEn.trim().slice(0, 80),
    descriptionAr: cat.descriptionAr?.trim().slice(0, 400) || undefined,
    descriptionEn: cat.descriptionEn?.trim().slice(0, 400) || undefined,
    imageUrl: cat.imageUrl?.trim() || '',
    sortOrder: Number(cat.sortOrder) || 0,
    active: Boolean(cat.active),
  });
  try {
    if (existingId) {
      await updateDoc(doc(db, 'categories', id), { ...payload, updatedAt: serverTimestamp() });
      await logAdminAudit('category.update', 'category', id, `Updated category ${payload.nameEn}`);
    } else {
      await setDoc(doc(db, 'categories', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAdminAudit('category.create', 'category', id, `Created category ${payload.nameEn}`);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${id}`);
  }
}

export async function adminUpdateOrderStatus(
  order: Order,
  nextStatus: OrderStatus,
  noteAr: string,
  noteEn: string,
  actorIsSuperAdmin: boolean = false
): Promise<void> {
  if (!isOrderStatusTransitionAllowed(order.status, nextStatus, actorIsSuperAdmin)) {
    throw new Error('Terminal orders cannot be modified except by a super_admin.');
  }
  const actor = auth.currentUser?.email || 'admin';
  const entry = {
    status: nextStatus,
    noteAr: noteAr.slice(0, 200),
    noteEn: noteEn.slice(0, 200),
    actor,
    at: new Date().toISOString(),
  };
  const updatedAdminHistory = [...(order.statusHistory || []), entry].slice(-20);
  // Strictly strip actor emails & internal notes from public orderTracking!
  const updatedPublicHistory = sanitizePublicStatusHistory(updatedAdminHistory);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', order.id), {
      status: nextStatus,
      statusHistory: updatedAdminHistory,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'orderTracking', order.orderNumber), {
      status: nextStatus,
      statusHistory: updatedPublicHistory,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logAdminAudit(
      'order.status_change',
      'order',
      order.orderNumber,
      `${order.status} -> ${nextStatus}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function adminSaveShippingZone(zone: ShippingZone): Promise<void> {
  try {
    await setDoc(doc(db, 'shippingZones', zone.id), {
      code: zone.code.toUpperCase(),
      nameAr: zone.nameAr.slice(0, 80),
      nameEn: zone.nameEn.slice(0, 80),
      feeEgp: Math.max(0, Number(zone.feeEgp) || 0),
      etaAr: zone.etaAr.slice(0, 80),
      etaEn: zone.etaEn.slice(0, 80),
      active: Boolean(zone.active),
      sortOrder: Number(zone.sortOrder) || 0,
      updatedAt: serverTimestamp(),
    });
    await logAdminAudit('shipping.update', 'shippingZone', zone.code, `Set fee ${zone.feeEgp} EGP`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shippingZones/${zone.id}`);
  }
}

export async function adminSavePromotion(
  promo: Omit<Promotion, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id =
    existingId ||
    promo.code.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32) ||
    makeSafeId('PRM');
  const clampedValue =
    promo.type === 'percentage'
      ? Math.max(1, Math.min(100, Number(promo.value) || 0))
      : Math.max(1, Number(promo.value) || 0);
  const payload = clean({
    code: promo.code.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32),
    titleAr: promo.titleAr.trim().slice(0, 120),
    titleEn: promo.titleEn.trim().slice(0, 120),
    type: promo.type,
    value: clampedValue,
    minOrderEgp: Math.max(0, Number(promo.minOrderEgp) || 0),
    startsAt: promo.startsAt || undefined,
    endsAt: promo.endsAt || undefined,
    active: Boolean(promo.active),
    usageCount: Number(promo.usageCount) || 0,
  });
  try {
    if (existingId) {
      await updateDoc(doc(db, 'promotions', id), { ...payload, updatedAt: serverTimestamp() });
      await logAdminAudit('promotion.update', 'promotion', id, `Updated coupon ${payload.code}`);
    } else {
      await setDoc(doc(db, 'promotions', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAdminAudit('promotion.create', 'promotion', id, `Created coupon ${payload.code}`);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `promotions/${id}`);
  }
}

export async function adminDeletePromotion(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'promotions', id));
    await logAdminAudit('promotion.delete', 'promotion', id, `Deleted coupon ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `promotions/${id}`);
  }
}

export async function adminSaveSettings(
  settings: Omit<StoreSettings, 'updatedAt'>
): Promise<void> {
  if (settings.logoUrl && !isSafeAssetUrl(settings.logoUrl)) {
    throw new Error('Logo URL must be HTTPS or a bundled asset path.');
  }
  if (settings.heroImageUrl && !isSafeAssetUrl(settings.heroImageUrl)) {
    throw new Error('Hero image URL must be HTTPS or a bundled asset path.');
  }
  if (settings.instagramUrl && !isSafeExternalUrl(settings.instagramUrl)) {
    throw new Error('Instagram URL must start with https://');
  }
  if (settings.facebookUrl && !isSafeExternalUrl(settings.facebookUrl)) {
    throw new Error('Facebook URL must start with https://');
  }

  const payload = clean({
    brandName: settings.brandName.trim().slice(0, 80) || 'SUVARI',
    taglineAr: settings.taglineAr?.trim().slice(0, 200) || '',
    taglineEn: settings.taglineEn?.trim().slice(0, 200) || '',
    logoUrl: settings.logoUrl?.trim() || '',
    heroImageUrl: settings.heroImageUrl?.trim() || '',
    heroHeadlineAr: settings.heroHeadlineAr?.trim().slice(0, 200) || '',
    heroHeadlineEn: settings.heroHeadlineEn?.trim().slice(0, 200) || '',
    contactEmail: settings.contactEmail?.trim().slice(0, 160) || '',
    contactPhone: settings.contactPhone?.trim().slice(0, 40) || '',
    whatsappNumber: settings.whatsappNumber?.trim().slice(0, 40) || '',
    addressAr: settings.addressAr?.trim().slice(0, 240) || '',
    addressEn: settings.addressEn?.trim().slice(0, 240) || '',
    instagramUrl: settings.instagramUrl?.trim().slice(0, 300) || '',
    facebookUrl: settings.facebookUrl?.trim().slice(0, 300) || '',
    defaultLanguage: settings.defaultLanguage,
    currency: 'EGP',
    freeShippingThresholdEgp: Math.max(0, Number(settings.freeShippingThresholdEgp) || 0),
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'settings', 'store'), payload);
    await logAdminAudit('settings.update', 'settings', 'store', 'Updated global store settings');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/store');
  }
}

export async function adminUploadMediaFile(
  file: File,
  slot: MediaAsset['slot'],
  altAr?: string,
  altEn?: string
): Promise<MediaAsset> {
  const validation = validateMediaFileInput({
    name: file.name,
    type: file.type,
    size: file.size,
    slot,
  });
  if (!validation.ok || !validation.safeName) {
    throw new Error(validation.error || 'Invalid image file.');
  }

  const path = `suvari-media/${slot}/${Date.now()}-${validation.safeName}`;
  if (!isSafeStoragePath(path)) {
    throw new Error('Rejected unsafe storage path.');
  }

  const sRef = storageRef(storage, path);
  await uploadBytes(sRef, file, {
    contentType: file.type,
    customMetadata: {
      uploadedBy: auth.currentUser?.uid || 'admin',
      slot,
    },
  });
  const url = await getDownloadURL(sRef);

  const id = makeSafeId('MED');
  const record = {
    url,
    storagePath: path,
    fileName: validation.safeName,
    mimeType: file.type,
    sizeBytes: file.size,
    altAr: altAr?.slice(0, 200) || '',
    altEn: altEn?.slice(0, 200) || '',
    slot,
    uploadedBy: auth.currentUser?.uid || 'admin',
    createdAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'media', id), record);
  await logAdminAudit('media.upload', 'media', id, `Uploaded ${validation.safeName} (${slot})`);
  return { id, ...record };
}

export async function adminRegisterMediaUrl(
  url: string,
  fileName: string,
  slot: MediaAsset['slot'],
  altAr?: string,
  altEn?: string
): Promise<MediaAsset> {
  const cleanUrl = url.trim();
  if (!cleanUrl || !isSafeAssetUrl(cleanUrl)) {
    throw new Error('Only safe HTTPS image URLs or bundled asset paths are allowed.');
  }
  const id = makeSafeId('MED');
  const record = {
    url: cleanUrl.slice(0, 600),
    fileName: fileName.trim().replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180) || 'asset.jpg',
    slot,
    altAr: altAr?.slice(0, 200) || '',
    altEn: altEn?.slice(0, 200) || '',
    uploadedBy: auth.currentUser?.uid || 'admin',
    createdAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'media', id), record);
  await logAdminAudit('media.register', 'media', id, `Registered ${record.fileName}`);
  return { id, ...record };
}

export async function adminDeleteMedia(asset: MediaAsset): Promise<void> {
  try {
    if (asset.storagePath && isSafeStoragePath(asset.storagePath)) {
      await deleteObject(storageRef(storage, asset.storagePath)).catch(() => undefined);
    }
    await deleteDoc(doc(db, 'media', asset.id));
    await logAdminAudit('media.delete', 'media', asset.id, `Deleted ${asset.fileName}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `media/${asset.id}`);
  }
}

export async function adminUpdateInquiryStatus(
  id: string,
  status: Inquiry['status']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'inquiries', id), { status });
    await logAdminAudit('inquiry.update', 'inquiry', id, `Marked inquiry ${status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `inquiries/${id}`);
  }
}

export async function adminSaveAdminUser(
  uid: string,
  data: Omit<AdminUser, 'id' | 'createdAt' | 'updatedAt'>,
  isExisting: boolean,
  actorRole: AdminRole = 'staff'
): Promise<void> {
  const cleanUid = uid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const allowed = canModifyAdminAccount({
    actorIsSuperAdmin: actorRole === 'super_admin',
    actorEmail: auth.currentUser?.email || null,
    targetEmail: data.email,
    targetActive: data.active,
    nextRole: data.role,
  });
  if (!allowed) {
    throw new Error('Only super_admin can manage admin accounts, and the owner account is protected.');
  }

  try {
    if (isExisting) {
      await updateDoc(doc(db, 'admins', cleanUid), {
        email: data.email.trim().slice(0, 160),
        displayName: data.displayName?.trim().slice(0, 120) || '',
        role: data.role,
        active: Boolean(data.active),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'admins', cleanUid), {
        email: data.email.trim().slice(0, 160),
        displayName: data.displayName?.trim().slice(0, 120) || '',
        role: data.role,
        active: Boolean(data.active),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await logAdminAudit('admin.save', 'admin', cleanUid, `Role ${data.role} for ${data.email}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${cleanUid}`);
  }
}

// ---------- Explicit One-Click Starter Catalog Initialization ----------
export async function adminInitializeStarterCatalog(): Promise<void> {
  const batch = writeBatch(db);

  batch.set(doc(db, 'settings', 'store'), {
    ...DEFAULT_STORE_SETTINGS,
    updatedAt: serverTimestamp(),
  });

  SEED_CATEGORIES.forEach((cat) => {
    batch.set(doc(db, 'categories', cat.slug), {
      ...cat,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  // Strict public / private product split
  SEED_PUBLIC_PRODUCTS.forEach((prd) => {
    batch.set(doc(db, 'products', prd.slug), {
      ...prd,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const priv = SEED_PRIVATE_PRODUCTS[prd.slug];
    if (priv) {
      batch.set(doc(db, 'productPrivate', prd.slug), {
        ...priv,
        updatedAt: serverTimestamp(),
      });
    }
  });

  EGYPT_GOVERNORATES.forEach((gov) => {
    batch.set(doc(db, 'shippingZones', gov.code), {
      ...gov,
      updatedAt: serverTimestamp(),
    });
  });

  SEED_PROMOTIONS.forEach((promo) => {
    batch.set(doc(db, 'promotions', promo.code), {
      ...promo,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  Object.entries(SUVARI_MEDIA).forEach(([key, url]) => {
    batch.set(doc(db, 'media', `SEED-${key}`), {
      url,
      fileName: `${key}.jpg`,
      slot: key === 'heroCampaign' ? 'hero' : 'product',
      altAr: 'صورة استوديو سوفاري',
      altEn: `SUVARI editorial studio image: ${key}`,
      uploadedBy: auth.currentUser?.uid || 'admin',
      createdAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
    await logAdminAudit(
      'catalog.initialize',
      'system',
      'starter',
      'Initialized 4 suit categories, 6 suits/shirts (no accessories), 27 governorates, 2 promotions, and settings'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch:starter-catalog');
  }
}
