'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { FiBarChart2, FiCheckCircle, FiDownload, FiRefreshCw, FiShoppingBag, FiTrendingUp } from 'react-icons/fi';
import api from '@/lib/api';
import { apiError, formatDate, formatMoney, orderStatuses } from '@/lib/format';
import DataTable from './DataTable';
import StatsCard from './StatsCard';

const COMPLETED_STATUSES = new Set(['completed', 'delivered']);
const CANCELLED_STATUSES = new Set(['rejected', 'cancelled', 'failed_delivery']);

export default function ReportsManagement({ companies = [] }) {
  const [filters, setFilters] = useState({ companyId: '', status: '', from: '', to: '' });
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ orders: 0, total: 0, currency: 'SYP' });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params.set(k, v);
      });
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await api.get(`/platform/reports${qs}`);
      setRows(res.rows || []);
      setSummary(res.summary || { orders: 0, total: 0, currency: 'SYP' });
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const analytics = useMemo(() => {
    const completed = rows.filter((r) => COMPLETED_STATUSES.has(r.status));
    const cancelled = rows.filter((r) => CANCELLED_STATUSES.has(r.status));
    const completionRate = rows.length ? Math.round((completed.length / rows.length) * 100) : 0;

    const byCompanyMap = new Map();
    const byStatusMap = new Map();

    for (const row of rows) {
      const companyName = row.merchant?.company_name || 'شركة غير محددة';
      const prevC = byCompanyMap.get(companyName) || { name: companyName, orders: 0, total: 0 };
      prevC.orders += 1;
      prevC.total += Number(row.total || 0);
      byCompanyMap.set(companyName, prevC);

      const st = row.status || 'unknown';
      const prevS = byStatusMap.get(st) || { status: st, label: orderStatuses[st] || st, count: 0 };
      prevS.count += 1;
      byStatusMap.set(st, prevS);
    }

    const topCompanies = [...byCompanyMap.values()].sort((a, b) => b.total - a.total).slice(0, 6);
    const maxCompanyTotal = Math.max(1, ...topCompanies.map((c) => c.total));
    const statusBreakdown = [...byStatusMap.values()].sort((a, b) => b.count - a.count);

    return {
      completedCount: completed.length,
      cancelledCount: cancelled.length,
      completionRate,
      topCompanies,
      maxCompanyTotal,
      statusBreakdown,
    };
  }, [rows]);

  const exportCsv = () => {
    if (!rows.length) {
      toast.error('لا توجد بيانات لتصديرها');
      return;
    }
    const headers = ['رقم الطلب', 'الشركة', 'الحالة', 'الإجمالي', 'العملة', 'التاريخ'];
    const escapeCell = (val) => `"${String(val ?? '').replaceAll('"', '""')}"`;
    const csvLines = [
      headers.map(escapeCell).join(','),
      ...rows.map((r) =>
        [
          r.order_number,
          r.merchant?.company_name || '—',
          orderStatuses[r.status] || r.status,
          r.total,
          r.currency || 'SYP',
          formatDate(r.created_at, true),
        ]
          .map(escapeCell)
          .join(',')
      ),
    ];
    const blob = new Blob([`\ufeff${csvLines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `topdent-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success('تم تصدير التقرير بصيغة CSV');
  };

  return (
    <div className="space-y-6">
      {/* Filters & Export Bar */}
      <div className="rounded-2xl border border-secondary-100 bg-white p-5 shadow-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-50 text-lg text-primary-600">
              <FiBarChart2 />
            </span>
            <div>
              <h2 className="text-lg font-black text-secondary-900">التقارير والتحليلات المالية والتشغيلية</h2>
              <p className="text-xs text-secondary-500">حلّل أداء المبيعات والشركات ومعدلات الإكمال وصدّر البيانات إلى Excel.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={load} className="btn-secondary flex items-center gap-2 text-xs">
              <FiRefreshCw />
              <span>تحديث</span>
            </button>
            <button type="button" onClick={exportCsv} className="btn-primary flex items-center gap-2 text-xs">
              <FiDownload />
              <span>تصدير CSV / Excel</span>
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            className="input-base"
            value={filters.companyId}
            onChange={(e) => setFilters((c) => ({ ...c, companyId: e.target.value }))}
          >
            <option value="">كل الشركات</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.company_name}</option>
            ))}
          </select>
          <select
            className="input-base"
            value={filters.status}
            onChange={(e) => setFilters((c) => ({ ...c, status: e.target.value }))}
          >
            <option value="">كل الحالات</option>
            {Object.entries(orderStatuses).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
          <input
            type="date"
            className="input-base"
            value={filters.from}
            onChange={(e) => setFilters((c) => ({ ...c, from: e.target.value }))}
          />
          <input
            type="date"
            className="input-base"
            value={filters.to}
            onChange={(e) => setFilters((c) => ({ ...c, to: e.target.value }))}
          />
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatsCard label="إجمالي الطلبات بالفترة" value={summary.orders || 0} icon={FiShoppingBag} tone="blue" />
        <StatsCard label="إجمالي قيمة الطلبات" value={formatMoney(summary.total || 0, summary.currency || 'SYP')} icon={FiTrendingUp} tone="emerald" />
        <StatsCard label="الطلبات المكتملة" value={analytics.completedCount} caption={`${analytics.cancelledCount} مرفوض أو ملغي`} icon={FiCheckCircle} tone="indigo" />
        <StatsCard label="معدل إكمال الطلبات" value={`${analytics.completionRate}%`} icon={FiBarChart2} tone="amber" />
      </div>

      {/* Visual Breakdowns */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-secondary-100 bg-white p-6 shadow-card">
          <h3 className="text-base font-black text-secondary-900">أعلى الشركات مبيعاً</h3>
          <p className="mt-1 text-xs text-secondary-500">ترتيب الشركات حسب قيمة الطلبات ضمن الفلاتر المختارة.</p>
          <div className="mt-5 space-y-4">
            {analytics.topCompanies.length ? (
              analytics.topCompanies.map((item) => {
                const pct = Math.max(6, Math.round((item.total / analytics.maxCompanyTotal) * 100));
                return (
                  <div key={item.name} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-bold text-secondary-800">{item.name}</span>
                      <span className="shrink-0 font-black text-primary-700">
                        {formatMoney(item.total, 'SYP')} <span className="text-xs font-semibold text-secondary-400">({item.orders} طلب)</span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary-100">
                      <div className="h-full rounded-full bg-primary-600 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="py-8 text-center text-sm text-secondary-500">لا توجد بيانات شركات للفترة المحددة.</p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-secondary-100 bg-white p-6 shadow-card">
          <h3 className="text-base font-black text-secondary-900">توزيع الطلبات حسب الحالة</h3>
          <p className="mt-1 text-xs text-secondary-500">نظرة سريعة على نسب الطلبات في كل مرحلة.</p>
          <div className="mt-5 space-y-3.5">
            {analytics.statusBreakdown.length ? (
              analytics.statusBreakdown.map((item) => {
                const pct = rows.length ? Math.round((item.count / rows.length) * 100) : 0;
                return (
                  <div key={item.status} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-bold text-secondary-800">{item.label}</span>
                      <span className="font-black text-secondary-700">{item.count} ({pct}%)</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary-100">
                      <div
                        className={`h-full rounded-full ${
                          COMPLETED_STATUSES.has(item.status)
                            ? 'bg-emerald-500'
                            : CANCELLED_STATUSES.has(item.status)
                              ? 'bg-rose-500'
                              : 'bg-indigo-500'
                        }`}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="py-8 text-center text-sm text-secondary-500">لا توجد طلبات للفترة المحددة.</p>
            )}
          </div>
        </section>
      </div>

      {/* Detailed Report Table */}
      <DataTable
        rows={rows}
        empty={loading ? 'جارٍ تحميل التقرير…' : 'لا توجد طلبات مطابقة للفلاتر.'}
        columns={[
          { key: 'order_number', label: 'رقم الطلب', render: (r) => <span className="font-black text-primary-700">{r.order_number}</span> },
          { key: 'merchant', label: 'الشركة', render: (r) => r.merchant?.company_name || '—' },
          { key: 'status', label: 'الحالة', render: (r) => orderStatuses[r.status] || r.status },
          { key: 'total', label: 'الإجمالي', render: (r) => formatMoney(r.total, r.currency) },
          { key: 'created_at', label: 'التاريخ', render: (r) => formatDate(r.created_at, true) },
        ]}
      />
    </div>
  );
}
