'use client';

import React, { useMemo } from 'react';
import {
  ClipboardCheck,
  Clock,
  CheckCircle2,
  Users,
  Award,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from './AppContext';
import { canSupervisorAccessEmployee } from '@/lib/db';
import { computeEmployeePerformance, getMonthDateRange } from '@/lib/scoring';
import {
  formatDuration,
  formatIndonesianDate,
  formatIndonesianMonth,
  getJakartaCurrentMonth,
  getJakartaTodayDate,
} from '@/lib/time';
import { ActivityStatusLabel, PredicateText, WorkerCategoryLabel } from './StatusText';

interface PicDashboardProps {
  onNavigate: (tab: string) => void;
}

export default function PicDashboard({ onNavigate }: PicDashboardProps) {
  const { store, session } = useApp();
  const today = getJakartaTodayDate();
  const currentMonth = getJakartaCurrentMonth();

  const myTeam = useMemo(() => {
    if (!store || !session) return [];
    return store.employees.filter(
      (e) =>
        e.isActive &&
        (e.category === 'keamanan' || e.category === 'kebersihan') &&
        canSupervisorAccessEmployee(store, session, e)
    );
  }, [store, session]);

  const myTeamLogs = useMemo(() => {
    if (!store || !session) return [];
    const teamIds = new Set(myTeam.map((e) => e.id));
    return store.activity_logs.filter((l) => teamIds.has(l.employeeId));
  }, [store, session, myTeam]);

  const teamScores = useMemo(() => {
    if (!store) return [];
    const { startDate, endDate } = getMonthDateRange(currentMonth);
    return myTeam.map((emp) =>
      computeEmployeePerformance({
        employee: emp,
        logs: store.activity_logs,
        schedules: store.work_schedules,
        weights: store.app_settings.weights,
        periodType: 'monthly',
        periodKey: currentMonth,
        startDate,
        endDate,
      })
    );
  }, [store, myTeam, currentMonth]);

  if (!store || !session) return null;

  const pendingLogs = myTeamLogs.filter(
    (l) => l.status === 'pending_validation' || l.status === 'submitted'
  );
  const approvedMonthLogs = myTeamLogs.filter(
    (l) => l.date.startsWith(currentMonth) && l.status === 'approved'
  );
  const revisionLogs = myTeamLogs.filter((l) => l.status === 'needs_revision');
  const rated = teamScores.filter((s) => s.validatedLogCount > 0);
  const avgTeamScore =
    rated.length > 0
      ? Math.round((rated.reduce((acc, s) => acc + s.finalScore, 0) / rated.length) * 10) / 10
      : 0;

  return (
    <div className="space-y-6">
      {/* Executive PIC / Kapustu Hero Card */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B1730] via-[#0F1E3D] to-[#152D57] text-white p-6 sm:p-7 shadow-md">
        <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-[#0D9488]/20 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#5EEAD4]">
              {session.role === 'kapustu' ? 'Kepala Pustu Pembantu (Kapustu)' : 'PIC / Koordinator PJLP'}{' '}
              · {formatIndonesianDate(today, true)}
            </p>
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight mt-1">
              {session.role === 'kapustu'
                ? 'Dashboard Kapustu: Validasi & Penilaian PJLP'
                : 'Dashboard Monitoring & Validasi Tim'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              {session.fullName} · Membina {myTeam.length} petugas PJLP aktif
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('validasi')}
              className="h-11 px-4 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shadow-sm cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>Validasi Aktivitas ({pendingLogs.length})</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('penilaian')}
              className="h-11 px-4 bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Award className="w-4 h-4 text-[#5EEAD4]" />
              <span>Nilai Pegawai PJLP</span>
            </button>
          </div>
        </div>
      </section>

      {/* KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span className="font-medium">Petugas Binaan</span>
            <div className="w-8 h-8 rounded-xl bg-[#0F1E3D]/[0.07] text-[#0F1E3D] flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#0F1E3D]">
            {myTeam.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1.5">
            {myTeam.filter((e) => e.category === 'keamanan').length} Keamanan ·{' '}
            {myTeam.filter((e) => e.category === 'kebersihan').length} Kebersihan
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span className="font-medium">Menunggu Validasi</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-amber-700">
            {pendingLogs.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1.5">Siap diperiksa &amp; dinilai</p>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span className="font-medium">Disetujui Bulan Ini</span>
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-[#0F766E] flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#0F766E]">
            {approvedMonthLogs.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1.5">
            {revisionLogs.length} menunggu perbaikan
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span className="font-medium">Rata-Rata Nilai Tim</span>
            <div className="w-8 h-8 rounded-xl bg-[#0D9488]/10 text-[#0D9488] flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#0F1E3D]">
            {avgTeamScore > 0 ? avgTeamScore.toFixed(1) : '-'}
          </p>
          <p className="text-[11px] text-slate-500 mt-1.5">{formatIndonesianMonth(currentMonth)}</p>
        </div>
      </section>

      {/* Pending Validation Preview */}
      {pendingLogs.length > 0 && (
        <section className="surface-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-3.5">
            <div>
              <h2 className="text-sm font-bold text-[#0F1E3D]">
                Antrean Jurnal Menunggu Validasi Anda
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Periksa bukti dokumentasi foto dan berikan penilaian kualitas pelaksanaan
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('validasi')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] cursor-pointer"
            >
              <span>Buka Semua</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {pendingLogs.slice(0, 5).map((log) => (
              <div
                key={log.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-slate-900">{log.employeeName}</span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <WorkerCategoryLabel category={log.workerCategory} />
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="font-mono text-slate-600">{log.date}</span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="font-mono text-slate-600">
                      {log.startTime}–{log.endTime} ({formatDuration(log.durationMinutes)})
                    </span>
                  </div>
                  <p className="text-xs text-slate-800 mt-1 font-semibold">{log.categoryName}</p>
                  <p className="text-xs text-slate-500 line-clamp-1">{log.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('validasi')}
                  className="h-9 px-3.5 text-xs font-semibold text-[#0F1E3D] border border-slate-300 hover:bg-slate-50 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Periksa &amp; Validasi
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Team Monitoring Table */}
      <section className="surface-card rounded-2xl p-5 sm:p-6">
        <h2 className="text-sm font-bold text-[#0F1E3D] mb-1">Monitoring Petugas PJLP Binaan</h2>
        <p className="text-xs text-slate-500 mb-4">
          Status pengisian jurnal hari ini ({today}) serta rekap penilaian bulanan
        </p>

        {myTeam.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            Belum ada petugas PJLP yang ditetapkan di bawah tanggung jawab Anda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">Nama Petugas</th>
                  <th className="py-2.5 px-3">Kategori</th>
                  <th className="py-2.5 px-3">Lokasi Tugas</th>
                  <th className="py-2.5 px-3">Jurnal Hari Ini</th>
                  <th className="py-2.5 px-3 text-right">Disetujui</th>
                  <th className="py-2.5 px-3 text-right">Nilai Bulanan</th>
                  <th className="py-2.5 pl-3">Predikat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {myTeam.map((emp) => {
                  const loc = store.locations.find((l) => l.id === emp.locationId);
                  const todayEmpLogs = myTeamLogs.filter(
                    (l) => l.employeeId === emp.id && l.date === today
                  );
                  const score = teamScores.find((s) => s.employeeId === emp.id);
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 pr-3">
                        <p className="font-semibold text-slate-900">{emp.fullName}</p>
                        <p className="text-[11px] font-mono text-slate-500">{emp.employeeCode}</p>
                      </td>
                      <td className="py-3.5 px-3">
                        <WorkerCategoryLabel category={emp.category} />
                      </td>
                      <td className="py-3.5 px-3 text-slate-700">{loc?.name || '-'}</td>
                      <td className="py-3.5 px-3">
                        {todayEmpLogs.length > 0 ? (
                          <ActivityStatusLabel
                            status={todayEmpLogs[0].status}
                            isLocked={todayEmpLogs[0].isLocked}
                          />
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                            <AlertTriangle className="w-3.5 h-3.5 text-slate-400" />
                            <span>Belum mengisi</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {score?.validatedLogCount || 0}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums font-bold text-[#0F1E3D]">
                        {score && score.validatedLogCount > 0 ? score.finalScore.toFixed(1) : '-'}
                      </td>
                      <td className="py-3.5 pl-3">
                        {score ? <PredicateText predicate={score.predicate} /> : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
