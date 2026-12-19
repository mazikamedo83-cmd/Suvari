import React, { useMemo, useState } from 'react';
import { Check, Truck } from 'lucide-react';
import {
  CartItem,
  Language,
  PlatformOrderRecord,
  Product,
  Promotion,
  ShippingZone,
  StorefrontRoute,
} from '../../types/index.ts';
import { COPY, formatEgp } from '../../i18n/translations.ts';
import { placeCustomerOrder } from '../../lib/firestoreService.ts';
import { DemoCustomerProfile, placeDemoOrder } from '../../lib/demoCmsClient.ts';
import { DemoPaymentConfig } from '../../types/demoCms.ts';
import {
  adjustInventory,
  CommerceState,
  evaluateCouponRules,
  normalizePhone,
  pushAudit,
  saveCommerceState,
} from '../../lib/suvariCommerceStore.ts';
import { ImageWithFallback } from '../ImageWithFallback.tsx';

interface CheckoutPageProps {
  lang: Language;
  cartItems: CartItem[];
  products: Product[];
  commerceState: CommerceState;
  shippingZones: ShippingZone[];
  promotions: Promotion[];
  freeShippingThresholdEgp: number;
  paymentConfig?: DemoPaymentConfig | null;
  customerToken?: string | null;
  customerProfile?: DemoCustomerProfile | null;
  onClearCart: () => void;
  onNavigate: (route: StorefrontRoute) => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({
  lang,
  cartItems,
  products,
  commerceState,
  shippingZones,
  promotions,
  freeShippingThresholdEgp,
  paymentConfig,
  customerToken,
  customerProfile,
  onClearCart,
  onNavigate,
}) => {
  const t = COPY[lang].checkout;
  const [name, setName] = useState(customerProfile?.name || '');
  const [phone, setPhone] = useState(customerProfile?.phone || '');
  const [email, setEmail] = useState(customerProfile?.email || '');
  const [govCode, setGovCode] = useState(customerProfile?.governorateCode || shippingZones[0]?.code || 'CAI');
  const [address, setAddress] = useState(customerProfile?.address || '');
  const [notes, setNotes] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<Promotion | null>(null);
  const [couponMsg, setCouponMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fallbackZone: ShippingZone = {
    id: 'fallback-cai',
    code: 'CAI',
    nameAr: 'القاهرة والجيزة',
    nameEn: 'Cairo & Giza',
    feeEgp: 80,
    etaAr: 'التوصيل خلال 2-3 أيام عمل',
    etaEn: '2–3 business days',
    active: true,
    sortOrder: 1,
  };
  const effectiveZones = shippingZones.length > 0 ? shippingZones : [fallbackZone];

  const selectedGov = useMemo(
    () => effectiveZones.find((z) => z.code === govCode) || effectiveZones[0] || fallbackZone,
    [effectiveZones, govCode]
  );

  const subtotal = useMemo(
    () => cartItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
    [cartItems]
  );

  const couponEval = useMemo(() => {
    if (!appliedPromo) return null;
    return evaluateCouponRules(appliedPromo, {
      cartItems,
      products,
      occasions: commerceState.occasions,
      customerPhone: phone,
      usageHistory: commerceState.couponUsage,
    });
  }, [appliedPromo, cartItems, products, commerceState.occasions, commerceState.couponUsage, phone]);

  const discount = couponEval?.valid ? couponEval.discountEgp : 0;

  const rewardStatus = useMemo(() => {
    const p = normalizePhone(phone);
    if (!p || !commerceState.rewardConfig.enabled) return null;
    return commerceState.rewardProgress.find((r) => normalizePhone(r.customerPhone) === p) || null;
  }, [phone, commerceState.rewardProgress, commerceState.rewardConfig.enabled]);

  const rawShipping = selectedGov ? selectedGov.feeEgp : 0;
  const shippingFee =
    freeShippingThresholdEgp > 0 && subtotal - discount >= freeShippingThresholdEgp
      ? 0
      : rawShipping;
  const total = Math.max(0, subtotal - discount + shippingFee);

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    const match = promotions.find((p) => p.code.toUpperCase() === code);
    if (!match) {
      setAppliedPromo(null);
      setCouponMsg({ ok: false, text: t.couponInvalid });
      return;
    }
    const evalResult = evaluateCouponRules(match, {
      cartItems,
      products,
      occasions: commerceState.occasions,
      customerPhone: phone,
      usageHistory: commerceState.couponUsage,
    });
    if (!evalResult.valid) {
      setAppliedPromo(null);
      setCouponMsg({ ok: false, text: lang === 'ar' ? evalResult.reasonAr : evalResult.reasonEn });
      return;
    }
    setAppliedPromo(match);
    setCouponMsg({ ok: true, text: lang === 'ar' ? evalResult.reasonAr : evalResult.reasonEn });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanPhone = phone.replace(/\D/g, '');
    if (name.trim().length < 2 || cleanPhone.length < 8 || address.trim().length < 5 || !selectedGov) {
      setErrorMsg(t.validationError);
      return;
    }

    if (appliedPromo && couponEval && !couponEval.valid) {
      setErrorMsg(lang === 'ar' ? couponEval.reasonAr : couponEval.reasonEn);
      return;
    }

    setSubmitting(true);
    try {
      let orderNumber = `SUV-${Date.now().toString().slice(-6)}`;
      let phoneLast4 = cleanPhone.slice(-4);

      // Primary: Authoritative Server-Side Demo CMS Order (zero live payments / shipping)
      try {
        const demoRes = await placeDemoOrder(
          {
            customerName: name.trim(),
            customerPhone: phone.trim(),
            customerEmail: email.trim() || undefined,
            governorateCode: selectedGov.code,
            address: address.trim(),
            notes: notes.trim() || undefined,
            couponCode: appliedPromo && couponEval?.valid ? appliedPromo.code : undefined,
            items: cartItems.map((ci) => ({
              productId: ci.productId,
              variantId: ci.variantId,
              quantity: ci.quantity,
            })),
          },
          customerToken
        );
        orderNumber = demoRes.orderNumber;
        phoneLast4 = demoRes.phoneLast4;
      } catch (demoErr) {
        if (demoErr instanceof Error && demoErr.message) {
          setErrorMsg(demoErr.message);
          setSubmitting(false);
          return;
        }
        if (shippingZones.length > 0) {
          try {
            const result = await placeCustomerOrder({
              customerName: name,
              customerPhone: phone,
              customerEmail: email || undefined,
              governorateCode: selectedGov.code,
              address,
              notes: notes || undefined,
              couponCode: appliedPromo && couponEval?.valid ? appliedPromo.code : undefined,
              cartItems,
            });
            orderNumber = result.orderNumber;
            phoneLast4 = result.phoneLast4;
          } catch {
            // Fall back to local ledger only if backend unreachable
          }
        }
      }

      // Atomically reserve variant stock & record order in local commerce ledger
      const defaultWh =
        commerceState.warehouses.find((w) => w.isDefault) || commerceState.warehouses[0];
      let nextState: CommerceState = { ...commerceState };
      for (const item of cartItems) {
        if (!defaultWh) break;
        const prod = products.find((p) => p.id === item.productId);
        const variant = prod?.variants.find((v) => v.id === item.variantId);
        nextState = adjustInventory(nextState, {
          productId: item.productId,
          productName: lang === 'ar' ? item.nameAr : item.nameEn,
          variantId: item.variantId,
          size: variant?.size || 'STD',
          color: variant ? (lang === 'ar' ? variant.colorNameAr : variant.colorNameEn) : item.variantLabelAr,
          warehouseId: defaultWh.id,
          type: 'reserve',
          quantityDelta: item.quantity,
          reason: `Order ${orderNumber}`,
          actor: 'customer:checkout',
        });
      }

      const appliedCode = appliedPromo && couponEval?.valid ? appliedPromo.code : undefined;
      if (appliedCode && discount > 0) {
        nextState = {
          ...nextState,
          couponUsage: [
            {
              id: `cu-${Date.now()}`,
              code: appliedCode,
              orderNumber,
              customerPhone: phone,
              discountEgp: discount,
              at: Date.now(),
            },
            ...nextState.couponUsage,
          ],
        };
      }

      const platformOrder: PlatformOrderRecord = {
        id: `ord-${Date.now()}`,
        orderNumber,
        customerName: name.trim(),
        customerPhone: phone.trim(),
        customerEmail: email.trim() || undefined,
        governorateNameAr: selectedGov.nameAr,
        governorateNameEn: selectedGov.nameEn,
        address: address.trim(),
        notes: notes.trim() || undefined,
        status: 'pending',
        couponCode: appliedCode,
        subtotalEgp: subtotal,
        discountEgp: discount,
        shippingFeeEgp: shippingFee,
        totalEgp: total,
        items: cartItems,
        warehouseId: defaultWh?.id || 'wh-main',
        stockState: 'reserved',
        rewardCounted: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      nextState = {
        ...nextState,
        orders: [platformOrder, ...nextState.orders],
      };
      nextState = pushAudit(
        nextState,
        'customer:checkout',
        'order.created',
        'order',
        orderNumber,
        `Order ${orderNumber} placed by ${platformOrder.customerName} (${total} EGP)`
      );
      saveCommerceState(nextState);

      onClearCart();
      onNavigate({
        page: 'confirmation',
        orderNumber,
        phoneLast4,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : lang === 'ar'
            ? 'تعذر إرسال الطلب الآن. يرجى التحقق من البيانات والمحاولة مجدداً.'
            : 'Unable to submit order right now. Please check your details and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (cartItems.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-5 md:px-8 py-24 text-center">
        <h1 className="font-display text-3xl text-[#F5F1E8] mb-3">{t.title}</h1>
        <p className="text-sm text-[#8F897E] mb-6">{t.emptyCart}</p>
        <button
          type="button"
          onClick={() => onNavigate({ page: 'collections' })}
          className="px-6 py-3 bg-[#C9A45C] text-[#09090B] text-sm font-semibold hover:bg-[#DFBF7E] cursor-pointer"
        >
          {COPY[lang].cart.browse}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-5 md:px-8 py-12 md:py-16">
      <h1 className="font-display text-4xl text-[#F5F1E8] mb-2">{t.title}</h1>
      <p className="text-sm text-[#8F897E] mb-10">{t.subtitle}</p>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Customer Info */}
        <div className="lg:col-span-7 space-y-6 bg-[#111115] border hairline-ivory p-6 md:p-8">
          <h2 className="font-display text-2xl text-[#F5F1E8] border-b hairline-ivory pb-4">
            {t.customerInfo}
          </h2>

          {errorMsg && (
            <div className="bg-red-950/50 border border-red-500/40 px-4 py-3 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#C8C1B3] mb-1.5">{t.name} *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#0A0A0D] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#C8C1B3] mb-1.5">{t.phone} *</label>
              <input
                required
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="010XXXXXXXX"
                className="w-full bg-[#0A0A0D] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none text-start"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#C8C1B3] mb-1.5">{t.email}</label>
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#0A0A0D] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none text-start"
              />
            </div>
            <div>
              <label className="block text-xs text-[#C8C1B3] mb-1.5">{t.governorate} *</label>
              <select
                required
                value={selectedGov?.code || ''}
                onChange={(e) => setGovCode(e.target.value)}
                className="w-full bg-[#0A0A0D] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none cursor-pointer"
              >
                {effectiveZones.map((zone) => (
                  <option key={zone.id} value={zone.code}>
                    {lang === 'ar'
                      ? `${zone.nameAr} — ${formatEgp(zone.feeEgp, lang)}`
                      : `${zone.nameEn} — ${formatEgp(zone.feeEgp, lang)}`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#C8C1B3] mb-1.5">{t.address} *</label>
            <textarea
              required
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full bg-[#0A0A0D] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none resize-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#C8C1B3] mb-1.5">{t.notes}</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-[#0A0A0D] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none"
            />
          </div>

          {/* Payment Method (COD) */}
          <div className="pt-4 border-t hairline-ivory">
            <h3 className="text-xs text-[#C9A45C] font-semibold mb-3">{t.paymentMethod}</h3>
            <div className="border hairline-gold bg-[#16161C] p-4 flex items-start gap-3">
              <Truck className="w-5 h-5 text-[#C9A45C] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-[#F5F1E8]">
                  {paymentConfig ? (lang === 'ar' ? paymentConfig.codTitleAr : paymentConfig.codTitleEn) : t.codTitle}
                </p>
                <p className="text-xs text-[#8F897E] mt-1">
                  {paymentConfig ? (lang === 'ar' ? paymentConfig.codDescAr : paymentConfig.codDescEn) : t.codDesc}
                </p>
                {paymentConfig && (
                  <p className="text-[11px] text-amber-300 mt-1">
                    {lang === 'ar' ? paymentConfig.demoNoticeAr : paymentConfig.demoNoticeEn}
                  </p>
                )}
                {selectedGov && (
                  <p className="text-xs text-[#C9A45C] mt-1.5">
                    {lang === 'ar' ? selectedGov.etaAr : selectedGov.etaEn}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Summary */}
        <div className="lg:col-span-5 bg-[#111115] border hairline-gold p-6 md:p-8 h-fit space-y-6">
          <h2 className="font-display text-2xl text-[#F5F1E8] border-b hairline-ivory pb-4">
            {t.summary}
          </h2>

          <ul className="space-y-4 max-h-72 overflow-y-auto pe-1">
            {cartItems.map((item) => (
              <li key={item.key} className="flex gap-3">
                <div className="w-16 h-16 shrink-0 bg-[#17171D] overflow-hidden border hairline-ivory">
                  <ImageWithFallback
                    src={item.imageUrl}
                    alt={lang === 'ar' ? item.nameAr : item.nameEn}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-[#F5F1E8] truncate">
                    {lang === 'ar' ? item.nameAr : item.nameEn}
                  </p>
                  <p className="text-xs text-[#8F897E]">
                    {lang === 'ar' ? item.variantLabelAr : item.variantLabelEn} · ×{item.quantity}
                  </p>
                </div>
                <span className="text-sm text-[#C9A45C] tabular-nums shrink-0">
                  {formatEgp(item.unitPrice * item.quantity, lang)}
                </span>
              </li>
            ))}
          </ul>

          {/* Coupon Input */}
          <div className="border-t hairline-ivory pt-4">
            <label className="block text-xs text-[#C8C1B3] mb-1.5">{t.couponLabel}</label>
            <div className="flex gap-2">
              <input
                dir="ltr"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="SUVARI10"
                className="flex-1 bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8] font-mono uppercase focus:border-[#C9A45C] outline-none"
              />
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="px-4 py-2 border hairline-gold text-xs text-[#F5F1E8] hover:bg-[#C9A45C] hover:text-[#09090B] transition-colors cursor-pointer"
              >
                {t.applyCoupon}
              </button>
            </div>
            {couponMsg && (
              <p className={`text-xs mt-1.5 flex items-center gap-1 ${couponMsg.ok ? 'text-[#C9A45C]' : 'text-red-400'}`}>
                {couponMsg.ok && <Check className="w-3.5 h-3.5" />}
                <span>{couponMsg.text}</span>
              </p>
            )}
            {rewardStatus && (
              <div className="mt-3 border hairline-gold bg-[#141318] px-3 py-2 text-[11px] text-[#C8C1B3]">
                {lang === 'ar'
                  ? `رصيد ولاء SUVARI: ${rewardStatus.qualifyingCount} / ${commerceState.rewardConfig.requiredSuitCount} بدل مؤهلة`
                  : `SUVARI Rewards: ${rewardStatus.qualifyingCount} / ${commerceState.rewardConfig.requiredSuitCount} qualifying suits`}
                {rewardStatus.issuedRewards.filter((r) => r.status === 'active').length > 0 && (
                  <span className="block text-[#C9A45C] font-mono mt-1">
                    {rewardStatus.issuedRewards.filter((r) => r.status === 'active')[0].couponCode}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="border-t hairline-ivory pt-4 space-y-2.5 text-sm">
            <div className="flex justify-between text-[#C8C1B3]">
              <span>{t.subtotal}</span>
              <span className="tabular-nums">{formatEgp(subtotal, lang)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-[#C9A45C]">
                <span>{t.discount}</span>
                <span className="tabular-nums">-{formatEgp(discount, lang)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#C8C1B3]">
              <span>{t.shipping}</span>
              <span className="tabular-nums">
                {shippingFee === 0 ? t.free : formatEgp(shippingFee, lang)}
              </span>
            </div>
            <div className="flex justify-between text-lg font-semibold text-[#F5F1E8] border-t hairline-gold pt-3">
              <span>{t.total}</span>
              <span className="text-[#C9A45C] tabular-nums">{formatEgp(total, lang)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedGov}
            className="w-full py-3.5 bg-[#C9A45C] text-[#09090B] text-sm font-semibold hover:bg-[#DFBF7E] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting ? t.submitting : t.placeOrder}
          </button>
        </div>
      </form>
    </div>
  );
};
