import React from 'react';
import { Language, Product } from '../types/index.ts';
import { COPY, formatEgp } from '../i18n/translations.ts';
import { ImageWithFallback } from './ImageWithFallback.tsx';

interface ProductCardProps {
  product: Product;
  categoryName: string;
  lang: Language;
  onSelect: (slug: string) => void;
  onQuickAdd: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  categoryName,
  lang,
  onSelect,
  onQuickAdd,
}) => {
  const t = COPY[lang].catalog;
  const name = lang === 'ar' ? product.nameAr : product.nameEn;
  const inStock = product.available;
  const isLow = Boolean(inStock && product.lowStock);
  const hasDiscount =
    product.compareAtPrice && product.compareAtPrice > product.sellingPrice;

  return (
    <article className="group flex flex-col bg-[#111115] border hairline-ivory hover:border-[#C9A45C]/50 transition-all duration-200 hover:-translate-y-0.5">
      {/* Uniform 4:3 Editorial Image Slot */}
      <button
        type="button"
        onClick={() => onSelect(product.slug)}
        className="relative aspect-[4/3] w-full overflow-hidden bg-[#17171D] cursor-pointer text-start"
      >
        <ImageWithFallback
          src={product.images[0]}
          alt={name}
          fallbackTitle={name}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        {(hasDiscount || product.isNewArrival || product.isBestSeller) && (
          <div className="absolute top-2.5 start-2.5 flex flex-wrap gap-1.5 pointer-events-none">
            {hasDiscount && (
              <span className="bg-[#C9A45C] text-[#09090B] text-[10px] font-semibold px-2 py-0.5 tabular-nums">
                -{Math.round(((product.compareAtPrice! - product.sellingPrice) / product.compareAtPrice!) * 100)}%
              </span>
            )}
            {product.isNewArrival && (
              <span className="bg-[#09090B]/85 border hairline-gold text-[#F5F1E8] text-[10px] px-2 py-0.5">
                {lang === 'ar' ? 'جديد' : 'New'}
              </span>
            )}
            {product.isBestSeller && (
              <span className="bg-[#09090B]/85 border hairline-ivory text-[#C9A45C] text-[10px] px-2 py-0.5">
                {lang === 'ar' ? 'الأكثر مبيعاً' : 'Best Seller'}
              </span>
            )}
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 to-transparent pointer-events-none" />
      </button>

      {/* Clean Unboxed Metadata */}
      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-center gap-2 text-[11px] text-[#8F897E] mb-1.5">
          <span className="truncate">{categoryName}</span>
          <span aria-hidden="true">·</span>
          <span className={inStock ? (isLow ? 'text-[#C9A45C]' : 'text-[#A8A297]') : 'text-red-400'}>
            {inStock ? (isLow ? t.lowStock : t.inStock) : t.outOfStock}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSelect(product.slug)}
          className="text-start font-display text-xl text-[#F5F1E8] group-hover:text-[#C9A45C] transition-colors cursor-pointer line-clamp-1 mb-2"
        >
          {name}
        </button>

        {/* Subtle Color Variant Indicators */}
        {product.variants.length > 0 && (
          <div className="flex items-center gap-1.5 mb-3">
            {Array.from(
              new Map(product.variants.map((v) => [v.colorHex, v])).values()
            )
              .slice(0, 5)
              .map((v) => (
                <span
                  key={v.id}
                  title={lang === 'ar' ? v.colorNameAr : v.colorNameEn}
                  className="w-3 h-3 border border-[#F5F1E8]/25 inline-block"
                  style={{ backgroundColor: v.colorHex }}
                />
              ))}
          </div>
        )}

        <div className="mt-auto pt-3 border-t hairline-ivory flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-[15px] font-semibold text-[#C9A45C] tabular-nums whitespace-nowrap">
              {formatEgp(product.sellingPrice, lang)}
            </span>
            {hasDiscount && (
              <span className="text-xs text-[#8F897E] line-through tabular-nums whitespace-nowrap">
                {formatEgp(product.compareAtPrice!, lang)}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={!inStock}
            onClick={() => onQuickAdd(product)}
            className="px-3 py-1.5 text-xs font-medium border hairline-gold text-[#F5F1E8] hover:bg-[#C9A45C] hover:text-[#09090B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.quickAdd}
          </button>
        </div>
      </div>
    </article>
  );
};
