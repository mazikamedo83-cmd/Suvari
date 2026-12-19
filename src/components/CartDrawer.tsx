import React from 'react';
import { Minus, Plus, Trash2, X, ShoppingBag } from 'lucide-react';
import { CartItem, Language } from '../types/index.ts';
import { COPY, formatEgp } from '../i18n/translations.ts';
import { ImageWithFallback } from './ImageWithFallback.tsx';

interface CartDrawerProps {
  open: boolean;
  lang: Language;
  items: CartItem[];
  freeShippingThresholdEgp: number;
  onClose: () => void;
  onUpdateQty: (key: string, qty: number) => void;
  onRemove: (key: string) => void;
  onCheckout: () => void;
  onBrowse: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  lang,
  items,
  freeShippingThresholdEgp,
  onClose,
  onUpdateQty,
  onRemove,
  onCheckout,
  onBrowse,
}) => {
  if (!open) return null;
  const t = COPY[lang].cart;
  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const remaining = Math.max(0, freeShippingThresholdEgp - subtotal);
  const progress =
    freeShippingThresholdEgp > 0
      ? Math.min(100, (subtotal / freeShippingThresholdEgp) * 100)
      : 100;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/75"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="relative z-10 w-full max-w-md h-full bg-[#101014] border-s hairline-gold flex flex-col"
        role="dialog"
        aria-label={t.title}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b hairline-ivory">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-[#C9A45C]" />
            <h2 className="font-display text-2xl text-[#F5F1E8]">{t.title}</h2>
            <span className="text-xs text-[#8F897E] tabular-nums">({items.reduce((s, i) => s + i.quantity, 0)})</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#C8C1B3] hover:text-[#F5F1E8] cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free shipping indicator */}
        {items.length > 0 && freeShippingThresholdEgp > 0 && (
          <div className="px-6 py-3 bg-[#15151B] border-b hairline-ivory">
            <p className="text-xs text-[#C8C1B3] mb-2">
              {remaining === 0
                ? t.freeShippingUnlocked
                : t.freeShippingRemaining.replace('{amount}', formatEgp(remaining, lang))}
            </p>
            <div className="h-1 bg-[#26262F] w-full overflow-hidden">
              <div
                className="h-full bg-[#C9A45C] transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Line Items */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <p className="text-sm text-[#8F897E] mb-6">{t.empty}</p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBrowse();
                }}
                className="px-6 py-2.5 border hairline-gold text-sm text-[#F5F1E8] hover:bg-[#C9A45C] hover:text-[#09090B] transition-colors cursor-pointer"
              >
                {t.browse}
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#F5F1E8]/10">
              {items.map((item) => (
                <li key={item.key} className="py-4 flex gap-4">
                  <div className="w-20 h-20 shrink-0 bg-[#18181E] overflow-hidden border hairline-ivory">
                    <ImageWithFallback
                      src={item.imageUrl}
                      alt={lang === 'ar' ? item.nameAr : item.nameEn}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-[#F5F1E8] font-medium truncate">
                      {lang === 'ar' ? item.nameAr : item.nameEn}
                    </p>
                    <p className="text-xs text-[#8F897E] mt-0.5 flex items-center gap-2">
                      <span
                        className="inline-block w-2.5 h-2.5 border border-[#F5F1E8]/30"
                        style={{ backgroundColor: item.colorHex }}
                      />
                      <span>{lang === 'ar' ? item.variantLabelAr : item.variantLabelEn}</span>
                    </p>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center border hairline-ivory">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.key, item.quantity - 1)}
                          className="p-1.5 text-[#C8C1B3] hover:text-[#F5F1E8] cursor-pointer"
                          aria-label="Decrease"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2.5 text-xs tabular-nums text-[#F5F1E8]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.key, Math.min(20, item.quantity + 1))}
                          className="p-1.5 text-[#C8C1B3] hover:text-[#F5F1E8] cursor-pointer"
                          aria-label="Increase"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-sm text-[#C9A45C] font-medium tabular-nums">
                        {formatEgp(item.unitPrice * item.quantity, lang)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemove(item.key)}
                        className="text-[#8F897E] hover:text-red-400 transition-colors cursor-pointer"
                        aria-label={t.remove}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="px-6 py-5 border-t hairline-gold bg-[#0B0B0E]">
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm text-[#C8C1B3]">{t.subtotal}</span>
              <span className="text-lg font-semibold text-[#F5F1E8] tabular-nums">
                {formatEgp(subtotal, lang)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onCheckout();
              }}
              className="w-full py-3.5 bg-[#C9A45C] text-[#09090B] text-sm font-semibold hover:bg-[#DFBF7E] transition-colors cursor-pointer"
            >
              {t.checkout}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
