import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Check,
  Minus,
  Plus,
  Ruler,
  ShieldCheck,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import {
  Category,
  Language,
  Product,
  ProductVariant,
  StorefrontRoute,
} from '../../types/index.ts';
import { COPY, formatEgp } from '../../i18n/translations.ts';
import {
  CommerceState,
  getVariantAvailability,
  recommendSizeFromChart,
} from '../../lib/suvariCommerceStore.ts';
import { ImageWithFallback } from '../ImageWithFallback.tsx';
import { ProductCard } from '../ProductCard.tsx';
import { SuvariAtelier3D, AtelierModelKind } from '../three/SuvariAtelier3D.tsx';
import { FashnVirtualTryOnModal } from '../FashnVirtualTryOnModal.tsx';

interface ProductDetailPageProps {
  product: Product;
  allProducts: Product[];
  categories: Category[];
  commerceState: CommerceState;
  lang: Language;
  onAddToBag: (product: Product, variant: ProductVariant, qty: number) => void;
  onNavigate: (route: StorefrontRoute) => void;
  onQuickAdd: (product: Product) => void;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  product,
  allProducts,
  categories,
  commerceState,
  lang,
  onAddToBag,
  onNavigate,
  onQuickAdd,
}) => {
  const isAr = lang === 'ar';
  const [activeImg, setActiveImg] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant>(
    product.variants[0] || {
      id: 'default',
      colorNameAr: 'أساسي',
      colorNameEn: 'Signature',
      colorHex: '#18181b',
      size: 'STD',
      skuSuffix: 'STD',
      available: product.available,
    }
  );
  const [qty, setQty] = useState(1);
  const [show3D, setShow3D] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [tryOnOpen, setTryOnOpen] = useState(false);
  const [showChartModal, setShowChartModal] = useState(false);

  // Size recommendation inputs (optional tape measurements for honest accuracy)
  const [heightCm, setHeightCm] = useState(178);
  const [weightKg, setWeightKg] = useState(78);
  const [chestCm, setChestCm] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [shoulderCm, setShoulderCm] = useState('');
  const [usualSize, setUsualSize] = useState('');

  useEffect(() => {
    setActiveImg(0);
    setQty(1);
    setShow3D(false);
    setSelectedVariant(
      product.variants[0] || {
        id: 'default',
        colorNameAr: 'أساسي',
        colorNameEn: 'Signature',
        colorHex: '#18181b',
        size: 'STD',
        skuSuffix: 'STD',
        available: product.available,
      }
    );
  }, [product.id, product.available, product.variants]);

  // Update gallery if selected variant carries a dedicated color photo
  useEffect(() => {
    if (selectedVariant.variantImageUrl) {
      const idx = product.images.indexOf(selectedVariant.variantImageUrl);
      if (idx >= 0) setActiveImg(idx);
    }
  }, [selectedVariant.variantImageUrl, product.images]);

  const sizeChart = useMemo(() => {
    if (product.sizeChartId) {
      const direct = commerceState.sizeCharts.find((c) => c.id === product.sizeChartId);
      if (direct) return direct;
    }
    return (
      commerceState.sizeCharts.find((c) => c.categorySlug === product.categorySlug) ||
      commerceState.sizeCharts[0]
    );
  }, [commerceState.sizeCharts, product.sizeChartId, product.categorySlug]);

  const sizeRec = useMemo(
    () =>
      recommendSizeFromChart(sizeChart, {
        heightCm: Number(heightCm) || undefined,
        weightKg: Number(weightKg) || undefined,
        chestCm: Number(chestCm) || undefined,
        waistCm: Number(waistCm) || undefined,
        shoulderCm: Number(shoulderCm) || undefined,
        usualSize: usualSize || undefined,
      }),
    [sizeChart, heightCm, weightKg, chestCm, waistCm, shoulderCm, usualSize]
  );

  // Distinct colors and sizes for independent selection matrix
  const uniqueColors = useMemo(() => {
    const map = new Map<string, { colorNameAr: string; colorNameEn: string; colorHex: string }>();
    for (const v of product.variants) {
      if (!map.has(v.colorNameEn)) {
        map.set(v.colorNameEn, {
          colorNameAr: v.colorNameAr,
          colorNameEn: v.colorNameEn,
          colorHex: v.colorHex,
        });
      }
    }
    return Array.from(map.values());
  }, [product.variants]);

  const uniqueSizes = useMemo(
    () => Array.from(new Set(product.variants.map((v) => v.size))),
    [product.variants]
  );

  const selectColor = (colorNameEn: string) => {
    const exact = product.variants.find(
      (v) => v.colorNameEn === colorNameEn && v.size === selectedVariant.size
    );
    const fallback = product.variants.find((v) => v.colorNameEn === colorNameEn);
    if (exact) setSelectedVariant(exact);
    else if (fallback) setSelectedVariant(fallback);
    setQty(1);
  };

  const selectSize = (size: string) => {
    const exact = product.variants.find(
      (v) => v.size === size && v.colorNameEn === selectedVariant.colorNameEn
    );
    const fallback = product.variants.find((v) => v.size === size);
    if (exact) setSelectedVariant(exact);
    else if (fallback) setSelectedVariant(fallback);
    setQty(1);
  };

  const applyRecommendedSize = (size: string) => {
    const match = product.variants.find(
      (v) =>
        v.colorNameEn === selectedVariant.colorNameEn &&
        v.size.toLowerCase() === size.toLowerCase()
    );
    const anyMatch =
      match || product.variants.find((v) => v.size.toLowerCase().includes(size.toLowerCase()));
    if (anyMatch) setSelectedVariant(anyMatch);
  };

  const liveStock = getVariantAvailability(commerceState, product.id, selectedVariant.id);
  const variantAvailable = Boolean(product.available && selectedVariant.available && liveStock.available > 0);
  const isLowStock = variantAvailable && liveStock.available <= commerceState.lowStockThreshold;
  const maxAllowedQty = Math.max(1, Math.min(20, liveStock.available));

  const t = COPY[lang].product;
  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  const name = isAr ? product.nameAr : product.nameEn;
  const desc = isAr ? product.descriptionAr : product.descriptionEn;
  const craftNote = isAr ? product.craftNoteAr : product.craftNoteEn;
  const material = isAr ? product.materialAr : product.materialEn;

  const category = categories.find((c) => c.slug === product.categorySlug);
  const categoryName = category ? (isAr ? category.nameAr : category.nameEn) : product.categorySlug;

  const unitPrice = product.sellingPrice + (selectedVariant.priceDelta || 0);
  const hasDiscount = Boolean(product.compareAtPrice && product.compareAtPrice > unitPrice);
  const has3D = product.model3dType && product.model3dType !== 'none';

  const displayedMainImage =
    selectedVariant.variantImageUrl && !show3D
      ? selectedVariant.variantImageUrl
      : product.images[activeImg] || product.images[0];

  const related = allProducts.filter((p) => p.id !== product.id && p.status === 'active').slice(0, 3);

  const handleAdd = () => {
    if (!variantAvailable) return;
    onAddToBag(product, selectedVariant, Math.min(qty, maxAllowedQty));
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1800);
  };

  return (
    <div className="max-w-7xl mx-auto px-5 md:px-8 py-10 md:py-14">
      <button
        type="button"
        onClick={() => onNavigate({ page: 'collections' })}
        className="inline-flex items-center gap-2 text-xs text-[#C8C1B3] hover:text-[#C9A45C] transition-colors mb-8 cursor-pointer"
      >
        <BackIcon className="w-3.5 h-3.5" />
        <span>{t.backToCatalog}</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Gallery / Interactive 3D Preview */}
        <div className="lg:col-span-7 space-y-4">
          {show3D && has3D ? (
            <SuvariAtelier3D
              lang={lang}
              initialModel={product.model3dType as AtelierModelKind}
              compact
            />
          ) : (
            <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#14141A] border hairline-ivory">
              <ImageWithFallback
                src={displayedMainImage}
                alt={name}
                loading="eager"
                className="w-full h-full object-cover"
              />
              {(hasDiscount || product.isNewArrival || product.isBestSeller) && (
                <div className="absolute top-3 start-3 flex flex-wrap gap-1.5">
                  {hasDiscount && (
                    <span className="bg-[#C9A45C] text-[#09090B] text-[11px] font-semibold px-2.5 py-0.5 tabular-nums">
                      -{Math.round(((product.compareAtPrice! - unitPrice) / product.compareAtPrice!) * 100)}%
                    </span>
                  )}
                  {product.isNewArrival && (
                    <span className="bg-[#09090B]/85 border hairline-gold text-[#F5F1E8] text-[11px] px-2.5 py-0.5">
                      {isAr ? 'وصل حديثاً' : 'New Arrival'}
                    </span>
                  )}
                  {product.isBestSeller && (
                    <span className="bg-[#09090B]/85 border hairline-ivory text-[#C9A45C] text-[11px] px-2.5 py-0.5">
                      {isAr ? 'الأكثر مبيعاً' : 'Best Seller'}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {product.images.map((img, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setShow3D(false);
                  setActiveImg(i);
                }}
                className={`w-20 h-16 overflow-hidden border cursor-pointer transition-colors ${
                  !show3D && activeImg === i
                    ? 'border-[#C9A45C]'
                    : 'border-[#F5F1E8]/15 hover:border-[#F5F1E8]/50'
                }`}
              >
                <ImageWithFallback
                  src={img}
                  alt={`${name} ${i + 1}`}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}

            {has3D && (
              <button
                type="button"
                onClick={() => setShow3D((prev) => !prev)}
                className={`h-16 px-4 border inline-flex items-center gap-2 text-xs transition-colors cursor-pointer ${
                  show3D
                    ? 'border-[#C9A45C] bg-[#C9A45C] text-[#09090B] font-semibold'
                    : 'border-[#C9A45C]/60 text-[#C9A45C] hover:bg-[#C9A45C]/10'
                }`}
              >
                <Box className="w-4 h-4" />
                <span>{t.preview3d}</span>
              </button>
            )}
          </div>
        </div>

        {/* Sticky Purchase Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 bg-[#111115] border hairline-gold p-6 md:p-8 space-y-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
              <span className="text-[#C9A45C]">
                {categoryName} · <span className="font-mono">{product.sku}-{selectedVariant.skuSuffix}</span>
              </span>
              <span
                className={`px-2 py-0.5 border text-[10px] ${
                  !variantAvailable
                    ? 'border-red-500/40 text-red-300'
                    : isLowStock
                      ? 'border-amber-500/40 text-amber-300'
                      : 'border-emerald-500/40 text-emerald-300'
                }`}
              >
                {!variantAvailable
                  ? isAr ? 'نفد المخزون' : 'Out of Stock'
                  : isLowStock
                    ? isAr ? `كمية محدودة (${liveStock.available})` : `Low Stock (${liveStock.available})`
                    : isAr ? 'متاح للطلب' : 'In Stock'}
              </span>
            </div>

            <h1 className="font-display text-3xl md:text-4xl text-[#F5F1E8] leading-tight mb-3">
              {name}
            </h1>
            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-semibold text-[#C9A45C] tabular-nums">
                {formatEgp(unitPrice, lang)}
              </span>
              {hasDiscount && (
                <span className="text-sm text-[#8F897E] line-through tabular-nums">
                  {formatEgp(product.compareAtPrice!, lang)}
                </span>
              )}
            </div>
          </div>

          {desc && (
            <p className="text-sm text-[#C8C1B3] leading-relaxed border-t hairline-ivory pt-4">
              {desc}
            </p>
          )}

          {/* Independent Color & Size Selectors */}
          {uniqueColors.length > 0 && (
            <div>
              <p className="text-xs text-[#8F897E] mb-2">
                {isAr ? 'اللون:' : 'Color:'}{' '}
                <span className="text-[#F5F1E8]">
                  {isAr ? selectedVariant.colorNameAr : selectedVariant.colorNameEn}
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                {uniqueColors.map((c) => {
                  const active = selectedVariant.colorNameEn === c.colorNameEn;
                  return (
                    <button
                      key={c.colorNameEn}
                      type="button"
                      onClick={() => selectColor(c.colorNameEn)}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#C9A45C] bg-[#C9A45C]/12 text-[#F5F1E8]'
                          : 'border-[#F5F1E8]/15 text-[#C8C1B3] hover:border-[#F5F1E8]/40'
                      }`}
                    >
                      <span
                        className="w-3 h-3 border border-[#F5F1E8]/30 inline-block"
                        style={{ backgroundColor: c.colorHex }}
                      />
                      <span>{isAr ? c.colorNameAr : c.colorNameEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {uniqueSizes.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-[#8F897E]">
                  {isAr ? 'المقاس:' : 'Size:'}{' '}
                  <span className="text-[#F5F1E8] font-mono">{selectedVariant.size}</span>
                </p>
                {sizeChart && (
                  <button
                    type="button"
                    onClick={() => setShowChartModal(true)}
                    className="inline-flex items-center gap-1 text-[11px] text-[#C9A45C] hover:underline cursor-pointer"
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    <span>{isAr ? 'جدول المقاسات' : 'Size Chart'}</span>
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {uniqueSizes.map((sz) => {
                  const exactVar = product.variants.find(
                    (v) => v.size === sz && v.colorNameEn === selectedVariant.colorNameEn
                  );
                  const szStock = exactVar
                    ? getVariantAvailability(commerceState, product.id, exactVar.id).available
                    : 0;
                  const szDisabled = !exactVar || !exactVar.available || szStock <= 0;
                  const active = selectedVariant.size === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={szDisabled}
                      onClick={() => selectSize(sz)}
                      className={`min-w-[48px] px-3 py-2 text-xs font-mono border transition-colors ${
                        active
                          ? 'border-[#C9A45C] bg-[#C9A45C] text-[#09090B] font-semibold cursor-pointer'
                          : szDisabled
                            ? 'border-[#F5F1E8]/10 text-[#6F6A61] line-through opacity-50 cursor-not-allowed'
                            : 'border-[#F5F1E8]/20 text-[#F5F1E8] hover:border-[#C9A45C] cursor-pointer'
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Primary FASHN AI Virtual Try-On CTA */}
          {product.tryOnEligible !== false && (
            <button
              type="button"
              onClick={() => setTryOnOpen(true)}
              className="w-full py-3.5 px-4 border border-[#C9A45C] bg-[#C9A45C]/12 text-[#F5F1E8] hover:bg-[#C9A45C] hover:text-[#060505] transition-colors text-xs font-semibold tracking-[0.12em] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#C9A45C] group-hover:text-[#060505]" />
              <span>{isAr ? 'جرّب البدلة عليّ — FASHN AI' : 'Try It On — Virtual Fitting Room'}</span>
            </button>
          )}

          {/* Honest Chart-Backed Size Advisor */}
          <div className="border hairline-ivory bg-[#0A090C] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-[#C9A45C]">
                <Ruler className="w-4 h-4 shrink-0" />
                <span>{isAr ? 'مساعد اختيار المقاس' : 'Size Recommendation'}</span>
              </div>
              {sizeRec.recommendedSize && (
                <span className="text-[11px] font-mono text-[#F5F1E8]">
                  {sizeRec.recommendedSize}
                  {sizeRec.alternativeSize ? ` / ${sizeRec.alternativeSize}` : ''}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] text-[#8F897E] mb-1">
                  {isAr ? 'الطول (سم)' : 'Height (cm)'}
                </label>
                <input
                  type="number"
                  min={140}
                  max={220}
                  value={heightCm}
                  onChange={(e) => setHeightCm(Number(e.target.value) || 0)}
                  className="w-full bg-[#111014] border hairline-ivory px-2.5 py-1.5 text-xs text-[#F5F1E8] tabular-nums outline-none focus:border-[#C9A45C]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#8F897E] mb-1">
                  {isAr ? 'الوزن (كجم)' : 'Weight (kg)'}
                </label>
                <input
                  type="number"
                  min={40}
                  max={180}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value) || 0)}
                  className="w-full bg-[#111014] border hairline-ivory px-2.5 py-1.5 text-xs text-[#F5F1E8] tabular-nums outline-none focus:border-[#C9A45C]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={chestCm}
                onChange={(e) => setChestCm(e.target.value)}
                placeholder={isAr ? 'الصدر (سم)' : 'Chest cm'}
                className="bg-[#111014] border hairline-ivory px-2 py-1.5 text-[11px] text-[#F5F1E8] outline-none focus:border-[#C9A45C]"
              />
              <input
                type="number"
                value={waistCm}
                onChange={(e) => setWaistCm(e.target.value)}
                placeholder={isAr ? 'الوسط (سم)' : 'Waist cm'}
                className="bg-[#111014] border hairline-ivory px-2 py-1.5 text-[11px] text-[#F5F1E8] outline-none focus:border-[#C9A45C]"
              />
              <input
                type="number"
                value={shoulderCm}
                onChange={(e) => setShoulderCm(e.target.value)}
                placeholder={isAr ? 'الكتف (سم)' : 'Shoulder'}
                className="bg-[#111014] border hairline-ivory px-2 py-1.5 text-[11px] text-[#F5F1E8] outline-none focus:border-[#C9A45C]"
              />
            </div>

            <input
              type="text"
              value={usualSize}
              onChange={(e) => setUsualSize(e.target.value)}
              placeholder={isAr ? 'مقاسك المعتاد (اختياري، مثل 50)' : 'Usual size (optional, e.g. 50)'}
              className="w-full bg-[#111014] border hairline-ivory px-2.5 py-1.5 text-[11px] text-[#F5F1E8] outline-none focus:border-[#C9A45C]"
            />

            <div className="bg-[#121116] px-3 py-2.5 border hairline-ivory text-[11px] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className={sizeRec.status === 'recommended' ? 'text-emerald-300' : 'text-amber-300'}>
                  {sizeRec.status === 'recommended'
                    ? isAr
                      ? `المقاس المقترح: ${sizeRec.recommendedSize} (${sizeRec.confidence === 'high' ? 'دقة عالية' : 'تقديري'})`
                      : `Recommended: ${sizeRec.recommendedSize} (${sizeRec.confidence} confidence)`
                    : isAr
                      ? 'بيانات إضافية مطلوبة لتأكيد المقاس'
                      : 'More measurements needed for exact fit'}
                </span>
                {sizeRec.recommendedSize && (
                  <button
                    type="button"
                    onClick={() => applyRecommendedSize(sizeRec.recommendedSize!)}
                    className="text-[#C9A45C] hover:underline cursor-pointer shrink-0"
                  >
                    {isAr ? 'اختيار المقاس' : 'Apply'}
                  </button>
                )}
              </div>
              <p className="text-[#8F897E] leading-relaxed">
                {isAr ? sizeRec.explanationAr : sizeRec.explanationEn}
              </p>
            </div>
          </div>

          {/* Quantity + Add to Bag */}
          <div className="flex items-stretch gap-3 pt-1">
            <div className="inline-flex items-center border hairline-ivory bg-[#0B0B0E]">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="px-3 py-3 text-[#C8C1B3] hover:text-[#F5F1E8] cursor-pointer"
                aria-label="Decrease quantity"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 text-sm font-medium tabular-nums text-[#F5F1E8]">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(maxAllowedQty, q + 1))}
                className="px-3 py-3 text-[#C8C1B3] hover:text-[#F5F1E8] cursor-pointer"
                aria-label="Increase quantity"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!variantAvailable}
              onClick={handleAdd}
              className="flex-1 py-3.5 px-6 bg-[#C9A45C] text-[#09090B] text-sm font-semibold hover:bg-[#DFBF7E] disabled:opacity-40 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {justAdded ? <Check className="w-4 h-4" /> : null}
              <span>{!variantAvailable ? (isAr ? 'نفد المخزون' : 'Out of Stock') : justAdded ? t.added : t.addToBag}</span>
            </button>
          </div>

          <div className="border-t hairline-ivory pt-4 space-y-3 text-xs text-[#C8C1B3]">
            {material && (
              <div className="flex justify-between gap-4">
                <span className="text-[#8F897E]">{t.material}</span>
                <span className="text-end">{material}</span>
              </div>
            )}
            {craftNote && (
              <div className="flex justify-between gap-4">
                <span className="text-[#8F897E] shrink-0">{t.craftDetails}</span>
                <span className="text-end leading-relaxed">{craftNote}</span>
              </div>
            )}
            <div className="pt-2 flex items-center gap-2 text-[#C9A45C]">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{t.shippingNote}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-20 pt-12 border-t hairline-ivory">
          <h2 className="font-display text-3xl text-[#F5F1E8] mb-8">{t.related}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
            {related.map((p) => {
              const cat = categories.find((c) => c.slug === p.categorySlug);
              return (
                <ProductCard
                  key={p.id}
                  product={p}
                  categoryName={cat ? (isAr ? cat.nameAr : cat.nameEn) : p.categorySlug}
                  lang={lang}
                  onSelect={(slug) => onNavigate({ page: 'product', slug })}
                  onQuickAdd={onQuickAdd}
                />
              );
            })}
          </div>
        </section>
      )}

      {/* Full Size Chart Modal */}
      {showChartModal && sizeChart && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-[#0E0D11] border hairline-gold p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b hairline-ivory pb-3">
              <h3 className="font-display text-xl text-[#F5F1E8]">
                {isAr ? sizeChart.nameAr : sizeChart.nameEn}
              </h3>
              <button type="button" onClick={() => setShowChartModal(false)} className="text-[#8F897E] hover:text-[#F5F1E8] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#C8C1B3]">{isAr ? sizeChart.noteAr : sizeChart.noteEn}</p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start border-collapse">
                <thead>
                  <tr className="border-b hairline-gold text-[#C9A45C]">
                    <th className="py-2 px-2 text-start">{isAr ? 'المقاس' : 'Size'}</th>
                    <th className="py-2 px-2 text-start">{isAr ? 'الصدر (سم)' : 'Chest (cm)'}</th>
                    <th className="py-2 px-2 text-start">{isAr ? 'الوسط (سم)' : 'Waist (cm)'}</th>
                    <th className="py-2 px-2 text-start">{isAr ? 'الكتف (سم)' : 'Shoulder (cm)'}</th>
                    <th className="py-2 px-2 text-start">{isAr ? 'الطول (سم)' : 'Height (cm)'}</th>
                    <th className="py-2 px-2 text-start">{isAr ? 'الوزن (كجم)' : 'Weight (kg)'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5F1E8]/10 text-[#F5F1E8] font-mono">
                  {sizeChart.rows.map((r) => (
                    <tr key={r.size}>
                      <td className="py-2 px-2 text-[#C9A45C] font-semibold">{r.size}</td>
                      <td className="py-2 px-2">{r.chestMinCm}–{r.chestMaxCm}</td>
                      <td className="py-2 px-2">{r.waistMinCm}–{r.waistMaxCm}</td>
                      <td className="py-2 px-2">{r.shoulderMinCm}–{r.shoulderMaxCm}</td>
                      <td className="py-2 px-2">{r.heightMinCm}–{r.heightMaxCm}</td>
                      <td className="py-2 px-2">{r.weightMinKg}–{r.weightMaxKg}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Real FASHN AI Virtual Fitting Room Modal (with secondary non-AI 3D Studio tab) */}
      {tryOnOpen && (
        <FashnVirtualTryOnModal
          product={product}
          allProducts={allProducts}
          selectedVariant={selectedVariant}
          lang={lang}
          initialHeightCm={heightCm}
          initialWeightKg={weightKg}
          onClose={() => setTryOnOpen(false)}
          onAddToCart={onAddToBag}
          onApplySize={applyRecommendedSize}
        />
      )}
    </div>
  );
};
