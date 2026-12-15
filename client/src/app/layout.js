import '@/styles/globals.css';
import AppProviders from '@/components/AppProviders';
import { Toaster } from 'react-hot-toast';

export const metadata = {
  title: 'TopDent Admin | لوحة تحكم إدارة المنصة',
  description: 'بوابة الإدارة الخاصة بمنصة TopDent — مخصصة لمديري المنصة فقط.',
  robots: 'noindex, nofollow',
  icons: { icon: '/brand/favicon.png', apple: '/brand/logo-mark.png' }
};

export const viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen bg-secondary-50 text-secondary-900 antialiased">
        <AppProviders>
          <main className="min-h-screen">{children}</main>
          <Toaster
            position="top-center"
            toastOptions={{
              duration: 3500,
              style: {
                borderRadius: '14px',
                background: '#0f172a',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '14px',
                padding: '12px 18px',
              },
            }}
          />
        </AppProviders>
      </body>
    </html>
  );
}
