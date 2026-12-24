'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  CalendarDays,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Award,
  FileDown,
  FileSpreadsheet,
} from 'lucide-react';
import { useApp } from './AppContext';
import { computeEmployeePerformance, getMonthDateRange } from '@/lib/scoring';
import {
  formatDuration,
  formatIndonesianDate,
  formatIndonesianMonth,
  getJakartaCurrentMonth,
  getJakartaTodayDate,
} from '@/lib/time';
import { exportActivitiesToExcel, generateOfficialPDF, PdfPreviewResult } from '@/lib/exports';
import { recordReportExport } from '@/lib/db';
import { ActivityStatusLabel, PredicateText, WorkerCategoryLabel } from './StatusText';
import PdfPreviewModal from './PdfPreviewModal';

interface PetugasDashboardProps {
  onOpenNewActivity: (date?: string) => void;
  onEditActivity: (logId: string) => void;
  onNavigate: (tab: string) => void;
}

function ScoreRing({ score, hasData }: { score: number; hasData: boolean }) {
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const dashOffset = hasData ? circumference * (1 - clamped / 100) : circumference;

  return (
    <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
      <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="6"
        />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="#5EEAD4"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-lg font-bold font-mono tabular-nums text-white leading-none">
          {hasData ? score.toFixed(0) : '-'}
        </span>
        <span className="text-[10px] text-slate-300 mt-0.5">Nilai</span>
      </div>
    </div>
  );
}

export default function PetugasDashboard({
  onOpenNewActivity,
  onEditActivity,
  onNavigate,
}: PetugasDashboardProps) {
  const { store, session, updateStore, notify } = useApp();
  const today = getJakartaTodayDate();
  const currentMonth = getJakartaCurrentMonth();
  const [pdfPreview, setPdfPreview] = useState<PdfPreviewResult | null>(null);

  useEffect(() => {
    return () => {
      if (pdfPreview) pdfPreview.revoke();
    };
  }, [pdfPreview]);

  const employee = useMemo(() => {
    if (!store || !session) return null;
    return store.employees.find((e) => e.id === session.employeeId) || null;
  }, [store, session]);

  const myLogs = useMemo(() => {
    if (!store || !employee) return [];
    return store.activity_logs
      .filter((l) => l.employeeId === employee.id)
      .sort((a, b) => (b.date + b.startTime).localeCompare(a.date + a.startTime));
  }, [store, employee]);

  const monthLogs = useMemo(
    () => myLogs.filter((l) => l.date.startsWith(currentMonth)),
    [myLogs, currentMonth]
  );

  const myScore = useMemo(() => {
    if (!store || !employee) return null;
    const { startDate, endDate } = getMonthDateRange(currentMonth);
    return computeEmployeePerformance({
      employee,
      logs: store.activity_logs,
      schedules: store.work_schedules,
      weights: store.app_settings.weights,
      periodType: 'monthly',
      periodKey: currentMonth,
      startDate,
      endDate,
    });
  }, [store, employee, currentMonth]);

  if (!store || !session || !employee) return null;

  const location = store.locations.find((l) => l.id === employee.locationId);
  const pic = store.employees.find((e) => e.id === employee.picId);

  const todayLogs = myLogs.filter((l) => l.date === today);
  const pendingCount = monthLogs.filter(
    (l) => l.status === 'pending_validation' || l.status === 'submitted'
  ).length;
  const approvedCount = monthLogs.filter((l) => l.status === 'approved').length;
  const needsRevisionLogs = myLogs.filter((l) => l.status === 'needs_revision');
  const totalMonthDuration = monthLogs.reduce((acc, l) => acc + l.durationMinutes, 0);

  const handleDownloadPersonalPDF = async () => {
    const preview = await generateOfficialPDF({
      action: 'preview',
      fileName: `Laporan_Pribadi_${employee.employeeCode}_${currentMonth}`,
      reportTitle: 'Laporan Jurnal Aktivitas Harian PJLP',
      periodLabel: formatIndonesianMonth(currentMonth),
      settings: store.app_settings,
      logs: monthLogs,
      photos: store.activity_photos,
      scores: myScore ? [myScore] : [],
      subjectEmployee: employee,
      picName: pic?.fullName,
      locationName: location?.name,
      isSpjOfficial: true,
    });
    if (preview) {
      if (pdfPreview) pdfPreview.revoke();
      setPdfPreview(preview);
    }
    const nextStore = await recordReportExport(store, session, {
      periodMonth: currentMonth,
      reportType: 'personal_pdf',
      title: `Laporan Pribadi PDF — ${employee.fullName}`,
      employeeId: employee.id,
      locationId: employee.locationId,
      totalActivities: monthLogs.length,
      approvedActivities: approvedCount,
      totalDurationMinutes: totalMonthDuration,
      averageScore: myScore?.finalScore || 0,
    });
    updateStore(nextStore);
  };

  const handleDownloadPersonalExcel = async () => {
    exportActivitiesToExcel({
      fileName: `Laporan_Pribadi_${employee.employeeCode}_${currentMonth}`,
      sheetTitle: 'Jurnal Pribadi',
      logs: monthLogs,
      scores: myScore ? [myScore] : [],
      locations: store.locations,
      employees: [employee],
      periodLabel: formatIndonesianMonth(currentMonth),
    });
    const nextStore = await recordReportExport(store, session, {
      periodMonth: currentMonth,
      reportType: 'personal_excel',
      title: `Laporan Pribadi Excel — ${employee.fullName}`,
      employeeId: employee.id,
      locationId: employee.locationId,
      totalActivities: monthLogs.length,
      approvedActivities: approvedCount,
      totalDurationMinutes: totalMonthDuration,
      averageScore: myScore?.finalScore || 0,
    });
    updateStore(nextStore);
    notify('success', 'Laporan pribadi Excel berhasil diunduh.');
  };

  const scoreIndicators =
    myScore && myScore.validatedLogCount > 0
      ? [
          {
            label: 'Kelengkapan Jurnal',
            weight: store.app_settings.weights.completeness,
            val: myScore.completenessScore,
          },
          {
            label: 'Kesesuaian Tugas',
            weight: store.app_settings.weights.compliance,
            val: myScore.complianceScore,
          },
          {
            label: 'Ketepatan Waktu',
            weight: store.app_settings.weights.timeliness,
            val: myScore.timelinessScore,
          },
          {
            label: 'Kualitas Hasil',
            weight: store.app_settings.weights.quality,
            val: myScore.qualityScore,
          },
          {
            label: 'Kedisiplinan',
            weight: store.app_settings.weights.discipline,
            val: myScore.disciplineScore,
          },
        ]
      : [];

  return (
    <div className="space-y-6">
      {/* Premium Field Officer Hero Card */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B1730] via-[#0F1E3D] to-[#152D57] text-white p-5 sm:p-7 shadow-md">
        <div className="absolute -right-20 -bottom-24 w-64 h-64 rounded-full bg-[#0D9488]/25 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <ScoreRing
              score={myScore?.finalScore || 0}
              hasData={Boolean(myScore && myScore.validatedLogCount > 0)}
            />
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#5EEAD4]">
                {employee.category === 'keamanan' ? 'PJLP Keamanan' : 'PJLP Kebersihan'} ·{' '}
                <span className="font-mono">{employee.employeeCode}</span>
              </p>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5 truncate">
                {employee.fullName}
              </h1>
              <p className="text-xs text-slate-300 mt-1">
                {location?.name || '-'} · PIC: {pic?.fullName || 'Belum ditetapkan'}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {formatIndonesianDate(today, true)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenNewActivity(today)}
              className="h-11 px-4 bg-[#0D9488] hover:bg-[#0F766E] active:scale-[0.98] text-white text-xs sm:text-sm font-semibold rounded-xl transition-all inline-flex items-center gap-2 whitespace-nowrap shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Aktivitas Hari Ini</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('kalender')}
              className="h-11 px-4 bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <CalendarDays className="w-4 h-4 text-[#5EEAD4]" />
              <span>Buka Kalender</span>
            </button>
          </div>
        </div>
      </section>

      {/* Action Required: Revision Alerts */}
      {needsRevisionLogs.length > 0 && (
        <section className="bg-orange-50/90 border border-orange-200 rounded-2xl p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-sm font-bold text-orange-950">
                Ada {needsRevisionLogs.length} Catatan Dikembalikan PIC untuk Perbaikan
              </h2>
              <div className="mt-3 space-y-2.5">
                {needsRevisionLogs.map((log) => (
                  <div
                    key={log.id}
                    className="bg-white border border-orange-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900">
                        {log.date} · {log.categoryName} ({log.startTime}–{log.endTime})
                      </p>
                      <p className="text-xs text-orange-800 mt-0.5">
                        Catatan PIC: {log.picNotes || 'Mohon lengkapi uraian atau dokumentasi foto.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onEditActivity(log.id)}
                      className="h-10 px-4 text-xs font-semibold bg-[#0F1E3D] text-white hover:bg-[#172B54] rounded-xl whitespace-nowrap cursor-pointer shrink-0"
                    >
                      Perbaiki &amp; Kirim Ulang
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Personal Stats Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span className="font-medium">Aktivitas Hari Ini</span>
            <div className="w-8 h-8 rounded-xl bg-[#0F1E3D]/[0.07] text-[#0F1E3D] flex items-center justify-center">
              <CalendarDays className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#0F1E3D]">
            {todayLogs.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1.5">
            Bulan ini: {monthLogs.length} ({formatDuration(totalMonthDuration)})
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
            {pendingCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-1.5">Dalam pemeriksaan PIC</p>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span className="font-medium">Disetujui Bulan Ini</span>
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-[#0F766E] flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#0F766E]">
            {approvedCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-1.5">Terkunci untuk rekap SPJ</p>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span className="font-medium">Predikat Kinerja</span>
            <div className="w-8 h-8 rounded-xl bg-[#0D9488]/10 text-[#0D9488] flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#0F1E3D]">
              {myScore && myScore.validatedLogCount > 0 ? myScore.finalScore.toFixed(1) : '-'}
            </p>
            {myScore && <PredicateText predicate={myScore.predicate} />}
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5">{formatIndonesianMonth(currentMonth)}</p>
        </div>
      </section>

      {/* Personal Performance Breakdown & Export */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#0F1E3D]">
              Rincian Indikator Kinerja Pribadi — {formatIndonesianMonth(currentMonth)}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dihitung otomatis dari catatan yang telah divalidasi PIC
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPersonalPDF}
              className="h-10 px-3.5 text-xs font-semibold text-white bg-[#0F1E3D] hover:bg-[#172B54] rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Unduh Laporan Pribadi (PDF)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPersonalExcel}
              className="h-10 px-3.5 text-xs font-semibold text-[#0F1E3D] bg-white border border-slate-300 hover:bg-slate-50 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Excel</span>
            </button>
          </div>
        </div>

        {scoreIndicators.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 pt-1">
            {scoreIndicators.map((ind) => (
              <div key={ind.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 truncate">
                    {ind.label} ({ind.weight}%)
                  </span>
                  <span className="font-mono font-bold text-[#0F1E3D]">{ind.val}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0D9488]"
                    style={{ width: `${Math.min(100, ind.val)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Nilai kinerja bulanan akan dihitung otomatis setelah jurnal aktivitas Anda disetujui dan
            dinilai oleh PIC.
          </p>
        )}
      </section>

      {/* Personal Activity History */}
      <section className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-bold text-[#0F1E3D]">Riwayat Pekerjaan Pribadi</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Catatan berstatus Draft atau Perlu Perbaikan dapat diubah langsung
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <WorkerCategoryLabel category={employee.category} />
            <span aria-hidden="true">·</span>
            <span className="font-mono">{myLogs.length} catatan</span>
          </div>
        </div>

        {myLogs.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-semibold text-slate-700">Belum ada jurnal aktivitas</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Mulai catat pekerjaan harian Anda hari ini agar dapat divalidasi oleh PIC.
            </p>
            <button
              type="button"
              onClick={() => onOpenNewActivity(today)}
              className="h-10 px-4 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-xl cursor-pointer"
            >
              Catat Aktivitas Pertama
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">Tanggal</th>
                  <th className="py-2.5 px-3">Aktivitas &amp; Uraian</th>
                  <th className="py-2.5 px-3 text-right">Waktu &amp; Durasi</th>
                  <th className="py-2.5 px-3">Status Validasi</th>
                  <th className="py-2.5 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {myLogs.slice(0, 15).map((log) => {
                  const canEdit =
                    !log.isLocked && (log.status === 'draft' || log.status === 'needs_revision');
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 pr-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {log.date}
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-slate-900">{log.categoryName}</p>
                        <p className="text-[11px] text-slate-500 line-clamp-1">{log.description}</p>
                        {log.picNotes && (
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            Catatan PIC: {log.picNotes}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <p className="text-slate-900 font-medium">
                          {log.startTime}–{log.endTime}
                          {log.crossesMidnight ? ' +1h' : ''}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatDuration(log.durationMinutes)}
                        </p>
                      </td>
                      <td className="py-3.5 px-3">
                        <ActivityStatusLabel status={log.status} isLocked={log.isLocked} />
                      </td>
                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => onEditActivity(log.id)}
                            className="text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] cursor-pointer"
                          >
                            Edit
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {log.isLocked ? 'Terkunci' : 'Dikirim'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <PdfPreviewModal
        preview={pdfPreview}
        title={`Pratinjau Laporan Pribadi — ${employee.fullName}`}
        onClose={() => {
          if (pdfPreview) pdfPreview.revoke();
          setPdfPreview(null);
        }}
        onDownloaded={() => notify('success', 'Laporan pribadi PDF berhasil diunduh.')}
      />
    </div>
  );
}
