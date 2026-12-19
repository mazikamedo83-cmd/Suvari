import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { signInWithEmailAndPassword, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  ArrowLeft,
  BarChart3,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Settings,
  ShoppingCart,
  Tag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../../lib/firebase.ts';
import {
  adminFetchAllAdmins,
  adminFetchAllCategories,
  adminFetchAllInquiries,
  adminFetchAllMedia,
  adminFetchAllOrders,
  adminFetchAllProducts,
  adminFetchAllPromotions,
  adminFetchAllShippingZones,
  adminFetchAuditLogs,
  adminInitializeStarterCatalog,
  checkUserAdminAccess,
  fetchStoreSettings,
} from '../../lib/firestoreService.ts';
import {
  AdminProduct,
  AdminUser,
  AuditLog,
  Category,
  Inquiry,
  Language,
  MediaAsset,
  Order,
  Promotion,
  ShippingZone,
  StoreSettings,
} from '../../types/index.ts';
import { formatEgp } from '../../i18n/translations.ts';
import { SuvariLogo } from '../SuvariLogo.tsx';
import { AdminProductsTab } from './AdminProductsTab.tsx';
import { AdminOrdersTab } from './AdminOrdersTab.tsx';
import { AdminMediaPromosTab } from './AdminMediaPromosTab.tsx';
import { AdminShippingReportsSettingsTab } from './AdminShippingReportsSettingsTab.tsx';
import { TrialAdminWorkspace } from './TrialAdminWorkspace.tsx';

type AdminTab =
  | 'overview'
  | 'products'
  | 'media'
  | 'promotions'
  | 'orders'
  | 'customers'
  | 'inquiries'
  | 'shipping'
  | 'reports'
  | 'settings';

interface AdminDashboardProps {
  lang: Language;
  authUser: User | null;
  authReady: boolean;
  onToggleLang: () => void;
  onExitToStore: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  lang,
  authUser,
  authReady,
  onToggleLang,
  onExitToStore,
}) => {
  const [adminRecord, setAdminRecord] = useState<AdminUser | null>(null);
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [shippingZones, setShippingZones] = useState<ShippingZone[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [authError, setAuthError] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  // Server-verified Trial Admin state (token held strictly in React memory — never localStorage/sessionStorage)
  const [authMode, setAuthMode] = useState<'trial' | 'firebase'>('trial');
  const [trialNeedsSetup, setTrialNeedsSetup] = useState<boolean | null>(null);
  const [trialUsernameInput, setTrialUsernameInput] = useState('suvari');
  const [trialPasswordInput, setTrialPasswordInput] = useState('');
  const [trialToken, setTrialToken] = useState<string | null>(null);
  const [trialActiveUser, setTrialActiveUser] = useState('');

  useEffect(() => {
    let active = true;
    const fetchStatus = async () => {
      try {
        const res = await fetch('/api/trial-admin/status');
        if (!res.ok) return;
        const data = (await res.json()) as { needsSetup?: boolean };
        if (active) setTrialNeedsSetup(Boolean(data.needsSetup));
      } catch {
        if (active) setTrialNeedsSetup(null);
      }
    };
    fetchStatus();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const verify = async () => {
      if (!authReady) return;
      if (!authUser) {
        if (mounted) {
          setAdminRecord(null);
          setCheckingAccess(false);
        }
        return;
      }
      setCheckingAccess(true);
      const rec = await checkUserAdminAccess(
        authUser.uid,
        authUser.email,
        authUser.emailVerified
      );
      if (mounted) {
        setAdminRecord(rec);
        setCheckingAccess(false);
      }
    };
    verify();
    return () => {
      mounted = false;
    };
  }, [authUser, authReady]);

  const loadAll = useCallback(async () => {
    if (!adminRecord) return;
    setLoadingData(true);
    try {
      const [prd, cat, ord, shp, prm, med, inq, adm, aud, stg] = await Promise.all([
        adminFetchAllProducts(),
        adminFetchAllCategories(),
        adminFetchAllOrders(),
        adminFetchAllShippingZones(),
        adminFetchAllPromotions(),
        adminFetchAllMedia(),
        adminFetchAllInquiries(),
        adminFetchAllAdmins(),
        adminFetchAuditLogs(),
        fetchStoreSettings(),
      ]);
      setProducts(prd);
      setCategories(cat);
      setOrders(ord);
      setShippingZones(shp);
      setPromotions(prm);
      setMedia(med);
      setInquiries(inq);
      setAdmins(adm);
      setAuditLogs(aud);
      setSettings(stg);
    } finally {
      setLoadingData(false);
    }
  }, [adminRecord]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const kpis = useMemo(() => {
    const valid = orders.filter((o) => o.status !== 'cancelled');
    const revenue = valid.reduce((s, o) => s + o.totalEgp, 0);
    const pending = orders.filter((o) => o.status === 'pending').length;
    const completed = orders.filter((o) => o.status === 'delivered').length;
    const cancelled = orders.filter((o) => o.status === 'cancelled').length;
    const chartData = [
      { label: lang === 'ar' ? 'قيد المراجعة' : 'Pending', count: pending },
      { label: lang === 'ar' ? 'مؤكد' : 'Confirmed', count: orders.filter((o) => o.status === 'confirmed').length },
      { label: lang === 'ar' ? 'مشحون' : 'Shipped', count: orders.filter((o) => o.status === 'shipped').length },
      { label: lang === 'ar' ? 'مكتمل' : 'Delivered', count: completed },
      { label: lang === 'ar' ? 'ملغي' : 'Cancelled', count: cancelled },
    ];
    return { total: orders.length, revenue, pending, completed, cancelled, chartData };
  }, [orders, lang]);

  const handleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSigningIn(false);
    }
  };

  const handlePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const rawIdentifier = loginEmail.trim().toLowerCase();
    if (!rawIdentifier || !loginPassword) {
      setAuthError(
        lang === 'ar'
          ? 'يرجى إدخال اسم المستخدم أو البريد الإلكتروني وكلمة المرور.'
          : 'Please enter both username/email and password.'
      );
      return;
    }
    // Map bare username (e.g. "suvari") to the SUVARI Firebase Auth domain email without hardcoding credentials.
    const authEmail = rawIdentifier.includes('@')
      ? rawIdentifier
      : `${rawIdentifier.replace(/[^a-z0-9._-]/g, '')}@suvari-egypt.com`;

    setSigningIn(true);
    try {
      await signInWithEmailAndPassword(auth, authEmail, loginPassword);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          lang === 'ar'
            ? `تسجيل الدخول بالاسم/البريد وكلمة المرور غير مفعّل حالياً في Firebase Console. فعّله من Authentication > Sign-in method وأنشئ الحساب (${authEmail}) بكلمة المرور الخاصة بك، أو سجل الدخول بحساب Google.`
            : `Username/Password sign-in is not enabled yet in Firebase Console (Authentication > Sign-in method). Enable it and create (${authEmail}) with your chosen password, or use Google Sign-In.`
        );
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setAuthError(
          lang === 'ar'
            ? `بيانات الدخول غير صحيحة لحساب (${authEmail}). تأكد من كلمة المرور أو إنشاء الحساب في Firebase Console.`
            : `Invalid username/email or password for (${authEmail}).`
        );
      } else if (code === 'auth/invalid-email') {
        setAuthError(
          lang === 'ar'
            ? 'صيغة اسم المستخدم أو البريد الإلكتروني غير صالحة.'
            : 'Invalid username or email format.'
        );
      } else {
        setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleTrialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const username = trialUsernameInput.trim();
    if (username.length < 2 || !trialPasswordInput) {
      setAuthError(
        lang === 'ar'
          ? 'يرجى إدخال اسم المستخدم وكلمة المرور.'
          : 'Please enter both username and password.'
      );
      return;
    }
    setSigningIn(true);
    try {
      const endpoint = trialNeedsSetup ? '/api/trial-admin/claim' : '/api/trial-admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: trialPasswordInput }),
      });
      const data = (await res.json()) as { token?: string; username?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(
          data.error ||
            (lang === 'ar' ? 'تعذر تسجيل الدخول.' : 'Unable to sign in.')
        );
        return;
      }
      setTrialToken(data.token);
      setTrialActiveUser(data.username || username);
      setTrialNeedsSetup(false);
      setTrialPasswordInput('');
    } catch {
      setAuthError(
        lang === 'ar'
          ? 'تعذر الاتصال بخادم التحقق التجريبي.'
          : 'Unable to reach trial authentication server.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleTrialSignOut = async () => {
    if (trialToken) {
      try {
        await fetch('/api/trial-admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${trialToken}` },
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    setTrialToken(null);
    setTrialActiveUser('');
  };

  if (trialToken) {
    return (
      <TrialAdminWorkspace
        lang={lang}
        username={trialActiveUser || 'suvari'}
        authToken={trialToken}
        onToggleLang={onToggleLang}
        onExitToStore={onExitToStore}
        onSignOut={handleTrialSignOut}
      />
    );
  }

  if (!authReady || checkingAccess) {
    return (
      <div className="min-h-screen bg-[#060505] flex items-center justify-center text-xs tracking-[0.22em] uppercase text-[#C8C1B3]">
        SUVARI Admin...
      </div>
    );
  }

  if (!authUser || !adminRecord) {
    return (
      <div className="min-h-screen bg-[#060505] flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md bg-[#0E0D10] border hairline-gold p-8 md:p-10 space-y-6">
          <div className="flex flex-col items-center text-center gap-4">
            <SuvariLogo size="md" />
            <div>
              <p className="text-[10px] tracking-[0.28em] uppercase text-[#C9A45C] mb-1.5">
                {lang === 'ar' ? 'بوابة الإدارة الخاصة' : 'Private Control Portal'}
              </p>
              <h1 className="font-display text-3xl text-[#F5F1E8] mb-2">
                {lang === 'ar' ? 'تسجيل دخول المدير' : 'Admin Sign In'}
              </h1>
              <p className="text-xs text-[#8F897E] leading-relaxed">
                {lang === 'ar'
                  ? 'أدخل حساب إدارة سوفاري للتحكم الكامل في البدل، الإكسسوارات، الفئات، العروض، الخصومات، الأسعار والطلبات.'
                  : 'Sign in to SUVARI Control Portal to manage suits, accessories, categories, offers, discounts, pricing, and orders.'}
              </p>
            </div>
          </div>

          {authUser && !adminRecord && (
            <div className="bg-red-950/50 border border-red-500/40 p-3 text-xs text-red-200 text-center">
              {lang === 'ar'
                ? `الحساب (${authUser.email}) غير مصرح له بإدارة المتجر.`
                : `Account (${authUser.email}) does not have admin access.`}
            </div>
          )}

          {authError && (
            <div className="bg-red-950/50 border border-red-500/40 p-3 text-xs text-red-200 leading-relaxed">
              {authError}
            </div>
          )}

          {/* Auth Mode Switch */}
          <div className="grid grid-cols-2 border hairline-ivory">
            <button
              type="button"
              onClick={() => {
                setAuthMode('trial');
                setAuthError('');
              }}
              className={`py-2.5 text-[11px] tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                authMode === 'trial'
                  ? 'bg-[#C9A45C] text-[#060505] font-semibold'
                  : 'text-[#C8C1B3] hover:text-[#F5F1E8]'
              }`}
            >
              {lang === 'ar' ? 'تجريبي سريع' : 'Trial Access'}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('firebase');
                setAuthError('');
              }}
              className={`py-2.5 text-[11px] tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                authMode === 'firebase'
                  ? 'bg-[#C9A45C] text-[#060505] font-semibold'
                  : 'text-[#C8C1B3] hover:text-[#F5F1E8]'
              }`}
            >
              {lang === 'ar' ? 'حساب Firebase' : 'Firebase Auth'}
            </button>
          </div>

          {authMode === 'trial' ? (
            <form onSubmit={handleTrialSubmit} className="space-y-3">
              <div className="bg-[#151419] border hairline-gold p-3 text-[11px] text-[#C8C1B3] leading-relaxed">
                {trialNeedsSetup
                  ? lang === 'ar'
                    ? 'إعداد أولي لمرة واحدة: عيّن اسم المستخدم (مثل suvari) وكلمة المرور التي تريدها لتجربة لوحة التحكم فوراً بدون Firebase (تُحفظ مشفّرة على الخادم).'
                    : 'First-run setup: choose your trial username (e.g. suvari) and password (6+ chars). Stored hashed on the server — no Firebase setup needed.'
                  : lang === 'ar'
                    ? 'أدخل بيانات لوحة التحكم التجريبية التي قمت بإعدادها.'
                    : 'Sign in with your trial admin username and password.'}
              </div>
              <div>
                <label className="block text-[10px] tracking-[0.18em] uppercase text-[#8F897E] mb-1.5">
                  {lang === 'ar' ? 'اسم المستخدم' : 'Username'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  autoComplete="username"
                  required
                  value={trialUsernameInput}
                  onChange={(e) => setTrialUsernameInput(e.target.value)}
                  placeholder="suvari"
                  className="w-full bg-[#070607] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] tracking-[0.18em] uppercase text-[#8F897E] mb-1.5">
                  {lang === 'ar' ? 'كلمة المرور' : 'Password'}
                </label>
                <input
                  type="password"
                  dir="ltr"
                  autoComplete={trialNeedsSetup ? 'new-password' : 'current-password'}
                  required
                  minLength={6}
                  value={trialPasswordInput}
                  onChange={(e) => setTrialPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#070607] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={signingIn}
                className="w-full py-3 bg-[#C9A45C] text-[#060505] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#DFBF7E] transition-colors cursor-pointer disabled:opacity-50"
              >
                {signingIn
                  ? '...'
                  : trialNeedsSetup
                    ? lang === 'ar'
                      ? 'تفعيل ودخول لوحة التحكم'
                      : 'Activate & Enter Dashboard'
                    : lang === 'ar'
                      ? 'دخول لوحة التحكم'
                      : 'Sign In to Dashboard'}
              </button>
            </form>
          ) : !authUser ? (
            <div className="space-y-4">
              <form onSubmit={handlePasswordSignIn} className="space-y-3">
                <div>
                  <label className="block text-[10px] tracking-[0.18em] uppercase text-[#8F897E] mb-1.5">
                    {lang === 'ar' ? 'اسم المستخدم أو البريد الإلكتروني' : 'Username or Email'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    autoComplete="username"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="suvari"
                    className="w-full bg-[#070607] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none"
                  />
                  <p className="mt-1 text-[10px] text-[#8F897E]">
                    {lang === 'ar'
                      ? 'اكتب suvari أو بريدك الإلكتروني (يرتبط اسم المستخدم بحساب suvari@suvari-egypt.com في Firebase Auth).'
                      : 'Enter suvari or your email (bare usernames map to @suvari-egypt.com in Firebase Auth).'}
                  </p>
                </div>
                <div>
                  <label className="block text-[10px] tracking-[0.18em] uppercase text-[#8F897E] mb-1.5">
                    {lang === 'ar' ? 'كلمة المرور' : 'Password'}
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-[#070607] border hairline-ivory px-3.5 py-2.5 text-sm text-[#F5F1E8] focus:border-[#C9A45C] outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full py-3 bg-[#C9A45C] text-[#060505] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#DFBF7E] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {signingIn
                    ? '...'
                    : lang === 'ar'
                      ? 'دخول للوحة التحكم'
                      : 'Sign In to Dashboard'}
                </button>
              </form>

              <div className="flex items-center gap-3 text-[10px] tracking-[0.2em] uppercase text-[#8F897E]">
                <span className="flex-1 h-px bg-[#F5F1E8]/12" />
                <span>{lang === 'ar' ? 'أو' : 'OR'}</span>
                <span className="flex-1 h-px bg-[#F5F1E8]/12" />
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={handleSignIn}
                className="w-full py-3 border hairline-gold text-xs tracking-[0.16em] uppercase text-[#F5F1E8] hover:bg-[#C9A45C]/12 transition-colors cursor-pointer disabled:opacity-50"
              >
                {lang === 'ar' ? 'تسجيل الدخول بحساب Google' : 'Sign in with Google'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="w-full py-3 border hairline-gold text-xs tracking-[0.16em] uppercase text-[#F5F1E8] cursor-pointer"
            >
              {lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}
            </button>
          )}

          <button
            type="button"
            onClick={onExitToStore}
            className="w-full py-2 text-xs text-[#8F897E] hover:text-[#F5F1E8] transition-colors cursor-pointer"
          >
            {lang === 'ar' ? 'العودة إلى المتجر' : 'Return to Storefront'}
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; icon: React.ReactNode; ar: string; en: string }> = [
    { id: 'overview', icon: <LayoutDashboard className="w-4 h-4" />, ar: 'نظرة عامة', en: 'Overview' },
    { id: 'products', icon: <Package className="w-4 h-4" />, ar: 'المنتجات والفئات', en: 'Products' },
    { id: 'media', icon: <ImageIcon className="w-4 h-4" />, ar: 'الوسائط والبنرات', en: 'Media' },
    { id: 'promotions', icon: <Tag className="w-4 h-4" />, ar: 'الخصومات والكوبون', en: 'Promotions' },
    { id: 'orders', icon: <ShoppingCart className="w-4 h-4" />, ar: 'الطلبات', en: 'Orders' },
    { id: 'customers', icon: <Users className="w-4 h-4" />, ar: 'العملاء', en: 'Customers' },
    { id: 'inquiries', icon: <MessageSquare className="w-4 h-4" />, ar: 'الرسائل', en: 'Inquiries' },
    { id: 'shipping', icon: <Truck className="w-4 h-4" />, ar: 'الشحن والمحافظات', en: 'Shipping' },
    { id: 'reports', icon: <BarChart3 className="w-4 h-4" />, ar: 'التقارير', en: 'Reports' },
    { id: 'settings', icon: <Settings className="w-4 h-4" />, ar: 'الإعدادات والتدقيق', en: 'Settings' },
  ];

  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="p-5 border-b hairline-gold flex items-center justify-between">
        <SuvariLogo logoUrl={settings?.logoUrl} size="sm" />
        <button type="button" onClick={() => setDrawerOpen(false)} className="lg:hidden text-[#8F897E]">
          <X className="w-5 h-5" />
        </button>
      </div>
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setDrawerOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-[#C9A45C] text-[#09090B] font-semibold'
                : 'text-[#C8C1B3] hover:bg-[#191920] hover:text-[#F5F1E8]'
            }`}
          >
            {item.icon}
            <span className="truncate">{lang === 'ar' ? item.ar : item.en}</span>
          </button>
        ))}
      </nav>
      <div className="p-4 border-t hairline-ivory space-y-2 text-xs">
        <p className="text-[#F5F1E8] truncate" dir="ltr">{adminRecord.email}</p>
        <p className="text-[#C9A45C]">{adminRecord.role}</p>
        <div className="flex gap-2 pt-2">
          <button type="button" onClick={onExitToStore} className="flex-1 inline-flex items-center justify-center gap-1 py-2 border hairline-ivory text-[#C8C1B3] hover:text-[#F5F1E8] cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'المتجر' : 'Store'}</span>
          </button>
          <button type="button" onClick={() => signOut(auth)} className="p-2 border hairline-ivory text-[#C8C1B3] hover:text-red-400 cursor-pointer" aria-label="Sign out">
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B0B0E] text-[#F5F1E8] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 bg-[#0E0E12] border-e hairline-gold sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-[#0E0E12] border-e hairline-gold h-full">{SidebarContent}</div>
          <div className="flex-1 bg-black/75" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b hairline-ivory bg-[#0E0E12] px-4 md:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" onClick={() => setDrawerOpen(true)} className="lg:hidden p-1.5 text-[#F5F1E8]">
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm font-medium text-[#C8C1B3] truncate">
              SUVARI Admin / {navItems.find((n) => n.id === tab)?.[lang]}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLang}
              className="px-2.5 py-1 border hairline-ivory text-xs text-[#C8C1B3] hover:text-[#C9A45C] cursor-pointer"
            >
              {lang === 'ar' ? 'EN' : 'عربي'}
            </button>
            <button
              type="button"
              onClick={loadAll}
              disabled={loadingData}
              className="px-3 py-1 border hairline-gold text-xs text-[#C9A45C] hover:bg-[#C9A45C]/10 cursor-pointer"
            >
              {loadingData ? '...' : lang === 'ar' ? 'تحديث' : 'Refresh'}
            </button>
          </div>
        </header>

        <main className="p-5 md:p-8 max-w-6xl w-full mx-auto space-y-8">
          {tab === 'overview' && (
            <div className="space-y-8">
              {products.length === 0 && shippingZones.length === 0 && (
                <div className="bg-[#15151C] border hairline-gold p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-2xl text-[#F5F1E8]">
                      {lang === 'ar' ? 'تهيئة كتالوج البدل الأولي' : 'Initialize Suits-Only Starter Catalog'}
                    </h2>
                    <p className="text-xs text-[#C8C1B3] mt-1">
                      {lang === 'ar'
                        ? 'يضيف 4 فئات بدل وقمصان، 6 بدل فاخرة بدون إكسسوارات، 27 محافظة مصرية، كوبونين خصم وإعدادات المتجر.'
                        : 'Populates 4 suit categories, 6 tailored suits & shirts (no accessories), all 27 Egyptian governorates, 2 promo codes, and store settings.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={async () => {
                      setSeeding(true);
                      try {
                        await adminInitializeStarterCatalog();
                        await loadAll();
                      } finally {
                        setSeeding(false);
                      }
                    }}
                    className="px-5 py-2.5 bg-[#C9A45C] text-[#09090B] text-xs font-semibold hover:bg-[#DFBF7E] whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {seeding ? '...' : lang === 'ar' ? 'تهيئة كتالوج البدل' : 'Initialize Suits Catalog'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="bg-[#111115] border hairline-ivory p-4">
                  <p className="text-xs text-[#8F897E] mb-1">{lang === 'ar' ? 'إجمالي الطلبات' : 'Total Orders'}</p>
                  <p className="text-2xl font-semibold text-[#F5F1E8] tabular-nums">{kpis.total}</p>
                </div>
                <div className="bg-[#111115] border hairline-ivory p-4">
                  <p className="text-xs text-[#8F897E] mb-1">{lang === 'ar' ? 'الإيرادات' : 'Revenue'}</p>
                  <p className="text-xl font-semibold text-[#C9A45C] tabular-nums">{formatEgp(kpis.revenue, lang)}</p>
                </div>
                <div className="bg-[#111115] border hairline-ivory p-4">
                  <p className="text-xs text-[#8F897E] mb-1">{lang === 'ar' ? 'قيد المراجعة' : 'Pending'}</p>
                  <p className="text-2xl font-semibold text-[#F5F1E8] tabular-nums">{kpis.pending}</p>
                </div>
                <div className="bg-[#111115] border hairline-ivory p-4">
                  <p className="text-xs text-[#8F897E] mb-1">{lang === 'ar' ? 'مكتملة' : 'Completed'}</p>
                  <p className="text-2xl font-semibold text-emerald-400 tabular-nums">{kpis.completed}</p>
                </div>
                <div className="bg-[#111115] border hairline-ivory p-4">
                  <p className="text-xs text-[#8F897E] mb-1">{lang === 'ar' ? 'ملغاة' : 'Cancelled'}</p>
                  <p className="text-2xl font-semibold text-red-400 tabular-nums">{kpis.cancelled}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-[#111115] border hairline-ivory p-5">
                  <h3 className="text-sm font-semibold text-[#C9A45C] mb-4">
                    {lang === 'ar' ? 'توزيع حالات الطلبات' : 'Order Status Breakdown'}
                  </h3>
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={kpis.chartData}>
                        <XAxis dataKey="label" stroke="#8F897E" fontSize={11} />
                        <YAxis stroke="#8F897E" fontSize={11} allowDecimals={false} />
                        <Tooltip contentStyle={{ backgroundColor: '#111115', border: '1px solid #C9A45C', color: '#F5F1E8' }} />
                        <Bar dataKey="count" fill="#C9A45C" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-[#111115] border hairline-ivory p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[#C9A45C]">
                    {lang === 'ar' ? 'أحدث الطلبات' : 'Recent Orders'}
                  </h3>
                  {orders.length === 0 ? (
                    <p className="text-xs text-[#8F897E]">
                      {lang === 'ar' ? 'لا توجد طلبات مسجلة بعد.' : 'No orders received yet.'}
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#F5F1E8]/8 text-xs">
                      {orders.slice(0, 6).map((o) => (
                        <li key={o.id} className="py-2.5 flex justify-between gap-2">
                          <div>
                            <p className="font-mono text-[#C9A45C]">{o.orderNumber}</p>
                            <p className="text-[#C8C1B3]">{o.customerName}</p>
                          </div>
                          <span className="tabular-nums text-[#F5F1E8]">{formatEgp(o.totalEgp, lang)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'products' && (
            <AdminProductsTab lang={lang} products={products} categories={categories} onReload={loadAll} />
          )}
          {tab === 'media' && (
            <AdminMediaPromosTab lang={lang} mode="media" media={media} promotions={promotions} settings={settings} onReload={loadAll} />
          )}
          {tab === 'promotions' && (
            <AdminMediaPromosTab lang={lang} mode="promotions" media={media} promotions={promotions} settings={settings} onReload={loadAll} />
          )}
          {(tab === 'orders' || tab === 'customers' || tab === 'inquiries') && (
            <AdminOrdersTab
              lang={lang}
              orders={orders}
              mode={tab}
              inquiries={inquiries}
              actorRole={adminRecord.role}
              onReload={loadAll}
            />
          )}
          {(tab === 'shipping' || tab === 'reports' || tab === 'settings') && (
            <AdminShippingReportsSettingsTab
              lang={lang}
              mode={tab}
              shippingZones={shippingZones}
              orders={orders}
              products={products}
              settings={settings}
              admins={admins}
              auditLogs={auditLogs}
              actorRole={adminRecord.role}
              onReload={loadAll}
            />
          )}
        </main>
      </div>
    </div>
  );
};
