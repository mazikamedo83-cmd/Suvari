import {
  SEED_CATEGORIES,
  SEED_PROMOTIONS,
  SEED_PUBLIC_PRODUCTS,
  SUVARI_MEDIA,
} from '../data/seedCatalog.ts';
import { Category, Product, Promotion } from '../types/index.ts';

export const TRIAL_CATALOG_KEY = 'suvari_trial_catalog_v1';
export const TRIAL_CATALOG_EVENT = 'suvari:trial-catalog-updated';

export interface TrialCatalogSnapshot {
  categories: Category[];
  products: Product[];
  promotions: Promotion[];
  updatedAt: number;
}

export const STUDIO_IMAGE_OPTIONS: Array<{ label: string; url: string }> = [
  { label: 'Obsidian Suit Jacket', url: SUVARI_MEDIA.jacketHero },
  { label: 'Waistcoat Hero', url: SUVARI_MEDIA.waistcoatHero },
  { label: 'Suit Cuff Model', url: SUVARI_MEDIA.suitCuffModel },
  { label: 'Suit Trio Walk', url: SUVARI_MEDIA.suitTrioWalk },
  { label: 'Macro Cuff Detail', url: SUVARI_MEDIA.suitMacroCuff },
  { label: 'Pure Cotton Shirt', url: SUVARI_MEDIA.shirtAssembled },
  { label: 'Onyx Leather Belt', url: SUVARI_MEDIA.beltOnyx },
  { label: 'Cognac Leather Belt', url: SUVARI_MEDIA.beltCognac },
  { label: 'Silk Necktie', url: SUVARI_MEDIA.necktieSilk },
  { label: 'Gold Cufflinks', url: SUVARI_MEDIA.cufflinksGold },
  { label: 'Lapel Pin & Square', url: SUVARI_MEDIA.lapelPocket },
];

function buildInitialSnapshot(): TrialCatalogSnapshot {
  const now = Date.now();
  return {
    categories: SEED_CATEGORIES.map((c, idx) => ({
      ...c,
      id: `trial-cat-${c.slug || idx}`,
      createdAt: now,
      updatedAt: now,
    })),
    products: SEED_PUBLIC_PRODUCTS.map((p, idx) => ({
      ...p,
      id: `trial-prod-${p.slug || idx}`,
      createdAt: now,
      updatedAt: now,
    })),
    promotions: SEED_PROMOTIONS.map((p, idx) => ({
      ...p,
      id: `trial-promo-${p.code || idx}`,
      createdAt: now,
      updatedAt: now,
    })),
    updatedAt: now,
  };
}

export function hasSavedTrialCatalog(): boolean {
  try {
    return Boolean(localStorage.getItem(TRIAL_CATALOG_KEY));
  } catch {
    return false;
  }
}

export function loadTrialCatalog(): TrialCatalogSnapshot {
  try {
    const raw = localStorage.getItem(TRIAL_CATALOG_KEY);
    if (!raw) return buildInitialSnapshot();
    const parsed = JSON.parse(raw) as Partial<TrialCatalogSnapshot>;
    if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.products) || !Array.isArray(parsed.promotions)) {
      return buildInitialSnapshot();
    }
    return {
      categories: parsed.categories,
      products: parsed.products,
      promotions: parsed.promotions,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return buildInitialSnapshot();
  }
}

export function saveTrialCatalog(next: TrialCatalogSnapshot): TrialCatalogSnapshot {
  const snapshot: TrialCatalogSnapshot = {
    ...next,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(TRIAL_CATALOG_KEY, JSON.stringify(snapshot));
    window.dispatchEvent(new CustomEvent(TRIAL_CATALOG_EVENT, { detail: snapshot }));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
  return snapshot;
}

export function resetTrialCatalog(): TrialCatalogSnapshot {
  return saveTrialCatalog(buildInitialSnapshot());
}

export function slugifyTrialText(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || `item-${Date.now()}`;
}
