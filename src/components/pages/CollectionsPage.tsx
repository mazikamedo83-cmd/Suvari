import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Category, Language, OccasionCollection, Product } from '../../types/index.ts';
import { COPY } from '../../i18n/translations.ts';
import { ProductCard } from '../ProductCard.tsx';

interface CollectionsPageProps {
  lang: Language;
  initialCategory?: string;
  initialOccasion?: string;
  initialFilter?: 'new' | 'bestseller' | 'offers';
  categories: Category[];
  occasions?: OccasionCollection[];
  products: Product[];
  loading: boolean;
  onSelectProduct: (slug: string) => void;
  onQuickAdd: (product: Product) => void;
}

export const CollectionsPage: React.FC<CollectionsPageProps> = ({
  lang,
  initialCategory = 'all',
  initialOccasion = 'all',
  initialFilter,
  categories,
  occasions = [],
  products,
  loading,
  onSelectProduct,
  onQuickAdd,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory || 'all');
  const [selectedOccasion, setSelectedOccasion] = useState<string>(initialOccasion || 'all');
  const [quickFilter, setQuickFilter] = useState<'all' | 'new' | 'bestseller' | 'offers'>(initialFilter || 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc'>('newest');
  const [selectedColor, setSelectedColor] = useState<string>('all');

  const t = COPY[lang].catalog;
  const activeOccasions = useMemo(
    () => [...occasions].filter((o) => o.active).sort((a, b) => a.sortOrder - b.sortOrder),
    [occasions]
  );

  const availableColors = useMemo(() => {
    const map = new Map<string, { hex: string; label: string }>();
    products.forEach((p) => {
      p.variants.forEach((v) => {
        if (!map.has(v.colorHex)) {
          map.set(v.colorHex, {
            hex: v.colorHex,
            label: lang === 'ar' ? v.colorNameAr : v.colorNameEn,
          });
        }
      });
    });
    return Array.from(map.values()).slice(0, 10);
  }, [products, lang]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedCategory !== 'all' && p.categorySlug !== selectedCategory) return false;
      if (selectedOccasion !== 'all') {
        const occ = activeOccasions.find((o) => o.slug === selectedOccasion);
        const matchesAssigned = occ?.productIds.includes(p.id) ?? false;
        const matchesSlug = p.occasionSlugs?.includes(selectedOccasion) ?? false;
        if (!matchesAssigned && !matchesSlug) return false;
      }
      if (quickFilter === 'new' && !p.isNewArrival) return false;
      if (quickFilter === 'bestseller' && !p.isBestSeller) return false;
      if (quickFilter === 'offers' && !(p.compareAtPrice && p.compareAtPrice > p.sellingPrice)) return false;
      if (selectedColor !== 'all' && !p.variants.some((v) => v.colorHex === selectedColor)) return false;
      if (q) {
        const hay = `${p.nameAr} ${p.nameEn} ${p.sku} ${p.subcategory || ''} ${p.descriptionAr || ''} ${p.descriptionEn || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.sellingPrice - b.sellingPrice);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.sellingPrice - a.sellingPrice);
    return list;
  }, [products, selectedCategory, selectedOccasion, activeOccasions, quickFilter, selectedColor, searchQuery, sortBy]);

  const getCategoryName = (slug: string) => {
    const c = categories.find((x) => x.slug === slug);
    return c ? (lang === 'ar' ? c.nameAr : c.nameEn) : slug;
  };

  return (
    <div className="max-w-7xl mx-auto px-5 md:px-8 py-12 md:py-16">
      <div className="mb-10">
        <h1 className="font-display text-4xl md:text-5xl text-[#F5F1E8] mb-2">{t.title}</h1>
        <p className="text-sm text-[#8F897E]">{t.subtitle}</p>
      </div>

      {/* Interactive Filter Toolbar */}
      <div className="flex flex-col gap-4 border-y hairline-ivory py-5 mb-10">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
              selectedCategory === 'all'
                ? 'bg-[#C9A45C] text-[#09090B] border-[#C9A45C] font-semibold'
                : 'border-[#F5F1E8]/15 text-[#C8C1B3] hover:text-[#F5F1E8]'
            }`}
          >
            {t.allCategories}
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.slug)}
              className={`px-3.5 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                selectedCategory === cat.slug
                  ? 'bg-[#C9A45C] text-[#09090B] border-[#C9A45C] font-semibold'
                  : 'border-[#F5F1E8]/15 text-[#C8C1B3] hover:text-[#F5F1E8]'
              }`}
            >
              {lang === 'ar' ? cat.nameAr : cat.nameEn}
            </button>
          ))}
        </div>

        {/* Occasion + Quick Tag Filters */}
        {(activeOccasions.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t hairline-ivory">
            <span className="text-[11px] text-[#C9A45C] me-1">
              {lang === 'ar' ? 'المناسبة:' : 'Occasion:'}
            </span>
            <button
              type="button"
              onClick={() => setSelectedOccasion('all')}
              className={`px-2.5 py-1 text-[11px] border cursor-pointer ${
                selectedOccasion === 'all'
                  ? 'border-[#C9A45C] text-[#C9A45C] bg-[#C9A45C]/10'
                  : 'border-[#F5F1E8]/15 text-[#8F897E] hover:text-[#F5F1E8]'
              }`}
            >
              {lang === 'ar' ? 'الكل' : 'All'}
            </button>
            {activeOccasions.map((occ) => (
              <button
                key={occ.id}
                type="button"
                onClick={() => setSelectedOccasion(selectedOccasion === occ.slug ? 'all' : occ.slug)}
                className={`px-2.5 py-1 text-[11px] border cursor-pointer ${
                  selectedOccasion === occ.slug
                    ? 'border-[#C9A45C] text-[#C9A45C] bg-[#C9A45C]/10'
                    : 'border-[#F5F1E8]/15 text-[#C8C1B3] hover:text-[#F5F1E8]'
                }`}
              >
                {lang === 'ar' ? occ.nameAr : occ.nameEn}
              </button>
            ))}

            <div className="ms-auto flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', ar: 'الكل', en: 'All' },
                  { id: 'new', ar: 'وصل حديثاً', en: 'New' },
                  { id: 'bestseller', ar: 'الأكثر مبيعاً', en: 'Best Sellers' },
                  { id: 'offers', ar: 'عروض', en: 'Offers' },
                ] as const
              ).map((qf) => (
                <button
                  key={qf.id}
                  type="button"
                  onClick={() => setQuickFilter(qf.id)}
                  className={`px-2.5 py-1 text-[11px] border cursor-pointer ${
                    quickFilter === qf.id
                      ? 'border-[#C9A45C] bg-[#C9A45C] text-[#09090B] font-semibold'
                      : 'border-[#F5F1E8]/15 text-[#C8C1B3] hover:text-[#F5F1E8]'
                  }`}
                >
                  {lang === 'ar' ? qf.ar : qf.en}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col md:flex-row md:items-center gap-3 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#8F897E] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full bg-[#111115] border hairline-ivory ps-9 pe-4 py-2 text-sm text-[#F5F1E8] placeholder:text-[#8F897E] focus:border-[#C9A45C] outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {availableColors.length > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedColor('all')}
                  className={`text-[11px] px-2 py-1 border cursor-pointer ${
                    selectedColor === 'all' ? 'border-[#C9A45C] text-[#C9A45C]' : 'border-[#F5F1E8]/15 text-[#8F897E]'
                  }`}
                >
                  {t.allCategories}
                </button>
                {availableColors.map((col) => (
                  <button
                    key={col.hex}
                    type="button"
                    title={col.label}
                    aria-label={col.label}
                    onClick={() => setSelectedColor(selectedColor === col.hex ? 'all' : col.hex)}
                    className={`w-5 h-5 border cursor-pointer ${
                      selectedColor === col.hex ? 'border-[#C9A45C] scale-110' : 'border-[#F5F1E8]/25'
                    }`}
                    style={{ backgroundColor: col.hex }}
                  />
                ))}
              </div>
            )}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'price_asc' | 'price_desc')}
              className="bg-[#111115] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8] focus:border-[#C9A45C] outline-none cursor-pointer"
            >
              <option value="newest">{t.sortNewest}</option>
              <option value="price_asc">{t.sortPriceAsc}</option>
              <option value="price_desc">{t.sortPriceDesc}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="aspect-[4/3] bg-[#141419] border hairline-ivory animate-pulse" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="border hairline-gold bg-[#111115] p-12 text-center text-sm text-[#C8C1B3]">
          {t.emptyStore}
        </div>
      ) : filtered.length === 0 ? (
        <div className="border hairline-ivory bg-[#111115] p-12 text-center text-sm text-[#C8C1B3]">
          {t.empty}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              categoryName={getCategoryName(product.categorySlug)}
              lang={lang}
              onSelect={onSelectProduct}
              onQuickAdd={onQuickAdd}
            />
          ))}
        </div>
      )}
    </div>
  );
};
