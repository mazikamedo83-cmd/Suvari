import {
  AdminRole,
  Category,
  Language,
  MediaAsset,
  OccasionCollection,
  OrderStatus,
  PlatformAuditRecord,
  Product,
  Promotion,
  RewardCampaignConfig,
  ShippingZone,
  SizeChart,
  StockMovement,
  StoreSettings,
  WarehouseLocation,
} from './index.ts';

export type HomepageSectionId =
  | 'hero'
  | 'banners'
  | 'categories'
  | 'occasions'
  | 'featured'
  | 'offers'
  | 'rewards'
  | 'story'
  | 'fitting';

export interface HomepageSectionConfig {
  id: HomepageSectionId;
  enabled: boolean;
  sortOrder: number;
  labelAr: string;
  labelEn: string;
}

export interface DemoHeroBeatText {
  kickerAr: string;
  kickerEn: string;
  linesAr: string[];
  linesEn: string[];
  bodyAr?: string;
  bodyEn?: string;
  captionAr?: string;
  captionEn?: string;
  rightLinesAr?: string[];
  rightLinesEn?: string[];
}

export interface DemoHeroCopyOverride {
  opening: DemoHeroBeatText;
  shirt: DemoHeroBeatText;
  waistcoat: DemoHeroBeatText;
  jacket: DemoHeroBeatText;
  silhouette: DemoHeroBeatText;
  colour: DemoHeroBeatText;
  macro: DemoHeroBeatText;
  finale: DemoHeroBeatText;
  primaryCtaAr: string;
  primaryCtaEn: string;
  secondaryCtaAr: string;
  secondaryCtaEn: string;
}

export interface DemoStoryChapter {
  index: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
}

export interface DemoBanner {
  id: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  ctaLabelAr: string;
  ctaLabelEn: string;
  ctaTarget: 'collections' | 'fitting' | 'track' | 'about' | 'contact' | 'offers';
  imageUrl: string;
  active: boolean;
  device: 'all' | 'desktop' | 'mobile';
  sortOrder: number;
}

export interface DemoFooterLink {
  id: string;
  group: 'explore' | 'policies';
  labelAr: string;
  labelEn: string;
  target: 'collections' | 'home' | 'track' | 'about' | 'contact' | 'terms' | 'privacy' | 'returns' | 'fitting';
  enabled: boolean;
}

export interface DemoThemeConfig {
  primaryGold: string;
  primaryGoldHover: string;
  bgPrimary: string;
  bgSurface: string;
  textPrimary: string;
  textMuted: string;
  fontDisplayAr: string;
  fontDisplayEn: string;
  fontBodyAr: string;
  fontBodyEn: string;
  borderRadiusPx: number;
  desktopHeaderTall: boolean;
  mobileCompactHeader: boolean;
}

export interface DemoStoreSettings extends StoreSettings {
  announcementActive: boolean;
  announcementAr: string;
  announcementEn: string;
  showIntro: boolean;
  demoBannerVisible: boolean;
  tiktokUrl?: string;
  whatsappUrl?: string;
  copyrightAr: string;
  copyrightEn: string;
  welcomeMessageAr: string;
  welcomeMessageEn: string;
}

export interface DemoHomepageConfig {
  sections: HomepageSectionConfig[];
  heroCopy: DemoHeroCopyOverride;
  categoriesKickerAr: string;
  categoriesKickerEn: string;
  categoriesTitleAr: string;
  categoriesTitleEn: string;
  occasionsKickerAr: string;
  occasionsKickerEn: string;
  occasionsTitleAr: string;
  occasionsTitleEn: string;
  featuredKickerAr: string;
  featuredKickerEn: string;
  featuredTitleAr: string;
  featuredTitleEn: string;
  featuredSubtitleAr: string;
  featuredSubtitleEn: string;
  offersTitleAr: string;
  offersTitleEn: string;
  storyKickerAr: string;
  storyKickerEn: string;
  storyTitleAr: string;
  storyTitleEn: string;
  storySubtitleAr: string;
  storySubtitleEn: string;
  storyChapters: DemoStoryChapter[];
  fittingKickerAr: string;
  fittingKickerEn: string;
  fittingTitleAr: string;
  fittingTitleEn: string;
  fittingBodyAr: string;
  fittingBodyEn: string;
  fittingCtaAr: string;
  fittingCtaEn: string;
  banners: DemoBanner[];
  footerLinks: DemoFooterLink[];
}

export interface DemoPaymentConfig {
  codDemoEnabled: boolean;
  codTitleAr: string;
  codTitleEn: string;
  codDescAr: string;
  codDescEn: string;
  demoNoticeAr: string;
  demoNoticeEn: string;
  allowCoupons: boolean;
  onlinePaymentEnabled: false;
}

export interface DemoProduct extends Product {
  sortOrder: number;
  videoUrl?: string;
  stockQuantity?: number;
}

export interface DemoOrderItem {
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

export interface DemoOrderStatusEntry {
  status: OrderStatus;
  noteAr: string;
  noteEn: string;
  actor: string;
  at: string;
}

export interface DemoOrder {
  id: string;
  orderNumber: string;
  isDemo: true;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  phoneLast4: string;
  customerEmail?: string;
  governorateCode: string;
  governorateNameAr: string;
  governorateNameEn: string;
  address: string;
  notes?: string;
  paymentMethod: 'cod_demo';
  status: OrderStatus;
  couponCode?: string;
  subtotalEgp: number;
  discountEgp: number;
  shippingFeeEgp: number;
  totalEgp: number;
  items: DemoOrderItem[];
  statusHistory: DemoOrderStatusEntry[];
  createdAt: number;
  updatedAt: number;
}

export interface DemoCustomer {
  id: string;
  name: string;
  email?: string;
  phone: string;
  governorateCode?: string;
  address?: string;
  hasAccount: boolean;
  active: boolean;
  notes?: string;
  orderCount: number;
  totalSpentEgp: number;
  lastOrderNumber?: string;
  createdAt: number;
  updatedAt: number;
}

export interface DemoCustomerRecord extends DemoCustomer {
  passwordSalt?: string;
  passwordHashHex?: string;
}

export interface DemoAdminAccount {
  id: string;
  username: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface DemoAdminCredentialRecord extends DemoAdminAccount {
  salt: string;
  hashHex: string;
}

export interface DemoCmsStore {
  version: number;
  isDemo: true;
  updatedAt: number;
  settings: DemoStoreSettings;
  theme: DemoThemeConfig;
  homepage: DemoHomepageConfig;
  paymentConfig: DemoPaymentConfig;
  categories: Category[];
  products: DemoProduct[];
  media: MediaAsset[];
  promotions: Promotion[];
  occasions: OccasionCollection[];
  shippingZones: ShippingZone[];
  warehouses: WarehouseLocation[];
  inventory: Record<string, { physical: number; reserved: number }>;
  stockMovements: StockMovement[];
  sizeCharts: SizeChart[];
  rewardConfig: RewardCampaignConfig;
  orders: DemoOrder[];
  customers: DemoCustomerRecord[];
  admins: DemoAdminCredentialRecord[];
  auditLogs: PlatformAuditRecord[];
}

export interface PublicDemoCmsPayload {
  isDemo: true;
  updatedAt: number;
  settings: DemoStoreSettings;
  theme: DemoThemeConfig;
  homepage: DemoHomepageConfig;
  paymentConfig: DemoPaymentConfig;
  categories: Category[];
  products: DemoProduct[];
  media: MediaAsset[];
  promotions: Promotion[];
  occasions: OccasionCollection[];
  shippingZones: ShippingZone[];
  sizeCharts: SizeChart[];
  rewardConfig: RewardCampaignConfig;
  defaultLanguage: Language;
}

export interface AdminDemoCmsStatePayload {
  isDemo: true;
  updatedAt: number;
  settings: DemoStoreSettings;
  theme: DemoThemeConfig;
  homepage: DemoHomepageConfig;
  paymentConfig: DemoPaymentConfig;
  categories: Category[];
  products: DemoProduct[];
  media: MediaAsset[];
  promotions: Promotion[];
  occasions: OccasionCollection[];
  shippingZones: ShippingZone[];
  warehouses: WarehouseLocation[];
  inventory: Record<string, { physical: number; reserved: number }>;
  stockMovements: StockMovement[];
  sizeCharts: SizeChart[];
  rewardConfig: RewardCampaignConfig;
  orders: DemoOrder[];
  customers: DemoCustomer[];
  admins: DemoAdminAccount[];
  auditLogs: PlatformAuditRecord[];
}
