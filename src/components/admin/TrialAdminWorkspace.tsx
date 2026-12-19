import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FolderKanban,
  Home,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Truck,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import {
  AdminDemoCmsStatePayload,
  DemoOrder,
  DemoProduct,
} from '../../types/demoCms.ts';
import {
  Category,
  Language,
  OrderStatus,
  ProductVariant,
  Promotion,
  TryOnGarmentCategory,
} from '../../types/index.ts';
import {
  adminCmsRequest,
  broadcastDemoCmsUpdated,
  compressUploadImage,
} from '../../lib/demoCmsClient.ts';
import { STUDIO_IMAGE_OPTIONS, slugifyTrialText } from '../../lib/trialCatalogStore.ts';
import { formatEgp } from '../../i18n/translations.ts';
import { SuvariLogo } from '../SuvariLogo.tsx';
import { ImageWithFallback } from '../ImageWithFallback.tsx';
import { FashnAdminPanel } from './AdminSuiteExtraPanels.tsx';
import {
  AdminAccountsAuditPanel,
  CustomersPanel,
  GeneralSettingsResetPanel,
  HomepageCmsPanel,
  MediaLibraryPanel,
  PaymentsPanel,
  ShippingPanel,
  ThemeDesignPanel,
} from './DemoCmsPanels.tsx';

type SuiteTab =
  | 'overview'
  | 'theme'
  | 'homepage'
  | 'products'
  | 'categories'
  | 'media'
  | 'promotions'
  | 'orders'
  | 'customers'
  | 'inventory'
  | 'shipping'
  | 'payments'
  | 'fashn'
  | 'settings'
  | 'reports'
  | 'admins';

interface TrialAdminWorkspaceProps {
  lang: Language;
  username: string;
  authToken?: string | null;
  onToggleLang: () => void;
  onExitToStore: () => void;
  onSignOut: () => void;
}

const ACCESSORY_PRESETS = [
  { slug: 'leather-belts', nameAr: 'أحزمة جلد طبيعي', nameEn: 'Leather Belts' },
  { slug: 'neckties', nameAr: 'ربطات عنق حرير', nameEn: 'Silk Neckties' },
  { slug: 'lapel-pins', nameAr: 'دبابيس بليزر', nameEn: 'Lapel Pins' },
  { slug: 'cufflinks', nameAr: 'أزرار أكمام', nameEn: 'Cufflinks' },
  { slug: 'pocket-squares', nameAr: 'مناديل جيب', nameEn: 'Pocket Squares' },
];

const MAX_PRODUCT_IMAGES = 6;
const ORDER_STATUSES: Array<{ value: OrderStatus; ar: string; en: string }> = [
  { value: 'pending', ar: 'قيد المراجعة', en: 'Pending' },
  { value: 'confirmed', ar: 'مؤكد', en: 'Confirmed' },
  { value: 'shipped', ar: 'تم الشحن', en: 'Shipped' },
  { value: 'delivered', ar: 'تم التسليم', en: 'Delivered' },
  { value: 'cancelled', ar: 'ملغي', en: 'Cancelled' },
];

interface DraftVariantRow extends ProductVariant {
  physicalStock: number;
}

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

export const TrialAdminWorkspace: React.FC<TrialAdminWorkspaceProps> = ({
  lang,
  username,
  authToken,
  onToggleLang,
  onExitToStore,
  onSignOut,
}) => {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<SuiteTab>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [state, setState] = useState<AdminDemoCmsStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const token = authToken || '';

  const notify = useCallback((msg: string) => {
    setErrorMsg('');
    setToast(msg);
    window.setTimeout(() => setToast(''), 3500);
  }, []);

  const showError = useCallback((msg: string) => {
    setToast('');
    setErrorMsg(msg);
  }, []);

  const loadState = useCallback(async () => {
    if (!token) {
      showError(isAr ? 'يرجى تسجيل الدخول للمتابعة.' : 'Please sign in to continue.');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await adminCmsRequest<AdminDemoCmsStatePayload>('/api/demo-cms/admin/state', token);
      setState(data);
      setErrorMsg('');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر تحميل بيانات لوحة التحكم.');
    } finally {
      setLoading(false);
    }
  }, [token, isAr, showError]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const handleStateChange = useCallback(
    (next: AdminDemoCmsStatePayload, msg: string) => {
      setState(next);
      broadcastDemoCmsUpdated();
      notify(msg);
    },
    [notify]
  );

  // =========================================================================
  // Product Form State
  // =========================================================================
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pNameAr, setPNameAr] = useState('');
  const [pNameEn, setPNameEn] = useState('');
  const [pDescAr, setPDescAr] = useState('');
  const [pDescEn, setPDescEn] = useState('');
  const [pSku, setPSku] = useState('');
  const [pCategory, setPCategory] = useState('bespoke-suits');
  const [pPrice, setPPrice] = useState('12900');
  const [pCompareAt, setPCompareAt] = useState('');
  const [pStatus, setPStatus] = useState<'active' | 'draft' | 'archived'>('active');
  const [pSortOrder, setPSortOrder] = useState('1');
  const [pVideoUrl, setPVideoUrl] = useState('');
  const [pImages, setPImages] = useState<string[]>([STUDIO_IMAGE_OPTIONS[0].url]);
  const [pImageUrlInput, setPImageUrlInput] = useState('');
  const [uploadingImages, setUploadingImages] = useState(false);
  const [pFeatured, setPFeatured] = useState(true);
  const [pAvailable, setPAvailable] = useState(true);
  const [pIsNew, setPIsNew] = useState(false);
  const [pIsBest, setPIsBest] = useState(false);
  const [pTryOnEligible, setPTryOnEligible] = useState(true);
  const [pTryOnCategory, setPTryOnCategory] = useState<TryOnGarmentCategory>('tops');
  const [pOccasionSlugs, setPOccasionSlugs] = useState<string[]>([]);
  const [pVariants, setPVariants] = useState<DraftVariantRow[]>([]);
  const [vColorAr, setVColorAr] = useState('أسود');
  const [vColorEn, setVColorEn] = useState('Black');
  const [vHex, setVHex] = useState('#141416');
  const [vSize, setVSize] = useState('50');
  const [vStock, setVStock] = useState('5');
  const [vDelta, setVDelta] = useState('0');
  const [vImageUrl, setVImageUrl] = useState('');
  const [productSearch, setProductSearch] = useState('');

  const openNewProduct = () => {
    if (!state) return;
    setEditingProductId(null);
    setPNameAr('');
    setPNameEn('');
    setPDescAr('');
    setPDescEn('');
    setPSku(`SUV-${String(state.products.length + 1).padStart(3, '0')}`);
    setPCategory(state.categories[0]?.slug || 'bespoke-suits');
    setPPrice('12900');
    setPCompareAt('');
    setPStatus('active');
    setPSortOrder(String(state.products.length + 1));
    setPVideoUrl('');
    setPImages([STUDIO_IMAGE_OPTIONS[0].url]);
    setPImageUrlInput('');
    setPFeatured(true);
    setPAvailable(true);
    setPIsNew(true);
    setPIsBest(false);
    setPTryOnEligible(true);
    setPTryOnCategory('tops');
    setPOccasionSlugs([]);
    setPVariants([
      { id: `var-${Date.now()}-50`, colorNameAr: 'أسود', colorNameEn: 'Black', colorHex: '#141416', size: '50', skuSuffix: 'BLK-50', available: true, priceDelta: 0, physicalStock: 5 },
      { id: `var-${Date.now()}-52`, colorNameAr: 'أسود', colorNameEn: 'Black', colorHex: '#141416', size: '52', skuSuffix: 'BLK-52', available: true, priceDelta: 0, physicalStock: 5 },
    ]);
    setShowProductForm(true);
  };

  const openEditProduct = (p: DemoProduct) => {
    setEditingProductId(p.id);
    setPNameAr(p.nameAr);
    setPNameEn(p.nameEn);
    setPDescAr(p.descriptionAr || '');
    setPDescEn(p.descriptionEn || '');
    setPSku(p.sku);
    setPCategory(p.categorySlug);
    setPPrice(String(p.sellingPrice));
    setPCompareAt(p.compareAtPrice ? String(p.compareAtPrice) : '');
    setPStatus(p.status === 'draft' || p.status === 'archived' ? p.status : 'active');
    setPSortOrder(String(p.sortOrder || 1));
    setPVideoUrl(p.videoUrl || '');
    setPImages(p.images.length > 0 ? p.images : [STUDIO_IMAGE_OPTIONS[0].url]);
    setPImageUrlInput('');
    setPFeatured(p.featured);
    setPAvailable(p.available);
    setPIsNew(Boolean(p.isNewArrival));
    setPIsBest(Boolean(p.isBestSeller));
    setPTryOnEligible(p.tryOnEligible !== false);
    setPTryOnCategory(p.tryOnCategory || 'tops');
    setPOccasionSlugs(p.occasionSlugs || []);
    setPVariants(
      p.variants.map((v) => ({
        ...v,
        physicalStock: v.stockQty ?? 4,
      }))
    );
    setShowProductForm(true);
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = MAX_PRODUCT_IMAGES - pImages.length;
    if (remaining <= 0) {
      showError(isAr ? `الحد الأقصى ${MAX_PRODUCT_IMAGES} صور للمنتج.` : `Max ${MAX_PRODUCT_IMAGES} images.`);
      return;
    }
    setUploadingImages(true);
    try {
      const compressed = await Promise.all(Array.from(files).slice(0, remaining).map((f) => compressUploadImage(f, 960)));
      setPImages((prev) => [...prev, ...compressed].slice(0, MAX_PRODUCT_IMAGES));
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر معالجة الصورة.');
    } finally {
      setUploadingImages(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const addDraftVariant = () => {
    if (!vSize.trim()) return;
    const exists = pVariants.some(
      (v) => v.size.toLowerCase() === vSize.trim().toLowerCase() && v.colorNameAr === vColorAr.trim()
    );
    if (exists) {
      showError(isAr ? 'هذا المتغير (اللون + المقاس) مضاف بالفعل.' : 'Duplicate variant.');
      return;
    }
    setPVariants((prev) => [
      ...prev,
      {
        id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        colorNameAr: vColorAr.trim() || 'أساسي',
        colorNameEn: vColorEn.trim() || vColorAr.trim() || 'Signature',
        colorHex: vHex,
        size: vSize.trim(),
        skuSuffix: `${(vColorEn || 'CLR').slice(0, 3).toUpperCase()}-${vSize.trim().toUpperCase()}`,
        available: (Number(vStock) || 0) > 0,
        priceDelta: Number(vDelta) || 0,
        variantImageUrl: vImageUrl.trim() || undefined,
        physicalStock: Math.max(0, Math.round(Number(vStock) || 0)),
      },
    ]);
    setVImageUrl('');
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pNameAr.trim() && !pNameEn.trim()) {
      showError(isAr ? 'اسم المنتج مطلوب.' : 'Product name required.');
      return;
    }
    const payload = {
      nameAr: pNameAr.trim() || pNameEn.trim(),
      nameEn: pNameEn.trim() || pNameAr.trim(),
      descriptionAr: pDescAr.trim(),
      descriptionEn: pDescEn.trim(),
      sku: pSku.trim(),
      categorySlug: pCategory,
      sellingPrice: Number(pPrice) || 0,
      compareAtPrice: pCompareAt.trim() ? Number(pCompareAt) : undefined,
      status: pStatus,
      sortOrder: Number(pSortOrder) || 1,
      videoUrl: pVideoUrl.trim(),
      images: pImages,
      featured: pFeatured,
      available: pAvailable,
      isNewArrival: pIsNew,
      isBestSeller: pIsBest,
      tryOnEligible: pTryOnEligible,
      tryOnCategory: pTryOnCategory,
      occasionSlugs: pOccasionSlugs,
      variants: pVariants.map(({ physicalStock, ...v }) => ({ ...v, stockQty: physicalStock, available: physicalStock > 0 })),
    };
    try {
      const next = editingProductId
        ? await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/products/${editingProductId}`, token, { method: 'PUT', body: payload })
        : await adminCmsRequest<AdminDemoCmsStatePayload>('/api/demo-cms/admin/products', token, { method: 'POST', body: payload });
      handleStateChange(next, isAr ? 'تم حفظ المنتج ونشره على المتجر فوراً' : 'Product saved live');
      setShowProductForm(false);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر حفظ المنتج.');
    }
  };

  const toggleProductStatus = async (p: DemoProduct, nextStatus: 'active' | 'draft' | 'archived') => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/products/${p.id}`, token, {
        method: 'PUT',
        body: { status: nextStatus },
      });
      handleStateChange(next, isAr ? 'تم تحديث حالة المنتج' : 'Product status updated');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر تحديث الحالة.');
    }
  };

  const toggleProductTryOn = async (p: DemoProduct) => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/products/${p.id}`, token, {
        method: 'PUT',
        body: { tryOnEligible: p.tryOnEligible === false },
      });
      handleStateChange(next, isAr ? 'تم تحديث أهلية القياس بالذكاء الاصطناعي' : 'Try-on eligibility updated');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر التحديث.');
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/products/${id}`, token, { method: 'DELETE' });
      handleStateChange(next, isAr ? 'تم حذف المنتج' : 'Product deleted');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر الحذف.');
    }
  };

  // =========================================================================
  // Category Form State
  // =========================================================================
  const [cNameAr, setCNameAr] = useState('');
  const [cNameEn, setCNameEn] = useState('');
  const [cSlug, setCSlug] = useState('');
  const [cImage, setCImage] = useState('');
  const [cEditingId, setCEditingId] = useState<string | null>(null);
  const catFileRef = useRef<HTMLInputElement>(null);

  const handleSaveCategory = async (preset?: { slug: string; nameAr: string; nameEn: string }) => {
    const nameAr = preset?.nameAr || cNameAr.trim();
    const nameEn = preset?.nameEn || cNameEn.trim() || nameAr;
    const slug = slugifyTrialText(preset?.slug || cSlug || nameEn);
    if (!nameAr) return;
    try {
      const next = cEditingId && !preset
        ? await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/categories/${cEditingId}`, token, {
            method: 'PUT',
            body: { nameAr, nameEn, imageUrl: cImage },
          })
        : await adminCmsRequest<AdminDemoCmsStatePayload>('/api/demo-cms/admin/categories', token, {
            method: 'POST',
            body: { nameAr, nameEn, slug, imageUrl: cImage },
          });
      handleStateChange(next, isAr ? 'تم حفظ القسم بنجاح' : 'Category saved');
      setCNameAr('');
      setCNameEn('');
      setCSlug('');
      setCImage('');
      setCEditingId(null);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر حفظ القسم.');
    }
  };

  const updateCategory = async (cat: Category, patch: Partial<Category>) => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/categories/${cat.id}`, token, {
        method: 'PUT',
        body: patch,
      });
      handleStateChange(next, isAr ? 'تم تحديث القسم' : 'Category updated');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر التحديث.');
    }
  };

  const deleteCategory = async (id: string) => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/categories/${id}`, token, { method: 'DELETE' });
      handleStateChange(next, isAr ? 'تم حذف القسم' : 'Category deleted');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر الحذف.');
    }
  };

  // =========================================================================
  // Promotions State
  // =========================================================================
  const [prCode, setPrCode] = useState('');
  const [prTitleAr, setPrTitleAr] = useState('');
  const [prType, setPrType] = useState<'percentage' | 'fixed'>('percentage');
  const [prValue, setPrValue] = useState('15');
  const [prMin, setPrMin] = useState('2000');
  const [prStartsAt, setPrStartsAt] = useState('');
  const [prEndsAt, setPrEndsAt] = useState('');

  const handleAddPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>('/api/demo-cms/admin/promotions', token, {
        method: 'POST',
        body: {
          code: prCode.trim().toUpperCase(),
          titleAr: prTitleAr.trim() || `عرض ${prCode.trim().toUpperCase()}`,
          titleEn: prTitleAr.trim() || prCode.trim().toUpperCase(),
          type: prType,
          value: Number(prValue) || 10,
          minOrderEgp: Number(prMin) || 0,
          startsAt: prStartsAt || undefined,
          endsAt: prEndsAt || undefined,
        },
      });
      handleStateChange(next, isAr ? 'تم إنشاء كود الخصم بنجاح' : 'Promotion created');
      setPrCode('');
      setPrTitleAr('');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر إنشاء الكود.');
    }
  };

  const togglePromo = async (promo: Promotion) => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/promotions/${promo.id}`, token, {
        method: 'PUT',
        body: { active: !promo.active },
      });
      handleStateChange(next, isAr ? 'تم تحديث حالة العرض' : 'Promo updated');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر التحديث.');
    }
  };

  const deletePromo = async (id: string) => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/promotions/${id}`, token, { method: 'DELETE' });
      handleStateChange(next, isAr ? 'تم حذف العرض' : 'Promo deleted');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر الحذف.');
    }
  };

  // =========================================================================
  // Orders Filter & Actions
  // =========================================================================
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [selectedOrder, setSelectedOrder] = useState<DemoOrder | null>(null);

  const updateOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/orders/${orderId}/status`, token, {
        method: 'PATCH',
        body: { status },
      });
      handleStateChange(next, isAr ? 'تم تحديث حالة الطلب' : 'Order status updated');
      const updated = next.orders.find((o) => o.id === orderId) || null;
      setSelectedOrder(updated);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر تحديث الحالة.');
    }
  };

  const deleteOrder = async (orderId: string) => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>(`/api/demo-cms/admin/orders/${orderId}`, token, { method: 'DELETE' });
      handleStateChange(next, isAr ? 'تم حذف الطلب التجريبي' : 'Demo order deleted');
      setSelectedOrder(null);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر الحذف.');
    }
  };

  // =========================================================================
  // Inventory Adjustment
  // =========================================================================
  const adjustStock = async (warehouseId: string, productId: string, variantId: string, physical: number) => {
    try {
      const next = await adminCmsRequest<AdminDemoCmsStatePayload>('/api/demo-cms/admin/inventory', token, {
        method: 'PUT',
        body: { warehouseId, productId, variantId, physical, reason: 'Admin panel stock update' },
      });
      handleStateChange(next, isAr ? 'تم تحديث المخزون فوراً' : 'Stock updated');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر تحديث المخزون.');
    }
  };

  // =========================================================================
  // Reports CSV Export
  // =========================================================================
  const exportOrdersCsv = () => {
    if (!state) return;
    const headers = ['Order Number', 'Customer', 'Phone', 'Governorate', 'Status', 'Subtotal', 'Discount', 'Shipping', 'Total EGP', 'Date'];
    const rows = state.orders.map((o) => [
      o.orderNumber,
      o.customerName,
      o.customerPhone,
      o.governorateNameAr,
      o.status,
      o.subtotalEgp,
      o.discountEgp,
      o.shippingFeeEgp,
      o.totalEgp,
      new Date(o.createdAt).toISOString(),
    ]);
    const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `suvari-demo-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // =========================================================================
  // Derived Metrics
  // =========================================================================
  const navItems: Array<{ id: SuiteTab; icon: React.ReactNode; ar: string; en: string }> = [
    { id: 'overview', icon: <LayoutDashboard className="w-4 h-4" />, ar: 'الرئيسية والإحصائيات', en: 'Overview & KPIs' },
    { id: 'theme', icon: <Palette className="w-4 h-4" />, ar: 'إدارة تصميم المتجر', en: 'Theme Design' },
    { id: 'homepage', icon: <Home className="w-4 h-4" />, ar: 'إدارة الصفحة الرئيسية', en: 'Homepage & Hero' },
    { id: 'products', icon: <Package className="w-4 h-4" />, ar: 'إدارة المنتجات', en: 'Products' },
    { id: 'categories', icon: <Layers className="w-4 h-4" />, ar: 'إدارة الأقسام والتصنيفات', en: 'Categories' },
    { id: 'media', icon: <ImageIcon className="w-4 h-4" />, ar: 'إدارة الصور والملفات', en: 'Media Library' },
    { id: 'promotions', icon: <Tag className="w-4 h-4" />, ar: 'إدارة العروض والخصومات', en: 'Promotions' },
    { id: 'orders', icon: <ShoppingCart className="w-4 h-4" />, ar: 'إدارة الطلبات', en: 'Orders' },
    { id: 'customers', icon: <Users className="w-4 h-4" />, ar: 'إدارة العملاء', en: 'Customers' },
    { id: 'inventory', icon: <Warehouse className="w-4 h-4" />, ar: 'إدارة المخزون', en: 'Inventory' },
    { id: 'shipping', icon: <Truck className="w-4 h-4" />, ar: 'إدارة الشحن', en: 'Shipping' },
    { id: 'payments', icon: <CreditCard className="w-4 h-4" />, ar: 'إدارة الدفع', en: 'Payments' },
    { id: 'fashn', icon: <Sparkles className="w-4 h-4" />, ar: 'إعدادات الذكاء الاصطناعي', en: 'AI Try-On' },
    { id: 'settings', icon: <Settings className="w-4 h-4" />, ar: 'إعدادات المتجر العامة', en: 'Store Settings' },
    { id: 'reports', icon: <BarChart3 className="w-4 h-4" />, ar: 'التقارير', en: 'Reports' },
    { id: 'admins', icon: <ShieldCheck className="w-4 h-4" />, ar: 'حسابات وصلاحيات المسؤولين', en: 'Admin Accounts' },
  ];

  const metrics = useMemo(() => {
    if (!state) return { activeProducts: 0, archivedProducts: 0, totalRevenue: 0, pendingOrders: 0, lowStock: 0, statusBreakdown: [] as Array<{ status: OrderStatus; count: number }> };
    const activeProducts = state.products.filter((p) => p.status === 'active').length;
    const archivedProducts = state.products.filter((p) => p.status !== 'active').length;
    const totalRevenue = state.orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + o.totalEgp, 0);
    const pendingOrders = state.orders.filter((o) => o.status === 'pending').length;
    const lowStock = state.products.reduce((s, p) => s + p.variants.filter((v) => (v.stockQty ?? 0) <= 2).length, 0);
    const statusBreakdown = ORDER_STATUSES.map((st) => ({
      status: st.value,
      count: state.orders.filter((o) => o.status === st.value).length,
    }));
    return { activeProducts, archivedProducts, totalRevenue, pendingOrders, lowStock, statusBreakdown };
  }, [state]);

  const categoryMap = useMemo(() => {
    const m = new Map<string, string>();
    (state?.categories || []).forEach((c) => m.set(c.slug, isAr ? c.nameAr : c.nameEn));
    return m;
  }, [state?.categories, isAr]);

  const filteredProducts = useMemo(() => {
    const list = [...(state?.products || [])].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    const q = productSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) => [p.nameAr, p.nameEn, p.sku, p.categorySlug].some((v) => v.toLowerCase().includes(q)));
  }, [state?.products, productSearch]);

  const filteredOrders = useMemo(() => {
    const list = state?.orders || [];
    return list.filter((o) => {
      if (orderFilter !== 'all' && o.status !== orderFilter) return false;
      const q = orderSearch.trim().toLowerCase();
      if (!q) return true;
      return [o.orderNumber, o.customerName, o.customerPhone].some((v) => v.toLowerCase().includes(q));
    });
  }, [state?.orders, orderFilter, orderSearch]);

  const Sidebar = (
    <div className="flex flex-col h-full">
      <div className="p-5 border-b hairline-gold flex items-center justify-between">
        <SuvariLogo size="sm" brandName={state?.settings.brandName} logoUrl={state?.settings.logoUrl} />
        <button type="button" onClick={() => setDrawerOpen(false)} className="lg:hidden text-[#8F897E]">
          <X className="w-5 h-5" />
        </button>
      </div>
      <nav className="flex-1 p-2.5 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setDrawerOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-[11px] transition-colors cursor-pointer ${
              tab === item.id ? 'bg-[#C9A45C] text-[#09090B] font-semibold' : 'text-[#C8C1B3] hover:bg-[#191920] hover:text-[#F5F1E8]'
            }`}
          >
            {item.icon}
            <span className="truncate">{isAr ? item.ar : item.en}</span>
          </button>
        ))}
      </nav>
      <div className="p-4 border-t hairline-ivory text-xs space-y-2">
        <p className="text-[#C9A45C] truncate" dir="ltr">@{username}</p>
        <div className="flex gap-2">
          <button type="button" onClick={onExitToStore} className="flex-1 py-2 border hairline-gold text-[#F5F1E8] inline-flex items-center justify-center gap-1 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isAr ? 'عرض المتجر' : 'Store'}</span>
          </button>
          <button type="button" onClick={onSignOut} className="p-2 border hairline-ivory text-[#C8C1B3] hover:text-red-400 cursor-pointer" aria-label="Sign out">
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  const defaultWhId = state?.warehouses.find((w) => w.isDefault)?.id || state?.warehouses[0]?.id || 'wh-cairo-flagship';

  return (
    <div className="min-h-screen bg-[#070607] text-[#F5F1E8] flex">
      <aside className="hidden lg:block w-64 shrink-0 bg-[#0D0C10] border-e hairline-gold sticky top-0 h-screen">
        {Sidebar}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-[#0D0C10] border-e hairline-gold h-full">{Sidebar}</div>
          <div className="flex-1 bg-black/75" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b hairline-ivory bg-[#0E0D10] px-4 md:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" onClick={() => setDrawerOpen(true)} className="lg:hidden p-1.5 text-[#F5F1E8]">
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm font-medium text-[#C8C1B3] truncate">
              {state?.settings.brandName || 'SUVARI'} / {navItems.find((n) => n.id === tab)?.[lang]}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={loadState} className="p-1.5 border hairline-ivory text-[#C8C1B3] hover:text-[#C9A45C] cursor-pointer" title={isAr ? 'تحديث البيانات' : 'Refresh'}>
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={onToggleLang} className="px-2.5 py-1.5 border hairline-ivory text-xs text-[#C8C1B3] hover:text-[#C9A45C] cursor-pointer">
              {isAr ? 'EN' : 'عربي'}
            </button>
          </div>
        </header>

        <main className="p-5 md:p-8 max-w-6xl w-full mx-auto space-y-6 flex-1">
          {toast && <div className="bg-[#C9A45C]/15 border hairline-gold px-4 py-2.5 text-xs text-[#F5F1E8]">{toast}</div>}
          {errorMsg && <div className="bg-red-950/50 border border-red-500/40 px-4 py-2.5 text-xs text-red-200">{errorMsg}</div>}

          {loading && !state ? (
            <div className="py-20 text-center text-xs text-[#8F897E]">{isAr ? 'جارٍ تحميل بيانات لوحة التحكم...' : 'Loading admin dashboard...'}</div>
          ) : state ? (
            <>
              {/* 1. OVERVIEW */}
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div className="bg-[#C9A45C]/10 border hairline-gold px-4 py-3 text-xs text-[#F5F1E8] flex flex-wrap items-center justify-between gap-2">
                    <span>{isAr ? 'وضع الإدارة التجريبية النشط: كل التعديلات تُحفظ على الخادم وتظهر فوراً للعملاء، مع عزل تام عن بيانات الإنتاج وFirebase.' : 'Demo CMS active: all edits persist server-side and sync live to the storefront, isolated from production/Firebase.'}</span>
                    <button type="button" onClick={onExitToStore} className="text-[#C9A45C] underline cursor-pointer">{isAr ? 'معاينة المتجر الآن' : 'Preview Store'}</button>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
                    <div className="bg-[#0F0E12] border hairline-ivory p-4"><p className="text-[#8F897E]">{isAr ? 'المنتجات المنشورة' : 'Active Products'}</p><p className="text-2xl font-mono text-[#F5F1E8] mt-1">{metrics.activeProducts}</p><p className="text-[10px] text-[#8F897E]">{metrics.archivedProducts} {isAr ? 'مسودة/مخفي' : 'hidden'}</p></div>
                    <div className="bg-[#0F0E12] border hairline-ivory p-4"><p className="text-[#8F897E]">{isAr ? 'الأقسام' : 'Categories'}</p><p className="text-2xl font-mono text-[#F5F1E8] mt-1">{state.categories.length}</p></div>
                    <div className="bg-[#0F0E12] border hairline-ivory p-4"><p className="text-[#8F897E]">{isAr ? 'الطلبات التجريبية' : 'Demo Orders'}</p><p className="text-2xl font-mono text-[#C9A45C] mt-1">{state.orders.length}</p><p className="text-[10px] text-[#8F897E]">{metrics.pendingOrders} {isAr ? 'قيد المراجعة' : 'pending'}</p></div>
                    <div className="bg-[#0F0E12] border hairline-ivory p-4"><p className="text-[#8F897E]">{isAr ? 'المبيعات التجريبية' : 'Demo Revenue'}</p><p className="text-xl font-mono text-[#C9A45C] mt-1">{formatEgp(metrics.totalRevenue, lang)}</p></div>
                    <div className="bg-[#0F0E12] border hairline-ivory p-4"><p className="text-[#8F897E]">{isAr ? 'تنبيهات المخزون' : 'Low Stock'}</p><p className={`text-2xl font-mono mt-1 ${metrics.lowStock > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>{metrics.lowStock}</p></div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <button type="button" onClick={() => setTab('theme')} className="bg-[#0F0E12] border hairline-gold p-5 text-start hover:bg-[#16151B] cursor-pointer space-y-1">
                      <p className="text-[#C9A45C] font-semibold">{isAr ? 'تعديل الشعار والألوان والخطوط' : 'Brand, Colors & Fonts'}</p>
                      <p className="text-[#8F897E]">{isAr ? 'غيّر هوية المتجر وشريط الإعلان وتصميم الهيدر فوراً.' : 'Customize logo, colors, fonts & announcement bar.'}</p>
                    </button>
                    <button type="button" onClick={() => setTab('homepage')} className="bg-[#0F0E12] border hairline-gold p-5 text-start hover:bg-[#16151B] cursor-pointer space-y-1">
                      <p className="text-[#C9A45C] font-semibold">{isAr ? 'إدارة الصفحة الرئيسية والـ Hero' : 'Homepage & Hero CMS'}</p>
                      <p className="text-[#8F897E]">{isAr ? 'أعد ترتيب الأقسام وحرر نصوص الـ Hero والبانرات بدون المساس بالحركة.' : 'Reorder sections, edit Hero copy & manage banners.'}</p>
                    </button>
                    <button type="button" onClick={() => setTab('products')} className="bg-[#0F0E12] border hairline-gold p-5 text-start hover:bg-[#16151B] cursor-pointer space-y-1">
                      <p className="text-[#C9A45C] font-semibold">{isAr ? 'إضافة وتعديل المنتجات' : 'Manage Products'}</p>
                      <p className="text-[#8F897E]">{isAr ? 'تحكم بالأسعار والصور والفيديو والألوان والمقاسات وحالة الظهور.' : 'Edit prices, photos, video, variants & visibility.'}</p>
                    </button>
                  </div>
                </div>
              )}

              {/* 2. THEME DESIGN */}
              {tab === 'theme' && <ThemeDesignPanel lang={lang} authToken={token} state={state} onStateChange={handleStateChange} onError={showError} />}

              {/* 3. HOMEPAGE & HERO */}
              {tab === 'homepage' && <HomepageCmsPanel lang={lang} authToken={token} state={state} onStateChange={handleStateChange} onError={showError} />}

              {/* 4. PRODUCTS FULL CRUD */}
              {tab === 'products' && (
                <div className="space-y-6 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-2xl text-[#F5F1E8]">{isAr ? `إدارة المنتجات (${state.products.length})` : `Products (${state.products.length})`}</h2>
                    <div className="flex items-center gap-2">
                      <input value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder={isAr ? 'بحث بالاسم أو SKU...' : 'Search...'} className="bg-[#0F0E12] border hairline-ivory px-3 py-2 text-[#F5F1E8] w-48" />
                      <button type="button" onClick={openNewProduct} className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#C9A45C] text-[#060505] font-semibold cursor-pointer">
                        <Plus className="w-4 h-4" /><span>{isAr ? 'منتج جديد' : 'Add Product'}</span>
                      </button>
                    </div>
                  </div>

                  {showProductForm && (
                    <form onSubmit={handleSaveProduct} className="bg-[#0F0E12] border hairline-gold p-6 space-y-5">
                      <div className="flex items-center justify-between border-b hairline-ivory pb-3">
                        <h3 className="text-sm font-semibold text-[#C9A45C]">{editingProductId ? (isAr ? 'تعديل المنتج' : 'Edit Product') : (isAr ? 'إضافة منتج جديد' : 'New Product')}</h3>
                        <button type="button" onClick={() => setShowProductForm(false)} className="text-[#8F897E] cursor-pointer"><X className="w-4 h-4" /></button>
                      </div>

                      <div className="space-y-2">
                        <label className="block text-[#C9A45C]">{isAr ? `صور المنتج (${pImages.length}/${MAX_PRODUCT_IMAGES})` : `Images (${pImages.length}/${MAX_PRODUCT_IMAGES})`}</label>
                        <div onClick={() => fileInputRef.current?.click()} className="border border-dashed border-[#C9A45C]/55 bg-[#080709] p-4 text-center cursor-pointer">
                          <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => handleFilesSelected(e.target.files)} />
                          <ImagePlus className="w-5 h-5 text-[#C9A45C] mx-auto mb-1" />
                          <p className="text-[11px] text-[#C8C1B3]">{uploadingImages ? '...' : isAr ? 'اضغط لرفع صور من جهازك (JPEG/PNG/WebP)' : 'Upload photos'}</p>
                        </div>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                          {pImages.map((img, idx) => (
                            <div key={`${idx}-${img.slice(-8)}`} className={`relative aspect-[4/3] border ${idx === 0 ? 'border-[#C9A45C]' : 'hairline-ivory'} overflow-hidden`}>
                              <ImageWithFallback src={img} alt="img" className="w-full h-full object-cover" />
                              <div className="absolute inset-x-0 bottom-0 bg-black/75 flex justify-between px-1 py-0.5">
                                {idx > 0 ? <button type="button" onClick={() => setPImages((prev) => [prev[idx], ...prev.filter((_, i) => i !== idx)])} className="text-[#C9A45C] cursor-pointer"><Star className="w-3 h-3" /></button> : <span className="text-[9px] text-[#C9A45C]">Cover</span>}
                                <button type="button" onClick={() => setPImages((prev) => prev.filter((_, i) => i !== idx))} className="text-red-300 cursor-pointer"><Trash2 className="w-3 h-3" /></button>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <input value={pImageUrlInput} onChange={(e) => setPImageUrlInput(e.target.value)} placeholder="https://..." dir="ltr" className="flex-1 bg-[#070607] border hairline-ivory px-2.5 py-1.5 text-[#F5F1E8]" />
                          <button type="button" onClick={() => { if (pImageUrlInput.trim()) { setPImages((prev) => [...prev, pImageUrlInput.trim()].slice(0, MAX_PRODUCT_IMAGES)); setPImageUrlInput(''); } }} className="px-3 border hairline-gold text-[#C9A45C] cursor-pointer">URL</button>
                          <select defaultValue="" onChange={(e) => { if (e.target.value) setPImages((prev) => [...prev, e.target.value].slice(0, MAX_PRODUCT_IMAGES)); e.target.value = ''; }} className="bg-[#070607] border hairline-ivory px-2 py-1.5 text-[#F5F1E8]">
                            <option value="">{isAr ? 'صور جاهزة...' : 'Studio...'}</option>
                            {STUDIO_IMAGE_OPTIONS.map((o) => <option key={o.url} value={o.url}>{o.label}</option>)}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <input required value={pNameAr} onChange={(e) => setPNameAr(e.target.value)} placeholder="الاسم بالعربي" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                        <input value={pNameEn} onChange={(e) => setPNameEn(e.target.value)} placeholder="Name EN" dir="ltr" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                        <input value={pSku} onChange={(e) => setPSku(e.target.value)} placeholder="SKU" dir="ltr" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                        <input required type="number" min={0} value={pPrice} onChange={(e) => setPPrice(e.target.value)} placeholder="السعر (ج.م)" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                        <input type="number" min={0} value={pCompareAt} onChange={(e) => setPCompareAt(e.target.value)} placeholder="السعر قبل الخصم" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                        <select value={pCategory} onChange={(e) => setPCategory(e.target.value)} className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]">
                          {state.categories.map((c) => <option key={c.slug} value={c.slug}>{isAr ? c.nameAr : c.nameEn}</option>)}
                        </select>
                        <select value={pStatus} onChange={(e) => setPStatus(e.target.value as 'active' | 'draft' | 'archived')} className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]">
                          <option value="active">{isAr ? 'منشور (ظاهر بالمتجر)' : 'Active (Published)'}</option>
                          <option value="draft">{isAr ? 'مسودة' : 'Draft'}</option>
                          <option value="archived">{isAr ? 'مخفي / مؤرشف' : 'Archived (Hidden)'}</option>
                        </select>
                        <input type="number" min={1} value={pSortOrder} onChange={(e) => setPSortOrder(e.target.value)} placeholder="ترتيب العرض" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                        <input value={pVideoUrl} onChange={(e) => setPVideoUrl(e.target.value)} placeholder="رابط فيديو https://... (اختياري)" dir="ltr" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                        <textarea rows={2} value={pDescAr} onChange={(e) => setPDescAr(e.target.value)} placeholder="الوصف بالعربي" className="md:col-span-2 bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                        <textarea rows={2} value={pDescEn} onChange={(e) => setPDescEn(e.target.value)} placeholder="Description EN" dir="ltr" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                      </div>

                      <div className="border hairline-ivory bg-[#080709] p-4 space-y-3">
                        <p className="text-[#C9A45C] font-semibold">{isAr ? `الألوان والمقاسات والمخزون (${pVariants.length})` : `Variants (${pVariants.length})`}</p>
                        <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
                          <input value={vColorAr} onChange={(e) => setVColorAr(e.target.value)} placeholder="اللون عربي" className="bg-[#111014] border hairline-ivory px-2 py-1.5" />
                          <input value={vColorEn} onChange={(e) => setVColorEn(e.target.value)} placeholder="Color EN" dir="ltr" className="bg-[#111014] border hairline-ivory px-2 py-1.5" />
                          <input type="color" value={vHex} onChange={(e) => setVHex(e.target.value)} className="h-8 w-full bg-[#111014] border hairline-ivory cursor-pointer" />
                          <input value={vSize} onChange={(e) => setVSize(e.target.value)} placeholder="المقاس (50)" className="bg-[#111014] border hairline-ivory px-2 py-1.5" />
                          <input type="number" min={0} value={vStock} onChange={(e) => setVStock(e.target.value)} placeholder="الكمية" className="bg-[#111014] border hairline-ivory px-2 py-1.5" />
                          <input value={vImageUrl} onChange={(e) => setVImageUrl(e.target.value)} placeholder="صورة اللون (اختياري)" dir="ltr" className="bg-[#111014] border hairline-ivory px-2 py-1.5" />
                          <button type="button" onClick={addDraftVariant} className="bg-[#C9A45C] text-[#060505] font-semibold cursor-pointer">+ {isAr ? 'إضافة' : 'Add'}</button>
                        </div>
                        <div className="max-h-36 overflow-y-auto divide-y divide-[#F5F1E8]/10">
                          {pVariants.map((v, idx) => (
                            <div key={v.id} className="py-1.5 flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-2">
                                <span className="w-3 h-3 border border-white/30" style={{ backgroundColor: v.colorHex }} />
                                <span>{isAr ? v.colorNameAr : v.colorNameEn} / <strong className="font-mono text-[#C9A45C]">{v.size}</strong></span>
                                <span className="text-[#8F897E]">{isAr ? 'المخزون:' : 'Stock:'} {v.physicalStock}</span>
                              </span>
                              <button type="button" onClick={() => setPVariants((prev) => prev.filter((_, i) => i !== idx))} className="text-red-300 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-4 text-[#C8C1B3]">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pFeatured} onChange={(e) => setPFeatured(e.target.checked)} className="accent-[#C9A45C]" />{isAr ? 'مميز' : 'Featured'}</label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pIsNew} onChange={(e) => setPIsNew(e.target.checked)} className="accent-[#C9A45C]" />{isAr ? 'جديد' : 'New'}</label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pIsBest} onChange={(e) => setPIsBest(e.target.checked)} className="accent-[#C9A45C]" />{isAr ? 'الأكثر مبيعاً' : 'Best Seller'}</label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pAvailable} onChange={(e) => setPAvailable(e.target.checked)} className="accent-[#C9A45C]" />{isAr ? 'متاح للبيع' : 'Available'}</label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pTryOnEligible} onChange={(e) => setPTryOnEligible(e.target.checked)} className="accent-[#C9A45C]" />{isAr ? 'مؤهل للقياس بالذكاء الاصطناعي' : 'AI Try-On Eligible'}</label>
                        <select value={pTryOnCategory} onChange={(e) => setPTryOnCategory(e.target.value as TryOnGarmentCategory)} className="bg-[#070607] border hairline-ivory px-2 py-1 text-[11px]">
                          <option value="tops">tops</option>
                          <option value="bottoms">bottoms</option>
                          <option value="one-pieces">one-pieces</option>
                          <option value="auto">auto</option>
                        </select>
                      </div>

                      <div className="flex gap-3">
                        <button type="submit" disabled={uploadingImages} className="px-6 py-2.5 bg-[#C9A45C] text-[#060505] font-semibold cursor-pointer">{isAr ? 'حفظ ونشر المنتج' : 'Save & Publish'}</button>
                        <button type="button" onClick={() => setShowProductForm(false)} className="px-5 py-2.5 border hairline-ivory text-[#C8C1B3] cursor-pointer">{isAr ? 'إلغاء' : 'Cancel'}</button>
                      </div>
                    </form>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredProducts.map((p) => (
                      <div key={p.id} className="bg-[#0F0E12] border hairline-ivory flex flex-col">
                        <div className="aspect-[4/3] bg-[#080709] overflow-hidden relative">
                          <ImageWithFallback src={p.images[0]} alt={p.nameEn} className="w-full h-full object-cover" />
                          <span className={`absolute top-2 start-2 px-2 py-0.5 text-[10px] font-semibold ${p.status === 'active' ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-500/40' : 'bg-amber-950/90 text-amber-200 border border-amber-500/40'}`}>
                            {p.status === 'active' ? (isAr ? 'منشور' : 'Active') : p.status === 'draft' ? (isAr ? 'مسودة' : 'Draft') : (isAr ? 'مخفي' : 'Hidden')}
                          </span>
                          <span className="absolute top-2 end-2 bg-black/75 border hairline-gold px-2 py-0.5 text-[10px] text-[#C9A45C] font-mono">
                            {p.variants.length} var
                          </span>
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                          <div>
                            <p className="text-[10px] text-[#C9A45C]">{categoryMap.get(p.categorySlug) || p.categorySlug}</p>
                            <h3 className="font-display text-lg text-[#F5F1E8]">{isAr ? p.nameAr : p.nameEn}</h3>
                            <p className="text-sm text-[#F5F1E8] font-semibold tabular-nums">{formatEgp(p.sellingPrice, lang)}</p>
                          </div>
                          <div className="flex gap-1.5 pt-2 border-t hairline-ivory">
                            <button type="button" onClick={() => openEditProduct(p)} className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 border hairline-gold text-[#C9A45C] cursor-pointer"><Pencil className="w-3.5 h-3.5" /> {isAr ? 'تعديل' : 'Edit'}</button>
                            <button type="button" onClick={() => toggleProductStatus(p, p.status === 'active' ? 'archived' : 'active')} className="p-1.5 border hairline-ivory text-[#C8C1B3] cursor-pointer" title={p.status === 'active' ? 'إخفاء' : 'نشر'}>
                              {p.status === 'active' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                            <button type="button" onClick={() => deleteProduct(p.id)} className="p-1.5 border hairline-ivory text-red-300 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 5. CATEGORIES FULL CRUD */}
              {tab === 'categories' && (
                <div className="space-y-6 text-xs">
                  <div className="bg-[#0F0E12] border hairline-gold p-5 space-y-4">
                    <h2 className="font-display text-2xl text-[#F5F1E8]">{isAr ? 'إدارة الأقسام والتصنيفات' : 'Categories'}</h2>
                    <div className="flex flex-wrap gap-2">
                      {ACCESSORY_PRESETS.map((preset) => (
                        <button key={preset.slug} type="button" onClick={() => handleSaveCategory(preset)} className="px-3 py-1.5 border hairline-gold text-[#C9A45C] hover:bg-[#C9A45C]/10 cursor-pointer">
                          + {isAr ? preset.nameAr : preset.nameEn}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
                      <input value={cNameAr} onChange={(e) => setCNameAr(e.target.value)} placeholder="اسم القسم (عربي)" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                      <input value={cNameEn} onChange={(e) => setCNameEn(e.target.value)} placeholder="Name EN" dir="ltr" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                      <input value={cSlug} onChange={(e) => setCSlug(e.target.value)} placeholder="slug" dir="ltr" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                      <div className="flex gap-1.5">
                        <input value={cImage} onChange={(e) => setCImage(e.target.value)} placeholder="صورة القسم URL" dir="ltr" className="flex-1 bg-[#070607] border hairline-ivory px-2 py-2 text-[#F5F1E8]" />
                        <input ref={catFileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { try { setCImage(await compressUploadImage(f, 800)); } catch (err) { showError(String(err)); } } }} />
                        <button type="button" onClick={() => catFileRef.current?.click()} className="px-2.5 border hairline-gold text-[#C9A45C] cursor-pointer"><ImagePlus className="w-4 h-4" /></button>
                      </div>
                      <button type="button" onClick={() => handleSaveCategory()} className="bg-[#C9A45C] text-[#060505] font-semibold cursor-pointer">
                        {cEditingId ? (isAr ? 'تحديث القسم' : 'Update') : (isAr ? 'إضافة قسم' : 'Add Category')}
                      </button>
                    </div>
                  </div>
                  <div className="bg-[#0F0E12] border hairline-ivory divide-y divide-[#F5F1E8]/10">
                    {[...state.categories].sort((a, b) => a.sortOrder - b.sortOrder).map((cat, idx, arr) => (
                      <div key={cat.id} className="p-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          {cat.imageUrl ? <ImageWithFallback src={cat.imageUrl} alt={cat.nameAr} className="w-12 h-10 object-cover border hairline-ivory" /> : <div className="w-12 h-10 bg-[#070607] border hairline-ivory flex items-center justify-center"><FolderKanban className="w-4 h-4 text-[#8F897E]" /></div>}
                          <div>
                            <p className={`font-medium ${cat.active ? 'text-[#F5F1E8]' : 'text-[#8F897E] line-through'}`}>{isAr ? cat.nameAr : cat.nameEn}</p>
                            <p className="text-[10px] text-[#8F897E] font-mono">{cat.slug}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button type="button" disabled={idx === 0} onClick={() => updateCategory(cat, { sortOrder: Math.max(1, cat.sortOrder - 1) })} className="p-1.5 border hairline-ivory text-[#C8C1B3] disabled:opacity-30 cursor-pointer"><ArrowUp className="w-3.5 h-3.5" /></button>
                          <button type="button" disabled={idx === arr.length - 1} onClick={() => updateCategory(cat, { sortOrder: cat.sortOrder + 1 })} className="p-1.5 border hairline-ivory text-[#C8C1B3] disabled:opacity-30 cursor-pointer"><ArrowDown className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => updateCategory(cat, { active: !cat.active })} className={`px-2.5 py-1 border cursor-pointer ${cat.active ? 'border-[#C9A45C] text-[#C9A45C]' : 'hairline-ivory text-[#8F897E]'}`}>{cat.active ? (isAr ? 'مفعل' : 'Active') : (isAr ? 'مخفي' : 'Hidden')}</button>
                          <button type="button" onClick={() => { setCEditingId(cat.id); setCNameAr(cat.nameAr); setCNameEn(cat.nameEn); setCSlug(cat.slug); setCImage(cat.imageUrl || ''); }} className="p-1.5 border hairline-gold text-[#C9A45C] cursor-pointer"><Pencil className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => deleteCategory(cat.id)} className="p-1.5 border hairline-ivory text-red-300 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 6. MEDIA LIBRARY */}
              {tab === 'media' && <MediaLibraryPanel lang={lang} authToken={token} state={state} onStateChange={handleStateChange} onError={showError} />}

              {/* 7. PROMOTIONS */}
              {tab === 'promotions' && (
                <div className="space-y-6 text-xs">
                  <h2 className="font-display text-2xl text-[#F5F1E8]">{isAr ? 'إدارة العروض وأكواد الخصم' : 'Promotions & Coupons'}</h2>
                  <form onSubmit={handleAddPromo} className="bg-[#0F0E12] border hairline-gold p-5 grid grid-cols-1 md:grid-cols-4 gap-3">
                    <input required value={prCode} onChange={(e) => setPrCode(e.target.value)} placeholder="كود الخصم (SUVARI15)" dir="ltr" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8] uppercase font-mono" />
                    <input value={prTitleAr} onChange={(e) => setPrTitleAr(e.target.value)} placeholder="عنوان العرض" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                    <select value={prType} onChange={(e) => setPrType(e.target.value as 'percentage' | 'fixed')} className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]">
                      <option value="percentage">{isAr ? 'نسبة مئوية (%)' : 'Percentage (%)'}</option>
                      <option value="fixed">{isAr ? 'مبلغ ثابت (ج.م)' : 'Fixed (EGP)'}</option>
                    </select>
                    <input required type="number" min={1} value={prValue} onChange={(e) => setPrValue(e.target.value)} placeholder="قيمة الخصم" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                    <input type="number" min={0} value={prMin} onChange={(e) => setPrMin(e.target.value)} placeholder="الحد الأدنى للطلب" className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                    <input type="date" value={prStartsAt} onChange={(e) => setPrStartsAt(e.target.value)} className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                    <input type="date" value={prEndsAt} onChange={(e) => setPrEndsAt(e.target.value)} className="bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                    <button type="submit" className="bg-[#C9A45C] text-[#060505] font-semibold cursor-pointer">+ {isAr ? 'إضافة العرض' : 'Add Promo'}</button>
                  </form>
                  <div className="bg-[#0F0E12] border hairline-ivory divide-y divide-[#F5F1E8]/10">
                    {state.promotions.map((pr) => (
                      <div key={pr.id} className="p-3 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-mono text-[#C9A45C] font-semibold">{pr.code} <span className="text-[#F5F1E8] font-sans">— {pr.titleAr}</span></p>
                          <p className="text-[11px] text-[#8F897E]">
                            {pr.type === 'percentage' ? `${pr.value}%` : formatEgp(pr.value, lang)} · {isAr ? 'الحد الأدنى:' : 'Min:'} {formatEgp(pr.minOrderEgp, lang)} · {isAr ? 'الاستخدام:' : 'Used:'} {pr.usageCount}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => togglePromo(pr)} className={`px-2.5 py-1 border cursor-pointer ${pr.active ? 'border-[#C9A45C] text-[#C9A45C]' : 'hairline-ivory text-[#8F897E]'}`}>{pr.active ? (isAr ? 'مفعل' : 'Active') : (isAr ? 'معطل' : 'Off')}</button>
                          <button type="button" onClick={() => deletePromo(pr.id)} className="p-1.5 border hairline-ivory text-red-300 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 8. ORDERS */}
              {tab === 'orders' && (
                <div className="space-y-6 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-2xl text-[#F5F1E8]">{isAr ? `إدارة الطلبات (${state.orders.length})` : `Demo Orders (${state.orders.length})`}</h2>
                    <div className="flex flex-wrap gap-2">
                      <input value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} placeholder={isAr ? 'رقم الطلب / العميل / الهاتف' : 'Order / Customer / Phone'} className="bg-[#0F0E12] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
                      <select value={orderFilter} onChange={(e) => setOrderFilter(e.target.value as 'all' | OrderStatus)} className="bg-[#0F0E12] border hairline-ivory px-3 py-2 text-[#F5F1E8]">
                        <option value="all">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
                        {ORDER_STATUSES.map((s) => <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                    <div className="lg:col-span-2 bg-[#0F0E12] border hairline-ivory divide-y divide-[#F5F1E8]/10">
                      {filteredOrders.map((o) => (
                        <button key={o.id} type="button" onClick={() => setSelectedOrder(o)} className={`w-full text-start p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[#17161D] cursor-pointer ${selectedOrder?.id === o.id ? 'bg-[#1A1814] border-s-2 border-[#C9A45C]' : ''}`}>
                          <div>
                            <p className="font-mono text-[#C9A45C] font-semibold">{o.orderNumber} <span className="text-[10px] text-amber-300 ms-1">[DEMO]</span></p>
                            <p className="text-[#F5F1E8]">{o.customerName} · <span className="text-[#8F897E] font-mono" dir="ltr">{o.customerPhone}</span></p>
                          </div>
                          <div className="text-end">
                            <p className="font-mono text-[#F5F1E8]">{formatEgp(o.totalEgp, lang)}</p>
                            <p className="text-[10px] text-[#C9A45C]">{ORDER_STATUSES.find((s) => s.value === o.status)?.[lang] || o.status}</p>
                          </div>
                        </button>
                      ))}
                      {filteredOrders.length === 0 && <p className="p-8 text-center text-[#8F897E]">{isAr ? 'لا توجد طلبات تجريبية مطابقة.' : 'No demo orders found.'}</p>}
                    </div>
                    <div className="bg-[#0F0E12] border hairline-gold p-5 space-y-4">
                      {selectedOrder ? (
                        <>
                          <div className="flex items-center justify-between">
                            <h3 className="font-mono text-[#C9A45C] font-semibold">{selectedOrder.orderNumber}</h3>
                            <button type="button" onClick={() => deleteOrder(selectedOrder.id)} className="text-red-300 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                          </div>
                          <div className="space-y-1 text-[#C8C1B3]">
                            <p><strong className="text-[#F5F1E8]">{selectedOrder.customerName}</strong></p>
                            <p dir="ltr" className="font-mono">{selectedOrder.customerPhone}</p>
                            <p>{selectedOrder.governorateNameAr} — {selectedOrder.address}</p>
                            <p className="text-amber-300">{isAr ? 'الدفع عند الاستلام (تجريبي)' : 'COD (Demo)'}</p>
                          </div>
                          <div className="border-t hairline-ivory pt-3 space-y-1.5">
                            {selectedOrder.items.map((it, i) => (
                              <div key={i} className="flex justify-between gap-2">
                                <span className="truncate">{it.nameAr} ({it.variantLabelAr}) × {it.quantity}</span>
                                <span className="font-mono shrink-0">{formatEgp(it.unitPrice * it.quantity, lang)}</span>
                              </div>
                            ))}
                            <div className="border-t hairline-ivory pt-2 flex justify-between font-semibold text-[#C9A45C]">
                              <span>{isAr ? 'الإجمالي' : 'Total'}</span>
                              <span className="font-mono">{formatEgp(selectedOrder.totalEgp, lang)}</span>
                            </div>
                          </div>
                          <div className="space-y-2">
                            <label className="text-[#8F897E] block">{isAr ? 'تحديث حالة الطلب' : 'Update Status'}</label>
                            <select value={selectedOrder.status} onChange={(e) => updateOrderStatus(selectedOrder.id, e.target.value as OrderStatus)} className="w-full bg-[#070607] border hairline-gold px-3 py-2 text-[#F5F1E8]">
                              {ORDER_STATUSES.map((s) => <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>)}
                            </select>
                          </div>
                          <div className="border-t hairline-ivory pt-3 space-y-1 text-[11px] text-[#8F897E]">
                            {selectedOrder.statusHistory.map((h, i) => (
                              <p key={i}>• {isAr ? h.noteAr : h.noteEn} ({h.actor})</p>
                            ))}
                          </div>
                        </>
                      ) : (
                        <p className="text-[#8F897E] text-center py-8">{isAr ? 'اختر طلباً لعرض التفاصيل وتحديث حالته.' : 'Select an order to view details.'}</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 9. CUSTOMERS */}
              {tab === 'customers' && <CustomersPanel lang={lang} authToken={token} state={state} onStateChange={handleStateChange} onError={showError} />}

              {/* 10. INVENTORY */}
              {tab === 'inventory' && (
                <div className="space-y-6 text-xs">
                  <h2 className="font-display text-2xl text-[#F5F1E8]">{isAr ? 'إدارة المخزون المباشر' : 'Inventory Management'}</h2>
                  <div className="bg-[#0F0E12] border hairline-ivory overflow-x-auto">
                    <table className="w-full text-start">
                      <thead className="border-b hairline-ivory text-[#C9A45C]">
                        <tr>
                          <th className="p-3 text-start">{isAr ? 'المنتج' : 'Product'}</th>
                          <th className="p-3 text-start">{isAr ? 'المتغير' : 'Variant'}</th>
                          <th className="p-3 text-start">{isAr ? 'الكمية المتاحة' : 'Stock Qty'}</th>
                          <th className="p-3 text-start">{isAr ? 'تعديل' : 'Adjust'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F5F1E8]/10">
                        {state.products.flatMap((p) =>
                          p.variants.map((v) => {
                            const key = `${defaultWhId}__${p.id}__${v.id}`;
                            const qty = state.inventory[key]?.physical ?? v.stockQty ?? 0;
                            return (
                              <tr key={key}>
                                <td className="p-3 text-[#F5F1E8]">{isAr ? p.nameAr : p.nameEn}</td>
                                <td className="p-3 text-[#C8C1B3]">{isAr ? v.colorNameAr : v.colorNameEn} / <span className="font-mono text-[#C9A45C]">{v.size}</span></td>
                                <td className={`p-3 font-mono font-semibold ${qty <= 2 ? 'text-amber-300' : 'text-emerald-300'}`}>{qty}</td>
                                <td className="p-3 flex items-center gap-1.5">
                                  <button type="button" onClick={() => adjustStock(defaultWhId, p.id, v.id, Math.max(0, qty - 1))} className="px-2 py-1 border hairline-ivory cursor-pointer">-1</button>
                                  <button type="button" onClick={() => adjustStock(defaultWhId, p.id, v.id, qty + 1)} className="px-2 py-1 border hairline-gold text-[#C9A45C] cursor-pointer">+1</button>
                                  <button type="button" onClick={() => adjustStock(defaultWhId, p.id, v.id, qty + 5)} className="px-2 py-1 border hairline-gold text-[#C9A45C] cursor-pointer">+5</button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 11. SHIPPING */}
              {tab === 'shipping' && <ShippingPanel lang={lang} authToken={token} state={state} onStateChange={handleStateChange} onError={showError} />}

              {/* 12. PAYMENTS */}
              {tab === 'payments' && <PaymentsPanel lang={lang} authToken={token} state={state} onStateChange={handleStateChange} onError={showError} />}

              {/* 13. AI TRY-ON SETTINGS */}
              {tab === 'fashn' && (
                <div className="space-y-6">
                  <FashnAdminPanel lang={lang} authToken={authToken} />
                  <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-3 text-xs">
                    <h3 className="text-sm font-semibold text-[#C9A45C]">{isAr ? 'المنتجات المؤهلة للقياس الافتراضي بالذكاء الاصطناعي' : 'AI Try-On Eligible Products'}</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {state.products.map((p) => (
                        <button key={p.id} type="button" onClick={() => toggleProductTryOn(p)} className={`flex items-center justify-between gap-2 p-2.5 border text-start cursor-pointer ${p.tryOnEligible !== false ? 'border-[#C9A45C] bg-[#C9A45C]/10' : 'hairline-ivory text-[#8F897E]'}`}>
                          <span className="truncate">{isAr ? p.nameAr : p.nameEn}</span>
                          <span className="text-[10px] font-mono shrink-0">{p.tryOnEligible !== false ? 'ON' : 'OFF'}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 14. GENERAL SETTINGS & RESET */}
              {tab === 'settings' && <GeneralSettingsResetPanel lang={lang} authToken={token} state={state} onStateChange={handleStateChange} onError={showError} />}

              {/* 15. REPORTS */}
              {tab === 'reports' && (
                <div className="space-y-6 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-2xl text-[#F5F1E8]">{isAr ? 'التقارير والتحليلات' : 'Reports & Analytics'}</h2>
                    <button type="button" onClick={exportOrdersCsv} className="inline-flex items-center gap-2 px-4 py-2 bg-[#C9A45C] text-[#060505] font-semibold cursor-pointer">
                      <Download className="w-4 h-4" />
                      <span>{isAr ? 'تصدير الطلبات CSV' : 'Export Orders CSV'}</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-3">
                      <h3 className="text-sm font-semibold text-[#C9A45C]">{isAr ? 'توزيع الطلبات حسب الحالة' : 'Orders by Status'}</h3>
                      {metrics.statusBreakdown.map((row) => (
                        <div key={row.status} className="flex items-center justify-between py-1.5 border-b border-[#F5F1E8]/10">
                          <span>{ORDER_STATUSES.find((s) => s.value === row.status)?.[lang]}</span>
                          <span className="font-mono text-[#C9A45C]">{row.count}</span>
                        </div>
                      ))}
                    </div>
                    <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-3">
                      <h3 className="text-sm font-semibold text-[#C9A45C]">{isAr ? 'المنتجات حسب القسم' : 'Products by Category'}</h3>
                      {state.categories.map((c) => {
                        const count = state.products.filter((p) => p.categorySlug === c.slug).length;
                        return (
                          <div key={c.id} className="flex items-center justify-between py-1.5 border-b border-[#F5F1E8]/10">
                            <span>{isAr ? c.nameAr : c.nameEn}</span>
                            <span className="font-mono text-[#F5F1E8]">{count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* 16. ADMIN ACCOUNTS & AUDIT */}
              {tab === 'admins' && <AdminAccountsAuditPanel lang={lang} authToken={token} state={state} onStateChange={handleStateChange} onError={showError} />}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
};
