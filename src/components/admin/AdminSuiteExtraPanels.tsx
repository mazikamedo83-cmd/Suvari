import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Gift,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Category,
  Language,
  OccasionCollection,
  OrderStatus,
  PlatformOrderRecord,
  Product,
  Promotion,
  SizeChart,
  StockMovementType,
  TryOnSettings,
  WarehouseLocation,
} from '../../types/index.ts';
import { formatEgp } from '../../i18n/translations.ts';
import {
  adjustInventory,
  applyOrderRewardProgress,
  buildRewardMessageTemplates,
  buildWhatsAppUrl,
  CommerceState,
  getVariantAvailability,
  pushAudit,
} from '../../lib/suvariCommerceStore.ts';
import { slugifyTrialText, STUDIO_IMAGE_OPTIONS } from '../../lib/trialCatalogStore.ts';
import { ImageWithFallback } from '../ImageWithFallback.tsx';

interface SharedPanelProps {
  lang: Language;
  actor: string;
  products: Product[];
  categories: Category[];
  promotions: Promotion[];
  commerceState: CommerceState;
  onUpdateCommerce: (next: CommerceState, msg: string) => void;
  onAddPromo: (promo: Promotion) => void;
}

/* =========================================================================
 * 1. OCCASIONS MANAGER
 * ========================================================================= */
export const OccasionsPanel: React.FC<SharedPanelProps> = ({
  lang,
  actor,
  products,
  commerceState,
  onUpdateCommerce,
}) => {
  const isAr = lang === 'ar';
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [descAr, setDescAr] = useState('');
  const [descEn, setDescEn] = useState('');
  const [coverUrl, setCoverUrl] = useState(STUDIO_IMAGE_OPTIONS[0].url);
  const [selectedOccId, setSelectedOccId] = useState<string>(commerceState.occasions[0]?.id || '');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameAr.trim() && !nameEn.trim()) return;
    const slug = slugifyTrialText(nameEn || nameAr);
    const created: OccasionCollection = {
      id: `occ-${Date.now()}`,
      slug,
      nameAr: nameAr.trim() || nameEn.trim(),
      nameEn: nameEn.trim() || nameAr.trim(),
      descriptionAr: descAr.trim(),
      descriptionEn: descEn.trim(),
      coverImageUrl: coverUrl,
      productIds: [],
      sortOrder: commerceState.occasions.length + 1,
      active: true,
      featured: true,
      updatedAt: Date.now(),
    };
    const next = pushAudit(
      { ...commerceState, occasions: [...commerceState.occasions, created] },
      actor,
      'occasion.created',
      'occasion',
      created.id,
      `Created occasion ${created.nameEn}`
    );
    onUpdateCommerce(next, isAr ? 'تم إنشاء المناسبة بنجاح' : 'Occasion created');
    setNameAr('');
    setNameEn('');
    setDescAr('');
    setDescEn('');
    setSelectedOccId(created.id);
  };

  const toggleProductInOccasion = (occId: string, productId: string) => {
    const nextOccs = commerceState.occasions.map((o) => {
      if (o.id !== occId) return o;
      const has = o.productIds.includes(productId);
      return {
        ...o,
        productIds: has ? o.productIds.filter((id) => id !== productId) : [...o.productIds, productId],
        updatedAt: Date.now(),
      };
    });
    onUpdateCommerce(
      { ...commerceState, occasions: nextOccs },
      isAr ? 'تم تحديث منتجات المناسبة' : 'Updated occasion products'
    );
  };

  const toggleOccField = (occId: string, field: 'active' | 'featured') => {
    const nextOccs = commerceState.occasions.map((o) =>
      o.id === occId ? { ...o, [field]: !o[field], updatedAt: Date.now() } : o
    );
    onUpdateCommerce({ ...commerceState, occasions: nextOccs }, isAr ? 'تم تحديث الحالة' : 'Occasion updated');
  };

  const deleteOccasion = (occId: string) => {
    const nextOccs = commerceState.occasions.filter((o) => o.id !== occId);
    onUpdateCommerce(
      pushAudit({ ...commerceState, occasions: nextOccs }, actor, 'occasion.deleted', 'occasion', occId, `Deleted occasion ${occId}`),
      isAr ? 'تم حذف المناسبة' : 'Occasion deleted'
    );
  };

  const activeOcc = commerceState.occasions.find((o) => o.id === selectedOccId) || commerceState.occasions[0];

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="bg-[#0F0E12] border hairline-gold p-5 space-y-3">
        <h2 className="font-display text-xl text-[#F5F1E8]">
          {isAr ? 'إضافة مجموعة مناسبات جديدة' : 'Create Occasion Collection'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input value={nameAr} onChange={(e) => setNameAr(e.target.value)} placeholder={isAr ? 'الاسم بالعربي' : 'Arabic Name'} className="bg-[#070607] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8] outline-none" />
          <input value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder={isAr ? 'الاسم بالإنجليزي' : 'English Name'} className="bg-[#070607] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8] outline-none" />
          <select value={coverUrl} onChange={(e) => setCoverUrl(e.target.value)} className="bg-[#070607] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8] outline-none">
            {STUDIO_IMAGE_OPTIONS.map((img) => (
              <option key={img.url} value={img.url}>{img.label}</option>
            ))}
          </select>
          <input value={descAr} onChange={(e) => setDescAr(e.target.value)} placeholder={isAr ? 'وصف مختصر بالعربي' : 'Arabic Description'} className="bg-[#070607] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8] outline-none" />
          <input value={descEn} onChange={(e) => setDescEn(e.target.value)} placeholder={isAr ? 'وصف مختصر بالإنجليزي' : 'English Description'} className="bg-[#070607] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8] outline-none" />
          <button type="submit" className="bg-[#C9A45C] text-[#060505] text-xs font-semibold py-2 inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'إضافة مناسبة' : 'Add Occasion'}</span>
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {commerceState.occasions.map((o) => (
          <div key={o.id} className={`bg-[#0F0E12] border ${activeOcc?.id === o.id ? 'border-[#C9A45C]' : 'hairline-ivory'} overflow-hidden flex flex-col`}>
            <div className="aspect-[16/9] bg-[#080709] relative">
              <ImageWithFallback src={o.coverImageUrl} alt={o.nameEn} className="w-full h-full object-cover object-top" />
              <span className="absolute top-2 end-2 bg-black/75 border hairline-gold px-2 py-0.5 text-[10px] text-[#C9A45C]">
                {o.productIds.length} {isAr ? 'منتج' : 'items'}
              </span>
            </div>
            <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
              <div>
                <h3 className="font-display text-lg text-[#F5F1E8]">{isAr ? o.nameAr : o.nameEn}</h3>
                <p className="text-[11px] text-[#8F897E] line-clamp-2">{isAr ? o.descriptionAr : o.descriptionEn}</p>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-2 border-t hairline-ivory">
                <button type="button" onClick={() => setSelectedOccId(o.id)} className="px-2.5 py-1 border hairline-gold text-[10px] text-[#C9A45C] cursor-pointer">
                  {isAr ? 'تعيين المنتجات' : 'Assign Products'}
                </button>
                <button type="button" onClick={() => toggleOccField(o.id, 'featured')} className={`px-2 py-1 border text-[10px] cursor-pointer ${o.featured ? 'border-[#C9A45C] text-[#C9A45C]' : 'border-[#F5F1E8]/15 text-[#8F897E]'}`}>
                  {o.featured ? (isAr ? 'مميز' : 'Featured') : (isAr ? 'عادي' : 'Standard')}
                </button>
                <button type="button" onClick={() => toggleOccField(o.id, 'active')} className={`px-2 py-1 border text-[10px] cursor-pointer ${o.active ? 'border-emerald-500/50 text-emerald-300' : 'border-[#F5F1E8]/15 text-[#8F897E]'}`}>
                  {o.active ? (isAr ? 'نشط' : 'Active') : (isAr ? 'مخفي' : 'Hidden')}
                </button>
                <button type="button" onClick={() => deleteOccasion(o.id)} className="p-1 text-[#8F897E] hover:text-red-400 ms-auto cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {activeOcc && (
        <div className="bg-[#0F0E12] border hairline-gold p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#C9A45C]">
            {isAr ? `ربط المنتجات بمناسبة: ${activeOcc.nameAr}` : `Assign Products to: ${activeOcc.nameEn}`}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {products.map((p) => {
              const checked = activeOcc.productIds.includes(p.id);
              return (
                <label key={p.id} className={`flex items-center gap-2 p-2 border cursor-pointer text-xs ${checked ? 'border-[#C9A45C] bg-[#C9A45C]/10 text-[#F5F1E8]' : 'hairline-ivory text-[#C8C1B3]'}`}>
                  <input type="checkbox" checked={checked} onChange={() => toggleProductInOccasion(activeOcc.id, p.id)} className="accent-[#C9A45C]" />
                  <span className="truncate">{isAr ? p.nameAr : p.nameEn}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

/* =========================================================================
 * 2. INVENTORY & WAREHOUSES
 * ========================================================================= */
export const InventoryPanel: React.FC<SharedPanelProps> = ({
  lang,
  actor,
  products,
  commerceState,
  onUpdateCommerce,
}) => {
  const isAr = lang === 'ar';
  const [whNameAr, setWhNameAr] = useState('');
  const [whNameEn, setWhNameEn] = useState('');
  const [whCity, setWhCity] = useState('Cairo');
  const [selectedWh, setSelectedWh] = useState(commerceState.warehouses[0]?.id || 'wh-main');
  const [adjQty, setAdjQty] = useState('1');
  const [adjReason, setAdjReason] = useState('');

  const addWarehouse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!whNameAr.trim() && !whNameEn.trim()) return;
    const wh: WarehouseLocation = {
      id: `wh-${Date.now()}`,
      code: `BR-${String(commerceState.warehouses.length + 1).padStart(2, '0')}`,
      nameAr: whNameAr.trim() || whNameEn.trim(),
      nameEn: whNameEn.trim() || whNameAr.trim(),
      city: whCity.trim() || 'Cairo',
      address: whCity.trim(),
      active: true,
      isDefault: false,
    };
    onUpdateCommerce(
      pushAudit({ ...commerceState, warehouses: [...commerceState.warehouses, wh] }, actor, 'warehouse.created', 'warehouse', wh.id, `Added warehouse ${wh.nameEn}`),
      isAr ? 'تمت إضافة الفرع / المخزن' : 'Warehouse added'
    );
    setWhNameAr('');
    setWhNameEn('');
  };

  const handleAdjust = (product: Product, variantId: string, size: string, color: string, type: StockMovementType, sign: number) => {
    const qty = Math.max(1, Math.round(Number(adjQty) || 1));
    const next = adjustInventory(commerceState, {
      productId: product.id,
      productName: isAr ? product.nameAr : product.nameEn,
      variantId,
      size,
      color,
      warehouseId: selectedWh,
      type,
      quantityDelta: type === 'out' ? qty : qty * sign,
      reason: adjReason.trim() || `${type} via Admin`,
      actor,
    });
    onUpdateCommerce(next, isAr ? 'تم تحديث المخزون وتسجيل الحركة' : 'Inventory adjusted & logged');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={addWarehouse} className="bg-[#0F0E12] border hairline-gold p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#C9A45C]">
            {isAr ? 'إضافة فرع أو مخزن جديد' : 'Add Branch / Warehouse'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={whNameAr} onChange={(e) => setWhNameAr(e.target.value)} placeholder={isAr ? 'اسم الفرع بالعربي' : 'Arabic Name'} className="bg-[#070607] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8] outline-none" />
            <input value={whNameEn} onChange={(e) => setWhNameEn(e.target.value)} placeholder={isAr ? 'الاسم بالإنجليزي' : 'English Name'} className="bg-[#070607] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8] outline-none" />
            <input value={whCity} onChange={(e) => setWhCity(e.target.value)} placeholder={isAr ? 'المدينة' : 'City'} className="bg-[#070607] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8] outline-none" />
          </div>
          <button type="submit" className="px-4 py-2 bg-[#C9A45C] text-[#060505] text-xs font-semibold cursor-pointer">
            {isAr ? 'إضافة المخزن' : 'Add Location'}
          </button>
        </form>

        <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#C9A45C]">
            {isAr ? 'إعدادات الحركة وتنبيه نقص المخزون' : 'Movement Controls & Low-Stock Threshold'}
          </h3>
          <div className="grid grid-cols-3 gap-2">
            <select value={selectedWh} onChange={(e) => setSelectedWh(e.target.value)} className="bg-[#070607] border hairline-ivory px-2.5 py-2 text-xs text-[#F5F1E8] outline-none">
              {commerceState.warehouses.map((w) => (
                <option key={w.id} value={w.id}>{isAr ? w.nameAr : w.nameEn}</option>
              ))}
            </select>
            <input type="number" min={1} value={adjQty} onChange={(e) => setAdjQty(e.target.value)} placeholder="Qty" className="bg-[#070607] border hairline-ivory px-2.5 py-2 text-xs text-[#F5F1E8] outline-none" />
            <input value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder={isAr ? 'السبب (توريد/جرد)' : 'Reason'} className="bg-[#070607] border hairline-ivory px-2.5 py-2 text-xs text-[#F5F1E8] outline-none" />
          </div>
          <div className="flex items-center gap-3 text-xs text-[#C8C1B3]">
            <span>{isAr ? 'حد تنبيه نقص المخزون:' : 'Low-stock threshold:'}</span>
            <input
              type="number"
              min={0}
              max={50}
              value={commerceState.lowStockThreshold}
              onChange={(e) =>
                onUpdateCommerce(
                  { ...commerceState, lowStockThreshold: Math.max(0, Number(e.target.value) || 0) },
                  isAr ? 'تم تحديث حد التنبيه' : 'Threshold updated'
                )
              }
              className="w-20 bg-[#070607] border hairline-ivory px-2 py-1 text-xs text-[#F5F1E8]"
            />
          </div>
        </div>
      </div>

      <div className="bg-[#0F0E12] border hairline-ivory p-5 overflow-x-auto">
        <table className="w-full text-xs text-start border-collapse min-w-[700px]">
          <thead>
            <tr className="border-b hairline-gold text-[#C9A45C]">
              <th className="py-2 px-2 text-start">{isAr ? 'المنتج' : 'Product'}</th>
              <th className="py-2 px-2 text-start">{isAr ? 'اللون / المقاس' : 'Color / Size'}</th>
              <th className="py-2 px-2 text-start">{isAr ? 'الفعلي' : 'Physical'}</th>
              <th className="py-2 px-2 text-start">{isAr ? 'المحجوز' : 'Reserved'}</th>
              <th className="py-2 px-2 text-start">{isAr ? 'المتاح للبيع' : 'Available'}</th>
              <th className="py-2 px-2 text-start">{isAr ? 'حركة سريعة' : 'Adjust'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F5F1E8]/8">
            {products.flatMap((p) =>
              p.variants.map((v) => {
                const av = getVariantAvailability(commerceState, p.id, v.id);
                const low = av.available <= commerceState.lowStockThreshold;
                const colorLabel = isAr ? v.colorNameAr : v.colorNameEn;
                return (
                  <tr key={`${p.id}-${v.id}`}>
                    <td className="py-2 px-2 text-[#F5F1E8]">{isAr ? p.nameAr : p.nameEn}</td>
                    <td className="py-2 px-2 text-[#C8C1B3] font-mono">{colorLabel} · {v.size}</td>
                    <td className="py-2 px-2 tabular-nums">{av.physical}</td>
                    <td className="py-2 px-2 tabular-nums text-amber-300">{av.reserved}</td>
                    <td className={`py-2 px-2 tabular-nums font-semibold ${av.available === 0 ? 'text-red-400' : low ? 'text-amber-300' : 'text-emerald-300'}`}>
                      {av.available} {low && (av.available === 0 ? (isAr ? '(نفد)' : '(OUT)') : (isAr ? '(منخفض)' : '(LOW)'))}
                    </td>
                    <td className="py-2 px-2 flex gap-1.5">
                      <button type="button" onClick={() => handleAdjust(p, v.id, v.size, colorLabel, 'in', 1)} className="px-2 py-1 border border-emerald-500/40 text-emerald-300 cursor-pointer">+ IN</button>
                      <button type="button" onClick={() => handleAdjust(p, v.id, v.size, colorLabel, 'out', -1)} className="px-2 py-1 border border-red-500/40 text-red-300 cursor-pointer">- OUT</button>
                      <button type="button" onClick={() => handleAdjust(p, v.id, v.size, colorLabel, 'adjust', 1)} className="px-2 py-1 border hairline-ivory text-[#C8C1B3] cursor-pointer">ADJ</button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Movement Ledger */}
      <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#C9A45C]">
          {isAr ? `سجل حركات المخزون (${commerceState.movements.length})` : `Stock Movement Ledger (${commerceState.movements.length})`}
        </h3>
        {commerceState.movements.length === 0 ? (
          <p className="text-xs text-[#8F897E]">{isAr ? 'لا توجد حركات مسجلة بعد.' : 'No movements logged yet.'}</p>
        ) : (
          <div className="space-y-1.5 max-h-60 overflow-y-auto text-[11px]">
            {commerceState.movements.slice(0, 40).map((m) => (
              <div key={m.id} className="flex flex-wrap justify-between gap-2 border-b border-[#F5F1E8]/5 py-1.5">
                <span className="text-[#F5F1E8]">{m.productName} ({m.color}/{m.size}) — <strong className="text-[#C9A45C] uppercase">{m.type}</strong> ({m.quantityDelta})</span>
                <span className="text-[#8F897E]">{m.reason} · {m.actor} · {new Date(m.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* =========================================================================
 * 3. SIZE CHARTS EDITOR
 * ========================================================================= */
export const SizeChartsPanel: React.FC<SharedPanelProps> = ({ lang, commerceState, onUpdateCommerce }) => {
  const isAr = lang === 'ar';
  const [selectedId, setSelectedId] = useState(commerceState.sizeCharts[0]?.id || '');
  const chart = commerceState.sizeCharts.find((c) => c.id === selectedId) || commerceState.sizeCharts[0];

  const updateRow = (chartId: string, rowIdx: number, field: keyof SizeChart['rows'][number], val: string) => {
    const nextCharts = commerceState.sizeCharts.map((c) => {
      if (c.id !== chartId) return c;
      const rows = c.rows.map((r, i) =>
        i === rowIdx ? { ...r, [field]: field === 'size' ? val : Number(val) || 0 } : r
      );
      return { ...c, rows, updatedAt: Date.now() };
    });
    onUpdateCommerce({ ...commerceState, sizeCharts: nextCharts }, isAr ? 'تم حفظ جدول المقاسات' : 'Size chart updated');
  };

  if (!chart) return null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {commerceState.sizeCharts.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelectedId(c.id)}
            className={`px-3 py-1.5 text-xs border cursor-pointer ${chart.id === c.id ? 'bg-[#C9A45C] text-[#09090B] border-[#C9A45C] font-semibold' : 'hairline-ivory text-[#C8C1B3]'}`}
          >
            {isAr ? c.nameAr : c.nameEn}
          </button>
        ))}
      </div>

      <div className="bg-[#0F0E12] border hairline-gold p-5 overflow-x-auto space-y-3">
        <p className="text-xs text-[#C8C1B3]">{isAr ? chart.noteAr : chart.noteEn}</p>
        <table className="w-full text-xs border-collapse min-w-[680px]">
          <thead>
            <tr className="border-b hairline-gold text-[#C9A45C]">
              <th className="py-2 px-1.5 text-start">Size</th>
              <th className="py-2 px-1.5 text-start">Chest min/max</th>
              <th className="py-2 px-1.5 text-start">Waist min/max</th>
              <th className="py-2 px-1.5 text-start">Shoulder min/max</th>
              <th className="py-2 px-1.5 text-start">Height min/max</th>
              <th className="py-2 px-1.5 text-start">Weight min/max</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F5F1E8]/10">
            {chart.rows.map((r, idx) => (
              <tr key={idx}>
                <td className="py-1.5 px-1.5"><input value={r.size} onChange={(e) => updateRow(chart.id, idx, 'size', e.target.value)} className="w-16 bg-[#070607] border hairline-ivory px-1.5 py-1 font-mono text-[#C9A45C]" /></td>
                <td className="py-1.5 px-1.5 flex gap-1"><input type="number" value={r.chestMinCm} onChange={(e) => updateRow(chart.id, idx, 'chestMinCm', e.target.value)} className="w-14 bg-[#070607] border hairline-ivory px-1 py-1" /><input type="number" value={r.chestMaxCm} onChange={(e) => updateRow(chart.id, idx, 'chestMaxCm', e.target.value)} className="w-14 bg-[#070607] border hairline-ivory px-1 py-1" /></td>
                <td className="py-1.5 px-1.5"><div className="flex gap-1"><input type="number" value={r.waistMinCm} onChange={(e) => updateRow(chart.id, idx, 'waistMinCm', e.target.value)} className="w-14 bg-[#070607] border hairline-ivory px-1 py-1" /><input type="number" value={r.waistMaxCm} onChange={(e) => updateRow(chart.id, idx, 'waistMaxCm', e.target.value)} className="w-14 bg-[#070607] border hairline-ivory px-1 py-1" /></div></td>
                <td className="py-1.5 px-1.5"><div className="flex gap-1"><input type="number" value={r.shoulderMinCm} onChange={(e) => updateRow(chart.id, idx, 'shoulderMinCm', e.target.value)} className="w-14 bg-[#070607] border hairline-ivory px-1 py-1" /><input type="number" value={r.shoulderMaxCm} onChange={(e) => updateRow(chart.id, idx, 'shoulderMaxCm', e.target.value)} className="w-14 bg-[#070607] border hairline-ivory px-1 py-1" /></div></td>
                <td className="py-1.5 px-1.5"><div className="flex gap-1"><input type="number" value={r.heightMinCm} onChange={(e) => updateRow(chart.id, idx, 'heightMinCm', e.target.value)} className="w-14 bg-[#070607] border hairline-ivory px-1 py-1" /><input type="number" value={r.heightMaxCm} onChange={(e) => updateRow(chart.id, idx, 'heightMaxCm', e.target.value)} className="w-14 bg-[#070607] border hairline-ivory px-1 py-1" /></div></td>
                <td className="py-1.5 px-1.5"><div className="flex gap-1"><input type="number" value={r.weightMinKg} onChange={(e) => updateRow(chart.id, idx, 'weightMinKg', e.target.value)} className="w-14 bg-[#070607] border hairline-ivory px-1 py-1" /><input type="number" value={r.weightMaxKg} onChange={(e) => updateRow(chart.id, idx, 'weightMaxKg', e.target.value)} className="w-14 bg-[#070607] border hairline-ivory px-1 py-1" /></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* =========================================================================
 * 4. SUVARI REWARDS & WHATSAPP / SMS COUPON DELIVERY
 * ========================================================================= */
export const RewardsPanel: React.FC<SharedPanelProps & { authToken?: string | null }> = ({
  lang,
  authToken,
  commerceState,
  onUpdateCommerce,
}) => {
  const isAr = lang === 'ar';
  const cfg = commerceState.rewardConfig;
  const [sendStatus, setSendStatus] = useState<Record<string, string>>({});
  const [appCfg, setAppCfg] = useState<{ demoMode: boolean; whatsappMode: 'wa.me' | 'api'; smsEnabled: boolean }>({
    demoMode: true,
    whatsappMode: 'wa.me',
    smsEnabled: false,
  });

  useEffect(() => {
    fetch('/api/app/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfgData: { demoMode?: boolean; whatsappMode?: 'wa.me' | 'api'; smsEnabled?: boolean } | null) => {
        if (cfgData) {
          setAppCfg({
            demoMode: cfgData.demoMode !== false,
            whatsappMode: cfgData.whatsappMode === 'api' ? 'api' : 'wa.me',
            smsEnabled: Boolean(cfgData.smsEnabled),
          });
        }
      })
      .catch(() => {});
  }, []);

  const updateCfg = (patch: Partial<typeof cfg>) => {
    onUpdateCommerce(
      { ...commerceState, rewardConfig: { ...cfg, ...patch } },
      isAr ? 'تم تحديث إعدادات برنامج الولاء' : 'Rewards configuration saved'
    );
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setSendStatus((prev) => ({ ...prev, [id]: isAr ? 'تم النسخ!' : 'Copied!' }));
  };

  const handleMarkWhatsAppOpened = (deliveryId: string) => {
    const nextDeliveries = commerceState.deliveries.map((d) =>
      d.id === deliveryId
        ? {
            ...d,
            channel: 'whatsapp' as const,
            status: 'manual' as const,
            attempts: d.attempts + 1,
            updatedAt: Date.now(),
          }
        : d
    );
    onUpdateCommerce(
      { ...commerceState, deliveries: nextDeliveries },
      isAr ? 'تم فتح واتساب عبر wa.me بدون API' : 'Opened WhatsApp via wa.me (no API needed)'
    );
    setSendStatus((prev) => ({ ...prev, [deliveryId]: isAr ? 'تم فتح wa.me' : 'wa.me opened' }));
  };

  const handleSendViaProvider = async (deliveryId: string, channel: 'whatsapp' | 'sms', phone: string, message: string) => {
    if (channel === 'sms' && (!appCfg.smsEnabled || appCfg.demoMode)) {
      setSendStatus((prev) => ({
        ...prev,
        [deliveryId]: isAr ? 'SMS معطّل مؤقتاً في وضع التجربة (DEMO).' : 'SMS is temporarily disabled in DEMO mode.',
      }));
      return;
    }
    if (!authToken) {
      setSendStatus((prev) => ({ ...prev, [deliveryId]: isAr ? 'يلزم توثيق جلسة المدير.' : 'Admin session required.' }));
      return;
    }
    try {
      const res = await fetch('/api/admin/notifications/send-coupon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ channel, phone, message }),
      });
      const data = (await res.json()) as { configured?: boolean; delivered?: boolean; reason?: string };
      const nextDeliveries = commerceState.deliveries.map((d) =>
        d.id === deliveryId
          ? {
              ...d,
              channel,
              status: data.delivered ? ('sent' as const) : ('manual' as const),
              attempts: d.attempts + 1,
              error: data.delivered ? undefined : data.reason,
              updatedAt: Date.now(),
            }
          : d
      );
      onUpdateCommerce(
        { ...commerceState, deliveries: nextDeliveries },
        data.delivered
          ? isAr ? `تم الإرسال عبر ${channel}` : `Sent via ${channel}`
          : isAr ? 'مزوّد الرسائل غير مفعّل — استخدم wa.me أو النسخ اليدوي' : 'Provider not configured — use wa.me or copy manually'
      );
      setSendStatus((prev) => ({ ...prev, [deliveryId]: data.delivered ? 'Sent' : data.reason || 'Unconfigured' }));
    } catch {
      setSendStatus((prev) => ({ ...prev, [deliveryId]: isAr ? 'فشل الاتصال بالخادم.' : 'Network error.' }));
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0F0E12] border hairline-gold p-5 space-y-4">
        <div className="flex items-center gap-2 text-[#C9A45C]">
          <Gift className="w-5 h-5" />
          <h2 className="font-display text-2xl text-[#F5F1E8]">
            {isAr ? 'إعدادات برنامج ولاء SUVARI (اشترِ 5 بدل واحصل على كوبون)' : 'SUVARI Rewards Campaign Configuration'}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[#8F897E]">{isAr ? 'عدد البدل المطلوب' : 'Qualifying Suits Count'}</span>
            <input type="number" min={1} max={50} value={cfg.requiredSuitCount} onChange={(e) => updateCfg({ requiredSuitCount: Math.max(1, Number(e.target.value) || 5) })} className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#8F897E]">{isAr ? 'نوع المكافأة' : 'Reward Type'}</span>
            <select value={cfg.rewardType} onChange={(e) => updateCfg({ rewardType: e.target.value as 'percentage' | 'fixed' })} className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]">
              <option value="percentage">{isAr ? 'نسبة مئوية (%)' : 'Percentage (%)'}</option>
              <option value="fixed">{isAr ? 'مبلغ ثابت (ج.م)' : 'Fixed (EGP)'}</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[#8F897E]">{isAr ? 'قيمة المكافأة' : 'Reward Value'}</span>
            <input type="number" min={1} value={cfg.rewardValue} onChange={(e) => updateCfg({ rewardValue: Math.max(1, Number(e.target.value) || 10) })} className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#8F897E]">{isAr ? 'صلاحية الكود (أيام)' : 'Expiration (days)'}</span>
            <input type="number" min={1} value={cfg.expirationDays} onChange={(e) => updateCfg({ expirationDays: Math.max(1, Number(e.target.value) || 30) })} className="w-full bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
          </label>
        </div>

        <div className="flex flex-wrap gap-5 text-xs text-[#C8C1B3]">
          <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={cfg.enabled} onChange={(e) => updateCfg({ enabled: e.target.checked })} className="accent-[#C9A45C]" />{isAr ? 'البرنامج مفعّل' : 'Campaign Enabled'}</label>
          <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={cfg.autoIssue} onChange={(e) => updateCfg({ autoIssue: e.target.checked })} className="accent-[#C9A45C]" />{isAr ? 'إصدار تلقائي عند التسليم' : 'Auto-issue on Delivery'}</label>
          <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={cfg.reverseOnReturn} onChange={(e) => updateCfg({ reverseOnReturn: e.target.checked })} className="accent-[#C9A45C]" />{isAr ? 'عكس الرصيد عند الإلغاء/المرتجع' : 'Reverse on Return/Cancel'}</label>
        </div>
      </div>

      {/* Customer Progress Ledger */}
      <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#C9A45C]">
          {isAr ? `تقدم العملاء (${commerceState.rewardProgress.length})` : `Customer Progress (${commerceState.rewardProgress.length})`}
        </h3>
        {commerceState.rewardProgress.length === 0 ? (
          <p className="text-xs text-[#8F897E]">
            {isAr ? 'سيظهر رصيد العملاء تلقائياً عند إتمام تسليم طلباتهم من تبويب الطلبات.' : 'Customer progress updates automatically when orders are marked Delivered.'}
          </p>
        ) : (
          <div className="space-y-2 text-xs">
            {commerceState.rewardProgress.map((r) => (
              <div key={r.id} className="border hairline-ivory p-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[#F5F1E8] font-medium">{r.customerName} · <span className="font-mono text-[#C9A45C]" dir="ltr">{r.customerPhone}</span></p>
                  <p className="text-[#8F897E]">{r.qualifyingCount} / {cfg.requiredSuitCount} {isAr ? 'بدل مكتملة' : 'qualifying suits'} · Orders: {r.associatedOrderNumbers.join(', ')}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {r.issuedRewards.map((rw) => (
                    <span key={rw.couponCode} className="px-2 py-1 border hairline-gold font-mono text-[11px] text-[#C9A45C]">
                      {rw.couponCode} ({rw.status})
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Coupon Delivery Queue (Honest Manual / Provider WhatsApp & SMS) */}
      <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#C9A45C]">
          {isAr ? 'إرسال أكواد المكافآت (واتساب / SMS / نسخ يدوي)' : 'Coupon Delivery (WhatsApp / SMS / Manual Copy)'}
        </h3>
        <p className="text-[11px] text-[#8F897E]">
          {isAr
            ? 'يعمل واتساب مباشرة عبر رابط wa.me بدون أي API أو اشتراك. خدمة SMS معطّلة مؤقتاً في وضع التجربة (DEMO) دون التأثير على الطلبات أو المكافآت.'
            : 'WhatsApp works immediately via direct wa.me links with zero API needed. SMS is temporarily disabled in DEMO mode without affecting orders or rewards.'}
        </p>
        {commerceState.deliveries.length === 0 ? (
          <p className="text-xs text-[#8F897E]">{isAr ? 'لا توجد أكواد بانتظار الإرسال حالياً.' : 'No reward deliveries queued yet.'}</p>
        ) : (
          <div className="space-y-3">
            {commerceState.deliveries.map((d) => {
              const tpls = buildRewardMessageTemplates(
                d.customerName,
                d.couponCode,
                cfg.rewardType === 'percentage' ? `${cfg.rewardValue}%` : `${cfg.rewardValue} EGP`,
                new Date(d.createdAt + cfg.expirationDays * 86400000).toISOString().slice(0, 10)
              );
              const waHref = buildWhatsAppUrl(d.customerPhone, isAr ? tpls.ar : tpls.en);
              const smsDisabled = !appCfg.smsEnabled || appCfg.demoMode;
              return (
                <div key={d.id} className="border hairline-ivory bg-[#09080B] p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-mono text-[#C9A45C] font-semibold">{d.couponCode} → {d.customerName} ({d.customerPhone})</span>
                    <span className={`px-2 py-0.5 border text-[10px] ${d.status === 'sent' ? 'border-emerald-500/50 text-emerald-300' : 'border-amber-500/40 text-amber-300'}`}>
                      {d.status} ({d.channel})
                    </span>
                  </div>
                  <p className="text-[#C8C1B3] bg-[#121116] p-2.5 border hairline-ivory">{isAr ? tpls.ar : tpls.en}</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => handleCopy(d.couponCode, d.id)} className="px-3 py-1.5 border hairline-gold text-[#C9A45C] inline-flex items-center gap-1 cursor-pointer">
                      <Copy className="w-3.5 h-3.5" /> {isAr ? 'نسخ الكود' : 'Copy Code'}
                    </button>
                    <button type="button" onClick={() => handleCopy(tpls.ar, `${d.id}-ar`)} className="px-3 py-1.5 border hairline-ivory text-[#C8C1B3] cursor-pointer">
                      {isAr ? 'نسخ رسالة عربي' : 'Copy AR'}
                    </button>
                    <button type="button" onClick={() => handleCopy(tpls.en, `${d.id}-en`)} className="px-3 py-1.5 border hairline-ivory text-[#C8C1B3] cursor-pointer">
                      {isAr ? 'نسخ رسالة إنجليزي' : 'Copy EN'}
                    </button>
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => handleMarkWhatsAppOpened(d.id)}
                      className="px-3 py-1.5 border border-emerald-500/60 bg-emerald-950/25 text-emerald-300 hover:bg-emerald-900/40 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{isAr ? 'واتساب (wa.me)' : 'WhatsApp (wa.me)'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    {smsDisabled ? (
                      <span className="px-3 py-1.5 border hairline-ivory text-[#8F897E] inline-flex items-center gap-1 opacity-70">
                        <Send className="w-3 h-3" />
                        <span>{isAr ? 'SMS معطّل مؤقتاً (DEMO)' : 'SMS Disabled (DEMO)'}</span>
                      </span>
                    ) : (
                      <button type="button" onClick={() => handleSendViaProvider(d.id, 'sms', d.customerPhone, tpls.ar)} className="px-3 py-1.5 border hairline-ivory text-[#F5F1E8] inline-flex items-center gap-1 cursor-pointer">
                        <Send className="w-3 h-3" /> SMS
                      </button>
                    )}
                    {sendStatus[d.id] && <span className="text-[11px] text-amber-300 self-center">{sendStatus[d.id]}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

/* =========================================================================
 * 5. ORDERS & FULFILLMENT (Atomic Reserve -> Deduct / Release + Rewards)
 * ========================================================================= */
export const OrdersFulfillmentPanel: React.FC<SharedPanelProps> = ({
  lang,
  actor,
  products,
  commerceState,
  onUpdateCommerce,
  onAddPromo,
}) => {
  const isAr = lang === 'ar';

  const transitionOrder = (order: PlatformOrderRecord, nextStatus: OrderStatus) => {
    let nextState: CommerceState = { ...commerceState };
    let nextStockState = order.stockState;
    let rewardCounted = order.rewardCounted;

    // Deduct stock once on fulfillment (delivered)
    if (nextStatus === 'delivered' && order.stockState !== 'deducted') {
      for (const item of order.items) {
        const prod = products.find((p) => p.id === item.productId);
        const variant = prod?.variants.find((v) => v.id === item.variantId);
        if (order.stockState === 'reserved') {
          nextState = adjustInventory(nextState, {
            productId: item.productId,
            productName: isAr ? item.nameAr : item.nameEn,
            variantId: item.variantId,
            size: variant?.size || 'STD',
            color: item.variantLabelAr,
            warehouseId: order.warehouseId,
            type: 'release',
            quantityDelta: item.quantity,
            reason: `Fulfill ${order.orderNumber}`,
            actor,
          });
        }
        nextState = adjustInventory(nextState, {
          productId: item.productId,
          productName: isAr ? item.nameAr : item.nameEn,
          variantId: item.variantId,
          size: variant?.size || 'STD',
          color: item.variantLabelAr,
          warehouseId: order.warehouseId,
          type: 'out',
          quantityDelta: item.quantity,
          reason: `Delivered ${order.orderNumber}`,
          actor,
        });
      }
      nextStockState = 'deducted';

      if (!rewardCounted) {
        const { nextState: rState, issuedPromo } = applyOrderRewardProgress(nextState, order, products, 'complete');
        nextState = rState;
        rewardCounted = true;
        if (issuedPromo) onAddPromo(issuedPromo);
      }
    }

    // Release reserved stock or reverse reward on cancel
    if (nextStatus === 'cancelled') {
      if (order.stockState === 'reserved') {
        for (const item of order.items) {
          nextState = adjustInventory(nextState, {
            productId: item.productId,
            productName: isAr ? item.nameAr : item.nameEn,
            variantId: item.variantId,
            size: 'STD',
            color: item.variantLabelAr,
            warehouseId: order.warehouseId,
            type: 'release',
            quantityDelta: item.quantity,
            reason: `Cancelled ${order.orderNumber}`,
            actor,
          });
        }
        nextStockState = 'released';
      }
      if (rewardCounted) {
        const { nextState: rState } = applyOrderRewardProgress(nextState, order, products, 'reverse');
        nextState = rState;
        rewardCounted = false;
      }
    }

    const updatedOrders = nextState.orders.map((o) =>
      o.id === order.id
        ? { ...o, status: nextStatus, stockState: nextStockState, rewardCounted, updatedAt: Date.now() }
        : o
    );
    nextState = pushAudit(
      { ...nextState, orders: updatedOrders },
      actor,
      `order.${nextStatus}`,
      'order',
      order.orderNumber,
      `Order ${order.orderNumber} -> ${nextStatus} (stock: ${nextStockState})`
    );
    onUpdateCommerce(nextState, isAr ? `تم تحديث الطلب إلى ${nextStatus}` : `Order updated to ${nextStatus}`);
  };

  return (
    <div className="space-y-4">
      <h2 className="font-display text-2xl text-[#F5F1E8]">
        {isAr ? `الطلبات وإدارة التسليم (${commerceState.orders.length})` : `Orders & Fulfillment (${commerceState.orders.length})`}
      </h2>
      {commerceState.orders.length === 0 ? (
        <div className="bg-[#0F0E12] border hairline-ivory p-8 text-center text-xs text-[#8F897E]">
          {isAr ? 'لا توجد طلبات مسجلة حالياً في سجل المنصة.' : 'No orders recorded in platform ledger yet.'}
        </div>
      ) : (
        <div className="space-y-3">
          {commerceState.orders.map((o) => (
            <div key={o.id} className="bg-[#0F0E12] border hairline-ivory p-4 space-y-2 text-xs">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-mono text-[#C9A45C] font-semibold">{o.orderNumber}</span>
                  <span className="mx-2 text-[#8F897E]">·</span>
                  <span className="text-[#F5F1E8]">{o.customerName} ({o.customerPhone})</span>
                </div>
                <span className="text-[#C9A45C] font-semibold tabular-nums">{formatEgp(o.totalEgp, lang)}</span>
              </div>
              <p className="text-[#8F897E]">
                {o.items.map((i) => `${isAr ? i.nameAr : i.nameEn} (${i.variantLabelEn}) ×${i.quantity}`).join(' | ')}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t hairline-ivory">
                <div className="flex gap-2">
                  <span className="px-2 py-0.5 border hairline-gold text-[10px] text-[#C9A45C] uppercase">{o.status}</span>
                  <span className="px-2 py-0.5 border hairline-ivory text-[10px] text-[#C8C1B3]">stock: {o.stockState}</span>
                  {o.rewardCounted && <span className="px-2 py-0.5 border border-emerald-500/40 text-[10px] text-emerald-300">rewards ✓</span>}
                </div>
                <div className="flex flex-wrap gap-1.5 items-center">
                  <a
                    href={buildWhatsAppUrl(
                      o.customerPhone,
                      isAr
                        ? `مرحباً ${o.customerName}، بخصوص طلبك من SUVARI رقم ${o.orderNumber} (الحالة: ${o.status}) بإجمالي ${formatEgp(o.totalEgp, 'ar')}.`
                        : `Hello ${o.customerName}, regarding your SUVARI order ${o.orderNumber} (Status: ${o.status}), total ${formatEgp(o.totalEgp, 'en')}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 border border-emerald-500/50 bg-emerald-950/25 text-emerald-300 hover:bg-emerald-900/40 text-[10px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <MessageCircle className="w-3 h-3" />
                    <span>wa.me</span>
                  </a>
                  {(['confirmed', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={o.status === st}
                      onClick={() => transitionOrder(o, st)}
                      className={`px-2.5 py-1 border text-[10px] cursor-pointer disabled:opacity-35 ${
                        st === 'delivered' ? 'border-emerald-500/50 text-emerald-300' : st === 'cancelled' ? 'border-red-500/40 text-red-300' : 'hairline-ivory text-[#C8C1B3]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* =========================================================================
 * 6. FASHN AI INTEGRATION STATUS & SETTINGS
 * ========================================================================= */
interface FashnAdminData {
  configured: boolean;
  demoMode?: boolean;
  whatsappMode?: 'wa.me' | 'api';
  smsEnabled?: boolean;
  settings: TryOnSettings;
  credits: { total: number; subscription?: number; on_demand?: number } | null;
  creditsError: string | null;
  lastSuccessAt: number | null;
  lastError: string | null;
  stats: {
    totalJobs: number;
    completedCount: number;
    failedCount: number;
    todayCount: number;
    estimatedCreditsConsumed: number;
  };
  recentJobs: Array<{
    id: string;
    fashnId: string;
    sessionKey: string;
    fullSessionKey: string;
    productName: string;
    colorName: string;
    status: string;
    errorMessage?: string;
    estimatedCredits: number;
    createdAt: number;
  }>;
}

interface SelfHostAdminData {
  engine: string;
  configured: boolean;
  urlOk: boolean;
  tokenValid: boolean;
  urlError: string | null;
  hostHardware: { hasGpu: boolean; ramGb: number; note: string };
  health: {
    checkedAt: number;
    reachable: boolean;
    gpuAvailable: boolean;
    gpuName: string | null;
    vramTotalMb: number;
    vramFreeMb: number;
    modelLoaded: boolean;
    loadError: string | null;
  };
  settings: {
    enabled: boolean;
    maxImageSizeMb: number;
    maxAttemptsPerCustomer: number;
    dailyGlobalLimit: number;
    retentionMinutes: number;
    allowSavingResults: boolean;
  };
  stats: {
    totalAttempts: number;
    completedCount: number;
    failedCount: number;
    todayCompleted: number;
  };
  recentErrors: Array<{ at: number; code: string; message: string }>;
}

interface UnifiedAdminTryOnData {
  active: {
    provider: string;
    kind: 'demo' | 'selfhost' | 'cloud';
    configured: boolean;
    status: 'connected' | 'disconnected' | 'quota_exceeded';
    gpuAvailable: boolean;
    enabled: boolean;
    ready: boolean;
    nameAr: string;
    nameEn: string;
    billingRequired: boolean;
    latencyP50Ms?: number | null;
    latencyP90Ms?: number | null;
    successRate?: number | null;
    freeRemaining?: number | null;
    purchasedRemaining?: number | null;
    spendsFrom?: string | null;
    officialDocsUrl?: string;
  };
  providerModeEnv: string;
  providerOverride?: 'auto' | 'tryoncloud' | 'demo' | 'selfhost' | 'fashn';
  providersConfigured?: {
    tryoncloud: boolean;
    demo: boolean;
    selfhost: boolean;
    fashn: boolean;
  };
  demoProviderStatus: 'connected' | 'disconnected' | 'quota_exceeded';
  selfHostReady: boolean;
  selfHostConfigured: boolean;
  vtonDemoMode?: boolean;
  vtonFreeLimit?: number;
  settings: {
    enabled: boolean;
    providerOverride?: 'auto' | 'tryoncloud' | 'demo' | 'selfhost' | 'fashn';
    safeStopOnQuota?: boolean;
    maxAttemptsPerCustomer: number;
    dailyGlobalLimit: number;
    maxImageSizeMb: number;
    retentionMinutes: number;
    allowSavingResults: boolean;
  };
  stats: {
    totalAttempts: number;
    completedCount: number;
    failedCount: number;
    todayUsed: number;
  };
  recentErrors: Array<{ at: number; provider: string; code: string; message: string }>;
}

export const FashnAdminPanel: React.FC<{ lang: Language; authToken?: string | null }> = ({ lang, authToken }) => {
  const isAr = lang === 'ar';
  const [data, setData] = useState<FashnAdminData | null>(null);
  const [selfHostData, setSelfHostData] = useState<SelfHostAdminData | null>(null);
  const [unifiedData, setUnifiedData] = useState<UnifiedAdminTryOnData | null>(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [grantSession, setGrantSession] = useState('');
  const [grantQty, setGrantQty] = useState('3');

  const fetchAdminStatus = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    try {
      const [res, shRes, uRes] = await Promise.all([
        fetch('/api/admin/fashn/status', { headers: { Authorization: `Bearer ${authToken}` } }),
        fetch('/api/admin/selfhost-tryon/status?refresh=1', { headers: { Authorization: `Bearer ${authToken}` } }),
        fetch('/api/admin/tryon/status?refresh=1', { headers: { Authorization: `Bearer ${authToken}` } }),
      ]);
      if (res.ok) setData((await res.json()) as FashnAdminData);
      if (shRes.ok) setSelfHostData((await shRes.json()) as SelfHostAdminData);
      if (uRes.ok) setUnifiedData((await uRes.json()) as UnifiedAdminTryOnData);
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  const updateUnifiedSettings = async (patch: Partial<UnifiedAdminTryOnData['settings']>) => {
    if (!authToken) return;
    const res = await fetch('/api/admin/tryon/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      setMsg(isAr ? 'تم حفظ إعدادات محرك القياس الافتراضي الموحّد' : 'Unified try-on settings saved');
      fetchAdminStatus();
    }
  };

  const updateSelfHostSettings = async (patch: Partial<SelfHostAdminData['settings']>) => {
    if (!authToken) return;
    const res = await fetch('/api/admin/selfhost-tryon/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      setMsg(isAr ? 'تم حفظ إعدادات محرك الذكاء الاصطناعي المحلي' : 'Self-hosted engine settings saved');
      fetchAdminStatus();
    }
  };

  useEffect(() => {
    fetchAdminStatus();
  }, [fetchAdminStatus]);

  const updateSettings = async (patch: Partial<TryOnSettings>) => {
    if (!authToken) return;
    const res = await fetch('/api/admin/fashn/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      setMsg(isAr ? 'تم حفظ إعدادات FASHN AI' : 'FASHN settings saved');
      fetchAdminStatus();
    }
  };

  const handleToggleDemoMode = async () => {
    if (!authToken || !data) return;
    const nextDemoMode = !data.demoMode;
    try {
      const res = await fetch('/api/admin/app/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ demoMode: nextDemoMode }),
      });
      if (res.ok) {
        setMsg(
          nextDemoMode
            ? isAr ? 'تم تفعيل وضع التجربة (DEMO_MODE)' : 'DEMO_MODE enabled'
            : isAr ? 'تم إيقاف وضع التجربة — سيعمل الربط الفعلي عند توفر المفاتيح' : 'DEMO_MODE disabled — live services activate when keys are set'
        );
        fetchAdminStatus();
      } else {
        setMsg(isAr ? 'تعذر تحديث DEMO_MODE' : 'Failed to update DEMO_MODE');
      }
    } catch {
      setMsg(isAr ? 'فشل الاتصال بالخادم.' : 'Network error.');
    }
  };

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !grantSession.trim()) return;
    const res = await fetch('/api/admin/fashn/grant-attempts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ sessionKey: grantSession.trim(), extraAttempts: Number(grantQty) || 3 }),
    });
    setMsg(res.ok ? (isAr ? 'تمت إضافة المحاولات للعميل' : 'Extra attempts granted') : (isAr ? 'تحقق من معرف الجلسة' : 'Invalid session key'));
    if (res.ok) setGrantSession('');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[#C9A45C]">
          <Sparkles className="w-5 h-5" />
          <h2 className="font-display text-2xl text-[#F5F1E8]">
            {isAr ? 'تكامل FASHN AI للقياس الافتراضي' : 'FASHN AI Virtual Try-On Status'}
          </h2>
        </div>
        <button type="button" onClick={fetchAdminStatus} className="inline-flex items-center gap-1.5 px-3 py-1.5 border hairline-gold text-xs text-[#C9A45C] cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isAr ? 'تحديث' : 'Refresh'}</span>
        </button>
      </div>

      {msg && <div className="bg-[#C9A45C]/15 border hairline-gold px-4 py-2 text-xs text-[#F5F1E8]">{msg}</div>}

      {/* Unified Active Try-On Provider Panel */}
      {unifiedData && (
        <div className="bg-[#111015] border hairline-gold p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#C9A45C]">
                {isAr ? 'محرك القياس الافتراضي النشط (موحّد وقابل للنقل للسيرفر)' : 'Active Virtual Try-On Provider (Unified)'}
              </h3>
              <p className="text-[#C8C1B3] mt-0.5">
                {isAr ? unifiedData.active.nameAr : unifiedData.active.nameEn} · <span className="font-mono text-[#8F897E]">VTON_PROVIDER={unifiedData.providerModeEnv}</span>
              </p>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer border hairline-gold px-3 py-1.5">
              <input
                type="checkbox"
                checked={unifiedData.settings.enabled}
                onChange={(e) => updateUnifiedSettings({ enabled: e.target.checked })}
                className="accent-[#C9A45C]"
              />
              <span>{unifiedData.settings.enabled ? (isAr ? 'مفعّل' : 'Enabled') : (isAr ? 'موقوف' : 'Disabled')}</span>
            </label>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
            <div className="bg-[#09080B] border hairline-ivory p-3">
              <p className="text-[#8F897E]">{isAr ? 'حالة المحرك' : 'Engine Status'}</p>
              <p className={`font-semibold mt-0.5 ${unifiedData.active.status === 'connected' ? 'text-emerald-300' : unifiedData.active.status === 'quota_exceeded' ? 'text-amber-300' : 'text-red-300'}`}>
                {unifiedData.active.status === 'connected'
                  ? isAr ? 'متصل' : 'Connected'
                  : unifiedData.active.status === 'quota_exceeded'
                    ? isAr ? 'تجاوز الحد' : 'Quota Exceeded'
                    : isAr ? 'غير متصل' : 'Disconnected'}
              </p>
            </div>
            <div className="bg-[#09080B] border hairline-ivory p-3">
              <p className="text-[#8F897E]">{isAr ? 'المحرك المؤقت' : 'Demo Engine'}</p>
              <p className={unifiedData.demoProviderStatus === 'connected' ? 'text-emerald-300 font-medium mt-0.5' : 'text-amber-300 font-medium mt-0.5'}>
                {unifiedData.demoProviderStatus === 'connected' ? (isAr ? 'متاح' : 'Online') : unifiedData.demoProviderStatus}
              </p>
            </div>
            <div className="bg-[#09080B] border hairline-ivory p-3">
              <p className="text-[#8F897E]">{isAr ? 'سيرفر المحل المحلي' : 'Shop GPU Ready'}</p>
              <p className={unifiedData.selfHostReady ? 'text-emerald-300 font-medium mt-0.5' : 'text-amber-300 font-medium mt-0.5'}>
                {unifiedData.selfHostReady ? (isAr ? 'جاهز' : 'Ready') : (isAr ? 'بانتظار الربط' : 'Pending Link')}
              </p>
            </div>
            <div className="bg-[#09080B] border hairline-ivory p-3">
              <p className="text-[#8F897E]">{isAr ? 'تجارب ناجحة' : 'Completed'}</p>
              <p className="text-lg font-mono text-emerald-300">{unifiedData.stats.completedCount}</p>
            </div>
            <div className="bg-[#09080B] border hairline-ivory p-3">
              <p className="text-[#8F897E]">{isAr ? 'فاشلة / اليوم' : 'Failed / Today'}</p>
              <p className="text-lg font-mono text-[#F5F1E8]">
                <span className="text-red-300">{unifiedData.stats.failedCount}</span> / <span className="text-[#C9A45C]">{unifiedData.stats.todayUsed}</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t hairline-ivory">
            <label className="space-y-1">
              <span className="text-[#8F897E]">{isAr ? 'مزود الخدمة (بدون مفاتيح في الواجهة)' : 'Active Provider Adapter'}</span>
              <select
                value={unifiedData.providerOverride || 'auto'}
                onChange={(e) =>
                  updateUnifiedSettings({
                    providerOverride: e.target.value as NonNullable<UnifiedAdminTryOnData['providerOverride']>,
                  })
                }
                className="w-full bg-[#070607] border hairline-gold px-2.5 py-1.5 text-[#F5F1E8]"
              >
                <option value="auto">{isAr ? 'تلقائي (TryOnCloud ← محلي ← ZeroGPU)' : 'Auto (Recommended)'}</option>
                <option value="tryoncloud">
                  {isAr ? `TryOnCloud API (${unifiedData.providersConfigured?.tryoncloud ? 'مربوط' : 'بانتظار المفتاح'})` : 'TryOnCloud API'}
                </option>
                <option value="demo">{isAr ? 'IDM-VTON ZeroGPU المجاني (عرض مؤقت)' : 'IDM-VTON ZeroGPU (Free Demo)'}</option>
                <option value="selfhost">
                  {isAr ? `سيرفر المحل المحلي (${unifiedData.providersConfigured?.selfhost ? 'مربوط' : 'غير مربوط'})` : 'Self-Hosted GPU'}
                </option>
                <option value="fashn">
                  {isAr ? `FASHN AI (${unifiedData.providersConfigured?.fashn ? 'مفعّل' : 'مقفل في التجريبي'})` : 'FASHN AI Cloud'}
                </option>
              </select>
            </label>
            <div className="bg-[#09080B] border hairline-ivory p-2.5 flex flex-col justify-center">
              <p className="text-[#8F897E]">{isAr ? 'الرصيد المجاني / متوسط الانتظار' : 'Free Allowance / Latency'}</p>
              <p className="text-[#F5F1E8] font-mono text-[11px] mt-0.5">
                {unifiedData.active.freeRemaining !== null && unifiedData.active.freeRemaining !== undefined
                  ? `${unifiedData.active.freeRemaining} free`
                  : `${Math.max(0, (unifiedData.vtonFreeLimit ?? 10) - unifiedData.stats.todayUsed)}/${unifiedData.vtonFreeLimit ?? 10} cap`}
                {unifiedData.active.latencyP50Ms ? ` · p50 ${(unifiedData.active.latencyP50Ms / 1000).toFixed(1)}s` : ''}
                {unifiedData.active.latencyP90Ms ? ` · p90 ${(unifiedData.active.latencyP90Ms / 1000).toFixed(1)}s` : ''}
              </p>
            </div>
            <label className="bg-[#09080B] border hairline-ivory p-2.5 flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={unifiedData.settings.safeStopOnQuota !== false}
                onChange={(e) => updateUnifiedSettings({ safeStopOnQuota: e.target.checked })}
                className="accent-[#C9A45C]"
              />
              <span className="text-[#C8C1B3]">
                {isAr ? 'إيقاف آمن تلقائي عند نفاد الحصة المجانية' : 'Auto safe-stop when free quota runs out'}
              </span>
            </label>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t hairline-ivory">
            <label className="space-y-1">
              <span className="text-[#8F897E]">{isAr ? 'التجارب لكل عميل' : 'Attempts / Customer'}</span>
              <input
                type="number"
                min={1}
                max={unifiedData.vtonDemoMode ? (unifiedData.vtonFreeLimit ?? 10) : 50}
                value={unifiedData.settings.maxAttemptsPerCustomer}
                onChange={(e) => updateUnifiedSettings({ maxAttemptsPerCustomer: Number(e.target.value) || 5 })}
                className="w-full bg-[#070607] border hairline-ivory px-2.5 py-1.5 text-[#F5F1E8]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#8F897E]">
                {isAr ? `الحد اليومي (سقف ${unifiedData.vtonDemoMode ? (unifiedData.vtonFreeLimit ?? 10) : 2000})` : 'Daily Limit'}
              </span>
              <input
                type="number"
                min={1}
                max={unifiedData.vtonDemoMode ? (unifiedData.vtonFreeLimit ?? 10) : 2000}
                value={unifiedData.settings.dailyGlobalLimit}
                onChange={(e) => updateUnifiedSettings({ dailyGlobalLimit: Number(e.target.value) || 10 })}
                className="w-full bg-[#070607] border hairline-ivory px-2.5 py-1.5 text-[#F5F1E8]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#8F897E]">{isAr ? 'أقصى حجم صورة (MB)' : 'Max Image (MB)'}</span>
              <input
                type="number"
                min={1}
                max={10}
                value={unifiedData.settings.maxImageSizeMb}
                onChange={(e) => updateUnifiedSettings({ maxImageSizeMb: Number(e.target.value) || 5 })}
                className="w-full bg-[#070607] border hairline-ivory px-2.5 py-1.5 text-[#F5F1E8]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#8F897E]">{isAr ? 'مدة الحفظ (دقائق)' : 'Retention (min)'}</span>
              <input
                type="number"
                min={5}
                max={180}
                value={unifiedData.settings.retentionMinutes}
                onChange={(e) => updateUnifiedSettings({ retentionMinutes: Number(e.target.value) || 30 })}
                className="w-full bg-[#070607] border hairline-ivory px-2.5 py-1.5 text-[#F5F1E8]"
              />
            </label>
          </div>
          {unifiedData.active.provider === 'tryoncloud' && !unifiedData.providersConfigured?.tryoncloud && (
            <div className="bg-amber-950/30 border border-amber-500/40 p-3 text-amber-200 text-[11px]">
              {isAr
                ? 'لربط TryOnCloud المجاني (10 تجارب بدون بطاقة): أنشئ مفتاح API من tryoncloud.com/docs وأضفه في متغيرات السيرفر باسم VTON_API_KEY. لا تظهر أي مفاتيح داخل لوحة الإدارة.'
                : 'To connect TryOnCloud free tier (10 tries, no card): add VTON_API_KEY in server secrets. Keys are never exposed in the admin UI.'}
            </div>
          )}
          {unifiedData.recentErrors.length > 0 && (
            <div className="pt-2 border-t hairline-ivory space-y-1">
              <p className="text-[#C9A45C] font-semibold">
                {isAr ? 'أخطاء المحرك الأخيرة (بدون صور أو مفاتيح)' : 'Recent Engine Errors (Sanitized)'}
              </p>
              {unifiedData.recentErrors.slice(0, 5).map((e, i) => (
                <div key={`${e.at}-${i}`} className="flex flex-wrap justify-between gap-2 text-[11px] text-red-300 border-b border-[#F5F1E8]/5 py-1">
                  <span className="font-mono">[{e.provider}] {e.code}: {e.message}</span>
                  <span className="text-[#8F897E]">{new Date(e.at).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Self-Hosted FASHN VTON v1.5 Engine Status & Controls */}
      {selfHostData && (
        <div className="bg-[#0F0E12] border hairline-gold p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#C9A45C]">
                {isAr ? 'المحرك المستضاف ذاتيًا — FASHN VTON v1.5 (صفر تكلفة API)' : 'Self-Hosted AI Engine — FASHN VTON v1.5'}
              </h3>
              <p className="text-[#8F897E] mt-0.5">
                {isAr
                  ? `استضافة الموقع الحالية: CPU فقط (${selfHostData.hostHardware.ramGb} جيجا رام بدون GPU) — يُربط المحرك عبر /selfhost-vton-engine على سيرفر GPU محلي.`
                  : `Storefront host: CPU-only (${selfHostData.hostHardware.ramGb} GB RAM, no GPU). Connect a local GPU server running /selfhost-vton-engine.`}
              </p>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer border hairline-ivory px-3 py-1.5">
              <input
                type="checkbox"
                checked={selfHostData.settings.enabled}
                onChange={(e) => updateSelfHostSettings({ enabled: e.target.checked })}
                className="accent-[#C9A45C]"
              />
              <span>{selfHostData.settings.enabled ? (isAr ? 'مفعّل' : 'Enabled') : (isAr ? 'معطّل' : 'Disabled')}</span>
            </label>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-[#09080B] border hairline-ivory p-3">
              <p className="text-[#8F897E]">{isAr ? 'حالة المحرك' : 'Engine Status'}</p>
              <p className={`font-semibold mt-0.5 ${selfHostData.health.reachable ? 'text-emerald-300' : 'text-amber-300'}`}>
                {!selfHostData.configured
                  ? isAr ? 'غير مربوط' : 'Not Configured'
                  : selfHostData.health.reachable
                    ? isAr ? 'متصل' : 'Connected'
                    : isAr ? 'غير متاح' : 'Unreachable'}
              </p>
            </div>
            <div className="bg-[#09080B] border hairline-ivory p-3">
              <p className="text-[#8F897E]">{isAr ? 'توفر GPU' : 'GPU Available'}</p>
              <p className={`font-semibold mt-0.5 ${selfHostData.health.gpuAvailable ? 'text-emerald-300' : 'text-amber-300'}`}>
                {selfHostData.health.gpuAvailable
                  ? `${selfHostData.health.gpuName || 'CUDA GPU'} (${Math.round(selfHostData.health.vramTotalMb / 1024)}GB)`
                  : isAr ? 'غير متوفر' : 'No GPU'}
              </p>
            </div>
            <div className="bg-[#09080B] border hairline-ivory p-3">
              <p className="text-[#8F897E]">{isAr ? 'عمليات التجربة' : 'Total Attempts'}</p>
              <p className="text-lg font-mono text-[#F5F1E8]">{selfHostData.stats.totalAttempts}</p>
            </div>
            <div className="bg-[#09080B] border hairline-ivory p-3">
              <p className="text-[#8F897E]">{isAr ? 'اليوم / الحد' : 'Today / Limit'}</p>
              <p className="text-lg font-mono text-[#C9A45C]">
                {selfHostData.stats.todayCompleted} / {selfHostData.settings.dailyGlobalLimit}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t hairline-ivory">
            <label className="space-y-1">
              <span className="text-[#8F897E]">{isAr ? 'أقصى حجم صورة (MB)' : 'Max Image (MB)'}</span>
              <input
                type="number"
                min={1}
                max={10}
                value={selfHostData.settings.maxImageSizeMb}
                onChange={(e) => updateSelfHostSettings({ maxImageSizeMb: Number(e.target.value) || 5 })}
                className="w-full bg-[#070607] border hairline-ivory px-2.5 py-1.5 text-[#F5F1E8]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#8F897E]">{isAr ? 'محاولات لكل عميل' : 'Attempts / Customer'}</span>
              <input
                type="number"
                min={1}
                max={50}
                value={selfHostData.settings.maxAttemptsPerCustomer}
                onChange={(e) => updateSelfHostSettings({ maxAttemptsPerCustomer: Number(e.target.value) || 5 })}
                className="w-full bg-[#070607] border hairline-ivory px-2.5 py-1.5 text-[#F5F1E8]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#8F897E]">{isAr ? 'الحد اليومي الكلي' : 'Daily Limit'}</span>
              <input
                type="number"
                min={1}
                max={2000}
                value={selfHostData.settings.dailyGlobalLimit}
                onChange={(e) => updateSelfHostSettings({ dailyGlobalLimit: Number(e.target.value) || 100 })}
                className="w-full bg-[#070607] border hairline-ivory px-2.5 py-1.5 text-[#F5F1E8]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#8F897E]">{isAr ? 'مدة الحفظ (دقائق)' : 'Retention (min)'}</span>
              <input
                type="number"
                min={5}
                max={180}
                value={selfHostData.settings.retentionMinutes}
                onChange={(e) => updateSelfHostSettings({ retentionMinutes: Number(e.target.value) || 30 })}
                className="w-full bg-[#070607] border hairline-ivory px-2.5 py-1.5 text-[#F5F1E8]"
              />
            </label>
          </div>

          <div className="bg-amber-950/30 border border-amber-500/35 p-3 text-[11px] text-amber-100 leading-relaxed">
            {isAr
              ? 'تنبيه ترخيص مهم: النموذج الأساسي fashn-vton-1.5 وDWPose وYOLOX مرخصة بـ Apache-2.0، لكن التبعية fashn-human-parser ترث رخصة NVIDIA Source Code (غير تجارية للبحث والتقييم فقط). راجع ذلك قبل التشغيل التجاري العام.'
              : 'License notice: fashn-vton-1.5 core, DWPose, and YOLOX are Apache-2.0, while fashn-human-parser inherits the non-commercial NVIDIA Source Code License. Review before public commercial launch.'}
          </div>

          {selfHostData.recentErrors.length > 0 && (
            <div className="space-y-1 pt-2 border-t hairline-ivory">
              <p className="text-[#C9A45C] font-semibold">
                {isAr ? 'آخر الأخطاء (منقّحة بدون صور أو بيانات عملاء)' : 'Recent Errors (Sanitized — no customer images or PII)'}
              </p>
              {selfHostData.recentErrors.slice(0, 6).map((err, i) => (
                <div key={`${err.at}-${i}`} className="flex flex-wrap justify-between gap-2 text-[11px] text-red-300 border-b border-[#F5F1E8]/5 py-1">
                  <span className="font-mono">{err.code}: {err.message}</span>
                  <span className="text-[#8F897E]">{new Date(err.at).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {data && (
        <>
          {/* DEMO_MODE Runtime Switch */}
          <div className="bg-[#0F0E12] border hairline-gold p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#F5F1E8]">
                  {isAr ? 'مفتاح وضع التجربة (DEMO_MODE)' : 'Runtime DEMO_MODE Switch'}
                </p>
                <p className="text-[#8F897E] mt-0.5">
                  {data.demoMode
                    ? isAr ? 'مفعّل حالياً: لا يحتاج أي مفتاح API مدفوع لتشغيل المتجر أو الطلبات.' : 'Currently ON: no paid API key required to run store & orders.'
                    : isAr ? 'متوقف: سيستخدم الخادم المفاتيح الخارجية المضافة في متغيرات البيئة.' : 'Currently OFF: server will use configured external API keys.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleDemoMode}
                className={`px-4 py-2 border font-semibold cursor-pointer ${
                  data.demoMode
                    ? 'border-amber-400/60 bg-amber-950/35 text-amber-200 hover:bg-amber-900/40'
                    : 'border-emerald-500/60 bg-emerald-950/30 text-emerald-200 hover:bg-emerald-900/40'
                }`}
              >
                {data.demoMode
                  ? isAr ? 'إيقاف DEMO_MODE' : 'Disable DEMO_MODE'
                  : isAr ? 'تفعيل DEMO_MODE' : 'Enable DEMO_MODE'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t hairline-ivory">
              <div className="bg-[#09080B] border hairline-ivory p-2.5">
                <p className="text-[#8F897E]">{isAr ? 'القياس الافتراضي AI' : 'Virtual Try-On AI'}</p>
                <p className={data.demoMode || !data.configured ? 'text-amber-300 font-medium mt-0.5' : 'text-emerald-300 font-medium mt-0.5'}>
                  {data.demoMode
                    ? isAr ? 'غير متاح مؤقتاً في وضع DEMO' : 'Unavailable in DEMO mode'
                    : data.configured
                      ? isAr ? 'متصل (FASHN_API_KEY)' : 'Connected'
                      : isAr ? 'بانتظار FASHN_API_KEY' : 'Needs FASHN_API_KEY'}
                </p>
              </div>
              <div className="bg-[#09080B] border hairline-ivory p-2.5">
                <p className="text-[#8F897E]">WhatsApp</p>
                <p className="text-emerald-300 font-medium mt-0.5">
                  {data.whatsappMode === 'api'
                    ? isAr ? 'متصل عبر API' : 'API Connected'
                    : isAr ? 'wa.me مباشر بدون API' : 'Direct wa.me (No API)'}
                </p>
              </div>
              <div className="bg-[#09080B] border hairline-ivory p-2.5">
                <p className="text-[#8F897E]">SMS</p>
                <p className={data.smsEnabled ? 'text-emerald-300 font-medium mt-0.5' : 'text-amber-300 font-medium mt-0.5'}>
                  {data.smsEnabled
                    ? isAr ? 'مفعّل' : 'Enabled'
                    : isAr ? 'معطّل مؤقتاً في وضع DEMO' : 'Disabled in DEMO mode'}
                </p>
              </div>
            </div>
          </div>

          <div className={`border p-5 space-y-2 text-xs ${data.configured && !data.demoMode ? 'bg-emerald-950/20 border-emerald-500/40' : 'bg-amber-950/30 border-amber-500/40'}`}>
            <div className="flex items-center gap-2 font-semibold text-sm">
              {data.configured && !data.demoMode ? (
                <><CheckCircle2 className="w-4 h-4 text-emerald-400" /><span className="text-emerald-200">{isAr ? 'متصل — FASHN_API_KEY مفعّل' : 'Connected — FASHN_API_KEY Configured'}</span></>
              ) : (
                <><AlertCircle className="w-4 h-4 text-amber-400" /><span className="text-amber-200">{data.demoMode ? (isAr ? 'وضع التجربة — معالجة AI متوقفة مؤقتاً' : 'DEMO Mode — Live AI Paused') : (isAr ? 'غير متصل — بانتظار FASHN_API_KEY' : 'Not Connected — Missing FASHN_API_KEY')}</span></>
              )}
            </div>
            {(!data.configured || data.demoMode) && (
              <p className="text-amber-100 leading-relaxed">
                {isAr
                  ? 'للتفعيل الحقيقي لاحقاً: أضف FASHN_API_KEY في متغيرات البيئة على الخادم واضبط DEMO_MODE=false (أو اضغط إيقاف DEMO_MODE بالأعلى). لن يتم عرض أي رصيد أو صور مزيفة.'
                  : 'To activate live try-on later: set FASHN_API_KEY in server environment variables and set DEMO_MODE=false (or toggle above). No fake credits or outputs are shown.'}
              </p>
            )}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
              <div className="bg-[#09080B] border hairline-ivory p-3">
                <p className="text-[#8F897E]">{isAr ? 'الرصيد الفعلي (Credits)' : 'Live Credit Balance'}</p>
                <p className="text-lg font-mono text-[#F5F1E8]">{data.credits ? data.credits.total : 'Unavailable'}</p>
              </div>
              <div className="bg-[#09080B] border hairline-ivory p-3">
                <p className="text-[#8F897E]">{isAr ? 'محاولات مكتملة' : 'Completed Jobs'}</p>
                <p className="text-lg font-mono text-emerald-300">{data.stats.completedCount}</p>
              </div>
              <div className="bg-[#09080B] border hairline-ivory p-3">
                <p className="text-[#8F897E]">{isAr ? 'محاولات فاشلة' : 'Failed Jobs'}</p>
                <p className="text-lg font-mono text-red-300">{data.stats.failedCount}</p>
              </div>
              <div className="bg-[#09080B] border hairline-ivory p-3">
                <p className="text-[#8F897E]">{isAr ? 'الاستهلاك اليوم' : 'Today Count'}</p>
                <p className="text-lg font-mono text-[#C9A45C]">{data.stats.todayCount} / {data.settings.dailyGlobalLimit}</p>
              </div>
            </div>
            {data.lastError && <p className="text-red-300 text-[11px]">{isAr ? 'آخر خطأ:' : 'Last Error:'} {data.lastError}</p>}
          </div>

          {/* Policy Settings */}
          <div className="bg-[#0F0E12] border hairline-gold p-5 space-y-4 text-xs">
            <h3 className="text-sm font-semibold text-[#C9A45C]">{isAr ? 'إعدادات القياس الافتراضي' : 'Try-On Policy Controls'}</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="text-[#8F897E]">Model</span>
                <select value={data.settings.modelName} onChange={(e) => updateSettings({ modelName: e.target.value as TryOnSettings['modelName'] })} className="w-full bg-[#070607] border hairline-ivory px-2.5 py-2 text-[#F5F1E8]">
                  <option value="tryon-v1.6">tryon-v1.6</option>
                  <option value="tryon-max">tryon-max</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#8F897E]">Mode</span>
                <select value={data.settings.mode} onChange={(e) => updateSettings({ mode: e.target.value as TryOnSettings['mode'] })} className="w-full bg-[#070607] border hairline-ivory px-2.5 py-2 text-[#F5F1E8]">
                  <option value="performance">performance</option>
                  <option value="balanced">balanced</option>
                  <option value="quality">quality</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#8F897E]">{isAr ? 'المحاولات المجانية للعميل' : 'Free Attempts / Customer'}</span>
                <input type="number" min={0} max={50} value={data.settings.freeAttemptsPerCustomer} onChange={(e) => updateSettings({ freeAttemptsPerCustomer: Number(e.target.value) })} className="w-full bg-[#070607] border hairline-ivory px-2.5 py-2 text-[#F5F1E8]" />
              </label>
              <label className="space-y-1">
                <span className="text-[#8F897E]">{isAr ? 'الحد اليومي الكلي' : 'Daily Global Limit'}</span>
                <input type="number" min={1} max={5000} value={data.settings.dailyGlobalLimit} onChange={(e) => updateSettings({ dailyGlobalLimit: Number(e.target.value) })} className="w-full bg-[#070607] border hairline-ivory px-2.5 py-2 text-[#F5F1E8]" />
              </label>
            </div>
            <div className="flex flex-wrap gap-5">
              <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={data.settings.enabled} onChange={(e) => updateSettings({ enabled: e.target.checked })} className="accent-[#C9A45C]" />{isAr ? 'تفعيل الميزة للعملاء' : 'Enabled'}</label>
              <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={data.settings.allowSavingResults} onChange={(e) => updateSettings({ allowSavingResults: e.target.checked })} className="accent-[#C9A45C]" />{isAr ? 'السماح بحفظ/تحميل النتيجة' : 'Allow Result Download'}</label>
            </div>
          </div>

          <form onSubmit={handleGrant} className="bg-[#0F0E12] border hairline-ivory p-4 flex flex-wrap gap-2 items-center text-xs">
            <input value={grantSession} onChange={(e) => setGrantSession(e.target.value)} placeholder="Customer session ID (sv_...)" className="flex-1 min-w-[200px] bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8] font-mono" />
            <input type="number" min={1} max={20} value={grantQty} onChange={(e) => setGrantQty(e.target.value)} className="w-20 bg-[#070607] border hairline-ivory px-3 py-2 text-[#F5F1E8]" />
            <button type="submit" className="px-4 py-2 bg-[#C9A45C] text-[#060505] font-semibold cursor-pointer">
              {isAr ? 'منح محاولات إضافية' : 'Grant Attempts'}
            </button>
          </form>

          <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-2 text-xs">
            <h3 className="text-sm font-semibold text-[#C9A45C]">{isAr ? 'سجل المحاولات الأخيرة' : 'Recent Try-On Jobs'}</h3>
            {data.recentJobs.length === 0 ? (
              <p className="text-[#8F897E]">{isAr ? 'لا توجد محاولات مسجلة حتى الآن.' : 'No virtual try-on jobs yet.'}</p>
            ) : (
              <div className="space-y-1.5">
                {data.recentJobs.map((j) => (
                  <div key={j.id} className="flex flex-wrap justify-between gap-2 border-b border-[#F5F1E8]/5 py-1.5">
                    <span>{j.productName} ({j.colorName}) · <span className="font-mono text-[#8F897E]">{j.sessionKey}</span></span>
                    <span className={j.status === 'completed' ? 'text-emerald-300' : j.status === 'failed' ? 'text-red-300' : 'text-[#C9A45C]'}>{j.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

/* =========================================================================
 * 7. REAL REPORTS & AUDIT LOGS
 * ========================================================================= */
export const ReportsAuditPanel: React.FC<SharedPanelProps & { mode: 'reports' | 'audit' }> = ({
  lang,
  mode,
  products,
  commerceState,
}) => {
  const isAr = lang === 'ar';

  const metrics = useMemo(() => {
    const validOrders = commerceState.orders.filter((o) => o.status !== 'cancelled');
    const revenue = validOrders.reduce((s, o) => s + o.totalEgp, 0);
    const discounts = commerceState.couponUsage.reduce((s, u) => s + u.discountEgp, 0);
    const soldByProduct = new Map<string, { name: string; qty: number; rev: number }>();
    for (const o of validOrders) {
      for (const item of o.items) {
        const cur = soldByProduct.get(item.productId) || { name: isAr ? item.nameAr : item.nameEn, qty: 0, rev: 0 };
        cur.qty += item.quantity;
        cur.rev += item.unitPrice * item.quantity;
        soldByProduct.set(item.productId, cur);
      }
    }
    const lowStockCount = products.reduce(
      (sum, p) =>
        sum +
        p.variants.filter((v) => getVariantAvailability(commerceState, p.id, v.id).available <= commerceState.lowStockThreshold).length,
      0
    );
    const rewardsIssued = commerceState.rewardProgress.reduce((s, r) => s + r.issuedRewards.length, 0);
    return {
      orderCount: validOrders.length,
      revenue,
      discounts,
      lowStockCount,
      rewardsIssued,
      topProducts: Array.from(soldByProduct.values()).sort((a, b) => b.qty - a.qty),
    };
  }, [commerceState, products, isAr]);

  if (mode === 'audit') {
    return (
      <div className="bg-[#0F0E12] border hairline-ivory p-5 space-y-3">
        <h2 className="font-display text-2xl text-[#F5F1E8]">
          {isAr ? `سجل التدقيق والعمليات (${commerceState.auditLogs.length})` : `Platform Audit Logs (${commerceState.auditLogs.length})`}
        </h2>
        {commerceState.auditLogs.length === 0 ? (
          <p className="text-xs text-[#8F897E]">{isAr ? 'لا توجد عمليات مسجلة بعد.' : 'No audit entries yet.'}</p>
        ) : (
          <div className="space-y-1.5 max-h-[60vh] overflow-y-auto text-xs">
            {commerceState.auditLogs.map((l) => (
              <div key={l.id} className="border-b border-[#F5F1E8]/8 py-2 flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-mono text-[#C9A45C]">{l.action}</span>
                  <span className="mx-2 text-[#8F897E]">by {l.actor}</span>
                  <p className="text-[#C8C1B3] mt-0.5">{l.summary}</p>
                </div>
                <span className="text-[#8F897E] text-[10px]">{new Date(l.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
        <div className="bg-[#0F0E12] border hairline-ivory p-4"><p className="text-[#8F897E]">{isAr ? 'الطلبات الصالحة' : 'Valid Orders'}</p><p className="text-2xl font-mono text-[#F5F1E8]">{metrics.orderCount}</p></div>
        <div className="bg-[#0F0E12] border hairline-ivory p-4"><p className="text-[#8F897E]">{isAr ? 'إجمالي المبيعات' : 'Gross Sales'}</p><p className="text-lg font-mono text-[#C9A45C]">{formatEgp(metrics.revenue, lang)}</p></div>
        <div className="bg-[#0F0E12] border hairline-ivory p-4"><p className="text-[#8F897E]">{isAr ? 'أثر الخصومات' : 'Coupon Discounts'}</p><p className="text-lg font-mono text-[#F5F1E8]">{formatEgp(metrics.discounts, lang)}</p></div>
        <div className="bg-[#0F0E12] border hairline-ivory p-4"><p className="text-[#8F897E]">{isAr ? 'مكافآت صادرة' : 'Rewards Issued'}</p><p className="text-2xl font-mono text-emerald-300">{metrics.rewardsIssued}</p></div>
        <div className="bg-[#0F0E12] border hairline-ivory p-4"><p className="text-[#8F897E]">{isAr ? 'متغيرات منخفضة المخزون' : 'Low-Stock Variants'}</p><p className="text-2xl font-mono text-amber-300">{metrics.lowStockCount}</p></div>
      </div>

      <div className="bg-[#0F0E12] border hairline-gold p-5 space-y-3 text-xs">
        <h3 className="text-sm font-semibold text-[#C9A45C]">
          {isAr ? 'الأكثر مبيعاً (محسوب من الطلبات الفعلية فقط)' : 'Best Sellers (Computed from Real Orders Only)'}
        </h3>
        {metrics.topProducts.length === 0 ? (
          <p className="text-[#8F897E]">{isAr ? 'لا توجد مبيعات فعلية مسجلة حتى الآن — لا يتم عرض أرقام وهمية.' : 'No real orders recorded yet — zero fabricated figures are displayed.'}</p>
        ) : (
          <div className="divide-y divide-[#F5F1E8]/10">
            {metrics.topProducts.map((tp, i) => (
              <div key={i} className="py-2 flex justify-between">
                <span className="text-[#F5F1E8]">{tp.name}</span>
                <span className="font-mono text-[#C9A45C]">{tp.qty} pcs · {formatEgp(tp.rev, lang)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
