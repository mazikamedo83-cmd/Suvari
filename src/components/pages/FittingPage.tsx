import React, { useState } from 'react';
import { CalendarCheck, CheckCircle2, Clock, MapPin } from 'lucide-react';
import { Language, StorefrontRoute, StoreSettings } from '../../types/index.ts';
import { COPY } from '../../i18n/translations.ts';
import { submitCustomerInquiry } from '../../lib/firestoreService.ts';
import { SUVARI_MEDIA } from '../../data/seedCatalog.ts';
import { ImageWithFallback } from '../ImageWithFallback.tsx';

interface FittingPageProps {
  lang: Language;
  settings: StoreSettings | null;
  onNavigate: (route: StorefrontRoute) => void;
}

export const FittingPage: React.FC<FittingPageProps> = ({
  lang,
  settings,
  onNavigate,
}) => {
  const t = COPY[lang].fitting;
  const ct = COPY[lang].checkout;

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [suitType, setSuitType] = useState<string>(t.suitOptions[0]);
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredSlot, setPreferredSlot] = useState<string>(t.slots[1]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2 || phone.replace(/\D/g, '').length < 8) {
      setError(ct.validationError);
      return;
    }

    setSubmitting(true);
    try {
      const subject = `Fitting: ${suitType}${preferredDate ? ` · ${preferredDate}` : ''}`.slice(0, 160);
      const message = [
        `Appointment Request — ${suitType}`,
        `Date: ${preferredDate || 'Flexible'}`,
        `Preferred Window: ${preferredSlot}`,
        notes.trim() ? `Notes: ${notes.trim()}` : '',
      ]
        .filter(Boolean)
        .join('\n')
        .slice(0, 1500);

      await submitCustomerInquiry({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        subject,
        message,
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit booking.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-xl mx-auto px-5 md:px-8 py-24 text-center">
        <div className="bg-[#0F0E10] border hairline-gold p-10 md:p-14 space-y-6">
          <CheckCircle2 className="w-12 h-12 text-[#C9A45C] mx-auto" strokeWidth={1.3} />
          <p className="text-[11px] tracking-[0.26em] uppercase text-[#C9A45C]">
            {t.kicker}
          </p>
          <h1 className="font-display text-3xl md:text-4xl text-[#F5F1E8]">
            {t.successTitle}
          </h1>
          <p className="text-sm text-[#C8C1B3] leading-relaxed">{t.successBody}</p>
          <div className="border-y hairline-ivory py-4 text-xs text-[#C8C1B3] space-y-1.5">
            <p>{suitType}</p>
            {preferredDate && <p className="font-mono text-[#C9A45C]">{preferredDate} · {preferredSlot}</p>}
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'collections' })}
              className="px-7 py-3 bg-[#C9A45C] text-[#060505] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#DFBF7E] transition-colors cursor-pointer"
            >
              {COPY[lang].hero.primaryCta}
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'home' })}
              className="px-7 py-3 border hairline-gold text-xs tracking-[0.18em] uppercase text-[#F5F1E8] hover:bg-[#C9A45C]/10 transition-colors cursor-pointer"
            >
              {t.backHome}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-5 md:px-10 py-14 md:py-20">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
        {/* Left editorial showcase */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-8">
          <div className="space-y-4">
            <p className="text-[11px] tracking-[0.28em] uppercase text-[#C9A45C]">
              {t.kicker}
            </p>
            <h1 className="font-display text-4xl md:text-5xl text-[#F5F1E8] leading-[1.06]">
              {t.title}
            </h1>
            <p className="text-sm text-[#C8C1B3] leading-relaxed max-w-md">
              {t.subtitle}
            </p>
          </div>

          <div className="aspect-[4/5] w-full overflow-hidden border hairline-gold bg-[#0D0C0E]">
            <ImageWithFallback
              src={SUVARI_MEDIA.suitCuffModel}
              alt={t.title}
              loading="eager"
              className="w-full h-full object-cover object-top"
            />
          </div>

          <div className="border-t hairline-ivory pt-5 space-y-3 text-xs text-[#C8C1B3]">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#C9A45C] shrink-0 mt-0.5" />
              <div>
                <p className="text-[#8F897E] mb-0.5">{t.showroomLabel}</p>
                <p className="text-[#F5F1E8]">
                  {lang === 'ar'
                    ? settings?.addressAr || 'الزمالك، القاهرة، جمهورية مصر العربية'
                    : settings?.addressEn || 'Zamalek, Cairo, Egypt'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-[#C9A45C] shrink-0 mt-0.5" />
              <div>
                <p className="text-[#8F897E] mb-0.5">{t.hoursLabel}</p>
                <p className="text-[#F5F1E8]">{t.hoursValue}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right private booking form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-[#0E0D10] border hairline-gold p-7 md:p-11 flex flex-col justify-between gap-6"
        >
          <div className="space-y-6">
            <div className="flex items-center gap-3 border-b hairline-ivory pb-4">
              <CalendarCheck className="w-5 h-5 text-[#C9A45C]" strokeWidth={1.5} />
              <h2 className="font-display text-2xl text-[#F5F1E8]">{t.title}</h2>
            </div>

            {error && (
              <div className="bg-red-950/50 border border-red-500/40 px-4 py-3 text-xs text-red-200">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] tracking-[0.14em] uppercase text-[#8F897E] mb-2">
                  {ct.name} *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#080708] border hairline-ivory px-4 py-3 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] tracking-[0.14em] uppercase text-[#8F897E] mb-2">
                  {ct.phone} *
                </label>
                <input
                  required
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+20 100 000 0000"
                  className="w-full bg-[#080708] border hairline-ivory px-4 py-3 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none text-start"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] tracking-[0.14em] uppercase text-[#8F897E] mb-2">
                {ct.email}
              </label>
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#080708] border hairline-ivory px-4 py-3 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none text-start"
              />
            </div>

            <div>
              <label className="block text-[11px] tracking-[0.14em] uppercase text-[#8F897E] mb-2">
                {t.suitType}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {t.suitOptions.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setSuitType(option)}
                    className={`text-start px-3.5 py-2.5 text-xs border transition-colors cursor-pointer ${
                      suitType === option
                        ? 'border-[#C9A45C] bg-[#C9A45C]/12 text-[#F5F1E8]'
                        : 'border-[#F5F1E8]/14 text-[#C8C1B3] hover:border-[#F5F1E8]/35'
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] tracking-[0.14em] uppercase text-[#8F897E] mb-2">
                  {t.preferredDate}
                </label>
                <input
                  type="date"
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  className="w-full bg-[#080708] border hairline-ivory px-4 py-3 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] tracking-[0.14em] uppercase text-[#8F897E] mb-2">
                  {t.preferredSlot}
                </label>
                <select
                  value={preferredSlot}
                  onChange={(e) => setPreferredSlot(e.target.value)}
                  className="w-full bg-[#080708] border hairline-ivory px-4 py-3 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none cursor-pointer"
                >
                  {t.slots.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] tracking-[0.14em] uppercase text-[#8F897E] mb-2">
                {t.notes}
              </label>
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-[#080708] border hairline-ivory px-4 py-3 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none resize-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 bg-[#C9A45C] text-[#060505] text-xs font-semibold tracking-[0.22em] uppercase hover:bg-[#DFBF7E] transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting ? t.submitting : t.submit}
          </button>
        </form>
      </div>
    </div>
  );
};
