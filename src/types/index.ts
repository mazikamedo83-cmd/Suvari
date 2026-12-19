export type Language = 'ar' | 'en';

export type OrderStatus = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';

export type ProductStatus = 'active' | 'draft' | 'archived';

export type Model3dType = 'none' | 'belt' | 'necktie' | 'cufflinks' | 'lapel_pin';

export type AdminRole = 'super_admin' | 'manager' | 'staff';

/** Public catalog variant (NO exact numeric stock counts exposed). */
export interface ProductVariant {
  id: string;
  colorNameAr: string;
  colorNameEn: string;
  colorHex: string;
  size: string;
  skuSuffix: string;
  available: boolean;
  priceDelta?: number;
  barcode?: string;
  variantImageUrl?: string;
  stockQty?: number;
  reservedQty?: number;
}

/** Admin-only variant combining public attributes with numeric stock. */
export interface AdminProductVariant extends ProductVariant {
  stock: number;
  warehouseStocks?: Record<string, number>;
}

export interface Category {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr?: string;
  descriptionEn?: string;
  imageUrl?: string;
  sortOrder: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

/** Public storefront product stored at /products/{productId}. Zero cost or margin fields. */
export interface Product {
  id: string;
  sku: string;
  slug: string;
  categorySlug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr?: string;
  descriptionEn?: string;
  craftNoteAr?: string;
  craftNoteEn?: string;
  materialAr?: string;
  materialEn?: string;
  sellingPrice: number;
  compareAtPrice?: number;
  available: boolean;
  lowStock?: boolean;
  status: ProductStatus;
  featured: boolean;
  model3dType?: Model3dType;
  model3dUrl?: string;
  images: string[];
  variants: ProductVariant[];
  barcode?: string;
  subcategory?: string;
  occasionSlugs?: string[];
  isNewArrival?: boolean;
  isBestSeller?: boolean;
  tryOnEligible?: boolean;
  tryOnGarmentImageUrl?: string;
  tryOnCategory?: 'tops' | 'bottoms' | 'one-pieces' | 'auto';
  sizeChartId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

/** Admin-only private product data stored at /productPrivate/{productId}. */
export interface ProductPrivate {
  id: string;
  sku: string;
  costPrice: number;
  stockQuantity: number;
  soldCount?: number;
  internalNotes?: string;
  supplierInfo?: string;
  variantStocks: Record<string, number>;
  updatedAt?: unknown;
}

/** Combined product view strictly for the authenticated Admin Dashboard. */
export interface AdminProduct extends Omit<Product, 'variants'> {
  costPrice: number;
  stockQuantity: number;
  soldCount?: number;
  internalNotes?: string;
  supplierInfo?: string;
  variants: AdminProductVariant[];
}

export interface ShippingZone {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  feeEgp: number;
  etaAr: string;
  etaEn: string;
  active: boolean;
  sortOrder: number;
  updatedAt?: unknown;
}

export interface Promotion {
  id: string;
  code: string;
  titleAr: string;
  titleEn: string;
  type: 'percentage' | 'fixed';
  value: number;
  minOrderEgp: number;
  startsAt?: string;
  endsAt?: string;
  active: boolean;
  usageCount?: number;
  source?: 'automatic_reward' | 'manual_branch' | 'marketing_campaign' | 'customer_service';
  issuedBy?: string;
  boundCustomerPhone?: string;
  eligibleProductIds?: string[];
  eligibleCategorySlugs?: string[];
  eligibleOccasionSlugs?: string[];
  maxDiscountEgp?: number;
  maxTotalRedemptions?: number;
  perCustomerLimit?: number;
  minQty?: number;
  stackable?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderItem {
  productId: string;
  sku: string;
  nameAr: string;
  nameEn: string;
  variantId?: string;
  variantLabelAr: string;
  variantLabelEn: string;
  colorHex?: string;
  unitPrice: number;
  quantity: number;
  imageUrl: string;
}

export interface StatusHistoryEntry {
  status: OrderStatus;
  noteAr: string;
  noteEn: string;
  actor: string;
  at: string;
}

/** Minimized public status timeline entry (no actor email or internal notes). */
export interface PublicStatusHistoryEntry {
  status: OrderStatus;
  noteAr: string;
  noteEn: string;
  at: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId?: string;
  customerName: string;
  customerPhone: string;
  phoneLast4: string;
  customerEmail?: string;
  governorateCode: string;
  governorateNameAr: string;
  governorateNameEn: string;
  address: string;
  notes?: string;
  paymentMethod: 'cod';
  status: OrderStatus;
  couponCode?: string;
  subtotalEgp: number;
  discountEgp: number;
  shippingFeeEgp: number;
  totalEgp: number;
  costTotalEgp?: number;
  items: OrderItem[];
  statusHistory: StatusHistoryEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

/** Minimized non-PII tracking projection returned to shoppers (zero name, phone, email, address, cost, or actor emails). */
export interface OrderTracking {
  orderNumber: string;
  governorateNameAr: string;
  governorateNameEn: string;
  etaAr?: string;
  etaEn?: string;
  status: OrderStatus;
  itemCount: number;
  statusHistory: PublicStatusHistoryEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

/** Stored tracking record containing salted SHA-256 verification hash instead of plaintext phoneLast4. */
export interface OrderTrackingDoc extends OrderTracking {
  verificationHash: string;
}

/** Public shopping cart item (no costPrice or internal stock counts). */
export interface CartItem {
  key: string;
  productId: string;
  sku: string;
  nameAr: string;
  nameEn: string;
  variantId: string;
  variantLabelAr: string;
  variantLabelEn: string;
  colorHex: string;
  unitPrice: number;
  quantity: number;
  imageUrl: string;
}

export interface MediaAsset {
  id: string;
  url: string;
  storagePath?: string;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  altAr?: string;
  altEn?: string;
  slot: 'product' | 'hero' | 'banner' | 'logo' | 'category';
  uploadedBy?: string;
  createdAt?: unknown;
}

export interface StoreSettings {
  brandName: string;
  taglineAr?: string;
  taglineEn?: string;
  logoUrl?: string;
  heroImageUrl?: string;
  heroHeadlineAr?: string;
  heroHeadlineEn?: string;
  contactEmail?: string;
  contactPhone?: string;
  whatsappNumber?: string;
  addressAr?: string;
  addressEn?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  defaultLanguage: Language;
  currency: 'EGP';
  freeShippingThresholdEgp: number;
  updatedAt?: unknown;
}

export interface Inquiry {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  subject?: string;
  message: string;
  status: 'new' | 'replied' | 'closed';
  createdAt?: unknown;
}

export interface AdminUser {
  id: string;
  email: string;
  displayName?: string;
  role: AdminRole;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  email?: string;
  governorateNameAr?: string;
  governorateNameEn?: string;
  orderCount: number;
  totalSpentEgp: number;
  lastOrderNumber?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type StorefrontRoute =
  | { page: 'home' }
  | { page: 'collections'; category?: string; occasion?: string; filter?: 'new' | 'bestseller' | 'offers' }
  | { page: 'product'; slug: string }
  | { page: 'atelier' }
  | { page: 'track' }
  | { page: 'about' }
  | { page: 'contact' }
  | { page: 'terms' }
  | { page: 'privacy' }
  | { page: 'returns' }
  | { page: 'checkout' }
  | { page: 'fitting' }
  | { page: 'confirmation'; orderNumber: string; phoneLast4: string }
  | { page: 'admin' };

export type TryOnGarmentCategory = 'tops' | 'bottoms' | 'one-pieces' | 'auto';
export type TryOnModelName = 'tryon-v1.6' | 'tryon-max';
export type TryOnMode = 'performance' | 'balanced' | 'quality';

export interface OccasionCollection {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  coverImageUrl: string;
  productIds: string[];
  sortOrder: number;
  active: boolean;
  featured: boolean;
  updatedAt?: number;
}

export interface WarehouseLocation {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  city: string;
  address: string;
  active: boolean;
  isDefault: boolean;
}

export type StockMovementType = 'in' | 'out' | 'reserve' | 'release' | 'adjust' | 'transfer';

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  variantId: string;
  size: string;
  color: string;
  warehouseId: string;
  type: StockMovementType;
  quantityDelta: number;
  physicalAfter: number;
  reservedAfter: number;
  reason: string;
  actor: string;
  createdAt: number;
}

export interface SizeChartRow {
  size: string;
  chestMinCm: number;
  chestMaxCm: number;
  waistMinCm: number;
  waistMaxCm: number;
  shoulderMinCm: number;
  shoulderMaxCm: number;
  heightMinCm: number;
  heightMaxCm: number;
  weightMinKg: number;
  weightMaxKg: number;
}

export interface SizeChart {
  id: string;
  nameAr: string;
  nameEn: string;
  categorySlug: string;
  noteAr: string;
  noteEn: string;
  rows: SizeChartRow[];
  updatedAt?: number;
}

export interface RewardCampaignConfig {
  enabled: boolean;
  requiredSuitCount: number;
  rewardType: 'percentage' | 'fixed';
  rewardValue: number;
  eligibleCategorySlugs: string[];
  eligibleProductIds: string[];
  minOrderEgp: number;
  expirationDays: number;
  accumulateAcrossOrders: boolean;
  autoIssue: boolean;
  reverseOnReturn: boolean;
}

export interface RewardIssuedRecord {
  couponCode: string;
  issuedAt: number;
  expiresAt: string;
  redeemedAt?: number;
  status: 'active' | 'redeemed' | 'expired' | 'revoked';
  triggerOrderNumbers: string[];
}

export interface RewardCustomerProgress {
  id: string;
  customerName: string;
  customerPhone: string;
  qualifyingCount: number;
  associatedOrderNumbers: string[];
  issuedRewards: RewardIssuedRecord[];
  updatedAt: number;
}

export interface CouponDeliveryRecord {
  id: string;
  couponCode: string;
  customerName: string;
  customerPhone: string;
  channel: 'whatsapp' | 'sms' | 'manual';
  status: 'pending' | 'sent' | 'manual' | 'failed';
  attempts: number;
  messagePreview: string;
  error?: string;
  updatedAt: number;
  createdAt: number;
}

export interface CouponUsageRecord {
  id: string;
  code: string;
  orderNumber: string;
  customerPhone: string;
  discountEgp: number;
  at: number;
}

export interface TryOnSettings {
  enabled: boolean;
  modelName: TryOnModelName;
  mode: TryOnMode;
  maxImageSizeMb: number;
  allowedFormats: string[];
  freeAttemptsPerCustomer: number;
  dailyGlobalLimit: number;
  requireAuth: boolean;
  allowSavingResults: boolean;
  retentionHours: number;
}

export interface TryOnJobSummary {
  id: string;
  fashnId: string;
  sessionKey: string;
  productId: string;
  productName: string;
  colorName: string;
  status: 'starting' | 'in_queue' | 'processing' | 'completed' | 'failed' | 'cancelled';
  errorMessage?: string;
  estimatedCredits: number;
  createdAt: number;
  completedAt?: number;
}

export interface PlatformOrderRecord {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  governorateNameAr: string;
  governorateNameEn: string;
  address: string;
  notes?: string;
  status: OrderStatus;
  couponCode?: string;
  subtotalEgp: number;
  discountEgp: number;
  shippingFeeEgp: number;
  totalEgp: number;
  items: CartItem[];
  warehouseId: string;
  stockState: 'reserved' | 'deducted' | 'released';
  rewardCounted: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PlatformAuditRecord {
  id: string;
  actor: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: number;
}

