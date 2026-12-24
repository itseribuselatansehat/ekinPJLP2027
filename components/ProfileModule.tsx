'use client';

import React, { useMemo, useState } from 'react';
import {
  Camera,
  Save,
  Trash2,
  UserCircle,
  MapPin,
  Briefcase,
  CreditCard,
  Phone,
  Home,
  FileBadge2,
  Calendar,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Users,
} from 'lucide-react';
import { useApp } from './AppContext';
import { compressImageFile, formatBytes, updateEmployeeProfile } from '@/lib/db';
import { Employee } from '@/lib/types';

const STATUS_OPTIONS = [
  'Aktif (PJLP)',
  'Aktif (Kontrak)',
  'Aktif (PPPK)',
  'Aktif (PNS/ASN)',
  'Menikah',
  'Belum Menikah',
  'Cuti',
  'Nonaktif',
];

function getInitials(name: string): string {
  return name
    .replace(/^(Hj\.|H\.|dr\.)\s*/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export default function ProfileModule() {
  const { store, session } = useApp();

  const editableEmployees = useMemo(() => {
    if (!store || !session) return [];
    if (session.role === 'admin') {
      return store.employees.filter((e) => e.isActive);
    }
    return store.employees.filter((e) => e.id === session.employeeId);
  }, [store, session]);

  const [selectedEmpId, setSelectedEmpId] = useState<string>(
    session?.employeeId || editableEmployees[0]?.id || ''
  );

  if (!store || !session) return null;

  const targetEmployee =
    editableEmployees.find((e) => e.id === selectedEmpId) ||
    store.employees.find((e) => e.id === session.employeeId) ||
    editableEmployees[0];

  if (!targetEmployee) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
        Data profil pegawai belum terhubung dengan akun ini. Hubungi Admin Kepegawaian.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1E3D] tracking-tight">Profil Pegawai</h1>
          <p className="text-sm text-slate-600 mt-1">
            Kelola foto profil, identitas pribadi, data kepegawaian, nomor rekening, NIK, dan NPWP.
          </p>
        </div>

        {session.role === 'admin' && editableEmployees.length > 1 && (
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0D9488] shrink-0" />
            <select
              value={targetEmployee.id}
              onChange={(e) => setSelectedEmpId(e.target.value)}
              aria-label="Pilih pegawai yang akan diubah profilnya"
              className="h-10 px-3 text-xs font-semibold bg-white border border-slate-300 rounded-xl text-[#0F1E3D]"
            >
              {editableEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} — {emp.position}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <ProfileFormInner
        key={`${targetEmployee.id}_${targetEmployee.updatedAt}`}
        employee={targetEmployee}
      />
    </div>
  );
}

function ProfileFormInner({ employee }: { employee: Employee }) {
  const { store, session, updateStore, updateSession, notify } = useApp();

  const [photoDataUrl, setPhotoDataUrl] = useState<string>(employee.photoDataUrl || '');
  const [photoInfo, setPhotoInfo] = useState<string | null>(null);
  const [fullName, setFullName] = useState<string>(employee.fullName || '');
  const [position, setPosition] = useState<string>(employee.position || '');
  const [locationId, setLocationId] = useState<string>(employee.locationId || '');
  const [placeOfBirth, setPlaceOfBirth] = useState<string>(employee.placeOfBirth || '');
  const [dateOfBirth, setDateOfBirth] = useState<string>(employee.dateOfBirth || '');
  const [bankAccountNumber, setBankAccountNumber] = useState<string>(
    employee.bankAccountNumber || ''
  );
  const [employmentStatus, setEmploymentStatus] = useState<string>(
    employee.employmentStatus || (employee.isActive ? 'Aktif (PJLP)' : 'Nonaktif')
  );
  const [address, setAddress] = useState<string>(employee.address || '');
  const [phone, setPhone] = useState<string>(employee.phone || '');
  const [npwp, setNpwp] = useState<string>(employee.npwp || '');
  const [nik, setNik] = useState<string>(employee.nik || '');
  const [uploadingPhoto, setUploadingPhoto] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  if (!store || !session) return null;

  const currentLocation = store.locations.find((l) => l.id === locationId);
  const isAdmin = session.role === 'admin';

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setErrorMsg(null);
    setSavedSuccess(false);
    try {
      const res = await compressImageFile(file, {
        maxWidth: 480,
        maxHeight: 480,
        initialQuality: 0.62,
        maxBytes: 45 * 1024,
      });
      setPhotoDataUrl(res.dataUrl);
      setPhotoInfo(
        `${formatBytes(res.originalSizeBytes)} → ${formatBytes(res.sizeBytes)}${
          res.compressionRatio > 0 ? ` (hemat ${res.compressionRatio}%)` : ''
        }`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses foto profil.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedSuccess(false);
    if (nik.trim() && !/^\d{16}$/.test(nik.trim())) {
      setErrorMsg('NIK harus terdiri dari 16 digit angka.');
      return;
    }

    setSaving(true);
    const res = await updateEmployeeProfile(store, session, {
      employeeId: employee.id,
      fullName,
      position,
      locationId,
      placeOfBirth,
      dateOfBirth,
      bankAccountNumber,
      employmentStatus,
      address,
      phone,
      npwp,
      nik,
      photoDataUrl: photoDataUrl || undefined,
    });
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    updateStore(res.store);
    if (res.nextSession) {
      updateSession(res.nextSession);
    }
    setSavedSuccess(true);
    notify('success', `Profil ${res.employee.fullName} berhasil disimpan.`);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Summary Header Card with Photo Upload */}
      <section className="surface-card rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center gap-6">
        <div className="relative shrink-0">
          <div className="w-28 h-28 rounded-2xl overflow-hidden border-2 border-[#0D9488]/30 bg-gradient-to-br from-[#0F1E3D] to-[#1E3A5F] flex items-center justify-center shadow-md">
            {photoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoDataUrl}
                alt={`Foto profil ${fullName}`}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-3xl font-bold text-[#5EEAD4]">
                {getInitials(fullName || employee.fullName)}
              </span>
            )}
          </div>
          <label
            className="absolute -bottom-2 -right-2 w-9 h-9 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white flex items-center justify-center shadow-md cursor-pointer transition-colors"
            title="Unggah foto profil"
          >
            <Camera className="w-4 h-4" />
            <input
              type="file"
              accept="image/*"
              onChange={handleUploadAvatar}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div>
            <h2 className="text-xl font-bold text-[#0F1E3D] truncate">
              {fullName || employee.fullName}
            </h2>
            <p className="text-sm text-slate-600">
              {position || employee.position} · {currentLocation?.name || '-'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 font-mono">
            <span>ID: {employee.employeeCode}</span>
            <span>·</span>
            <span>Status: {employmentStatus || '-'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <label className="h-8 px-3 bg-[#0F1E3D] hover:bg-[#172B54] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer">
              <Camera className="w-3.5 h-3.5" />
              <span>{uploadingPhoto ? 'Mengompresi...' : 'Upload Foto Profil'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleUploadAvatar}
                className="hidden"
              />
            </label>
            {photoDataUrl && (
              <button
                type="button"
                onClick={() => {
                  setPhotoDataUrl('');
                  setPhotoInfo(null);
                }}
                className="h-8 px-3 bg-white border border-slate-300 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Foto</span>
              </button>
            )}
            <span className="text-[11px] text-[#0F766E] font-medium">
              Otomatis dikompresi kecil (maks. ~45 KB)
            </span>
          </div>
          {photoInfo && (
            <p className="text-[11px] font-mono text-[#0F766E]">
              Hasil kompresi foto profil: {photoInfo}
            </p>
          )}
        </div>
      </section>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0" />
          <span>Perubahan profil pegawai telah tersimpan.</span>
        </div>
      )}

      {/* Personal & Employment Details Form */}
      <section className="surface-card rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <UserCircle className="w-4 h-4 text-[#0D9488]" />
          <h3 className="text-sm font-bold text-[#0F1E3D]">Identitas &amp; Data Kepegawaian</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1.5">
              <UserCircle className="w-3.5 h-3.5 text-slate-400" />
              <span>Nama Lengkap *</span>
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Masukkan nama lengkap pegawai"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1.5">
              <Briefcase className="w-3.5 h-3.5 text-slate-400" />
              <span>Jabatan *</span>
            </label>
            <input
              type="text"
              required
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              placeholder="Contoh: Petugas Keamanan / Petugas Kebersihan"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              <span>Tempat Tugas</span>
            </label>
            {isAdmin ? (
              <select
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
              >
                {store.locations
                  .filter((l) => l.isActive)
                  .map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
              </select>
            ) : (
              <input
                type="text"
                readOnly
                value={currentLocation?.name || '-'}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
              />
            )}
          </div>

          <div>
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
              <span>Status</span>
            </label>
            <select
              value={STATUS_OPTIONS.includes(employmentStatus) ? employmentStatus : '__custom'}
              onChange={(e) => {
                if (e.target.value !== '__custom') setEmploymentStatus(e.target.value);
              }}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
              {!STATUS_OPTIONS.includes(employmentStatus) && (
                <option value="__custom">{employmentStatus}</option>
              )}
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              <span>Tempat Lahir</span>
            </label>
            <input
              type="text"
              value={placeOfBirth}
              onChange={(e) => setPlaceOfBirth(e.target.value)}
              placeholder="Contoh: Jakarta / Pulau Tidung"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>Tanggal Lahir</span>
            </label>
            <input
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1.5">
              <FileBadge2 className="w-3.5 h-3.5 text-slate-400" />
              <span>NIK (16 Digit)</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={16}
              value={nik}
              onChange={(e) => setNik(e.target.value.replace(/\D/g, '').slice(0, 16))}
              placeholder="3101xxxxxxxxxxxx"
              className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1.5">
              <FileBadge2 className="w-3.5 h-3.5 text-slate-400" />
              <span>NPWP</span>
            </label>
            <input
              type="text"
              value={npwp}
              onChange={(e) => setNpwp(e.target.value)}
              placeholder="xx.xxx.xxx.x-xxx.xxx"
              className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1.5">
              <CreditCard className="w-3.5 h-3.5 text-slate-400" />
              <span>Nomor Rekening</span>
            </label>
            <input
              type="text"
              value={bankAccountNumber}
              onChange={(e) => setBankAccountNumber(e.target.value)}
              placeholder="Contoh: Bank DKI — 1234567890"
              className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1.5">
              <Phone className="w-3.5 h-3.5 text-slate-400" />
              <span>Nomor HP</span>
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="08xxxxxxxxxx"
              className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
          </div>

          <div className="md:col-span-2">
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1.5">
              <Home className="w-3.5 h-3.5 text-slate-400" />
              <span>Alamat Lengkap</span>
            </label>
            <textarea
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Jl., RT/RW, Kelurahan, Kecamatan, Kota/Kabupaten"
              className="w-full p-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-slate-500">
            Data tersimpan di perangkat ini (IndexedDB). Foto profil dikompresi otomatis agar hemat ruang &amp; data.
          </p>
          <button
            type="submit"
            disabled={saving || uploadingPhoto}
            className="h-10 px-5 bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Profil Pegawai'}</span>
          </button>
        </div>
      </section>
    </form>
  );
}
