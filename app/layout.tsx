import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { PWARegister } from '@/components/PWAControls';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#0F1E3D',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'SIKENDI PJLP – Puskesmas Kepulauan Seribu Selatan',
  description:
    'Sistem Informasi Kinerja Harian Digital PJLP Keamanan dan Kebersihan Puskesmas Kepulauan Seribu Selatan. Satu Aktivitas, Satu Catatan, Satu Bukti Kinerja.',
  applicationName: 'SIKENDI PJLP',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'SIKENDI PJLP',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'SIKENDI PJLP – Puskesmas Kepulauan Seribu Selatan',
    description:
      'Sistem Informasi Kinerja Harian Digital PJLP Keamanan dan Kebersihan Puskesmas Kepulauan Seribu Selatan. Satu Aktivitas, Satu Catatan, Satu Bukti Kinerja.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SIKENDI PJLP – Puskesmas Kepulauan Seribu Selatan',
    description:
      'Sistem Informasi Kinerja Harian Digital PJLP Keamanan dan Kebersihan Puskesmas Kepulauan Seribu Selatan. Satu Aktivitas, Satu Catatan, Satu Bukti Kinerja.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}>
      <body
        suppressHydrationWarning
        className="font-sans bg-[#F4F7FA] text-[#0F172A] antialiased selection:bg-[#0D9488]/20 selection:text-[#0F1E3D]"
      >
        <PWARegister />
        {children}
      </body>
    </html>
  );
}
