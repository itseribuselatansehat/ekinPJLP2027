'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  LogIn,
  Eye,
  EyeOff,
  AlertCircle,
  Database,
  KeyRound,
  Building2,
  ArrowUpRight,
  ShieldCheck,
  FileSpreadsheet,
  Users,
} from 'lucide-react';
import { useApp } from './AppContext';
import { DatasetMode } from '@/lib/types';
import { PWAInstallButton } from './PWAControls';

const DEMO_ACCOUNTS = [
  {
    roleLabel: 'Admin Kepegawaian',
    name: 'Hj. Siti Rahmawati, S.K.M.',
    username: 'admin',
    pass: 'admin123',
  },
  {
    roleLabel: 'PIC Koordinator',
    name: 'Budi Santoso, S.Kep.',
    username: 'pic.induk',
    pass: 'pic123',
  },
  {
    roleLabel: 'Kapustu Pembantu',
    name: 'Ns. Ratna Sari (P. Lancang)',
    username: 'kapustu.lancang',
    pass: 'kapustu123',
  },
  {
    roleLabel: 'PJLP Keamanan',
    name: 'Ahmad Fauzi',
    username: 'jaga.ahmad',
    pass: 'pjlp123',
  },
  {
    roleLabel: 'PJLP Kebersihan',
    name: 'Sri Wahyuni',
    username: 'bersih.sri',
    pass: 'pjlp123',
  },
];

export default function LoginView() {
  const { login, activeMode, setActiveMode } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleModeChange = (mode: DatasetMode) => {
    setActiveMode(mode);
    setError(null);
    setUsername('');
    setPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Mohon masukkan username dan kata sandi.');
      return;
    }
    setSubmitting(true);
    const res = await login(activeMode, username, password);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Gagal masuk ke sistem.');
    }
  };

  const fillDemo = (u: string, p: string) => {
    setActiveMode('demo');
    setUsername(u);
    setPassword(p);
    setError(null);
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#081326]">
      {/* Full-Screen Background: Gedung Puskesmas Kecamatan Kepulauan Seribu Selatan */}
      <Image
        src="/assets/aistudio/slider_fe9bc2a4.png"
        alt="Gedung Puskesmas Kecamatan Kepulauan Seribu Selatan"
        fill
        priority
        referrerPolicy="no-referrer"
        className="object-cover object-center"
      />
      {/* Layered Architectural Vignette & Depth Overlay */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#071224]/85 via-[#0B1C38]/55 to-[#071224]/88" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#061020]/95 via-transparent to-[#061020]/45" />
      <div className="absolute -bottom-40 -left-24 w-[520px] h-[520px] rounded-full bg-[#0D9488]/20 blur-3xl pointer-events-none" />

      {/* Main Content Container */}
      <div className="relative z-10 min-h-screen max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 py-6 lg:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Showcase Column — Lets the Puskesmas Building Shine */}
        <div className="lg:col-span-7 flex flex-col justify-between lg:min-h-[640px] text-white space-y-6">
          {/* Top Brand Identity */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 bg-[#081428]/55 backdrop-blur-md border border-white/15 px-4 py-2.5 rounded-2xl shadow-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icon.svg"
                alt="Logo SIKENDI PJLP"
                className="w-10 h-10 rounded-xl shadow-md shrink-0"
              />
              <div>
                <p className="text-sm sm:text-base font-bold tracking-tight text-white">
                  SIKENDI PJLP
                </p>
                <p className="text-[11px] sm:text-xs text-[#5EEAD4] font-medium">
                  Puskesmas Kepulauan Seribu Selatan
                </p>
              </div>
            </div>
          </div>

          {/* Center Window Showcase Framing the Building Facade on Mobile */}
          <div className="lg:hidden relative h-44 sm:h-56 w-full rounded-2xl overflow-hidden border border-white/25 shadow-2xl">
            <Image
              src="/assets/aistudio/slider_fe9bc2a4.png"
              alt="Puskesmas Kecamatan Kepulauan Seribu Selatan"
              fill
              referrerPolicy="no-referrer"
              className="object-cover object-center"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#071224]/90 via-[#071224]/45 to-transparent p-4">
              <p className="text-[11px] font-semibold text-[#5EEAD4]">
                Dinas Kesehatan Provinsi DKI Jakarta
              </p>
              <p className="text-sm font-bold text-white leading-snug">
                Puskesmas Kecamatan Kepulauan Seribu Selatan
              </p>
            </div>
          </div>

          {/* Bottom Institutional Title & Proof Strip */}
          <div className="hidden lg:block max-w-2xl space-y-6">
            <div className="space-y-4 bg-[#081428]/60 backdrop-blur-md border border-white/15 rounded-3xl p-7 shadow-2xl">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#5EEAD4] tracking-wide">
                  Puskesmas Kepulauan Seribu Selatan
                </p>
                <h1 className="text-3xl xl:text-[38px] font-bold tracking-tight leading-[1.15] text-balance text-white">
                  SIKENDI PJLP
                </h1>
                <p className="text-sm sm:text-base font-semibold text-[#99F6E4] italic">
                  &ldquo;Satu Aktivitas, Satu Catatan, Satu Bukti Kinerja.&rdquo;
                </p>
                <p className="text-xs sm:text-sm text-slate-200/95 leading-relaxed pt-1">
                  Pencatatan aktivitas harian, monitoring, validasi, dan rekapitulasi kinerja
                  Petugas PJLP Keamanan dan Kebersihan yang modern, transparan, dan akuntabel.
                </p>
              </div>

              {/* Filosofi SIKENDI PJLP */}
              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/15 text-xs">
                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#0D9488]/25 text-[#5EEAD4] flex items-center justify-center shrink-0 mt-0.5">
                    <Database className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <p className="font-bold text-white">Sistem Informasi</p>
                    <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                      Administrasi berbasis digital dan terintegrasi.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#0D9488]/25 text-[#5EEAD4] flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <p className="font-bold text-white">Kinerja Harian</p>
                    <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                      Setiap pekerjaan didokumentasikan setiap hari.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#0D9488]/25 text-[#5EEAD4] flex items-center justify-center shrink-0 mt-0.5">
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <p className="font-bold text-white">Digital</p>
                    <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                      Pencatatan modern, transparan, dan akuntabel.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#0D9488]/25 text-[#5EEAD4] flex items-center justify-center shrink-0 mt-0.5">
                    <Users className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <p className="font-bold text-white">PJLP</p>
                    <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                      Pengelolaan kinerja keamanan dan kebersihan.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Executive Frosted-Glass Login Card */}
        <div className="lg:col-span-5 flex justify-center lg:justify-end">
          <div className="w-full max-w-md bg-white/95 backdrop-blur-xl rounded-3xl shadow-[0_24px_60px_-15px_rgba(7,18,36,0.55)] border border-white/70 p-6 sm:p-8">
            <div className="mb-5">
              <h2 className="text-xl sm:text-2xl font-bold text-[#0F1E3D] tracking-tight">
                Masuk ke SIKENDI PJLP
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Gunakan akun Admin, PIC, Kapustu Pembantu, atau Pegawai PJLP.
              </p>
            </div>

            {/* Dataset Mode Switcher */}
            <div className="mb-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Ruang Data Aplikasi
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => handleModeChange('demo')}
                  className={`h-9 px-3 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    activeMode === 'demo'
                      ? 'bg-white text-[#0F1E3D] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Database className="w-3.5 h-3.5 text-[#0D9488]" />
                  <span>Data Demonstrasi</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('operational')}
                  className={`h-9 px-3 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    activeMode === 'operational'
                      ? 'bg-white text-[#0F1E3D] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5 text-[#0F1E3D]" />
                  <span>Data Operasional</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                {activeMode === 'demo'
                  ? 'Ruang uji coba lengkap (Admin, PIC, Kapustu & PJLP). Terpisah dari data operasional.'
                  : 'Ruang kerja resmi Puskesmas. Login awal Admin: admin.op / Admin#2026.'}
              </p>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label
                  htmlFor="username"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Username
                </label>
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={
                    activeMode === 'demo' ? 'contoh: admin / kapustu.lancang' : 'contoh: admin.op'
                  }
                  className="w-full h-10 px-3.5 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488] transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Kata Sandi
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full h-10 pl-3.5 pr-11 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Tampilkan atau sembunyikan kata sandi"
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 px-4 bg-[#0F1E3D] hover:bg-[#172B54] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-semibold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{submitting ? 'Memverifikasi...' : 'Masuk ke SIKENDI PJLP'}</span>
              </button>
            </form>

            {/* In-App PWA Install Prompt */}
            <div className="mt-3.5">
              <PWAInstallButton variant="light" />
            </div>

            {/* Demo Account Quick Select (5 accounts covering all 4 roles) */}
            {activeMode === 'demo' && (
              <div className="mt-5 pt-4 border-t border-slate-200/80">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-2.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#0D9488]" />
                  <span>Akun Uji Coba Cepat (Klik untuk mengisi)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.username}
                      type="button"
                      onClick={() => fillDemo(acc.username, acc.pass)}
                      className="group text-left p-2.5 rounded-xl border border-slate-200 bg-white/80 hover:border-[#0D9488] hover:bg-[#F0FDFA]/60 transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-[11px] font-bold text-[#0F1E3D]">{acc.roleLabel}</p>
                        <ArrowUpRight className="w-3 h-3 text-slate-400 group-hover:text-[#0D9488] transition-colors shrink-0" />
                      </div>
                      <p className="text-[11px] text-slate-600 truncate mt-0.5">{acc.name}</p>
                      <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                        {acc.username} / {acc.pass}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeMode === 'operational' && (
              <div className="mt-5 pt-4 border-t border-slate-200/80">
                <p className="text-xs font-semibold text-[#0F1E3D] mb-1">
                  Kredensial Awal Mode Operasional
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Admin Kepegawaian default:{' '}
                  <span className="font-mono font-semibold text-slate-900">admin.op</span> · Sandi:{' '}
                  <span className="font-mono font-semibold text-slate-900">Admin#2026</span>. Setelah
                  masuk, silakan kelola akun Admin, PIC, Kapustu Pembantu, dan Pegawai PJLP di menu
                  Pengelolaan Akun.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
