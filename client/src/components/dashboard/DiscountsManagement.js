'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FiPercent, FiPlus, FiTag } from 'react-icons/fi';
import api from '@/lib/api';
import { apiError, formatDate, formatMoney } from '@/lib/format';
import DataTable from './DataTable';

const initialForm = {
  code: '',
  type: 'percentage',
  value: '',
  minOrderAmount: '0',
  maxUses: '',
  maxUserUses: '',
  merchantId: '',
  expiresAt: '',
};

export default function DiscountsManagement({ companies = [] }) {
  const [discounts, setDiscounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(initialForm);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/discounts');
      setDiscounts(res.items || res.discounts || res.data || []);
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const create = async (event) => {
    event.preventDefault();
    if (!form.code.trim() || Number(form.value) <= 0) {
      toast.error('أدخل رمز الخصم وقيمة صالحة أكبر من صفر');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        minOrderAmount: Number(form.minOrderAmount || 0),
        productIds: [],
        ...(form.type === 'percentage'
          ? { discountPercentage: Number(form.value) }
          : { discountAmount: Number(form.value) }),
        ...(form.maxUses ? { maxUses: Number(form.maxUses) } : {}),
        ...(form.maxUserUses ? { maxUserUses: Number(form.maxUserUses) } : {}),
        ...(form.merchantId ? { merchantId: form.merchantId } : {}),
        ...(form.expiresAt ? { expiresAt: new Date(form.expiresAt).toISOString() } : {}),
      };
      await api.post('/admin/discounts', payload);
      toast.success('تم إنشاء رمز الخصم بنجاح');
      setForm(initialForm);
      load();
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={create} className="rounded-2xl border border-secondary-100 bg-white p-6 shadow-card">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-amber-50 text-xl text-amber-600">
            <FiPercent />
          </span>
          <div>
            <h2 className="text-lg font-black text-secondary-900">إنشاء كود خصم جديد</h2>
            <p className="text-xs text-secondary-500">أضف كوبونات خصم بنسبة مئوية أو مبلغ ثابت للزبائن في التطبيق.</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
            <span>رمز الكوبون</span>
            <input
              required
              placeholder="TOPDENT20"
              value={form.code}
              onChange={(e) => setForm((c) => ({ ...c, code: e.target.value.toUpperCase() }))}
              className="input-base uppercase"
            />
          </label>
          <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
            <span>نوع الخصم</span>
            <select
              value={form.type}
              onChange={(e) => setForm((c) => ({ ...c, type: e.target.value }))}
              className="input-base"
            >
              <option value="percentage">نسبة مئوية (%)</option>
              <option value="amount">مبلغ ثابت (ل.س)</option>
            </select>
          </label>
          <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
            <span>{form.type === 'percentage' ? 'نسبة الخصم (%)' : 'قيمة الخصم (ل.س)'}</span>
            <input
              required
              type="number"
              min="1"
              max={form.type === 'percentage' ? '100' : undefined}
              value={form.value}
              onChange={(e) => setForm((c) => ({ ...c, value: e.target.value }))}
              className="input-base"
            />
          </label>
          <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
            <span>الحد الأدنى للطلب (ل.س)</span>
            <input
              type="number"
              min="0"
              value={form.minOrderAmount}
              onChange={(e) => setForm((c) => ({ ...c, minOrderAmount: e.target.value }))}
              className="input-base"
            />
          </label>
          <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
            <span>الحد الأقصى للاستخدام</span>
            <input
              type="number"
              min="1"
              placeholder="غير محدود"
              value={form.maxUses}
              onChange={(e) => setForm((c) => ({ ...c, maxUses: e.target.value }))}
              className="input-base"
            />
          </label>
          <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
            <span>الحد لكل مستخدم</span>
            <input
              type="number"
              min="1"
              placeholder="غير محدود"
              value={form.maxUserUses}
              onChange={(e) => setForm((c) => ({ ...c, maxUserUses: e.target.value }))}
              className="input-base"
            />
          </label>
          <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
            <span>شركة محددة (اختياري)</span>
            <select
              value={form.merchantId}
              onChange={(e) => setForm((c) => ({ ...c, merchantId: e.target.value }))}
              className="input-base"
            >
              <option value="">كل الشركات</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>{company.company_name}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
            <span>تاريخ الانتهاء (اختياري)</span>
            <input
              type="date"
              value={form.expiresAt}
              onChange={(e) => setForm((c) => ({ ...c, expiresAt: e.target.value }))}
              className="input-base"
            />
          </label>
        </div>

        <div className="mt-5 flex justify-end">
          <button type="submit" disabled={busy} className="btn-primary gap-2 rounded-xl px-6">
            <FiPlus />
            <span>{busy ? 'جارٍ الإنشاء…' : 'إضافة كود الخصم'}</span>
          </button>
        </div>
      </form>

      <div className="space-y-3">
        <h3 className="flex items-center gap-2 text-base font-black text-secondary-900">
          <FiTag className="text-primary-600" />
          أكواد الخصم المسجلة ({discounts.length})
        </h3>
        {loading ? (
          <div className="rounded-2xl bg-white p-10 text-center text-secondary-500 shadow-card">جارٍ تحميل الأكواد…</div>
        ) : (
          <DataTable
            rows={discounts}
            empty="لا توجد أكواد خصم حالياً."
            columns={[
              { key: 'code', label: 'الرمز', render: (d) => <span className="rounded-lg bg-primary-50 px-2.5 py-1 font-mono text-xs font-black text-primary-700">{d.code}</span> },
              {
                key: 'value',
                label: 'القيمة',
                render: (d) => d.discount_percentage ? `${d.discount_percentage}%` : formatMoney(d.discount_amount, 'SYP'),
              },
              { key: 'min_order_amount', label: 'الحد الأدنى', render: (d) => formatMoney(d.min_order_amount || 0, 'SYP') },
              { key: 'uses', label: 'الاستخدام', render: (d) => `${d.current_uses || 0} / ${d.max_uses || '∞'}` },
              { key: 'expires_at', label: 'الانتهاء', render: (d) => d.expires_at ? formatDate(d.expires_at) : 'مفتوح' },
              {
                key: 'is_active',
                label: 'الحالة',
                render: (d) => (
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${d.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-secondary-100 text-secondary-600'}`}>
                    {d.is_active ? 'فعال' : 'معطّل'}
                  </span>
                ),
              },
            ]}
          />
        )}
      </div>
    </div>
  );
}
