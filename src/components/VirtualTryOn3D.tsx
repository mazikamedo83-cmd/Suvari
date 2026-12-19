import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Move,
  RotateCcw,
  Ruler,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Language, Product } from '../types/index.ts';

export interface FitRecommendation {
  euSize: string;
  shirtSize: string;
  fitProfileEn: string;
  fitProfileAr: string;
  chestCm: number;
  widthScale: number;
  heightScale: number;
}

export function calculateTailoredFit(heightCm: number, weightKg: number): FitRecommendation {
  const h = Math.max(150, Math.min(210, heightCm || 178));
  const w = Math.max(48, Math.min(150, weightKg || 78));
  const bmi = w / Math.pow(h / 100, 2);

  // Classic European tailoring size estimation blended from chest weight + stature
  const estChest = Math.round(76 + w * 0.34 + (h - 170) * 0.12);
  let eu = 50;
  if (estChest <= 94) eu = 46;
  else if (estChest <= 98) eu = 48;
  else if (estChest <= 102) eu = 50;
  else if (estChest <= 106) eu = 52;
  else if (estChest <= 111) eu = 54;
  else if (estChest <= 116) eu = 56;
  else eu = 58;

  const shirtMap: Record<number, string> = {
    46: 'S',
    48: 'M',
    50: 'L',
    52: 'XL',
    54: 'XL',
    56: 'XXL',
    58: 'XXL',
  };

  let fitProfileEn = 'Tailored Balance';
  let fitProfileAr = 'قصة متوازنة مفصّلة';
  if (bmi < 21.5) {
    fitProfileEn = 'Slim Architectural';
    fitProfileAr = 'قصة سليم انسيابية';
  } else if (bmi < 25.5) {
    fitProfileEn = 'Tailored Classic';
    fitProfileAr = 'قصة كلاسيك متناسقة';
  } else if (bmi < 29) {
    fitProfileEn = 'Structured Regular';
    fitProfileAr = 'قصة ريجيولر مهيكلة';
  } else {
    fitProfileEn = 'Executive Comfort';
    fitProfileAr = 'قصة تنفيذية مريحة';
  }

  return {
    euSize: String(eu),
    shirtSize: shirtMap[eu] || 'L',
    fitProfileEn,
    fitProfileAr,
    chestCm: estChest,
    widthScale: Math.max(0.84, Math.min(1.22, 0.82 + (bmi - 18) * 0.025)),
    heightScale: Math.max(0.88, Math.min(1.14, h / 178)),
  };
}

export interface SizeFitEvaluation {
  recommendedEu: number;
  selectedEu: number | null;
  bodyChestCm: number;
  garmentChestCm: number | null;
  deltaCm: number | null;
  verdict: 'too_tight' | 'snug' | 'ideal' | 'relaxed' | 'too_loose' | 'unknown';
  labelAr: string;
  labelEn: string;
  detailAr: string;
  detailEn: string;
  widthPercent: number; // 0..100 for fit indicator bar (50 = ideal)
}

export function evaluateSizeFit(
  heightCm: number,
  weightKg: number,
  selectedSizeRaw: string
): SizeFitEvaluation {
  const fit = calculateTailoredFit(heightCm, weightKg);
  const recommendedEu = Number.parseInt(fit.euSize, 10) || 50;
  const parsed = Number.parseInt(String(selectedSizeRaw || '').replace(/[^\d]/g, ''), 10);
  if (!Number.isFinite(parsed) || parsed < 38 || parsed > 66) {
    return {
      recommendedEu,
      selectedEu: null,
      bodyChestCm: fit.chestCm,
      garmentChestCm: null,
      deltaCm: null,
      verdict: 'unknown',
      labelAr: `المقاس المقترح لك: ${recommendedEu}`,
      labelEn: `Recommended EU size: ${recommendedEu}`,
      detailAr: `محيط الصدر التقريبي بناءً على طولك ووزنك: ${fit.chestCm} سم.`,
      detailEn: `Estimated chest from height & weight: ${fit.chestCm} cm.`,
      widthPercent: 50,
    };
  }
  const garmentChestCm = parsed * 2;
  const deltaCm = garmentChestCm - fit.chestCm;
  // Map -16..+16 cm to 0..100% (50% = exact fit)
  const widthPercent = Math.max(4, Math.min(96, Math.round(50 + (deltaCm / 16) * 46)));

  if (deltaCm <= -6) {
    return {
      recommendedEu,
      selectedEu: parsed,
      bodyChestCm: fit.chestCm,
      garmentChestCm,
      deltaCm,
      verdict: 'too_tight',
      labelAr: `ضيق جداً (${deltaCm} سم عن جسمك)`,
      labelEn: `Too tight (${deltaCm} cm)`,
      detailAr: `مقاس ${parsed} (صدر ~${garmentChestCm} سم) أصغر بشكل ملحوظ من قياسك (~${fit.chestCm} سم) — سيشد عند الكتف والأزرار. المقترح لك: ${recommendedEu}.`,
      detailEn: `Size ${parsed} (~${garmentChestCm} cm chest) is noticeably tight for ~${fit.chestCm} cm. Recommended: ${recommendedEu}.`,
      widthPercent,
    };
  }
  if (deltaCm <= -2) {
    return {
      recommendedEu,
      selectedEu: parsed,
      bodyChestCm: fit.chestCm,
      garmentChestCm,
      deltaCm,
      verdict: 'snug',
      labelAr: `سليم / مشدود قليلاً (${deltaCm} سم)`,
      labelEn: `Snug slim fit (${deltaCm} cm)`,
      detailAr: `مقاس ${parsed} يعطي إطلالة مشدودة حول الصدر والخصر مقارنة بمقاسك المقترح (${recommendedEu}).`,
      detailEn: `Size ${parsed} fits closer across chest & waist than your recommended ${recommendedEu}.`,
      widthPercent,
    };
  }
  if (deltaCm <= 3) {
    return {
      recommendedEu,
      selectedEu: parsed,
      bodyChestCm: fit.chestCm,
      garmentChestCm,
      deltaCm,
      verdict: 'ideal',
      labelAr: `مقاس مثالي ومطابق (${deltaCm >= 0 ? `+${deltaCm}` : deltaCm} سم)`,
      labelEn: `Ideal tailored fit (${deltaCm >= 0 ? `+${deltaCm}` : deltaCm} cm)`,
      detailAr: `مقاس ${parsed} (صدر ~${garmentChestCm} سم) يناسب توازن كتفك وصدرك (~${fit.chestCm} سم) براحة وأناقة.`,
      detailEn: `Size ${parsed} (~${garmentChestCm} cm) balances shoulder & chest (~${fit.chestCm} cm) cleanly.`,
      widthPercent,
    };
  }
  if (deltaCm <= 7) {
    return {
      recommendedEu,
      selectedEu: parsed,
      bodyChestCm: fit.chestCm,
      garmentChestCm,
      deltaCm,
      verdict: 'relaxed',
      labelAr: `مريح / واسع قليلاً (+${deltaCm} سم)`,
      labelEn: `Relaxed room (+${deltaCm} cm)`,
      detailAr: `مقاس ${parsed} يوفر مساحة حركة إضافية حول الصدر والبطن مقارنة بمقاسك المقترح (${recommendedEu}).`,
      detailEn: `Size ${parsed} offers extra ease around chest & waist vs recommended ${recommendedEu}.`,
      widthPercent,
    };
  }
  return {
    recommendedEu,
    selectedEu: parsed,
    bodyChestCm: fit.chestCm,
    garmentChestCm,
    deltaCm,
    verdict: 'too_loose',
    labelAr: `واسع جداً (+${deltaCm} سم عن جسمك)`,
    labelEn: `Too loose (+${deltaCm} cm)`,
    detailAr: `مقاس ${parsed} (صدر ~${garmentChestCm} سم) أكبر من جسمك (~${fit.chestCm} سم) — قد تبدو الأكتاف والكمّان مترهّلة. المقترح لك: ${recommendedEu}.`,
    detailEn: `Size ${parsed} (~${garmentChestCm} cm) is significantly wider than ~${fit.chestCm} cm. Recommended: ${recommendedEu}.`,
    widthPercent,
  };
}

export const SIMULATOR_EU_SIZES = [42, 44, 46, 48, 50, 52, 54, 56, 58, 60] as const;

export interface SuitProportionMetrics {
  selectedEu: number;
  recommendedEu: number;
  bodyChestCm: number;
  garmentChestCm: number;
  deltaCm: number;
  garmentScaleX: number;
  garmentScaleY: number;
  tensionOpacity: number;
  looseOpacity: number;
  verdict: SizeFitEvaluation['verdict'];
  labelAr: string;
  labelEn: string;
  detailAr: string;
  detailEn: string;
  shoulderNoteAr: string;
  shoulderNoteEn: string;
  widthPercent: number;
}

/**
 * Pure tailoring proportion calculator mapping EU suit size (42..60) against
 * estimated customer chest/stature so the isolated suit cutout scales visually
 * with zero distortion to the customer's face or body photo.
 */
export function computeSuitProportionMetrics(
  heightCm: number,
  weightKg: number,
  selectedEuRaw: number | string
): SuitProportionMetrics {
  const parsed = Number.parseInt(String(selectedEuRaw || '').replace(/[^\d]/g, ''), 10);
  const fit = calculateTailoredFit(heightCm, weightKg);
  const recommendedEu = Number.parseInt(fit.euSize, 10) || 50;
  const selectedEu = Number.isFinite(parsed) && parsed >= 38 && parsed <= 66 ? parsed : recommendedEu;
  const ev = evaluateSizeFit(heightCm, weightKg, String(selectedEu));
  const garmentChestCm = selectedEu * 2;
  const deltaCm = garmentChestCm - fit.chestCm;

  // True chest width ratio clamped cleanly for readable visual comparison
  const rawRatio = garmentChestCm / Math.max(80, fit.chestCm);
  const garmentScaleX = Math.max(0.72, Math.min(1.32, Number(rawRatio.toFixed(3))));
  // Jacket & sleeve length shifts subtly by ~0.8% per EU size step around recommended
  const garmentScaleY = Math.max(
    0.86,
    Math.min(1.14, Number((1 + (selectedEu - recommendedEu) * 0.008).toFixed(3)))
  );

  const tensionOpacity =
    deltaCm < -1 ? Math.max(0.16, Math.min(0.95, (-deltaCm - 1) / 20)) : 0;
  const looseOpacity =
    deltaCm > 3 ? Math.max(0.16, Math.min(0.92, (deltaCm - 3) / 18)) : 0;

  let shoulderNoteAr = 'خط الكتف متطابق مع أبعادك';
  let shoulderNoteEn = 'Shoulder seam aligns cleanly';
  if (deltaCm <= -6) {
    shoulderNoteAr = `أضيق من الكتف بـ ~${Math.round(Math.abs(deltaCm) * 0.35)} سم لكل جانب`;
    shoulderNoteEn = `~${Math.round(Math.abs(deltaCm) * 0.35)} cm tighter per shoulder side`;
  } else if (deltaCm <= -2) {
    shoulderNoteAr = 'مشدود قليلاً عند الصدر والأزرار';
    shoulderNoteEn = 'Close-fitting across chest & button';
  } else if (deltaCm <= 3) {
    shoulderNoteAr = 'توازن مثالي للكتف وطول الكم';
    shoulderNoteEn = 'Balanced shoulder & sleeve length';
  } else if (deltaCm <= 7) {
    shoulderNoteAr = 'مساحة راحة إضافية عند الكتف والصدر';
    shoulderNoteEn = 'Extra ease across chest & shoulders';
  } else {
    shoulderNoteAr = `أعرض من الكتف بـ ~${Math.round(deltaCm * 0.35)} سم لكل جانب`;
    shoulderNoteEn = `~${Math.round(deltaCm * 0.35)} cm wider per shoulder side`;
  }

  return {
    selectedEu,
    recommendedEu,
    bodyChestCm: fit.chestCm,
    garmentChestCm,
    deltaCm,
    garmentScaleX,
    garmentScaleY,
    tensionOpacity: Number(tensionOpacity.toFixed(2)),
    looseOpacity: Number(looseOpacity.toFixed(2)),
    verdict: ev.verdict,
    labelAr: ev.labelAr,
    labelEn: ev.labelEn,
    detailAr: ev.detailAr,
    detailEn: ev.detailEn,
    shoulderNoteAr,
    shoulderNoteEn,
    widthPercent: ev.widthPercent,
  };
}

/**
 * Strips solid black OR solid white studio edges using a border-connected flood fill
 * so dark wool interiors stay opaque when overlaid onto a customer's photo.
 */
async function buildCutoutDataUrl(src: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Image load failed'));
    el.src = src;
  });

  const maxSide = 760;
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(64, Math.round((img.naturalWidth || 600) * scale));
  const h = Math.max(64, Math.round((img.naturalHeight || 600) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;
  ctx.drawImage(img, 0, 0, w, h);

  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    // Sample four corners to detect dark vs bright studio background
    const cornerIndices = [
      0,
      (w - 1) * 4,
      (h - 1) * w * 4,
      ((h - 1) * w + (w - 1)) * 4,
    ];
    let avgLum = 0;
    for (const ci of cornerIndices) {
      avgLum += (d[ci] + d[ci + 1] + d[ci + 2]) / 3;
    }
    avgLum /= cornerIndices.length;

    const isDarkBg = avgLum < 60;
    const isLightBg = avgLum > 205;
    if (!isDarkBg && !isLightBg) return src;

    const total = w * h;
    const visited = new Uint8Array(total);
    const isBg = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const matchesBg = (p: number) => {
      const r = d[p];
      const g = d[p + 1];
      const b = d[p + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (isDarkBg) return maxC < 34;
      return minC > 224 && maxC - minC < 26;
    };

    const tryPush = (idx: number) => {
      if (visited[idx]) return;
      visited[idx] = 1;
      if (matchesBg(idx * 4)) {
        isBg[idx] = 1;
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < w; x++) {
      tryPush(x);
      tryPush((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      tryPush(y * w);
      tryPush(y * w + (w - 1));
    }

    while (head < tail) {
      const curr = queue[head++];
      const x = curr % w;
      const y = (curr - x) / w;
      if (x > 0) tryPush(curr - 1);
      if (x < w - 1) tryPush(curr + 1);
      if (y > 0) tryPush(curr - w);
      if (y < h - 1) tryPush(curr + w);
    }

    // Soften edge alpha slightly for seamless studio composite
    for (let i = 0; i < total; i++) {
      if (isBg[i]) {
        d[i * 4 + 3] = 0;
      } else {
        const x = i % w;
        const y = (i - x) / w;
        const touchesBg =
          (x > 0 && isBg[i - 1]) ||
          (x < w - 1 && isBg[i + 1]) ||
          (y > 0 && isBg[i - w]) ||
          (y < h - 1 && isBg[i + w]);
        if (touchesBg) {
          d[i * 4 + 3] = 185;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return src;
  }
}

interface VirtualTryOn3DProps {
  product: Product;
  lang: Language;
  heightCm: number;
  weightKg: number;
  initialSelectedSize?: string;
  garmentImageUrl?: string;
  userPhotoUrl: string | null;
  onUserPhotoChange: (url: string | null) => void;
  onClose: () => void;
  onApplySize: (size: string) => void;
}

export const VirtualTryOn3D: React.FC<VirtualTryOn3DProps> = ({
  product,
  lang,
  heightCm,
  weightKg,
  initialSelectedSize,
  garmentImageUrl,
  userPhotoUrl,
  onUserPhotoChange,
  onClose,
  onApplySize,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const [localHeightCm, setLocalHeightCm] = useState(heightCm || 178);
  const [localWeightKg, setLocalWeightKg] = useState(weightKg || 78);

  const fit = useMemo(
    () => calculateTailoredFit(localHeightCm, localWeightKg),
    [localHeightCm, localWeightKg]
  );

  const [selectedEu, setSelectedEu] = useState<number>(() => {
    const parsed = Number.parseInt(String(initialSelectedSize || '').replace(/[^\d]/g, ''), 10);
    if (Number.isFinite(parsed) && parsed >= 38 && parsed <= 66) return parsed;
    return Number.parseInt(calculateTailoredFit(heightCm || 178, weightKg || 78).euSize, 10) || 52;
  });

  const sim = useMemo(
    () => computeSuitProportionMetrics(localHeightCm, localWeightKg, selectedEu),
    [localHeightCm, localWeightKg, selectedEu]
  );

  const compareSizes = useMemo(() => {
    const set = new Set<number>([42, 44, sim.recommendedEu, sim.selectedEu]);
    const sorted = Array.from(set).sort((a, b) => a - b);
    return sorted.slice(0, 4);
  }, [sim.recommendedEu, sim.selectedEu]);

  const baseGarmentSrc = garmentImageUrl || product.tryOnGarmentImageUrl || product.images[0] || '';
  const [cutoutUrl, setCutoutUrl] = useState<string>(baseGarmentSrc);
  const [useCutout, setUseCutout] = useState(true);
  const [showGuides, setShowGuides] = useState(true);

  // Interactive 3D mirror tilt angles (degrees)
  const [rotY, setRotY] = useState(0);
  const [rotX, setRotX] = useState(0);
  const [zoom, setZoom] = useState(1);

  // Garment placement over customer's photo
  const [garmentScale, setGarmentScale] = useState(0.7);
  const [garmentX, setGarmentX] = useState(0);
  const [garmentY, setGarmentY] = useState(10);
  const [garmentTilt, setGarmentTilt] = useState(0);
  const [garmentOpacity, setGarmentOpacity] = useState(0.95);

  // Drag mode: move garment on photo OR orbit 3D view
  const [dragMode, setDragMode] = useState<'garment' | 'orbit'>(userPhotoUrl ? 'garment' : 'orbit');
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origValX: number;
    origValY: number;
  }>({ active: false, startX: 0, startY: 0, origValX: 0, origValY: 0 });

  useEffect(() => {
    setDragMode(userPhotoUrl ? 'garment' : 'orbit');
  }, [userPhotoUrl]);

  useEffect(() => {
    let active = true;
    if (!baseGarmentSrc) return;
    setCutoutUrl(baseGarmentSrc);
    buildCutoutDataUrl(baseGarmentSrc).then((processed) => {
      if (active) setCutoutUrl(processed);
    });
    return () => {
      active = false;
    };
  }, [baseGarmentSrc]);

  const handlePhotoUpload = (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return;
    if (file.size > 8 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUserPhotoChange(reader.result);
        setGarmentScale(Math.max(0.5, Math.min(0.95, 0.64 * fit.widthScale)));
        setGarmentX(0);
        setGarmentY(10);
        setGarmentTilt(0);
        setRotX(0);
        setRotY(0);
      }
    };
    reader.readAsDataURL(file);
  };

  const resetView = () => {
    setRotX(0);
    setRotY(0);
    setZoom(1);
    setGarmentScale(Math.max(0.5, Math.min(0.95, 0.66 * fit.widthScale)));
    setGarmentX(0);
    setGarmentY(10);
    setGarmentTilt(0);
    setGarmentOpacity(0.95);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origValX: dragMode === 'orbit' ? rotY : garmentX,
      origValY: dragMode === 'orbit' ? rotX : garmentY,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    if (dragMode === 'orbit') {
      setRotY(Math.max(-34, Math.min(34, dragStateRef.current.origValX + dx * 0.22)));
      setRotX(Math.max(-22, Math.min(22, dragStateRef.current.origValY - dy * 0.16)));
    } else {
      const rect = stageRef.current?.getBoundingClientRect();
      const pxScaleX = rect ? 100 / Math.max(200, rect.width) : 0.2;
      const pxScaleY = rect ? 100 / Math.max(200, rect.height) : 0.2;
      setGarmentX(Math.max(-40, Math.min(40, dragStateRef.current.origValX + dx * pxScaleX)));
      setGarmentY(Math.max(-35, Math.min(45, dragStateRef.current.origValY + dy * pxScaleY)));
    }
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
  };

  const displayedGarment = useCutout ? cutoutUrl : baseGarmentSrc;
  const sheenX = 50 + rotY * 1.4;
  const sheenY = 38 - rotX * 1.2;
  const isAr = lang === 'ar';
  const verdictBadgeColor =
    sim.verdict === 'ideal'
      ? 'border-emerald-400/60 bg-emerald-950/75 text-emerald-200'
      : sim.verdict === 'snug' || sim.verdict === 'relaxed'
        ? 'border-[#C9A45C]/60 bg-[#1a150b]/85 text-[#F5F1E8]'
        : 'border-amber-400/70 bg-amber-950/80 text-amber-100';

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 md:p-6 overflow-y-auto">
      <div className="w-full max-w-6xl bg-[#0A090C] border hairline-gold shadow-2xl grid grid-cols-1 lg:grid-cols-12 overflow-hidden max-h-[94vh]">
        {/* Interactive 3D Fitting Stage */}
        <div className="lg:col-span-7 relative bg-[radial-gradient(ellipse_at_top,#241d12_0%,#09080A_65%,#050405_100%)] flex flex-col justify-between p-4 md:p-6 min-h-[420px] lg:min-h-[600px]">
          <div className="flex items-center justify-between gap-2 z-20">
            <div>
              <p className="text-[10px] tracking-[0.26em] uppercase text-[#C9A45C]">
                {lang === 'ar' ? 'غرفة القياس ثلاثية الأبعاد' : 'SUVARI 3D Fitting Room'}
              </p>
              <h2 className="font-display text-xl md:text-2xl text-[#F5F1E8]">
                {lang === 'ar' ? product.nameAr : product.nameEn}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {userPhotoUrl && (
                <button
                  type="button"
                  onClick={() => setDragMode((m) => (m === 'garment' ? 'orbit' : 'garment'))}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] border cursor-pointer ${
                    dragMode === 'garment'
                      ? 'border-[#C9A45C] bg-[#C9A45C] text-[#060505] font-semibold'
                      : 'hairline-gold text-[#C9A45C]'
                  }`}
                >
                  <Move className="w-3.5 h-3.5" />
                  <span>
                    {dragMode === 'garment'
                      ? lang === 'ar' ? 'تحريك البدلة' : 'Move Suit'
                      : lang === 'ar' ? 'تدوير 3D' : 'Orbit 3D'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={resetView}
                className="p-2 border hairline-ivory text-[#C8C1B3] hover:border-[#C9A45C] hover:text-[#C9A45C] cursor-pointer"
                aria-label="Reset view"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 3D Perspective Mirror */}
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ perspective: '1200px' }}
            className="relative flex-1 flex items-center justify-center my-4 select-none touch-none cursor-grab active:cursor-grabbing overflow-hidden"
          >
            <div
              style={{
                transform: `scale(${zoom}) rotateY(${rotY}deg) rotateX(${rotX}deg)`,
                transformStyle: 'preserve-3d',
                transition: dragStateRef.current.active ? 'none' : 'transform 180ms ease-out',
              }}
              className="relative w-full max-w-[440px] aspect-[3/4] border hairline-gold/80 bg-[#0D0C0F] shadow-[0_35px_90px_rgba(0,0,0,0.85)] overflow-hidden"
            >
              {/* Dynamic Atelier Studio Rim Light Sheen */}
              <div
                className="pointer-events-none absolute inset-0 z-20"
                style={{
                  background: `radial-gradient(circle at ${sheenX}% ${sheenY}%, rgba(223,191,126,0.16) 0%, transparent 56%)`,
                }}
              />

              {userPhotoUrl ? (
                <>
                  {/* Customer Photo Base Layer — NEVER distorted */}
                  <img
                    src={userPhotoUrl}
                    alt={isAr ? 'صورتك للمعاينة' : 'Your fitting photo'}
                    className="w-full h-full object-cover object-top pointer-events-none"
                  />
                  {/* Subtle studio vignette */}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/20" />
                  {/* Fixed Body Shoulder/Chest Reference Frame */}
                  {showGuides && (
                    <div
                      style={{
                        transform: `translate(-50%, -50%) translate3d(${garmentX}%, ${garmentY}%, 28px) scale(${garmentScale})`,
                      }}
                      className="pointer-events-none absolute top-1/2 left-1/2 w-[58%] aspect-[3/4] border border-dashed border-[#C9A45C]/70 rounded-sm transition-transform duration-300"
                    >
                      <span className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap bg-black/80 px-1.5 py-0.5 text-[9px] font-mono text-[#C9A45C]">
                        {isAr ? `جسمك ~${sim.bodyChestCm} سم` : `Body ~${sim.bodyChestCm}cm`}
                      </span>
                    </div>
                  )}
                  {/* Floating Alpha-Keyed Product Garment Layer scaled by EU Size */}
                  <div
                    style={{
                      transform: `translate(-50%, -50%) translate3d(${garmentX}%, ${garmentY}%, 36px) scale(${garmentScale * sim.garmentScaleX}, ${garmentScale * sim.garmentScaleY}) rotate(${garmentTilt}deg)`,
                      opacity: garmentOpacity,
                    }}
                    className="absolute top-1/2 left-1/2 w-[92%] max-w-none pointer-events-none transition-transform duration-300 ease-out"
                  >
                    <img
                      src={displayedGarment}
                      alt={product.nameEn}
                      className="w-full object-contain drop-shadow-[0_18px_36px_rgba(0,0,0,0.75)]"
                    />
                    {/* Tight tension button-pull cues */}
                    {showGuides && sim.tensionOpacity > 0 && (
                      <svg
                        viewBox="0 0 100 100"
                        className="absolute inset-0 w-full h-full pointer-events-none"
                        style={{ opacity: sim.tensionOpacity }}
                      >
                        <path d="M24 38 Q50 42 76 38" fill="none" stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="2 2" />
                        <path d="M28 52 Q50 56 72 52" fill="none" stroke="#F59E0B" strokeWidth="1.4" strokeDasharray="2 2" />
                        <path d="M30 66 Q50 70 70 66" fill="none" stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="2 2" />
                      </svg>
                    )}
                    {/* Loose overhang cue */}
                    {showGuides && sim.looseOpacity > 0 && (
                      <div
                        className="absolute inset-y-[12%] inset-x-[6%] border-x-2 border-amber-400/70 bg-amber-500/10 pointer-events-none"
                        style={{ opacity: sim.looseOpacity }}
                      />
                    )}
                  </div>
                  {/* Floating live verdict badge */}
                  <div className={`absolute top-3 start-3 z-30 border px-2.5 py-1 text-[10px] font-semibold ${verdictBadgeColor}`}>
                    EU {sim.selectedEu} · {isAr ? sim.labelAr : sim.labelEn}
                  </div>
                </>
              ) : (
                <div className="relative w-full h-full flex flex-col items-center justify-center p-6 bg-[radial-gradient(circle_at_center,#1d1914_0%,#0a090c_72%)]">
                  {/* Live verdict badge */}
                  <div className={`absolute top-3 start-3 z-30 border px-2.5 py-1 text-[10px] font-semibold ${verdictBadgeColor}`}>
                    EU {sim.selectedEu} · {isAr ? sim.labelAr : sim.labelEn}
                  </div>

                  {/* Fixed Tailoring Body Reference Frame */}
                  <div className="relative w-full h-[76%] flex items-center justify-center">
                    {showGuides && (
                      <div
                        className="pointer-events-none absolute inset-y-[6%] w-[58%] border border-dashed border-[#C9A45C]/65 flex flex-col justify-between items-center py-1"
                        style={{ transform: `scaleX(${Math.max(0.92, Math.min(1.08, fit.widthScale))})` }}
                      >
                        <span className="bg-black/80 px-2 py-0.5 text-[9px] font-mono text-[#C9A45C] -mt-4 whitespace-nowrap">
                          {isAr ? `مقاس جسمك: ~${sim.bodyChestCm} سم` : `Your body: ~${sim.bodyChestCm} cm`}
                        </span>
                        <div className="w-full border-t border-dotted border-[#C9A45C]/40" />
                        <span className="bg-black/80 px-1.5 py-0.5 text-[9px] font-mono text-[#C8C1B3] -mb-4">
                          {isAr ? `المثالي: EU ${sim.recommendedEu}` : `Ideal: EU ${sim.recommendedEu}`}
                        </span>
                      </div>
                    )}

                    {/* Suit Cutout Scaled Proportionally by Selected EU Size */}
                    <div
                      style={{
                        transform: `translate3d(0, 0, 42px) scaleX(${sim.garmentScaleX}) scaleY(${sim.garmentScaleY})`,
                      }}
                      className="relative w-[78%] h-full flex items-center justify-center transition-transform duration-300 ease-out"
                    >
                      <img
                        src={displayedGarment}
                        alt={product.nameEn}
                        className="max-w-full max-h-full object-contain drop-shadow-[0_24px_45px_rgba(0,0,0,0.9)] pointer-events-none"
                      />
                      {showGuides && sim.tensionOpacity > 0 && (
                        <svg
                          viewBox="0 0 100 100"
                          className="absolute inset-0 w-full h-full pointer-events-none"
                          style={{ opacity: sim.tensionOpacity }}
                        >
                          <path d="M22 36 Q50 41 78 36" fill="none" stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="2 2" />
                          <path d="M26 50 Q50 56 74 50" fill="none" stroke="#F59E0B" strokeWidth="1.5" strokeDasharray="2 2" />
                          <path d="M28 64 Q50 69 72 64" fill="none" stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="2 2" />
                        </svg>
                      )}
                      {showGuides && sim.looseOpacity > 0 && (
                        <div
                          className="absolute inset-y-[10%] inset-x-[4%] border-x-2 border-amber-400/70 bg-amber-500/10 pointer-events-none"
                          style={{ opacity: sim.looseOpacity }}
                        />
                      )}
                    </div>
                  </div>
                  <div className="w-44 h-3 rounded-full bg-black/75 blur-md mt-2" />
                  <p className="mt-3 text-[10px] tracking-[0.12em] text-[#C9A45C]/90 text-center">
                    {isAr
                      ? `صدر البدلة ~${sim.garmentChestCm} سم مقابل جسمك ~${sim.bodyChestCm} سم · ${sim.shoulderNoteAr}`
                      : `Suit ~${sim.garmentChestCm} cm vs body ~${sim.bodyChestCm} cm · ${sim.shoulderNoteEn}`}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Side-by-Side Quick Visual Compare Strip */}
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 z-20 pt-1">
            {compareSizes.map((eu) => {
              const m = computeSuitProportionMetrics(localHeightCm, localWeightKg, eu);
              const isSelected = eu === sim.selectedEu;
              return (
                <button
                  key={eu}
                  type="button"
                  onClick={() => setSelectedEu(eu)}
                  className={`p-2 border text-center cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-[#C9A45C] bg-[#C9A45C]/15'
                      : 'border-[#F5F1E8]/15 bg-[#0A090C]/90 hover:border-[#C9A45C]/50'
                  }`}
                >
                  <div className="relative h-14 flex items-center justify-center overflow-hidden mb-1">
                    <div className="absolute inset-y-1 w-[56%] border border-dashed border-[#C9A45C]/45 pointer-events-none" />
                    <img
                      src={displayedGarment}
                      alt={`EU ${eu}`}
                      style={{
                        transform: `scaleX(${m.garmentScaleX}) scaleY(${m.garmentScaleY})`,
                      }}
                      className="h-12 w-auto object-contain transition-transform duration-300"
                    />
                  </div>
                  <div className="text-[11px] font-mono font-semibold text-[#F5F1E8]">
                    EU {eu}
                  </div>
                  <div
                    className={`text-[9px] truncate ${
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

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#8F897E] z-20 mt-2">
            <span>
              {isAr
                ? 'محاكاة مقاسات نسبية فورية (لا تستهلك رصيد AI) · وجّه المؤشر بين 42 و44 و52 لملاحظة الفرق'
                : 'Instant proportional size simulator (0 AI credits) · Switch 42 / 44 / 52 to compare'}
            </span>
            <span className="font-mono text-[#C9A45C]">
              {localHeightCm}cm · {localWeightKg}kg
            </span>
          </div>
        </div>

        {/* Right Controls Panel */}
        <div className="lg:col-span-5 bg-[#0F0E12] border-t lg:border-t-0 lg:border-s hairline-ivory p-5 md:p-6 flex flex-col justify-between gap-4 overflow-y-auto">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] tracking-[0.2em] uppercase text-[#C9A45C] mb-1">
                  {isAr ? 'المعاينة والمقارنة حسب مقاسك' : 'Live Size Comparison'}
                </p>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="font-display text-3xl text-[#F5F1E8] tabular-nums">
                    EU {sim.selectedEu}
                  </span>
                  <span className={`text-[11px] font-semibold ${
                    sim.verdict === 'ideal'
                      ? 'text-emerald-300'
                      : sim.verdict === 'snug' || sim.verdict === 'relaxed'
                        ? 'text-[#C9A45C]'
                        : 'text-amber-300'
                  }`}>
                    {isAr ? sim.labelAr : sim.labelEn}
                  </span>
                </div>
                <p className="text-[11px] text-[#8F897E] mt-1">
                  {isAr
                    ? `صدرك: ~${sim.bodyChestCm} سم · صدر البدلة: ~${sim.garmentChestCm} سم · المقترح: EU ${sim.recommendedEu}`
                    : `Body: ~${sim.bodyChestCm} cm · Suit: ~${sim.garmentChestCm} cm · Ideal: EU ${sim.recommendedEu}`}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 border hairline-ivory text-[#8F897E] hover:text-[#F5F1E8] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live Height & Weight Inputs */}
            <div className="grid grid-cols-2 gap-2.5 bg-[#09080B] border hairline-ivory p-3">
              <div>
                <label className="block text-[10px] text-[#8F897E] mb-1">
                  {isAr ? 'الطول (سم)' : 'Height (cm)'}
                </label>
                <input
                  type="number"
                  min={150}
                  max={215}
                  value={localHeightCm || ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '') {
                      setLocalHeightCm(0);
                      return;
                    }
                    const v = Number(raw);
                    if (Number.isFinite(v)) setLocalHeightCm(v);
                  }}
                  onBlur={() => setLocalHeightCm((p) => Math.max(150, Math.min(215, p || 178)))}
                  className="w-full bg-[#121117] border hairline-ivory px-2.5 py-1.5 text-xs font-mono text-[#F5F1E8] outline-none focus:border-[#C9A45C]"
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
                  value={localWeightKg || ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '') {
                      setLocalWeightKg(0);
                      return;
                    }
                    const v = Number(raw);
                    if (Number.isFinite(v)) setLocalWeightKg(v);
                  }}
                  onBlur={() => setLocalWeightKg((p) => Math.max(45, Math.min(160, p || 78)))}
                  className="w-full bg-[#121117] border hairline-ivory px-2.5 py-1.5 text-xs font-mono text-[#F5F1E8] outline-none focus:border-[#C9A45C]"
                />
              </div>
            </div>

            {/* Interactive EU Size Selector (42..60) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-[#C9A45C] font-semibold">
                  {isAr ? 'جرّب تغيير المقاس وشاهد الفرق فوراً:' : 'Switch EU size to see live difference:'}
                </span>
                <label className="inline-flex items-center gap-1.5 text-[#C8C1B3] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showGuides}
                    onChange={(e) => setShowGuides(e.target.checked)}
                    className="accent-[#C9A45C]"
                  />
                  <span>{isAr ? 'إظهار حدود القياس' : 'Fit Guides'}</span>
                </label>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {SIMULATOR_EU_SIZES.map((eu) => {
                  const isIdeal = eu === sim.recommendedEu;
                  const isActive = eu === sim.selectedEu;
                  return (
                    <button
                      key={eu}
                      type="button"
                      onClick={() => setSelectedEu(eu)}
                      className={`py-1.5 text-xs font-mono border cursor-pointer relative transition-colors ${
                        isActive
                          ? 'border-[#C9A45C] bg-[#C9A45C] text-[#060505] font-bold'
                          : isIdeal
                            ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-200 hover:border-emerald-300'
                            : 'border-[#F5F1E8]/15 bg-[#09080B] text-[#C8C1B3] hover:border-[#C9A45C]/50'
                      }`}
                    >
                      {eu}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-[#9E978B] leading-relaxed">
                {isAr ? sim.detailAr : sim.detailEn}
              </p>
            </div>

            {/* Customer Photo Upload */}
            <div className="border hairline-gold bg-[#09080B] p-4 space-y-3">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-[#F5F1E8]">
                  <Camera className="w-4 h-4 text-[#C9A45C]" />
                  <span>
                    {lang === 'ar' ? 'جرب البدلة على صورتك' : 'Try on your own photo'}
                  </span>
                </div>
                {userPhotoUrl && (
                  <button
                    type="button"
                    onClick={() => onUserPhotoChange(null)}
                    className="inline-flex items-center gap-1 text-[11px] text-red-300 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{lang === 'ar' ? 'إزالة' : 'Remove'}</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full py-2.5 border hairline-gold text-xs tracking-[0.14em] uppercase text-[#C9A45C] hover:bg-[#C9A45C] hover:text-[#060505] transition-colors cursor-pointer"
              >
                {userPhotoUrl
                  ? lang === 'ar' ? 'تغيير الصورة' : 'Change Photo'
                  : lang === 'ar' ? 'ارفع صورتك الشخصية' : 'Upload Your Photo'}
              </button>
              <p className="flex items-center gap-1.5 text-[10px] text-[#8F897E]">
                <Shield className="w-3 h-3 text-[#C9A45C] shrink-0" />
                <span>
                  {lang === 'ar'
                    ? 'صورتك تبقى على جهازك فقط للمعاينة ولا تُرفع لأي خادم.'
                    : 'Private preview — your photo stays strictly on your device.'}
                </span>
              </p>
            </div>

            {/* Sliders */}
            <div className="space-y-3.5 text-xs">
              <div className="flex items-center justify-between text-[#C9A45C] border-b hairline-ivory pb-2">
                <span className="inline-flex items-center gap-1.5 uppercase tracking-[0.14em] text-[10px]">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  {lang === 'ar' ? 'ضبط المنظور والمقاس' : 'Fit & 3D Controls'}
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#C8C1B3] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useCutout}
                    onChange={(e) => setUseCutout(e.target.checked)}
                    className="accent-[#C9A45C]"
                  />
                  <span>{lang === 'ar' ? 'عزل الخلفية' : 'Cutout'}</span>
                </label>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-[#C8C1B3] mb-1">
                  <span>{lang === 'ar' ? 'تدوير 3D أفقي' : '3D Angle (Horizontal)'}</span>
                  <span className="font-mono">{Math.round(rotY)}°</span>
                </div>
                <input
                  type="range"
                  min={-34}
                  max={34}
                  value={rotY}
                  onChange={(e) => setRotY(Number(e.target.value))}
                  className="w-full accent-[#C9A45C]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-[#C8C1B3] mb-1">
                  <span>{lang === 'ar' ? 'التقريب (Zoom)' : 'Mirror Zoom'}</span>
                  <span className="font-mono">{Math.round(zoom * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.85}
                  max={1.35}
                  step={0.01}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-[#C9A45C]"
                />
              </div>

              {userPhotoUrl && (
                <>
                  <div>
                    <div className="flex justify-between text-[11px] text-[#C8C1B3] mb-1">
                      <span>{lang === 'ar' ? 'حجم القطعة' : 'Garment Scale'}</span>
                      <span className="font-mono">{Math.round(garmentScale * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={1.2}
                      step={0.01}
                      value={garmentScale}
                      onChange={(e) => setGarmentScale(Number(e.target.value))}
                      className="w-full accent-[#C9A45C]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-[11px] text-[#C8C1B3] mb-1">
                        <span>{lang === 'ar' ? 'ميلان' : 'Tilt'}</span>
                        <span className="font-mono">{garmentTilt}°</span>
                      </div>
                      <input
                        type="range"
                        min={-25}
                        max={25}
                        value={garmentTilt}
                        onChange={(e) => setGarmentTilt(Number(e.target.value))}
                        className="w-full accent-[#C9A45C]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-[#C8C1B3] mb-1">
                        <span>{lang === 'ar' ? 'الوضوح' : 'Opacity'}</span>
                        <span className="font-mono">{Math.round(garmentOpacity * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.45}
                        max={1}
                        step={0.01}
                        value={garmentOpacity}
                        onChange={(e) => setGarmentOpacity(Number(e.target.value))}
                        className="w-full accent-[#C9A45C]"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="space-y-2.5 pt-4 border-t hairline-ivory">
            <button
              type="button"
              onClick={() => {
                onApplySize(fit.euSize);
                onClose();
              }}
              className="w-full py-3.5 bg-[#C9A45C] text-[#060505] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#DFBF7E] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Ruler className="w-4 h-4" />
              <span>
                {lang === 'ar'
                  ? `اعتماد المقاس المقترح (EU ${fit.euSize})`
                  : `Apply Recommended Size (EU ${fit.euSize})`}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 text-xs text-[#8F897E] hover:text-[#F5F1E8] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C9A45C]" />
              <span>{lang === 'ar' ? 'العودة لتفاصيل القطعة' : 'Back to Product Details'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
