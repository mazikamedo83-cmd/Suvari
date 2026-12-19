/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, testFirestoreConnection } from './lib/firebase.ts';
import {
  fetchActiveCategories,
  fetchActiveProducts,
  fetchActivePromotions,
  fetchActiveShippingZones,
  fetchStoreSettings,
} from './lib/firestoreService.ts';
import {
  DEMO_CMS_EVENT,
  DemoCustomerProfile,
  fetchPublicDemoCms,
} from './lib/demoCmsClient.ts';
import {
  COMMERCE_EVENT,
  CommerceState,
  ensureInventorySeeded,
  loadCommerceState,
} from './lib/suvariCommerceStore.ts';
import {
  CartItem,
  Category,
  Language,
  OccasionCollection,
  Product,
  ProductVariant,
  Promotion,
  RewardCampaignConfig,
  ShippingZone,
  StorefrontRoute,
  StoreSettings,
} from './types/index.ts';
import {
  DemoHomepageConfig,
  DemoPaymentConfig,
  DemoStoreSettings,
  DemoThemeConfig,
} from './types/demoCms.ts';
import { COPY } from './i18n/translations.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { CinematicIntro } from './components/CinematicIntro.tsx';
import { StoreHeader } from './components/StoreHeader.tsx';
import { StoreFooter } from './components/StoreFooter.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CustomerAccountModal } from './components/CustomerAccountModal.tsx';
import { HomePage } from './components/pages/HomePage.tsx';
import { CollectionsPage } from './components/pages/CollectionsPage.tsx';
import { ProductDetailPage } from './components/pages/ProductDetailPage.tsx';
import { CheckoutPage } from './components/pages/CheckoutPage.tsx';
import { OrderTrackingPage } from './components/pages/OrderTrackingPage.tsx';
import {
  AboutPage,
  ContactPage,
  OrderConfirmationPage,
  PolicyPage,
} from './components/pages/InfoPages.tsx';
import { FittingPage } from './components/pages/FittingPage.tsx';
import { SuvariAtelier3D } from './components/three/SuvariAtelier3D.tsx';
import { AdminDashboard } from './components/admin/AdminDashboard.tsx';

function parseHashRoute(): StorefrontRoute {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash === '/admin' || hash.startsWith('/admin')) return { page: 'admin' };
  if (hash === '/collections') return { page: 'collections' };
  if (hash.startsWith('/occasion/')) return { page: 'collections', occasion: hash.replace('/occasion/', '') };
  if (hash.startsWith('/collections/')) return { page: 'collections', category: hash.replace('/collections/', '') };
  if (hash.startsWith('/product/')) return { page: 'product', slug: hash.replace('/product/', '') };
  if (hash === '/atelier') return { page: 'atelier' };
  if (hash === '/track') return { page: 'track' };
  if (hash === '/about') return { page: 'about' };
  if (hash === '/contact') return { page: 'contact' };
  if (hash === '/terms') return { page: 'terms' };
  if (hash === '/privacy') return { page: 'privacy' };
  if (hash === '/returns') return { page: 'returns' };
  if (hash === '/checkout') return { page: 'checkout' };
  if (hash === '/fitting') return { page: 'fitting' };
  return { page: 'home' };
}

function routeToHash(route: StorefrontRoute): string {
  switch (route.page) {
    case 'home': return '#/';
    case 'collections':
      if (route.occasion) return `#/occasion/${route.occasion}`;
      return route.category ? `#/collections/${route.category}` : '#/collections';
    case 'product': return `#/product/${route.slug}`;
    case 'atelier': return '#/atelier';
    case 'track': return '#/track';
    case 'about': return '#/about';
    case 'contact': return '#/contact';
    case 'terms': return '#/terms';
    case 'privacy': return '#/privacy';
    case 'returns': return '#/returns';
    case 'checkout': return '#/checkout';
    case 'fitting': return '#/fitting';
    case 'admin': return '#/admin';
    case 'confirmation': return '#/track';
  }
}

function applyThemeToRoot(theme: DemoThemeConfig | null) {
  if (!theme) return;
  const r = document.documentElement;
  r.style.setProperty('--suvari-gold', theme.primaryGold);
  r.style.setProperty('--suvari-gold-hover', theme.primaryGoldHover);
  r.style.setProperty('--suvari-bg', theme.bgPrimary);
  r.style.setProperty('--suvari-surface', theme.bgSurface);
  r.style.setProperty('--suvari-text', theme.textPrimary);
  r.style.setProperty('--suvari-muted', theme.textMuted);
  if (theme.fontDisplayAr) r.style.setProperty('--font-serif-ar', `"${theme.fontDisplayAr}", "Cormorant Garamond", Georgia, serif`);
  if (theme.fontDisplayEn) r.style.setProperty('--font-serif-en', `"${theme.fontDisplayEn}", Georgia, serif`);
  if (theme.fontBodyAr) r.style.setProperty('--font-sans-ar', `"${theme.fontBodyAr}", "DM Sans", system-ui, sans-serif`);
  if (theme.fontBodyEn) r.style.setProperty('--font-sans-en', `"${theme.fontBodyEn}", system-ui, sans-serif`);
  document.body.style.backgroundColor = theme.bgPrimary;
  document.body.style.color = theme.textPrimary;
}

export default function App() {
  const [lang, setLang] = useState<Language>('ar');
  const [route, setRoute] = useState<StorefrontRoute>(() => parseHashRoute());
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    const initial = parseHashRoute();
    return initial.page === 'home' && !sessionStorage.getItem('suvari_intro_seen');
  });

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [settings, setSettings] = useState<DemoStoreSettings | StoreSettings | null>(null);
  const [theme, setTheme] = useState<DemoThemeConfig | null>(null);
  const [homepage, setHomepage] = useState<DemoHomepageConfig | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<DemoPaymentConfig | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [occasions, setOccasions] = useState<OccasionCollection[]>([]);
  const [rewardConfig, setRewardConfig] = useState<RewardCampaignConfig | undefined>(undefined);
  const [shippingZones, setShippingZones] = useState<ShippingZone[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [commerceState, setCommerceState] = useState<CommerceState>(() => loadCommerceState());
  const [loadingStore, setLoadingStore] = useState(true);
  const [storeError, setStoreError] = useState('');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  // Demo customer account session (strictly in React memory)
  const [customerOpen, setCustomerOpen] = useState(false);
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [customerProfile, setCustomerProfile] = useState<DemoCustomerProfile | null>(null);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    applyThemeToRoot(theme);
  }, [theme]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load storefront dynamically from isolated Server-Side Demo CMS (falls back to Firestore if unreachable)
  const loadStorefront = useCallback(async () => {
    setLoadingStore(true);
    setStoreError('');
    try {
      const cms = await fetchPublicDemoCms();
      setSettings(cms.settings);
      setTheme(cms.theme);
      setHomepage(cms.homepage);
      setPaymentConfig(cms.paymentConfig);
      setCategories(cms.categories);
      setProducts(cms.products);
      setPromotions(cms.promotions);
      setOccasions(cms.occasions);
      setShippingZones(cms.shippingZones);
      setRewardConfig(cms.rewardConfig);
      if (cms.settings.showIntro === false) {
        setShowIntro(false);
      }
      if (cms.settings.brandName) {
        document.title = `${cms.settings.brandName} — ${cms.settings.taglineAr || 'Menswear'}`;
      }
      return;
    } catch {
      // Fallback to existing Firestore storefront loader if demo CMS API is unavailable
    }

    try {
      await testFirestoreConnection();
      const [stg, cats, prds, zones, promos] = await Promise.all([
        fetchStoreSettings(),
        fetchActiveCategories(),
        fetchActiveProducts(),
        fetchActiveShippingZones(),
        fetchActivePromotions(),
      ]);
      if (stg) setSettings(stg);
      setShippingZones(zones);
      setCategories(cats);
      setProducts(prds);
      setPromotions(promos);
    } catch {
      setStoreError(
        lang === 'ar'
          ? 'تعذر تحميل بيانات المتجر حالياً. يرجى إعادة المحاولة.'
          : 'Unable to load storefront data right now. Please refresh.'
      );
    } finally {
      setLoadingStore(false);
    }
  }, [lang]);

  useEffect(() => {
    let active = true;
    loadStorefront().finally(() => {
      if (active) setLoadingStore(false);
    });
    return () => {
      active = false;
    };
  }, [loadStorefront]);

  // Live refresh when anything changes in the Admin Dashboard
  useEffect(() => {
    const onDemoUpdate = () => {
      loadStorefront().finally(() => setLoadingStore(false));
    };
    const onCommerceUpdate = (evt: Event) => {
      const detail = (evt as CustomEvent<CommerceState>).detail;
      setCommerceState(detail || loadCommerceState());
    };
    window.addEventListener(DEMO_CMS_EVENT, onDemoUpdate);
    window.addEventListener(COMMERCE_EVENT, onCommerceUpdate);
    return () => {
      window.removeEventListener(DEMO_CMS_EVENT, onDemoUpdate);
      window.removeEventListener(COMMERCE_EVENT, onCommerceUpdate);
    };
  }, [loadStorefront]);

  useEffect(() => {
    if (products.length === 0) return;
    setCommerceState((prev) => ensureInventorySeeded(prev, products));
  }, [products]);

  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((next: StorefrontRoute) => {
    setRoute(next);
    const h = routeToHash(next);
    if (next.page !== 'confirmation' && window.location.hash !== h) {
      window.location.hash = h;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const toggleLang = useCallback(() => {
    setLang((prev) => (prev === 'ar' ? 'en' : 'ar'));
  }, []);

  const addToCart = useCallback((product: Product, variant: ProductVariant, qty: number) => {
    if (!product.available || !variant.available) return;
    const key = `${product.id}__${variant.id}`;
    const unitPrice = product.sellingPrice + (variant.priceDelta || 0);
    const maxLineQty = 20;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          unitPrice,
          quantity: Math.min(maxLineQty, next[idx].quantity + qty),
        };
        return next;
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          sku: `${product.sku}-${variant.skuSuffix}`,
          nameAr: product.nameAr,
          nameEn: product.nameEn,
          variantId: variant.id,
          variantLabelAr: `${variant.colorNameAr} (${variant.size})`,
          variantLabelEn: `${variant.colorNameEn} (${variant.size})`,
          colorHex: variant.colorHex,
          unitPrice,
          quantity: Math.min(maxLineQty, Math.max(1, qty)),
          imageUrl: variant.variantImageUrl || product.images[0] || '',
        },
      ];
    });
    setCartOpen(true);
  }, []);

  const quickAdd = useCallback(
    (product: Product) => {
      const variant = product.variants.find((v) => v.available) || product.variants[0] || {
        id: 'default',
        colorNameAr: 'قياسي',
        colorNameEn: 'Standard',
        colorHex: '#18181b',
        size: 'STD',
        skuSuffix: 'STD',
        available: product.available,
      };
      addToCart(product, variant, 1);
    },
    [addToCart]
  );

  const updateCartQty = useCallback((key: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.key !== key));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.key === key ? { ...i, quantity: Math.min(20, qty) } : i))
    );
  }, []);

  const removeFromCart = useCallback((key: string) => {
    setCart((prev) => prev.filter((i) => i.key !== key));
  }, []);

  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);
  const freeThreshold = settings?.freeShippingThresholdEgp ?? 5000;
  const demoSettings = settings as DemoStoreSettings | null;

  if (route.page === 'admin') {
    return (
      <ErrorBoundary>
        <AdminDashboard
          lang={lang}
          authUser={authUser}
          authReady={authReady}
          onToggleLang={toggleLang}
          onExitToStore={() => {
            navigate({ page: 'home' });
            loadStorefront().finally(() => setLoadingStore(false));
          }}
        />
      </ErrorBoundary>
    );
  }

  const activeProduct =
    route.page === 'product'
      ? products.find((p) => p.slug === route.slug) || products[0]
      : null;

  return (
    <ErrorBoundary>
      <div
        className="min-h-screen flex flex-col"
        style={{
          backgroundColor: theme?.bgPrimary || '#09090B',
          color: theme?.textPrimary || '#F5F1E8',
        }}
      >
        {showIntro && demoSettings?.showIntro !== false && (
          <CinematicIntro
            lang={lang}
            logoUrl={settings?.logoUrl}
            onComplete={() => {
              sessionStorage.setItem('suvari_intro_seen', '1');
              setShowIntro(false);
            }}
          />
        )}

        <StoreHeader
          lang={lang}
          logoUrl={settings?.logoUrl}
          brandName={settings?.brandName || 'SUVARI'}
          settings={demoSettings}
          theme={theme}
          cartCount={cartCount}
          customerName={customerProfile?.name || null}
          route={route}
          onNavigate={navigate}
          onToggleLang={toggleLang}
          onOpenCart={() => setCartOpen(true)}
          onOpenAccount={() => setCustomerOpen(true)}
        />

        {storeError && (
          <div className="bg-red-950/60 border-b border-red-500/40 px-5 py-2.5 text-center text-xs text-red-200">
            {storeError}
          </div>
        )}

        <main className="flex-1 w-full">
          {route.page === 'home' && (
            <HomePage
              lang={lang}
              settings={settings}
              homepage={homepage}
              categories={categories}
              occasions={occasions.length > 0 ? occasions : commerceState.occasions}
              rewardConfig={rewardConfig || commerceState.rewardConfig}
              products={products}
              loading={loadingStore}
              onNavigate={navigate}
              onQuickAdd={quickAdd}
            />
          )}

          {route.page === 'collections' && (
            <CollectionsPage
              key={`${route.category || 'all'}-${route.occasion || 'all'}-${route.filter || 'all'}`}
              lang={lang}
              initialCategory={route.category}
              initialOccasion={route.occasion}
              initialFilter={route.filter}
              categories={categories}
              occasions={occasions.length > 0 ? occasions : commerceState.occasions}
              products={products}
              loading={loadingStore}
              onSelectProduct={(slug) => navigate({ page: 'product', slug })}
              onQuickAdd={quickAdd}
            />
          )}

          {route.page === 'product' && activeProduct && (
            <ProductDetailPage
              product={activeProduct}
              allProducts={products}
              categories={categories}
              commerceState={commerceState}
              lang={lang}
              onAddToBag={addToCart}
              onNavigate={navigate}
              onQuickAdd={quickAdd}
            />
          )}

          {route.page === 'product' && !activeProduct && !loadingStore && (
            <div className="max-w-xl mx-auto px-6 py-24 text-center">
              <p className="font-display text-2xl mb-4">
                {lang === 'ar' ? 'المنتج غير موجود' : 'Product not found'}
              </p>
              <button
                type="button"
                onClick={() => navigate({ page: 'collections' })}
                className="px-6 py-2.5 bg-[#C9A45C] text-[#09090B] text-sm font-semibold cursor-pointer"
              >
                {COPY[lang].product.backToCatalog}
              </button>
            </div>
          )}

          {route.page === 'atelier' && (
            <div className="max-w-7xl mx-auto px-5 md:px-8 py-12 md:py-16 space-y-6">
              <div>
                <p className="text-xs text-[#C9A45C] mb-2">{COPY[lang].atelier.kicker}</p>
                <h1 className="font-display text-4xl md:text-5xl text-[#F5F1E8]">
                  {COPY[lang].atelier.title}
                </h1>
              </div>
              <SuvariAtelier3D lang={lang} />
            </div>
          )}

          {route.page === 'checkout' && (
            <CheckoutPage
              lang={lang}
              cartItems={cart}
              products={products}
              commerceState={commerceState}
              shippingZones={shippingZones}
              promotions={promotions}
              freeShippingThresholdEgp={freeThreshold}
              paymentConfig={paymentConfig}
              customerToken={customerToken}
              customerProfile={customerProfile}
              onClearCart={() => setCart([])}
              onNavigate={navigate}
            />
          )}

          {route.page === 'confirmation' && (
            <OrderConfirmationPage
              lang={lang}
              orderNumber={route.orderNumber}
              phoneLast4={route.phoneLast4}
              onNavigate={navigate}
            />
          )}

          {route.page === 'track' && <OrderTrackingPage lang={lang} />}
          {route.page === 'fitting' && (
            <FittingPage lang={lang} settings={settings} onNavigate={navigate} />
          )}
          {route.page === 'about' && <AboutPage lang={lang} />}
          {route.page === 'contact' && <ContactPage lang={lang} settings={settings} />}
          {route.page === 'terms' && <PolicyPage lang={lang} type="terms" />}
          {route.page === 'privacy' && <PolicyPage lang={lang} type="privacy" />}
          {route.page === 'returns' && <PolicyPage lang={lang} type="returns" />}
        </main>

        <StoreFooter
          lang={lang}
          settings={settings}
          footerLinks={homepage?.footerLinks}
          onNavigate={navigate}
        />

        <CartDrawer
          open={cartOpen}
          lang={lang}
          items={cart}
          freeShippingThresholdEgp={freeThreshold}
          onClose={() => setCartOpen(false)}
          onUpdateQty={updateCartQty}
          onRemove={removeFromCart}
          onCheckout={() => navigate({ page: 'checkout' })}
          onBrowse={() => navigate({ page: 'collections' })}
        />

        <CustomerAccountModal
          open={customerOpen}
          lang={lang}
          token={customerToken}
          profile={customerProfile}
          onAuthChange={(tok, prof) => {
            setCustomerToken(tok);
            setCustomerProfile(prof);
          }}
          onClose={() => setCustomerOpen(false)}
        />
      </div>
    </ErrorBoundary>
  );
}
