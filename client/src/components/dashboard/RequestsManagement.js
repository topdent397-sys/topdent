'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FiAlertTriangle, FiCreditCard, FiRepeat, FiTruck } from 'react-icons/fi';
import api from '@/lib/api';
import { apiError, formatDate, formatMoney, orderStatuses } from '@/lib/format';
import DataTable from './DataTable';

const ISSUE_LABELS = {
  customer_unreachable: 'الزبون لا يرد على الهاتف',
  customer_not_available: 'الزبون غير متواجد',
  customer_refused: 'الزبون رفض الاستلام',
  wrong_address: 'العنوان أو الموقع غير دقيق',
  merchant_delay: 'تأخر تجهيز الطلب من الشركة',
  other: 'مشكلة أخرى أثناء التوصيل',
};

export default function RequestsManagement({ onReassignDriver }) {
  const [tab, setTab] = useState('delivery_issues');
  const [issues, setIssues] = useState([]);
  const [rentals, setRentals] = useState([]);
  const [cards, setCards] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [iss, r, c, rep] = await Promise.all([
        api.get('/platform/delivery-issues').catch(() => ({ issues: [] })),
        api.get('/rentals/admin/requests').catch(() => ({ requests: [] })),
        api.get('/dental-cards/requests').catch(() => ({ requests: [] })),
        api.get('/admin/product-reports').catch(() => ({ reports: [] })),
      ]);
      setIssues(iss.issues || []);
      setRentals(r.requests || []);
      setCards(c.requests || []);
      setReports(rep.reports || []);
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const updateRental = async (reqItem, status) => {
    try {
      await api.patch(`/rentals/admin/requests/${reqItem.id}`, { status });
      toast.success('تم تحديث حالة طلب الاستئجار');
      load();
    } catch (error) {
      toast.error(apiError(error));
    }
  };

  const quoteDentalCard = async (reqItem, status) => {
    const quotedPrice = status === 'quoted' ? window.prompt('أدخل السعر المقترح (ل.س):') : undefined;
    if (status === 'quoted' && (!quotedPrice || Number(quotedPrice) <= 0)) return;
    try {
      await api.patch(`/dental-cards/requests/${reqItem.id}`, {
        status,
        ...(quotedPrice ? { quotedPrice: Number(quotedPrice) } : {}),
      });
      toast.success('تم تحديث طلب بطاقة الأسنان');
      load();
    } catch (error) {
      toast.error(apiError(error));
    }
  };

  const tabs = [
    { id: 'delivery_issues', label: `مشاكل التوصيل (${issues.length})`, icon: FiTruck },
    { id: 'rentals', label: `طلبات الاستئجار (${rentals.length})`, icon: FiRepeat },
    { id: 'reports', label: `بلاغات المنتجات (${reports.length})`, icon: FiAlertTriangle },
    { id: 'cards', label: `بطاقات الأسنان (${cards.length})`, icon: FiCreditCard },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                active
                  ? 'bg-primary-600 text-white shadow-md shadow-primary-600/20'
                  : 'border border-secondary-200 bg-white text-secondary-700 hover:bg-secondary-50'
              }`}
            >
              <Icon />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white p-10 text-center text-secondary-500 shadow-card">جارٍ تحميل الطلبات والبلاغات…</div>
      ) : tab === 'delivery_issues' ? (
        <DataTable
          rows={issues}
          empty="لا توجد مشاكل توصيل مبلّغ عنها حالياً."
          columns={[
            {
              key: 'order',
              label: 'الطلب',
              render: (item) => (
                <div>
                  <div className="font-black text-primary-700">{item.order?.order_number || '—'}</div>
                  <div className="text-xs text-secondary-500">{orderStatuses[item.order?.status] || item.order?.status || '—'}</div>
                </div>
              ),
            },
            {
              key: 'issue_type',
              label: 'نوع المشكلة',
              render: (item) => (
                <span className="inline-flex rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
                  {ISSUE_LABELS[item.issue_type] || item.issue_type || '—'}
                </span>
              ),
            },
            {
              key: 'driver',
              label: 'السائق',
              render: (item) => (
                <div>
                  <div className="font-bold">{item.driver?.user?.full_name || '—'}</div>
                  <div className="text-xs text-secondary-500">{item.driver?.user?.phone || ''}</div>
                </div>
              ),
            },
            {
              key: 'customer',
              label: 'الزبون',
              render: (item) => (
                <div>
                  <div className="font-bold">{item.order?.customer?.full_name || '—'}</div>
                  <div className="text-xs text-secondary-500">{item.order?.customer?.phone || ''}</div>
                </div>
              ),
            },
            { key: 'notes', label: 'ملاحظات السائق', render: (item) => <p className="max-w-xs text-xs leading-5">{item.notes || '—'}</p> },
            { key: 'created_at', label: 'الوقت', render: (item) => formatDate(item.created_at, true) },
            {
              key: 'actions',
              label: 'إجراء سريع',
              render: (item) => (
                <div className="flex flex-wrap gap-1.5">
                  {onReassignDriver && item.order?.id && (
                    <button
                      type="button"
                      onClick={() => onReassignDriver(item.order)}
                      className="btn-primary px-3 py-1.5 text-xs"
                    >
                      إعادة تعيين سائق
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      ) : tab === 'rentals' ? (
        <DataTable
          rows={rentals}
          empty="لا توجد طلبات استئجار حالياً."
          columns={[
            { key: 'product', label: 'الأداة', render: (r) => r.rental?.product?.name || r.rental_id || '—' },
            { key: 'user', label: 'المستخدم', render: (r) => <div><div className="font-bold">{r.user?.full_name || '—'}</div><div className="text-xs text-secondary-500">{r.phone || r.user?.phone || '—'}</div></div> },
            { key: 'dates', label: 'المدة', render: (r) => `${r.start_date || '—'} ← ${r.end_date || '—'}` },
            { key: 'province', label: 'المحافظة', render: (r) => r.province || '—' },
            { key: 'status', label: 'الحالة', render: (r) => <span className="rounded-full bg-secondary-100 px-2.5 py-1 text-xs font-bold">{r.status}</span> },
            {
              key: 'actions',
              label: 'إجراءات',
              render: (r) => (
                <div className="flex flex-wrap gap-1.5">
                  {r.status === 'pending' && (
                    <>
                      <button type="button" onClick={() => updateRental(r, 'approved')} className="btn-primary px-3 py-1.5 text-xs">موافقة</button>
                      <button type="button" onClick={() => updateRental(r, 'rejected')} className="btn-secondary px-3 py-1.5 text-xs text-red-700">رفض</button>
                    </>
                  )}
                  {r.status === 'approved' && (
                    <button type="button" onClick={() => updateRental(r, 'completed')} className="btn-secondary px-3 py-1.5 text-xs">إكمال</button>
                  )}
                </div>
              ),
            },
          ]}
        />
      ) : tab === 'reports' ? (
        <DataTable
          rows={reports}
          empty="لا توجد بلاغات عن المنتجات حالياً."
          columns={[
            { key: 'product', label: 'المنتج', render: (r) => <div><div className="font-bold">{r.product?.name || '—'}</div><div className="text-xs text-secondary-500">{r.product?.code || ''}</div></div> },
            { key: 'reporter', label: 'المبلّغ', render: (r) => <div><div className="font-bold">{r.reporter?.full_name || '—'}</div><div className="text-xs text-secondary-500">{r.reporter?.email || ''}</div></div> },
            { key: 'reason', label: 'سبب البلاغ', render: (r) => <p className="max-w-md leading-6">{r.reason}</p> },
            { key: 'created_at', label: 'التاريخ', render: (r) => formatDate(r.created_at, true) },
          ]}
        />
      ) : (
        <DataTable
          rows={cards}
          empty="لا توجد طلبات بطاقات أسنان حالياً."
          columns={[
            { key: 'user', label: 'العميل', render: (c) => c.user?.full_name || c.full_name || '—' },
            { key: 'phone', label: 'الهاتف', render: (c) => c.phone || c.user?.phone || '—' },
            { key: 'quoted_price', label: 'السعر', render: (c) => c.quoted_price ? formatMoney(c.quoted_price, 'SYP') : '—' },
            { key: 'status', label: 'الحالة', render: (c) => <span className="rounded-full bg-secondary-100 px-2.5 py-1 text-xs font-bold">{c.status}</span> },
            {
              key: 'actions',
              label: 'إجراءات',
              render: (c) => (
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => quoteDentalCard(c, 'quoted')} className="btn-primary px-3 py-1.5 text-xs">تسعير</button>
                  <button type="button" onClick={() => quoteDentalCard(c, 'completed')} className="btn-secondary px-3 py-1.5 text-xs">إكمال</button>
                  <button type="button" onClick={() => quoteDentalCard(c, 'rejected')} className="btn-secondary px-3 py-1.5 text-xs text-red-700">رفض</button>
                </div>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
