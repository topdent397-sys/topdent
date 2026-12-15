'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FiCheckCircle, FiMapPin, FiSave, FiSettings, FiSliders, FiTrash2, FiTruck } from 'react-icons/fi';
import api from '@/lib/api';
import { apiError } from '@/lib/format';

const CURATED_SETTINGS = [
  { key: 'dollar_rate', label: 'سعر صرف الدولار (ل.س)', placeholder: 'مثال: 15000', type: 'number' },
  { key: 'platform_fee_percent', label: 'نسبة عمولة المنصة (%)', placeholder: 'مثال: 5', type: 'number' },
  { key: 'support_phone', label: 'رقم هاتف الدعم الفني', placeholder: '09xxxxxxxx', type: 'text' },
  { key: 'support_whatsapp', label: 'رقم واتساب الدعم', placeholder: '9639xxxxxxxx', type: 'text' },
  { key: 'support_email', label: 'بريد الدعم الرسمي', placeholder: 'support@topdent.com', type: 'email' },
  { key: 'maintenance_mode', label: 'وضع الصيانة', placeholder: 'false', type: 'select', options: [{ value: 'false', label: 'متوقف (التطبيق يعمل بشكل طبيعي)' }, { value: 'true', label: 'مفعّل (تحت الصيانة)' }] },
  { key: 'welcome_message', label: 'رسالة الترحيب في التطبيق', placeholder: 'مرحباً بك في TopDent…', type: 'textarea' },
  { key: 'return_policy', label: 'سياسة الضمان والإرجاع والتوصيل', placeholder: 'نص السياسة المعروض للمستخدمين…', type: 'textarea' },
];

const SPEED_LABELS = {
  normal: { title: 'توصيل عادي', desc: 'التوصيل القياسي خلال 24–48 ساعة' },
  urgent: { title: 'توصيل سريع', desc: 'أولوية تجهيز وتسليم في نفس اليوم' },
  very_urgent: { title: 'توصيل فوري', desc: 'تسليم فوري بموعد محدد' },
};

export default function AdminSettingsPanel({ canManage = false }) {
  const [loading, setLoading] = useState(true);
  const [savingShipping, setSavingShipping] = useState(false);
  const [savingRate, setSavingRate] = useState('');
  const [savingKey, setSavingKey] = useState('');
  const [cleaning, setCleaning] = useState(false);

  const [shipping, setShipping] = useState({ pricePerKm: '', minCost: '', defaultDriverLat: '', defaultDriverLng: '' });
  const [rates, setRates] = useState({
    normal: { sameProvince: '', otherProvince: '' },
    urgent: { sameProvince: '', otherProvince: '' },
    very_urgent: { sameProvince: '', otherProvince: '' },
  });
  const [settingsMap, setSettingsMap] = useState({});
  const [allSettings, setAllSettings] = useState([]);
  const [customKey, setCustomKey] = useState('');
  const [customValue, setCustomValue] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [shipRes, ratesRes, setRes] = await Promise.all([
        api.get('/platform/shipping-settings').catch(() => ({ settings: {} })),
        api.get('/platform/delivery/platform-rates').catch(() => ({ rates: [] })),
        api.get('/platform/settings').catch(() => ({ settings: [] })),
      ]);

      const s = shipRes?.settings || {};
      setShipping({
        pricePerKm: String(s.pricePerKm ?? ''),
        minCost: String(s.minCost ?? 0),
        defaultDriverLat: String(s.defaultDriverLocation?.lat ?? s.defaultDriverLat ?? ''),
        defaultDriverLng: String(s.defaultDriverLocation?.lng ?? s.defaultDriverLng ?? ''),
      });

      const nextRates = {
        normal: { sameProvince: '0', otherProvince: '0' },
        urgent: { sameProvince: '0', otherProvince: '0' },
        very_urgent: { sameProvince: '0', otherProvince: '0' },
      };
      (ratesRes?.rates || []).forEach((r) => {
        if (nextRates[r.speed]) {
          nextRates[r.speed] = {
            sameProvince: String(r.same_province ?? 0),
            otherProvince: String(r.other_province ?? 0),
          };
        }
      });
      setRates(nextRates);

      const list = setRes?.settings || [];
      setAllSettings(list);
      const map = {};
      list.forEach((item) => { map[item.key] = item.value ?? ''; });
      setSettingsMap(map);
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const saveShipping = async (event) => {
    event.preventDefault();
    setSavingShipping(true);
    try {
      const payload = {
        pricePerKm: Number(shipping.pricePerKm),
        minCost: Number(shipping.minCost || 0),
      };
      if (shipping.defaultDriverLat !== '' && shipping.defaultDriverLng !== '') {
        payload.defaultDriverLat = Number(shipping.defaultDriverLat);
        payload.defaultDriverLng = Number(shipping.defaultDriverLng);
      }
      const res = await api.put('/platform/shipping-settings', payload);
      toast.success(res.message || 'تم حفظ إعدادات الشحن بنجاح');
      load();
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setSavingShipping(false);
    }
  };

  const saveRate = async (speed) => {
    setSavingRate(speed);
    try {
      await api.put(`/platform/delivery/platform-rates/${speed}`, {
        sameProvince: Number(rates[speed].sameProvince || 0),
        otherProvince: Number(rates[speed].otherProvince || 0),
      });
      toast.success(`تم تحديث تعرفة ${SPEED_LABELS[speed].title}`);
      load();
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setSavingRate('');
    }
  };

  const saveSetting = async (key, value) => {
    setSavingKey(key);
    try {
      await api.patch('/platform/settings', { key, value: String(value ?? '') });
      toast.success('تم حفظ الإعداد بنجاح');
      load();
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setSavingKey('');
    }
  };

  const addCustomSetting = async (event) => {
    event.preventDefault();
    if (!customKey.trim()) return;
    await saveSetting(customKey.trim(), customValue);
    setCustomKey('');
    setCustomValue('');
  };

  const cleanupOrphans = async () => {
    if (!window.confirm('هل تريد تنظيف الملفات والصور غير المرتبطة بأي منتج؟')) return;
    setCleaning(true);
    try {
      const res = await api.post('/upload/cleanup-orphans');
      toast.success(res.message || 'تم تنظيف الملفات غير المستخدمة');
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setCleaning(false);
    }
  };

  if (loading) {
    return <div className="rounded-2xl bg-white p-10 text-center text-secondary-500 shadow-card">جارٍ تحميل إعدادات المنصة…</div>;
  }

  return (
    <div className="space-y-6">
      {/* Mapbox Distance Shipping Settings */}
      <section className="rounded-2xl border border-secondary-100 bg-white p-6 shadow-card">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary-50 text-xl text-primary-600">
            <FiMapPin />
          </span>
          <div>
            <h2 className="text-lg font-black text-secondary-900">إعدادات الشحن بالمسافة (Mapbox Routing)</h2>
            <p className="text-xs text-secondary-500">تُستخدم هذه القيم لحساب تكلفة مسار السائق الكامل لجمع الطلبات وتوصيلها للزبون.</p>
          </div>
        </div>
        <form onSubmit={saveShipping} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
            <span>سعر الكيلومتر الواحد (ل.س)</span>
            <input
              type="number"
              step="any"
              min="0"
              required
              disabled={!canManage}
              value={shipping.pricePerKm}
              onChange={(e) => setShipping((c) => ({ ...c, pricePerKm: e.target.value }))}
              className="input-base"
            />
          </label>
          <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
            <span>الحد الأدنى لأجرة الشحن (ل.س)</span>
            <input
              type="number"
              step="any"
              min="0"
              disabled={!canManage}
              value={shipping.minCost}
              onChange={(e) => setShipping((c) => ({ ...c, minCost: e.target.value }))}
              className="input-base"
            />
          </label>
          <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
            <span>خط العرض الافتراضي للسائق (Lat)</span>
            <input
              type="number"
              step="any"
              disabled={!canManage}
              value={shipping.defaultDriverLat}
              onChange={(e) => setShipping((c) => ({ ...c, defaultDriverLat: e.target.value }))}
              className="input-base"
              placeholder="33.5138"
            />
          </label>
          <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
            <span>خط الطول الافتراضي للسائق (Lng)</span>
            <input
              type="number"
              step="any"
              disabled={!canManage}
              value={shipping.defaultDriverLng}
              onChange={(e) => setShipping((c) => ({ ...c, defaultDriverLng: e.target.value }))}
              className="input-base"
              placeholder="36.2765"
            />
          </label>
          {canManage && (
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
              <button type="submit" disabled={savingShipping} className="btn-primary gap-2 rounded-xl px-6">
                <FiSave />
                <span>{savingShipping ? 'جارٍ الحفظ…' : 'حفظ إعدادات الشحن'}</span>
              </button>
            </div>
          )}
        </form>
      </section>

      {/* Platform Delivery Speed Rates */}
      <section className="rounded-2xl border border-secondary-100 bg-white p-6 shadow-card">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-50 text-xl text-emerald-600">
            <FiTruck />
          </span>
          <div>
            <h2 className="text-lg font-black text-secondary-900">تعرفات التوصيل الاحتياطية حسب السرعة</h2>
            <p className="text-xs text-secondary-500">أسعار التوصيل داخل المحافظة وخارجها لكل مستوى سرعة.</p>
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {Object.entries(SPEED_LABELS).map(([speed, info]) => (
            <div key={speed} className="rounded-2xl border border-secondary-100 bg-secondary-50/70 p-4">
              <h3 className="font-black text-secondary-900">{info.title}</h3>
              <p className="mt-0.5 text-xs text-secondary-500">{info.desc}</p>
              <div className="mt-4 space-y-3">
                <label className="block text-xs font-bold text-secondary-700">
                  <span>داخل نفس المحافظة (ل.س)</span>
                  <input
                    type="number"
                    min="0"
                    disabled={!canManage}
                    value={rates[speed]?.sameProvince ?? ''}
                    onChange={(e) => setRates((c) => ({ ...c, [speed]: { ...c[speed], sameProvince: e.target.value } }))}
                    className="input-base mt-1 bg-white"
                  />
                </label>
                <label className="block text-xs font-bold text-secondary-700">
                  <span>بين المحافظات (ل.س)</span>
                  <input
                    type="number"
                    min="0"
                    disabled={!canManage}
                    value={rates[speed]?.otherProvince ?? ''}
                    onChange={(e) => setRates((c) => ({ ...c, [speed]: { ...c[speed], otherProvince: e.target.value } }))}
                    className="input-base mt-1 bg-white"
                  />
                </label>
                {canManage && (
                  <button
                    type="button"
                    disabled={savingRate === speed}
                    onClick={() => saveRate(speed)}
                    className="btn-secondary w-full gap-2 rounded-xl text-xs"
                  >
                    <FiCheckCircle />
                    <span>{savingRate === speed ? 'جارٍ الحفظ…' : 'تحديث التعرفة'}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* General Platform Settings */}
      <section className="rounded-2xl border border-secondary-100 bg-white p-6 shadow-card">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-indigo-50 text-xl text-indigo-600">
            <FiSettings />
          </span>
          <div>
            <h2 className="text-lg font-black text-secondary-900">الإعدادات العامة للمنصة</h2>
            <p className="text-xs text-secondary-500">تحكم بسعر الصرف، نسبة العمولة، معلومات الدعم الفني، السياسات، ووضع الصيانة.</p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {CURATED_SETTINGS.map((item) => (
            <div key={item.key} className={`rounded-2xl border border-secondary-100 bg-secondary-50/50 p-4 ${item.type === 'textarea' ? 'md:col-span-2' : ''}`}>
              <label className="block text-sm font-bold text-secondary-800">{item.label}</label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                {item.type === 'textarea' ? (
                  <textarea
                    rows={3}
                    disabled={!canManage}
                    placeholder={item.placeholder}
                    value={settingsMap[item.key] ?? ''}
                    onChange={(e) => setSettingsMap((c) => ({ ...c, [item.key]: e.target.value }))}
                    className="input-base flex-1 bg-white"
                  />
                ) : item.type === 'select' ? (
                  <select
                    disabled={!canManage}
                    value={settingsMap[item.key] ?? 'false'}
                    onChange={(e) => setSettingsMap((c) => ({ ...c, [item.key]: e.target.value }))}
                    className="input-base flex-1 bg-white"
                  >
                    {item.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={item.type}
                    disabled={!canManage}
                    placeholder={item.placeholder}
                    value={settingsMap[item.key] ?? ''}
                    onChange={(e) => setSettingsMap((c) => ({ ...c, [item.key]: e.target.value }))}
                    className="input-base flex-1 bg-white"
                  />
                )}
                {canManage && (
                  <button
                    type="button"
                    disabled={savingKey === item.key}
                    onClick={() => saveSetting(item.key, settingsMap[item.key] ?? '')}
                    className="btn-primary shrink-0 rounded-xl px-5 text-xs"
                  >
                    {savingKey === item.key ? 'حفظ…' : 'حفظ'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Custom Key-Value Settings */}
        {canManage && (
          <form onSubmit={addCustomSetting} className="mt-6 rounded-2xl border border-dashed border-secondary-200 bg-secondary-50/50 p-4">
            <h3 className="flex items-center gap-2 text-sm font-black text-secondary-800">
              <FiSliders className="text-primary-600" />
              إضافة أو تعديل إعداد مخصص
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <input
                required
                placeholder="اسم المفتاح (مثال: min_order_syp)"
                value={customKey}
                onChange={(e) => setCustomKey(e.target.value)}
                className="input-base bg-white"
              />
              <input
                placeholder="القيمة"
                value={customValue}
                onChange={(e) => setCustomValue(e.target.value)}
                className="input-base bg-white"
              />
              <button type="submit" disabled={Boolean(savingKey)} className="btn-primary rounded-xl">
                حفظ الإعداد المخصص
              </button>
            </div>
          </form>
        )}

        {allSettings.length > 0 && (
          <details className="mt-5 rounded-xl border border-secondary-100 bg-secondary-50 p-4">
            <summary className="cursor-pointer text-xs font-black text-secondary-700">
              عرض جميع مفاتيح الإعدادات المخزنة ({allSettings.length})
            </summary>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {allSettings.map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs">
                  <span className="font-bold text-secondary-700">{row.key}</span>
                  <span className="max-w-[55%] truncate text-secondary-500">{row.value || '—'}</span>
                </div>
              ))}
            </div>
          </details>
        )}
      </section>

      {/* Maintenance Tools */}
      {canManage && (
        <section className="rounded-2xl border border-rose-100 bg-white p-6 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-rose-50 text-xl text-rose-600">
                <FiTrash2 />
              </span>
              <div>
                <h2 className="text-base font-black text-secondary-900">صيانة التخزين والملفات</h2>
                <p className="text-xs text-secondary-500">حذف الصور والملفات المرفوعة التي لم تعد مرتبطة بأي منتج أو بنر لتحرير المساحة.</p>
              </div>
            </div>
            <button
              type="button"
              disabled={cleaning}
              onClick={cleanupOrphans}
              className="btn-secondary rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-700 hover:bg-rose-100"
            >
              {cleaning ? 'جارٍ التنظيف…' : 'تنظيف الملفات غير المستخدمة'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
