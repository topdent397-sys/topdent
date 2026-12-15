'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { FiArrowLeft, FiEye, FiEyeOff, FiLock, FiMail, FiShield } from 'react-icons/fi';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { apiError } from '@/lib/format';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isAdminUser(user) {
  if (!user) return false;
  const roles = Array.isArray(user.roles) ? user.roles : [];
  return Boolean(
    user.isPlatformOwner ||
    user.hasGlobalScope ||
    roles.some((r) => ['platform_owner', 'platform_admin', 'legacy_platform_operator'].includes(r)) ||
    ['admin', 'manager'].includes(user.role)
  );
}

export default function AuthForm() {
  const router = useRouter();
  const search = useSearchParams();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(normalizedEmail)) {
      setError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    setLoading(true);
    try {
      const response = await api.post('/auth/login', { email: normalizedEmail, password });
      if (!response.token) {
        setError('تعذر إتمام تسجيل الدخول.');
        return;
      }
      if (!isAdminUser(response.user)) {
        setError('هذه البوابة مخصصة لإدارة منصة TopDent فقط. للزبائن والشركات والسائقين يرجى استخدام تطبيق الموبايل.');
        return;
      }
      login(response.user, response.token);
      toast.success('مرحباً بك في لوحة تحكم TopDent');
      router.push(search?.get('next') || '/dashboard');
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-secondary-900 via-primary-950 to-secondary-900 px-4 py-12">
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-primary-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-sky-500/15 blur-3xl" />

      <div className="animate-fade-in relative w-full max-w-md rounded-3xl border border-white/15 bg-white/95 p-8 shadow-2xl backdrop-blur sm:p-10">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50 shadow-sm ring-1 ring-primary-100">
            <img src="/brand/logo-mark.png" alt="TopDent" className="h-11 w-11 object-contain" />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-black text-primary-700">
            <FiShield className="text-sm" />
            بوابة الإدارة الخاصة
          </span>
          <h1 className="mt-3 text-2xl font-black text-secondary-900 sm:text-3xl">لوحة تحكم TopDent</h1>
          <p className="mt-2 text-sm leading-6 text-secondary-500">
            تسجيل الدخول مخصص لمديري ومشرفي المنصة فقط.
          </p>
        </div>

        {error && (
          <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium leading-6 text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={submit} className="space-y-5">
          <label className="block text-sm font-bold text-secondary-800">
            <span className="mb-1.5 flex items-center gap-1.5">
              <FiMail className="text-primary-600" />
              البريد الإلكتروني الإداري
            </span>
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              placeholder="admin@topdent.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-base bg-secondary-50/70 focus:bg-white"
            />
          </label>

          <label className="block text-sm font-bold text-secondary-800">
            <span className="mb-1.5 flex items-center gap-1.5">
              <FiLock className="text-primary-600" />
              كلمة المرور
            </span>
            <span className="relative block">
              <input
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-base bg-secondary-50/70 pl-11 focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute left-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-secondary-500 transition hover:bg-secondary-100"
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              >
                {showPassword ? <FiEyeOff /> : <FiEye />}
              </button>
            </span>
          </label>

          <div className="flex items-center justify-between text-xs">
            <span className="text-secondary-400">الوصول مراقب ومسجّل في سجل النشاط</span>
            <Link href="/auth/forgot-password" className="font-bold text-primary-700 hover:underline">
              نسيت كلمة المرور؟
            </Link>
          </div>

          <button
            disabled={loading}
            className="btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-base shadow-lg shadow-primary-600/25 disabled:cursor-wait disabled:opacity-60"
          >
            <span>{loading ? 'جارٍ التحقق من الصلاحيات...' : 'دخول إلى لوحة الإدارة'}</span>
            {!loading && <FiArrowLeft />}
          </button>
        </form>

        <div className="mt-7 rounded-xl border border-secondary-100 bg-secondary-50 p-3.5 text-center text-xs leading-6 text-secondary-500">
          تطبيق الموبايل مخصص للزبائن والشركات والسائقين — هذا الموقع مخصص للإدارة فقط.
        </div>
      </div>
    </div>
  );
}
