'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import { apiError } from '@/lib/format';

export default function CatalogManagement({ canManage = false }) {
  const [categories, setCategories] = useState([]);
  const [universities, setUniversities] = useState([]);
  const [provinces, setProvinces] = useState([]);
  const [name, setName] = useState('');
  const [universityName, setUniversityName] = useState('');
  const [provinceName, setProvinceName] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [c, u, p] = await Promise.all([
        api.get('/platform/catalog/categories'),
        api.get('/platform/catalog/universities'),
        api.get('/admin/provinces').catch(() => ({ provinces: [] })),
      ]);
      setCategories(c.categories || []);
      setUniversities(u.universities || []);
      setProvinces(p.provinces || []);
    } catch (error) {
      toast.error(apiError(error));
    }
  };

  useEffect(() => { load(); }, []);

  const addCategory = async (event) => {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await api.post('/platform/catalog/categories', { name: name.trim(), orderIndex: categories.length + 1 });
      setName('');
      await load();
      toast.success('تمت إضافة التصنيف');
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setBusy(false);
    }
  };

  const reorder = async (index, direction) => {
    const next = index + direction;
    if (next < 0 || next >= categories.length) return;
    const current = categories[index];
    const target = categories[next];
    try {
      await Promise.all([
        api.put(`/platform/catalog/categories/${current.id}`, { name: current.name, description: current.description || null, iconUrl: current.icon_url || null, orderIndex: target.order_index }),
        api.put(`/platform/catalog/categories/${target.id}`, { name: target.name, description: target.description || null, iconUrl: target.icon_url || null, orderIndex: current.order_index }),
      ]);
      await load();
    } catch (error) {
      toast.error(apiError(error));
    }
  };

  const toggle = async (id, active, type) => {
    try {
      await api.patch(`/platform/catalog/${type}/${id}/status`, { isActive: !active });
      await load();
    } catch (error) {
      toast.error(apiError(error));
    }
  };

  const addUniversity = async (event) => {
    event.preventDefault();
    if (!universityName.trim()) return;
    setBusy(true);
    try {
      await api.post('/platform/catalog/universities', { name: universityName.trim(), orderIndex: universities.length + 1, isActive: true });
      setUniversityName('');
      await load();
      toast.success('تمت إضافة الجامعة');
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setBusy(false);
    }
  };

  const saveProvince = async (event) => {
    event.preventDefault();
    if (!provinceName.trim()) return;
    setBusy(true);
    try {
      await api.post('/admin/provinces', { name: provinceName.trim(), isActive: true });
      setProvinceName('');
      await load();
      toast.success('تمت إضافة المحافظة');
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setBusy(false);
    }
  };

  const toggleProvince = async (province) => {
    try {
      await api.post('/admin/provinces', { name: province.name, isActive: !province.is_active });
      await load();
      toast.success('تم تحديث حالة المحافظة');
    } catch (error) {
      toast.error(apiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-secondary-900">إدارة التصنيفات والجامعات والمحافظات</h2>
        <p className="mt-1.5 text-sm leading-7 text-secondary-600">
          يمكنك الإضافة والتعطيل وإعادة الترتيب دون حذف البيانات المرتبطة بالمنتجات والطلبات القديمة.
        </p>
      </div>

      {/* Categories */}
      <section className="rounded-2xl border border-secondary-100 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-black text-secondary-900">التصنيفات ({categories.length})</h3>
          {canManage && (
            <form onSubmit={addCategory} className="flex gap-2">
              <input className="input-base" placeholder="اسم تصنيف جديد" value={name} onChange={(e) => setName(e.target.value)} />
              <button disabled={busy} className="btn-primary shrink-0">إضافة</button>
            </form>
          )}
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {categories.map((category, idx) => (
            <div key={category.id} className="rounded-xl border border-secondary-100 bg-secondary-50/40 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <b className="text-secondary-900">{category.name}</b>
                  <p className="mt-1 text-xs text-secondary-500">
                    {category.subCategories?.length || 0} تصنيف فرعي · ترتيب {category.order_index}
                  </p>
                </div>
                {canManage && (
                  <div className="flex gap-1">
                    <button type="button" title="تحريك للأعلى" onClick={() => reorder(idx, -1)} className="btn-secondary px-2.5 py-1.5 text-xs">↑</button>
                    <button type="button" title="تحريك للأسفل" onClick={() => reorder(idx, 1)} className="btn-secondary px-2.5 py-1.5 text-xs">↓</button>
                    <button type="button" onClick={() => toggle(category.id, category.is_active, 'categories')} className="btn-secondary px-3 py-1.5 text-xs">
                      {category.is_active ? 'تعطيل' : 'تفعيل'}
                    </button>
                  </div>
                )}
              </div>
              {category.subCategories?.length > 0 && (
                <p className="mt-3 text-xs leading-6 text-secondary-600">
                  {category.subCategories.map((sub) => sub.name).join('، ')}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Provinces */}
      <section className="rounded-2xl border border-secondary-100 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-black text-secondary-900">المحافظات ونطاق التوصيل ({provinces.length})</h3>
          {canManage && (
            <form onSubmit={saveProvince} className="flex gap-2">
              <input className="input-base" placeholder="اسم محافظة جديدة" value={provinceName} onChange={(e) => setProvinceName(e.target.value)} />
              <button disabled={busy} className="btn-primary shrink-0">إضافة</button>
            </form>
          )}
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {provinces.map((province) => (
            <div key={province.id} className="flex items-center justify-between gap-2 rounded-xl border border-secondary-100 bg-secondary-50/40 p-3.5">
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${province.is_active ? 'bg-emerald-500' : 'bg-secondary-300'}`} />
                <b className="text-sm text-secondary-900">{province.name}</b>
              </div>
              {canManage && (
                <button type="button" onClick={() => toggleProvince(province)} className="btn-secondary px-2.5 py-1 text-xs">
                  {province.is_active ? 'تعطيل' : 'تفعيل'}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Universities */}
      <section className="rounded-2xl border border-secondary-100 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-black text-secondary-900">الجامعات ({universities.length})</h3>
          {canManage && (
            <form onSubmit={addUniversity} className="flex gap-2">
              <input className="input-base" placeholder="اسم جامعة جديدة" value={universityName} onChange={(e) => setUniversityName(e.target.value)} />
              <button disabled={busy} className="btn-primary shrink-0">إضافة</button>
            </form>
          )}
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {universities.map((university) => (
            <div key={university.id} className="flex items-center justify-between gap-3 rounded-xl border border-secondary-100 bg-secondary-50/40 p-4">
              <div>
                <b className="text-secondary-900">{university.name}</b>
                <p className="mt-1 text-xs text-secondary-500">{university.province?.name || 'كل المحافظات'}</p>
              </div>
              {canManage && (
                <button type="button" onClick={() => toggle(university.id, university.is_active, 'universities')} className="btn-secondary px-3 py-1.5 text-xs">
                  {university.is_active ? 'تعطيل' : 'تفعيل'}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
