'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  Camera,
  Lock,
  Search,
  AlertCircle,
  X,
  Clock,
  MapPin,
} from 'lucide-react';
import { useApp } from './AppContext';
import { ActivityLog, ValidationDecision } from '@/lib/types';
import { canSupervisorAccessLog, validateActivityLog } from '@/lib/db';
import { formatDuration, formatJakartaDateTime } from '@/lib/time';
import { ActivityStatusLabel, WorkerCategoryLabel } from './StatusText';

export default function ValidationModule() {
  const { store, session, updateStore, notify } = useApp();

  const [statusFilter, setStatusFilter] = useState<string>('pending');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [activeLogId, setActiveLogId] = useState<string | null>(null);
  const [complianceScore, setComplianceScore] = useState<number>(90);
  const [qualityScore, setQualityScore] = useState<number>(90);
  const [notes, setNotes] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);

  const scopedLogs = useMemo(() => {
    if (!store || !session) return [];
    let list = store.activity_logs.filter((l) => l.status !== 'draft');
    if (session.role === 'pic' || session.role === 'kapustu') {
      list = list.filter((l) => canSupervisorAccessLog(store, session, l));
    }
    return list.sort((a, b) => (b.date + b.startTime).localeCompare(a.date + a.startTime));
  }, [store, session]);

  const filteredLogs = useMemo(() => {
    return scopedLogs.filter((l) => {
      if (statusFilter === 'pending') {
        if (l.status !== 'pending_validation' && l.status !== 'submitted') return false;
      } else if (statusFilter !== 'all' && l.status !== statusFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && l.workerCategory !== categoryFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const hit =
          l.employeeName.toLowerCase().includes(q) ||
          l.categoryName.toLowerCase().includes(q) ||
          l.locationName.toLowerCase().includes(q) ||
          l.description.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [scopedLogs, statusFilter, categoryFilter, searchTerm]);

  const selectedLog: ActivityLog | null = useMemo(() => {
    if (activeLogId) {
      const found = filteredLogs.find((l) => l.id === activeLogId);
      if (found) return found;
    }
    return filteredLogs[0] || null;
  }, [filteredLogs, activeLogId]);

  if (!store || !session) return null;

  const openLogDetail = (log: ActivityLog) => {
    setActiveLogId(log.id);
    setComplianceScore(log.taskComplianceScore ?? 90);
    setQualityScore(log.qualityScore ?? 90);
    setNotes(log.picNotes || '');
    setValidationError(null);
  };

  const handleDecision = async (decision: ValidationDecision) => {
    if (!selectedLog) return;
    setValidationError(null);

    if ((decision === 'rejected' || decision === 'needs_revision') && notes.trim().length < 5) {
      setValidationError(
        'Alasan wajib diisi (minimal 5 karakter) saat menolak atau meminta perbaikan catatan.'
      );
      return;
    }

    setSubmitting(true);
    const res = await validateActivityLog(store, session, {
      activityLogId: selectedLog.id,
      decision,
      notes,
      taskComplianceScore: complianceScore,
      qualityScore,
    });
    setSubmitting(false);

    if (!res.ok) {
      setValidationError(res.error);
      return;
    }

    updateStore(res.store);
    setNotes('');
    notify(
      'success',
      decision === 'approved'
        ? `Aktivitas ${selectedLog.employeeName} disetujui dan dikunci.`
        : decision === 'rejected'
          ? `Aktivitas ${selectedLog.employeeName} ditolak dengan alasan tercatat.`
          : `Aktivitas ${selectedLog.employeeName} dikembalikan untuk perbaikan.`
    );
  };

  const pendingCount = scopedLogs.filter(
    (l) => l.status === 'pending_validation' || l.status === 'submitted'
  ).length;
  const selectedPhotos = selectedLog
    ? store.activity_photos.filter((p) => selectedLog.photoIds.includes(p.id))
    : [];
  const selectedHistory = selectedLog
    ? store.validations.filter((v) => v.activityLogId === selectedLog.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1E3D] tracking-tight">
            Validasi Aktivitas PJLP
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Periksa bukti kegiatan, berikan nilai kesesuaian &amp; kualitas, lalu setujui, tolak,
            atau kembalikan untuk perbaikan.
          </p>
        </div>
        <div className="text-xs font-mono text-slate-600">
          Antrean Menunggu: <strong className="text-amber-700">{pendingCount}</strong>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
          {[
            { id: 'pending', label: `Menunggu (${pendingCount})` },
            { id: 'approved', label: 'Disetujui' },
            { id: 'needs_revision', label: 'Perlu Perbaikan' },
            { id: 'rejected', label: 'Ditolak' },
            { id: 'all', label: 'Semua' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-white text-[#0F1E3D] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter kategori"
            className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="all">Semua Kategori</option>
            <option value="keamanan">Keamanan</option>
            <option value="kebersihan">Kebersihan</option>
          </select>

          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari petugas, aktivitas, lokasi..."
              className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
            />
          </div>
        </div>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Queue List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
            <span className="font-semibold text-[#0F1E3D]">Daftar Jurnal Masuk</span>
            <span className="font-mono text-slate-500">{filteredLogs.length} data</span>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Tidak ada catatan aktivitas pada filter status ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
              {filteredLogs.map((log) => {
                const isSelected = selectedLog?.id === log.id;
                return (
                  <button
                    key={log.id}
                    type="button"
                    onClick={() => openLogDetail(log)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#F0FDFA]/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-[#0F1E3D] truncate">
                        {log.employeeName}
                      </span>
                      <ActivityStatusLabel status={log.status} isLocked={log.isLocked} />
                    </div>
                    <p className="text-xs font-medium text-slate-800">{log.categoryName}</p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 mt-1.5">
                      <WorkerCategoryLabel category={log.workerCategory} />
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{log.date}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">
                        {log.startTime}–{log.endTime}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{log.photoIds.length} foto</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Inspection & Action Panel */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          {!selectedLog ? (
            <div className="py-16 text-center text-xs text-slate-500">
              Pilih salah satu catatan di sebelah kiri untuk memeriksa detail dan melakukan validasi.
            </div>
          ) : (
            <div className="space-y-5">
              {/* Header */}
              <div className="pb-4 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                    <WorkerCategoryLabel category={selectedLog.workerCategory} />
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {selectedLog.locationName}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-[#0F1E3D]">{selectedLog.employeeName}</h2>
                  <p className="text-sm font-semibold text-slate-800 mt-0.5">
                    {selectedLog.categoryName}
                  </p>
                </div>
                <ActivityStatusLabel status={selectedLog.status} isLocked={selectedLog.isLocked} />
              </div>

              {/* Time & Duration Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                <div>
                  <p className="text-[11px] text-slate-500">Tanggal</p>
                  <p className="font-mono font-semibold text-slate-900 mt-0.5">
                    {selectedLog.date}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Jam Mulai</p>
                  <p className="font-mono font-semibold text-slate-900 mt-0.5">
                    {selectedLog.startTime} WIB
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Jam Selesai</p>
                  <p className="font-mono font-semibold text-slate-900 mt-0.5">
                    {selectedLog.endTime} WIB {selectedLog.crossesMidnight ? '(+1h)' : ''}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Durasi</p>
                  <p className="font-mono font-semibold text-[#0F766E] mt-0.5 inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {formatDuration(selectedLog.durationMinutes)}
                  </p>
                </div>
              </div>

              {/* Work Description & Result */}
              <div className="space-y-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-700 mb-1">Uraian / Keterangan Pekerjaan</p>
                  <p className="text-slate-800 leading-relaxed bg-white border border-slate-200 rounded-lg p-3">
                    {selectedLog.description}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-slate-700 mb-1">Hasil Pekerjaan</p>
                  <p className="text-slate-800 leading-relaxed bg-white border border-slate-200 rounded-lg p-3">
                    {selectedLog.workResult || '-'}
                  </p>
                </div>
              </div>

              {/* Photo Evidence */}
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">
                  Foto Dokumentasi ({selectedPhotos.length} lampiran)
                </p>
                {selectedPhotos.length === 0 ? (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    Petugas tidak melampirkan foto bukti pada catatan ini.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {selectedPhotos.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPreviewPhotoUrl(p.dataUrl)}
                        className="group relative border border-slate-200 rounded-lg overflow-hidden bg-slate-100 cursor-pointer"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.dataUrl}
                          alt={p.fileName}
                          referrerPolicy="no-referrer"
                          className="w-full h-28 object-cover"
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 flex items-center justify-center transition-colors">
                          <Camera className="w-5 h-5 text-white opacity-0 group-hover:opacity-100" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Validation Form or Locked Info */}
              {selectedLog.isLocked ? (
                <div className="p-4 bg-[#F0FDFA] border border-[#99F6E4] rounded-lg space-y-1.5 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[#0F766E]">
                    <Lock className="w-4 h-4" />
                    <span>Catatan Telah Disetujui &amp; Terkunci</span>
                  </div>
                  <p className="text-slate-700">
                    Validator: <strong>{selectedLog.validatorName}</strong> · Waktu:{' '}
                    <span className="font-mono">
                      {formatJakartaDateTime(selectedLog.validatedAt)}
                    </span>
                  </p>
                  <p className="text-slate-700">
                    Nilai Kesesuaian Tugas:{' '}
                    <strong className="font-mono">{selectedLog.taskComplianceScore}</strong> ·
                    Kualitas Hasil:{' '}
                    <strong className="font-mono">{selectedLog.qualityScore}</strong>
                  </p>
                  {selectedLog.picNotes && (
                    <p className="text-slate-700">Catatan Evaluasi: {selectedLog.picNotes}</p>
                  )}
                </div>
              ) : (
                <div className="pt-4 border-t border-slate-200 space-y-4">
                  <h3 className="text-sm font-bold text-[#0F1E3D]">
                    Keputusan Validasi &amp; Penilaian Kualitas PIC
                  </h3>

                  {validationError && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{validationError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-3.5 border border-slate-200 rounded-lg">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <label className="font-semibold text-slate-700">
                          Kesesuaian Pelaksanaan Tugas
                        </label>
                        <span className="font-mono font-bold text-[#0F1E3D]">
                          {complianceScore} / 100
                        </span>
                      </div>
                      <input
                        type="range"
                        min={40}
                        max={100}
                        step={1}
                        value={complianceScore}
                        onChange={(e) => setComplianceScore(Number(e.target.value))}
                        className="w-full accent-[#0F1E3D]"
                      />
                      <p className="text-[11px] text-slate-500 mt-1">
                        Menilai kesesuaian aktivitas dengan tugas pokok &amp; bukti lapangan
                      </p>
                    </div>

                    <div className="p-3.5 border border-slate-200 rounded-lg">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <label className="font-semibold text-slate-700">
                          Kualitas Hasil Pekerjaan
                        </label>
                        <span className="font-mono font-bold text-[#0D9488]">
                          {qualityScore} / 100
                        </span>
                      </div>
                      <input
                        type="range"
                        min={40}
                        max={100}
                        step={1}
                        value={qualityScore}
                        onChange={(e) => setQualityScore(Number(e.target.value))}
                        className="w-full accent-[#0D9488]"
                      />
                      <p className="text-[11px] text-slate-500 mt-1">
                        Menilai kerapian, kebersihan, atau ketertiban berdasarkan dokumentasi
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Catatan Evaluasi / Alasan Penolakan atau Perbaikan
                    </label>
                    <textarea
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Tuliskan catatan evaluasi PIC (wajib diisi jika menolak atau meminta perbaikan)..."
                      className="w-full p-3 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                    />
                  </div>

                  {/* Three Required Actions: SETUJUI / KEMBALIKAN / TOLAK */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDecision('approved')}
                      className="h-10 px-4 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Setujui</span>
                    </button>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDecision('needs_revision')}
                      className="h-10 px-4 bg-white border border-orange-300 text-orange-800 hover:bg-orange-50 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Kembalikan untuk Perbaikan</span>
                    </button>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDecision('rejected')}
                      className="h-10 px-4 bg-white border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Tolak</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Validation Audit History for this log */}
              {selectedHistory.length > 0 && (
                <div className="pt-3 border-t border-slate-100">
                  <p className="text-[11px] font-semibold text-slate-500 mb-2">
                    Riwayat Validasi Catatan Ini
                  </p>
                  <div className="space-y-2">
                    {selectedHistory.map((v) => (
                      <div key={v.id} className="text-xs text-slate-600 flex flex-wrap gap-2">
                        <span className="font-mono text-slate-500">
                          {formatJakartaDateTime(v.validatedAt)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-800">{v.validatorName}</span>
                        <span aria-hidden="true">·</span>
                        <ActivityStatusLabel status={v.decision} />
                        <span aria-hidden="true">·</span>
                        <span>{v.notes}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Photo Lightbox */}
      {previewPhotoUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 flex items-center justify-center p-4"
          onClick={() => setPreviewPhotoUrl(null)}
        >
          <div
            className="relative max-w-3xl w-full bg-white rounded-xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <p className="text-xs font-semibold text-[#0F1E3D]">Bukti Foto Dokumentasi</p>
              <button
                type="button"
                onClick={() => setPreviewPhotoUrl(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewPhotoUrl}
              alt="Foto bukti kegiatan"
              referrerPolicy="no-referrer"
              className="w-full max-h-[75vh] object-contain bg-slate-950"
            />
          </div>
        </div>
      )}
    </div>
  );
}
