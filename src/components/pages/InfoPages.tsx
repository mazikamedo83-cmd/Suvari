import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Language, StorefrontRoute, StoreSettings } from '../../types/index.ts';
import { COPY } from '../../i18n/translations.ts';
import { submitCustomerInquiry } from '../../lib/firestoreService.ts';
import { SUVARI_MEDIA } from '../../data/seedCatalog.ts';
import { ImageWithFallback } from '../ImageWithFallback.tsx';

export const OrderConfirmationPage: React.FC<{
  lang: Language;
  orderNumber: string;
  phoneLast4: string;
  onNavigate: (route: StorefrontRoute) => void;
}> = ({ lang, orderNumber, phoneLast4, onNavigate }) => {
  const t = COPY[lang].confirmation;
  return (
    <div className="max-w-xl mx-auto px-5 md:px-8 py-20 text-center">
      <div className="bg-[#111115] border hairline-gold p-8 md:p-12 space-y-6">
        <CheckCircle2 className="w-12 h-12 text-[#C9A45C] mx-auto" strokeWidth={1.5} />
        <h1 className="font-display text-3xl md:text-4xl text-[#F5F1E8]">{t.title}</h1>
        <p className="text-sm text-[#C8C1B3] leading-relaxed">{t.subtitle}</p>
        <div className="border-y hairline-ivory py-5 grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-[#8F897E] mb-1">{t.orderNumber}</p>
            <p className="font-mono text-base text-[#C9A45C] font-semibold" dir="ltr">{orderNumber}</p>
          </div>
          <div>
            <p className="text-xs text-[#8F897E] mb-1">{t.phoneVerify}</p>
            <p className="font-mono text-base text-[#F5F1E8]" dir="ltr">{phoneLast4}</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'track' })}
            className="px-6 py-3 bg-[#C9A45C] text-[#09090B] text-sm font-semibold hover:bg-[#DFBF7E] cursor-pointer"
          >
            {t.trackCta}
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'collections' })}
            className="px-6 py-3 border hairline-gold text-sm text-[#F5F1E8] hover:bg-[#C9A45C]/10 cursor-pointer"
          >
            {t.continueShopping}
          </button>
        </div>
      </div>
    </div>
  );
};

export const AboutPage: React.FC<{ lang: Language }> = ({ lang }) => {
  const t = COPY[lang].pages;
  return (
    <div className="max-w-5xl mx-auto px-5 md:px-8 py-14 md:py-20 space-y-10">
      <h1 className="font-display text-4xl md:text-5xl text-[#F5F1E8]">{t.aboutTitle}</h1>
      <div className="aspect-[16/9] overflow-hidden border hairline-gold">
        <ImageWithFallback
          src={SUVARI_MEDIA.jacketHero}
          alt={t.aboutTitle}
          className="w-full h-full object-cover object-center"
        />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-[15px] text-[#C8C1B3] leading-relaxed">
        {t.aboutBody.map((para, i) => (
          <p key={i}>{para}</p>
        ))}
      </div>
    </div>
  );
};

export const ContactPage: React.FC<{ lang: Language; settings: StoreSettings | null }> = ({
  lang,
  settings,
}) => {
  const t = COPY[lang].pages;
  const ct = COPY[lang].checkout;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || message.trim().length < 5) return;
    setSending(true);
    try {
      await submitCustomerInquiry({ name, email, phone, subject, message });
      setSent(true);
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-5 md:px-8 py-14 md:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10">
      <div className="lg:col-span-5 space-y-5">
        <h1 className="font-display text-4xl text-[#F5F1E8]">{t.contactTitle}</h1>
        <p className="text-sm text-[#C8C1B3] leading-relaxed">{t.contactSubtitle}</p>
        <div className="border-t hairline-ivory pt-5 space-y-3 text-sm text-[#C8C1B3]">
          <p>{lang === 'ar' ? settings?.addressAr || 'الزمالك، القاهرة، مصر' : settings?.addressEn || 'Zamalek, Cairo, Egypt'}</p>
          <p dir="ltr" className="text-start">{settings?.contactPhone || '+20 100 000 0000'}</p>
          <p dir="ltr" className="text-start">{settings?.contactEmail || 'atelier@suvari-egypt.com'}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="lg:col-span-7 bg-[#111115] border hairline-gold p-6 md:p-8 space-y-4">
        {sent && (
          <div className="bg-[#C9A45C]/15 border hairline-gold px-4 py-3 text-xs text-[#F5F1E8]">
            {t.messageSent}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder={ct.name} className="bg-[#0A0A0D] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none" />
          <input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={ct.phone} className="bg-[#0A0A0D] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none text-start" />
        </div>
        <input type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={ct.email} className="w-full bg-[#0A0A0D] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none text-start" />
        <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t.subject} className="w-full bg-[#0A0A0D] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none" />
        <textarea required rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t.message} className="w-full bg-[#0A0A0D] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none resize-none" />
        <button type="submit" disabled={sending} className="px-6 py-3 bg-[#C9A45C] text-[#09090B] text-sm font-semibold hover:bg-[#DFBF7E] cursor-pointer disabled:opacity-50">
          {t.sendMessage}
        </button>
      </form>
    </div>
  );
};

export const PolicyPage: React.FC<{
  lang: Language;
  type: 'terms' | 'privacy' | 'returns';
}> = ({ lang, type }) => {
  const t = COPY[lang].pages;
  const content = {
    terms: {
      title: t.termsTitle,
      ar: [
        'تُعرض جميع الأسعار بالجنيه المصري (EGP) وتشمل ضريبة القيمة المضافة حيثما ينطبق.',
        'يُعتمد الطلب نهائياً بعد تأكيده هاتفياً من فريق سوفاري قبل الشحن إلى المحافظة المحددة.',
        'تحتفظ سوفاري بحق تعديل الأسعار أو توافر المخزون قبل تأكيد الطلب.',
      ],
      en: [
        'All prices are listed in Egyptian Pounds (EGP).',
        'Orders are confirmed by our Cairo team prior to dispatch to the selected governorate.',
        'SUVARI reserves the right to adjust pricing or availability prior to order confirmation.',
      ],
    },
    privacy: {
      title: t.privacyTitle,
      ar: [
        'نجمع بيانات الاتصال وعنوان الشحن فقط لغرض تنفيذ الطلبات وتوصيلها والتواصل مع العميل.',
        'تُحفظ بيانات العملاء في قاعدة بيانات محمية بصلاحيات وصول مشددة، ولا تُباع أو تُشارك لأغراض تسويقية خارجية.',
        'تعرض صفحة تتبع الطلب حالة الشحنة فقط دون إظهار الهاتف أو البريد الإلكتروني أو العنوان التفصيلي.',
      ],
      en: [
        'Contact and delivery details are collected strictly to fulfill and deliver your SUVARI order.',
        'Customer records are isolated behind strict access controls and never sold to third parties.',
        'The public order tracking page displays only shipment status and never exposes phone numbers, emails, or street addresses.',
      ],
    },
    returns: {
      title: t.returnsTitle,
      ar: [
        'يُقبل الاستبدال أو الاسترجاع خلال 14 يوماً من تاريخ الاستلام بشرط أن تكون البدلة بحالتها الأصلية غير معدلة وداخل غلافها وبطاقتها.',
        'يمكن معاينة البدلة عند الاستلام قبل السداد الكامل للمندوب.',
        'في حال وجود أي عيب تصنيع في القماش أو الكانفاس أو الخياطة، تتكفل سوفاري بكامل تكاليف التعديل أو الاستبدال والشحن.',
      ],
      en: [
        'Exchanges and returns are accepted within 14 days of delivery in unworn, unaltered condition with original SUVARI garment bag and tags.',
        'Orders may be inspected upon arrival before settling Cash on Delivery.',
        'Manufacturing defects in cloth, canvas construction, or stitching are repaired or replaced at zero shipping cost.',
      ],
    },
  }[type];

  return (
    <div className="max-w-3xl mx-auto px-5 md:px-8 py-14 md:py-20 space-y-6">
      <h1 className="font-display text-4xl text-[#F5F1E8] border-b hairline-gold pb-5">
        {content.title}
      </h1>
      <ul className="space-y-4 text-[15px] text-[#C8C1B3] leading-relaxed list-disc ps-5">
        {(lang === 'ar' ? content.ar : content.en).map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </div>
  );
};
