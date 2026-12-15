'use client';

import { Suspense } from 'react';
import { FiLogOut, FiShield } from 'react-icons/fi';
import { useAuth } from '@/context/AuthContext';
import AuthForm, { isAdminUser } from '@/components/AuthForm';
import PlatformOwnerDashboard from '@/components/dashboard/PlatformOwnerDashboard';
import PlatformAdminDashboard from '@/components/dashboard/PlatformAdminDashboard';

export function AdminPortalGate() {
  const { user, isAuthenticated, isLoading, logout } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-secondary-50 p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
          <p className="text-sm font-bold text-secondary-600">جارٍ التحقق من الجلسة الإدارية…</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-secondary-500">جارٍ التحميل…</div>}>
        <AuthForm />
      </Suspense>
    );
  }

  if (!isAdminUser(user)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-secondary-50 px-4 py-16">
        <div className="w-full max-w-lg rounded-3xl border border-amber-200 bg-white p-9 text-center shadow-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <FiShield className="text-2xl" />
          </div>
          <h1 className="text-2xl font-black text-secondary-900">هذه البوابة للإدارة فقط</h1>
          <p className="mt-3 text-sm leading-7 text-secondary-600">
            حسابك الحالي ({user?.email}) ليس حساب إدارة منصة. يرجى استخدام تطبيق TopDent على الهاتف للوصول إلى حسابات الزبائن والشركات والسائقين.
          </p>
          <button
            type="button"
            onClick={logout}
            className="btn-primary mt-6 inline-flex items-center gap-2 rounded-xl px-6 py-3"
          >
            <FiLogOut />
            <span>تسجيل الخروج والدخول بحساب إداري</span>
          </button>
        </div>
      </div>
    );
  }

  const roles = user?.roles || [];
  if (user?.isPlatformOwner || roles.includes('platform_owner')) {
    return <PlatformOwnerDashboard />;
  }
  return <PlatformAdminDashboard />;
}

export default function HomePage() {
  return <AdminPortalGate />;
}
