import {
  AdminDemoCmsStatePayload,
  DemoOrder,
  PublicDemoCmsPayload,
} from '../types/demoCms.ts';

export const DEMO_CMS_EVENT = 'suvari:demo-cms-updated';

export async function fetchPublicDemoCms(): Promise<PublicDemoCmsPayload> {
  const res = await fetch('/api/demo-cms/public', { cache: 'no-store' });
  if (!res.ok) throw new Error('تعذر تحميل بيانات المتجر التجريبي.');
  return (await res.json()) as PublicDemoCmsPayload;
}

export function broadcastDemoCmsUpdated() {
  window.dispatchEvent(new CustomEvent(DEMO_CMS_EVENT));
}

export async function adminCmsRequest<T = AdminDemoCmsStatePayload>(
  path: string,
  authToken: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown } = {}
): Promise<T> {
  const res = await fetch(path, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${authToken}`,
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  if (options.method && options.method !== 'GET') {
    broadcastDemoCmsUpdated();
  }
  return data;
}

export interface DemoCustomerProfile {
  id: string;
  name: string;
  email?: string;
  phone: string;
  address?: string;
  governorateCode?: string;
  orderCount: number;
  totalSpentEgp: number;
}

export async function registerDemoCustomer(payload: {
  name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<{ token: string; customer: DemoCustomerProfile }> {
  const res = await fetch('/api/demo-cms/customer/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { token?: string; customer?: DemoCustomerProfile; error?: string };
  if (!res.ok || !data.token || !data.customer) {
    throw new Error(data.error || 'تعذر إنشاء حساب العميل التجريبي.');
  }
  return { token: data.token, customer: data.customer };
}

export async function loginDemoCustomer(payload: {
  email: string;
  password: string;
}): Promise<{ token: string; customer: DemoCustomerProfile }> {
  const res = await fetch('/api/demo-cms/customer/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { token?: string; customer?: DemoCustomerProfile; error?: string };
  if (!res.ok || !data.token || !data.customer) {
    throw new Error(data.error || 'بيانات الدخول غير صحيحة.');
  }
  return { token: data.token, customer: data.customer };
}

export async function fetchDemoCustomerMe(
  token: string
): Promise<{ customer: DemoCustomerProfile; orders: DemoOrder[] }> {
  const res = await fetch('/api/demo-cms/customer/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await res.json().catch(() => ({}))) as { customer?: DemoCustomerProfile; orders?: DemoOrder[]; error?: string };
  if (!res.ok || !data.customer) {
    throw new Error(data.error || 'انتهت جلسة العميل.');
  }
  return { customer: data.customer, orders: data.orders || [] };
}

export async function logoutDemoCustomer(token: string): Promise<void> {
  await fetch('/api/demo-cms/customer/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => {});
}

export async function placeDemoOrder(
  payload: {
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    governorateCode: string;
    address: string;
    notes?: string;
    couponCode?: string;
    items: Array<{ productId: string; variantId: string; quantity: number }>;
  },
  customerToken?: string | null
): Promise<{ ok: true; isDemo: true; orderNumber: string; phoneLast4: string; totalEgp: number }> {
  const res = await fetch('/api/demo-cms/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(customerToken ? { Authorization: `Bearer ${customerToken}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    isDemo?: boolean;
    orderNumber?: string;
    phoneLast4?: string;
    totalEgp?: number;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.orderNumber || !data.phoneLast4) {
    throw new Error(data.error || 'تعذر تسجيل الطلب التجريبي.');
  }
  return {
    ok: true,
    isDemo: true,
    orderNumber: data.orderNumber,
    phoneLast4: data.phoneLast4,
    totalEgp: data.totalEgp || 0,
  };
}

export async function trackDemoOrder(orderNumber: string, phoneLast4: string) {
  const res = await fetch('/api/demo-cms/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderNumber, phoneLast4 }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return null;
  return data;
}

export async function compressUploadImage(file: File, maxSide = 1000): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('يُسمح فقط بصور JPEG أو PNG أو WebP.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('حجم الصورة يجب أن يكون أقل من 5 ميجابايت.');
  }
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة الملف.'));
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('الصورة غير صالحة.'));
    el.src = rawUrl;
  });
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(64, Math.round((img.naturalWidth || 600) * scale));
  const h = Math.max(64, Math.round((img.naturalHeight || 600) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('المتصفح لا يدعم ضغط الصور.');
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.82);
}
