'use client';

import React, { useMemo, useState } from 'react';
import {
  X,
  Upload,
  Trash2,
  Save,
  Send,
  AlertCircle,
  Clock,
  Moon,
  Lock,
  Image as ImageIcon,
} from 'lucide-react';
import { useApp } from './AppContext';
import { compressImageFile, formatBytes, upsertActivityLog } from '@/lib/db';
import {
  findTimeConflict,
  formatDuration,
  getJakartaTodayDate,
  validateAndCalculateDuration,
} from '@/lib/time';
import { WorkerCategoryLabel } from './StatusText';

interface ActivityFormModalProps {
  open: boolean;
  initialDate?: string;
  editLogId?: string | null;
  defaultEmployeeId?: string;
  onClose: () => void;
}

interface PendingPhoto {
  tempId: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
  originalSizeBytes: number;
  compressionRatio: number;
}

export default function ActivityFormModal(props: ActivityFormModalProps) {
  if (!props.open) return null;
  const formKey = `${props.editLogId || 'new'}_${props.initialDate || ''}_${props.defaultEmployeeId || ''}`;
  return <ActivityFormDialogInner key={formKey} {...props} />;
}

function ActivityFormDialogInner({
  initialDate,
  editLogId,
  defaultEmployeeId,
  onClose,
}: ActivityFormModalProps) {
  const { store, session, updateStore, notify } = useApp();

  const existingLog = useMemo(() => {
    if (!store || !editLogId) return null;
    return store.activity_logs.find((l) => l.id === editLogId) || null;
  }, [store, editLogId]);

  const pjlpEmployees = useMemo(() => {
    if (!store) return [];
    return store.employees.filter(
      (e) => e.isActive && (e.category === 'keamanan' || e.category === 'kebersihan')
    );
  }, [store]);

  const initialEmpId = existingLog
    ? existingLog.employeeId
    : session?.role === 'petugas'
      ? session.employeeId || ''
      : defaultEmployeeId || pjlpEmployees[0]?.id || '';

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(initialEmpId);
  const [date, setDate] = useState<string>(
    existingLog ? existingLog.date : initialDate || getJakartaTodayDate()
  );
  const [categoryId, setCategoryId] = useState<string>(existingLog ? existingLog.categoryId : '');
  const [startTime, setStartTime] = useState<string>(existingLog ? existingLog.startTime : '07:30');
  const [endTime, setEndTime] = useState<string>(existingLog ? existingLog.endTime : '10:30');
  const [crossesMidnight, setCrossesMidnight] = useState<boolean>(
    existingLog ? existingLog.crossesMidnight : false
  );
  const [description, setDescription] = useState<string>(
    existingLog ? existingLog.description : ''
  );
  const [workResult, setWorkResult] = useState<string>(existingLog ? existingLog.workResult : '');
  const [correctionReason, setCorrectionReason] = useState<string>('');
  const [keepPhotoIds, setKeepPhotoIds] = useState<string[]>(
    existingLog ? existingLog.photoIds || [] : []
  );
  const [newPhotos, setNewPhotos] = useState<PendingPhoto[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const activeEmployee = useMemo(() => {
    if (!store) return null;
    return store.employees.find((e) => e.id === selectedEmployeeId) || null;
  }, [store, selectedEmployeeId]);

  const activeLocation = useMemo(() => {
    if (!store || !activeEmployee) return null;
    return store.locations.find((l) => l.id === activeEmployee.locationId) || null;
  }, [store, activeEmployee]);

  // Strict automatic separation of Keamanan vs Kebersihan catalogs
  const filteredCategories = useMemo(() => {
    if (!store || !activeEmployee) return [];
    if (activeEmployee.category !== 'keamanan' && activeEmployee.category !== 'kebersihan') {
      return [];
    }
    return store.activity_categories.filter(
      (c) => c.isActive && c.workerCategory === activeEmployee.category
    );
  }, [store, activeEmployee]);

  const effectiveCategoryId = useMemo(() => {
    if (filteredCategories.some((c) => c.id === categoryId)) {
      return categoryId;
    }
    return filteredCategories[0]?.id || '';
  }, [filteredCategories, categoryId]);

  const existingPhotos = useMemo(() => {
    if (!store || !existingLog) return [];
    return store.activity_photos.filter((p) => keepPhotoIds.includes(p.id));
  }, [store, existingLog, keepPhotoIds]);

  const timeValidation = useMemo(
    () => validateAndCalculateDuration(startTime, endTime, crossesMidnight),
    [startTime, endTime, crossesMidnight]
  );

  const conflictLog = useMemo(() => {
    if (!store || !activeEmployee || !timeValidation.valid) return null;
    return findTimeConflict(store.activity_logs, {
      id: existingLog?.id,
      employeeId: activeEmployee.id,
      date,
      startTime,
      endTime,
      crossesMidnight,
    });
  }, [
    store,
    activeEmployee,
    timeValidation.valid,
    existingLog?.id,
    date,
    startTime,
    endTime,
    crossesMidnight,
  ]);

  if (!store || !session) return null;

  const isLockedCorrection = Boolean(existingLog?.isLocked && session.role === 'admin');

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingPhoto(true);
    setFormError(null);
    try {
      const processed: PendingPhoto[] = [];
      for (const file of Array.from(files).slice(0, 4)) {
        const res = await compressImageFile(file, {
          maxWidth: 720,
          maxHeight: 720,
          initialQuality: 0.58,
          maxBytes: 85 * 1024,
        });
        processed.push({
          tempId: `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          fileName: file.name,
          mimeType: res.mimeType,
          dataUrl: res.dataUrl,
          sizeBytes: res.sizeBytes,
          originalSizeBytes: res.originalSizeBytes,
          compressionRatio: res.compressionRatio,
        });
      }
      setNewPhotos((prev) => [...prev, ...processed]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSave = async (submitForValidation: boolean) => {
    setFormError(null);
    if (!activeEmployee) {
      setFormError('Data petugas belum dipilih.');
      return;
    }
    if (!effectiveCategoryId) {
      setFormError('Silakan pilih jenis aktivitas.');
      return;
    }
    if (!timeValidation.valid) {
      setFormError(timeValidation.error || 'Rentang waktu tidak valid.');
      return;
    }
    if (conflictLog) {
      setFormError(
        `Benturan waktu dengan aktivitas "${conflictLog.categoryName}" (${conflictLog.startTime}–${conflictLog.endTime}) pada tanggal ${conflictLog.date}.`
      );
      return;
    }

    setSaving(true);
    const res = await upsertActivityLog(store, session, {
      id: existingLog?.id,
      employeeId: activeEmployee.id,
      date,
      categoryId: effectiveCategoryId,
      startTime,
      endTime,
      crossesMidnight,
      description,
      workResult,
      submitForValidation,
      keepPhotoIds,
      newPhotos: newPhotos.map((p) => ({
        fileName: p.fileName,
        mimeType: p.mimeType,
        dataUrl: p.dataUrl,
        sizeBytes: p.sizeBytes,
        originalSizeBytes: p.originalSizeBytes,
      })),
      correctionReason: isLockedCorrection ? correctionReason : undefined,
    });
    setSaving(false);

    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    updateStore(res.store);
    notify(
      'success',
      isLockedCorrection
        ? 'Koreksi resmi tersimpan dengan jejak audit dan dikembalikan ke antrean validasi PIC.'
        : submitForValidation
          ? 'Jurnal aktivitas berhasil dikirim untuk validasi PIC.'
          : 'Jurnal aktivitas berhasil disimpan sebagai Draft.'
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Form Jurnal Aktivitas Harian"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl my-auto">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-bold text-[#0F1E3D]">
              {isLockedCorrection
                ? 'Koreksi Resmi Jurnal Terkunci (Audit)'
                : existingLog
                  ? 'Edit Jurnal Aktivitas Harian'
                  : 'Tambah Aktivitas Harian'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pencatatan waktu menggunakan zona waktu Asia/Jakarta (WIB)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form"
            className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {isLockedCorrection && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Mekanisme Koreksi Terkendali (Admin Kepegawaian)</p>
                <p className="mt-0.5">
                  Catatan ini sebelumnya sudah disetujui PIC. Setelah disimpan, status akan kembali
                  menjadi Menunggu Validasi PIC dan alasan koreksi tercatat permanen pada Audit Log.
                </p>
              </div>
            </div>
          )}

          {formError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* Auto-populated Officer Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
            <div>
              <p className="text-[11px] font-medium text-slate-500 mb-1">Nama Petugas</p>
              {session.role === 'admin' && !existingLog ? (
                <select
                  value={selectedEmployeeId}
                  onChange={(e) => setSelectedEmployeeId(e.target.value)}
                  className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded text-slate-900 font-medium"
                >
                  {pjlpEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="font-semibold text-slate-900">{activeEmployee?.fullName || '-'}</p>
              )}
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 mb-1">Jenis Petugas (Otomatis)</p>
              {activeEmployee ? (
                <WorkerCategoryLabel category={activeEmployee.category} />
              ) : (
                <span>-</span>
              )}
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 mb-1">Lokasi Tugas (Otomatis)</p>
              <p className="font-medium text-slate-800 truncate">{activeLocation?.name || '-'}</p>
            </div>
          </div>

          {/* Date & Activity Category */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tanggal Aktivitas
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
              />
            </div>

            <div className="sm:col-span-8">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Pilihan Jenis Aktivitas{' '}
                <span className="font-normal text-slate-500">
                  (Katalog khusus{' '}
                  {activeEmployee?.category === 'kebersihan' ? 'Kebersihan' : 'Keamanan'})
                </span>
              </label>
              <select
                value={effectiveCategoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
              >
                {filteredCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.code} — {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Start Time, End Time, Midnight Crossing & Auto-Duration */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Jam Mulai (WIB)
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Jam Selesai (WIB)
                </label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Durasi Otomatis
                </label>
                <div className="h-10 px-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2 text-sm font-mono font-semibold text-[#0F1E3D]">
                  <Clock className="w-4 h-4 text-[#0D9488] shrink-0" />
                  <span>
                    {timeValidation.valid
                      ? formatDuration(timeValidation.durationMinutes)
                      : 'Tidak valid'}
                  </span>
                </div>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={crossesMidnight}
                onChange={(e) => setCrossesMidnight(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
              />
              <Moon className="w-3.5 h-3.5 text-[#0F1E3D]" />
              <span>Melewati tengah malam (shift malam berlanjut ke hari berikutnya)</span>
            </label>

            {!timeValidation.valid && (
              <p className="text-xs text-red-700">{timeValidation.error}</p>
            )}
            {conflictLog && (
              <p className="text-xs text-red-700 font-medium">
                Benturan jadwal terdeteksi: sudah ada aktivitas &ldquo;{conflictLog.categoryName}
                &rdquo; pukul {conflictLog.startTime}–{conflictLog.endTime} ({conflictLog.date}).
              </p>
            )}
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Keterangan / Uraian Pekerjaan
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan rincian pelaksanaan tugas, area kerja, dan kondisi lapangan..."
              className="w-full p-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
          </div>

          {/* Work Result */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Hasil Pekerjaan
            </label>
            <textarea
              rows={2}
              value={workResult}
              onChange={(e) => setWorkResult(e.target.value)}
              placeholder="Contoh: Area ruang tunggu bersih dan kering, seluruh tamu tercatat rapi di buku pos..."
              className="w-full p-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
          </div>

          {/* Photo Documentation Upload */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Foto Dokumentasi Bukti Kegiatan
              </label>
              <span className="text-[11px] text-[#0F766E] font-medium">
                Otomatis dikompresi kecil (maks. ~85 KB) untuk hemat data
              </span>
            </div>

            <label className="flex flex-col items-center justify-center p-4 border border-dashed border-slate-300 hover:border-[#0D9488] rounded-lg bg-slate-50 hover:bg-slate-100/70 transition-colors cursor-pointer">
              <Upload className="w-5 h-5 text-[#0D9488] mb-1.5" />
              <span className="text-xs font-semibold text-[#0F1E3D]">
                {uploadingPhoto ? 'Memproses foto...' : 'Unggah Foto Bukti Kegiatan'}
              </span>
              <span className="text-[11px] text-slate-500 mt-0.5">
                Klik untuk memilih gambar atau ambil foto dari kamera ponsel
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </label>

            {(existingPhotos.length > 0 || newPhotos.length > 0) && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3">
                {existingPhotos.map((p) => (
                  <div
                    key={p.id}
                    className="relative border border-slate-200 rounded-lg overflow-hidden bg-slate-100"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.dataUrl}
                      alt={p.fileName}
                      referrerPolicy="no-referrer"
                      className="w-full h-24 object-cover"
                    />
                    <div className="p-1.5 bg-white flex items-center justify-between gap-1">
                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-600 truncate flex items-center gap-1">
                          <ImageIcon className="w-3 h-3 shrink-0" />
                          <span className="truncate">{p.fileName}</span>
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 block">
                          {formatBytes(p.sizeBytes)}
                          {p.originalSizeBytes && p.originalSizeBytes > p.sizeBytes
                            ? ` (hemat ${Math.round(((p.originalSizeBytes - p.sizeBytes) / p.originalSizeBytes) * 100)}%)`
                            : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setKeepPhotoIds((prev) => prev.filter((id) => id !== p.id))}
                        className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer shrink-0"
                        aria-label="Hapus foto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                {newPhotos.map((p) => (
                  <div
                    key={p.tempId}
                    className="relative border border-[#0D9488]/40 rounded-lg overflow-hidden bg-slate-100"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.dataUrl}
                      alt={p.fileName}
                      referrerPolicy="no-referrer"
                      className="w-full h-24 object-cover"
                    />
                    <div className="p-1.5 bg-white flex items-center justify-between gap-1">
                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-700 truncate block">
                          {p.fileName}
                        </span>
                        <span className="text-[10px] font-mono text-[#0F766E] block">
                          {formatBytes(p.originalSizeBytes)} → {formatBytes(p.sizeBytes)}
                          {p.compressionRatio > 0 ? ` (-${p.compressionRatio}%)` : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setNewPhotos((prev) => prev.filter((item) => item.tempId !== p.tempId))
                        }
                        className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer shrink-0"
                        aria-label="Hapus foto baru"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {isLockedCorrection && (
            <div>
              <label className="block text-xs font-semibold text-amber-900 mb-1.5">
                Alasan Koreksi Resmi (Wajib untuk Jejak Audit)
              </label>
              <textarea
                rows={2}
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="Tuliskan alasan perubahan atas catatan yang telah divalidasi..."
                className="w-full p-3 text-sm bg-amber-50/40 border border-amber-300 rounded-lg text-slate-900"
              />
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Batal
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            {!isLockedCorrection && (
              <button
                type="button"
                disabled={saving || uploadingPhoto}
                onClick={() => handleSave(false)}
                className="h-10 px-4 text-xs font-semibold text-[#0F1E3D] bg-white border border-slate-300 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Draft</span>
              </button>
            )}
            <button
              type="button"
              disabled={saving || uploadingPhoto}
              onClick={() => handleSave(true)}
              className="h-10 px-4 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {saving
                  ? 'Menyimpan...'
                  : isLockedCorrection
                    ? 'Simpan Koreksi & Kirim Validasi'
                    : 'Kirim untuk Validasi'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
