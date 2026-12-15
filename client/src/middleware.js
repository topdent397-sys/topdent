import { NextResponse } from 'next/server';

const ALLOWED_PREFIXES = [
  '/auth/login',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/dashboard',
  '/profile',
  '/notifications',
  '/brand',
  '/_next',
  '/api',
  '/favicon.ico',
  '/robots.txt',
  '/placeholder.svg',
];

export function middleware(request) {
  const { pathname } = request.nextUrl;
  if (pathname === '/') return NextResponse.next();
  if (ALLOWED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return NextResponse.next();
  }
  const url = request.nextUrl.clone();
  url.pathname = '/';
  url.search = '';
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|robots.txt|brand/|placeholder.svg).*)'],
};
