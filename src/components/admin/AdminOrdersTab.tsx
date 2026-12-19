import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { AdminRole, Inquiry, Language, Order, OrderStatus } from '../../types/index.ts';
import { adminUpdateInquiryStatus, adminUpdateOrderStatus } from '../../lib/firestoreService.ts';
import { COPY, formatEgp } from '../../i18n/translations.ts';

interface AdminOrdersTabProps {
  lang: Language;
  orders: Order[];
  mode: 'orders' | 'customers' | 'inquiries';
  inquiries: Inquiry[];
  actorRole: AdminRole;
  onReload: () => Promise<void>;
}

const STATUS_ACTIONS: Array<{
  status: OrderStatus;
  labelAr: string;
  labelEn: string;
  noteAr: string;
  noteEn: string;
}> = [
  { status: 'confirmed', labelAr: 'تأكيد الطلب', labelEn: 'Confirm', noteAr: 'تم تأكيد الطلب هاتفياً وتجهيزه للشحن.', noteEn: 'Order confirmed and queued for dispatch.' },
  { status: 'shipped', labelAr: 'تم الشحن', labelEn: 'Mark Shipped', noteAr: 'تم تسليم الطلب لشركة الشحن.', noteEn: 'Order handed over to courier.' },
  { status: 'delivered', labelAr: 'تم التسليم', labelEn: 'Mark Delivered', noteAr: 'تم تسليم الطلب وتحصيل القيمة.', noteEn: 'Order delivered and COD collected.' },
  { status: 'cancelled', labelAr: 'إلغاء الطلب', labelEn: 'Cancel', noteAr: 'تم إلغاء الطلب من لوحة الإدارة.', noteEn: 'Order cancelled by administrator.' },
];

export const AdminOrdersTab: React.FC<AdminOrdersTabProps> = ({
  lang,
  orders,
  mode,
  inquiries,
  actorRole,
  onReload,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [updating, setUpdating] = useState(false);
  const [statusError, setStatusError] = useState('');

  const stLabels = COPY[lang].track.statuses;

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (q) {
        const hay = `${o.orderNumber} ${o.customerName} ${o.customerPhone} ${o.governorateNameAr} ${o.governorateNameEn}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, search, statusFilter]);

  const customers = useMemo(() => {
    const map = new Map<string, {
      phone: string;
      name: string;
      email: string;
      governorate: string;
      orderCount: number;
      totalSpent: number;
      lastOrder: string;
    }>();
    orders.forEach((o) => {
      const key = o.customerPhone.replace(/\D/g, '');
      const prev = map.get(key);
      const spend = o.status === 'cancelled' ? 0 : o.totalEgp;
      if (!prev) {
        map.set(key, {
          phone: o.customerPhone,
          name: o.customerName,
          email: o.customerEmail || '',
          governorate: lang === 'ar' ? o.governorateNameAr : o.governorateNameEn,
          orderCount: 1,
          totalSpent: spend,
          lastOrder: o.orderNumber,
        });
      } else {
        prev.orderCount += 1;
        prev.totalSpent += spend;
      }
    });
    return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [orders, lang]);

  if (mode === 'customers') {
    return (
      <div className="space-y-6">
        <h2 className="font-display text-3xl text-[#F5F1E8]">
          {lang === 'ar' ? 'قاعدة العملاء' : 'Customers Directory'}
        </h2>
        <div className="overflow-x-auto border hairline-ivory bg-[#111115]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b hairline-ivory text-xs text-[#8F897E]">
                <th className="py-3 px-4 text-start font-medium">{lang === 'ar' ? 'العميل' : 'Customer'}</th>
                <th className="py-3 px-3 text-start font-medium">{lang === 'ar' ? 'الهاتف' : 'Phone'}</th>
                <th className="py-3 px-3 text-start font-medium">{lang === 'ar' ? 'المحافظة' : 'Governorate'}</th>
                <th className="py-3 px-3 text-end font-medium">{lang === 'ar' ? 'الطلبات' : 'Orders'}</th>
                <th className="py-3 px-4 text-end font-medium">{lang === 'ar' ? 'إجمالي المشتريات' : 'Total Spent'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F1E8]/8">
              {customers.map((c) => (
                <tr key={c.phone} className="hover:bg-[#17171D]">
                  <td className="py-3 px-4 text-[#F5F1E8]">{c.name}</td>
                  <td className="py-3 px-3 font-mono text-xs text-[#C8C1B3]" dir="ltr">{c.phone}</td>
                  <td className="py-3 px-3 text-xs text-[#8F897E]">{c.governorate}</td>
                  <td className="py-3 px-3 text-xs text-end tabular-nums text-[#F5F1E8]">{c.orderCount}</td>
                  <td className="py-3 px-4 text-xs text-end tabular-nums text-[#C9A45C] font-semibold">
                    {formatEgp(c.totalSpent, lang)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {customers.length === 0 && (
            <div className="p-8 text-center text-xs text-[#8F897E]">
              {lang === 'ar' ? 'لا يوجد عملاء بعد.' : 'No customer records yet.'}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (mode === 'inquiries') {
    return (
      <div className="space-y-6">
        <h2 className="font-display text-3xl text-[#F5F1E8]">
          {lang === 'ar' ? 'رسائل العملاء' : 'Client Inquiries'}
        </h2>
        <div className="space-y-3">
          {inquiries.map((inq) => (
            <div key={inq.id} className="bg-[#111115] border hairline-ivory p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-[#F5F1E8]">
                  {inq.name} · <span className="text-xs text-[#8F897E]">{inq.subject || 'Inquiry'}</span>
                </p>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#C9A45C]">{inq.status}</span>
                  {inq.status !== 'closed' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await adminUpdateInquiryStatus(inq.id, inq.status === 'new' ? 'replied' : 'closed');
                        await onReload();
                      }}
                      className="px-2.5 py-1 border hairline-ivory text-[#C8C1B3] hover:text-[#F5F1E8] cursor-pointer"
                    >
                      {inq.status === 'new' ? 'Mark Replied' : 'Close'}
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-[#C8C1B3] leading-relaxed">{inq.message}</p>
              <p className="text-[11px] text-[#8F897E]" dir="ltr">{inq.email} {inq.phone}</p>
            </div>
          ))}
          {inquiries.length === 0 && (
            <div className="p-8 text-center text-xs text-[#8F897E] border hairline-ivory bg-[#111115]">
              {lang === 'ar' ? 'لا توجد رسائل.' : 'No inquiries yet.'}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-3xl text-[#F5F1E8]">
          {lang === 'ar' ? 'إدارة الطلبات' : 'Orders Management'}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'ar' ? 'رقم الطلب / العميل / الهاتف...' : 'Order #, name, phone...'}
            className="bg-[#0E0E12] border hairline-ivory px-3 py-1.5 text-xs text-[#F5F1E8] outline-none"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
            className="bg-[#0E0E12] border hairline-ivory px-3 py-1.5 text-xs text-[#F5F1E8] outline-none cursor-pointer"
          >
            <option value="all">{lang === 'ar' ? 'كل الحالات' : 'All Statuses'}</option>
            {(['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]).map((s) => (
              <option key={s} value={s}>{stLabels[s]}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto border hairline-ivory bg-[#111115]">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b hairline-ivory text-xs text-[#8F897E]">
              <th className="py-3 px-4 text-start font-medium">{lang === 'ar' ? 'رقم الطلب' : 'Order #'}</th>
              <th className="py-3 px-3 text-start font-medium">{lang === 'ar' ? 'العميل' : 'Customer'}</th>
              <th className="py-3 px-3 text-start font-medium">{lang === 'ar' ? 'المحافظة' : 'Governorate'}</th>
              <th className="py-3 px-3 text-end font-medium">{lang === 'ar' ? 'الإجمالي' : 'Total'}</th>
              <th className="py-3 px-3 text-start font-medium">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
              <th className="py-3 px-4 text-end font-medium">{lang === 'ar' ? 'تفاصيل' : 'Action'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F5F1E8]/8">
            {filteredOrders.map((o) => (
              <tr key={o.id} className="hover:bg-[#17171D]">
                <td className="py-3 px-4 font-mono text-xs text-[#C9A45C] whitespace-nowrap">{o.orderNumber}</td>
                <td className="py-3 px-3 text-xs text-[#F5F1E8]">{o.customerName}</td>
                <td className="py-3 px-3 text-xs text-[#C8C1B3]">{lang === 'ar' ? o.governorateNameAr : o.governorateNameEn}</td>
                <td className="py-3 px-3 text-xs text-end tabular-nums text-[#F5F1E8] font-medium">{formatEgp(o.totalEgp, lang)}</td>
                <td className="py-3 px-3 text-xs whitespace-nowrap">{stLabels[o.status]}</td>
                <td className="py-3 px-4 text-end">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(o)}
                    className="px-3 py-1 border hairline-gold text-xs text-[#F5F1E8] hover:bg-[#C9A45C] hover:text-[#09090B] cursor-pointer"
                  >
                    {lang === 'ar' ? 'إدارة' : 'Manage'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filteredOrders.length === 0 && (
          <div className="p-8 text-center text-xs text-[#8F897E]">
            {lang === 'ar' ? 'لا توجد طلبات مطابقة.' : 'No orders found.'}
          </div>
        )}
      </div>

      {/* Order Detail & Workflow Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-[#111115] border hairline-gold p-6 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b hairline-ivory pb-3">
              <div>
                <p className="font-mono text-sm text-[#C9A45C]">{selectedOrder.orderNumber}</p>
                <p className="text-xs text-[#8F897E]">{stLabels[selectedOrder.status]} · COD</p>
              </div>
              <button type="button" onClick={() => setSelectedOrder(null)} className="text-[#8F897E] hover:text-[#F5F1E8] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#C8C1B3]">
              <div>
                <p className="text-[#8F897E] mb-1">{lang === 'ar' ? 'بيانات العميل' : 'Customer'}</p>
                <p className="text-[#F5F1E8] font-medium">{selectedOrder.customerName}</p>
                <p dir="ltr" className="text-start font-mono mt-0.5">{selectedOrder.customerPhone}</p>
                {selectedOrder.customerEmail && <p dir="ltr" className="text-start">{selectedOrder.customerEmail}</p>}
              </div>
              <div>
                <p className="text-[#8F897E] mb-1">{lang === 'ar' ? 'عنوان التوصيل' : 'Delivery'}</p>
                <p className="text-[#F5F1E8]">{lang === 'ar' ? selectedOrder.governorateNameAr : selectedOrder.governorateNameEn}</p>
                <p className="mt-0.5 leading-relaxed">{selectedOrder.address}</p>
              </div>
            </div>

            <div className="border-t hairline-ivory pt-4">
              <p className="text-xs text-[#C9A45C] font-semibold mb-2">{lang === 'ar' ? 'المنتجات' : 'Items'}</p>
              <ul className="space-y-2 text-xs">
                {selectedOrder.items.map((item, idx) => (
                  <li key={idx} className="flex justify-between gap-2 border-b hairline-ivory pb-2">
                    <span className="text-[#F5F1E8]">
                      {lang === 'ar' ? item.nameAr : item.nameEn} ({lang === 'ar' ? item.variantLabelAr : item.variantLabelEn}) ×{item.quantity}
                    </span>
                    <span className="tabular-nums text-[#C9A45C]">{formatEgp(item.unitPrice * item.quantity, lang)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex justify-between text-sm font-semibold text-[#F5F1E8] pt-3">
                <span>{lang === 'ar' ? 'الإجمالي' : 'Total'}</span>
                <span className="tabular-nums text-[#C9A45C]">{formatEgp(selectedOrder.totalEgp, lang)}</span>
              </div>
            </div>

            {/* Workflow Buttons */}
            <div className="border-t hairline-ivory pt-4">
              <p className="text-xs text-[#8F897E] mb-2">{lang === 'ar' ? 'تحديث الحالة' : 'Update Status'}</p>
              <div className="flex flex-wrap gap-2">
                {STATUS_ACTIONS.map((act) => (
                  <button
                    key={act.status}
                    type="button"
                    disabled={
                      updating ||
                      selectedOrder.status === act.status ||
                      ((selectedOrder.status === 'delivered' || selectedOrder.status === 'cancelled') &&
                        actorRole !== 'super_admin')
                    }
                    onClick={async () => {
                      setUpdating(true);
                      setStatusError('');
                      try {
                        await adminUpdateOrderStatus(
                          selectedOrder,
                          act.status,
                          act.noteAr,
                          act.noteEn,
                          actorRole === 'super_admin'
                        );
                        await onReload();
                        setSelectedOrder(null);
                      } catch (err) {
                        setStatusError(err instanceof Error ? err.message : 'Status update failed');
                      } finally {
                        setUpdating(false);
                      }
                    }}
                    className={`px-3.5 py-2 text-xs border cursor-pointer disabled:opacity-40 ${
                      act.status === 'cancelled'
                        ? 'border-red-500/50 text-red-300 hover:bg-red-950/40'
                        : 'border-[#C9A45C]/60 text-[#F5F1E8] hover:bg-[#C9A45C] hover:text-[#09090B]'
                    }`}
                  >
                    {lang === 'ar' ? act.labelAr : act.labelEn}
                  </button>
                ))}
              </div>
              {statusError && (
                <p className="text-xs text-red-300 mt-2">{statusError}</p>
              )}
            </div>

            <div className="border-t hairline-ivory pt-4 space-y-1.5 text-xs">
              <p className="text-[#8F897E]">{lang === 'ar' ? 'سجل الحالات' : 'Status History'}</p>
              {selectedOrder.statusHistory.map((h, i) => (
                <div key={i} className="flex justify-between gap-3 text-[#C8C1B3]">
                  <span>{stLabels[h.status]} — {lang === 'ar' ? h.noteAr : h.noteEn}</span>
                  <span className="font-mono text-[#8F897E] shrink-0" dir="ltr">{new Date(h.at).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
