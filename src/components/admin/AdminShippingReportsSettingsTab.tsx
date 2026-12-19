import React, { useMemo, useState } from 'react';
import { Download, Save } from 'lucide-react';
import {
  AdminProduct,
  AdminRole,
  AdminUser,
  AuditLog,
  Language,
  Order,
  ShippingZone,
  StoreSettings,
} from '../../types/index.ts';
import {
  adminSaveAdminUser,
  adminSaveSettings,
  adminSaveShippingZone,
} from '../../lib/firestoreService.ts';
import { DEFAULT_STORE_SETTINGS } from '../../data/seedCatalog.ts';
import { formatEgp } from '../../i18n/translations.ts';

interface Props {
  lang: Language;
  mode: 'shipping' | 'reports' | 'settings';
  shippingZones: ShippingZone[];
  orders: Order[];
  products: AdminProduct[];
  settings: StoreSettings | null;
  admins: AdminUser[];
  auditLogs: AuditLog[];
  actorRole: AdminRole;
  onReload: () => Promise<void>;
}

export const AdminShippingReportsSettingsTab: React.FC<Props> = ({
  lang,
  mode,
  shippingZones,
  orders,
  products,
  settings,
  admins,
  auditLogs,
  actorRole,
  onReload,
}) => {
  const [editedZones, setEditedZones] = useState<Record<string, ShippingZone>>({});
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [settingsForm, setSettingsForm] = useState<Omit<StoreSettings, 'updatedAt'>>(
    settings || DEFAULT_STORE_SETTINGS
  );
  const [savedMsg, setSavedMsg] = useState('');
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<AdminRole>('manager');

  const reportStats = useMemo(() => {
    const filtered = orders.filter((o) => {
      if (o.status === 'cancelled') return false;
      const created = o.statusHistory?.[0]?.at?.slice(0, 10) || '';
      if (dateFrom && created && created < dateFrom) return false;
      if (dateTo && created && created > dateTo) return false;
      return true;
    });
    const revenue = filtered.reduce((s, o) => s + o.totalEgp, 0);
    const privateCostByProduct = new Map(products.map((p) => [p.id, p.costPrice]));
    const cost = filtered.reduce((s, o) => {
      if (typeof o.costTotalEgp === 'number') return s + o.costTotalEgp;
      return (
        s +
        o.items.reduce(
          (itemSum, item) => itemSum + (privateCostByProduct.get(item.productId) || 0) * item.quantity,
          0
        )
      );
    }, 0);
    const profit = revenue - cost;
    const invValue = products.reduce((s, p) => s + p.stockQuantity * p.costPrice, 0);

    const productSales = new Map<string, { name: string; qty: number; rev: number }>();
    filtered.forEach((o) => {
      o.items.forEach((item) => {
        const prev = productSales.get(item.sku);
        if (!prev) {
          productSales.set(item.sku, {
            name: lang === 'ar' ? item.nameAr : item.nameEn,
            qty: item.quantity,
            rev: item.unitPrice * item.quantity,
          });
        } else {
          prev.qty += item.quantity;
          prev.rev += item.unitPrice * item.quantity;
        }
      });
    });

    return {
      orderCount: filtered.length,
      revenue,
      cost,
      profit,
      invValue,
      bestSellers: Array.from(productSales.values()).sort((a, b) => b.rev - a.rev),
    };
  }, [orders, products, dateFrom, dateTo, lang]);

  const exportCsv = () => {
    const headers = ['OrderNumber', 'Customer', 'Governorate', 'Status', 'TotalEGP', 'CostEGP'];
    const rows = orders.map((o) => [
      o.orderNumber,
      `"${o.customerName.replace(/"/g, '""')}"`,
      o.governorateNameEn,
      o.status,
      o.totalEgp,
      o.costTotalEgp || 0,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `suvari-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (mode === 'shipping') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-3xl text-[#F5F1E8]">
              {lang === 'ar' ? 'الشحن ومحافظات مصر الـ 27' : 'Egypt Governorates Shipping'}
            </h2>
            <p className="text-xs text-[#8F897E] mt-1">
              {lang === 'ar' ? 'عدل سعر الشحن ومدة التوصيل لكل محافظة.' : 'Configure delivery fee and estimated transit time per governorate.'}
            </p>
          </div>
          <span className="text-xs text-[#C9A45C] tabular-nums">
            {lang === 'ar' ? 'حد الشحن المجاني:' : 'Free Shipping ≥'} {formatEgp(settings?.freeShippingThresholdEgp || 2500, lang)}
          </span>
        </div>

        <div className="overflow-x-auto border hairline-ivory bg-[#111115]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b hairline-ivory text-xs text-[#8F897E]">
                <th className="py-3 px-4 text-start font-medium">{lang === 'ar' ? 'المحافظة' : 'Governorate'}</th>
                <th className="py-3 px-3 text-start font-medium">{lang === 'ar' ? 'الرسوم (ج.م)' : 'Fee (EGP)'}</th>
                <th className="py-3 px-3 text-start font-medium">ETA</th>
                <th className="py-3 px-3 text-start font-medium">{lang === 'ar' ? 'مفعل' : 'Active'}</th>
                <th className="py-3 px-4 text-end font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F1E8]/8">
              {shippingZones.map((zone) => {
                const draft = editedZones[zone.id] || zone;
                return (
                  <tr key={zone.id}>
                    <td className="py-2.5 px-4 text-xs text-[#F5F1E8] whitespace-nowrap">
                      {lang === 'ar' ? zone.nameAr : zone.nameEn}
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min={0}
                        value={draft.feeEgp}
                        onChange={(e) => setEditedZones({ ...editedZones, [zone.id]: { ...draft, feeEgp: Number(e.target.value) } })}
                        className="w-24 bg-[#0A0A0D] border hairline-ivory px-2 py-1 text-xs tabular-nums text-[#F5F1E8]"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        value={lang === 'ar' ? draft.etaAr : draft.etaEn}
                        onChange={(e) =>
                          setEditedZones({
                            ...editedZones,
                            [zone.id]: lang === 'ar' ? { ...draft, etaAr: e.target.value } : { ...draft, etaEn: e.target.value },
                          })
                        }
                        className="w-36 bg-[#0A0A0D] border hairline-ivory px-2 py-1 text-xs text-[#F5F1E8]"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        checked={draft.active}
                        onChange={(e) => setEditedZones({ ...editedZones, [zone.id]: { ...draft, active: e.target.checked } })}
                        className="accent-[#C9A45C]"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-end">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminSaveShippingZone(draft);
                          await onReload();
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1 border hairline-gold text-xs text-[#C9A45C] hover:bg-[#C9A45C] hover:text-[#09090B] cursor-pointer"
                      >
                        <Save className="w-3 h-3" />
                        <span>{lang === 'ar' ? 'حفظ' : 'Save'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (mode === 'reports') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-3xl text-[#F5F1E8]">
            {lang === 'ar' ? 'التقارير المالية والمخزون' : 'Financial & Inventory Reports'}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="bg-[#0E0E12] border hairline-ivory px-3 py-1.5 text-xs text-[#F5F1E8]" />
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="bg-[#0E0E12] border hairline-ivory px-3 py-1.5 text-xs text-[#F5F1E8]" />
            <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 px-4 py-1.5 border hairline-gold text-xs text-[#F5F1E8] hover:bg-[#C9A45C] hover:text-[#09090B] cursor-pointer">
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#111115] border hairline-ivory p-5">
            <p className="text-xs text-[#8F897E] mb-1">{lang === 'ar' ? 'الإيرادات' : 'Revenue'}</p>
            <p className="text-2xl font-semibold text-[#C9A45C] tabular-nums">{formatEgp(reportStats.revenue, lang)}</p>
          </div>
          <div className="bg-[#111115] border hairline-ivory p-5">
            <p className="text-xs text-[#8F897E] mb-1">{lang === 'ar' ? 'صافي الربح التقديري' : 'Gross Profit'}</p>
            <p className="text-2xl font-semibold text-[#F5F1E8] tabular-nums">{formatEgp(reportStats.profit, lang)}</p>
          </div>
          <div className="bg-[#111115] border hairline-ivory p-5">
            <p className="text-xs text-[#8F897E] mb-1">{lang === 'ar' ? 'عدد الطلبات' : 'Sales Count'}</p>
            <p className="text-2xl font-semibold text-[#F5F1E8] tabular-nums">{reportStats.orderCount}</p>
          </div>
          <div className="bg-[#111115] border hairline-ivory p-5">
            <p className="text-xs text-[#8F897E] mb-1">{lang === 'ar' ? 'قيمة المخزون (تكلفة)' : 'Inventory Value'}</p>
            <p className="text-2xl font-semibold text-[#F5F1E8] tabular-nums">{formatEgp(reportStats.invValue, lang)}</p>
          </div>
        </div>

        <div className="bg-[#111115] border hairline-ivory p-5">
          <h3 className="text-sm font-semibold text-[#C9A45C] mb-4">{lang === 'ar' ? 'الأكثر مبيعاً' : 'Best-Selling Products'}</h3>
          {reportStats.bestSellers.length === 0 ? (
            <p className="text-xs text-[#8F897E]">{lang === 'ar' ? 'لا توجد مبيعات في الفترة المحددة.' : 'No sales recorded in this date range.'}</p>
          ) : (
            <ul className="divide-y divide-[#F5F1E8]/8 text-xs">
              {reportStats.bestSellers.map((bs, i) => (
                <li key={i} className="py-2.5 flex justify-between gap-4">
                  <span className="text-[#F5F1E8]">{bs.name}</span>
                  <span className="text-[#8F897E] tabular-nums">{bs.qty} pcs · <strong className="text-[#C9A45C]">{formatEgp(bs.rev, lang)}</strong></span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  // Settings + RBAC + Audit Logs
  return (
    <div className="space-y-8">
      <h2 className="font-display text-3xl text-[#F5F1E8]">
        {lang === 'ar' ? 'الإعدادات والصلاحيات وسجل التدقيق' : 'Settings, Roles & Audit Logs'}
      </h2>

      {savedMsg && <div className="bg-[#17171D] border hairline-gold px-4 py-2.5 text-xs text-[#C9A45C]">{savedMsg}</div>}

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await adminSaveSettings(settingsForm);
          setSavedMsg(lang === 'ar' ? 'تم حفظ إعدادات المتجر بنجاح.' : 'Store settings saved.');
          await onReload();
        }}
        className="bg-[#111115] border hairline-gold p-6 grid grid-cols-1 md:grid-cols-2 gap-4"
      >
        <div>
          <label className="block text-[11px] text-[#8F897E] mb-1">Brand Name</label>
          <input value={settingsForm.brandName} onChange={(e) => setSettingsForm({ ...settingsForm, brandName: e.target.value })} className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-sm text-[#F5F1E8]" />
        </div>
        <div>
          <label className="block text-[11px] text-[#8F897E] mb-1">{lang === 'ar' ? 'حد الشحن المجاني (ج.م)' : 'Free Shipping Threshold (EGP)'}</label>
          <input type="number" min={0} value={settingsForm.freeShippingThresholdEgp} onChange={(e) => setSettingsForm({ ...settingsForm, freeShippingThresholdEgp: Number(e.target.value) })} className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-sm tabular-nums text-[#F5F1E8]" />
        </div>
        <div>
          <label className="block text-[11px] text-[#8F897E] mb-1">Arabic Hero Headline</label>
          <input value={settingsForm.heroHeadlineAr || ''} onChange={(e) => setSettingsForm({ ...settingsForm, heroHeadlineAr: e.target.value })} className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-sm text-[#F5F1E8]" />
        </div>
        <div>
          <label className="block text-[11px] text-[#8F897E] mb-1">English Hero Headline</label>
          <input dir="ltr" value={settingsForm.heroHeadlineEn || ''} onChange={(e) => setSettingsForm({ ...settingsForm, heroHeadlineEn: e.target.value })} className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-sm text-[#F5F1E8]" />
        </div>
        <div>
          <label className="block text-[11px] text-[#8F897E] mb-1">Contact Email</label>
          <input dir="ltr" value={settingsForm.contactEmail || ''} onChange={(e) => setSettingsForm({ ...settingsForm, contactEmail: e.target.value })} className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-sm text-[#F5F1E8]" />
        </div>
        <div>
          <label className="block text-[11px] text-[#8F897E] mb-1">Contact Phone</label>
          <input dir="ltr" value={settingsForm.contactPhone || ''} onChange={(e) => setSettingsForm({ ...settingsForm, contactPhone: e.target.value })} className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-sm text-[#F5F1E8]" />
        </div>
        <div>
          <label className="block text-[11px] text-[#8F897E] mb-1">Official Logo URL</label>
          <input dir="ltr" value={settingsForm.logoUrl || ''} onChange={(e) => setSettingsForm({ ...settingsForm, logoUrl: e.target.value })} placeholder="Leave empty for built-in geometric emblem" className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]" />
        </div>
        <div>
          <label className="block text-[11px] text-[#8F897E] mb-1">Default Language</label>
          <select value={settingsForm.defaultLanguage} onChange={(e) => setSettingsForm({ ...settingsForm, defaultLanguage: e.target.value as Language })} className="w-full bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-sm text-[#F5F1E8]">
            <option value="ar">Arabic (RTL)</option>
            <option value="en">English (LTR)</option>
          </select>
        </div>
        <div className="md:col-span-2 flex justify-end">
          <button type="submit" className="px-6 py-2.5 bg-[#C9A45C] text-[#09090B] text-xs font-semibold hover:bg-[#DFBF7E] cursor-pointer">
            {lang === 'ar' ? 'حفظ الإعدادات' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Admin Accounts RBAC */}
      <div className="bg-[#111115] border hairline-ivory p-6 space-y-4">
        <h3 className="text-sm font-semibold text-[#C9A45C]">{lang === 'ar' ? 'صلاحيات المديرين' : 'Admin Accounts & RBAC'}</h3>
        {actorRole === 'super_admin' ? (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <input dir="ltr" value={newAdminUid} onChange={(e) => setNewAdminUid(e.target.value)} placeholder="Firebase UID" className="bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]" />
            <input dir="ltr" value={newAdminEmail} onChange={(e) => setNewAdminEmail(e.target.value)} placeholder="admin@email.com" className="bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]" />
            <select value={newAdminRole} onChange={(e) => setNewAdminRole(e.target.value as AdminRole)} className="bg-[#0A0A0D] border hairline-ivory px-3 py-2 text-xs text-[#F5F1E8]">
              <option value="super_admin">super_admin</option>
              <option value="manager">manager</option>
              <option value="staff">staff</option>
            </select>
            <button
              type="button"
              onClick={async () => {
                if (!newAdminUid.trim() || !newAdminEmail.trim()) return;
                try {
                  await adminSaveAdminUser(
                    newAdminUid,
                    { email: newAdminEmail, role: newAdminRole, active: true },
                    false,
                    actorRole
                  );
                  setNewAdminUid('');
                  setNewAdminEmail('');
                  await onReload();
                } catch (err) {
                  setSavedMsg(err instanceof Error ? err.message : 'Unable to save admin account.');
                }
              }}
              className="bg-[#C9A45C] text-[#09090B] text-xs font-semibold cursor-pointer py-2"
            >
              Add Admin
            </button>
          </div>
        ) : (
          <p className="text-xs text-[#8F897E]">
            {lang === 'ar'
              ? 'تعديل حسابات المديرين متاح فقط للمشرف العام (super_admin).'
              : 'Admin account changes are restricted to super_admin.'}
          </p>
        )}
        <ul className="divide-y divide-[#F5F1E8]/8 text-xs">
          {admins.map((a) => (
            <li key={a.id} className="py-2 flex justify-between gap-2">
              <span className="text-[#F5F1E8]" dir="ltr">{a.email} ({a.id})</span>
              <span className="text-[#C9A45C]">{a.role} · {a.active ? 'active' : 'disabled'}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Audit Logs */}
      <div className="bg-[#111115] border hairline-ivory p-6 space-y-3">
        <h3 className="text-sm font-semibold text-[#C9A45C]">{lang === 'ar' ? 'سجل التدقيق الأمني' : 'Security Audit Log'}</h3>
        <div className="max-h-64 overflow-y-auto divide-y divide-[#F5F1E8]/8 text-xs">
          {auditLogs.map((log) => (
            <div key={log.id} className="py-2 flex flex-wrap justify-between gap-2">
              <div>
                <span className="font-mono text-[#C9A45C]">{log.action}</span>
                <span className="text-[#C8C1B3]"> — {log.summary}</span>
              </div>
              <span className="text-[#8F897E] font-mono" dir="ltr">{log.actorEmail}</span>
            </div>
          ))}
          {auditLogs.length === 0 && (
            <p className="text-[#8F897E]">{lang === 'ar' ? 'لا توجد عمليات مسجلة بعد.' : 'No audit entries yet.'}</p>
          )}
        </div>
      </div>
    </div>
  );
};
