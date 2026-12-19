import React, { useMemo, useState } from 'react';
import { Archive, ArrowDown, ArrowUp, Plus, Trash2, Edit3, X } from 'lucide-react';
import {
  AdminProduct,
  AdminProductVariant,
  Category,
  Language,
  Model3dType,
  ProductStatus,
} from '../../types/index.ts';
import {
  adminArchiveProduct,
  adminSaveCategory,
  adminSaveProduct,
  slugify,
} from '../../lib/firestoreService.ts';
import { formatEgp } from '../../i18n/translations.ts';
import { ImageWithFallback } from '../ImageWithFallback.tsx';

interface AdminProductsTabProps {
  lang: Language;
  products: AdminProduct[];
  categories: Category[];
  onReload: () => Promise<void>;
}

const emptyVariant = (): AdminProductVariant => ({
  id: `v-${Math.random().toString(36).slice(2, 7)}`,
  colorNameAr: 'أسود أوبسيديان',
  colorNameEn: 'Obsidian Black',
  colorHex: '#121214',
  size: '50',
  skuSuffix: 'BLK-50',
  available: true,
  stock: 8,
});

export const AdminProductsTab: React.FC<AdminProductsTabProps> = ({
  lang,
  products,
  categories,
  onReload,
}) => {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Partial<AdminProduct> | null>(null);
  const [newImgUrl, setNewImgUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Category modal state
  const [catOpen, setCatOpen] = useState(false);
  const [catForm, setCatForm] = useState({
    slug: '',
    nameAr: '',
    nameEn: '',
    sortOrder: categories.length + 1,
    active: true,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!q) return true;
      return `${p.sku} ${p.nameAr} ${p.nameEn} ${p.categorySlug}`.toLowerCase().includes(q);
    });
  }, [products, search]);

  const startCreate = () => {
    const nextNum = String(products.length + 1).padStart(3, '0');
    setEditing({
      sku: `SUV-SUT-${nextNum}`,
      slug: '',
      categorySlug: categories[0]?.slug || 'bespoke-suits',
      nameAr: '',
      nameEn: '',
      descriptionAr: '',
      descriptionEn: '',
      materialAr: '',
      materialEn: '',
      craftNoteAr: '',
      craftNoteEn: '',
      costPrice: 0,
      sellingPrice: 0,
      stockQuantity: 10,
      soldCount: 0,
      status: 'active',
      featured: false,
      model3dType: 'none',
      model3dUrl: '',
      images: [],
      variants: [emptyVariant()],
    });
    setError('');
  };

  const generateSku = () => {
    if (!editing) return;
    const prefix = (editing.categorySlug || 'PRD').slice(0, 3).toUpperCase();
    const num = Math.floor(100 + Math.random() * 899);
    setEditing({ ...editing, sku: `SUV-${prefix}-${num}` });
  };

  const moveImage = (index: number, delta: number) => {
    if (!editing?.images) return;
    const next = [...editing.images];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setEditing({ ...editing, images: next });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setError('');
    if (!editing.nameAr?.trim() || !editing.nameEn?.trim() || !editing.sku?.trim()) {
      setError(lang === 'ar' ? 'يرجى إدخال الاسم العربي والإنجليزي ورمز SKU.' : 'Enter Arabic name, English name, and SKU.');
      return;
    }
    setSaving(true);
    try {
      await adminSaveProduct(
        {
          sku: editing.sku,
          slug: editing.slug || slugify(editing.nameEn),
          categorySlug: editing.categorySlug || 'bespoke-suits',
          nameAr: editing.nameAr,
          nameEn: editing.nameEn,
          descriptionAr: editing.descriptionAr,
          descriptionEn: editing.descriptionEn,
          craftNoteAr: editing.craftNoteAr,
          craftNoteEn: editing.craftNoteEn,
          materialAr: editing.materialAr,
          materialEn: editing.materialEn,
          costPrice: Number(editing.costPrice) || 0,
          sellingPrice: Number(editing.sellingPrice) || 0,
          compareAtPrice: editing.compareAtPrice ? Number(editing.compareAtPrice) : undefined,
          stockQuantity: Number(editing.stockQuantity) || 0,
          soldCount: Number(editing.soldCount) || 0,
          internalNotes: editing.internalNotes,
          supplierInfo: editing.supplierInfo,
          status: (editing.status as ProductStatus) || 'active',
          featured: Boolean(editing.featured),
          model3dType: (editing.model3dType as Model3dType) || 'none',
          model3dUrl: editing.model3dUrl || '',
          images: editing.images || [],
          variants: (editing.variants || []).map((v) => ({
            ...v,
            available: Number(v.stock) > 0,
          })),
        },
        editing.id
      );
      setEditing(null);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catForm.nameAr.trim() || !catForm.nameEn.trim()) return;
    await adminSaveCategory({
      slug: catForm.slug || slugify(catForm.nameEn),
      nameAr: catForm.nameAr,
      nameEn: catForm.nameEn,
      sortOrder: Number(catForm.sortOrder) || 0,
      active: catForm.active,
    });
    setCatOpen(false);
    setCatForm({ slug: '', nameAr: '', nameEn: '', sortOrder: categories.length + 2, active: true });
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl text-[#F5F1E8]">
            {lang === 'ar' ? 'إدارة المنتجات والفئات' : 'Products & Categories'}
          </h2>
          <p className="text-xs text-[#8F897E] mt-1">
            {lang === 'ar' ? `${products.length} منتج · ${categories.length} فئة` : `${products.length} products · ${categories.length} categories`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCatOpen(true)}
            className="px-4 py-2 border hairline-gold text-xs text-[#F5F1E8] hover:bg-[#C9A45C]/10 cursor-pointer"
          >
            {lang === 'ar' ? '+ فئة جديدة' : '+ New Category'}
          </button>
          <button
            type="button"
            onClick={startCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#C9A45C] text-[#09090B] text-xs font-semibold hover:bg-[#DFBF7E] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'منتج جديد' : 'Add Product'}</span>
          </button>
        </div>
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={lang === 'ar' ? 'ابحث برمز SKU أو الاسم...' : 'Search by SKU, name, or category...'}
        className="w-full max-w-md bg-[#0E0E12] border hairline-ivory px-3.5 py-2 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none"
      />

      {/* Product Table */}
      <div className="overflow-x-auto border hairline-ivory bg-[#111115]">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b hairline-ivory text-xs text-[#8F897E] text-start">
              <th className="py-3 px-4 font-medium text-start">{lang === 'ar' ? 'المنتج' : 'Product'}</th>
              <th className="py-3 px-3 font-medium text-start">SKU</th>
              <th className="py-3 px-3 font-medium text-start">{lang === 'ar' ? 'الفئة' : 'Category'}</th>
              <th className="py-3 px-3 font-medium text-end">{lang === 'ar' ? 'التكلفة' : 'Cost'}</th>
              <th className="py-3 px-3 font-medium text-end">{lang === 'ar' ? 'السعر' : 'Price'}</th>
              <th className="py-3 px-3 font-medium text-end">{lang === 'ar' ? 'المخزون' : 'Stock'}</th>
              <th className="py-3 px-3 font-medium text-start">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
              <th className="py-3 px-4 font-medium text-end">{lang === 'ar' ? 'إجراءات' : 'Actions'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F5F1E8]/8">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-[#17171D]">
                <td className="py-3 px-4">
                  <div className="flex items-center gap-3 min-w-[200px]">
                    <div className="w-11 h-9 bg-[#191920] shrink-0 overflow-hidden border hairline-ivory">
                      <ImageWithFallback src={p.images[0]} alt={p.nameEn} className="w-full h-full object-cover" />
                    </div>
                    <span className="text-[#F5F1E8] truncate max-w-[220px]">
                      {lang === 'ar' ? p.nameAr : p.nameEn}
                    </span>
                  </div>
                </td>
                <td className="py-3 px-3 font-mono text-xs text-[#C8C1B3] whitespace-nowrap">{p.sku}</td>
                <td className="py-3 px-3 text-xs text-[#8F897E] whitespace-nowrap">{p.categorySlug}</td>
                <td className="py-3 px-3 text-xs text-[#8F897E] text-end tabular-nums whitespace-nowrap">{formatEgp(p.costPrice, lang)}</td>
                <td className="py-3 px-3 text-xs text-[#C9A45C] font-semibold text-end tabular-nums whitespace-nowrap">{formatEgp(p.sellingPrice, lang)}</td>
                <td className="py-3 px-3 text-xs text-[#F5F1E8] text-end tabular-nums">{p.stockQuantity}</td>
                <td className="py-3 px-3 text-xs whitespace-nowrap">
                  <span className={p.status === 'active' ? 'text-emerald-400' : p.status === 'archived' ? 'text-[#8F897E]' : 'text-amber-400'}>
                    {p.status}
                  </span>
                </td>
                <td className="py-3 px-4 text-end whitespace-nowrap">
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => { setEditing(p); setError(''); }}
                      className="p-1.5 text-[#C8C1B3] hover:text-[#C9A45C] cursor-pointer"
                      aria-label="Edit"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {p.status !== 'archived' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminArchiveProduct(p.id, p.sku);
                          await onReload();
                        }}
                        className="p-1.5 text-[#8F897E] hover:text-red-400 cursor-pointer"
                        aria-label="Archive"
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="p-8 text-center text-xs text-[#8F897E]">
            {lang === 'ar' ? 'لا توجد منتجات.' : 'No products found.'}
          </div>
        )}
      </div>

      {/* Product Editor Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="w-full max-w-3xl bg-[#111115] border hairline-gold p-6 space-y-5 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b hairline-ivory pb-3">
              <h3 className="font-display text-2xl text-[#F5F1E8]">
                {editing.id ? (lang === 'ar' ? 'تعديل منتج' : 'Edit Product') : (lang === 'ar' ? 'إضافة منتج' : 'New Product')}
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="text-[#8F897E] hover:text-[#F5F1E8] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && <div className="bg-red-950/50 border border-red-500/40 p-3 text-xs text-red-200">{error}</div>}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#8F897E] mb-1">SKU</label>
                <div className="flex gap-1.5">
                  <input dir="ltr" value={editing.sku || ''} onChange={(e) => setEditing({ ...editing, sku: e.target.value.toUpperCase() })} className="w-full bg-[#0A0A0D] border hairline-ivory px-2.5 py-2 text-xs font-mono text-[#F5F1E8]" />
                  <button type="button" onClick={generateSku} className="px-2 border hairline-gold text-[11px] text-[#C9A45C] cursor-pointer shrink-0">Auto</button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-[#8F897E] mb-1">{lang === 'ar' ? 'الفئة' : 'Category'}</label>
                <select value={editing.categorySlug || 'bespoke-suits'} onChange={(e) => setEditing({ ...editing, categorySlug: e.target.value })} className="w-full bg-[#0A0A0D] border hairline-ivory px-2.5 py-2 text-xs text-[#F5F1E8]">
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>{lang === 'ar' ? c.nameAr : c.nameEn}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#8F897E] mb-1">{lang === 'ar' ? 'الحالة' : 'Status'}</label>
                <select value={editing.status || 'active'} onChange={(e) => setEditing({ ...editing, status: e.target.value as ProductStatus })} className="w-full bg-[#0A0A0D] border hairline-ivory px-2.5 py-2 text-xs text-[#F5F1E8]">
                  <option value="active">active</option>
                  <option value="draft">draft</option>
                  <option value="archived">archived</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#8F897E] mb-1">{lang === 'ar' ? 'الاسم بالعربية' : 'Arabic Name'} *</label>
                <input required value={editing.nameAr || ''} onChange={(e) => setEditing({ ...editing, nameAr: e.target.value })} className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-sm text-[#F5F1E8]" />
              </div>
              <div>
                <label className="block text-[11px] text-[#8F897E] mb-1">{lang === 'ar' ? 'الاسم بالإنجليزية' : 'English Name'} *</label>
                <input required dir="ltr" value={editing.nameEn || ''} onChange={(e) => setEditing({ ...editing, nameEn: e.target.value })} className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-sm text-[#F5F1E8]" />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <textarea rows={2} value={editing.descriptionAr || ''} onChange={(e) => setEditing({ ...editing, descriptionAr: e.target.value })} placeholder="الوصف بالعربية" className="bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]" />
              <textarea rows={2} dir="ltr" value={editing.descriptionEn || ''} onChange={(e) => setEditing({ ...editing, descriptionEn: e.target.value })} placeholder="English description" className="bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]" />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] text-[#8F897E] mb-1">{lang === 'ar' ? 'سعر الشراء' : 'Cost (EGP)'}</label>
                <input type="number" min={0} value={editing.costPrice ?? 0} onChange={(e) => setEditing({ ...editing, costPrice: Number(e.target.value) })} className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs tabular-nums text-[#F5F1E8]" />
              </div>
              <div>
                <label className="block text-[11px] text-[#8F897E] mb-1">{lang === 'ar' ? 'سعر البيع' : 'Selling (EGP)'}</label>
                <input type="number" min={0} value={editing.sellingPrice ?? 0} onChange={(e) => setEditing({ ...editing, sellingPrice: Number(e.target.value) })} className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs tabular-nums text-[#F5F1E8]" />
              </div>
              <div>
                <label className="block text-[11px] text-[#8F897E] mb-1">{lang === 'ar' ? 'قبل الخصم' : 'Compare At'}</label>
                <input type="number" min={0} value={editing.compareAtPrice ?? ''} onChange={(e) => setEditing({ ...editing, compareAtPrice: e.target.value ? Number(e.target.value) : undefined })} className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs tabular-nums text-[#F5F1E8]" />
              </div>
              <div>
                <label className="block text-[11px] text-[#8F897E] mb-1">{lang === 'ar' ? 'المخزون' : 'Stock Qty'}</label>
                <input type="number" min={0} value={editing.stockQuantity ?? 0} onChange={(e) => setEditing({ ...editing, stockQuantity: Number(e.target.value) })} className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs tabular-nums text-[#F5F1E8]" />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input value={editing.supplierInfo || ''} onChange={(e) => setEditing({ ...editing, supplierInfo: e.target.value })} placeholder={lang === 'ar' ? 'بيانات المورد (خاص بالإدارة)' : 'Supplier info (admin-only)'} className="bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]" />
              <input value={editing.internalNotes || ''} onChange={(e) => setEditing({ ...editing, internalNotes: e.target.value })} placeholder={lang === 'ar' ? 'ملاحظات داخلية (خاصة بالإدارة)' : 'Internal notes (admin-only)'} className="bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[11px] text-[#8F897E] mb-1">{lang === 'ar' ? 'المعاينة ثلاثية الأبعاد' : '3D Studio Type'}</label>
                <select value={editing.model3dType || 'none'} onChange={(e) => setEditing({ ...editing, model3dType: e.target.value as Model3dType })} className="w-full bg-[#0A0A0D] border hairline-ivory px-2.5 py-2 text-xs text-[#F5F1E8]">
                  <option value="none">None</option>
                  <option value="belt">Belt</option>
                  <option value="necktie">Necktie</option>
                  <option value="cufflinks">Cufflinks</option>
                  <option value="lapel_pin">Lapel Pin</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#8F897E] mb-1">GLB URL (Optional)</label>
                <input dir="ltr" value={editing.model3dUrl || ''} onChange={(e) => setEditing({ ...editing, model3dUrl: e.target.value })} placeholder="https://..." className="w-full bg-[#0A0A0D] border hairline-ivory px-2.5 py-2 text-xs text-[#F5F1E8]" />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#F5F1E8] pb-2 cursor-pointer">
                <input type="checkbox" checked={Boolean(editing.featured)} onChange={(e) => setEditing({ ...editing, featured: e.target.checked })} className="accent-[#C9A45C]" />
                <span>{lang === 'ar' ? 'منتج مميز بالرئيسية' : 'Featured on Homepage'}</span>
              </label>
            </div>

            {/* Image Ordering */}
            <div className="border-t hairline-ivory pt-4 space-y-2">
              <p className="text-xs text-[#C9A45C] font-semibold">{lang === 'ar' ? 'صور المنتج (قابلة لإعادة الترتيب)' : 'Product Images (Ordered)'}</p>
              <div className="flex gap-2">
                <input dir="ltr" value={newImgUrl} onChange={(e) => setNewImgUrl(e.target.value)} placeholder="https://... or /src/assets/images/..." className="flex-1 bg-[#0A0A0D] border hairline-ivory px-3 py-1.5 text-xs text-[#F5F1E8]" />
                <button
                  type="button"
                  onClick={() => {
                    if (!newImgUrl.trim()) return;
                    setEditing({ ...editing, images: [...(editing.images || []), newImgUrl.trim()].slice(0, 10) });
                    setNewImgUrl('');
                  }}
                  className="px-3 py-1.5 border hairline-gold text-xs text-[#F5F1E8] cursor-pointer"
                >
                  + Add
                </button>
              </div>
              <div className="space-y-1.5">
                {(editing.images || []).map((img, i) => (
                  <div key={i} className="flex items-center gap-2 bg-[#0A0A0D] border hairline-ivory p-2 text-xs">
                    <div className="w-10 h-8 overflow-hidden shrink-0">
                      <ImageWithFallback src={img} alt="preview" className="w-full h-full object-cover" />
                    </div>
                    <span className="flex-1 truncate font-mono text-[#C8C1B3]" dir="ltr">{img}</span>
                    <button type="button" onClick={() => moveImage(i, -1)} className="p-1 text-[#8F897E] hover:text-[#F5F1E8] cursor-pointer"><ArrowUp className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => moveImage(i, 1)} className="p-1 text-[#8F897E] hover:text-[#F5F1E8] cursor-pointer"><ArrowDown className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => setEditing({ ...editing, images: (editing.images || []).filter((_, idx) => idx !== i) })} className="p-1 text-red-400 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            </div>

            {/* Variants */}
            <div className="border-t hairline-ivory pt-4 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs text-[#C9A45C] font-semibold">{lang === 'ar' ? 'الألوان والمقاسات' : 'Color & Size Variants'}</p>
                <button
                  type="button"
                  onClick={() => setEditing({ ...editing, variants: [...(editing.variants || []), emptyVariant()].slice(0, 12) })}
                  className="text-xs text-[#C9A45C] cursor-pointer"
                >
                  + Add Variant
                </button>
              </div>
              <div className="space-y-2">
                {(editing.variants || []).map((v, idx) => (
                  <div key={v.id} className="grid grid-cols-12 gap-2 items-center bg-[#0A0A0D] border hairline-ivory p-2">
                    <input type="color" value={v.colorHex} onChange={(e) => {
                      const next = [...(editing.variants || [])]; next[idx] = { ...v, colorHex: e.target.value }; setEditing({ ...editing, variants: next });
                    }} className="col-span-1 h-7 w-full bg-transparent cursor-pointer" />
                    <input value={v.colorNameAr} onChange={(e) => {
                      const next = [...(editing.variants || [])]; next[idx] = { ...v, colorNameAr: e.target.value }; setEditing({ ...editing, variants: next });
                    }} placeholder="لون" className="col-span-3 bg-[#111115] border hairline-ivory px-2 py-1 text-xs text-[#F5F1E8]" />
                    <input value={v.colorNameEn} onChange={(e) => {
                      const next = [...(editing.variants || [])]; next[idx] = { ...v, colorNameEn: e.target.value }; setEditing({ ...editing, variants: next });
                    }} placeholder="Color" className="col-span-3 bg-[#111115] border hairline-ivory px-2 py-1 text-xs text-[#F5F1E8]" />
                    <input value={v.size} onChange={(e) => {
                      const next = [...(editing.variants || [])]; next[idx] = { ...v, size: e.target.value }; setEditing({ ...editing, variants: next });
                    }} placeholder="Size" className="col-span-2 bg-[#111115] border hairline-ivory px-2 py-1 text-xs text-[#F5F1E8]" />
                    <input type="number" min={0} value={v.stock} onChange={(e) => {
                      const next = [...(editing.variants || [])]; next[idx] = { ...v, stock: Number(e.target.value) }; setEditing({ ...editing, variants: next });
                    }} placeholder="Qty" className="col-span-2 bg-[#111115] border hairline-ivory px-2 py-1 text-xs tabular-nums text-[#F5F1E8]" />
                    <button type="button" onClick={() => setEditing({ ...editing, variants: (editing.variants || []).filter((_, i) => i !== idx) })} className="col-span-1 flex justify-center text-red-400 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t hairline-ivory pt-4">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 border hairline-ivory text-xs text-[#C8C1B3] cursor-pointer">
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" disabled={saving} className="px-6 py-2 bg-[#C9A45C] text-[#09090B] text-xs font-semibold hover:bg-[#DFBF7E] cursor-pointer disabled:opacity-50">
                {saving ? '...' : lang === 'ar' ? 'حفظ المنتج' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Category Modal */}
      {catOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form onSubmit={handleSaveCategory} className="w-full max-w-md bg-[#111115] border hairline-gold p-6 space-y-4">
            <h3 className="font-display text-2xl text-[#F5F1E8]">{lang === 'ar' ? 'إضافة فئة جديدة' : 'New Category'}</h3>
            <div className="space-y-1.5">
              <p className="text-[11px] text-[#8F897E]">
                {lang === 'ar' ? 'إضافة سريعة:' : 'Quick presets:'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { slug: 'accessories', ar: 'إكسسوارات', en: 'Accessories' },
                  { slug: 'belts', ar: 'أحزمة جلدية', en: 'Leather Belts' },
                  { slug: 'neckties', ar: 'ربطات عنق', en: 'Silk Neckties' },
                  { slug: 'cufflinks', ar: 'أزرار أكمام', en: 'Cufflinks' },
                ].map((preset) => (
                  <button
                    key={preset.slug}
                    type="button"
                    onClick={() =>
                      setCatForm({ ...catForm, slug: preset.slug, nameAr: preset.ar, nameEn: preset.en })
                    }
                    className="px-2.5 py-1 border hairline-ivory text-[11px] text-[#C8C1B3] hover:border-[#C9A45C] hover:text-[#C9A45C] cursor-pointer"
                  >
                    {lang === 'ar' ? preset.ar : preset.en}
                  </button>
                ))}
              </div>
            </div>
            <input required value={catForm.nameAr} onChange={(e) => setCatForm({ ...catForm, nameAr: e.target.value })} placeholder="الاسم بالعربية" className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-sm text-[#F5F1E8]" />
            <input required dir="ltr" value={catForm.nameEn} onChange={(e) => setCatForm({ ...catForm, nameEn: e.target.value, slug: slugify(e.target.value) })} placeholder="English Name" className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-sm text-[#F5F1E8]" />
            <input dir="ltr" value={catForm.slug} onChange={(e) => setCatForm({ ...catForm, slug: slugify(e.target.value) })} placeholder="slug" className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs font-mono text-[#F5F1E8]" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCatOpen(false)} className="px-4 py-2 border hairline-ivory text-xs text-[#C8C1B3] cursor-pointer">Cancel</button>
              <button type="submit" className="px-5 py-2 bg-[#C9A45C] text-[#09090B] text-xs font-semibold cursor-pointer">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
