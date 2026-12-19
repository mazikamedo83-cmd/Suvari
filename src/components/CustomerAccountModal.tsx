import React, { useEffect, useState } from 'react';
import { LogOut, Package, User, X } from 'lucide-react';
import { Language } from '../types/index.ts';
import { DemoOrder } from '../types/demoCms.ts';
import {
  DemoCustomerProfile,
  fetchDemoCustomerMe,
  loginDemoCustomer,
  logoutDemoCustomer,
  registerDemoCustomer,
} from '../lib/demoCmsClient.ts';
import { formatEgp } from '../i18n/translations.ts';

interface CustomerAccountModalProps {
  open: boolean;
  lang: Language;
  token: string | null;
  profile: DemoCustomerProfile | null;
  onAuthChange: (token: string | null, profile: DemoCustomerProfile | null) => void;
  onClose: () => void;
}

export const CustomerAccountModal: React.FC<CustomerAccountModalProps> = ({
  open,
  lang,
  token,
  profile,
  onAuthChange,
  onClose,
}) => {
  const isAr = lang === 'ar';
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [orders, setOrders] = useState<DemoOrder[]>([]);

  useEffect(() => {
    if (!open || !token) return;
    let active = true;
    fetchDemoCustomerMe(token)
      .then((res) => {
        if (!active) return;
        onAuthChange(token, res.customer);
        setOrders(res.orders);
      })
      .catch(() => {
        if (active) onAuthChange(null, null);
      });
    return () => {
      active = false;
    };
  }, [open, token]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await registerDemoCustomer({ name, email, phone, password });
        onAuthChange(res.token, res.customer);
      } else {
        const res = await loginDemoCustomer({ email, password });
        onAuthChange(res.token, res.customer);
      }
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : isAr ? 'حدث خطأ.' : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    if (token) await logoutDemoCustomer(token);
    setOrders([]);
    onAuthChange(null, null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-lg bg-[#0E0D11] border hairline-gold max-h-[90vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-center justify-between border-b hairline-ivory pb-3">
          <div className="flex items-center gap-2 text-[#C9A45C]">
            <User className="w-4 h-4" />
            <h2 className="font-display text-xl text-[#F5F1E8]">
              {profile
                ? isAr ? 'حساب العميل التجريبي' : 'Demo Customer Account'
                : isAr ? 'دخول / تسجيل عميل تجريبي' : 'Demo Customer Sign In'}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="text-[#8F897E] hover:text-[#F5F1E8] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {profile ? (
          <div className="space-y-5 text-xs">
            <div className="bg-[#15141A] border hairline-gold p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#F5F1E8]">{profile.name}</p>
                <p className="text-[#8F897E]" dir="ltr">{profile.email}</p>
                <p className="text-[#C8C1B3]" dir="ltr">{profile.phone}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border hairline-ivory text-[#C8C1B3] hover:text-red-300 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isAr ? 'خروج' : 'Sign Out'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="bg-[#121116] border hairline-ivory p-3">
                <p className="text-[#8F897E]">{isAr ? 'الطلبات التجريبية' : 'Demo Orders'}</p>
                <p className="text-lg font-mono text-[#F5F1E8] mt-0.5">{orders.length}</p>
              </div>
              <div className="bg-[#121116] border hairline-ivory p-3">
                <p className="text-[#8F897E]">{isAr ? 'إجمالي المشتريات' : 'Total Spent'}</p>
                <p className="text-base font-mono text-[#C9A45C] mt-0.5">{formatEgp(profile.totalSpentEgp, lang)}</p>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-[#C9A45C] font-semibold flex items-center gap-1.5">
                <Package className="w-4 h-4" />
                <span>{isAr ? 'سجل طلباتي التجريبية' : 'My Demo Orders'}</span>
              </h3>
              {orders.length === 0 ? (
                <p className="text-[#8F897E] py-4 text-center border hairline-ivory">
                  {isAr ? 'لم تقم بإتمام أي طلب تجريبي بعد.' : 'No demo orders yet.'}
                </p>
              ) : (
                <ul className="space-y-2">
                  {orders.map((ord) => (
                    <li key={ord.id} className="bg-[#121116] border hairline-ivory p-3 flex justify-between items-center gap-2">
                      <div>
                        <p className="font-mono text-[#C9A45C]">{ord.orderNumber}</p>
                        <p className="text-[#8F897E]">
                          {ord.items.length} {isAr ? 'منتجات' : 'items'} · {ord.status}
                        </p>
                      </div>
                      <span className="font-semibold text-[#F5F1E8] tabular-nums">{formatEgp(ord.totalEgp, lang)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 border hairline-ivory">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className={`py-2 cursor-pointer ${mode === 'login' ? 'bg-[#C9A45C] text-[#09090B] font-semibold' : 'text-[#C8C1B3]'}`}
              >
                {isAr ? 'تسجيل الدخول' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(''); }}
                className={`py-2 cursor-pointer ${mode === 'register' ? 'bg-[#C9A45C] text-[#09090B] font-semibold' : 'text-[#C8C1B3]'}`}
              >
                {isAr ? 'حساب جديد' : 'Create Account'}
              </button>
            </div>

            <div className="bg-[#15141A] border hairline-gold p-2.5 text-[11px] text-[#C8C1B3]">
              {isAr
                ? 'حساب تجريبي منفصل تماماً عن بيانات الإنتاج. يمكنك متابعة طلباتك التجريبية فوراً.'
                : 'Isolated demo customer account — completely separate from production data.'}
            </div>

            {error && <div className="bg-red-950/50 border border-red-500/40 p-2.5 text-red-200">{error}</div>}

            {mode === 'register' && (
              <>
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder={isAr ? 'الاسم الكامل' : 'Full Name'} className="w-full bg-[#070607] border hairline-ivory px-3 py-2.5 text-[#F5F1E8]" />
                <input required dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="010XXXXXXXX" className="w-full bg-[#070607] border hairline-ivory px-3 py-2.5 text-[#F5F1E8]" />
              </>
            )}
            <input required type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="demo@example.com" className="w-full bg-[#070607] border hairline-ivory px-3 py-2.5 text-[#F5F1E8]" />
            <input required type="password" dir="ltr" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={isAr ? 'كلمة المرور (6 أحرف على الأقل)' : 'Password (6+ chars)'} className="w-full bg-[#070607] border hairline-ivory px-3 py-2.5 text-[#F5F1E8]" />

            <button type="submit" disabled={loading} className="w-full py-3 bg-[#C9A45C] text-[#09090B] font-semibold cursor-pointer disabled:opacity-50">
              {loading ? '...' : mode === 'register' ? (isAr ? 'إنشاء حساب تجريبي' : 'Create Demo Account') : (isAr ? 'دخول' : 'Sign In')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
