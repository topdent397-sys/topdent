'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  FiActivity,
  FiAlertCircle,
  FiBarChart2,
  FiBriefcase,
  FiCheckCircle,
  FiDollarSign,
  FiDownload,
  FiEdit2,
  FiFileText,
  FiGrid,
  FiHome,
  FiImage,
  FiInbox,
  FiPackage,
  FiPercent,
  FiPlus,
  FiPrinter,
  FiSettings,
  FiShield,
  FiShoppingBag,
  FiTruck,
  FiUsers,
} from 'react-icons/fi';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { apiError, formatDate, formatMoney, orderStatuses } from '@/lib/format';
import ProductForm from '@/components/ProductForm';
import AssignDriverDialog from './AssignDriverDialog';
import DashboardShell from './DashboardShell';
import DataTable from './DataTable';
import DetailPanel from './DetailPanel';
import RejectDialog from './RejectDialog';
import RolePermissionMatrix from './RolePermissionMatrix';
import StatsCard from './StatsCard';
import CatalogManagement from './CatalogManagement';
import BannersManagement from './BannersManagement';
import DriverManagement from './DriverManagement';
import AdminSettingsPanel from './AdminSettingsPanel';
import DiscountsManagement from './DiscountsManagement';
import RequestsManagement from './RequestsManagement';
import UsersAndNotifications from './UsersAndNotifications';
import ReportsManagement from './ReportsManagement';

const STATUS_STYLES = {
  approved: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  completed: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  delivered: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  verified: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  new: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
  pending: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  pending_review: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  preparing: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
  ready_for_delivery: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200',
  assigned_to_driver: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200',
  in_delivery: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200',
  arrived: 'bg-teal-50 text-teal-700 ring-1 ring-teal-200',
  rejected: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
  cancelled: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
  inactive: 'bg-secondary-100 text-secondary-600 ring-1 ring-secondary-200',
};

const statusBadge = (status) => (
  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${STATUS_STYLES[status] || 'bg-secondary-100 text-secondary-700'}`}>
    {orderStatuses[status] || status || '—'}
  </span>
);

const request = async (fn, { notify = true } = {}) => {
  try {
    return await fn();
  } catch (error) {
    if (notify) toast.error(apiError(error));
    return null;
  }
};

const query = (filters) => {
  const params = new URLSearchParams();
  Object.entries(filters || {}).forEach(([key, value]) => {
    if (value !== '' && value !== undefined && value !== null) params.set(key, value);
  });
  return params.toString() ? `?${params}` : '';
};

function Filters({ companies, value, onChange, fields = ['search', 'companyId', 'minTotal', 'maxTotal'] }) {
  const set = (key, next) => onChange({ ...value, [key]: next });
  return (
    <div className="grid gap-3 rounded-2xl border border-secondary-100 bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-5">
      <input className="input-base" placeholder="بحث بالاسم أو الرقم…" value={value.search || ''} onChange={(e) => set('search', e.target.value)} />
      {fields.includes('companyId') && (
        <select className="input-base" value={value.companyId || ''} onChange={(e) => set('companyId', e.target.value)}>
          <option value="">كل الشركات</option>
          {companies.map((company) => (
            <option key={company.id} value={company.id}>{company.company_name}</option>
          ))}
        </select>
      )}
      {fields.includes('status') && (
        <select className="input-base" value={value.status || ''} onChange={(e) => set('status', e.target.value)}>
          <option value="">كل الحالات</option>
          <option value="new">جديد</option>
          <option value="pending">معلّق</option>
          <option value="pending_review">قيد المراجعة</option>
          <option value="approved">معتمد</option>
          <option value="preparing">قيد التجهيز</option>
          <option value="ready_for_delivery">جاهز للتوصيل</option>
          <option value="in_delivery">قيد التوصيل</option>
          <option value="rejected">مرفوض</option>
          <option value="completed">مكتمل</option>
        </select>
      )}
      {fields.includes('minTotal') && <input className="input-base" type="number" placeholder="من السعر" value={value.minTotal || ''} onChange={(e) => set('minTotal', e.target.value)} />}
      {fields.includes('maxTotal') && <input className="input-base" type="number" placeholder="إلى السعر" value={value.maxTotal || ''} onChange={(e) => set('maxTotal', e.target.value)} />}
      <input className="input-base" type="date" value={value.from || ''} onChange={(e) => set('from', e.target.value)} />
      <input className="input-base" type="date" value={value.to || ''} onChange={(e) => set('to', e.target.value)} />
    </div>
  );
}

export default function OperationalDashboard({ title, eyebrow }) {
  const { can, user } = useAuth();
  const hasGlobalScope = Boolean(user?.hasGlobalScope || user?.isPlatformOwner);
  const [active, setActive] = useState('overview');
  const [financeTab, setFinanceTab] = useState('invoices');
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [assigning, setAssigning] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [companyModal, setCompanyModal] = useState(null);
  const [detail, setDetail] = useState({ open: false, title: '', data: null, loading: false });
  const [filters, setFilters] = useState({});
  const [companies, setCompanies] = useState([]);
  const [provinces, setProvinces] = useState([]);

  const stats = data.dashboard?.stats || {};
  const pendingCompaniesCount = (data.companies?.companies || []).filter((c) => c.approval_status === 'pending').length;

  const items = useMemo(() => {
    const base = [
      { id: 'overview', label: 'الرئيسية', icon: FiHome, permission: 'dashboard.view' },
      { id: 'orders', label: 'الطلبات', icon: FiShoppingBag, permission: 'orders.view', badge: stats.newOrders || 0 },
      { id: 'companies', label: 'الشركات', icon: FiBriefcase, permission: 'companies.view', badge: pendingCompaniesCount },
      { id: 'products', label: 'المنتجات', icon: FiPackage, permission: 'products.view', badge: stats.pendingProducts || 0 },
      { id: 'drivers', label: 'السائقون والمسارات', icon: FiTruck, permission: 'drivers.view' },
      { id: 'banners', label: 'العروض والبنرات', icon: FiImage, anyOf: ['offers.view', 'banners.view', 'catalog.view'] },
      { id: 'discounts', label: 'أكواد الخصم', icon: FiPercent, anyOf: ['offers.view', 'catalog.view', 'settings.view'] },
      { id: 'requests', label: 'الاستئجار والبلاغات', icon: FiInbox, anyOf: ['orders.view', 'products.view'] },
      { id: 'invoices', label: 'المالية والفواتير', icon: FiFileText, anyOf: ['invoices.view', 'finance.view'] },
      { id: 'reports', label: 'التقارير والتحليلات', icon: FiBarChart2, anyOf: ['reports.view', 'dashboard.view'] },
      { id: 'users', label: 'المستخدمون والإشعارات', icon: FiUsers, anyOf: ['users.view', 'notifications.send'] },
      { id: 'catalog', label: 'التصنيفات والمحافظات', icon: FiGrid, anyOf: ['catalog.view', 'catalog.manage'] },
      { id: 'roles', label: 'الأدوار والصلاحيات', icon: FiShield, permission: 'roles.view' },
      { id: 'settings', label: 'إعدادات المنصة والشحن', icon: FiSettings, anyOf: ['settings.view', 'delivery.platform.manage', 'catalog.view'] },
      { id: 'audit', label: 'سجل النشاط', icon: FiActivity, permission: 'audit.view' },
    ];
    return hasGlobalScope ? base : base.filter((i) => !['companies', 'catalog', 'roles', 'settings', 'discounts', 'users', 'requests'].includes(i.id));
  }, [hasGlobalScope, stats.newOrders, stats.pendingProducts, pendingCompaniesCount]);

  const activeFilters = filters[active] || {};
  const setActiveFilters = (next) => setFilters((current) => ({ ...current, [active]: next }));

  const load = useCallback(async () => {
    setLoading(true);
    const sources = [
      ['dashboard', 'dashboard.view', '/platform/dashboard'],
      ['orders', 'orders.view', `/platform/orders${query(filters.orders)}`],
      ['companies', 'companies.view', '/platform/companies'],
      ['products', 'products.view', `/platform/products${query(filters.products)}`],
      ['catalog', 'catalog.view', '/platform/catalog/categories'],
      ['roles', 'roles.view', '/platform/roles'],
      ['drivers', 'drivers.view', `/platform/drivers${query(filters.drivers)}`],
      ['invoices', 'invoices.view', `/platform/invoices${query(filters.invoices)}`],
      ['collections', 'finance.view', '/platform/collections'],
      ['externalPayments', 'finance.view', '/admin/external-payments'],
      ['audit', 'audit.view', '/platform/audit-log'],
    ].filter(([, permission, url]) => can(permission) && (hasGlobalScope || (!url.startsWith('/platform/catalog/') && !url.startsWith('/admin/') && permission !== 'roles.view')));

    const values = await Promise.all(
      sources.map(async ([key, , url]) => [key, await request(() => api.get(url), { notify: key === 'drivers' })])
    );
    const next = Object.fromEntries(values);
    setData(next);
    setCompanies(next.companies?.companies || []);
    setLoading(false);
  }, [can, filters, hasGlobalScope]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (active === 'drivers' && hasGlobalScope) {
      request(() => api.get('/delivery-rates/provinces')).then((response) => setProvinces(response?.provinces || response || []));
    }
  }, [active, hasGlobalScope]);

  const openDetail = async (url, titleText) => {
    setDetail({ open: true, title: titleText, data: null, loading: true });
    const response = await request(() => api.get(url));
    if (response) setDetail({ open: true, title: titleText, data: response, loading: false });
    else setDetail((current) => ({ ...current, loading: false }));
  };

  const setOrderStatus = async (order, status, reason) => {
    const response = await request(() => api.patch(`/platform/orders/${order.id}/status`, { status, ...(reason ? { reason } : {}) }));
    if (response) {
      toast.success(response.message || 'تم تحديث الطلب');
      setRejecting(null);
      load();
    }
  };

  const assignDriver = async ({ driverId, note }) => {
    const response = await request(() => api.post(`/platform/orders/${assigning.id}/assign-driver`, { driverId, note: note || undefined }));
    if (response) {
      toast.success('تم تعيين السائق وإرسال المسار له');
      setAssigning(null);
      load();
    }
  };

  const toggleCompany = async (company) => {
    const response = await request(() => api.patch(`/platform/companies/${company.id}/status`, { isActive: !company.is_active }));
    if (response) {
      toast.success(response.message);
      load();
    }
  };

  const reviewCompany = async (company, approved) => {
    const reason = approved ? undefined : window.prompt('اكتب سبب رفض تسجيل الشركة:');
    if (!approved && !reason?.trim()) return;
    const response = await request(() => api.patch(`/platform/companies/${company.id}/approval`, { approved, ...(reason ? { reason: reason.trim() } : {}) }));
    if (response) {
      toast.success(response.message);
      load();
    }
  };

  const resetCompanyManagerPassword = async (company) => {
    const password = window.prompt(`أدخل كلمة مرور جديدة لمدير ${company.company_name} (12 محرفاً على الأقل):`);
    if (!password) return;
    if (password.length < 12) {
      toast.error('كلمة المرور يجب أن تحتوي 12 محرفاً على الأقل');
      return;
    }
    const response = await request(() => api.patch(`/platform/companies/${company.id}/manager-password`, { password }));
    if (response) toast.success(response.message);
  };

  const confirmCollection = async (collection) => {
    const response = await request(() => api.post(`/platform/collections/${collection.id}/confirm`));
    if (response) {
      toast.success(response.message || 'تم تأكيد التحصيل بنجاح');
      load();
    }
  };

  const reviewExternalPayment = async (payment, approved) => {
    const note = approved ? '' : (window.prompt('ملاحظة سبب الرفض (اختياري):') || '');
    const response = await request(() => api.patch(`/admin/external-payments/${payment.id}`, { approved, note: note || undefined }));
    if (response) {
      toast.success(response.message || 'تمت مراجعة التحويل');
      load();
    }
  };

  const saveCompany = async (event) => {
    event.preventDefault();
    if (!companyModal) return;
    if (companyModal.mode === 'create') {
      if (!companyModal.managerUserId || !companyModal.companyName?.trim()) {
        toast.error('أدخل اسم الشركة ومعرّف حساب المدير');
        return;
      }
      const response = await request(() =>
        api.post('/platform/companies', {
          managerUserId: companyModal.managerUserId.trim(),
          companyName: companyModal.companyName.trim(),
          phone: companyModal.phone || undefined,
          whatsapp: companyModal.whatsapp || undefined,
          province: companyModal.province || undefined,
          area: companyModal.area || undefined,
          contactEmail: companyModal.contactEmail || undefined,
          description: companyModal.description || undefined,
          dollarRate: Number(companyModal.dollarRate || 1),
        })
      );
      if (response) {
        toast.success('تم إنشاء الشركة بنجاح');
        setCompanyModal(null);
        load();
      }
    } else {
      const response = await request(() =>
        api.patch(`/platform/companies/${companyModal.id}`, {
          companyName: companyModal.companyName?.trim(),
          phone: companyModal.phone || null,
          whatsapp: companyModal.whatsapp || null,
          province: companyModal.province || null,
          area: companyModal.area || null,
          contactEmail: companyModal.contactEmail || null,
          description: companyModal.description || null,
          dollarRate: Number(companyModal.dollarRate || 1),
        })
      );
      if (response) {
        toast.success('تم تحديث بيانات الشركة');
        setCompanyModal(null);
        load();
      }
    }
  };

  const saveQuickProduct = async (event) => {
    event.preventDefault();
    if (!editingProduct) return;
    const response = await request(() =>
      api.patch(`/platform/products/${editingProduct.id}`, {
        price: Number(editingProduct.price),
        stockQuantity: Number(editingProduct.stockQuantity),
        isActive: Boolean(editingProduct.isActive),
      })
    );
    if (response) {
      toast.success('تم تحديث السعر والمخزون بنجاح');
      setEditingProduct(null);
      load();
    }
  };

  const printInvoice = async (invoice) => {
    const res = await request(() => api.get(`/platform/invoices/${invoice.id}`));
    const inv = res?.invoice;
    if (!inv) return;
    const rowsHtml = (inv.items || [])
      .map(
        (it) =>
          `<tr><td>${it.name || '—'}</td><td>${it.quantity}</td><td>${formatMoney(it.unit_price, inv.currency)}</td><td>${formatMoney(it.line_total, inv.currency)}</td></tr>`
      )
      .join('');
    const win = window.open('', '_blank', 'width=820,height=900');
    if (!win) {
      toast.error('يرجى السماح بالنوافذ المنبثقة لطباعة الفاتورة');
      return;
    }
    win.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>فاتورة ${inv.invoice_number}</title>
      <style>body{font-family:Tahoma,Arial,sans-serif;padding:32px;color:#0f172a}h1{margin:0 0 6px}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #cbd5e1;padding:10px;text-align:right}th{background:#f1f5f9}.meta{display:flex;justify-content:space-between;margin:16px 0;padding:14px;background:#f8fafc;border-radius:10px}.total{margin-top:20px;font-size:20px;font-weight:bold;text-align:left}</style>
      </head><body>
      <h1>فاتورة TopDent — ${inv.invoice_number}</h1>
      <div class="meta">
        <div><strong>الشركة:</strong> ${inv.company?.company_name || 'TopDent'}<br/><strong>العميل:</strong> ${inv.customer?.full_name || '—'} (${inv.customer?.phone || '—'})</div>
        <div><strong>التاريخ:</strong> ${formatDate(inv.issued_at, true)}<br/><strong>العملة:</strong> ${inv.currency || 'SYP'}</div>
      </div>
      <table><thead><tr><th>المنتج</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <div class="total">الإجمالي النهائي: ${formatMoney(inv.total, inv.currency)}</div>
      <script>window.onload=function(){window.print();}</script></body></html>`);
    win.document.close();
  };

  const downloadInvoiceCsv = async (invoice) => {
    const res = await request(() => api.get(`/platform/invoices/${invoice.id}`));
    const inv = res?.invoice;
    if (!inv) return;
    const esc = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
    const lines = [
      ['الفاتورة', inv.invoice_number].map(esc).join(','),
      ['الشركة', inv.company?.company_name || 'TopDent'].map(esc).join(','),
      ['العميل', inv.customer?.full_name || '—'].map(esc).join(','),
      ['الإجمالي', inv.total].map(esc).join(','),
      '',
      ['المنتج', 'الكمية', 'سعر الوحدة', 'الإجمالي'].map(esc).join(','),
      ...(inv.items || []).map((it) => [it.name, it.quantity, it.unit_price, it.line_total].map(esc).join(',')),
    ];
    const blob = new Blob([`\ufeff${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${inv.invoice_number}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success('تم تحميل الفاتورة بصيغة CSV');
  };

  const content =
    active === 'overview' ? (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard label="إجمالي الطلبات" value={stats.orders || 0} icon={FiShoppingBag} tone="blue" onClick={() => setActive('orders')} />
          <StatsCard label="طلبات جديدة بانتظار المراجعة" value={stats.newOrders || 0} icon={FiAlertCircle} tone="amber" onClick={() => setActive('orders')} />
          <StatsCard label="قيد التوصيل الآن" value={stats.inDelivery || 0} icon={FiTruck} tone="indigo" onClick={() => setActive('orders')} />
          <StatsCard label="المبيعات المكتملة" value={formatMoney(stats.totalSales, 'SYP')} icon={FiDollarSign} tone="emerald" onClick={() => setActive('invoices')} />
          <StatsCard label="مبالغ غير محصّلة" value={formatMoney(stats.uncollected, 'SYP')} icon={FiFileText} tone="rose" onClick={() => setActive('invoices')} />
          <StatsCard label="إجمالي التحصيلات" value={formatMoney(stats.collections, 'SYP')} icon={FiCheckCircle} tone="emerald" onClick={() => setActive('invoices')} />
          {hasGlobalScope && <StatsCard label="الشركات المسجلة" value={stats.companies || 0} caption={pendingCompaniesCount > 0 ? `${pendingCompaniesCount} بانتظار الاعتماد` : 'كل الشركات مراجعة'} icon={FiBriefcase} tone="blue" onClick={() => setActive('companies')} />}
          <StatsCard label="منتجات بانتظار الاعتماد" value={stats.pendingProducts || 0} icon={FiPackage} tone="amber" onClick={() => setActive('products')} />
        </div>

        {/* Quick Action Command Strip */}
        <div className="rounded-2xl border border-secondary-100 bg-white p-6 shadow-card">
          <h2 className="text-lg font-black text-secondary-900">إجراءات سريعة لإدارة المنصة</h2>
          <p className="mt-1 text-sm text-secondary-500">انتقل مباشرة إلى الأقسام الأكثر استخداماً في التشغيل اليومي.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { id: 'orders', label: 'مراجعة الطلبات الجديدة', desc: `${stats.newOrders || 0} طلب بانتظار الإجراء`, icon: FiShoppingBag },
              { id: 'companies', label: 'اعتماد الشركات والمتاجر', desc: `${pendingCompaniesCount} طلب تسجيل جديد`, icon: FiBriefcase },
              { id: 'drivers', label: 'إدارة السائقين والخريطة', desc: `${data.drivers?.drivers?.length || 0} سائق مسجل`, icon: FiTruck },
              { id: 'settings', label: 'إعدادات الشحن والمنصة', desc: 'تسعير الكيلومتر وسعر الصرف', icon: FiSettings },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setActive(card.id)}
                  className="flex items-start gap-3 rounded-2xl border border-secondary-100 bg-secondary-50/70 p-4 text-right transition hover:-translate-y-0.5 hover:border-primary-200 hover:bg-primary-50/50"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-primary-600 shadow-sm">
                    <Icon />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-secondary-900">{card.label}</p>
                    <p className="mt-1 text-xs text-secondary-500">{card.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Recent Orders Preview */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black text-secondary-900">آخر الطلبات الواردة</h2>
            <button type="button" onClick={() => setActive('orders')} className="text-xs font-black text-primary-700 hover:underline">
              عرض كل الطلبات ←
            </button>
          </div>
          <DataTable
            rows={(data.orders?.orders || []).slice(0, 6)}
            empty="لا توجد طلبات حديثة."
            columns={[
              { key: 'order_number', label: 'رقم الطلب', render: (o) => <span className="font-black text-primary-700">{o.order_number}</span> },
              { key: 'merchant', label: 'الشركة', render: (o) => o.merchant?.company_name || '—' },
              { key: 'status', label: 'الحالة', render: (o) => statusBadge(o.status) },
              { key: 'total', label: 'الإجمالي', render: (o) => formatMoney(o.total, o.currency) },
              { key: 'created_at', label: 'التاريخ', render: (o) => formatDate(o.created_at, true) },
            ]}
          />
        </div>
      </div>
    ) : active === 'orders' ? (
      <div className="space-y-4">
        <Filters companies={companies} value={activeFilters} onChange={setActiveFilters} fields={['search', 'companyId', 'status', 'minTotal', 'maxTotal']} />
        <DataTable
          rows={data.orders?.orders || []}
          empty="لا توجد طلبات ضمن الفلاتر الحالية."
          columns={[
            { key: 'order_number', label: 'الطلب', render: (o) => <span className="font-black text-primary-700">{o.order_number}</span> },
            { key: 'merchant', label: 'الشركة', render: (order) => order.merchant?.company_name || '—' },
            { key: 'status', label: 'الحالة', render: (order) => statusBadge(order.status) },
            { key: 'total', label: 'الإجمالي', render: (order) => formatMoney(order.total, order.currency) },
            {
              key: 'actions',
              label: 'إجراءات',
              render: (order) => (
                <div className="flex flex-wrap gap-1.5">
                  <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => openDetail(`/platform/orders/${order.id}`, `تفاصيل الطلب ${order.order_number}`)}>التفاصيل</button>
                  {can('orders.review') && order.status === 'new' && <button onClick={() => setOrderStatus(order, 'pending_review')} className="btn-secondary px-3 py-1.5 text-xs">بدء المراجعة</button>}
                  {can('orders.approve') && order.status === 'pending_review' && <button onClick={() => setOrderStatus(order, 'approved')} className="btn-primary px-3 py-1.5 text-xs">موافقة</button>}
                  {can('orders.reject') && order.status === 'pending_review' && <button onClick={() => setRejecting({ order, status: 'rejected', title: 'سبب رفض الطلب' })} className="btn-secondary px-3 py-1.5 text-xs text-red-700">رفض</button>}
                  {can('orders.change_status') && order.status === 'approved' && <button onClick={() => setOrderStatus(order, 'preparing')} className="btn-primary px-3 py-1.5 text-xs">بدء التجهيز</button>}
                  {can('orders.change_status') && order.status === 'preparing' && <button onClick={() => setOrderStatus(order, 'ready_for_delivery')} className="btn-primary px-3 py-1.5 text-xs">جاهز للتوصيل</button>}
                  {can('orders.assign_driver') && order.status === 'ready_for_delivery' && <button onClick={() => setAssigning(order)} className="btn-primary px-3 py-1.5 text-xs">تعيين سائق</button>}
                  {can('orders.final_review') && order.status === 'final_review' && <button onClick={() => setOrderStatus(order, 'completed')} className="btn-primary px-3 py-1.5 text-xs">إكمال</button>}
                </div>
              ),
            },
          ]}
        />
      </div>
    ) : active === 'companies' ? (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black text-secondary-900">إدارة الشركات والمتاجر</h2>
          {hasGlobalScope && can('companies.create') && (
            <button
              type="button"
              onClick={() =>
                setCompanyModal({
                  mode: 'create',
                  managerUserId: '',
                  companyName: '',
                  phone: '',
                  whatsapp: '',
                  province: '',
                  area: '',
                  contactEmail: '',
                  description: '',
                  dollarRate: 1,
                })
              }
              className="btn-primary flex items-center gap-2 text-xs"
            >
              <FiPlus />
              <span>إضافة شركة جديدة</span>
            </button>
          )}
        </div>
        <DataTable
          rows={data.companies?.companies || []}
          empty="لا توجد شركات ضمن نطاقك."
          columns={[
            { key: 'company_name', label: 'الشركة', render: (c) => <span className="font-black text-secondary-900">{c.company_name}</span> },
            {
              key: 'manager',
              label: 'حساب المدير',
              render: (company) => (
                <div>
                  <div className="font-bold">{company.manager?.full_name || '—'}</div>
                  <div className="text-xs text-secondary-500">{company.manager?.email || 'لا يوجد بريد'}</div>
                </div>
              ),
            },
            { key: 'province', label: 'المحافظة' },
            { key: 'approval_status', label: 'الاعتماد', render: (company) => statusBadge(company.approval_status) },
            {
              key: 'is_active',
              label: 'الحالة',
              render: (company) => (
                <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${company.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                  {company.is_active ? 'فعالة' : 'معطلة'}
                </span>
              ),
            },
            {
              key: 'actions',
              label: 'إجراءات',
              render: (company) => (
                <div className="flex flex-wrap gap-1.5">
                  <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => openDetail(`/platform/companies/${company.id}`, `ملف الشركة: ${company.company_name}`)}>التفاصيل</button>
                  {can('companies.update') && (
                    <button
                      type="button"
                      className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                      onClick={() =>
                        setCompanyModal({
                          mode: 'edit',
                          id: company.id,
                          companyName: company.company_name || '',
                          phone: company.phone || '',
                          whatsapp: company.whatsapp || '',
                          province: company.province || '',
                          area: company.area || '',
                          contactEmail: company.contact_email || '',
                          description: company.description || '',
                          dollarRate: company.dollar_rate || 1,
                        })
                      }
                    >
                      <FiEdit2 />
                      <span>تعديل</span>
                    </button>
                  )}
                  {hasGlobalScope && can('users.update') && company.manager?.email && (
                    <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => resetCompanyManagerPassword(company)}>كلمة المرور</button>
                  )}
                  {hasGlobalScope && can('companies.update') && company.approval_status === 'pending' && (
                    <>
                      <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => reviewCompany(company, true)}>اعتماد</button>
                      <button className="btn-secondary px-3 py-1.5 text-xs text-red-700" onClick={() => reviewCompany(company, false)}>رفض</button>
                    </>
                  )}
                  {hasGlobalScope && can('companies.disable') && company.approval_status === 'approved' && (
                    <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => toggleCompany(company)}>
                      {company.is_active ? 'تعطيل' : 'تفعيل'}
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>
    ) : active === 'banners' ? (
      <BannersManagement />
    ) : active === 'discounts' ? (
      <DiscountsManagement companies={companies} />
    ) : active === 'requests' ? (
      <RequestsManagement onReassignDriver={(order) => setAssigning(order)} />
    ) : active === 'reports' ? (
      <ReportsManagement companies={companies} />
    ) : active === 'users' ? (
      <UsersAndNotifications
        companies={companies}
        roles={data.roles?.roles || []}
        canSendNotifications={can('notifications.send')}
        canCreateUsers={hasGlobalScope && can('users.create')}
        canAssignRoles={hasGlobalScope && (can('roles.assign') || can('users.assign_role'))}
      />
    ) : active === 'catalog' ? (
      <CatalogManagement canManage={can('catalog.manage')} />
    ) : active === 'settings' ? (
      <AdminSettingsPanel canManage={can('settings.manage') || can('delivery.platform.manage')} />
    ) : active === 'products' ? (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black text-secondary-900">إدارة المنتجات والموافقات</h2>
          {can('products.create') && user?.companyIds?.length === 1 && (
            <button onClick={() => setShowProductForm((current) => !current)} className="btn-primary">
              {showProductForm ? 'إخفاء النموذج' : 'إضافة منتج'}
            </button>
          )}
        </div>
        <Filters companies={companies} value={activeFilters} onChange={setActiveFilters} fields={['search', 'companyId', 'status', 'minTotal', 'maxTotal']} />
        {showProductForm && (
          <section className="rounded-2xl bg-white p-6 shadow-card">
            <ProductForm endpoint="/products" onSuccess={() => { setShowProductForm(false); load(); }} />
          </section>
        )}
        <DataTable
          rows={data.products?.products || []}
          empty="لا توجد منتجات ضمن الفلاتر الحالية."
          columns={[
            { key: 'name', label: 'المنتج', render: (p) => <span className="font-bold text-secondary-900">{p.name}</span> },
            { key: 'merchant', label: 'الشركة', render: (product) => product.merchant?.company_name || '—' },
            { key: 'price', label: 'السعر', render: (product) => formatMoney(product.price, product.currency) },
            { key: 'stock_quantity', label: 'المخزون' },
            { key: 'status', label: 'الحالة', render: (product) => statusBadge(product.status) },
            {
              key: 'actions',
              label: 'إجراءات',
              render: (product) => (
                <div className="flex flex-wrap gap-1.5">
                  <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => openDetail(`/platform/products/${product.id}`, `ملف المنتج: ${product.name}`)}>التفاصيل</button>
                  {(can('products.update') || can('products.price.update') || can('products.stock.update')) && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProduct({
                          id: product.id,
                          name: product.name,
                          currency: product.currency,
                          price: product.price ?? 0,
                          stockQuantity: product.stock_quantity ?? 0,
                          isActive: Boolean(product.is_active),
                        })
                      }
                      className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                    >
                      <FiEdit2 />
                      <span>تعديل سريع</span>
                    </button>
                  )}
                  {can('products.approve') && product.status === 'pending' && (
                    <button
                      onClick={async () => {
                        const response = await request(() => api.patch(`/platform/products/${product.id}/status`, { status: 'approved' }));
                        if (response) { toast.success('تم اعتماد المنتج'); load(); }
                      }}
                      className="btn-primary px-3 py-1.5 text-xs"
                    >
                      اعتماد
                    </button>
                  )}
                  {can('products.reject') && product.status === 'pending' && (
                    <button onClick={() => setRejecting({ product, status: 'rejected', title: 'سبب رفض المنتج' })} className="btn-secondary px-3 py-1.5 text-xs text-red-700">
                      رفض
                    </button>
                  )}
                  {can('products.hide') && product.is_active && (
                    <button
                      onClick={async () => {
                        const response = await request(() => api.patch(`/platform/products/${product.id}/status`, { status: 'inactive' }));
                        if (response) { toast.success('تم إخفاء المنتج'); load(); }
                      }}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      إخفاء
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>
    ) : active === 'roles' ? (
      <RolePermissionMatrix roles={data.roles?.roles || []} permissions={data.roles?.permissions || []} canEdit={can('roles.assign')} onSaved={load} />
    ) : active === 'drivers' ? (
      <DriverManagement data={data.drivers} companies={companies} provinces={provinces} load={load} />
    ) : active === 'invoices' ? (
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">
          {[
            ['invoices', `الفواتير (${data.invoices?.invoices?.length || 0})`],
            ['collections', `التحصيلات (${data.collections?.collections?.length || 0})`],
            ['transfers', `التحويلات الخارجية (${data.externalPayments?.payments?.length || 0})`],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFinanceTab(id)}
              className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                financeTab === id ? 'bg-primary-600 text-white shadow-md' : 'border border-secondary-200 bg-white text-secondary-700 hover:bg-secondary-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {financeTab === 'invoices' ? (
          <>
            <Filters companies={companies} value={activeFilters} onChange={setActiveFilters} fields={['search', 'companyId', 'minTotal', 'maxTotal']} />
            <DataTable
              rows={data.invoices?.invoices || []}
              empty="لا توجد فواتير ضمن الفلاتر الحالية."
              columns={[
                { key: 'invoice_number', label: 'رقم الفاتورة', render: (i) => <span className="font-black text-primary-700">{i.invoice_number}</span> },
                { key: 'company', label: 'الشركة', render: (invoice) => invoice.company?.company_name || 'المنصة' },
                { key: 'customer', label: 'العميل', render: (invoice) => invoice.customer?.full_name || '—' },
                { key: 'total', label: 'الإجمالي', render: (invoice) => formatMoney(invoice.total, invoice.currency) },
                { key: 'issued_at', label: 'التاريخ', render: (invoice) => formatDate(invoice.issued_at, true) },
                {
                  key: 'actions',
                  label: 'إجراءات',
                  render: (invoice) => (
                    <div className="flex flex-wrap gap-1.5">
                      <button className="btn-secondary px-2.5 py-1.5 text-xs" onClick={() => openDetail(`/platform/invoices/${invoice.id}`, `تفاصيل الفاتورة: ${invoice.invoice_number}`)}>
                        التفاصيل
                      </button>
                      <button type="button" className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs" onClick={() => printInvoice(invoice)}>
                        <FiPrinter />
                        <span>طباعة</span>
                      </button>
                      <button type="button" className="btn-primary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs" onClick={() => downloadInvoiceCsv(invoice)}>
                        <FiDownload />
                        <span>CSV</span>
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          </>
        ) : financeTab === 'collections' ? (
          <DataTable
            rows={data.collections?.collections || []}
            empty="لا توجد تحصيلات مسجلة."
            columns={[
              { key: 'order', label: 'الطلب', render: (c) => c.order?.order_number || c.order_id || '—' },
              { key: 'amount', label: 'المبلغ', render: (c) => formatMoney(c.amount, c.currency || 'SYP') },
              { key: 'status', label: 'الحالة', render: (c) => statusBadge(c.status) },
              { key: 'created_at', label: 'التاريخ', render: (c) => formatDate(c.created_at, true) },
              {
                key: 'actions',
                label: 'إجراء',
                render: (c) => c.status !== 'confirmed' && can('finance.confirm_payment') ? (
                  <button type="button" onClick={() => confirmCollection(c)} className="btn-primary px-3 py-1.5 text-xs">تأكيد الاستلام</button>
                ) : '—',
              },
            ]}
          />
        ) : (
          <DataTable
            rows={data.externalPayments?.payments || []}
            empty="لا توجد تحويلات خارجية بانتظار المراجعة."
            columns={[
              { key: 'order', label: 'الطلب', render: (p) => p.order?.order_number || '—' },
              { key: 'customer', label: 'العميل', render: (p) => p.order?.customer?.full_name || '—' },
              { key: 'provider', label: 'المزود / المرجع', render: (p) => `${p.provider || '—'} · ${p.reference_number || '—'}` },
              { key: 'total', label: 'المبلغ', render: (p) => formatMoney(p.order?.total || p.amount, 'SYP') },
              { key: 'status', label: 'الحالة', render: (p) => statusBadge(p.status) },
              {
                key: 'actions',
                label: 'مراجعة',
                render: (p) => p.status === 'pending' ? (
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => reviewExternalPayment(p, true)} className="btn-primary px-3 py-1.5 text-xs">تأكيد</button>
                    <button type="button" onClick={() => reviewExternalPayment(p, false)} className="btn-secondary px-3 py-1.5 text-xs text-red-700">رفض</button>
                  </div>
                ) : '—',
              },
            ]}
          />
        )}
      </div>
    ) : (
      <div className="space-y-4">
        <DataTable
          rows={data.audit?.entries || []}
          empty="لا توجد عمليات مسجلة في سجل النشاط."
          columns={[
            { key: 'created_at', label: 'الوقت', render: (entry) => formatDate(entry.created_at, true) },
            { key: 'user', label: 'المستخدم', render: (entry) => entry.user?.full_name || 'النظام' },
            { key: 'action', label: 'العملية', render: (entry) => <span className="rounded-lg bg-secondary-100 px-2.5 py-1 font-mono text-xs font-bold">{entry.action}</span> },
            { key: 'company', label: 'الشركة', render: (entry) => entry.company?.company_name || '—' },
          ]}
        />
      </div>
    );

  return (
    <DashboardShell
      title={title}
      eyebrow={eyebrow}
      items={items}
      active={active}
      onSelect={setActive}
      onRefresh={load}
      refreshing={loading}
    >
      {loading && !data.dashboard ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-28 animate-pulse rounded-2xl bg-white p-5 shadow-card" />
          ))}
        </div>
      ) : (
        content
      )}
      <DetailPanel
        open={detail.open}
        title={detail.title}
        data={detail.data}
        loading={detail.loading}
        onClose={() => setDetail({ open: false, title: '', data: null, loading: false })}
      />
      <AssignDriverDialog
        open={Boolean(assigning)}
        drivers={data.drivers?.drivers?.filter((driver) => driver.is_available && driver.is_active) || []}
        onSubmit={assignDriver}
        onClose={() => setAssigning(null)}
      />
      <RejectDialog
        open={Boolean(rejecting)}
        title={rejecting?.title}
        onSubmit={async (reason) => {
          if (rejecting?.product) {
            const response = await request(() => api.patch(`/platform/products/${rejecting.product.id}/status`, { status: rejecting.status, reason }));
            if (response) {
              toast.success('تم رفض المنتج');
              setRejecting(null);
              load();
            }
          } else {
            setOrderStatus(rejecting.order, rejecting.status, reason);
          }
        }}
        onClose={() => setRejecting(null)}
      />

      {companyModal && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-secondary-900/50 p-4"
          onMouseDown={(e) => e.target === e.currentTarget && setCompanyModal(null)}
        >
          <form onSubmit={saveCompany} className="max-h-[92vh] w-full max-w-xl overflow-auto rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-black text-secondary-900">
              {companyModal.mode === 'create' ? 'إضافة شركة أو متجر جديد' : `تعديل بيانات: ${companyModal.companyName}`}
            </h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-xs font-bold text-secondary-700 sm:col-span-2">
                <span>اسم الشركة *</span>
                <input
                  required
                  className="input-base"
                  value={companyModal.companyName}
                  onChange={(e) => setCompanyModal((c) => ({ ...c, companyName: e.target.value }))}
                />
              </label>
              {companyModal.mode === 'create' && (
                <label className="block space-y-1 text-xs font-bold text-secondary-700 sm:col-span-2">
                  <span>معرّف حساب المدير (User UUID) *</span>
                  <input
                    required
                    className="input-base font-mono text-xs"
                    placeholder="انسخه من قسم المستخدمون"
                    value={companyModal.managerUserId}
                    onChange={(e) => setCompanyModal((c) => ({ ...c, managerUserId: e.target.value }))}
                  />
                </label>
              )}
              <label className="block space-y-1 text-xs font-bold text-secondary-700">
                <span>رقم الهاتف</span>
                <input className="input-base" value={companyModal.phone} onChange={(e) => setCompanyModal((c) => ({ ...c, phone: e.target.value }))} />
              </label>
              <label className="block space-y-1 text-xs font-bold text-secondary-700">
                <span>رقم الواتساب</span>
                <input className="input-base" value={companyModal.whatsapp} onChange={(e) => setCompanyModal((c) => ({ ...c, whatsapp: e.target.value }))} />
              </label>
              <label className="block space-y-1 text-xs font-bold text-secondary-700">
                <span>المحافظة</span>
                <input className="input-base" value={companyModal.province} onChange={(e) => setCompanyModal((c) => ({ ...c, province: e.target.value }))} />
              </label>
              <label className="block space-y-1 text-xs font-bold text-secondary-700">
                <span>المنطقة</span>
                <input className="input-base" value={companyModal.area} onChange={(e) => setCompanyModal((c) => ({ ...c, area: e.target.value }))} />
              </label>
              <label className="block space-y-1 text-xs font-bold text-secondary-700">
                <span>بريد التواصل</span>
                <input type="email" className="input-base" value={companyModal.contactEmail} onChange={(e) => setCompanyModal((c) => ({ ...c, contactEmail: e.target.value }))} />
              </label>
              <label className="block space-y-1 text-xs font-bold text-secondary-700">
                <span>سعر صرف الدولار</span>
                <input type="number" step="0.01" className="input-base" value={companyModal.dollarRate} onChange={(e) => setCompanyModal((c) => ({ ...c, dollarRate: e.target.value }))} />
              </label>
              <label className="block space-y-1 text-xs font-bold text-secondary-700 sm:col-span-2">
                <span>وصف الشركة</span>
                <textarea rows={2} className="input-base" value={companyModal.description} onChange={(e) => setCompanyModal((c) => ({ ...c, description: e.target.value }))} />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setCompanyModal(null)} className="btn-secondary text-xs">إلغاء</button>
              <button type="submit" className="btn-primary text-xs">حفظ البيانات</button>
            </div>
          </form>
        </div>
      )}

      {editingProduct && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-secondary-900/50 p-4"
          onMouseDown={(e) => e.target === e.currentTarget && setEditingProduct(null)}
        >
          <form onSubmit={saveQuickProduct} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-black text-secondary-900">تعديل سريع للمنتج</h3>
            <p className="mt-1 text-xs text-secondary-500">{editingProduct.name}</p>
            <div className="mt-4 space-y-3">
              <label className="block space-y-1 text-xs font-bold text-secondary-700">
                <span>السعر ({editingProduct.currency || 'SYP'})</span>
                <input
                  required
                  type="number"
                  min="0"
                  step="any"
                  className="input-base"
                  value={editingProduct.price}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, price: e.target.value }))}
                />
              </label>
              <label className="block space-y-1 text-xs font-bold text-secondary-700">
                <span>الكمية المتوفرة بالمخزون</span>
                <input
                  required
                  type="number"
                  min="0"
                  className="input-base"
                  value={editingProduct.stockQuantity}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, stockQuantity: e.target.value }))}
                />
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-secondary-200 bg-secondary-50 p-3 text-xs font-bold text-secondary-800">
                <input
                  type="checkbox"
                  checked={editingProduct.isActive}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, isActive: e.target.checked }))}
                />
                <span>المنتج ظاهر ومفعّل للزبائن</span>
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setEditingProduct(null)} className="btn-secondary text-xs">إلغاء</button>
              <button type="submit" className="btn-primary text-xs">حفظ التعديل</button>
            </div>
          </form>
        </div>
      )}
    </DashboardShell>
  );
}
