'use client';

import { useState } from 'react';
import { FiLogOut, FiMenu, FiRefreshCw, FiShield, FiX } from 'react-icons/fi';
import { useAuth } from '@/context/AuthContext';
import { roleLabels } from '@/lib/format';
import DashboardSidebar from './DashboardSidebar';

export default function DashboardShell({ title, eyebrow, items, active, onSelect, onRefresh, refreshing = false, children }) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const currentItem = items.find((item) => item.id === active);

  const handleSelect = (id) => {
    onSelect(id);
    setMobileOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-secondary-50" dir="rtl">
      {/* Desktop Sidebar */}
      <aside className="hidden w-72 shrink-0 flex-col border-l border-secondary-200/80 bg-secondary-900 text-white lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="flex items-center gap-3 border-b border-white/10 px-6 py-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15">
            <img src="/brand/logo-mark.png" alt="TopDent" className="h-7 w-7 object-contain" />
          </div>
          <div className="min-w-0">
            <p className="text-lg font-black tracking-tight text-white">TopDent</p>
            <p className="flex items-center gap-1 text-[11px] font-bold text-primary-300">
              <FiShield className="text-xs" />
              لوحة تحكم الإدارة
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4">
          <DashboardSidebar items={items} active={active} onSelect={handleSelect} dark />
        </div>

        <div className="border-t border-white/10 p-4">
          <div className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10">
            <p className="truncate text-sm font-black text-white">{user?.fullName || user?.full_name || user?.email}</p>
            <p className="mt-0.5 truncate text-xs text-secondary-400">
              {user?.isPlatformOwner ? 'مالك المنصة' : roleLabels[user?.role] || 'مدير المنصة'}
            </p>
            <button
              type="button"
              onClick={logout}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-red-500/15 px-3 py-2 text-xs font-bold text-red-300 transition hover:bg-red-500/25 hover:text-white"
            >
              <FiLogOut />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-secondary-900/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-secondary-900 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <img src="/brand/logo-mark.png" alt="TopDent" className="h-8 w-8 rounded-xl bg-white/10 p-1 object-contain" />
                <div>
                  <p className="font-black text-white">TopDent Admin</p>
                  <p className="text-[11px] text-primary-300">بوابة الإدارة</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl p-2 text-secondary-300 hover:bg-white/10 hover:text-white"
                aria-label="إغلاق القائمة"
              >
                <FiX className="text-xl" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              <DashboardSidebar items={items} active={active} onSelect={handleSelect} dark />
            </div>
            <div className="border-t border-white/10 p-4">
              <button
                type="button"
                onClick={logout}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-500/20 px-4 py-2.5 text-sm font-bold text-red-200 hover:bg-red-500/30"
              >
                <FiLogOut />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-secondary-200/80 bg-white/90 px-4 py-3.5 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-xl border border-secondary-200 p-2.5 text-secondary-700 hover:bg-secondary-100 lg:hidden"
                aria-label="فتح القائمة"
              >
                <FiMenu className="text-lg" />
              </button>
              <div>
                <p className="text-xs font-bold text-primary-600">{eyebrow}</p>
                <h1 className="text-lg font-black text-secondary-900 sm:text-xl">
                  {currentItem?.label || title}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={refreshing}
                  className="inline-flex items-center gap-2 rounded-xl border border-secondary-200 bg-white px-3.5 py-2 text-xs font-bold text-secondary-700 shadow-sm transition hover:bg-secondary-50 disabled:opacity-60"
                >
                  <FiRefreshCw className={refreshing ? 'animate-spin text-primary-600' : 'text-primary-600'} />
                  <span className="hidden sm:inline">تحديث البيانات</span>
                </button>
              )}
              <div className="hidden items-center gap-2 rounded-xl bg-secondary-100 px-3 py-2 text-xs font-bold text-secondary-700 sm:flex">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>{user?.fullName || user?.email}</span>
              </div>
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="animate-fade-in">{children}</div>
        </div>
      </div>
    </div>
  );
}
