'use client';

import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  LineChart,
  Line,
} from 'recharts';
import {
  Users,
  ClipboardCheck,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Award,
  Filter,
  RotateCcw,
  MapPin,
  FileBarChart2,
} from 'lucide-react';
import { useApp } from './AppContext';
import { computeEmployeePerformance, getMonthDateRange } from '@/lib/scoring';
import {
  formatDuration,
  formatIndonesianDate,
  formatIndonesianMonth,
  getJakartaCurrentMonth,
  getJakartaDateParts,
  getJakartaTodayDate,
  INDONESIAN_MONTHS,
} from '@/lib/time';
import { ActivityStatusLabel, PredicateText, WorkerCategoryLabel } from './StatusText';

interface AdminDashboardProps {
  onNavigate: (tab: string) => void;
}

function getJakartaGreeting(): string {
  const { hour } = getJakartaDateParts();
  if (hour < 11) return 'Selamat Pagi';
  if (hour < 15) return 'Selamat Siang';
  if (hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export default function AdminDashboard({ onNavigate }: AdminDashboardProps) {
  const { store, session } = useApp();
  const today = getJakartaTodayDate();
  const currentMonth = getJakartaCurrentMonth();
  const [defaultYear, defaultMonthNum] = currentMonth.split('-');

  // Section 11 Required Filters
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterMonth, setFilterMonth] = useState<string>(defaultMonthNum);
  const [filterYear, setFilterYear] = useState<string>(defaultYear);
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterEmployeeId, setFilterEmployeeId] = useState<string>('all');
  const [filterLocationId, setFilterLocationId] = useState<string>('all');
  const [filterPicId, setFilterPicId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  const selectedMonthKey = `${filterYear}-${filterMonth}`;

  const pjlpEmployees = useMemo(() => {
    if (!store) return [];
    return store.employees.filter(
      (e) => e.isActive && (e.category === 'keamanan' || e.category === 'kebersihan')
    );
  }, [store]);

  const picEmployees = useMemo(() => {
    if (!store) return [];
    return store.employees.filter((e) => {
      const u = store.users.find((usr) => usr.id === e.userId);
      return u?.role === 'pic';
    });
  }, [store]);

  const filteredLogs = useMemo(() => {
    if (!store) return [];
    return store.activity_logs.filter((log) => {
      if (filterDate) {
        if (log.date !== filterDate) return false;
      } else {
        if (!log.date.startsWith(selectedMonthKey)) return false;
      }
      if (filterCategory !== 'all' && log.workerCategory !== filterCategory) return false;
      if (filterEmployeeId !== 'all' && log.employeeId !== filterEmployeeId) return false;
      if (filterLocationId !== 'all' && log.locationId !== filterLocationId) return false;
      if (filterPicId !== 'all' && log.picId !== filterPicId) return false;
      if (filterStatus !== 'all' && log.status !== filterStatus) return false;
      return true;
    });
  }, [
    store,
    filterDate,
    selectedMonthKey,
    filterCategory,
    filterEmployeeId,
    filterLocationId,
    filterPicId,
    filterStatus,
  ]);

  const scoresForPeriod = useMemo(() => {
    if (!store) return [];
    const { startDate, endDate } = getMonthDateRange(selectedMonthKey);
    return pjlpEmployees
      .filter((emp) => {
        if (filterCategory !== 'all' && emp.category !== filterCategory) return false;
        if (filterEmployeeId !== 'all' && emp.id !== filterEmployeeId) return false;
        if (filterLocationId !== 'all' && emp.locationId !== filterLocationId) return false;
        if (filterPicId !== 'all' && emp.picId !== filterPicId) return false;
        return true;
      })
      .map((emp) =>
        computeEmployeePerformance({
          employee: emp,
          logs: store.activity_logs,
          schedules: store.work_schedules,
          weights: store.app_settings.weights,
          periodType: 'monthly',
          periodKey: selectedMonthKey,
          startDate,
          endDate,
        })
      );
  }, [
    store,
    pjlpEmployees,
    selectedMonthKey,
    filterCategory,
    filterEmployeeId,
    filterLocationId,
    filterPicId,
  ]);

  if (!store) return null;

  const totalKeamanan = pjlpEmployees.filter((e) => e.category === 'keamanan').length;
  const totalKebersihan = pjlpEmployees.filter((e) => e.category === 'kebersihan').length;

  const activeDateForCheck = filterDate || today;
  const todayLogs = store.activity_logs.filter((l) => l.date === activeDateForCheck);
  const pendingCount = filteredLogs.filter(
    (l) => l.status === 'pending_validation' || l.status === 'submitted'
  ).length;
  const approvedCount = filteredLogs.filter((l) => l.status === 'approved').length;
  const rejectedCount = filteredLogs.filter((l) => l.status === 'rejected').length;

  const officersMissingToday = pjlpEmployees.filter((emp) => {
    const sched = store.work_schedules.find(
      (s) => s.employeeId === emp.id && s.date === activeDateForCheck
    );
    if (sched && sched.status !== 'scheduled') return false;
    return !store.activity_logs.some(
      (l) => l.employeeId === emp.id && l.date === activeDateForCheck
    );
  });

  const ratedScores = scoresForPeriod.filter((s) => s.validatedLogCount > 0);
  const avgScore =
    ratedScores.length > 0
      ? Math.round(
          (ratedScores.reduce((acc, s) => acc + s.finalScore, 0) / ratedScores.length) * 10
        ) / 10
      : 0;

  const dailyChartData = (() => {
    const map = new Map<string, { date: string; keamanan: number; kebersihan: number }>();
    for (const log of filteredLogs) {
      const shortDate = log.date.slice(8, 10) + '/' + log.date.slice(5, 7);
      const entry = map.get(log.date) || { date: shortDate, keamanan: 0, kebersihan: 0 };
      if (log.workerCategory === 'keamanan') entry.keamanan++;
      else entry.kebersihan++;
      map.set(log.date, entry);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
  })();

  const performanceChartData = scoresForPeriod.map((s) => ({
    name: s.employeeName.split(' ')[0],
    fullName: s.employeeName,
    nilai: s.finalScore,
    kesesuaian: s.complianceScore,
    kualitas: s.qualityScore,
  }));

  const categoryCompareData = [
    {
      kategori: 'Keamanan',
      disetujui: filteredLogs.filter(
        (l) => l.workerCategory === 'keamanan' && l.status === 'approved'
      ).length,
      menunggu: filteredLogs.filter(
        (l) =>
          l.workerCategory === 'keamanan' &&
          (l.status === 'pending_validation' || l.status === 'submitted')
      ).length,
      revisiTolak: filteredLogs.filter(
        (l) =>
          l.workerCategory === 'keamanan' &&
          (l.status === 'rejected' || l.status === 'needs_revision')
      ).length,
    },
    {
      kategori: 'Kebersihan',
      disetujui: filteredLogs.filter(
        (l) => l.workerCategory === 'kebersihan' && l.status === 'approved'
      ).length,
      menunggu: filteredLogs.filter(
        (l) =>
          l.workerCategory === 'kebersihan' &&
          (l.status === 'pending_validation' || l.status === 'submitted')
      ).length,
      revisiTolak: filteredLogs.filter(
        (l) =>
          l.workerCategory === 'kebersihan' &&
          (l.status === 'rejected' || l.status === 'needs_revision')
      ).length,
    },
  ];

  const locationRecap = store.locations
    .filter((loc) => loc.isActive)
    .map((loc) => {
      const locEmps = pjlpEmployees.filter((e) => e.locationId === loc.id);
      const locLogs = filteredLogs.filter((l) => l.locationId === loc.id);
      const locApproved = locLogs.filter((l) => l.status === 'approved').length;
      const locDuration = locLogs.reduce((acc, l) => acc + l.durationMinutes, 0);
      return {
        ...loc,
        employeeCount: locEmps.length,
        totalLogs: locLogs.length,
        approvedLogs: locApproved,
        totalDuration: locDuration,
      };
    });

  const resetFilters = () => {
    setFilterDate('');
    setFilterMonth(defaultMonthNum);
    setFilterYear(defaultYear);
    setFilterCategory('all');
    setFilterEmployeeId('all');
    setFilterLocationId('all');
    setFilterPicId('all');
    setFilterStatus('all');
  };

  const kpiCards = [
    {
      label: 'Total PJLP Keamanan',
      value: String(totalKeamanan),
      caption: 'Personel aktif terdaftar',
      Icon: Users,
      iconBg: 'bg-[#0F1E3D]/[0.07] text-[#0F1E3D]',
      valueColor: 'text-[#0F1E3D]',
    },
    {
      label: 'Total PJLP Kebersihan',
      value: String(totalKebersihan),
      caption: 'Personel aktif terdaftar',
      Icon: Users,
      iconBg: 'bg-[#0D9488]/10 text-[#0D9488]',
      valueColor: 'text-[#0F1E3D]',
    },
    {
      label: 'Aktivitas Hari Ini',
      value: String(todayLogs.length),
      caption: `Tanggal ${activeDateForCheck}`,
      Icon: ClipboardCheck,
      iconBg: 'bg-blue-50 text-blue-700',
      valueColor: 'text-[#0F1E3D]',
    },
    {
      label: 'Menunggu Validasi',
      value: String(pendingCount),
      caption: 'Perlu pemeriksaan PIC',
      Icon: Clock,
      iconBg: 'bg-amber-50 text-amber-700',
      valueColor: 'text-amber-700',
    },
    {
      label: 'Aktivitas Disetujui',
      value: String(approvedCount),
      caption: 'Terkunci & tervalidasi',
      Icon: CheckCircle2,
      iconBg: 'bg-teal-50 text-[#0F766E]',
      valueColor: 'text-[#0F766E]',
    },
    {
      label: 'Aktivitas Ditolak',
      value: String(rejectedCount),
      caption: 'Pada periode filter',
      Icon: XCircle,
      iconBg: 'bg-red-50 text-red-700',
      valueColor: 'text-red-700',
    },
    {
      label: 'Belum Mengisi Jurnal',
      value: String(officersMissingToday.length),
      caption: `Terjadwal (${activeDateForCheck})`,
      Icon: AlertTriangle,
      iconBg: 'bg-orange-50 text-orange-700',
      valueColor: 'text-orange-700',
    },
    {
      label: 'Rata-Rata Nilai Kinerja',
      value: avgScore > 0 ? avgScore.toFixed(1) : '-',
      caption: `Dari ${ratedScores.length} petugas tervalidasi`,
      Icon: Award,
      iconBg: 'bg-[#0D9488]/10 text-[#0F766E]',
      valueColor: 'text-[#0F1E3D]',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Navy Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B1730] via-[#0F1E3D] to-[#152D57] text-white p-6 sm:p-7 shadow-md">
        <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-[#0D9488]/20 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div>
            <p className="text-xs font-medium text-[#5EEAD4]">
              {getJakartaGreeting()}, {session?.fullName || 'Admin Kepegawaian'} ·{' '}
              {formatIndonesianDate(today, true)}
            </p>
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight mt-1 text-balance">
              Dashboard Monitoring Kepegawaian PJLP
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1.5">
              Puskesmas Kepulauan Seribu Selatan · Periode{' '}
              {filterDate ? filterDate : formatIndonesianMonth(selectedMonthKey)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('validasi')}
              className="h-10 px-4 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4 text-[#5EEAD4]" />
              <span>Antrean Validasi ({pendingCount})</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('laporan')}
              className="h-10 px-4 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shadow-sm cursor-pointer"
            >
              <FileBarChart2 className="w-4 h-4" />
              <span>Buat Laporan SPJ</span>
            </button>
          </div>
        </div>
      </section>

      {/* Filter Toolbar (All 8 requested Admin filters) */}
      <section className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F1E3D]">
            <Filter className="w-3.5 h-3.5 text-[#0D9488]" />
            <span>Filter Monitoring</span>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0F1E3D] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Atur Ulang</span>
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Tanggal</label>
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="w-full h-9 px-2 text-xs bg-white border border-slate-300/90 rounded-lg text-slate-800 focus:outline-none focus:border-[#0D9488]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Bulan</label>
            <select
              value={filterMonth}
              onChange={(e) => {
                setFilterMonth(e.target.value);
                setFilterDate('');
              }}
              className="w-full h-9 px-2 text-xs bg-white border border-slate-300/90 rounded-lg text-slate-800 focus:outline-none focus:border-[#0D9488]"
            >
              {INDONESIAN_MONTHS.map((m, idx) => (
                <option key={m} value={String(idx + 1).padStart(2, '0')}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Tahun</label>
            <select
              value={filterYear}
              onChange={(e) => {
                setFilterYear(e.target.value);
                setFilterDate('');
              }}
              className="w-full h-9 px-2 text-xs bg-white border border-slate-300/90 rounded-lg text-slate-800 font-mono focus:outline-none focus:border-[#0D9488]"
            >
              {[2025, 2026, 2027].map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Jenis Petugas
            </label>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="w-full h-9 px-2 text-xs bg-white border border-slate-300/90 rounded-lg text-slate-800 focus:outline-none focus:border-[#0D9488]"
            >
              <option value="all">Semua</option>
              <option value="keamanan">Keamanan</option>
              <option value="kebersihan">Kebersihan</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Nama Petugas
            </label>
            <select
              value={filterEmployeeId}
              onChange={(e) => setFilterEmployeeId(e.target.value)}
              className="w-full h-9 px-2 text-xs bg-white border border-slate-300/90 rounded-lg text-slate-800 focus:outline-none focus:border-[#0D9488]"
            >
              <option value="all">Semua Petugas</option>
              {pjlpEmployees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Lokasi Kerja
            </label>
            <select
              value={filterLocationId}
              onChange={(e) => setFilterLocationId(e.target.value)}
              className="w-full h-9 px-2 text-xs bg-white border border-slate-300/90 rounded-lg text-slate-800 focus:outline-none focus:border-[#0D9488]"
            >
              <option value="all">Semua Lokasi</option>
              {store.locations
                .filter((l) => l.isActive)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">PIC</label>
            <select
              value={filterPicId}
              onChange={(e) => setFilterPicId(e.target.value)}
              className="w-full h-9 px-2 text-xs bg-white border border-slate-300/90 rounded-lg text-slate-800 focus:outline-none focus:border-[#0D9488]"
            >
              <option value="all">Semua PIC</option>
              {picEmployees.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Status</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full h-9 px-2 text-xs bg-white border border-slate-300/90 rounded-lg text-slate-800 focus:outline-none focus:border-[#0D9488]"
            >
              <option value="all">Semua Status</option>
              <option value="draft">Draft</option>
              <option value="pending_validation">Menunggu Validasi</option>
              <option value="approved">Disetujui</option>
              <option value="needs_revision">Perlu Perbaikan</option>
              <option value="rejected">Ditolak</option>
            </select>
          </div>
        </div>
      </section>

      {/* 8 Elevated KPI Metrics Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="surface-card rounded-2xl p-4 sm:p-5 hover:border-slate-300 transition-colors"
          >
            <div className="flex items-start justify-between gap-2 mb-3">
              <span className="text-xs font-medium text-slate-500 leading-snug">{card.label}</span>
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}
              >
                <card.Icon className="w-4 h-4" />
              </div>
            </div>
            <p className={`text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight ${card.valueColor}`}>
              {card.value}
            </p>
            <p className="text-[11px] text-slate-500 mt-1.5">{card.caption}</p>
          </div>
        ))}
      </section>

      {/* Analytics Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-[#0F1E3D]">Grafik Aktivitas Harian</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Jumlah catatan jurnal harian petugas keamanan dan kebersihan
            </p>
          </div>
          <div className="h-64 w-full">
            {dailyChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      fontSize: 12,
                      borderRadius: 12,
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 10px 25px -10px rgba(15,30,61,0.18)',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="keamanan" name="Keamanan" fill="#0F1E3D" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="kebersihan" name="Kebersihan" fill="#0D9488" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Belum ada catatan aktivitas pada periode filter ini.
              </div>
            )}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-[#0F1E3D]">Grafik Kinerja Bulanan Petugas</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Nilai akhir, kesesuaian tugas, dan kualitas berdasarkan validasi PIC
            </p>
          </div>
          <div className="h-64 w-full">
            {performanceChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={performanceChartData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      fontSize: 12,
                      borderRadius: 12,
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 10px 25px -10px rgba(15,30,61,0.18)',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="nilai"
                    name="Nilai Akhir"
                    stroke="#0F1E3D"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#0F1E3D' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="kualitas"
                    name="Kualitas PIC"
                    stroke="#0D9488"
                    strokeWidth={2}
                    dot={{ r: 3.5, fill: '#0D9488' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Belum ada petugas PJLP terdaftar untuk dinilai.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Comparison & Location Recap Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 surface-card rounded-2xl p-5 sm:p-6">
          <h2 className="text-sm font-bold text-[#0F1E3D]">
            Perbandingan Keamanan &amp; Kebersihan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Distribusi status validasi berdasarkan kategori petugas
          </p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryCompareData}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="kategori"
                  tick={{ fontSize: 12, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="disetujui" name="Disetujui" fill="#0D9488" radius={[6, 6, 0, 0]} />
                <Bar dataKey="menunggu" name="Menunggu" fill="#D97706" radius={[6, 6, 0, 0]} />
                <Bar
                  dataKey="revisiTolak"
                  name="Revisi / Ditolak"
                  fill="#DC2626"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 surface-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-[#0F1E3D]">
                Rekap Berdasarkan Lokasi Penempatan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Sebaran personel, aktivitas, dan total jam kerja per unit pelayanan
              </p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-[#0D9488]/10 text-[#0D9488] flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">Lokasi Penempatan</th>
                  <th className="py-2.5 px-3 text-right">PJLP</th>
                  <th className="py-2.5 px-3 text-right">Total Jurnal</th>
                  <th className="py-2.5 px-3 text-right">Disetujui</th>
                  <th className="py-2.5 pl-3 text-right">Total Durasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {locationRecap.map((loc) => (
                  <tr key={loc.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-slate-900">{loc.name}</p>
                      <p className="text-[11px] text-slate-500">{loc.islandArea}</p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {loc.employeeCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {loc.totalLogs}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F766E] font-semibold">
                      {loc.approvedLogs}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono tabular-nums text-slate-700">
                      {formatDuration(loc.totalDuration)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Officers Missing Today + Recent Activity Logs */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 surface-card rounded-2xl p-5 sm:p-6">
          <h2 className="text-sm font-bold text-[#0F1E3D]">
            Petugas Belum Mengisi Jurnal ({activeDateForCheck})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Mengecualikan petugas dengan jadwal libur, cuti, izin, atau lepas piket
          </p>
          {officersMissingToday.length === 0 ? (
            <p className="text-xs text-[#0F766E] font-medium py-4">
              Seluruh petugas terjadwal telah mengisi jurnal pada tanggal ini.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {officersMissingToday.map((emp) => {
                const loc = store.locations.find((l) => l.id === emp.locationId);
                return (
                  <li key={emp.id} className="py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {emp.fullName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{loc?.name || '-'}</p>
                    </div>
                    <WorkerCategoryLabel category={emp.category} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="lg:col-span-8 surface-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-[#0F1E3D]">Aktivitas Terbaru (Sesuai Filter)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Menampilkan {Math.min(8, filteredLogs.length)} dari {filteredLogs.length} catatan
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('penilaian')}
              className="text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] cursor-pointer"
            >
              Lihat Penilaian Lengkap
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">Tanggal</th>
                  <th className="py-2.5 px-3">Petugas</th>
                  <th className="py-2.5 px-3">Aktivitas</th>
                  <th className="py-2.5 px-3 text-right">Waktu</th>
                  <th className="py-2.5 pl-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredLogs.slice(0, 8).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 pr-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {log.date}
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-slate-900">{log.employeeName}</p>
                      <p className="text-[11px] text-slate-500">{log.locationName}</p>
                    </td>
                    <td className="py-3 px-3">
                      <p className="text-slate-800 font-medium">{log.categoryName}</p>
                      <p className="text-[11px] text-slate-500 line-clamp-1">{log.description}</p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {log.startTime}–{log.endTime}
                      {log.crossesMidnight ? ' +1h' : ''}
                    </td>
                    <td className="py-3 pl-3">
                      <ActivityStatusLabel status={log.status} isLocked={log.isLocked} />
                    </td>
                  </tr>
                ))}
                {filteredLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                      Tidak ada aktivitas yang cocok dengan filter saat ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Quick Scoreboard Summary */}
      {scoresForPeriod.length > 0 && (
        <section className="surface-card rounded-2xl p-5 sm:p-6">
          <h2 className="text-sm font-bold text-[#0F1E3D] mb-3.5">
            Ringkasan Predikat Kinerja — {formatIndonesianMonth(selectedMonthKey)}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">Nama Petugas</th>
                  <th className="py-2.5 px-3">Kategori</th>
                  <th className="py-2.5 px-3 text-right">Tervalidasi</th>
                  <th className="py-2.5 px-3 text-right">Nilai Akhir</th>
                  <th className="py-2.5 pl-3">Predikat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {scoresForPeriod.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 pr-3 font-semibold text-slate-900">{s.employeeName}</td>
                    <td className="py-3 px-3">
                      <WorkerCategoryLabel category={s.workerCategory} />
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {s.validatedLogCount} kegiatan
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#0F1E3D]">
                      {s.validatedLogCount > 0 ? s.finalScore.toFixed(1) : '-'}
                    </td>
                    <td className="py-3 pl-3">
                      <PredicateText predicate={s.predicate} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
