'use client';

import React, { useMemo, useState } from 'react';
import {
  Award,
  SlidersHorizontal,
  Save,
  AlertCircle,
  Info,
  ClipboardCheck,
  Edit3,
  Plus,
  X,
  CheckCircle2,
  UserCheck,
} from 'lucide-react';
import { useApp } from './AppContext';
import { Employee, ScoringWeights } from '@/lib/types';
import {
  computeEmployeePerformance,
  getEvaluationCategoryStatus,
  getMonthDateRange,
} from '@/lib/scoring';
import {
  canSupervisorAccessEmployee,
  updateAppSettings,
  upsertEmployeeEvaluation,
} from '@/lib/db';
import {
  formatIndonesianDate,
  formatIndonesianMonth,
  getJakartaCurrentMonth,
  getJakartaTodayDate,
  getWeekRange,
} from '@/lib/time';
import {
  EvaluationStatusLabel,
  PredicateText,
  WorkerCategoryLabel,
} from './StatusText';

type PerformanceTab = 'formal' | 'scoring';

export default function PerformanceModule() {
  const { store, session, updateStore, notify } = useApp();
  const today = getJakartaTodayDate();
  const currentMonth = getJakartaCurrentMonth();

  const [activeTab, setActiveTab] = useState<PerformanceTab>('formal');
  const [periodType, setPeriodType] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Formal 3-criteria Evaluation Form State
  const [evalFormOpen, setEvalFormOpen] = useState<boolean>(false);
  const [evalId, setEvalId] = useState<string | undefined>(undefined);
  const [evalEmployeeId, setEvalEmployeeId] = useState<string>('');
  const [evalDate, setEvalDate] = useState<string>(today);
  const [disiplinScore, setDisiplinScore] = useState<number>(85);
  const [tanggungJawabScore, setTanggungJawabScore] = useState<number>(85);
  const [kepatuhanScore, setKepatuhanScore] = useState<number>(85);
  const [evalNotes, setEvalNotes] = useState<string>('');
  const [savingEval, setSavingEval] = useState<boolean>(false);

  // Admin Weight Configurator State
  const [editingWeights, setEditingWeights] = useState<boolean>(false);
  const [weightDraft, setWeightDraft] = useState<ScoringWeights>(
    store?.app_settings.weights || {
      completeness: 20,
      compliance: 30,
      timeliness: 20,
      quality: 20,
      discipline: 10,
    }
  );
  const [weightError, setWeightError] = useState<string | null>(null);

  const visibleEmployees = useMemo(() => {
    if (!store || !session) return [];
    let list = store.employees.filter(
      (e) =>
        e.isActive &&
        (e.category === 'keamanan' || e.category === 'kebersihan') &&
        canSupervisorAccessEmployee(store, session, e)
    );
    if (categoryFilter !== 'all') {
      list = list.filter((e) => e.category === categoryFilter);
    }
    return list;
  }, [store, session, categoryFilter]);

  const periodRange = useMemo(() => {
    if (periodType === 'daily') {
      return {
        periodKey: selectedDate,
        startDate: selectedDate,
        endDate: selectedDate,
        label: formatIndonesianDate(selectedDate, true),
      };
    }
    if (periodType === 'weekly') {
      const w = getWeekRange(selectedDate);
      return {
        periodKey: w.weekKey,
        startDate: w.start,
        endDate: w.end,
        label: `Minggu ${w.start} s/d ${w.end}`,
      };
    }
    const m = getMonthDateRange(selectedMonth);
    return {
      periodKey: selectedMonth,
      startDate: m.startDate,
      endDate: m.endDate,
      label: formatIndonesianMonth(selectedMonth),
    };
  }, [periodType, selectedDate, selectedMonth]);

  const computedScores = useMemo(() => {
    if (!store) return [];
    return visibleEmployees
      .map((emp) =>
        computeEmployeePerformance({
          employee: emp,
          logs: store.activity_logs,
          schedules: store.work_schedules,
          weights: store.app_settings.weights,
          periodType,
          periodKey: periodRange.periodKey,
          startDate: periodRange.startDate,
          endDate: periodRange.endDate,
        })
      )
      .sort((a, b) => b.finalScore - a.finalScore);
  }, [store, visibleEmployees, periodType, periodRange]);

  const monthEvaluations = useMemo(() => {
    if (!store) return [];
    return (store.employee_evaluations || []).filter((ev) => ev.periodMonth === selectedMonth);
  }, [store, selectedMonth]);

  if (!store || !session) return null;

  const canEvaluate =
    session.role === 'admin' || session.role === 'pic' || session.role === 'kapustu';

  const weights = store.app_settings.weights;
  const draftSum =
    weightDraft.completeness +
    weightDraft.compliance +
    weightDraft.timeliness +
    weightDraft.quality +
    weightDraft.discipline;

  const rated = computedScores.filter((s) => s.validatedLogCount > 0);
  const averageAll =
    rated.length > 0
      ? Math.round((rated.reduce((acc, s) => acc + s.finalScore, 0) / rated.length) * 10) / 10
      : 0;

  const loadEvalDraftForEmployee = (empId: string) => {
    const existing = monthEvaluations.find((ev) => ev.employeeId === empId);
    setEvalEmployeeId(empId);
    if (existing) {
      setEvalId(existing.id);
      setEvalDate(existing.evaluationDate || today);
      setDisiplinScore(existing.disiplinKehadiran);
      setTanggungJawabScore(existing.tanggungJawabPenyelesaian);
      setKepatuhanScore(existing.kepatuhanKewajibanLarangan);
      setEvalNotes(existing.notes || '');
    } else {
      setEvalId(undefined);
      setEvalDate(today);
      setDisiplinScore(85);
      setTanggungJawabScore(85);
      setKepatuhanScore(85);
      setEvalNotes('');
    }
  };

  const openEvalForm = (emp?: Employee) => {
    const target = emp || visibleEmployees[0];
    if (!target) {
      notify('error', 'Belum ada pegawai PJLP aktif di unit tanggung jawab Anda.');
      return;
    }
    loadEvalDraftForEmployee(target.id);
    setEvalFormOpen(true);
  };

  const handleSaveEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalEmployeeId) {
      notify('error', 'Pilih pegawai PJLP yang akan dinilai.');
      return;
    }
    setSavingEval(true);
    const res = await upsertEmployeeEvaluation(store, session, {
      id: evalId,
      employeeId: evalEmployeeId,
      periodMonth: selectedMonth,
      evaluationDate: evalDate,
      disiplinKehadiran: disiplinScore,
      tanggungJawabPenyelesaian: tanggungJawabScore,
      kepatuhanKewajibanLarangan: kepatuhanScore,
      notes: evalNotes,
    });
    setSavingEval(false);
    if (!res.ok) {
      notify('error', res.error);
      return;
    }
    updateStore(res.store);
    setEvalFormOpen(false);
    notify(
      'success',
      `Penilaian pegawai ${res.evaluation.employeeName} (${formatIndonesianMonth(selectedMonth)}) berhasil disimpan.`
    );
  };

  const handleSaveWeights = async () => {
    setWeightError(null);
    if (draftSum !== 100) {
      setWeightError(`Total bobot harus tepat 100% (saat ini ${draftSum}%).`);
      return;
    }
    const res = await updateAppSettings(store, session, {
      ...store.app_settings,
      weights: weightDraft,
    });
    if (!res.ok) {
      setWeightError(res.error);
      return;
    }
    updateStore(res.store);
    setEditingWeights(false);
    notify('success', 'Bobot indikator penilaian kinerja berhasil diperbarui.');
  };

  const liveAvg = Math.round(((disiplinScore + tanggungJawabScore + kepatuhanScore) / 3) * 10) / 10;
  const liveOverallStatus = getEvaluationCategoryStatus(liveAvg);

  const evaluatedCount = visibleEmployees.filter((emp) =>
    monthEvaluations.some((ev) => ev.employeeId === emp.id)
  ).length;
  const baikCount = visibleEmployees.filter((emp) => {
    const ev = monthEvaluations.find((item) => item.employeeId === emp.id);
    return ev?.overallStatus === 'Baik';
  }).length;
  const burukCount = visibleEmployees.filter((emp) => {
    const ev = monthEvaluations.find((item) => item.employeeId === emp.id);
    return ev?.overallStatus === 'Buruk';
  }).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1E3D] tracking-tight">
            {session.role === 'kapustu'
              ? 'Penilaian Pegawai PJLP (Kapustu Pembantu)'
              : 'Penilaian Pegawai & Kinerja PJLP'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Form evaluasi resmi 3 kriteria utama (≥ 75 Baik, &lt; 75 Buruk) serta rekap nilai
            jurnal harian tervalidasi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'formal' && canEvaluate && (
            <button
              type="button"
              onClick={() => openEvalForm()}
              className="h-10 px-4 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-2 whitespace-nowrap cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Isi Form Penilaian Pegawai</span>
            </button>
          )}
          {activeTab === 'scoring' && session.role === 'admin' && (
            <button
              type="button"
              onClick={() => {
                setWeightDraft(store.app_settings.weights);
                setWeightError(null);
                setEditingWeights((v) => !v);
              }}
              className="h-10 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-[#0F1E3D] text-xs font-semibold rounded-lg inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#0D9488]" />
              <span>Atur Bobot Penilaian</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode Tab Switcher */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('formal')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            activeTab === 'formal'
              ? 'bg-white text-[#0F1E3D] shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ClipboardCheck className="w-3.5 h-3.5 text-[#0D9488]" />
          <span>Form Penilaian Pegawai (3 Kriteria)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('scoring')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            activeTab === 'scoring'
              ? 'bg-white text-[#0F1E3D] shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Award className="w-3.5 h-3.5 text-[#0F1E3D]" />
          <span>Skor Kinerja Jurnal Harian</span>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: FORM PENILAIAN PEGAWAI (3 KRITERIA RESMI)                      */}
      {/* ===================================================================== */}
      {activeTab === 'formal' && (
        <div className="space-y-5">
          {/* Month + Category Filter Bar */}
          <section className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Bulan Periode Penilaian
                </label>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-800"
                />
              </div>

              {session.role !== 'petugas' && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Kategori PJLP
                  </label>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
                  >
                    <option value="all">Semua Kategori</option>
                    <option value="keamanan">Keamanan</option>
                    <option value="kebersihan">Kebersihan</option>
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 text-center sm:text-left">
              <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-[11px] text-slate-500">Sudah Dinilai</p>
                <p className="text-sm font-bold font-mono text-[#0F1E3D]">
                  {evaluatedCount} / {visibleEmployees.length}
                </p>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-[#F0FDFA] border border-[#99F6E4]">
                <p className="text-[11px] text-[#0F766E]">Predikat Baik</p>
                <p className="text-sm font-bold font-mono text-[#0F766E]">{baikCount}</p>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200">
                <p className="text-[11px] text-red-700">Predikat Buruk</p>
                <p className="text-sm font-bold font-mono text-red-700">{burukCount}</p>
              </div>
            </div>
          </section>

          {/* Threshold & Criteria Info */}
          <section className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5 text-slate-600">
              <UserCheck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#0F1E3D]">
                  Standar Penilaian Pegawai PJLP Puskesmas Kepulauan Seribu Selatan
                </p>
                <p className="mt-0.5 leading-relaxed">
                  Penilaian oleh <strong>Kapustu Pembantu / PIC / Admin</strong> meliputi 3 aspek:{' '}
                  <strong>1) Disiplin Kehadiran</strong>,{' '}
                  <strong>2) Tanggung Jawab Penyelesaian Pekerjaan</strong>, dan{' '}
                  <strong>3) Kepatuhan Terhadap Kewajiban dan Larangan</strong>.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 shrink-0 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2">
              <div className="text-right">
                <p className="text-[11px] text-slate-500">Batas Kelulusan</p>
                <p className="font-bold font-mono text-[#0F1E3D]">Skor 75</p>
              </div>
              <div className="h-7 w-px bg-slate-200" />
              <div className="space-y-0.5 text-[11px] font-semibold">
                <p className="text-[#0F766E]">≥ 75 : BAIK</p>
                <p className="text-red-700">&lt; 75 : BURUK</p>
              </div>
            </div>
          </section>

          {/* FORM PENILAIAN PEGAWAI PANEL */}
          {evalFormOpen && canEvaluate && (
            <form
              onSubmit={handleSaveEvaluation}
              className="bg-white border-2 border-[#0D9488]/40 rounded-xl p-5 sm:p-6 shadow-sm space-y-5"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
                <div>
                  <h2 className="text-base font-bold text-[#0F1E3D]">
                    Form Penilaian Pegawai PJLP — {formatIndonesianMonth(selectedMonth)}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Masukkan nilai 0–100 untuk masing-masing kategori. Nilai ≥ 75 berstatus Baik dan
                    nilai &lt; 75 berstatus Buruk.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEvalFormOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  aria-label="Tutup form penilaian"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Pilih Pegawai PJLP yang Dinilai
                  </label>
                  <select
                    required
                    value={evalEmployeeId}
                    onChange={(e) => loadEvalDraftForEmployee(e.target.value)}
                    className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-slate-900 font-medium"
                  >
                    {visibleEmployees.map((emp) => {
                      const loc = store.locations.find((l) => l.id === emp.locationId);
                      return (
                        <option key={emp.id} value={emp.id}>
                          {emp.fullName} ({emp.category.toUpperCase()} · {loc?.name || '-'})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Tanggal Penilaian
                  </label>
                  <input
                    type="date"
                    required
                    value={evalDate}
                    onChange={(e) => setEvalDate(e.target.value)}
                    className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg font-mono text-slate-900"
                  />
                </div>
              </div>

              {/* 3 MANDATORY EVALUATION CRITERIA */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Criterion 1 */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Kriteria 1
                      </span>
                      <h3 className="text-xs font-bold text-[#0F1E3D] mt-0.5">
                        DISIPLIN KEHADIRAN
                      </h3>
                    </div>
                    <EvaluationStatusLabel status={getEvaluationCategoryStatus(disiplinScore)} />
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={disiplinScore}
                      onChange={(e) => setDisiplinScore(Number(e.target.value))}
                      className="flex-1 accent-[#0D9488] cursor-pointer"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      required
                      value={disiplinScore}
                      onChange={(e) =>
                        setDisiplinScore(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                      }
                      className="w-16 h-9 px-2 text-center text-sm font-mono font-bold bg-white border border-slate-300 rounded-lg text-[#0F1E3D]"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Ketepatan jam hadir, absensi shift, dan kepatuhan jadwal piket.
                  </p>
                </div>

                {/* Criterion 2 */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Kriteria 2
                      </span>
                      <h3 className="text-xs font-bold text-[#0F1E3D] mt-0.5">
                        TANGGUNG JAWAB PENYELESAIAN PEKERJAAN
                      </h3>
                    </div>
                    <EvaluationStatusLabel
                      status={getEvaluationCategoryStatus(tanggungJawabScore)}
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={tanggungJawabScore}
                      onChange={(e) => setTanggungJawabScore(Number(e.target.value))}
                      className="flex-1 accent-[#0D9488] cursor-pointer"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      required
                      value={tanggungJawabScore}
                      onChange={(e) =>
                        setTanggungJawabScore(
                          Math.max(0, Math.min(100, Number(e.target.value) || 0))
                        )
                      }
                      className="w-16 h-9 px-2 text-center text-sm font-mono font-bold bg-white border border-slate-300 rounded-lg text-[#0F1E3D]"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Ketuntasan tugas harian, kerapian hasil kerja, dan kelengkapan bukti laporan.
                  </p>
                </div>

                {/* Criterion 3 */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Kriteria 3
                      </span>
                      <h3 className="text-xs font-bold text-[#0F1E3D] mt-0.5">
                        KEPATUHAN TERHADAP KEWAJIBAN DAN LARANGAN
                      </h3>
                    </div>
                    <EvaluationStatusLabel status={getEvaluationCategoryStatus(kepatuhanScore)} />
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={kepatuhanScore}
                      onChange={(e) => setKepatuhanScore(Number(e.target.value))}
                      className="flex-1 accent-[#0D9488] cursor-pointer"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      required
                      value={kepatuhanScore}
                      onChange={(e) =>
                        setKepatuhanScore(
                          Math.max(0, Math.min(100, Number(e.target.value) || 0))
                        )
                      }
                      className="w-16 h-9 px-2 text-center text-sm font-mono font-bold bg-white border border-slate-300 rounded-lg text-[#0F1E3D]"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Kepatuhan SOP Puskesmas, seragam/APD, etika pelayanan, dan bebas pelanggaran.
                  </p>
                </div>
              </div>

              {/* Overall Live Summary & Notes */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-8">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Catatan Evaluasi &amp; Rekomendasi Pembinaan
                  </label>
                  <textarea
                    rows={3}
                    value={evalNotes}
                    onChange={(e) => setEvalNotes(e.target.value)}
                    placeholder="Contoh: Petugas hadir tepat waktu sesuai shift, menyelesaikan tugas patroli/kebersihan sesuai SOP, dan responsif terhadap arahan Kapustu."
                    className="w-full p-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>

                <div
                  className={`lg:col-span-4 p-4 rounded-xl border ${
                    liveOverallStatus === 'Baik'
                      ? 'bg-[#F0FDFA] border-[#99F6E4]'
                      : 'bg-red-50 border-red-200'
                  }`}
                >
                  <p className="text-[11px] font-medium text-slate-600">
                    Rata-Rata &amp; Status Keseluruhan
                  </p>
                  <div className="flex items-center justify-between mt-1.5">
                    <span className="text-2xl font-bold font-mono text-[#0F1E3D]">
                      {liveAvg.toFixed(1)}
                    </span>
                    <EvaluationStatusLabel status={liveOverallStatus} />
                  </div>
                  <p className="text-[11px] text-slate-600 mt-2">
                    Penilai: <strong>{session.fullName}</strong> ({session.role.toUpperCase()})
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEvalFormOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEval}
                  className="h-10 px-5 bg-[#0F1E3D] hover:bg-[#172B54] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#14B8A6]" />
                  <span>{savingEval ? 'Menyimpan...' : 'Simpan Penilaian Pegawai'}</span>
                </button>
              </div>
            </form>
          )}

          {/* OFFICIAL EVALUATIONS TABLE */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#0D9488]" />
                <h2 className="text-sm font-semibold text-[#0F1E3D]">
                  Daftar Penilaian Pegawai PJLP — {formatIndonesianMonth(selectedMonth)}
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-500">
                {visibleEmployees.length} pegawai
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-3 px-4">Pegawai &amp; Lokasi</th>
                    <th className="py-3 px-3">Kategori</th>
                    <th className="py-3 px-3">Disiplin Kehadiran</th>
                    <th className="py-3 px-3">Tanggung Jawab Pekerjaan</th>
                    <th className="py-3 px-3">Kepatuhan Kewajiban &amp; Larangan</th>
                    <th className="py-3 px-3">Rata-Rata &amp; Hasil</th>
                    <th className="py-3 px-3">Penilai &amp; Catatan</th>
                    {canEvaluate && <th className="py-3 px-4 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {visibleEmployees.map((emp) => {
                    const loc = store.locations.find((l) => l.id === emp.locationId);
                    const ev = monthEvaluations.find((item) => item.employeeId === emp.id);
                    return (
                      <tr key={emp.id} className="hover:bg-slate-50 align-top">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{emp.fullName}</p>
                          <p className="text-[11px] text-slate-500">
                            {emp.employeeCode} · {loc?.name || '-'}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <WorkerCategoryLabel
                            category={emp.category === 'kebersihan' ? 'kebersihan' : 'keamanan'}
                          />
                        </td>
                        <td className="py-3 px-3">
                          {ev ? (
                            <div className="space-y-0.5">
                              <span className="font-mono font-bold text-slate-900">
                                {ev.disiplinKehadiran}
                              </span>
                              <div>
                                <EvaluationStatusLabel status={ev.disiplinStatus} />
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Belum dinilai</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {ev ? (
                            <div className="space-y-0.5">
                              <span className="font-mono font-bold text-slate-900">
                                {ev.tanggungJawabPenyelesaian}
                              </span>
                              <div>
                                <EvaluationStatusLabel status={ev.tanggungJawabStatus} />
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Belum dinilai</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {ev ? (
                            <div className="space-y-0.5">
                              <span className="font-mono font-bold text-slate-900">
                                {ev.kepatuhanKewajibanLarangan}
                              </span>
                              <div>
                                <EvaluationStatusLabel status={ev.kepatuhanStatus} />
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Belum dinilai</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {ev ? (
                            <div className="space-y-0.5">
                              <span className="font-mono font-bold text-sm text-[#0F1E3D]">
                                {ev.averageScore.toFixed(1)}
                              </span>
                              <div>
                                <EvaluationStatusLabel status={ev.overallStatus} />
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 px-3 max-w-xs">
                          {ev ? (
                            <div className="space-y-0.5">
                              <p className="font-semibold text-slate-800">
                                {ev.evaluatorName}{' '}
                                <span className="text-[10px] uppercase text-slate-500">
                                  ({ev.evaluatorRole})
                                </span>
                              </p>
                              <p className="text-[11px] text-slate-500 font-mono">
                                {formatIndonesianDate(ev.evaluationDate, false)}
                              </p>
                              {ev.notes && (
                                <p className="text-[11px] text-slate-600 line-clamp-2">
                                  {ev.notes}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              Menunggu penilaian Kapustu / PIC
                            </span>
                          )}
                        </td>
                        {canEvaluate && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEvalForm(emp)}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                                ev
                                  ? 'border border-slate-300 text-[#0F1E3D] hover:bg-slate-100'
                                  : 'bg-[#0D9488] hover:bg-[#0F766E] text-white'
                              }`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{ev ? 'Edit Nilai' : 'Isi Nilai'}</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {visibleEmployees.length === 0 && (
                    <tr>
                      <td
                        colSpan={canEvaluate ? 8 : 7}
                        className="py-10 text-center text-xs text-slate-500"
                      >
                        Belum ada pegawai PJLP pada cakupan unit Anda.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: EXISTING DAILY/WEEKLY/MONTHLY JOURNAL PERFORMANCE SCOREBOARD   */}
      {/* ===================================================================== */}
      {activeTab === 'scoring' && (
        <div className="space-y-5">
          {/* Admin Weight Configurator */}
          {editingWeights && session.role === 'admin' && (
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#0F1E3D]">
                    Pengaturan Bobot Penilaian Kinerja (Total Wajib 100%)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Perubahan bobot langsung diterapkan pada perhitungan nilai seluruh petugas
                  </p>
                </div>
                <span
                  className={`text-sm font-mono font-bold ${
                    draftSum === 100 ? 'text-[#0F766E]' : 'text-red-700'
                  }`}
                >
                  Total: {draftSum}%
                </span>
              </div>

              {weightError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{weightError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                {(
                  [
                    { key: 'completeness', label: 'Kelengkapan Jurnal' },
                    { key: 'compliance', label: 'Kesesuaian Tugas (PIC)' },
                    { key: 'timeliness', label: 'Ketepatan Waktu' },
                    { key: 'quality', label: 'Kualitas Hasil (PIC)' },
                    { key: 'discipline', label: 'Kedisiplinan Pelaporan' },
                  ] as const
                ).map((item) => (
                  <div key={item.key}>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {item.label} (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={weightDraft[item.key]}
                      onChange={(e) =>
                        setWeightDraft((prev) => ({
                          ...prev,
                          [item.key]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingWeights(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveWeights}
                  className="px-4 py-2 bg-[#0F1E3D] hover:bg-[#172B54] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Simpan Bobot</span>
                </button>
              </div>
            </section>
          )}

          {/* Period & Filter Controls */}
          <section className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 self-start">
              {(
                [
                  { id: 'daily', label: 'Nilai Harian' },
                  { id: 'weekly', label: 'Nilai Mingguan' },
                  { id: 'monthly', label: 'Nilai Bulanan' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPeriodType(t.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    periodType === t.id
                      ? 'bg-white text-[#0F1E3D] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {periodType === 'monthly' ? (
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-800"
                />
              ) : (
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-800"
                />
              )}

              {session.role !== 'petugas' && (
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
                >
                  <option value="all">Semua Kategori</option>
                  <option value="keamanan">Keamanan</option>
                  <option value="kebersihan">Kebersihan</option>
                </select>
              )}
            </div>
          </section>

          {/* Methodology & Predicate Reference Strip */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-600 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong className="text-[#0F1E3D]">Prinsip Penilaian Objektif:</strong> Nilai hanya
                dihitung dari jurnal yang sudah <strong>disetujui dan dinilai PIC / Kapustu</strong>{' '}
                (bukan dari jumlah entri mentah). Hari libur, cuti, izin, dan hari tidak terjadwal
                memiliki status pengecualian tersendiri sehingga tidak mengurangi kedisiplinan.
              </p>
            </div>
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">Rata-Rata Periode Ini</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#0F1E3D]">
                  {averageAll > 0 ? averageAll.toFixed(1) : '-'}
                </p>
              </div>
              <div className="text-right text-[11px] text-slate-600 space-y-0.5">
                <p className="text-[#0F766E] font-medium">90–100: Sangat Baik</p>
                <p className="text-blue-700 font-medium">80–89: Baik</p>
                <p className="text-amber-700 font-medium">70–79: Cukup</p>
                <p className="text-red-700 font-medium">&lt;70: Perlu Pembinaan</p>
              </div>
            </div>
          </section>

          {/* Performance Evaluation Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#0D9488]" />
                <h2 className="text-sm font-semibold text-[#0F1E3D]">
                  Rekap Nilai &amp; Predikat Kinerja — {periodRange.label}
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-500">
                {computedScores.length} petugas
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-3 px-4">Petugas &amp; Lokasi</th>
                    <th className="py-3 px-3">Kategori</th>
                    <th className="py-3 px-3 text-right">Validasi</th>
                    <th className="py-3 px-3 text-right">
                      Kelengkapan ({weights.completeness}%)
                    </th>
                    <th className="py-3 px-3 text-right">
                      Kesesuaian ({weights.compliance}%)
                    </th>
                    <th className="py-3 px-3 text-right">Ketepatan ({weights.timeliness}%)</th>
                    <th className="py-3 px-3 text-right">Kualitas ({weights.quality}%)</th>
                    <th className="py-3 px-3 text-right">Disiplin ({weights.discipline}%)</th>
                    <th className="py-3 px-3 text-right">Nilai Akhir</th>
                    <th className="py-3 px-4">Predikat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {computedScores.map((s) => {
                    const loc = store.locations.find((l) => l.id === s.locationId);
                    return (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{s.employeeName}</p>
                          <p className="text-[11px] text-slate-500">
                            {loc?.name || '-'}
                            {s.exemptDays > 0 ? ` · ${s.exemptDays}h libur/cuti/izin` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <WorkerCategoryLabel category={s.workerCategory} />
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                          {s.validatedLogCount}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                          {s.validatedLogCount > 0 ? s.completenessScore : '-'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                          {s.validatedLogCount > 0 ? s.complianceScore : '-'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                          {s.validatedLogCount > 0 ? s.timelinessScore : '-'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                          {s.validatedLogCount > 0 ? s.qualityScore : '-'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                          {s.validatedLogCount > 0 ? s.disciplineScore : '-'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#0F1E3D]">
                          {s.validatedLogCount > 0 ? s.finalScore.toFixed(1) : '-'}
                        </td>
                        <td className="py-3 px-4">
                          <PredicateText predicate={s.predicate} />
                        </td>
                      </tr>
                    );
                  })}
                  {computedScores.length === 0 && (
                    <tr>
                      <td colSpan={10} className="py-10 text-center text-xs text-slate-500">
                        Belum ada data petugas untuk ditampilkan.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
