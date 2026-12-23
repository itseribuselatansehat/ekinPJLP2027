'use client';

import React, { useEffect, useState } from 'react';
import {
  Download,
  Smartphone,
  WifiOff,
  Share,
  PlusSquare,
  X,
  CheckCircle2,
  MoreVertical,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '@/hooks/use-pwa';

/**
 * Registers /sw.js Service Worker for offline-first PWA readiness.
 */
export function PWARegister() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Ignore registration failure in restricted sandboxed iframes
    });
  }, []);

  return null;
}

/**
 * In-app PWA Install button & guided installer modal.
 * Automatically suppresses itself when already running in standalone mode.
 */
export function PWAInstallButton({
  variant = 'light',
}: {
  variant?: 'light' | 'sidebar' | 'compact';
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full p-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-left transition-colors cursor-pointer group"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#0D9488] flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">Instal Aplikasi (PWA)</p>
              <p className="text-[11px] text-slate-300 truncate">
                Akses cepat &amp; mode offline
              </p>
            </div>
            <Download className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0 group-hover:translate-y-0.5 transition-transform" />
          </div>
        </button>
      ) : variant === 'compact' ? (
        <button
          type="button"
          onClick={handleClick}
          className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#0F1E3D] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#0D9488]" />
          <span>Instal App</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[#0F1E3D] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Smartphone className="w-4 h-4 text-[#0D9488]" />
          <span>
            {isInstallable
              ? 'Instal SIKENDI PJLP di Perangkat'
              : 'Pasang di Layar Utama (PWA Offline)'}
          </span>
        </button>
      )}

      {/* Guided Install Modal (iOS Safari / Manual Browser Instructions) */}
      {guideOpen && (
        <div
          className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setGuideOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Panduan Instalasi Aplikasi PWA"
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#0F1E3D] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-5 h-5 text-[#5EEAD4]" />
                <div>
                  <h3 className="text-sm font-bold">Instal SIKENDI PJLP (PWA)</h3>
                  <p className="text-[11px] text-slate-300">
                    Berjalan seperti aplikasi asli &amp; mendukung kerja offline
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Tutup panduan"
                className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-700 leading-relaxed">
              {isIOS ? (
                <div className="space-y-3">
                  <p className="font-semibold text-[#0F1E3D]">
                    Langkah Pemasangan di iPhone / iPad (Safari):
                  </p>
                  <ol className="space-y-2.5">
                    <li className="flex items-start gap-2.5">
                      <Share className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                      <span>
                        1. Ketuk ikon <strong>Bagikan (Share)</strong> pada bilah navigasi Safari di
                        bagian bawah layar.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <PlusSquare className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                      <span>
                        2. Gulir ke bawah lalu pilih{' '}
                        <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                      <span>
                        3. Ketuk <strong>Tambah</strong>. Ikon <strong>SIKENDI PJLP</strong> akan
                        muncul di layar utama perangkat Anda.
                      </span>
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="font-semibold text-[#0F1E3D]">
                    Langkah Pemasangan di Android (Chrome) / Desktop (Chrome &amp; Edge):
                  </p>
                  <ol className="space-y-2.5">
                    <li className="flex items-start gap-2.5">
                      <MoreVertical className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                      <span>
                        1. Buka halaman aplikasi di tab penuh browser Chrome / Edge, lalu klik ikon{' '}
                        <strong>Instal</strong> pada bilah alamat atau buka menu titik tiga (⋮).
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Download className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                      <span>
                        2. Pilih <strong>Instal Aplikasi / Tambahkan ke Layar Utama</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                      <span>
                        3. Setelah terpasang, petugas lapangan dapat mencatat jurnal dan foto
                        meskipun koneksi sinyal pulau sedang tidak stabil.
                      </span>
                    </li>
                  </ol>
                </div>
              )}

              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="w-full h-10 bg-[#0F1E3D] hover:bg-[#172B54] text-white font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Non-intrusive connectivity banner rendered strictly when browser goes offline.
 */
export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Mode Offline — Jurnal &amp; foto tetap tersimpan aman di perangkat.</span>
    </div>
  );
}
