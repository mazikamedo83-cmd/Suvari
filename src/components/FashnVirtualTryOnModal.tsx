import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Download,
  Loader2,
  RotateCcw,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Language, Product, ProductVariant } from '../types/index.ts';
import { ImageWithFallback } from './ImageWithFallback.tsx';
import { computeSuitProportionMetrics, evaluateSizeFit, VirtualTryOn3D } from './VirtualTryOn3D.tsx';

interface UnifiedTryOnStatus {
  provider: 'tryoncloud' | 'demo-idm-vton' | 'selfhost-fashn-v15' | 'fashn-cloud';
  kind: 'demo' | 'selfhost' | 'cloud';
  configured: boolean;
  status: 'connected' | 'disconnected' | 'quota_exceeded';
  latencyP50Ms?: number | null;
  freeRemaining?: number | null;
  gpuAvailable: boolean;
  enabled: boolean;
  ready: boolean;
  nameAr: string;
  nameEn: string;
  billingRequired: boolean;
  licenseNoteAr: string;
  licenseNoteEn: string;
  retentionNoteAr: string;
  retentionNoteEn: string;
  limitsNoteAr: string;
  limitsNoteEn: string;
  maxImageSizeMb: number;
  allowedFormats: string[];
  retentionMinutes: number;
  allowSavingResults: boolean;
  usedAttempts: number;
  attemptLimit: number;
  remainingAttempts: number;
  dailyUsed: number;
  dailyLimit: number;
}

interface FashnVirtualTryOnModalProps {
  product: Product;
  allProducts: Product[];
  selectedVariant: ProductVariant;
  lang: Language;
  initialHeightCm: number;
  initialWeightKg: number;
  onClose: () => void;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number) => void;
  onApplySize?: (size: string) => void;
}

function getOrCreateTryOnSessionId(): string {
  const key = 'suvari_tryon_sid';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing && /^[a-zA-Z0-9_-]{16,80}$/.test(existing)) return existing;
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const id = 'sv_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem(key, id);
    return id;
  } catch {
    return 'sv_session_' + Math.random().toString(36).slice(2, 18) + Date.now().toString(36);
  }
}

export const FashnVirtualTryOnModal: React.FC<FashnVirtualTryOnModalProps> = ({
  product,
  allProducts,
  selectedVariant,
  lang,
  initialHeightCm,
  initialWeightKg,
  onClose,
  onAddToCart,
  onApplySize,
}) => {
  const isAr = lang === 'ar';
  const sessionId = useMemo(() => getOrCreateTryOnSessionId(), []);
  const fileRef = useRef<HTMLInputElement>(null);

  const [viewMode, setViewMode] = useState<'ai' | 'studio3d'>('ai');
  const [fitHeightCm, setFitHeightCm] = useState(initialHeightCm || 178);
  const [fitWeightKg, setFitWeightKg] = useState(initialWeightKg || 78);
  const [statusInfo, setStatusInfo] = useState<UnifiedTryOnStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const eligibleProducts = useMemo(() => {
    const list = allProducts.filter((p) => p.status === 'active' && p.tryOnEligible !== false && p.images.length > 0);
    return list.some((p) => p.id === product.id) ? list : [product, ...list];
  }, [allProducts, product]);

  const [activeProductId, setActiveProductId] = useState(product.id);
  const activeProduct = useMemo(
    () => eligibleProducts.find((p) => p.id === activeProductId) || product,
    [eligibleProducts, activeProductId, product]
  );

  const uniqueColors = useMemo(() => {
    const map = new Map<string, ProductVariant>();
    for (const v of activeProduct.variants) {
      if (!map.has(v.colorNameEn)) map.set(v.colorNameEn, v);
    }
    return Array.from(map.values());
  }, [activeProduct.variants]);

  const [activeColorEn, setActiveColorEn] = useState(
    selectedVariant.colorNameEn || uniqueColors[0]?.colorNameEn || 'Signature'
  );

  useEffect(() => {
    if (uniqueColors.length > 0 && !uniqueColors.some((v) => v.colorNameEn === activeColorEn)) {
      setActiveColorEn(uniqueColors[0].colorNameEn);
    }
  }, [uniqueColors, activeColorEn]);

  const sizesForColor = useMemo(
    () => activeProduct.variants.filter((v) => v.colorNameEn === activeColorEn),
    [activeProduct.variants, activeColorEn]
  );

  const [activeVariantId, setActiveVariantId] = useState(selectedVariant.id);

  useEffect(() => {
    if (sizesForColor.length > 0 && !sizesForColor.some((v) => v.id === activeVariantId)) {
      setActiveVariantId(sizesForColor[0].id);
    }
  }, [sizesForColor, activeVariantId]);

  const activeVariant = useMemo(
    () =>
      sizesForColor.find((v) => v.id === activeVariantId) ||
      sizesForColor[0] ||
      selectedVariant ||
      activeProduct.variants[0],
    [sizesForColor, activeVariantId, selectedVariant, activeProduct.variants]
  );

  const sizeEval = useMemo(
    () => evaluateSizeFit(fitHeightCm, fitWeightKg, activeVariant?.size || ''),
    [fitHeightCm, fitWeightKg, activeVariant?.size]
  );

  const recommendedVariant = useMemo(
    () =>
      sizesForColor.find(
        (v) => Number.parseInt(String(v.size || '').replace(/[^\d]/g, ''), 10) === sizeEval.recommendedEu
      ) || null,
    [sizesForColor, sizeEval.recommendedEu]
  );

  const [previewSimEu, setPreviewSimEu] = useState<number | null>(null);
  const effectiveSimEu = previewSimEu ?? sizeEval.selectedEu ?? sizeEval.recommendedEu;
  const activeSim = useMemo(
    () => computeSuitProportionMetrics(fitHeightCm, fitWeightKg, effectiveSimEu),
    [fitHeightCm, fitWeightKg, effectiveSimEu]
  );
  const compareEuSizes = useMemo(() => {
    const s = new Set<number>([42, 44, sizeEval.recommendedEu]);
    if (sizeEval.selectedEu) s.add(sizeEval.selectedEu);
    return Array.from(s).sort((a, b) => a - b).slice(0, 4);
  }, [sizeEval.recommendedEu, sizeEval.selectedEu]);

  const garmentCandidates = useMemo(() => {
    const imgs: string[] = [];
    if (activeProduct.tryOnGarmentImageUrl) imgs.push(activeProduct.tryOnGarmentImageUrl);
    if (activeVariant?.variantImageUrl && !imgs.includes(activeVariant.variantImageUrl)) {
      imgs.push(activeVariant.variantImageUrl);
    }
    for (const img of activeProduct.images) {
      if (!imgs.includes(img)) imgs.push(img);
    }
    return imgs;
  }, [activeProduct, activeVariant]);

  const [garmentImageUrl, setGarmentImageUrl] = useState(garmentCandidates[0] || '');
  useEffect(() => {
    setGarmentImageUrl(garmentCandidates[0] || '');
  }, [garmentCandidates]);

  const [personPhotoUrl, setPersonPhotoUrl] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [resultDurationMs, setResultDurationMs] = useState<number | null>(null);
  const [resultProvider, setResultProvider] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/tryon/status', {
        headers: { 'X-SUVARI-Session': sessionId },
      });
      if (res.ok) {
        setStatusInfo((await res.json()) as UnifiedTryOnStatus);
      }
    } catch {
      // leave null
    } finally {
      setLoadingStatus(false);
    }
  }, [sessionId]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handlePersonPhotoSelected = (file: File | null) => {
    if (!file) return;
    setErrorMsg('');
    const maxMb = statusInfo?.maxImageSizeMb ?? 5;
    const allowed = statusInfo?.allowedFormats ?? ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setErrorMsg(
        isAr
          ? 'صيغة الملف غير مدعومة. يرجى رفع صورة JPEG أو PNG أو WebP فقط.'
          : 'Unsupported file format. Please upload a JPEG, PNG, or WebP photo.'
      );
      return;
    }
    if (file.size > maxMb * 1024 * 1024) {
      setErrorMsg(
        isAr
          ? `حجم الصورة أكبر من الحد المسموح (${maxMb} ميجا).`
          : `Image exceeds the maximum allowed size (${maxMb} MB).`
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const val = String(reader.result || '');
      if (!val.startsWith('data:image/')) return;
      const probe = new Image();
      probe.onload = () => {
        if ((probe.naturalWidth || 0) < 200 || (probe.naturalHeight || 0) < 200) {
          setErrorMsg(
            isAr
              ? 'أبعاد الصورة صغيرة جداً (الحد الأدنى 200×200 بكسل). يرجى رفع صورة واضحة.'
              : 'Image dimensions are too small (minimum 200×200 px). Please upload a clearer photo.'
          );
          return;
        }
        setPersonPhotoUrl(val);
        setResultImage(null);
        setJobId(null);
        setResultDurationMs(null);
      };
      probe.onerror = () => {
        setErrorMsg(isAr ? 'ملف الصورة غير صالح أو تالف.' : 'Invalid or corrupted image file.');
      };
      probe.src = val;
    };
    reader.onerror = () => {
      setErrorMsg(isAr ? 'تعذر قراءة ملف الصورة.' : 'Unable to read the selected image file.');
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async () => {
    setErrorMsg('');
    if (!statusInfo?.ready) {
      setErrorMsg(
        statusInfo?.status === 'quota_exceeded'
          ? isAr
            ? 'تم تجاوز حد الاستخدام المجاني مؤقتًا. حاول بعد دقائق.'
            : 'Free quota temporarily exceeded. Please try again shortly.'
          : isAr
            ? 'محرك القياس الافتراضي غير متاح حاليًا. حاول لاحقًا.'
            : 'Virtual try-on engine is currently unavailable.'
      );
      return;
    }
    if (!personPhotoUrl) {
      setErrorMsg(isAr ? 'يرجى رفع صورتك الشخصية أولًا.' : 'Please upload your photo first.');
      return;
    }
    if (!consent) {
      setErrorMsg(
        isAr
          ? 'يرجى الموافقة على إشعار الخصوصية ومعالجة الصورة قبل المتابعة.'
          : 'Please accept the privacy consent notice before generating.'
      );
      return;
    }
    if (!garmentImageUrl) {
      setErrorMsg(isAr ? 'اختر صورة واضحة للبدلة.' : 'Select a suit reference image.');
      return;
    }

    setSubmitting(true);
    setResultImage(null);
    setResultDurationMs(null);

    try {
      const res = await fetch('/api/tryon/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SUVARI-Session': sessionId,
        },
        body: JSON.stringify({
          personImage: personPhotoUrl,
          garmentImage: garmentImageUrl,
          productId: activeProduct.id,
          productName: activeProduct.nameEn || activeProduct.nameAr,
          colorName: activeVariant?.colorNameEn || activeVariant?.colorNameAr || 'Classic',
          sizeLabel: activeVariant?.size || '',
          category:
            activeProduct.tryOnCategory === 'bottoms' || activeProduct.tryOnCategory === 'one-pieces'
              ? activeProduct.tryOnCategory
              : 'tops',
          garmentPhotoType: 'model',
          consent,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        jobId?: string;
        provider?: string;
        outputImage?: string;
        durationMs?: number | null;
        remainingAttempts?: number;
        error?: string;
        code?: string;
      };
      if (!res.ok || !data.outputImage) {
        if (data.code === 'QUOTA_EXCEEDED' || res.status === 429) {
          fetchStatus();
        }
        setErrorMsg(data.error || (isAr ? 'تعذر توليد صورة القياس حاليًا.' : 'Unable to generate virtual try-on right now.'));
        return;
      }
      setJobId(data.jobId || null);
      setResultImage(data.outputImage);
      setResultDurationMs(typeof data.durationMs === 'number' ? data.durationMs : null);
      setResultProvider(data.provider || statusInfo.provider);
      if (typeof data.remainingAttempts === 'number') {
        setStatusInfo((prev) => (prev ? { ...prev, remainingAttempts: data.remainingAttempts! } : prev));
      }
    } catch {
      setErrorMsg(isAr ? 'تعذر الاتصال بالخادم. حاول مجددًا.' : 'Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteData = async () => {
    if (jobId) {
      try {
        await fetch(`/api/tryon/jobs/${encodeURIComponent(jobId)}`, {
          method: 'DELETE',
          headers: { 'X-SUVARI-Session': sessionId },
        });
      } catch {
        // ignore
      }
    }
    setPersonPhotoUrl(null);
    setResultImage(null);
    setJobId(null);
    setResultDurationMs(null);
    setResultProvider(null);
    setErrorMsg('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleDownload = () => {
    if (!resultImage) return;
    const ext = resultImage.startsWith('data:image/webp') ? 'webp' : resultImage.startsWith('data:image/jpeg') ? 'jpg' : 'png';
    const link = document.createElement('a');
    link.href = resultImage;
    link.download = `SUVARI-TryOn-${activeProduct.sku || 'suit'}.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  if (viewMode === 'studio3d') {
    return (
      <VirtualTryOn3D
        product={activeProduct}
        lang={lang}
        heightCm={fitHeightCm || 178}
        weightKg={fitWeightKg || 78}
        initialSelectedSize={String(previewSimEu ?? activeVariant?.size ?? sizeEval.recommendedEu)}
        garmentImageUrl={garmentImageUrl}
        userPhotoUrl={personPhotoUrl}
        onUserPhotoChange={setPersonPhotoUrl}
        onClose={onClose}
        onApplySize={(size) => {
          onApplySize?.(size);
          onClose();
        }}
      />
    );
  }

  const isConnected = Boolean(statusInfo?.ready);
  const statusLabel =
    statusInfo?.status === 'connected' && statusInfo.enabled
      ? isAr ? 'متصل وجاهز للتوليد الحقيقي' : 'Connected & Ready'
      : statusInfo?.status === 'quota_exceeded'
        ? isAr ? 'تم تجاوز حد الاستخدام مؤقتًا' : 'Quota Exceeded'
        : !statusInfo?.enabled
          ? isAr ? 'متوقف مؤقتًا من الإدارة' : 'Paused by Admin'
          : isAr ? 'غير متصل حاليًا' : 'Disconnected';

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-5xl bg-[#0C0B0E] border hairline-gold flex flex-col max-h-[95vh] overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-7 py-4 border-b hairline-ivory flex items-center justify-between gap-3 bg-[#100F14]">
          <div className="flex items-center gap-3 min-w-0">
            <Sparkles className="w-5 h-5 text-[#C9A45C] shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] tracking-[0.2em] uppercase text-[#C9A45C]">
                {isAr ? 'غرفة القياس الافتراضية · SUVARI' : 'SUVARI Virtual Fitting Room'}
              </p>
              <h2 className="font-display text-lg sm:text-2xl text-[#F5F1E8] truncate">
                {isAr ? 'جرّب البدلة عليّ بالذكاء الاصطناعي' : 'AI Virtual Try-On'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex border hairline-ivory text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode('ai')}
                className="px-3 py-1.5 bg-[#C9A45C] text-[#09090B] font-semibold cursor-pointer"
              >
                {isAr ? 'القياس بالذكاء الاصطناعي' : 'AI Try-On'}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('studio3d')}
                className="px-3 py-1.5 text-[#C8C1B3] hover:text-[#F5F1E8] cursor-pointer"
              >
                {isAr ? 'معاينة 3D (بدون AI)' : '3D Preview'}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 border hairline-ivory text-[#C8C1B3] hover:text-[#F5F1E8] cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Controls Column */}
          <div className="lg:col-span-7 space-y-4">
            {/* Mobile Switcher */}
            <div className="flex sm:hidden border hairline-ivory text-[11px]">
              <button type="button" onClick={() => setViewMode('ai')} className="flex-1 py-2 bg-[#C9A45C] text-[#09090B] font-semibold">
                {isAr ? 'القياس بالذكاء الاصطناعي' : 'AI Try-On'}
              </button>
              <button type="button" onClick={() => setViewMode('studio3d')} className="flex-1 py-2 text-[#C8C1B3]">
                {isAr ? 'معاينة 3D' : '3D Preview'}
              </button>
            </div>

            {/* Engine Status Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#121117] border hairline-ivory px-4 py-2.5 text-xs">
              {loadingStatus ? (
                <span className="text-[#8F897E]">{isAr ? 'جاري فحص حالة محرك القياس...' : 'Checking engine status...'}</span>
              ) : (
                <span className={`inline-flex items-center gap-1.5 ${isConnected ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {isConnected ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  <span>{statusLabel}</span>
                </span>
              )}
              {statusInfo && (
                <span className="text-[#C9A45C] font-mono tabular-nums text-[11px]">
                  {isAr
                    ? `المحاولات المتبقية: ${statusInfo.remainingAttempts} / ${statusInfo.attemptLimit}`
                    : `Remaining: ${statusInfo.remainingAttempts} / ${statusInfo.attemptLimit}`}
                </span>
              )}
            </div>

            {/* Honest Provider / Demo Banner */}
            {statusInfo && (
              <div className="bg-[#100F14] border hairline-gold/40 px-4 py-3 text-[11px] text-[#C8C1B3] space-y-1 leading-relaxed">
                <p className="text-[#C9A45C] font-semibold">
                  {isAr ? statusInfo.nameAr : statusInfo.nameEn}
                  {statusInfo.kind === 'demo' && (
                    <span className="ms-2 px-1.5 py-0.5 border border-[#C9A45C]/40 text-[10px] font-normal">
                      {isAr ? 'نسخة عرض تجريبية مؤقتة' : 'Temporary Demo'}
                    </span>
                  )}
                </p>
                <p>{isAr ? statusInfo.limitsNoteAr : statusInfo.limitsNoteEn}</p>
                <p className="text-[#9E978B]">
                  {isAr
                    ? 'تنبيه: الصورة الناتجة معاينة افتراضية فقط ولا تُعد قياسًا دقيقًا للمقاس الفعلي ولا تُستخدم كصورة منتج رسمية.'
                    : 'Preview only: generated image is a visual approximation, not an exact tailoring measurement or official product photo.'}
                </p>
              </div>
            )}

            {/* 1. Suit Selection */}
            <div>
              <label className="block text-[11px] text-[#C9A45C] mb-1.5">
                {isAr ? '1. اختر البدلة من كتالوج SUVARI' : '1. Choose a SUVARI Suit'}
              </label>
              <select
                value={activeProduct.id}
                onChange={(e) => {
                  setActiveProductId(e.target.value);
                  setResultImage(null);
                  setJobId(null);
                }}
                className="w-full bg-[#080709] border hairline-ivory px-3 py-2.5 text-xs text-[#F5F1E8] outline-none focus:border-[#C9A45C]"
              >
                {eligibleProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {isAr ? p.nameAr : p.nameEn}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Color & Size */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] text-[#C9A45C] mb-1.5">
                  {isAr ? '2. اللون' : '2. Color'}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {uniqueColors.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setActiveColorEn(v.colorNameEn)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] border cursor-pointer ${
                        activeColorEn === v.colorNameEn
                          ? 'border-[#C9A45C] bg-[#C9A45C]/15 text-[#F5F1E8]'
                          : 'border-[#F5F1E8]/15 text-[#C8C1B3]'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 border border-white/30" style={{ backgroundColor: v.colorHex }} />
                      <span>{isAr ? v.colorNameAr : v.colorNameEn}</span>
                    </button>
                  ))}
                </div>
              </div>

              {sizesForColor.length > 0 && (
                <div>
                  <label className="block text-[11px] text-[#C9A45C] mb-1.5">
                    {isAr ? '3. المقاس (لإضافته للسلة)' : '3. Size (for cart)'}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {sizesForColor.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          setActiveVariantId(v.id);
                          setPreviewSimEu(null);
                        }}
                        className={`px-2.5 py-1.5 text-[11px] font-mono border cursor-pointer ${
                          activeVariant?.id === v.id
                            ? 'border-[#C9A45C] bg-[#C9A45C]/15 text-[#F5F1E8]'
                            : 'border-[#F5F1E8]/15 text-[#C8C1B3]'
                        }`}
                      >
                        {v.size || (isAr ? 'قياسي' : 'STD')}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Live Height/Weight vs EU Size Fit Comparison */}
            <div className="bg-[#111015] border hairline-ivory p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#C9A45C]">
                  <Ruler className="w-3.5 h-3.5" />
                  {isAr ? 'مقارنة المقاس مع طولك ووزنك' : 'Live Size Fit vs Height & Weight'}
                </span>
                <span className="text-[10px] font-mono text-[#C8C1B3]">
                  {isAr
                    ? `الصدر التقديري: ~${sizeEval.bodyChestCm} سم`
                    : `Est. chest: ~${sizeEval.bodyChestCm} cm`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-[#8F897E] mb-1">
                    {isAr ? 'الطول (سم)' : 'Height (cm)'}
                  </label>
                  <input
                    type="number"
                    min={150}
                    max={215}
                    value={fitHeightCm || ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') {
                        setFitHeightCm(0);
                        return;
                      }
                      const val = Number(raw);
                      if (Number.isFinite(val)) setFitHeightCm(val);
                    }}
                    onBlur={() => setFitHeightCm((prev) => Math.max(150, Math.min(215, prev || 178)))}
                    className="w-full bg-[#080709] border hairline-ivory px-2.5 py-1.5 text-xs font-mono text-[#F5F1E8] outline-none focus:border-[#C9A45C]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#8F897E] mb-1">
                    {isAr ? 'الوزن (كجم)' : 'Weight (kg)'}
                  </label>
                  <input
                    type="number"
                    min={45}
                    max={160}
                    value={fitWeightKg || ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') {
                        setFitWeightKg(0);
                        return;
                      }
                      const val = Number(raw);
                      if (Number.isFinite(val)) setFitWeightKg(val);
                    }}
                    onBlur={() => setFitWeightKg((prev) => Math.max(45, Math.min(160, prev || 78)))}
                    className="w-full bg-[#080709] border hairline-ivory px-2.5 py-1.5 text-xs font-mono text-[#F5F1E8] outline-none focus:border-[#C9A45C]"
                  />
                </div>
              </div>

              {/* Fit Indicator Scale Bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-[#8F897E]">
                  <span>{isAr ? 'ضيق (أصغر)' : 'Tighter'}</span>
                  <span className="text-[#C9A45C]">
                    {isAr ? `مثالي (${sizeEval.recommendedEu})` : `Ideal (${sizeEval.recommendedEu})`}
                  </span>
                  <span>{isAr ? 'واسع (أكبر)' : 'Looser'}</span>
                </div>
                <div className="relative h-2 bg-[#080709] border border-[#F5F1E8]/15 overflow-hidden">
                  <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[24%] bg-emerald-500/25 border-x border-emerald-400/40" />
                  <div
                    className={`absolute top-1/2 -translate-y-1/2 ${
                      isAr ? 'translate-x-1/2' : '-translate-x-1/2'
                    } w-2.5 h-3.5 transition-all duration-300 ${
                      sizeEval.verdict === 'ideal'
                        ? 'bg-emerald-400'
                        : sizeEval.verdict === 'snug' || sizeEval.verdict === 'relaxed'
                          ? 'bg-[#C9A45C]'
                          : sizeEval.verdict === 'too_tight' || sizeEval.verdict === 'too_loose'
                            ? 'bg-amber-400'
                            : 'bg-[#8F897E]'
                    }`}
                    style={{ insetInlineStart: `${sizeEval.widthPercent}%` }}
                  />
                </div>
              </div>

              {/* Tailoring Verdict */}
              <div
                className={`p-2.5 border text-[11px] leading-relaxed space-y-2 ${
                  sizeEval.verdict === 'ideal'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    : sizeEval.verdict === 'snug' || sizeEval.verdict === 'relaxed'
                      ? 'border-[#C9A45C]/40 bg-[#C9A45C]/10 text-[#F5F1E8]'
                      : sizeEval.verdict === 'too_tight' || sizeEval.verdict === 'too_loose'
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-100'
                        : 'border-[#F5F1E8]/15 bg-[#080709] text-[#C8C1B3]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    {isAr ? sizeEval.labelAr : sizeEval.labelEn}
                  </span>
                  {recommendedVariant && recommendedVariant.id !== activeVariant?.id && (
                    <button
                      type="button"
                      onClick={() => setActiveVariantId(recommendedVariant.id)}
                      className="px-2 py-0.5 text-[10px] font-semibold bg-[#C9A45C] text-[#080709] hover:bg-[#d8b872] cursor-pointer transition-colors"
                    >
                      {isAr
                        ? `اعتماد المقاس ${sizeEval.recommendedEu}`
                        : `Apply Size ${sizeEval.recommendedEu}`}
                    </button>
                  )}
                </div>
                <p className="text-[10px] opacity-90">
                  {isAr ? sizeEval.detailAr : sizeEval.detailEn}
                </p>
              </div>

              {/* Visual Side-by-Side Comparison Strip (42 vs 44 vs Recommended) */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[#C9A45C] font-semibold">
                    {isAr
                      ? 'قارن الفرق البصري بين المقاسات مباشرة (0 رصيد AI):'
                      : 'Visual side-by-side comparison (0 AI credits):'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setViewMode('studio3d')}
                    className="text-[#C9A45C] underline underline-offset-2 hover:text-[#DFBF7E] cursor-pointer"
                  >
                    {isAr ? 'افتح المقارنة على صورتك' : 'Open on your photo'}
                  </button>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {compareEuSizes.map((eu) => {
                    const m = computeSuitProportionMetrics(fitHeightCm, fitWeightKg, eu);
                    const matched = sizesForColor.find(
                      (v) => Number.parseInt(String(v.size || '').replace(/[^\d]/g, ''), 10) === eu
                    );
                    const isPicked = eu === activeSim.selectedEu;
                    return (
                      <button
                        key={eu}
                        type="button"
                        onClick={() => {
                          setPreviewSimEu(eu);
                          if (matched) setActiveVariantId(matched.id);
                        }}
                        className={`p-2 border text-center cursor-pointer transition-colors ${
                          isPicked
                            ? 'border-[#C9A45C] bg-[#C9A45C]/15'
                            : 'border-[#F5F1E8]/15 bg-[#080709] hover:border-[#C9A45C]/50'
                        }`}
                      >
                        <div className="relative h-14 flex items-center justify-center overflow-hidden mb-1">
                          <div className="absolute inset-y-1 w-[56%] border border-dashed border-[#C9A45C]/45 pointer-events-none" />
                          <div
                            style={{
                              transform: `scaleX(${m.garmentScaleX}) scaleY(${m.garmentScaleY})`,
                            }}
                            className="h-12 flex items-center justify-center transition-transform duration-300"
                          >
                            <ImageWithFallback
                              src={garmentImageUrl || activeProduct.images[0] || ''}
                              alt={`EU ${eu}`}
                              className="h-12 w-auto object-contain"
                            />
                          </div>
                        </div>
                        <div className="text-[11px] font-mono font-semibold text-[#F5F1E8]">
                          EU {eu}
                        </div>
                        <div
                          className={`text-[9px] ${
                            m.verdict === 'ideal'
                              ? 'text-emerald-300'
                              : m.verdict === 'snug' || m.verdict === 'relaxed'
                                ? 'text-[#C9A45C]'
                                : 'text-amber-300'
                          }`}
                        >
                          {m.deltaCm > 0 ? `+${m.deltaCm}` : m.deltaCm} {isAr ? 'سم' : 'cm'}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-[#C8C1B3]">
                  {isAr
                    ? `المعاينة المحددة: EU ${activeSim.selectedEu} — ${activeSim.shoulderNoteAr}`
                    : `Selected preview: EU ${activeSim.selectedEu} — ${activeSim.shoulderNoteEn}`}
                </p>
              </div>

              <p className="text-[10px] text-[#8F897E] leading-relaxed border-t border-[#F5F1E8]/10 pt-2">
                {isAr
                  ? 'ملاحظة صريحة: صورة TryOnCloud تُظهر شكل البدلة ولونها وقماشها فقط دون تغيير بالمليمتر بين 42 و44. المربعات أعلاه ووضع «معاينة 3D» هي محاكاة مقاسات نسبية فورية توضّح فرق العرض والطول مقابل جسمك بدون تشويه وجهك.'
                  : 'Honest note: TryOnCloud renders style, color, and fabric drape without millimeter size tightness. The visual strip above and 3D Preview simulate exact EU proportions against your body without distorting your face.'}
              </p>
            </div>

            {/* Garment Image Picker */}
            {garmentCandidates.length > 1 && (
              <div>
                <label className="block text-[11px] text-[#C9A45C] mb-1.5">
                  {isAr ? 'صورة البدلة المستخدمة في التجربة' : 'Suit Reference Photo'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {garmentCandidates.map((img, i) => (
                    <button
                      key={`${i}-${img.slice(-10)}`}
                      type="button"
                      onClick={() => setGarmentImageUrl(img)}
                      className={`w-14 h-14 overflow-hidden border cursor-pointer ${
                        garmentImageUrl === img ? 'border-[#C9A45C]' : 'border-[#F5F1E8]/15 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <ImageWithFallback src={img} alt="Garment" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 4. Personal Photo Upload & Guidelines */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="border border-dashed border-[#C9A45C]/60 bg-[#080709] hover:border-[#C9A45C] p-5 flex flex-col items-center justify-center text-center gap-2 cursor-pointer transition-colors"
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handlePersonPhotoSelected(e.target.files?.[0] || null)}
                />
                <Upload className="w-6 h-6 text-[#C9A45C]" />
                <span className="text-xs text-[#F5F1E8]">
                  {personPhotoUrl
                    ? isAr ? 'تغيير الصورة الشخصية' : 'Change Photo'
                    : isAr ? 'ارفع صورتك الشخصية' : 'Upload Your Photo'}
                </span>
                <span className="text-[10px] text-[#8F897E]">
                  {isAr
                    ? `JPG / PNG / WebP · بحد أقصى ${statusInfo?.maxImageSizeMb ?? 5} ميجا`
                    : `JPG / PNG / WebP · Max ${statusInfo?.maxImageSizeMb ?? 5} MB`}
                </span>
              </button>

              <ul className="bg-[#111015] border hairline-ivory p-3.5 text-[11px] text-[#C8C1B3] space-y-1.5 leading-snug">
                <li className="text-[#C9A45C] font-semibold mb-1">
                  {isAr ? 'تعليمات لأفضل نتيجة:' : 'Photo Tips:'}
                </li>
                <li>• {isAr ? 'وقوف أمامي واضح للوجه والصدر والجسم' : 'Front-facing clear torso & face'}</li>
                <li>• {isAr ? 'إضاءة جيدة وخلفية بسيطة' : 'Good lighting & simple background'}</li>
                <li>• {isAr ? 'شخص واحد فقط بدون عوائق أو فلاتر' : 'Single person, no filters'}</li>
              </ul>
            </div>

            {/* 5. Honest Privacy Consent */}
            <label className="flex items-start gap-2.5 bg-[#100F14] border hairline-ivory p-3.5 text-[11px] text-[#C8C1B3] cursor-pointer leading-relaxed">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="accent-[#C9A45C] mt-0.5 shrink-0"
              />
              <span>
                <ShieldCheck className="w-3.5 h-3.5 text-[#C9A45C] inline me-1" />
                {isAr
                  ? `أوافق على استخدام صورتي فقط لتجربة ارتداء البدلة المختارة. ${statusInfo?.retentionNoteAr || 'تُحذف النسخة المؤقتة من خادم SUVARI تلقائيًا أو عند الضغط على زر الحذف، ولا تُستخدم لتدريب أي نماذج.'}`
                  : `I consent to using my photo solely for virtual try-on. ${statusInfo?.retentionNoteEn || 'Temporary copies expire automatically on SUVARI or when deleted.'}`}
              </span>
            </label>

            {errorMsg && (
              <div className="bg-red-950/50 border border-red-500/40 px-4 py-2.5 text-xs text-red-200 leading-relaxed">
                {errorMsg}
              </div>
            )}

            {/* Primary CTA */}
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={submitting || !isConnected || !personPhotoUrl || !consent || (statusInfo?.remainingAttempts ?? 0) <= 0}
                onClick={handleGenerate}
                className="flex-1 min-w-[200px] py-3.5 px-5 bg-[#C9A45C] text-[#09090B] text-xs font-semibold hover:bg-[#DFBF7E] disabled:opacity-45 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                <span>
                  {submitting
                    ? statusInfo?.provider === 'tryoncloud'
                      ? isAr ? 'جاري إنشاء الصورة عبر TryOnCloud (13–20 ثانية)...' : 'Generating via TryOnCloud (~13–20s)...'
                      : isAr ? 'جاري إنشاء الصورة بالذكاء الاصطناعي (20–40 ثانية)...' : 'Generating AI Try-On (~20–40s)...'
                    : isAr ? 'جرّب البدلة عليّ' : 'Try This Suit On'}
                </span>
              </button>

              {(personPhotoUrl || resultImage) && (
                <button
                  type="button"
                  onClick={handleDeleteData}
                  className="px-4 py-3 border border-red-500/40 text-xs text-red-300 hover:bg-red-950/40 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isAr ? 'حذف الصورة' : 'Delete'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Preview Stage Column */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="aspect-[3/4] bg-[#080709] border hairline-gold relative overflow-hidden flex items-center justify-center">
              {resultImage ? (
                <>
                  <img
                    src={resultImage}
                    alt={isAr ? 'نتيجة القياس الافتراضي بالذكاء الاصطناعي' : 'AI virtual try-on preview'}
                    className="w-full h-full object-contain"
                  />
                  <span className="absolute top-3 start-3 bg-black/80 border hairline-gold px-2.5 py-1 text-[10px] text-[#C9A45C]">
                    {isAr ? 'معاينة افتراضية بالذكاء الاصطناعي' : 'AI Virtual Try-On Preview'}
                  </span>
                  {resultDurationMs !== null && (
                    <span className="absolute bottom-3 end-3 bg-black/75 border hairline-ivory px-2 py-0.5 text-[10px] font-mono text-[#C8C1B3]">
                      {(resultDurationMs / 1000).toFixed(1)}s · {resultProvider}
                    </span>
                  )}
                </>
              ) : submitting ? (
                <div className="text-center p-6 space-y-3">
                  <Loader2 className="w-10 h-10 text-[#C9A45C] animate-spin mx-auto" />
                  <p className="text-sm text-[#F5F1E8]">
                    {isAr ? 'جاري تركيب البدلة على صورتك...' : 'Generating your virtual try-on...'}
                  </p>
                  <p className="text-[11px] text-[#8F897E]">
                    {isAr ? 'قد تستغرق المعالجة المجانية من 20 إلى 40 ثانية.' : 'Shared GPU generation usually takes 20–40 seconds.'}
                  </p>
                </div>
              ) : personPhotoUrl ? (
                <>
                  <img src={personPhotoUrl} alt="Uploaded preview" className="w-full h-full object-contain opacity-95" />
                  <span
                    className={`absolute bottom-3 start-3 border px-2.5 py-1 text-[10px] font-semibold ${
                      activeSim.verdict === 'ideal'
                        ? 'border-emerald-400/60 bg-emerald-950/80 text-emerald-200'
                        : activeSim.verdict === 'snug' || activeSim.verdict === 'relaxed'
                          ? 'border-[#C9A45C]/60 bg-[#18140d]/85 text-[#F5F1E8]'
                          : 'border-amber-400/70 bg-amber-950/85 text-amber-100'
                    }`}
                  >
                    EU {activeSim.selectedEu} · {isAr ? activeSim.labelAr : activeSim.labelEn}
                  </span>
                </>
              ) : (
                <div className="relative w-full h-full flex flex-col items-center justify-center p-5 bg-[radial-gradient(circle_at_center,#1d1914_0%,#080709_74%)]">
                  <span
                    className={`absolute top-3 start-3 z-20 border px-2.5 py-1 text-[10px] font-semibold ${
                      activeSim.verdict === 'ideal'
                        ? 'border-emerald-400/60 bg-emerald-950/80 text-emerald-200'
                        : activeSim.verdict === 'snug' || activeSim.verdict === 'relaxed'
                          ? 'border-[#C9A45C]/60 bg-[#18140d]/85 text-[#F5F1E8]'
                          : 'border-amber-400/70 bg-amber-950/85 text-amber-100'
                    }`}
                  >
                    EU {activeSim.selectedEu} · {isAr ? activeSim.labelAr : activeSim.labelEn}
                  </span>

                  <div className="relative w-full flex-1 flex items-center justify-center my-4">
                    {/* Fixed Body Reference Frame */}
                    <div className="pointer-events-none absolute inset-y-[6%] w-[56%] border border-dashed border-[#C9A45C]/60 flex flex-col justify-between items-center py-1">
                      <span className="bg-black/80 px-1.5 py-0.5 text-[9px] font-mono text-[#C9A45C] -mt-4 whitespace-nowrap">
                        {isAr ? `جسمك ~${activeSim.bodyChestCm} سم` : `Body ~${activeSim.bodyChestCm}cm`}
                      </span>
                      <span className="bg-black/80 px-1.5 py-0.5 text-[9px] font-mono text-[#C8C1B3] -mb-4">
                        {isAr ? `المثالي: ${activeSim.recommendedEu}` : `Ideal: ${activeSim.recommendedEu}`}
                      </span>
                    </div>

                    {/* Suit scaled proportionally by selected EU size */}
                    <div
                      style={{
                        transform: `scaleX(${activeSim.garmentScaleX}) scaleY(${activeSim.garmentScaleY})`,
                      }}
                      className="relative w-[72%] h-[82%] flex items-center justify-center transition-transform duration-300 ease-out"
                    >
                      <ImageWithFallback
                        src={garmentImageUrl || activeProduct.images[0] || ''}
                        alt={activeProduct.nameEn}
                        className="max-w-full max-h-full object-contain drop-shadow-[0_20px_35px_rgba(0,0,0,0.85)]"
                      />
                      {activeSim.tensionOpacity > 0 && (
                        <svg
                          viewBox="0 0 100 100"
                          className="absolute inset-0 w-full h-full pointer-events-none"
                          style={{ opacity: activeSim.tensionOpacity }}
                        >
                          <path d="M22 36 Q50 41 78 36" fill="none" stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="2 2" />
                          <path d="M26 50 Q50 56 74 50" fill="none" stroke="#F59E0B" strokeWidth="1.5" strokeDasharray="2 2" />
                          <path d="M28 64 Q50 69 72 64" fill="none" stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="2 2" />
                        </svg>
                      )}
                      {activeSim.looseOpacity > 0 && (
                        <div
                          className="absolute inset-y-[10%] inset-x-[4%] border-x-2 border-amber-400/70 bg-amber-500/10 pointer-events-none"
                          style={{ opacity: activeSim.looseOpacity }}
                        />
                      )}
                    </div>
                  </div>

                  <p className="text-[10px] text-[#8F897E] leading-relaxed text-center">
                    {isAr
                      ? 'اضغط على 42 أو 44 أو 52 أعلاه لرؤية الفرق الفوري — ثم ارفع صورتك للتجربة بالذكاء الاصطناعي.'
                      : 'Click 42 / 44 / 52 above to compare live proportions — then upload your photo for AI try-on.'}
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setViewMode('studio3d')}
              className="w-full py-2 px-3 border hairline-gold/60 bg-[#121117] text-[11px] text-[#C9A45C] hover:bg-[#C9A45C]/15 transition-colors cursor-pointer"
            >
              {isAr
                ? 'افتح محاكاة المقاسات الكاملة على صورتك (42 / 44 / 52 · مجاني)'
                : 'Open Full Live Size Simulator on Your Photo (42 / 44 / 52 · Free)'}
            </button>

            <div className="flex flex-wrap gap-2">
              {resultImage && statusInfo?.allowSavingResults !== false && (
                <button
                  type="button"
                  onClick={handleDownload}
                  className="flex-1 py-2.5 px-3 border hairline-gold text-xs text-[#F5F1E8] hover:bg-[#C9A45C]/15 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تحميل النتيجة' : 'Download'}</span>
                </button>
              )}
              {resultImage && (
                <button
                  type="button"
                  onClick={() => setResultImage(null)}
                  className="py-2.5 px-3 border hairline-ivory text-xs text-[#C8C1B3] hover:text-[#F5F1E8] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إعادة التجربة' : 'Retry'}</span>
                </button>
              )}
              {activeVariant && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeVariant.size) onApplySize?.(activeVariant.size);
                    onAddToCart(activeProduct, activeVariant, 1);
                    onClose();
                  }}
                  className="flex-1 py-2.5 px-4 bg-[#C9A45C] text-[#09090B] text-xs font-semibold hover:bg-[#DFBF7E] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>{isAr ? 'أضف البدلة للسلة' : 'Add Suit to Cart'}</span>
                </button>
              )}
            </div>

            {statusInfo?.kind === 'demo' && (
              <p className="text-[10px] text-[#8F897E] leading-relaxed">
                {isAr ? statusInfo.licenseNoteAr : statusInfo.licenseNoteEn}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
