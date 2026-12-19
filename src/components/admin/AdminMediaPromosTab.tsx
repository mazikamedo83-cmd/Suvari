import React, { useRef, useState } from 'react';
import { Camera, Plus, Trash2, Upload } from 'lucide-react';
import { Language, MediaAsset, Promotion, StoreSettings } from '../../types/index.ts';
import {
  adminDeleteMedia,
  adminDeletePromotion,
  adminRegisterMediaUrl,
  adminSavePromotion,
  adminSaveSettings,
  adminUploadMediaFile,
} from '../../lib/firestoreService.ts';
import { ImageWithFallback } from '../ImageWithFallback.tsx';

interface AdminMediaPromosTabProps {
  lang: Language;
  mode: 'media' | 'promotions';
  media: MediaAsset[];
  promotions: Promotion[];
  settings: StoreSettings | null;
  onReload: () => Promise<void>;
}

export const AdminMediaPromosTab: React.FC<AdminMediaPromosTabProps> = ({
  lang,
  mode,
  media,
  promotions,
  settings,
  onReload,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [slot, setSlot] = useState<MediaAsset['slot']>('product');
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualName, setManualName] = useState('');

  // Promotions state
  const [promoForm, setPromoForm] = useState({
    code: '',
    titleAr: '',
    titleEn: '',
    type: 'percentage' as 'percentage' | 'fixed',
    value: 10,
    minOrderEgp: 500,
    startsAt: '',
    endsAt: '',
    active: true,
  });

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setMsg('');
    try {
      for (const file of Array.from(files)) {
        await adminUploadMediaFile(file, slot);
      }
      setMsg(lang === 'ar' ? 'تم رفع الصور بنجاح.' : 'Images uploaded successfully.');
      await onReload();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  if (mode === 'promotions') {
    const handleAddPromo = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!promoForm.code.trim() || !promoForm.titleAr.trim() || !promoForm.titleEn.trim()) return;
      await adminSavePromotion({
        code: promoForm.code.toUpperCase(),
        titleAr: promoForm.titleAr,
        titleEn: promoForm.titleEn,
        type: promoForm.type,
        value: Number(promoForm.value) || 0,
        minOrderEgp: Number(promoForm.minOrderEgp) || 0,
        startsAt: promoForm.startsAt || undefined,
        endsAt: promoForm.endsAt || undefined,
        active: promoForm.active,
        usageCount: 0,
      });
      setPromoForm({ code: '', titleAr: '', titleEn: '', type: 'percentage', value: 10, minOrderEgp: 500, startsAt: '', endsAt: '', active: true });
      await onReload();
    };

    return (
      <div className="space-y-6">
        <h2 className="font-display text-3xl text-[#F5F1E8]">
          {lang === 'ar' ? 'الخصومات وأكواد الكوبون' : 'Promotions & Coupons'}
        </h2>

        <form onSubmit={handleAddPromo} className="bg-[#111115] border hairline-gold p-5 grid grid-cols-1 md:grid-cols-4 gap-3">
          <input required dir="ltr" value={promoForm.code} onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value.toUpperCase() })} placeholder="CODE (e.g. EID15)" className="bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs font-mono text-[#F5F1E8]" />
          <input required value={promoForm.titleAr} onChange={(e) => setPromoForm({ ...promoForm, titleAr: e.target.value })} placeholder="عنوان العرض بالعربية" className="bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]" />
          <input required dir="ltr" value={promoForm.titleEn} onChange={(e) => setPromoForm({ ...promoForm, titleEn: e.target.value })} placeholder="English title" className="bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]" />
          <select value={promoForm.type} onChange={(e) => setPromoForm({ ...promoForm, type: e.target.value as 'percentage' | 'fixed' })} className="bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]">
            <option value="percentage">Percentage (%)</option>
            <option value="fixed">Fixed (EGP)</option>
          </select>
          <input type="number" min={1} value={promoForm.value} onChange={(e) => setPromoForm({ ...promoForm, value: Number(e.target.value) })} placeholder="Value" className="bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs tabular-nums text-[#F5F1E8]" />
          <input type="number" min={0} value={promoForm.minOrderEgp} onChange={(e) => setPromoForm({ ...promoForm, minOrderEgp: Number(e.target.value) })} placeholder="Min Order EGP" className="bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs tabular-nums text-[#F5F1E8]" />
          <input type="date" value={promoForm.endsAt} onChange={(e) => setPromoForm({ ...promoForm, endsAt: e.target.value })} className="bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]" />
          <button type="submit" className="inline-flex items-center justify-center gap-1.5 bg-[#C9A45C] text-[#09090B] text-xs font-semibold hover:bg-[#DFBF7E] cursor-pointer py-2">
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'إضافة كوبون' : 'Create Coupon'}</span>
          </button>
        </form>

        <div className="overflow-x-auto border hairline-ivory bg-[#111115]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b hairline-ivory text-xs text-[#8F897E]">
                <th className="py-3 px-4 text-start font-medium">Code</th>
                <th className="py-3 px-3 text-start font-medium">{lang === 'ar' ? 'الوصف' : 'Title'}</th>
                <th className="py-3 px-3 text-end font-medium">{lang === 'ar' ? 'القيمة' : 'Discount'}</th>
                <th className="py-3 px-3 text-end font-medium">{lang === 'ar' ? 'الحد الأدنى' : 'Min EGP'}</th>
                <th className="py-3 px-3 text-start font-medium">{lang === 'ar' ? 'الحالة' : 'Active'}</th>
                <th className="py-3 px-4 text-end font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F1E8]/8">
              {promotions.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4 font-mono text-xs text-[#C9A45C] font-semibold">{p.code}</td>
                  <td className="py-3 px-3 text-xs text-[#F5F1E8]">{lang === 'ar' ? p.titleAr : p.titleEn}</td>
                  <td className="py-3 px-3 text-xs text-end tabular-nums text-[#F5F1E8]">
                    {p.type === 'percentage' ? `${p.value}%` : `${p.value} EGP`}
                  </td>
                  <td className="py-3 px-3 text-xs text-end tabular-nums text-[#8F897E]">{p.minOrderEgp}</td>
                  <td className="py-3 px-3 text-xs">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminSavePromotion({ ...p, active: !p.active }, p.id);
                        await onReload();
                      }}
                      className={`px-2.5 py-1 border text-[11px] cursor-pointer ${p.active ? 'border-emerald-500/40 text-emerald-300' : 'border-[#F5F1E8]/20 text-[#8F897E]'}`}
                    >
                      {p.active ? 'Active' : 'Paused'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-end">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminDeletePromotion(p.id);
                        await onReload();
                      }}
                      className="text-red-400 hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl text-[#F5F1E8]">
            {lang === 'ar' ? 'مكتبة الوسائط والبنرات' : 'Media Library & Banners'}
          </h2>
          <p className="text-xs text-[#8F897E] mt-1">
            {lang === 'ar' ? 'تُخزن الصور في Firebase Storage وتُحفظ الروابط فقط في قاعدة البيانات.' : 'Images upload to Firebase Storage; only secure URLs and metadata are stored in Firestore.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select value={slot} onChange={(e) => setSlot(e.target.value as MediaAsset['slot'])} className="bg-[#0E0E12] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]">
            <option value="product">Product</option>
            <option value="hero">Hero Banner</option>
            <option value="logo">Logo</option>
            <option value="category">Category</option>
          </select>

          <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handleFiles(e.target.files)} />
          <input ref={cameraRef} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="hidden" onChange={(e) => handleFiles(e.target.files)} />

          <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#C9A45C] text-[#09090B] text-xs font-semibold cursor-pointer disabled:opacity-50">
            <Upload className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'رفع صور' : 'Upload Files'}</span>
          </button>
          <button type="button" disabled={uploading} onClick={() => cameraRef.current?.click()} className="inline-flex items-center gap-1.5 px-3.5 py-2 border hairline-gold text-xs text-[#F5F1E8] cursor-pointer disabled:opacity-50">
            <Camera className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'كاميرا' : 'Camera'}</span>
          </button>
        </div>
      </div>

      {msg && <div className="bg-[#17171D] border hairline-gold px-4 py-2.5 text-xs text-[#C9A45C]">{msg}</div>}

      {/* Register external HTTPS URL */}
      <div className="flex flex-col sm:flex-row gap-2 bg-[#111115] border hairline-ivory p-4">
        <input dir="ltr" value={manualUrl} onChange={(e) => setManualUrl(e.target.value)} placeholder="https://..." className="flex-1 bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]" />
        <input value={manualName} onChange={(e) => setManualName(e.target.value)} placeholder="Asset name" className="sm:w-48 bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]" />
        <button
          type="button"
          onClick={async () => {
            setMsg('');
            try {
              await adminRegisterMediaUrl(manualUrl, manualName || 'asset.jpg', slot);
              setManualUrl('');
              setManualName('');
              await onReload();
            } catch (err) {
              setMsg(err instanceof Error ? err.message : 'Invalid URL.');
            }
          }}
          className="px-4 py-2 border hairline-gold text-xs text-[#F5F1E8] cursor-pointer"
        >
          {lang === 'ar' ? 'إضافة رابط' : 'Register URL'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {media.map((asset) => (
          <div key={asset.id} className="bg-[#111115] border hairline-ivory overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-[#181820] overflow-hidden">
              <ImageWithFallback src={asset.url} alt={asset.fileName} className="w-full h-full object-cover" />
            </div>
            <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs text-[#F5F1E8] truncate font-mono">{asset.fileName}</p>
                <p className="text-[11px] text-[#8F897E]">{asset.slot}</p>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-2 border-t hairline-ivory">
                <button
                  type="button"
                  onClick={async () => {
                    if (!settings) return;
                    await adminSaveSettings({ ...settings, heroImageUrl: asset.url });
                    setMsg(lang === 'ar' ? 'تم تعيين الصورة كواجهة رئيسية.' : 'Updated homepage hero banner.');
                    await onReload();
                  }}
                  className="px-2 py-1 border hairline-ivory text-[10px] text-[#C8C1B3] hover:text-[#C9A45C] cursor-pointer"
                >
                  Set Hero
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!settings) return;
                    await adminSaveSettings({ ...settings, logoUrl: asset.url });
                    setMsg(lang === 'ar' ? 'تم تعيين الشعار الرسمي.' : 'Updated official brand logo.');
                    await onReload();
                  }}
                  className="px-2 py-1 border hairline-ivory text-[10px] text-[#C8C1B3] hover:text-[#C9A45C] cursor-pointer"
                >
                  Set Logo
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await adminDeleteMedia(asset);
                    await onReload();
                  }}
                  className="ms-auto text-red-400 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
