import React, { useState } from 'react';
import { PackageCheck, Search } from 'lucide-react';
import { Language, OrderStatus, OrderTracking } from '../../types/index.ts';
import { COPY } from '../../i18n/translations.ts';
import { lookupOrderTracking } from '../../lib/firestoreService.ts';
import { trackDemoOrder } from '../../lib/demoCmsClient.ts';

interface OrderTrackingPageProps {
  lang: Language;
  initialOrderNumber?: string;
  initialPhoneLast4?: string;
}

const ORDERED_STEPS: OrderStatus[] = ['pending', 'confirmed', 'shipped', 'delivered'];

export const OrderTrackingPage: React.FC<OrderTrackingPageProps> = ({
  lang,
  initialOrderNumber = '',
  initialPhoneLast4 = '',
}) => {
  const t = COPY[lang].track;
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [phoneLast4, setPhoneLast4] = useState(initialPhoneLast4);
  const [result, setResult] = useState<OrderTracking | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const demoHit = await trackDemoOrder(orderNumber, phoneLast4);
      if (demoHit) {
        setResult(demoHit as OrderTracking);
        return;
      }
      const res = await lookupOrderTracking(orderNumber, phoneLast4);
      if (res.rateLimited) {
        setError(
          lang === 'ar'
            ? `تم تجاوز عدد المحاولات المسموح بها. يرجى الانتظار ${res.retryAfterSec ?? 60} ثانية.`
            : `Too many lookup attempts. Please wait ${res.retryAfterSec ?? 60} seconds.`
        );
      } else if (!res.data) {
        setError(t.notFound);
      } else {
        setResult(res.data);
      }
    } catch {
      setError(t.notFound);
    } finally {
      setLoading(false);
    }
  };

  const activeIdx = result ? ORDERED_STEPS.indexOf(result.status) : -1;

  return (
    <div className="max-w-3xl mx-auto px-5 md:px-8 py-14 md:py-20">
      <div className="mb-10 text-center">
        <h1 className="font-display text-4xl text-[#F5F1E8] mb-2">{t.title}</h1>
        <p className="text-sm text-[#8F897E]">{t.subtitle}</p>
      </div>

      <form
        onSubmit={handleLookup}
        className="bg-[#111115] border hairline-gold p-6 md:p-8 grid grid-cols-1 md:grid-cols-12 gap-4"
      >
        <div className="md:col-span-6">
          <label className="block text-xs text-[#C8C1B3] mb-1.5">{t.orderNumber}</label>
          <input
            required
            dir="ltr"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
            placeholder="SUV-123456AB"
            className="w-full bg-[#0A0A0D] border hairline-ivory px-3.5 py-2.5 text-sm font-mono text-[#F5F1E8] focus:border-[#C9A45C] outline-none"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-xs text-[#C8C1B3] mb-1.5">{t.phoneLast4}</label>
          <input
            required
            dir="ltr"
            maxLength={4}
            value={phoneLast4}
            onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="1234"
            className="w-full bg-[#0A0A0D] border hairline-ivory px-3.5 py-2.5 text-sm font-mono text-[#F5F1E8] focus:border-[#C9A45C] outline-none"
          />
        </div>
        <div className="md:col-span-3 flex items-end">
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-[#C9A45C] text-[#09090B] text-sm font-semibold hover:bg-[#DFBF7E] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Search className="w-4 h-4" />
            <span>{t.submit}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="mt-6 border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200 text-center">
          {error}
        </div>
      )}

      {result && (
        <div className="mt-8 bg-[#111115] border hairline-gold p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b hairline-ivory pb-4">
            <div className="flex items-center gap-3">
              <PackageCheck className="w-6 h-6 text-[#C9A45C]" />
              <div>
                <p className="font-mono text-sm text-[#C9A45C]">{result.orderNumber}</p>
                <p className="text-sm text-[#F5F1E8]">
                  {lang === 'ar' ? result.governorateNameAr : result.governorateNameEn}
                </p>
              </div>
            </div>
            <div className="text-sm font-semibold text-[#F5F1E8]">
              {t.statuses[result.status]}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-center border-b hairline-ivory pb-5">
            <div>
              <p className="text-xs text-[#8F897E] mb-1">{t.itemsCount}</p>
              <p className="text-base font-semibold text-[#F5F1E8] tabular-nums">{result.itemCount}</p>
            </div>
            <div>
              <p className="text-xs text-[#8F897E] mb-1">{t.eta}</p>
              <p className="text-sm text-[#F5F1E8]">
                {lang === 'ar' ? result.etaAr || '—' : result.etaEn || '—'}
              </p>
            </div>
          </div>

          {/* Progress Steps */}
          {result.status !== 'cancelled' && (
            <div className="grid grid-cols-4 gap-2">
              {ORDERED_STEPS.map((step, i) => (
                <div key={step} className="text-center">
                  <div
                    className={`h-1 mb-2 ${
                      i <= activeIdx ? 'bg-[#C9A45C]' : 'bg-[#26262F]'
                    }`}
                  />
                  <span
                    className={`text-[11px] ${
                      i <= activeIdx ? 'text-[#F5F1E8] font-medium' : 'text-[#8F897E]'
                    }`}
                  >
                    {t.statuses[step]}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Status History Log */}
          <div>
            <h3 className="text-xs text-[#C9A45C] font-semibold mb-3">{t.timeline}</h3>
            <ul className="space-y-3">
              {result.statusHistory.map((h, i) => (
                <li key={i} className="flex justify-between gap-4 text-xs border-b hairline-ivory pb-2.5">
                  <div>
                    <p className="text-[#F5F1E8] font-medium">{t.statuses[h.status]}</p>
                    <p className="text-[#8F897E] mt-0.5">{lang === 'ar' ? h.noteAr : h.noteEn}</p>
                  </div>
                  <span className="font-mono text-[#8F897E] shrink-0" dir="ltr">
                    {new Date(h.at).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
