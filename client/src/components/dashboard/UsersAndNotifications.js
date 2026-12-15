'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FiBell, FiSearch, FiSend, FiShield, FiUserPlus, FiUsers } from 'react-icons/fi';
import api from '@/lib/api';
import { apiError, formatDate, roleLabels } from '@/lib/format';
import DataTable from './DataTable';

const EMPTY_USER = {
  fullName: '',
  email: '',
  password: '',
  phone: '',
  province: '',
  roleId: '',
  companyId: '',
};

export default function UsersAndNotifications({ companies = [], roles = [], canSendNotifications = false, canCreateUsers = false, canAssignRoles = false }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [sending, setSending] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newUser, setNewUser] = useState(EMPTY_USER);
  const [assigningUser, setAssigningUser] = useState(null);
  const [assignForm, setAssignForm] = useState({ roleId: '', companyId: '' });
  const [broadcast, setBroadcast] = useState({
    target: 'all',
    companyId: '',
    type: 'announcement',
    title: '',
    message: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (roleFilter) params.set('role', roleFilter);
      params.set('limit', '100');
      const res = await api.get(`/admin/users?${params.toString()}`);
      setUsers(res.users || []);
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  const toggleUserStatus = async (userItem) => {
    const nextStatus = userItem.account_status === 'active' ? 'suspended' : 'active';
    try {
      await api.patch(`/admin/users/${userItem.id}`, { accountStatus: nextStatus });
      toast.success(nextStatus === 'active' ? 'تم تفعيل الحساب' : 'تم إيقاف الحساب');
      load();
    } catch (error) {
      toast.error(apiError(error));
    }
  };

  const createUser = async (event) => {
    event.preventDefault();
    if (!newUser.fullName.trim() || !newUser.email.trim() || newUser.password.length < 12) {
      toast.error('أدخل الاسم والبريد وكلمة مرور من 12 محرفاً على الأقل');
      return;
    }
    setCreating(true);
    try {
      const selectedRole = roles.find((r) => r.id === newUser.roleId);
      const res = await api.post('/platform/users', {
        fullName: newUser.fullName.trim(),
        email: newUser.email.trim().toLowerCase(),
        password: newUser.password,
        phone: newUser.phone.trim() || undefined,
        province: newUser.province.trim() || undefined,
      });
      if (newUser.roleId && res?.user?.id) {
        await api.post('/platform/roles/assign', {
          userId: res.user.id,
          roleId: newUser.roleId,
          scopeType: selectedRole?.scope_type === 'company' ? 'company' : 'platform',
          ...(selectedRole?.scope_type === 'company' && newUser.companyId ? { companyId: newUser.companyId } : {}),
        });
      }
      toast.success('تم إنشاء حساب المستخدم بنجاح');
      setNewUser(EMPTY_USER);
      setShowCreate(false);
      load();
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setCreating(false);
    }
  };

  const saveRoleAssignment = async (event) => {
    event.preventDefault();
    if (!assigningUser || !assignForm.roleId) return;
    const selectedRole = roles.find((r) => r.id === assignForm.roleId);
    try {
      await api.post('/platform/roles/assign', {
        userId: assigningUser.id,
        roleId: assignForm.roleId,
        scopeType: selectedRole?.scope_type === 'company' ? 'company' : 'platform',
        ...(selectedRole?.scope_type === 'company' && assignForm.companyId ? { companyId: assignForm.companyId } : {}),
      });
      toast.success('تم تعيين الدور للمستخدم بنجاح');
      setAssigningUser(null);
      setAssignForm({ roleId: '', companyId: '' });
      load();
    } catch (error) {
      toast.error(apiError(error));
    }
  };

  const sendBroadcast = async (event) => {
    event.preventDefault();
    if (!broadcast.title.trim() || !broadcast.message.trim()) {
      toast.error('أدخل عنوان ونص الإشعار');
      return;
    }
    if (broadcast.target === 'company' && !broadcast.companyId) {
      toast.error('اختر الشركة المستهدفة');
      return;
    }
    setSending(true);
    try {
      const payload = {
        type: broadcast.type,
        title: broadcast.title.trim(),
        message: broadcast.message.trim(),
        ...(broadcast.target === 'all' ? { allUsers: true } : { companyId: broadcast.companyId }),
      };
      const res = await api.post('/platform/notifications', payload);
      toast.success(`تم إرسال الإشعار بنجاح إلى ${res.recipients || 0} مستخدم`);
      setBroadcast({ target: 'all', companyId: '', type: 'announcement', title: '', message: '' });
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {canSendNotifications && (
        <form onSubmit={sendBroadcast} className="rounded-2xl border border-secondary-100 bg-white p-6 shadow-card">
          <div className="mb-5 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary-50 text-xl text-primary-600">
              <FiBell />
            </span>
            <div>
              <h2 className="text-lg font-black text-secondary-900">إرسال إشعار جماعي للتطبيق</h2>
              <p className="text-xs text-secondary-500">أرسل تنبيهاً فورياً لجميع مستخدمي التطبيق أو لفريق شركة محددة.</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
              <span>الفئة المستهدفة</span>
              <select
                value={broadcast.target}
                onChange={(e) => setBroadcast((c) => ({ ...c, target: e.target.value }))}
                className="input-base"
              >
                <option value="all">جميع المستخدمين النشطين</option>
                <option value="company">فريق شركة محددة</option>
              </select>
            </label>

            {broadcast.target === 'company' && (
              <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
                <span>الشركة</span>
                <select
                  required
                  value={broadcast.companyId}
                  onChange={(e) => setBroadcast((c) => ({ ...c, companyId: e.target.value }))}
                  className="input-base"
                >
                  <option value="">اختر الشركة</option>
                  {companies.map((company) => (
                    <option key={company.id} value={company.id}>{company.company_name}</option>
                  ))}
                </select>
              </label>
            )}

            <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
              <span>عنوان الإشعار</span>
              <input
                required
                placeholder="مثال: عروض جديدة في TopDent"
                value={broadcast.title}
                onChange={(e) => setBroadcast((c) => ({ ...c, title: e.target.value }))}
                className="input-base"
              />
            </label>

            <label className="block space-y-1.5 text-sm font-bold text-secondary-700 sm:col-span-2 lg:col-span-3">
              <span>نص الإشعار</span>
              <textarea
                required
                rows={2}
                placeholder="اكتب محتوى التنبيه الذي سيظهر للمستخدمين في التطبيق…"
                value={broadcast.message}
                onChange={(e) => setBroadcast((c) => ({ ...c, message: e.target.value }))}
                className="input-base"
              />
            </label>
          </div>

          <div className="mt-4 flex justify-end">
            <button type="submit" disabled={sending} className="btn-primary gap-2 rounded-xl px-6">
              <FiSend />
              <span>{sending ? 'جارٍ الإرسال…' : 'إرسال الإشعار الآن'}</span>
            </button>
          </div>
        </form>
      )}

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-lg font-black text-secondary-900">
            <FiUsers className="text-primary-600" />
            دليل المستخدمين ({users.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {canCreateUsers && (
              <button
                type="button"
                onClick={() => setShowCreate((c) => !c)}
                className="btn-primary flex items-center gap-2 text-xs"
              >
                <FiUserPlus />
                <span>{showCreate ? 'إغلاق النموذج' : 'إضافة مستخدم / موظف'}</span>
              </button>
            )}
            <div className="relative">
              <FiSearch className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-secondary-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث بالاسم أو البريد أو الهاتف…"
                className="input-base w-64 pr-10"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="input-base w-44"
            >
              <option value="">كل الأدوار</option>
              <option value="customer">زبون</option>
              <option value="merchant">شركة / تاجر</option>
              <option value="driver">سائق</option>
              <option value="admin">مدير منصة</option>
            </select>
          </div>
        </div>

        {showCreate && (
          <form onSubmit={createUser} className="rounded-2xl border border-primary-100 bg-white p-6 shadow-card">
            <h4 className="mb-4 text-base font-black text-secondary-900">إنشاء حساب مستخدم أو موظف إداري</h4>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
                <span>الاسم الكامل *</span>
                <input required className="input-base" value={newUser.fullName} onChange={(e) => setNewUser((c) => ({ ...c, fullName: e.target.value }))} />
              </label>
              <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
                <span>البريد الإلكتروني *</span>
                <input required type="email" className="input-base" value={newUser.email} onChange={(e) => setNewUser((c) => ({ ...c, email: e.target.value }))} />
              </label>
              <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
                <span>كلمة المرور (12 محرفاً على الأقل) *</span>
                <input required minLength={12} type="password" className="input-base" value={newUser.password} onChange={(e) => setNewUser((c) => ({ ...c, password: e.target.value }))} />
              </label>
              <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
                <span>رقم الهاتف</span>
                <input className="input-base" value={newUser.phone} onChange={(e) => setNewUser((c) => ({ ...c, phone: e.target.value }))} />
              </label>
              <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
                <span>المحافظة</span>
                <input className="input-base" value={newUser.province} onChange={(e) => setNewUser((c) => ({ ...c, province: e.target.value }))} />
              </label>
              {canAssignRoles && roles.length > 0 && (
                <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
                  <span>تعيين دور مباشر (اختياري)</span>
                  <select className="input-base" value={newUser.roleId} onChange={(e) => setNewUser((c) => ({ ...c, roleId: e.target.value }))}>
                    <option value="">بدون دور إضافي</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>{r.name_ar || r.key}</option>
                    ))}
                  </select>
                </label>
              )}
              {roles.find((r) => r.id === newUser.roleId)?.scope_type === 'company' && (
                <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
                  <span>الشركة المرتبطة بالدور</span>
                  <select required className="input-base" value={newUser.companyId} onChange={(e) => setNewUser((c) => ({ ...c, companyId: e.target.value }))}>
                    <option value="">اختر الشركة</option>
                    {companies.map((comp) => (
                      <option key={comp.id} value={comp.id}>{comp.company_name}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary text-xs">إلغاء</button>
              <button type="submit" disabled={creating} className="btn-primary text-xs">
                {creating ? 'جارٍ الإنشاء…' : 'حفظ وإنشاء الحساب'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="rounded-2xl bg-white p-10 text-center text-secondary-500 shadow-card">جارٍ تحميل المستخدمين…</div>
        ) : (
          <DataTable
            rows={users}
            empty="لا يوجد مستخدمون مطابقون للبحث."
            columns={[
              {
                key: 'full_name',
                label: 'المستخدم',
                render: (u) => (
                  <div>
                    <div className="font-bold text-secondary-900">{u.full_name || '—'}</div>
                    <div className="text-xs text-secondary-500">{u.email}</div>
                  </div>
                ),
              },
              { key: 'phone', label: 'الهاتف', render: (u) => u.phone || '—' },
              { key: 'province', label: 'المحافظة', render: (u) => u.province || '—' },
              {
                key: 'role',
                label: 'الدور',
                render: (u) => (
                  <span className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-bold text-primary-700">
                    {roleLabels[u.role] || u.role}
                  </span>
                ),
              },
              {
                key: 'account_status',
                label: 'الحالة',
                render: (u) => (
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${u.account_status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                    {u.account_status === 'active' ? 'نشط' : u.account_status || 'موقوف'}
                  </span>
                ),
              },
              { key: 'created_at', label: 'تاريخ التسجيل', render: (u) => formatDate(u.created_at) },
              {
                key: 'actions',
                label: 'إجراء',
                render: (u) => (
                  <div className="flex flex-wrap gap-1.5">
                    {canAssignRoles && roles.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAssigningUser(u);
                          setAssignForm({ roleId: roles[0]?.id || '', companyId: '' });
                        }}
                        className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                      >
                        <FiShield />
                        <span>تعيين دور</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleUserStatus(u)}
                      className={`btn-secondary px-3 py-1.5 text-xs ${u.account_status === 'active' ? 'text-red-700' : 'text-emerald-700'}`}
                    >
                      {u.account_status === 'active' ? 'إيقاف الحساب' : 'تفعيل الحساب'}
                    </button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </div>

      {assigningUser && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-secondary-900/50 p-4"
          onMouseDown={(e) => e.target === e.currentTarget && setAssigningUser(null)}
        >
          <form onSubmit={saveRoleAssignment} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-black text-secondary-900">تعيين دور للمستخدم</h3>
            <p className="mt-1 text-xs text-secondary-500">{assigningUser.full_name} ({assigningUser.email})</p>
            <div className="mt-4 space-y-3">
              <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
                <span>الدور</span>
                <select
                  required
                  className="input-base"
                  value={assignForm.roleId}
                  onChange={(e) => setAssignForm((c) => ({ ...c, roleId: e.target.value }))}
                >
                  <option value="">اختر الدور</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>{r.name_ar || r.key}</option>
                  ))}
                </select>
              </label>
              {roles.find((r) => r.id === assignForm.roleId)?.scope_type === 'company' && (
                <label className="block space-y-1.5 text-sm font-bold text-secondary-700">
                  <span>الشركة</span>
                  <select
                    required
                    className="input-base"
                    value={assignForm.companyId}
                    onChange={(e) => setAssignForm((c) => ({ ...c, companyId: e.target.value }))}
                  >
                    <option value="">اختر الشركة</option>
                    {companies.map((comp) => (
                      <option key={comp.id} value={comp.id}>{comp.company_name}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setAssigningUser(null)} className="btn-secondary text-xs">إلغاء</button>
              <button type="submit" className="btn-primary text-xs">حفظ الدور</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
