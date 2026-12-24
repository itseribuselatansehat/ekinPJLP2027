import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'SIKENDI PJLP – Puskesmas Kepulauan Seribu Selatan',
    short_name: 'SIKENDI PJLP',
    description:
      'Sistem Informasi Kinerja Harian Digital PJLP Keamanan dan Kebersihan Puskesmas Kepulauan Seribu Selatan. Satu Aktivitas, Satu Catatan, Satu Bukti Kinerja.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0F1E3D',
    theme_color: '#0F1E3D',
    lang: 'id',
    categories: ['government', 'productivity', 'medical'],
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Kalender & Jurnal Harian',
        short_name: 'Jurnal',
        description: 'Buka kalender catatan aktivitas harian PJLP',
        url: '/?tab=kalender',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Laporan & SPJ',
        short_name: 'Laporan',
        description: 'Buka rekap laporan dan cetak SPJ resmi',
        url: '/?tab=laporan',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}
