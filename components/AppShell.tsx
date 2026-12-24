'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard,
  CalendarDays,
  ClipboardCheck,
  Award,
  FileBarChart2,
  Database,
  LogOut,
  Menu,
  X,
  Plus,
  CheckCircle2,
  AlertCircle,
  Info,
  Wifi,
  WifiOff,
  UserCircle,
} from 'lucide-react';
import { useApp } from './AppContext';
import { useOnlineStatus } from '@/hooks/use-pwa';
import { OfflineIndicator, PWAInstallButton } from './PWAControls';
import LoginView from './LoginView';
import AdminDashboard from './AdminDashboard';
import PetugasDashboard from './PetugasDashboard';
import PicDashboard from './PicDashboard';
import CalendarModule from './CalendarModule';
import ValidationModule from './ValidationModule';
import PerformanceModule from './PerformanceModule';
import ReportsModule from './ReportsModule';
import MasterDataModule from './MasterDataModule';
import ProfileModule from './ProfileModule';
import ActivityFormModal from './ActivityFormModal';
import { getJakartaTodayDate } from '@/lib/time';

interface NavItem {
  id: string;
  label: string;
  shortLabel: string;
  Icon: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
}

function getInitialTabFromUrl(): string {
  if (typeof window === 'undefined') return 'dashboard';
  const param = new URLSearchParams(window.location.search).get('tab');
  if (
    param &&
    ['dashboard', 'kalender', 'validasi', 'penilaian', 'laporan', 'master', 'profil'].includes(param)
  ) {
    return param;
  }
  return 'dashboard';
}

function getInitials(name: string): string {
  return name
    .replace(/^(Hj\.|H\.|dr\.)\s*/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export default function AppShell() {
  const { session, store, activeMode, initializing, logout, toasts, dismissToast } = useApp();
  const isOnline = useOnlineStatus();

  const [activeTab, setActiveTab] = useState<string>(getInitialTabFromUrl);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  // Activity Modal State
  const [activityModalOpen, setActivityModalOpen] = useState<boolean>(false);
  const [modalInitialDate, setModalInitialDate] = useState<string>(getJakartaTodayDate());
  const [modalEditLogId, setModalEditLogId] = useState<string | null>(null);
  const [modalDefaultEmpId, setModalDefaultEmpId] = useState<string | undefined>(undefined);

  const pendingValidationCount = useMemo(() => {
    if (!store || !session) return 0;
    const pending = store.activity_logs.filter(
      (l) => l.status === 'pending_validation' || l.status === 'submitted'
    );
    if (session.role === 'pic' || session.role === 'kapustu') {
      const kapustuEmp = store.employees.find((e) => e.id === session.employeeId);
      return pending.filter((l) => {
        if (session.role === 'pic') return l.picId === session.employeeId;
        if (l.kapustuId === session.employeeId || l.picId === session.employeeId) return true;
        return Boolean(kapustuEmp?.locationId && l.locationId === kapustuEmp.locationId);
      }).length;
    }
    return pending.length;
  }, [store, session]);

  const navItems: NavItem[] = useMemo(() => {
    if (!session) return [];
    if (session.role === 'admin') {
      return [
        { id: 'dashboard', label: 'Dashboard Monitoring', shortLabel: 'Beranda', Icon: LayoutDashboard },
        { id: 'kalender', label: 'Kalender Aktivitas', shortLabel: 'Kalender', Icon: CalendarDays },
        {
          id: 'validasi',
          label: 'Validasi Aktivitas',
          shortLabel: 'Validasi',
          Icon: ClipboardCheck,
          badgeCount: pendingValidationCount,
        },
        { id: 'penilaian', label: 'Penilaian Pegawai', shortLabel: 'Penilaian', Icon: Award },
        { id: 'laporan', label: 'Laporan & SPJ', shortLabel: 'Laporan', Icon: FileBarChart2 },
        { id: 'master', label: 'Akun, Master & Sheets', shortLabel: 'Master', Icon: Database },
        { id: 'profil', label: 'Profil Pegawai', shortLabel: 'Profil', Icon: UserCircle },
      ];
    }
    if (session.role === 'pic' || session.role === 'kapustu') {
      return [
        {
          id: 'dashboard',
          label: session.role === 'kapustu' ? 'Dashboard Kapustu' : 'Dashboard PIC',
          shortLabel: 'Beranda',
          Icon: LayoutDashboard,
        },
        {
          id: 'validasi',
          label: 'Validasi Aktivitas',
          shortLabel: 'Validasi',
          Icon: ClipboardCheck,
          badgeCount: pendingValidationCount,
        },
        { id: 'penilaian', label: 'Penilaian Pegawai PJLP', shortLabel: 'Nilai', Icon: Award },
        { id: 'kalender', label: 'Kalender Petugas', shortLabel: 'Kalender', Icon: CalendarDays },
        { id: 'laporan', label: 'Laporan & Rekap', shortLabel: 'Laporan', Icon: FileBarChart2 },
        { id: 'profil', label: 'Profil Pegawai', shortLabel: 'Profil', Icon: UserCircle },
      ];
    }
    return [
      { id: 'dashboard', label: 'Dashboard Pribadi', shortLabel: 'Beranda', Icon: LayoutDashboard },
      { id: 'kalender', label: 'Kalender & Jurnal', shortLabel: 'Kalender', Icon: CalendarDays },
      { id: 'penilaian', label: 'Nilai Kinerja Saya', shortLabel: 'Nilai', Icon: Award },
      { id: 'laporan', label: 'Laporan Pribadi', shortLabel: 'Laporan', Icon: FileBarChart2 },
      { id: 'profil', label: 'Profil Pegawai', shortLabel: 'Profil', Icon: UserCircle },
    ];
  }, [session, pendingValidationCount]);

  if (initializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0F1E3D] text-white">
        <div className="text-center space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icon.svg"
            alt="SIKENDI PJLP"
            className="w-14 h-14 mx-auto rounded-2xl shadow-lg"
          />
          <div>
            <p className="text-sm font-bold tracking-tight">SIKENDI PJLP</p>
            <p className="text-xs text-slate-300 mt-0.5">
              Satu Aktivitas, Satu Catatan, Satu Bukti Kinerja.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!session || !store) {
    return (
      <>
        <LoginView />
        <OfflineIndicator />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const effectiveTab = navItems.some((n) => n.id === activeTab) ? activeTab : 'dashboard';
  const currentNavLabel = navItems.find((n) => n.id === effectiveTab)?.label || 'Dashboard';
  const currentEmployee = store.employees.find((e) => e.id === session.employeeId);
  // Bottom tab bar shows up to 5 ergonomic destinations on mobile
  const mobileBottomTabs = navItems.slice(0, 5);

  const openNewActivity = (date?: string, employeeId?: string) => {
    setModalEditLogId(null);
    setModalInitialDate(date || getJakartaTodayDate());
    setModalDefaultEmpId(employeeId);
    setActivityModalOpen(true);
  };

  const openEditActivity = (logId: string) => {
    setModalEditLogId(logId);
    setActivityModalOpen(true);
  };

  const roleDisplayName =
    session.role === 'admin'
      ? 'Admin Kepegawaian'
      : session.role === 'pic'
        ? 'PIC / Koordinator'
        : session.role === 'kapustu'
          ? 'Kapustu Pembantu'
          : 'Petugas PJLP';

  const handleSelectNav = (id: string) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F4F7FA]">
      {/* Desktop Left Sidebar (Executive Deep Navy Rail) */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-[264px] lg:fixed lg:inset-y-0 bg-gradient-to-b from-[#0B1730] via-[#0F1E3D] to-[#0B1730] text-white border-r border-white/10 z-30">
        {/* Brand Wordmark */}
        <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10 shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icon.svg"
            alt="Logo SIKENDI PJLP"
            className="w-9 h-9 rounded-xl shadow-sm shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-white truncate">
              SIKENDI PJLP
            </p>
            <p className="text-[11px] text-slate-300/90 truncate">PKM Kep. Seribu Selatan</p>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Navigasi utama">
          <p className="px-3 pb-2 text-[11px] font-medium text-slate-400">Menu Utama</p>
          {navItems.map((item) => {
            const active = effectiveTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 cursor-pointer ${
                  active
                    ? 'bg-[#0D9488] text-white shadow-[0_4px_14px_-4px_rgba(13,148,136,0.65)]'
                    : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <item.Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                  <span
                    className={`font-mono text-[11px] font-bold ${
                      active ? 'text-white' : 'text-amber-300'
                    }`}
                  >
                    {item.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Bottom: PWA Install + Account Card */}
        <div className="p-3.5 border-t border-white/10 space-y-3 shrink-0">
          <PWAInstallButton variant="sidebar" />

          <div className="p-3 rounded-xl bg-white/[0.06] border border-white/10 space-y-3">
            <button
              type="button"
              onClick={() => handleSelectNav('profil')}
              className="w-full flex items-center gap-2.5 text-left rounded-lg hover:bg-white/5 p-1 -m-1 transition-colors cursor-pointer"
              title="Buka Profil Pegawai"
            >
              <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#0D9488]/25 border border-[#5EEAD4]/30 text-[#5EEAD4] flex items-center justify-center text-xs font-bold shrink-0">
                {currentEmployee?.photoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={currentEmployee.photoDataUrl}
                    alt={session.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  getInitials(session.fullName)
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">{session.fullName}</p>
                <p className="text-[11px] text-slate-300 truncate">
                  {roleDisplayName} · {activeMode === 'demo' ? 'Demo' : 'Operasional'}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full h-9 px-3 bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer (for Secondary Actions, Master Data & Logout) */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-50 lg:hidden bg-slate-900/60 backdrop-blur-[2px]"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-76 max-w-[84vw] h-full bg-gradient-to-b from-[#0B1730] to-[#0F1E3D] text-white flex flex-col justify-between shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icon.svg" alt="SIKENDI PJLP" className="w-8 h-8 rounded-lg" />
                  <div>
                    <span className="text-sm font-bold block leading-tight">SIKENDI PJLP</span>
                    <span className="text-[10px] text-slate-300">PKM Kep. Seribu Selatan</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup menu"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-300 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="p-3 space-y-1">
                {navItems.map((item) => {
                  const active = effectiveTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                        active
                          ? 'bg-[#0D9488] text-white'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <item.Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </span>
                      {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                        <span className="font-mono text-xs text-amber-300 font-bold">
                          {item.badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="p-4 border-t border-white/10 space-y-3 pb-safe">
              <PWAInstallButton variant="sidebar" />
              <div className="text-xs px-1">
                <p className="font-semibold text-white">{session.fullName}</p>
                <p className="text-[11px] text-slate-300">
                  {roleDisplayName} · {activeMode === 'demo' ? 'Mode Demo' : 'Operasional'}
                </p>
              </div>
              <button
                type="button"
                onClick={logout}
                className="w-full h-11 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Right Main Content Column */}
      <div className="flex-1 flex flex-col lg:pl-[264px] min-w-0">
        {/* Compact Frosted-Glass Top Bar */}
        <header className="no-print sticky top-0 z-20 h-14 lg:h-16 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 pt-safe">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka navigasi"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center text-slate-700 hover:text-[#0F1E3D] rounded-xl hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap font-medium">
                SIKENDI PJLP
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-bold text-[#0F1E3D] truncate">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap">
              {isOnline ? (
                <Wifi className="w-3.5 h-3.5 text-[#0D9488]" aria-label="Online" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-600" aria-label="Offline" />
              )}
              <span>{activeMode === 'demo' ? 'Ruang Demonstrasi' : 'Ruang Operasional'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">WIB</span>
            </div>

            <div className="hidden sm:block lg:hidden">
              <PWAInstallButton variant="compact" />
            </div>

            {session.role === 'petugas' && (
              <button
                type="button"
                onClick={() => openNewActivity(getJakartaTodayDate())}
                className="h-9 sm:h-10 px-3.5 bg-[#0D9488] hover:bg-[#0F766E] active:scale-[0.98] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Aktivitas</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleSelectNav('profil')}
              title="Profil Pegawai"
              aria-label="Buka Profil Pegawai"
              className="w-9 h-9 rounded-xl overflow-hidden bg-[#0F1E3D] text-[#5EEAD4] border border-slate-200 flex items-center justify-center text-xs font-bold shrink-0 hover:ring-2 hover:ring-[#0D9488]/40 transition-all cursor-pointer"
            >
              {currentEmployee?.photoDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={currentEmployee.photoDataUrl}
                  alt={session.fullName}
                  className="w-full h-full object-cover"
                />
              ) : (
                getInitials(session.fullName)
              )}
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas (extra bottom clearance on mobile for fixed PWA tab bar) */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-[1440px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={effectiveTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {effectiveTab === 'dashboard' && session.role === 'admin' && (
                <AdminDashboard onNavigate={setActiveTab} />
              )}
              {effectiveTab === 'dashboard' && session.role === 'petugas' && (
                <PetugasDashboard
                  onOpenNewActivity={openNewActivity}
                  onEditActivity={openEditActivity}
                  onNavigate={setActiveTab}
                />
              )}
              {effectiveTab === 'dashboard' &&
                (session.role === 'pic' || session.role === 'kapustu') && (
                  <PicDashboard onNavigate={setActiveTab} />
                )}
              {effectiveTab === 'kalender' && (
                <CalendarModule
                  onOpenNewActivity={openNewActivity}
                  onEditActivity={openEditActivity}
                />
              )}
              {effectiveTab === 'validasi' &&
                (session.role === 'pic' ||
                  session.role === 'kapustu' ||
                  session.role === 'admin') && <ValidationModule />}
              {effectiveTab === 'penilaian' && <PerformanceModule />}
              {effectiveTab === 'laporan' && <ReportsModule />}
              {effectiveTab === 'master' && session.role === 'admin' && <MasterDataModule />}
              {effectiveTab === 'profil' && <ProfileModule />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile PWA Bottom Tab Bar (Ergonomic Thumb Zone) */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90 pb-safe"
      >
        <div
          className="grid items-center h-14 px-1"
          style={{ gridTemplateColumns: `repeat(${mobileBottomTabs.length}, minmax(0, 1fr))` }}
        >
          {mobileBottomTabs.map((item) => {
            const active = effectiveTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors cursor-pointer ${
                  active ? 'text-[#0D9488]' : 'text-slate-500 hover:text-[#0F1E3D]'
                }`}
              >
                <div className="relative">
                  <item.Icon className="w-5 h-5" />
                  {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 text-[10px] font-mono font-bold text-amber-700 bg-amber-100 px-1 rounded">
                      {item.badgeCount}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-semibold tracking-tight leading-none truncate max-w-[64px]">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Shared Activity Creation / Edit Modal */}
      <ActivityFormModal
        open={activityModalOpen}
        initialDate={modalInitialDate}
        editLogId={modalEditLogId}
        defaultEmployeeId={modalDefaultEmpId}
        onClose={() => setActivityModalOpen(false)}
      />

      <OfflineIndicator />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: Array<{ id: string; type: 'success' | 'error' | 'info'; message: string }>;
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="no-print fixed bottom-20 lg:bottom-5 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`p-3.5 rounded-xl border shadow-xl text-xs flex items-start justify-between gap-2.5 bg-white ${
            t.type === 'success'
              ? 'border-[#0D9488]/60 text-slate-900'
              : t.type === 'error'
                ? 'border-red-300 text-red-900'
                : 'border-slate-300 text-slate-800'
          }`}
        >
          <div className="flex items-start gap-2">
            {t.type === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
            )}
            {t.type === 'error' && (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            )}
            {t.type === 'info' && <Info className="w-4 h-4 text-[#0F1E3D] shrink-0 mt-0.5" />}
            <span>{t.message}</span>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Tutup notifikasi"
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
