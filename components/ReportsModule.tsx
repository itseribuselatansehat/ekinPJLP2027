'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  FileDown,
  FileSpreadsheet,
  Printer,
  Filter,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import { useApp } from './AppContext';
import { computeEmployeePerformance, getMonthDateRange } from '@/lib/scoring';
import {
  formatDuration,
  formatIndonesianDate,
  formatIndonesianMonth,
  getJakartaCurrentMonth,
  getJakartaTodayDate,
  getWeekRange,
} from '@/lib/time';
import {
  exportActivitiesToExcel,
  generateOfficialPDF,
  PdfPreviewResult,
  STATUS_LABELS_ID,
} from '@/lib/exports';
import { canSupervisorAccessEmployee, recordReportExport } from '@/lib/db';
import PdfPreviewModal from './PdfPreviewModal';
import {
  ActivityStatusLabel,
  EvaluationStatusLabel,
  PredicateText,
  WorkerCategoryLabel,
} from './StatusText';

type ReportTypeId =
  | 'spj'
  | 'harian'
  | 'mingguan'
  | 'bulanan'
  | 'jenis_petugas'
  | 'lokasi'
  | 'validasi'
  | 'kinerja'
  | 'jam_kerja';

const REPORT_TYPES: Array<{ id: ReportTypeId; code: string; label: string }> = [
  { id: 'spj', code: 'I', label: 'Administrasi SPJ (Resmi)' },
  { id: 'harian', code: 'A', label: 'Aktivitas Harian' },
  { id: 'mingguan', code: 'B', label: 'Aktivitas Mingguan' },
  { id: 'bulanan', code: 'C', label: 'Aktivitas Bulanan' },
  { id: 'jenis_petugas', code: 'D', label: 'Per Jenis Petugas' },
  { id: 'lokasi', code: 'E', label: 'Per Lokasi Penempatan' },
  { id: 'validasi', code: 'F', label: 'Status Validasi' },
  { id: 'kinerja', code: 'G', label: 'Penilaian Kinerja' },
  { id: 'jam_kerja', code: 'H', label: 'Rekap Jam Kerja' },
];

export default function ReportsModule() {
  const { store, session, updateStore, notify } = useApp();
  const today = getJakartaTodayDate();
  const currentMonth = getJakartaCurrentMonth();

  const [reportType, setReportType] = useState<ReportTypeId>('spj');
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedLocationId, setSelectedLocationId] = useState<string>('all');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [onlyApproved, setOnlyApproved] = useState<boolean>(false);
  const [pdfPreview, setPdfPreview] = useState<PdfPreviewResult | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState<boolean>(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ src: string; caption: string } | null>(null);

  useEffect(() => {
    return () => {
      if (pdfPreview) {
        pdfPreview.revoke();
      }
    };
  }, [pdfPreview]);

  const scopedEmployees = useMemo(() => {
    if (!store || !session) return [];
    let list = store.employees.filter(
      (e) => e.isActive && (e.category === 'keamanan' || e.category === 'kebersihan')
    );
    if (session.role === 'petugas') {
      list = list.filter((e) => e.id === session.employeeId);
    } else if (session.role === 'pic' || session.role === 'kapustu') {
      list = list.filter((e) => canSupervisorAccessEmployee(store, session, e));
    }
    return list;
  }, [store, session]);

  const effectiveSpjEmployeeId =
    session?.role === 'petugas'
      ? session.employeeId || ''
      : selectedEmployeeId || (reportType === 'spj' ? scopedEmployees[0]?.id || '' : 'all');

  const periodInfo = useMemo(() => {
    if (reportType === 'harian') {
      return {
        startDate: selectedDate,
        endDate: selectedDate,
        label: formatIndonesianDate(selectedDate, true),
        key: selectedDate,
      };
    }
    if (reportType === 'mingguan') {
      const w = getWeekRange(selectedDate);
      return {
        startDate: w.start,
        endDate: w.end,
        label: `Minggu ${formatIndonesianDate(w.start)} s/d ${formatIndonesianDate(w.end)}`,
        key: w.weekKey,
      };
    }
    const m = getMonthDateRange(selectedMonth);
    return {
      startDate: m.startDate,
      endDate: m.endDate,
      label: formatIndonesianMonth(selectedMonth),
      key: selectedMonth,
    };
  }, [reportType, selectedDate, selectedMonth]);

  const filteredLogs = useMemo(() => {
    if (!store || !session) return [];
    const allowedEmpIds = new Set(scopedEmployees.map((e) => e.id));
    return store.activity_logs
      .filter((log) => {
        if (!allowedEmpIds.has(log.employeeId)) return false;
        if (log.date < periodInfo.startDate || log.date > periodInfo.endDate) return false;
        if (onlyApproved && log.status !== 'approved') return false;
        if (reportType === 'spj' && effectiveSpjEmployeeId && effectiveSpjEmployeeId !== 'all') {
          if (log.employeeId !== effectiveSpjEmployeeId) return false;
        } else if (
          selectedEmployeeId &&
          selectedEmployeeId !== 'all' &&
          log.employeeId !== selectedEmployeeId
        ) {
          return false;
        }
        if (selectedCategory !== 'all' && log.workerCategory !== selectedCategory) return false;
        if (selectedLocationId !== 'all' && log.locationId !== selectedLocationId) return false;
        return true;
      })
      .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  }, [
    store,
    session,
    scopedEmployees,
    periodInfo,
    onlyApproved,
    reportType,
    effectiveSpjEmployeeId,
    selectedEmployeeId,
    selectedCategory,
    selectedLocationId,
  ]);

  const targetEmployeesForScore = useMemo(() => {
    return scopedEmployees.filter((emp) => {
      if (reportType === 'spj' && effectiveSpjEmployeeId && effectiveSpjEmployeeId !== 'all') {
        return emp.id === effectiveSpjEmployeeId;
      }
      if (selectedEmployeeId && selectedEmployeeId !== 'all' && emp.id !== selectedEmployeeId) {
        return false;
      }
      if (selectedCategory !== 'all' && emp.category !== selectedCategory) return false;
      if (selectedLocationId !== 'all' && emp.locationId !== selectedLocationId) return false;
      return true;
    });
  }, [
    scopedEmployees,
    reportType,
    effectiveSpjEmployeeId,
    selectedEmployeeId,
    selectedCategory,
    selectedLocationId,
  ]);

  const scores = useMemo(() => {
    if (!store) return [];
    return targetEmployeesForScore.map((emp) =>
      computeEmployeePerformance({
        employee: emp,
        logs: store.activity_logs,
        schedules: store.work_schedules,
        weights: store.app_settings.weights,
        periodType:
          reportType === 'harian' ? 'daily' : reportType === 'mingguan' ? 'weekly' : 'monthly',
        periodKey: periodInfo.key,
        startDate: periodInfo.startDate,
        endDate: periodInfo.endDate,
      })
    );
  }, [store, targetEmployeesForScore, reportType, periodInfo]);

  if (!store || !session) return null;

  const currentTypeObj = REPORT_TYPES.find((r) => r.id === reportType)!;
  const spjEmployee =
    reportType === 'spj'
      ? scopedEmployees.find((e) => e.id === effectiveSpjEmployeeId)
      : undefined;
  const spjLocation = spjEmployee
    ? store.locations.find((l) => l.id === spjEmployee.locationId)
    : undefined;
  const spjPic = spjEmployee
    ? store.employees.find((e) => e.id === spjEmployee.picId)
    : undefined;

  const totalDurationMinutes = filteredLogs.reduce((acc, l) => acc + l.durationMinutes, 0);
  const approvedCount = filteredLogs.filter((l) => l.status === 'approved').length;
  const pendingCount = filteredLogs.filter(
    (l) => l.status === 'pending_validation' || l.status === 'submitted'
  ).length;
  const rejectedCount = filteredLogs.filter((l) => l.status === 'rejected').length;
  const ratedScores = scores.filter((s) => s.validatedLogCount > 0);
  const avgScore =
    ratedScores.length > 0
      ? Math.round(
          (ratedScores.reduce((acc, s) => acc + s.finalScore, 0) / ratedScores.length) * 10
        ) / 10
      : 0;

  const reportFullTitle =
    reportType === 'spj'
      ? 'LAPORAN REKAPITULASI AKTIVITAS HARIAN PJLP (ADMINISTRASI SPJ)'
      : `LAPORAN ${currentTypeObj.label.toUpperCase()} PJLP`;

  const fileSlug = `SIKENDI_PJLP_${reportType.toUpperCase()}_${periodInfo.key}${
    spjEmployee ? `_${spjEmployee.employeeCode}` : ''
  }`;

  const logAuditExport = async (format: string) => {
    const nextStore = await recordReportExport(store, session, {
      periodMonth: selectedMonth,
      reportType: `${reportType}_${format}`,
      title: `${reportFullTitle} (${format.toUpperCase()})`,
      employeeId: spjEmployee?.id,
      locationId: spjLocation?.id,
      totalActivities: filteredLogs.length,
      approvedActivities: approvedCount,
      totalDurationMinutes,
      averageScore: avgScore,
    });
    updateStore(nextStore);
  };

  const getPhotosForLog = (logId: string, photoIds: string[]) => {
    const byId = new Map(store.activity_photos.map((p) => [p.id, p]));
    const matched = (photoIds || []).map((id) => byId.get(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
    if (matched.length > 0) return matched;
    return store.activity_photos.filter((p) => p.activityLogId === logId);
  };

  const handleDownloadPDF = async () => {
    setGeneratingPdf(true);
    try {
      await generateOfficialPDF({
        action: 'download',
        fileName: fileSlug,
        reportTitle: reportFullTitle,
        periodLabel: periodInfo.label,
        settings: store.app_settings,
        logs: filteredLogs,
        photos: store.activity_photos,
        scores,
        subjectEmployee: spjEmployee,
        picName: spjPic?.fullName,
        locationName: spjLocation?.name,
        isSpjOfficial: reportType === 'spj',
      });
      await logAuditExport('pdf');
      notify('success', 'Dokumen laporan PDF (beserta tabel foto aktivitas) berhasil diunduh.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handlePrintPDF = async () => {
    setGeneratingPdf(true);
    try {
      const preview = await generateOfficialPDF({
        action: 'preview',
        fileName: fileSlug,
        reportTitle: reportFullTitle,
        periodLabel: periodInfo.label,
        settings: store.app_settings,
        logs: filteredLogs,
        photos: store.activity_photos,
        scores,
        subjectEmployee: spjEmployee,
        picName: spjPic?.fullName,
        locationName: spjLocation?.name,
        isSpjOfficial: reportType === 'spj',
      });
      if (preview) {
        if (pdfPreview) pdfPreview.revoke();
        setPdfPreview(preview);
      }
      await logAuditExport('print_pdf');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleDownloadExcel = async () => {
    exportActivitiesToExcel({
      fileName: fileSlug,
      sheetTitle: currentTypeObj.label,
      logs: filteredLogs,
      scores,
      evaluations: (store.employee_evaluations || []).filter((ev) =>
        targetEmployeesForScore.some((e) => e.id === ev.employeeId)
      ),
      locations: store.locations,
      employees: scopedEmployees,
      periodLabel: periodInfo.label,
    });
    await logAuditExport('excel');
    notify('success', 'Workbook Excel (.xlsx) berhasil diunduh.');
  };

  const handleBrowserPrint = async () => {
    await logAuditExport('print');
    window.print();
  };

  // Grouping data for Work Hours Recap (Report H)
  const workHoursByEmployee = targetEmployeesForScore.map((emp) => {
    const empLogs = filteredLogs.filter((l) => l.employeeId === emp.id);
    const totalMin = empLogs.reduce((acc, l) => acc + l.durationMinutes, 0);
    const approvedMin = empLogs
      .filter((l) => l.status === 'approved')
      .reduce((acc, l) => acc + l.durationMinutes, 0);
    const loc = store.locations.find((l) => l.id === emp.locationId);
    return {
      emp,
      locationName: loc?.name || '-',
      totalActivities: empLogs.length,
      totalMin,
      approvedMin,
    };
  });

  return (
    <div className="space-y-6">
      {/* Header + 4 Required Export Buttons */}
      <div className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1E3D] tracking-tight">
            Modul Laporan &amp; Administrasi SPJ
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Seluruh angka bersumber langsung dari catatan jurnal tersimpan &amp; tervalidasi PIC.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={generatingPdf}
            onClick={handlePrintPDF}
            className="h-10 px-3.5 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-[#0F1E3D] text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#0F1E3D]" />
            <span>{generatingPdf ? 'Menyiapkan PDF...' : 'Cetak PDF'}</span>
          </button>
          <button
            type="button"
            disabled={generatingPdf}
            onClick={handleDownloadPDF}
            className="h-10 px-3.5 bg-[#0F1E3D] hover:bg-[#172B54] disabled:opacity-60 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadExcel}
            className="h-10 px-3.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Download Excel</span>
          </button>
          <button
            type="button"
            onClick={handleBrowserPrint}
            className="h-10 px-3.5 bg-white border border-slate-300 hover:bg-slate-50 text-[#0F1E3D] text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* 9 Report Type Selector */}
      <section className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {REPORT_TYPES.map((rt) => (
            <button
              key={rt.id}
              type="button"
              onClick={() => setReportType(rt.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                reportType === rt.id
                  ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {rt.code}. {rt.label}
            </button>
          ))}
        </div>

        {/* Dynamic Filters */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-end gap-3 text-xs">
          <div className="flex items-center gap-1.5 text-slate-500 font-semibold mr-1 self-center">
            <Filter className="w-3.5 h-3.5 text-[#0D9488]" />
            <span>Parameter:</span>
          </div>

          {reportType === 'harian' || reportType === 'mingguan' ? (
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {reportType === 'harian' ? 'Tanggal' : 'Tanggal dalam Minggu'}
              </label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="h-9 px-2.5 bg-white border border-slate-300 rounded-lg font-mono"
              />
            </div>
          ) : (
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Bulan Periode</label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-9 px-2.5 bg-white border border-slate-300 rounded-lg font-mono"
              />
            </div>
          )}

          {session.role !== 'petugas' && (
            <>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Petugas PJLP</label>
                <select
                  value={reportType === 'spj' ? effectiveSpjEmployeeId : selectedEmployeeId || 'all'}
                  onChange={(e) => setSelectedEmployeeId(e.target.value)}
                  className="h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                >
                  {reportType !== 'spj' && <option value="all">Semua Petugas</option>}
                  {scopedEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.category === 'keamanan' ? 'Keamanan' : 'Kebersihan'})
                    </option>
                  ))}
                </select>
              </div>

              {reportType !== 'spj' && (
                <>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Jenis Petugas</label>
                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      className="h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="all">Semua Kategori</option>
                      <option value="keamanan">Keamanan</option>
                      <option value="kebersihan">Kebersihan</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Lokasi</label>
                    <select
                      value={selectedLocationId}
                      onChange={(e) => setSelectedLocationId(e.target.value)}
                      className="h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="all">Semua Lokasi</option>
                      {store.locations
                        .filter((l) => l.isActive)
                        .map((loc) => (
                          <option key={loc.id} value={loc.id}>
                            {loc.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </>
              )}
            </>
          )}

          <label className="inline-flex items-center gap-2 h-9 px-3 border border-slate-200 rounded-lg bg-slate-50 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyApproved}
              onChange={(e) => setOnlyApproved(e.target.checked)}
              className="w-4 h-4 accent-[#0D9488]"
            />
            <span className="font-medium text-slate-700">Hanya Disetujui / Tervalidasi</span>
          </label>
        </div>
      </section>

      {/* Printable Official Document Canvas */}
      <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        {/* Official Institutional Letterhead (Kop Instansi) */}
        <header className="pb-4 border-b-2 border-[#0F1E3D] flex items-center justify-between gap-4">
          <div className="w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center shrink-0">
            {store.app_settings.logoJayaRaya && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={store.app_settings.logoJayaRaya}
                alt="Logo Jaya Raya"
                referrerPolicy="no-referrer"
                className="max-w-full max-h-full object-contain"
              />
            )}
          </div>
          <div className="text-center flex-1 min-w-0">
            <p className="text-xs font-bold tracking-wide text-[#0F1E3D]">
              {store.app_settings.institutionName}
            </p>
            <p className="text-base sm:text-lg font-bold text-[#0F1E3D] mt-0.5">
              {store.app_settings.institutionSubheader}
            </p>
            <p className="text-xs text-slate-600 mt-1">{store.app_settings.institutionAddress}</p>
            <p className="text-[11px] text-slate-500">{store.app_settings.institutionContact}</p>
          </div>
          <div className="w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center shrink-0">
            {store.app_settings.logoKesehatan && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={store.app_settings.logoKesehatan}
                alt="Logo Kesehatan"
                referrerPolicy="no-referrer"
                className="max-w-full max-h-full object-contain"
              />
            )}
          </div>
        </header>

        {/* Report Title & Period */}
        <div className="text-center">
          <h2 className="text-sm sm:text-base font-bold text-slate-900">{reportFullTitle}</h2>
          <p className="text-xs text-slate-600 mt-1">Periode Laporan: {periodInfo.label}</p>
          <p className="text-[11px] italic text-[#0F766E] mt-0.5">
            SIKENDI PJLP – Puskesmas Kepulauan Seribu Selatan · &ldquo;Satu Aktivitas, Satu Catatan, Satu Bukti Kinerja.&rdquo;
          </p>
        </div>

        {/* SPJ Employee Identity Block */}
        {spjEmployee && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs">
            <div className="space-y-1">
              <p>
                <span className="text-slate-500 inline-block w-36">Nama Petugas</span>:{' '}
                <strong className="text-slate-900">{spjEmployee.fullName}</strong>
              </p>
              <p>
                <span className="text-slate-500 inline-block w-36">ID Pegawai / Identitas</span>:{' '}
                <span className="font-mono text-slate-900">
                  {spjEmployee.employeeCode} ({spjEmployee.internalIdNumber})
                </span>
              </p>
              <p>
                <span className="text-slate-500 inline-block w-36">Jenis Pekerjaan</span>:{' '}
                <span className="font-semibold text-slate-900">
                  PJLP {spjEmployee.category === 'keamanan' ? 'Keamanan' : 'Kebersihan'}
                </span>
              </p>
            </div>
            <div className="space-y-1">
              <p>
                <span className="text-slate-500 inline-block w-36">Jabatan</span>:{' '}
                <span className="text-slate-900">{spjEmployee.position}</span>
              </p>
              <p>
                <span className="text-slate-500 inline-block w-36">Lokasi Penempatan</span>:{' '}
                <span className="text-slate-900">{spjLocation?.name || '-'}</span>
              </p>
              <p>
                <span className="text-slate-500 inline-block w-36">PIC / Koordinator</span>:{' '}
                <span className="text-slate-900">{spjPic?.fullName || '-'}</span>
              </p>
            </div>
          </div>
        )}

        {/* Quick Recap Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 border border-slate-200 rounded-lg">
            <p className="text-slate-500">Total Kegiatan</p>
            <p className="text-lg font-bold font-mono text-[#0F1E3D] mt-0.5">
              {filteredLogs.length}
            </p>
          </div>
          <div className="p-3 border border-slate-200 rounded-lg">
            <p className="text-slate-500">Disetujui / Tervalidasi</p>
            <p className="text-lg font-bold font-mono text-[#0F766E] mt-0.5">{approvedCount}</p>
          </div>
          <div className="p-3 border border-slate-200 rounded-lg">
            <p className="text-slate-500">Menunggu / Ditolak</p>
            <p className="text-lg font-bold font-mono text-amber-700 mt-0.5">
              {pendingCount} / <span className="text-red-700">{rejectedCount}</span>
            </p>
          </div>
          <div className="p-3 border border-slate-200 rounded-lg">
            <p className="text-slate-500">Total Durasi Kerja</p>
            <p className="text-lg font-bold font-mono text-[#0F1E3D] mt-0.5">
              {formatDuration(totalDurationMinutes)}
            </p>
          </div>
        </div>

        {/* Main Content Table — adapts neatly for Work Hours, Performance, or Activity Ledger */}
        {reportType === 'jam_kerja' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0F1E3D] text-white">
                  <th className="py-2.5 px-3">No</th>
                  <th className="py-2.5 px-3">Nama Petugas</th>
                  <th className="py-2.5 px-3">Kategori</th>
                  <th className="py-2.5 px-3">Lokasi</th>
                  <th className="py-2.5 px-3 text-right">Jumlah Aktivitas</th>
                  <th className="py-2.5 px-3 text-right">Total Durasi Tercatat</th>
                  <th className="py-2.5 px-3 text-right">Durasi Tervalidasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {workHoursByEmployee.map((row, idx) => (
                  <tr key={row.emp.id}>
                    <td className="py-2.5 px-3 font-mono">{idx + 1}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {row.emp.fullName}
                    </td>
                    <td className="py-2.5 px-3">
                      <WorkerCategoryLabel category={row.emp.category} />
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{row.locationName}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{row.totalActivities}</td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {formatDuration(row.totalMin)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#0F766E]">
                      {formatDuration(row.approvedMin)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : reportType === 'kinerja' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0F1E3D] text-white">
                  <th className="py-2.5 px-3">No</th>
                  <th className="py-2.5 px-3">Nama Petugas</th>
                  <th className="py-2.5 px-3">Kategori</th>
                  <th className="py-2.5 px-3 text-right">Tervalidasi</th>
                  <th className="py-2.5 px-3 text-right">Kelengkapan</th>
                  <th className="py-2.5 px-3 text-right">Kesesuaian</th>
                  <th className="py-2.5 px-3 text-right">Ketepatan</th>
                  <th className="py-2.5 px-3 text-right">Kualitas</th>
                  <th className="py-2.5 px-3 text-right">Disiplin</th>
                  <th className="py-2.5 px-3 text-right">Nilai Akhir</th>
                  <th className="py-2.5 px-3">Predikat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {scores.map((s, idx) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-3 font-mono">{idx + 1}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{s.employeeName}</td>
                    <td className="py-2.5 px-3">
                      <WorkerCategoryLabel category={s.workerCategory} />
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{s.validatedLogCount}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{s.completenessScore}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{s.complianceScore}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{s.timelinessScore}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{s.qualityScore}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{s.disciplineScore}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[#0F1E3D]">
                      {s.validatedLogCount > 0 ? s.finalScore.toFixed(1) : '-'}
                    </td>
                    <td className="py-2.5 px-3">
                      <PredicateText predicate={s.predicate} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0F1E3D] text-white">
                  <th className="py-2.5 px-3">No</th>
                  <th className="py-2.5 px-3">Tanggal</th>
                  {!spjEmployee && <th className="py-2.5 px-3">Petugas &amp; Lokasi</th>}
                  <th className="py-2.5 px-3">Uraian Aktivitas &amp; Hasil</th>
                  <th className="py-2.5 px-3 text-right">Jam Mulai–Selesai</th>
                  <th className="py-2.5 px-3 text-right">Durasi</th>
                  <th className="py-2.5 px-3 text-center">Foto Bukti</th>
                  <th className="py-2.5 px-3">Status Validasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={spjEmployee ? 7 : 8} className="py-8 text-center text-slate-500">
                      Tidak ada catatan aktivitas tersimpan pada periode dan filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log, idx) => {
                    const logPhotos = getPhotosForLog(log.id, log.photoIds);
                    return (
                      <tr key={log.id} className="align-top">
                        <td className="py-2.5 px-3 font-mono text-slate-600">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-mono whitespace-nowrap text-slate-800">
                          {log.date}
                        </td>
                        {!spjEmployee && (
                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-slate-900">{log.employeeName}</p>
                            <p className="text-[11px] text-slate-500">
                              {log.workerCategory === 'keamanan' ? 'Keamanan' : 'Kebersihan'} ·{' '}
                              {log.locationName}
                            </p>
                          </td>
                        )}
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-slate-900">{log.categoryName}</p>
                          <p className="text-slate-700 mt-0.5">{log.description}</p>
                          {log.workResult && (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Hasil: {log.workResult}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                          {log.startTime}–{log.endTime}
                          {log.crossesMidnight ? ' (+1h)' : ''}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                          {formatDuration(log.durationMinutes)}
                        </td>
                        <td className="py-2.5 px-3">
                          {logPhotos.length === 0 ? (
                            <span className="text-[11px] text-slate-400 block text-center">-</span>
                          ) : (
                            <div className="flex items-center justify-center gap-1 flex-wrap">
                              {logPhotos.slice(0, 2).map((p) => (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() =>
                                    setLightboxPhoto({
                                      src: p.dataUrl,
                                      caption: `${log.date} · ${log.categoryName} (${log.employeeName})`,
                                    })
                                  }
                                  className="block rounded overflow-hidden border border-slate-200 hover:border-[#0D9488] cursor-pointer"
                                  title="Klik untuk memperbesar foto"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={p.dataUrl}
                                    alt={p.fileName}
                                    referrerPolicy="no-referrer"
                                    className="w-12 h-10 object-cover"
                                  />
                                </button>
                              ))}
                              {logPhotos.length > 2 && (
                                <span className="text-[10px] font-mono text-slate-500">
                                  +{logPhotos.length - 2}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <ActivityStatusLabel status={log.status} isLocked={log.isLocked} />
                          {log.validatorName && (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              PIC: {log.validatorName}
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Dedicated Photo Documentation Table for Every Activity */}
        {filteredLogs.length > 0 && reportType !== 'jam_kerja' && reportType !== 'kinerja' && (
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <h3 className="text-xs font-bold text-[#0F1E3D] flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-[#0D9488]" />
              <span>Tabel Tampilan Foto Dokumentasi Setiap Aktivitas</span>
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0D9488] text-white">
                    <th className="py-2 px-3 w-10 text-center">No</th>
                    <th className="py-2 px-3 w-28">Tanggal &amp; Jam</th>
                    <th className="py-2 px-3">Aktivitas &amp; Petugas</th>
                    <th className="py-2 px-3 w-64 text-center">Foto Dokumentasi Bukti</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredLogs.map((log, idx) => {
                    const logPhotos = getPhotosForLog(log.id, log.photoIds);
                    return (
                      <tr key={`photo_row_${log.id}`} className="align-middle">
                        <td className="py-2.5 px-3 font-mono text-center text-slate-600">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-mono whitespace-nowrap text-slate-700">
                          <span className="block">{log.date}</span>
                          <span className="text-[11px] text-slate-500">
                            {log.startTime}–{log.endTime}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-slate-900">{log.categoryName}</p>
                          <p className="text-[11px] text-slate-600">
                            {log.employeeName} · {log.locationName}
                          </p>
                          {log.workResult && (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Hasil: {log.workResult}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          {logPhotos.length === 0 ? (
                            <p className="text-[11px] text-slate-400 text-center">Tidak ada foto</p>
                          ) : (
                            <div className="flex items-center justify-center gap-2 flex-wrap">
                              {logPhotos.map((p) => (
                                <button
                                  key={`tbl_${p.id}`}
                                  type="button"
                                  onClick={() =>
                                    setLightboxPhoto({
                                      src: p.dataUrl,
                                      caption: `${log.date} · ${log.categoryName} (${log.employeeName})`,
                                    })
                                  }
                                  className="block rounded-lg overflow-hidden border border-slate-200 hover:border-[#0D9488] cursor-pointer"
                                  title="Klik untuk memperbesar foto"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={p.dataUrl}
                                    alt={p.fileName}
                                    referrerPolicy="no-referrer"
                                    className="w-24 h-18 object-cover"
                                  />
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SPJ Performance Summary Section */}
        {scores.length > 0 && reportType !== 'kinerja' && (
          <div className="pt-4 border-t border-slate-200 space-y-2">
            <h3 className="text-xs font-bold text-[#0F1E3D]">
              Rekapitulasi Penilaian Kinerja ({periodInfo.label})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {scores.map((s) => (
                <div
                  key={s.id}
                  className="p-3 border border-slate-200 rounded-lg flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{s.employeeName}</p>
                    <p className="text-[11px] text-slate-500">
                      {s.validatedLogCount} kegiatan disetujui ·{' '}
                      {s.reportedWorkDays}/{s.scheduledWorkDays} hari kerja
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-mono font-bold text-[#0F1E3D]">
                      {s.validatedLogCount > 0 ? s.finalScore.toFixed(1) : '-'}
                    </p>
                    <PredicateText predicate={s.predicate} />
                  </div>
                </div>
              ))}
            </div>

            {/* Official Kapustu/PIC 3-Criteria Evaluation Recap */}
            {(store.employee_evaluations || []).filter(
              (ev) =>
                ev.periodMonth === selectedMonth &&
                targetEmployeesForScore.some((t) => t.id === ev.employeeId)
            ).length > 0 && (
              <div className="pt-3 overflow-x-auto">
                <p className="text-xs font-bold text-[#0F1E3D] mb-2">
                  Hasil Penilaian Resmi Pegawai (Kapustu Pembantu / PIC) — Kriteria &ge;75 Baik /
                  &lt;75 Buruk
                </p>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 text-[11px]">
                      <th className="py-2 px-3">Nama Pegawai</th>
                      <th className="py-2 px-3">Penilai</th>
                      <th className="py-2 px-3 text-right">Disiplin Kehadiran</th>
                      <th className="py-2 px-3 text-right">Tanggung Jawab</th>
                      <th className="py-2 px-3 text-right">Kepatuhan</th>
                      <th className="py-2 px-3 text-right">Rata-Rata</th>
                      <th className="py-2 px-3">Kategori</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(store.employee_evaluations || [])
                      .filter(
                        (ev) =>
                          ev.periodMonth === selectedMonth &&
                          targetEmployeesForScore.some((t) => t.id === ev.employeeId)
                      )
                      .map((ev) => (
                        <tr key={ev.id}>
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            {ev.employeeName}
                          </td>
                          <td className="py-2 px-3 text-slate-600">{ev.evaluatorName}</td>
                          <td className="py-2 px-3 text-right font-mono">
                            {ev.disiplinKehadiran} ({ev.disiplinStatus})
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {ev.tanggungJawabPenyelesaian} ({ev.tanggungJawabStatus})
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {ev.kepatuhanKewajibanLarangan} ({ev.kepatuhanStatus})
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-[#0F1E3D]">
                            {ev.averageScore.toFixed(1)}
                          </td>
                          <td className="py-2 px-3">
                            <EvaluationStatusLabel status={ev.overallStatus} />
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Official 3-Column Signature Block (Petugas, PIC, Pimpinan) */}
        <footer className="pt-8 border-t border-slate-200">
          <p className="text-right text-xs text-slate-700 mb-6">
            Kepulauan Seribu Selatan, {formatIndonesianDate(today)}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 text-center text-xs text-slate-800">
            <div className="space-y-16">
              <div>
                <p>{spjEmployee ? 'Petugas PJLP,' : 'Disusun Oleh,'}</p>
                <p className="text-slate-500">
                  {spjEmployee ? spjEmployee.position : 'Admin Kepegawaian'}
                </p>
              </div>
              <div>
                <p className="font-bold underline">
                  {spjEmployee ? spjEmployee.fullName : store.app_settings.headOfAdminName}
                </p>
                <p className="text-[11px] font-mono text-slate-500">
                  {spjEmployee
                    ? `ID: ${spjEmployee.employeeCode}`
                    : `NIP. ${store.app_settings.headOfAdminNip}`}
                </p>
              </div>
            </div>

            <div className="space-y-16">
              <div>
                <p>Diperiksa &amp; Divalidasi Oleh,</p>
                <p className="text-slate-500">PIC / Koordinator PJLP</p>
              </div>
              <div>
                <p className="font-bold underline">
                  {spjPic?.fullName || 'PIC Koordinator PJLP'}
                </p>
                <p className="text-[11px] text-slate-500">Puskesmas Kepulauan Seribu Selatan</p>
              </div>
            </div>

            <div className="space-y-16">
              <div>
                <p>Mengetahui / Mengesahkan,</p>
                <p className="text-slate-500">Kepala Puskesmas Kepulauan Seribu Selatan</p>
              </div>
              <div>
                <p className="font-bold underline">{store.app_settings.headOfPuskesmasName}</p>
                <p className="text-[11px] font-mono text-slate-500">
                  NIP. {store.app_settings.headOfPuskesmasNip}
                </p>
              </div>
            </div>
          </div>
        </footer>
      </article>

      {/* Export History Log */}
      {store.monthly_reports.length > 0 && (
        <section className="no-print bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F1E3D] mb-3">
            <CheckCircle2 className="w-4 h-4 text-[#0D9488]" />
            <span>Riwayat Dokumen Laporan yang Pernah Dihasilkan</span>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {store.monthly_reports.slice(0, 6).map((rep) => (
              <div key={rep.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-medium text-slate-800">{rep.title}</span>
                  <span className="text-slate-500 ml-2">({rep.periodMonth})</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono">
                  <Clock className="w-3 h-3" />
                  <span>{rep.generatedByName}</span>
                  <span>·</span>
                  <span>{STATUS_LABELS_ID.approved}: {rep.approvedActivities}/{rep.totalActivities}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* PDF Preview Popup before Download */}
      <PdfPreviewModal
        preview={pdfPreview}
        title={`Pratinjau ${currentTypeObj.label} — ${periodInfo.label}`}
        onClose={() => {
          if (pdfPreview) pdfPreview.revoke();
          setPdfPreview(null);
        }}
        onDownloaded={() => notify('success', 'Dokumen laporan PDF berhasil diunduh.')}
      />

      {/* Lightweight Photo Lightbox */}
      {lightboxPhoto && (
        <div
          className="no-print fixed inset-0 z-[75] bg-slate-950/80 flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white rounded-2xl overflow-hidden max-w-2xl w-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0F1E3D] truncate">
                {lightboxPhoto.caption}
              </p>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Tutup foto"
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-slate-100 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxPhoto.src}
                alt={lightboxPhoto.caption}
                referrerPolicy="no-referrer"
                className="max-h-[75vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
