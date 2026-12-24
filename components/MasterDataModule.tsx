'use client';

import React, { useMemo, useState } from 'react';
import {
  Users,
  MapPin,
  Shield,
  Sparkles,
  Settings,
  History,
  Plus,
  Edit3,
  Download,
  Upload,
  RotateCcw,
  BookOpen,
  CheckCircle2,
  XCircle,
  FileSpreadsheet,
  Copy,
  Check,
  RefreshCw,
  Wifi,
  Power,
  Search,
  Database,
  Trash2,
  Image as ImageIcon,
} from 'lucide-react';
import { useApp } from './AppContext';
import {
  ActivityCategory,
  Employee,
  LocationItem,
  SpreadsheetConfig,
  UserRole,
  WorkerCategory,
} from '@/lib/types';
import {
  applyPulledSpreadsheetData,
  compressLogoFile,
  formatBytes,
  normalizeLogoUrl,
  restoreDatabaseFromBackup,
  syncDatabaseWithSpreadsheet,
  syncDemoSeedWithSpreadsheet,
  toggleAccountStatus,
  updateAppSettings,
  updateSpreadsheetConfig,
  upsertActivityCategory,
  upsertEmployeeAndAccount,
  upsertLocation,
} from '@/lib/db';
import {
  callSpreadsheetBridge,
  DEFAULT_SPREADSHEET_CONFIG,
  extractSpreadsheetId,
  generateAppsScriptCode,
} from '@/lib/sheets';
import { formatJakartaDateTime, getJakartaTodayDate } from '@/lib/time';
import { WorkerCategoryLabel } from './StatusText';

type MasterTab =
  | 'employees'
  | 'locations'
  | 'keamanan'
  | 'kebersihan'
  | 'spreadsheet'
  | 'settings'
  | 'audit'
  | 'docs';

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin Kepegawaian',
  pic: 'PIC / Koordinator',
  kapustu: 'Kapustu Pembantu',
  petugas: 'Pegawai PJLP',
};

export default function MasterDataModule() {
  const { store, session, activeMode, updateStore, notify, resetDemoMode } = useApp();
  const [tab, setTab] = useState<MasterTab>('employees');

  // Account & Employee Filter State
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [empSearch, setEmpSearch] = useState('');

  // Employee & Account Form State
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editEmpId, setEditEmpId] = useState<string | undefined>(undefined);
  const [empCode, setEmpCode] = useState('');
  const [empInternalId, setEmpInternalId] = useState('');
  const [empName, setEmpName] = useState('');
  const [empCategory, setEmpCategory] = useState<Employee['category']>('keamanan');
  const [empPosition, setEmpPosition] = useState('PJLP Petugas Keamanan (PAM)');
  const [empLocationId, setEmpLocationId] = useState('');
  const [empPicId, setEmpPicId] = useState('');
  const [empKapustuId, setEmpKapustuId] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empRole, setEmpRole] = useState<UserRole>('petugas');
  const [empUsername, setEmpUsername] = useState('');
  const [empPassword, setEmpPassword] = useState('');
  const [empActive, setEmpActive] = useState(true);

  // Location Form State
  const [locFormOpen, setLocFormOpen] = useState(false);
  const [editLocId, setEditLocId] = useState<string | undefined>(undefined);
  const [locCode, setLocCode] = useState('');
  const [locName, setLocName] = useState('');
  const [locArea, setLocArea] = useState('');
  const [locAddress, setLocAddress] = useState('');
  const [locActive, setLocActive] = useState(true);

  // Category Form State
  const [catFormOpen, setCatFormOpen] = useState(false);
  const [editCatId, setEditCatId] = useState<string | undefined>(undefined);
  const [catCode, setCatCode] = useState('');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catActive, setCatActive] = useState(true);

  // Institution Settings State
  const [instName, setInstName] = useState(store?.app_settings.institutionName || '');
  const [instSub, setInstSub] = useState(store?.app_settings.institutionSubheader || '');
  const [instAddr, setInstAddr] = useState(store?.app_settings.institutionAddress || '');
  const [instContact, setInstContact] = useState(store?.app_settings.institutionContact || '');
  const [headName, setHeadName] = useState(store?.app_settings.headOfPuskesmasName || '');
  const [headNip, setHeadNip] = useState(store?.app_settings.headOfPuskesmasNip || '');
  const [adminName, setAdminName] = useState(store?.app_settings.headOfAdminName || '');
  const [adminNip, setAdminNip] = useState(store?.app_settings.headOfAdminNip || '');
  const [logoJayaRaya, setLogoJayaRaya] = useState(store?.app_settings.logoJayaRaya || '');
  const [logoKesehatan, setLogoKesehatan] = useState(store?.app_settings.logoKesehatan || '');
  const [logoJayaRayaUrl, setLogoJayaRayaUrl] = useState(
    store?.app_settings.logoJayaRaya && !store.app_settings.logoJayaRaya.startsWith('data:')
      ? store.app_settings.logoJayaRaya
      : ''
  );
  const [logoKesehatanUrl, setLogoKesehatanUrl] = useState(
    store?.app_settings.logoKesehatan && !store.app_settings.logoKesehatan.startsWith('data:')
      ? store.app_settings.logoKesehatan
      : ''
  );
  const [logoWarning, setLogoWarning] = useState<string | null>(null);
  const [confirmResetDemo, setConfirmResetDemo] = useState(false);

  // Google Spreadsheet & Code.gs State
  const [sheetDraft, setSheetDraft] = useState<SpreadsheetConfig>(
    () => store?.app_settings.spreadsheetConfig || { ...DEFAULT_SPREADSHEET_CONFIG }
  );
  const [copiedCodeGs, setCopiedCodeGs] = useState(false);
  const [sheetBusy, setSheetBusy] = useState<
    'ping' | 'sync' | 'seedDemo' | 'pull' | 'apply' | 'save' | null
  >(null);
  const [lastPulledData, setLastPulledData] = useState<Record<string, unknown> | null>(null);
  const [sheetTestResult, setSheetTestResult] = useState<{
    ok: boolean;
    message: string;
    pullCounts?: Record<string, number>;
  } | null>(null);

  const picList = useMemo(() => {
    if (!store) return [];
    return store.employees.filter((e) => {
      const u = store.users.find((usr) => usr.id === e.userId);
      return u?.role === 'pic' || u?.role === 'admin';
    });
  }, [store]);

  const kapustuList = useMemo(() => {
    if (!store) return [];
    return store.employees.filter((e) => {
      const u = store.users.find((usr) => usr.id === e.userId);
      return u?.role === 'kapustu';
    });
  }, [store]);

  const roleCounts = useMemo(() => {
    if (!store) return { all: 0, admin: 0, pic: 0, kapustu: 0, petugas: 0 };
    const counts = { all: store.employees.length, admin: 0, pic: 0, kapustu: 0, petugas: 0 };
    for (const emp of store.employees) {
      const u = store.users.find((usr) => usr.id === emp.userId);
      if (u?.role && u.role in counts) {
        counts[u.role] += 1;
      }
    }
    return counts;
  }, [store]);

  const filteredEmployees = useMemo(() => {
    if (!store) return [];
    const q = empSearch.trim().toLowerCase();
    return store.employees.filter((emp) => {
      const u = store.users.find((usr) => usr.id === emp.userId);
      if (roleFilter !== 'all' && u?.role !== roleFilter) return false;
      if (!q) return true;
      return (
        emp.fullName.toLowerCase().includes(q) ||
        emp.employeeCode.toLowerCase().includes(q) ||
        (u?.username || '').toLowerCase().includes(q) ||
        emp.position.toLowerCase().includes(q)
      );
    });
  }, [store, roleFilter, empSearch]);

  if (!store || !session) return null;

  const openNewEmployee = () => {
    setEditEmpId(undefined);
    setEmpCode(`PJLP-${String(store.employees.length + 1).padStart(3, '0')}`);
    setEmpInternalId('');
    setEmpName('');
    setEmpCategory('keamanan');
    setEmpPosition('PJLP Petugas Keamanan (PAM)');
    setEmpLocationId(store.locations[0]?.id || '');
    setEmpPicId(picList[0]?.id || '');
    setEmpKapustuId(kapustuList[0]?.id || '');
    setEmpPhone('');
    setEmpRole('petugas');
    setEmpUsername('');
    setEmpPassword('');
    setEmpActive(true);
    setEmpModalOpen(true);
  };

  const openEditEmployee = (emp: Employee) => {
    const usr = store.users.find((u) => u.id === emp.userId);
    setEditEmpId(emp.id);
    setEmpCode(emp.employeeCode);
    setEmpInternalId(emp.internalIdNumber);
    setEmpName(emp.fullName);
    setEmpCategory(emp.category);
    setEmpPosition(emp.position);
    setEmpLocationId(emp.locationId);
    setEmpPicId(emp.picId || '');
    setEmpKapustuId(emp.kapustuId || '');
    setEmpPhone(emp.phone || '');
    setEmpRole(usr?.role || 'petugas');
    setEmpUsername(usr?.username || '');
    setEmpPassword('');
    setEmpActive(emp.isActive);
    setEmpModalOpen(true);
  };

  const handleRoleChangeInForm = (nextRole: UserRole) => {
    setEmpRole(nextRole);
    if (!editEmpId) {
      if (nextRole === 'kapustu') {
        setEmpPosition('Kepala Puskesmas Pembantu (Kapustu)');
        setEmpCode(`KPST-${String(roleCounts.kapustu + 1).padStart(3, '0')}`);
      } else if (nextRole === 'pic') {
        setEmpPosition('PIC / Koordinator Lapangan PJLP');
        setEmpCode(`PIC-${String(roleCounts.pic + 1).padStart(3, '0')}`);
      } else if (nextRole === 'admin') {
        setEmpPosition('Admin Pengelola Kepegawaian');
        setEmpCode(`ADM-${String(roleCounts.admin + 1).padStart(3, '0')}`);
      } else {
        setEmpPosition(
          empCategory === 'kebersihan'
            ? 'PJLP Petugas Kebersihan (CS)'
            : 'PJLP Petugas Keamanan (PAM)'
        );
        setEmpCode(`PJLP-${String(store.employees.length + 1).padStart(3, '0')}`);
      }
    }
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await upsertEmployeeAndAccount(store, session, {
      id: editEmpId,
      employeeCode: empCode,
      internalIdNumber: empInternalId,
      fullName: empName,
      category: empRole === 'petugas' ? (empCategory === 'manajemen' ? 'keamanan' : empCategory) : 'manajemen',
      position: empPosition,
      locationId: empLocationId,
      picId: empRole === 'petugas' ? empPicId || undefined : undefined,
      kapustuId: empRole === 'petugas' ? empKapustuId || undefined : undefined,
      phone: empPhone,
      isActive: empActive,
      role: empRole,
      username: empUsername,
      password: empPassword || undefined,
    });
    if (!res.ok) {
      notify('error', res.error);
      return;
    }
    updateStore(res.store);
    setEmpModalOpen(false);
    notify('success', `Akun & data pegawai ${empName} (${ROLE_LABELS[empRole]}) berhasil disimpan.`);
  };

  const handleToggleAccountStatus = async (emp: Employee) => {
    const res = await toggleAccountStatus(store, session, emp.id);
    if (!res.ok) {
      notify('error', res.error);
      return;
    }
    updateStore(res.store);
    notify(
      'success',
      `Status akun ${emp.fullName} diubah menjadi ${emp.isActive ? 'Nonaktif' : 'Aktif'}.`
    );
  };

  const openNewLocation = () => {
    setEditLocId(undefined);
    setLocCode(`PST-0${store.locations.length + 1}`);
    setLocName('');
    setLocArea('');
    setLocAddress('');
    setLocActive(true);
    setLocFormOpen(true);
  };

  const openEditLocation = (loc: LocationItem) => {
    setEditLocId(loc.id);
    setLocCode(loc.code);
    setLocName(loc.name);
    setLocArea(loc.islandArea);
    setLocAddress(loc.address);
    setLocActive(loc.isActive);
    setLocFormOpen(true);
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locName.trim()) {
      notify('error', 'Nama lokasi wajib diisi.');
      return;
    }
    const res = await upsertLocation(store, session, {
      id: editLocId,
      code: locCode,
      name: locName,
      islandArea: locArea,
      address: locAddress,
      isActive: locActive,
    });
    if (!res.ok) {
      notify('error', res.error);
      return;
    }
    updateStore(res.store);
    setLocFormOpen(false);
    notify('success', `Lokasi ${locName} berhasil disimpan.`);
  };

  const currentWorkerCat: WorkerCategory = tab === 'kebersihan' ? 'kebersihan' : 'keamanan';

  const openNewCategory = () => {
    const count = store.activity_categories.filter(
      (c) => c.workerCategory === currentWorkerCat
    ).length;
    setEditCatId(undefined);
    setCatCode(
      `${currentWorkerCat === 'keamanan' ? 'KMN' : 'KBR'}-${String(count + 1).padStart(2, '0')}`
    );
    setCatName('');
    setCatDesc('');
    setCatActive(true);
    setCatFormOpen(true);
  };

  const openEditCategory = (cat: ActivityCategory) => {
    setEditCatId(cat.id);
    setCatCode(cat.code);
    setCatName(cat.name);
    setCatDesc(cat.description);
    setCatActive(cat.isActive);
    setCatFormOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) {
      notify('error', 'Nama aktivitas wajib diisi.');
      return;
    }
    const res = await upsertActivityCategory(store, session, {
      id: editCatId,
      code: catCode,
      name: catName,
      workerCategory: currentWorkerCat,
      description: catDesc,
      isActive: catActive,
    });
    if (!res.ok) {
      notify('error', res.error);
      return;
    }
    updateStore(res.store);
    setCatFormOpen(false);
    notify('success', `Master aktivitas "${catName}" berhasil disimpan.`);
  };

  const handleLogoFileUpload = async (
    target: 'jayaRaya' | 'kesehatan',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoWarning(null);
    try {
      const res = await compressLogoFile(file, 320);
      if (target === 'jayaRaya') {
        setLogoJayaRaya(res.dataUrl);
        setLogoJayaRayaUrl('');
      } else {
        setLogoKesehatan(res.dataUrl);
        setLogoKesehatanUrl('');
      }
      notify(
        'success',
        `Logo ${target === 'jayaRaya' ? 'Jaya Raya' : 'Kesehatan'} berhasil dimuat (${formatBytes(res.sizeBytes)}). Klik Simpan Pengaturan Instansi untuk menerapkan ke semua PDF.`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memproses file logo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleApplyLogoUrl = (target: 'jayaRaya' | 'kesehatan', raw: string) => {
    if (target === 'jayaRaya') setLogoJayaRayaUrl(raw);
    else setLogoKesehatanUrl(raw);

    const parsed = normalizeLogoUrl(raw);
    if (parsed.warning) {
      setLogoWarning(parsed.warning);
      return;
    }
    setLogoWarning(null);
    if (target === 'jayaRaya') setLogoJayaRaya(parsed.url);
    else setLogoKesehatan(parsed.url);
  };

  const handleSaveInstitutionSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateAppSettings(store, session, {
      ...store.app_settings,
      institutionName: instName,
      institutionSubheader: instSub,
      institutionAddress: instAddr,
      institutionContact: instContact,
      headOfPuskesmasName: headName,
      headOfPuskesmasNip: headNip,
      headOfAdminName: adminName,
      headOfAdminNip: adminNip,
      logoJayaRaya: logoJayaRaya || undefined,
      logoKesehatan: logoKesehatan || undefined,
    });
    if (!res.ok) {
      notify('error', res.error);
      return;
    }
    updateStore(res.store);
    notify(
      'success',
      'Pengaturan kop instansi, logo Jaya Raya & Kesehatan, dan pejabat penandatangan berhasil disimpan.'
    );
  };

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_sikendi_pjlp_${activeMode}_${getJakartaTodayDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'File backup database JSON berhasil diunduh.');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await restoreDatabaseFromBackup(activeMode, session, text);
    e.target.value = '';
    if (!res.ok) {
      notify('error', res.error);
      return;
    }
    updateStore(res.store);
    notify('success', 'Pemulihan database dari file backup berhasil.');
  };

  // Spreadsheet & Code.gs Handlers
  const generatedCodeGs = generateAppsScriptCode(sheetDraft);

  const handleSaveSpreadsheetConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSheetBusy('save');
    const cleaned: SpreadsheetConfig = {
      ...sheetDraft,
      spreadsheetId: sheetDraft.spreadsheetId || extractSpreadsheetId(sheetDraft.spreadsheetUrl),
    };
    const res = await updateSpreadsheetConfig(store, session, cleaned);
    setSheetBusy(null);
    if (!res.ok) {
      notify('error', res.error);
      return;
    }
    setSheetDraft(cleaned);
    updateStore(res.store);
    notify('success', 'Konfigurasi database Google Spreadsheet & Code.gs berhasil disimpan.');
  };

  const handlePingSpreadsheet = async () => {
    if (!sheetDraft.webAppUrl.trim()) {
      notify('error', 'Masukkan URL Web App Google Apps Script (/exec) terlebih dahulu.');
      return;
    }
    setSheetBusy('ping');
    setSheetTestResult(null);
    const res = await callSpreadsheetBridge({
      webAppUrl: sheetDraft.webAppUrl.trim(),
      apiKey: sheetDraft.apiKey.trim(),
      action: 'ping',
    });
    setSheetBusy(null);
    if (!res.ok) {
      const msg = res.error || 'Gagal menghubungi Web App Code.gs.';
      setSheetTestResult({ ok: false, message: msg });
      notify('error', msg);
      return;
    }
    const okMsg =
      res.message ||
      `Koneksi berhasil ke Spreadsheet (${String((res as { spreadsheetName?: string }).spreadsheetName || 'Google Sheets')}).`;
    setSheetTestResult({ ok: true, message: okMsg });
    notify('success', okMsg);
  };

  const handleSyncToSpreadsheet = async () => {
    if (!sheetDraft.webAppUrl.trim()) {
      notify('error', 'Masukkan URL Web App Google Apps Script (/exec) terlebih dahulu.');
      return;
    }
    setSheetBusy('sync');
    setSheetTestResult(null);
    const res = await syncDatabaseWithSpreadsheet(store, session, sheetDraft);
    setSheetBusy(null);
    if (!res.ok) {
      setSheetTestResult({ ok: false, message: res.error });
      notify('error', res.error);
      return;
    }
    updateStore(res.store);
    setSheetDraft(res.store.app_settings.spreadsheetConfig || sheetDraft);
    setSheetTestResult({ ok: true, message: res.message });
    notify('success', res.message);
  };

  const handleSeedDemoToSpreadsheet = async () => {
    if (!sheetDraft.webAppUrl.trim()) {
      notify('error', 'Masukkan URL Web App Google Apps Script (/exec) terlebih dahulu.');
      return;
    }
    setSheetBusy('seedDemo');
    setSheetTestResult(null);
    const res = await syncDemoSeedWithSpreadsheet(store, session, sheetDraft);
    setSheetBusy(null);
    if (!res.ok) {
      setSheetTestResult({ ok: false, message: res.error });
      notify('error', res.error);
      return;
    }
    updateStore(res.store);
    setSheetDraft(res.store.app_settings.spreadsheetConfig || sheetDraft);
    setSheetTestResult({
      ok: true,
      message: res.message,
      pullCounts: res.counts,
    });
    notify('success', res.message);
  };

  const handlePullFromSpreadsheet = async () => {
    if (!sheetDraft.webAppUrl.trim()) {
      notify('error', 'Masukkan URL Web App Google Apps Script (/exec) terlebih dahulu.');
      return;
    }
    setSheetBusy('pull');
    setSheetTestResult(null);
    setLastPulledData(null);
    const res = await callSpreadsheetBridge({
      webAppUrl: sheetDraft.webAppUrl.trim(),
      apiKey: sheetDraft.apiKey.trim(),
      action: 'pullAll',
    });
    setSheetBusy(null);
    if (!res.ok) {
      const msg = res.error || 'Gagal menarik data dari Google Spreadsheet.';
      setSheetTestResult({ ok: false, message: msg });
      notify('error', msg);
      return;
    }
    const payload = (res.data || {}) as Record<string, unknown>;
    setLastPulledData(payload);
    const countOf = (key: string) => (Array.isArray(payload[key]) ? payload[key].length : 0);
    const pullCounts = {
      Akun_Pengguna: countOf('users'),
      Pegawai_PJLP: countOf('employees'),
      Lokasi_Kerja: countOf('locations'),
      Katalog_Aktivitas: countOf('activity_categories'),
      Jurnal_Aktivitas: countOf('activity_logs'),
      Foto_Bukti: countOf('activity_photos'),
      Validasi_PIC_Kapustu: countOf('validations'),
      Penilaian_Pegawai: countOf('employee_evaluations'),
      Jadwal_Kerja: countOf('work_schedules'),
      Log_Audit: countOf('audit_logs'),
    };
    const msg =
      'Berhasil membaca isi sheet dari Google Spreadsheet. Klik "Terapkan ke Aplikasi" untuk memuat akun & data dari GAS.';
    setSheetTestResult({ ok: true, message: msg, pullCounts });
    notify('success', 'Berhasil membaca struktur & isi sheet dari Google Spreadsheet.');
  };

  const handleApplyPulledData = async () => {
    if (!lastPulledData) return;
    setSheetBusy('apply');
    const res = await applyPulledSpreadsheetData(store, session, lastPulledData);
    setSheetBusy(null);
    if (!res.ok) {
      setSheetTestResult({ ok: false, message: res.error });
      notify('error', res.error);
      return;
    }
    updateStore(res.store);
    setSheetTestResult({ ok: true, message: res.message });
    notify('success', res.message);
  };

  const handleCopyCodeGs = async () => {
    try {
      await navigator.clipboard.writeText(generatedCodeGs);
      setCopiedCodeGs(true);
      notify('success', 'Skrip Code.gs berhasil disalin ke clipboard.');
      setTimeout(() => setCopiedCodeGs(false), 2500);
    } catch {
      notify('error', 'Gagal menyalin otomatis. Silakan salin manual dari kotak kode.');
    }
  };

  const handleDownloadCodeGs = () => {
    const blob = new Blob([generatedCodeGs], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'File Code.gs berhasil diunduh.');
  };

  const keamananCatalog = store.activity_categories.filter((c) => c.workerCategory === 'keamanan');
  const kebersihanCatalog = store.activity_categories.filter(
    (c) => c.workerCategory === 'kebersihan'
  );

  const savedSheetMeta = store.app_settings.spreadsheetConfig;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F1E3D] tracking-tight">
          Pengelolaan Akun, Master Data &amp; Database Spreadsheet
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Kelola akun 4 peran (Admin, PIC, Kapustu Pembantu, Pegawai PJLP), lokasi kerja, katalog
          aktivitas, serta integrasi Google Spreadsheet &amp; Code.gs.
        </p>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
        {[
          { id: 'employees', label: `Pengelolaan Akun (${store.employees.length})`, Icon: Users },
          { id: 'spreadsheet', label: 'Spreadsheet & Code.gs', Icon: FileSpreadsheet },
          { id: 'locations', label: 'Lokasi Kerja', Icon: MapPin },
          { id: 'keamanan', label: `Katalog Keamanan (${keamananCatalog.length})`, Icon: Shield },
          {
            id: 'kebersihan',
            label: `Katalog Kebersihan (${kebersihanCatalog.length})`,
            Icon: Sparkles,
          },
          { id: 'settings', label: 'Instansi & Backup', Icon: Settings },
          { id: 'audit', label: 'Audit Log', Icon: History },
          { id: 'docs', label: 'Panduan & Deployment', Icon: BookOpen },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as MasterTab)}
            className={`px-3 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-white text-[#0F1E3D] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <item.Icon className="w-3.5 h-3.5" />
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: PENGELOLAAN AKUN (4 PERAN) & PEGAWAI */}
      {tab === 'employees' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#0F1E3D]">
                Pengelolaan Akun 4 Peran (Admin, PIC, Kapustu Pembantu, Pegawai PJLP)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Atur hak akses, unit kerja Pustu, penunjukan Kapustu/PIC pengawas, dan reset kata
                sandi akun
              </p>
            </div>
            <button
              type="button"
              onClick={openNewEmployee}
              className="h-9 px-3.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Akun / Pegawai</span>
            </button>
          </div>

          {/* Role Filter Strip + Search */}
          <div className="px-4 sm:px-5 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `Semua (${roleCounts.all})` },
                  { id: 'admin', label: `Admin (${roleCounts.admin})` },
                  { id: 'pic', label: `PIC (${roleCounts.pic})` },
                  { id: 'kapustu', label: `Kapustu Pembantu (${roleCounts.kapustu})` },
                  { id: 'petugas', label: `Pegawai PJLP (${roleCounts.petugas})` },
                ] as const
              ).map((rf) => (
                <button
                  key={rf.id}
                  type="button"
                  onClick={() => setRoleFilter(rf.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    roleFilter === rf.id
                      ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {rf.label}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                placeholder="Cari nama, username, ID..."
                className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
              />
            </div>
          </div>

          {empModalOpen && (
            <form
              onSubmit={handleSaveEmployee}
              className="p-5 bg-slate-50 border-b border-slate-200 space-y-4"
            >
              <h3 className="text-xs font-bold text-[#0F1E3D]">
                {editEmpId ? 'Edit Data Akun & Pegawai' : 'Tambah Akun & Pegawai Baru'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Hak Akses (Role)</label>
                  <select
                    value={empRole}
                    onChange={(e) => handleRoleChangeInForm(e.target.value as UserRole)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg font-semibold text-[#0F1E3D]"
                  >
                    <option value="petugas">Pegawai PJLP</option>
                    <option value="kapustu">Kapustu Pembantu</option>
                    <option value="pic">PIC / Pimpinan</option>
                    <option value="admin">Admin Kepegawaian</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">ID Pegawai</label>
                  <input
                    required
                    value={empCode}
                    onChange={(e) => setEmpCode(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nama Lengkap</label>
                  <input
                    required
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    No. Identitas Internal / NIP
                  </label>
                  <input
                    required
                    value={empInternalId}
                    onChange={(e) => setEmpInternalId(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                {empRole === 'petugas' && (
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Jenis Petugas</label>
                    <select
                      value={empCategory === 'manajemen' ? 'keamanan' : empCategory}
                      onChange={(e) => {
                        const c = e.target.value as Employee['category'];
                        setEmpCategory(c);
                        setEmpPosition(
                          c === 'keamanan'
                            ? 'PJLP Petugas Keamanan (PAM)'
                            : 'PJLP Petugas Kebersihan (CS)'
                        );
                      }}
                      className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="keamanan">Keamanan</option>
                      <option value="kebersihan">Kebersihan</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Jabatan</label>
                  <input
                    required
                    value={empPosition}
                    onChange={(e) => setEmpPosition(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Lokasi Penempatan / Pustu
                  </label>
                  <select
                    value={empLocationId}
                    onChange={(e) => setEmpLocationId(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  >
                    {store.locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                </div>

                {empRole === 'petugas' && (
                  <>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">PIC Pengawas</label>
                      <select
                        value={empPicId}
                        onChange={(e) => setEmpPicId(e.target.value)}
                        className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                      >
                        <option value="">-- Pilih PIC --</option>
                        {picList.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.fullName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Kapustu Pembantu Penilai
                      </label>
                      <select
                        value={empKapustuId}
                        onChange={(e) => setEmpKapustuId(e.target.value)}
                        className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                      >
                        <option value="">-- Otomatis sesuai lokasi Pustu --</option>
                        {kapustuList.map((k) => (
                          <option key={k.id} value={k.id}>
                            {k.fullName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div>
                  <label className="block font-medium text-slate-700 mb-1">No. HP / WhatsApp</label>
                  <input
                    value={empPhone}
                    onChange={(e) => setEmpPhone(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Username Login</label>
                  <input
                    required
                    value={empUsername}
                    onChange={(e) => setEmpUsername(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {editEmpId ? 'Kata Sandi Baru (Opsional)' : 'Kata Sandi Awal (Min. 6)'}
                  </label>
                  <input
                    type="password"
                    required={!editEmpId}
                    value={empPassword}
                    onChange={(e) => setEmpPassword(e.target.value)}
                    placeholder={editEmpId ? 'Kosongkan jika tetap' : 'Minimal 6 karakter'}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Status Akun</label>
                  <select
                    value={empActive ? 'active' : 'inactive'}
                    onChange={(e) => setEmpActive(e.target.value === 'active')}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="active">Aktif</option>
                    <option value="inactive">Nonaktif</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEmpModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0F1E3D] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Simpan Akun &amp; Pegawai
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-3 px-4">ID &amp; Nama Pegawai</th>
                  <th className="py-3 px-3">Kategori / Peran Akun</th>
                  <th className="py-3 px-3">Lokasi Penempatan</th>
                  <th className="py-3 px-3">PIC &amp; Kapustu Pengawas</th>
                  <th className="py-3 px-3">Username</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredEmployees.map((emp) => {
                  const usr = store.users.find((u) => u.id === emp.userId);
                  const loc = store.locations.find((l) => l.id === emp.locationId);
                  const pic = store.employees.find((p) => p.id === emp.picId);
                  const kapustu = store.employees.find((k) => k.id === emp.kapustuId);
                  const isSelf = emp.id === session.employeeId;
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{emp.fullName}</p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {emp.employeeCode} · {emp.internalIdNumber}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <WorkerCategoryLabel category={emp.category} />
                        <p className="text-[11px] font-semibold text-[#0F1E3D] mt-0.5">
                          {usr?.role ? ROLE_LABELS[usr.role] : '-'}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-slate-700">{loc?.name || '-'}</td>
                      <td className="py-3 px-3 text-slate-700 space-y-0.5">
                        <p>PIC: {pic?.fullName || '-'}</p>
                        {usr?.role === 'petugas' && (
                          <p className="text-[11px] text-slate-500">
                            Kapustu: {kapustu?.fullName || 'Sesuai lokasi Pustu'}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-700">
                        {usr?.username || '-'}
                      </td>
                      <td className="py-3 px-3">
                        {emp.isActive ? (
                          <span className="inline-flex items-center gap-1 text-[#0F766E] font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Aktif
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-400 font-medium">
                            <XCircle className="w-3.5 h-3.5" /> Nonaktif
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => openEditEmployee(emp)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => handleToggleAccountStatus(emp)}
                              className={`inline-flex items-center gap-1 text-xs font-semibold cursor-pointer ${
                                emp.isActive
                                  ? 'text-slate-500 hover:text-red-700'
                                  : 'text-[#0F766E] hover:text-[#0D9488]'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                              {emp.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredEmployees.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                      Tidak ada akun yang cocok dengan filter pencarian.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: DATABASE GOOGLE SPREADSHEET & CODE.GS */}
      {tab === 'spreadsheet' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Spreadsheet Connection Config */}
          <form
            onSubmit={handleSaveSpreadsheetConfig}
            className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-[#0F1E3D] flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#0D9488]" />
                  <span>Pengaturan Database Google Spreadsheet</span>
                </h2>
                <p className="text-slate-500 mt-0.5">
                  Hubungkan aplikasi dengan Google Sheets melalui Google Apps Script Web App
                  (Code.gs) sebagai backend penyimpanan spreadsheet.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold shrink-0 ${
                  savedSheetMeta?.lastSyncStatus === 'success'
                    ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]'
                    : savedSheetMeta?.lastSyncStatus === 'error'
                      ? 'bg-red-50 text-red-700 border border-red-200'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}
              >
                {savedSheetMeta?.lastSyncStatus === 'success'
                  ? 'Tersinkronisasi'
                  : savedSheetMeta?.lastSyncStatus === 'error'
                    ? 'Perlu Cek Koneksi'
                    : 'Siap Dikonfigurasi'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sheetDraft.enabled}
                  onChange={(e) =>
                    setSheetDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="accent-[#0D9488]"
                />
                <span className="font-semibold text-[#0F1E3D]">Aktifkan Koneksi Spreadsheet</span>
              </label>
              <label className="flex items-center gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sheetDraft.autoSync}
                  onChange={(e) =>
                    setSheetDraft((prev) => ({ ...prev, autoSync: e.target.checked }))
                  }
                  className="accent-[#0D9488]"
                />
                <span className="font-semibold text-[#0F1E3D]">Tandai Sinkronisasi Otomatis</span>
              </label>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Link Google Spreadsheet
                </label>
                <input
                  type="url"
                  value={sheetDraft.spreadsheetUrl}
                  onChange={(e) => {
                    const url = e.target.value;
                    const extracted = extractSpreadsheetId(url);
                    setSheetDraft((prev) => ({
                      ...prev,
                      spreadsheetUrl: url,
                      spreadsheetId: extracted || prev.spreadsheetId,
                    }));
                  }}
                  placeholder="https://docs.google.com/spreadsheets/d/1AbC.../edit"
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-slate-900"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  ID Spreadsheet akan otomatis diekstrak dari URL dan disisipkan ke skrip Code.gs.
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  ID Google Spreadsheet
                </label>
                <input
                  value={sheetDraft.spreadsheetId}
                  onChange={(e) =>
                    setSheetDraft((prev) => ({ ...prev, spreadsheetId: e.target.value.trim() }))
                  }
                  placeholder="1AbCdEfGhIjKlMnOpQrStUvWxYz..."
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  URL Web App Google Apps Script (<span className="font-mono">/exec</span>)
                </label>
                <input
                  type="url"
                  value={sheetDraft.webAppUrl}
                  onChange={(e) =>
                    setSheetDraft((prev) => ({ ...prev, webAppUrl: e.target.value.trim() }))
                  }
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Token Keamanan API Key (Opsional, cocokkan dengan <span className="font-mono">API_KEY</span> di Code.gs)
                </label>
                <input
                  value={sheetDraft.apiKey}
                  onChange={(e) =>
                    setSheetDraft((prev) => ({ ...prev, apiKey: e.target.value.trim() }))
                  }
                  placeholder="Contoh: pkss-sikendi-pjlp-2026"
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg font-mono text-slate-900"
                />
              </div>
            </div>

            {savedSheetMeta?.lastSyncAt && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-0.5">
                <p>
                  Sinkronisasi terakhir:{' '}
                  <strong className="font-mono text-[#0F1E3D]">
                    {formatJakartaDateTime(savedSheetMeta.lastSyncAt)}
                  </strong>
                </p>
                {savedSheetMeta.lastSyncMessage && <p>{savedSheetMeta.lastSyncMessage}</p>}
              </div>
            )}

            {sheetTestResult && (
              <div
                className={`p-3 rounded-lg border text-xs space-y-2 ${
                  sheetTestResult.ok
                    ? 'bg-[#F0FDFA] border-[#99F6E4] text-[#0F766E]'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                <p className="font-semibold">{sheetTestResult.message}</p>
                {sheetTestResult.pullCounts && (
                  <div className="grid grid-cols-2 gap-1 pt-1 text-[11px] font-mono">
                    {Object.entries(sheetTestResult.pullCounts).map(([sheet, count]) => (
                      <div key={sheet}>
                        {sheet}: <strong>{count}</strong> baris
                      </div>
                    ))}
                  </div>
                )}
                {sheetTestResult.ok && lastPulledData && (
                  <button
                    type="button"
                    disabled={sheetBusy !== null}
                    onClick={handleApplyPulledData}
                    className="h-8 px-3 bg-[#0F1E3D] hover:bg-[#172B54] text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {sheetBusy === 'apply'
                        ? 'Menerapkan...'
                        : 'Terapkan Akun & Data dari GAS ke Aplikasi'}
                    </span>
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
              <button
                type="submit"
                disabled={sheetBusy !== null}
                className="h-9 px-4 bg-[#0F1E3D] hover:bg-[#172B54] text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
              >
                {sheetBusy === 'save' ? 'Menyimpan...' : 'Simpan Konfigurasi'}
              </button>
              <button
                type="button"
                disabled={sheetBusy !== null}
                onClick={handlePingSpreadsheet}
                className="h-9 px-3.5 bg-white border border-slate-300 hover:bg-slate-50 text-[#0F1E3D] font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Wifi className="w-3.5 h-3.5 text-[#0D9488]" />
                <span>{sheetBusy === 'ping' ? 'Menguji...' : 'Uji Koneksi (Ping)'}</span>
              </button>
              <button
                type="button"
                disabled={sheetBusy !== null}
                onClick={handleSyncToSpreadsheet}
                className="h-9 px-3.5 bg-[#0D9488] hover:bg-[#0F766E] text-white font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${sheetBusy === 'sync' ? 'animate-spin' : ''}`} />
                <span>
                  {sheetBusy === 'sync' ? 'Menyinkronkan...' : 'Kirim Semua Data ke Sheet'}
                </span>
              </button>
              <button
                type="button"
                disabled={sheetBusy !== null}
                onClick={handleSeedDemoToSpreadsheet}
                className="h-9 px-3.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Database className="w-3.5 h-3.5" />
                <span>
                  {sheetBusy === 'seedDemo'
                    ? 'Menyimpan Dummy...'
                    : 'Simpan Data Dummy & Akun ke GAS'}
                </span>
              </button>
              <button
                type="button"
                disabled={sheetBusy !== null}
                onClick={handlePullFromSpreadsheet}
                className="h-9 px-3.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{sheetBusy === 'pull' ? 'Membaca...' : 'Cek Isi Sheet (Pull)'}</span>
              </button>
            </div>
          </form>

          {/* Right Column: Generated Code.gs Script & Deployment Guide */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-[#0F1E3D]">
                  Skrip Backend Google Apps Script (<span className="font-mono">Code.gs</span>)
                </h2>
                <p className="text-slate-500 mt-0.5">
                  Otomatis membentuk 11 tab sheet termasuk{' '}
                  <span className="font-mono">Akun_Pengguna</span>,{' '}
                  <span className="font-mono">Pegawai_PJLP</span>,{' '}
                  <span className="font-mono">Foto_Bukti</span> &amp;{' '}
                  <span className="font-mono">Jurnal_Aktivitas</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyCodeGs}
                  className="h-8 px-3 bg-slate-100 hover:bg-slate-200 text-[#0F1E3D] font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedCodeGs ? (
                    <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedCodeGs ? 'Tersalin' : 'Salin Code.gs'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCodeGs}
                  className="h-8 px-3 bg-[#0F1E3D] hover:bg-[#172B54] text-white font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Code.gs</span>
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-[11px] text-slate-700">
              <p className="font-bold text-[#0F1E3D]">Langkah Pemasangan di Google Spreadsheet:</p>
              <ol className="list-decimal pl-4 space-y-1">
                <li>
                  Buat atau buka Google Spreadsheet baru, lalu klik menu{' '}
                  <strong>Ekstensi → Apps Script</strong>.
                </li>
                <li>
                  Hapus isi default editor <span className="font-mono">Code.gs</span>, tempel seluruh
                  skrip di bawah ini, lalu tekan <strong>Simpan</strong>.
                </li>
                <li>
                  Klik <strong>Terapkan (Deploy) → Deployment Baru → Aplikasi Web</strong>. Setel{' '}
                  <em>Jalankan sebagai: Saya</em> dan{' '}
                  <strong><em>Yang memiliki akses: Siapa saja (Anyone)</em></strong> (wajib agar tidak
                  muncul error <span className="font-mono">&lt;!DOCTYPE</span>).
                </li>
                <li>
                  Salin URL <span className="font-mono">/exec</span> hasil deploy ke kolom{' '}
                  <strong>URL Web App</strong> di sebelah kiri, lalu tekan{' '}
                  <strong>Uji Koneksi (Ping)</strong> dan{' '}
                  <strong>Simpan Data Dummy &amp; Akun ke GAS</strong> (atau jalankan fungsi{' '}
                  <span className="font-mono">seedDummyDanAkun</span> langsung dari editor Apps
                  Script).
                </li>
                <li>
                  Setiap kali memperbarui <span className="font-mono">Code.gs</span>, pilih{' '}
                  <strong>Kelola Deployment → Edit → Versi Baru</strong> agar perubahan aktif.
                </li>
              </ol>
            </div>

            <pre className="p-3.5 bg-slate-900 text-slate-100 rounded-xl font-mono text-[11px] leading-relaxed overflow-auto max-h-[380px] border border-slate-800">
              {generatedCodeGs}
            </pre>
          </div>
        </div>
      )}

      {/* TAB 3: LOCATIONS */}
      {tab === 'locations' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#0F1E3D]">Master Lokasi Penempatan</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Puskesmas Kepulauan Seribu Selatan, Pustu Pulau Lancang, Pulau Pari, Untung Jawa &amp;
                unit lainnya
              </p>
            </div>
            <button
              type="button"
              onClick={openNewLocation}
              className="h-9 px-3.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Lokasi</span>
            </button>
          </div>

          {locFormOpen && (
            <form
              onSubmit={handleSaveLocation}
              className="p-5 bg-slate-50 border-b border-slate-200 space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Kode Lokasi</label>
                  <input
                    required
                    value={locCode}
                    onChange={(e) => setLocCode(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Nama Lokasi</label>
                  <input
                    required
                    value={locName}
                    onChange={(e) => setLocName(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Wilayah Pulau</label>
                  <input
                    required
                    value={locArea}
                    onChange={(e) => setLocArea(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-medium text-slate-700 mb-1">Alamat Lengkap</label>
                  <input
                    value={locAddress}
                    onChange={(e) => setLocAddress(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={locActive ? 'active' : 'inactive'}
                    onChange={(e) => setLocActive(e.target.value === 'active')}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="active">Aktif</option>
                    <option value="inactive">Nonaktif</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLocFormOpen(false)}
                  className="px-4 py-2 text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0F1E3D] text-white font-semibold rounded-lg cursor-pointer"
                >
                  Simpan Lokasi
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-3 px-4">Kode</th>
                  <th className="py-3 px-3">Nama Lokasi</th>
                  <th className="py-3 px-3">Wilayah</th>
                  <th className="py-3 px-3">Alamat</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {store.locations.map((loc) => (
                  <tr key={loc.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-slate-600">{loc.code}</td>
                    <td className="py-3 px-3 font-semibold text-slate-900">{loc.name}</td>
                    <td className="py-3 px-3 text-slate-700">{loc.islandArea}</td>
                    <td className="py-3 px-3 text-slate-600">{loc.address}</td>
                    <td className="py-3 px-3">
                      {loc.isActive ? (
                        <span className="text-[#0F766E] font-medium">Aktif</span>
                      ) : (
                        <span className="text-slate-400">Nonaktif</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEditLocation(loc)}
                        className="text-xs font-semibold text-[#0D9488] cursor-pointer"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 4 & 5: KEAMANAN / KEBERSIHAN CATALOGS */}
      {(tab === 'keamanan' || tab === 'kebersihan') && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#0F1E3D]">
                Master Katalog Aktivitas{' '}
                {tab === 'keamanan' ? 'Petugas Keamanan' : 'Petugas Kebersihan'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Dipisahkan secara otomatis pada form jurnal sesuai kategori petugas yang login
              </p>
            </div>
            <button
              type="button"
              onClick={openNewCategory}
              className="h-9 px-3.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Aktivitas</span>
            </button>
          </div>

          {catFormOpen && (
            <form
              onSubmit={handleSaveCategory}
              className="p-5 bg-slate-50 border-b border-slate-200 space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Kode</label>
                  <input
                    required
                    value={catCode}
                    onChange={(e) => setCatCode(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Nama Aktivitas</label>
                  <input
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={catActive ? 'active' : 'inactive'}
                    onChange={(e) => setCatActive(e.target.value === 'active')}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="active">Aktif</option>
                    <option value="inactive">Nonaktif</option>
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <label className="block font-medium text-slate-700 mb-1">
                    Standar / Deskripsi Pelaksanaan
                  </label>
                  <input
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCatFormOpen(false)}
                  className="px-4 py-2 text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0F1E3D] text-white font-semibold rounded-lg cursor-pointer"
                >
                  Simpan Aktivitas
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-3 px-4">Kode</th>
                  <th className="py-3 px-3">Nama Aktivitas</th>
                  <th className="py-3 px-3">Deskripsi</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {(tab === 'keamanan' ? keamananCatalog : kebersihanCatalog).map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {c.code}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{c.name}</td>
                    <td className="py-2.5 px-3 text-slate-600">{c.description}</td>
                    <td className="py-2.5 px-3">
                      {c.isActive ? (
                        <span className="text-[#0F766E] font-medium">Aktif</span>
                      ) : (
                        <span className="text-slate-400">Nonaktif</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEditCategory(c)}
                        className="text-xs font-semibold text-[#0D9488] cursor-pointer"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 6: INSTITUTION SETTINGS & DATABASE BACKUP */}
      {tab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveInstitutionSettings}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs"
          >
            <h2 className="text-sm font-bold text-[#0F1E3D]">
              Pengaturan Kop Instansi &amp; Pejabat Pengesahan Laporan SPJ
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Baris 1 Kop Instansi</label>
                <input
                  value={instName}
                  onChange={(e) => setInstName(e.target.value)}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Baris 2 Kop Instansi</label>
                <input
                  value={instSub}
                  onChange={(e) => setInstSub(e.target.value)}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Alamat Instansi</label>
                <input
                  value={instAddr}
                  onChange={(e) => setInstAddr(e.target.value)}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kontak &amp; Email</label>
                <input
                  value={instContact}
                  onChange={(e) => setInstContact(e.target.value)}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Nama Kepala Puskesmas
                  </label>
                  <input
                    value={headName}
                    onChange={(e) => setHeadName(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    NIP Kepala Puskesmas
                  </label>
                  <input
                    value={headNip}
                    onChange={(e) => setHeadNip(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Nama Admin Kepegawaian
                  </label>
                  <input
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    NIP Admin Kepegawaian
                  </label>
                  <input
                    value={adminNip}
                    onChange={(e) => setAdminNip(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              {/* Institutional Letterhead Logos for Every PDF Download / Print */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div>
                  <h3 className="text-xs font-bold text-[#0F1E3D] flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-[#0D9488]" />
                    <span>Logo Kop Surat PDF (Jaya Raya &amp; Kesehatan)</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Otomatis ditampilkan di kiri &amp; kanan setiap halaman judul laporan PDF dan
                    hasil cetak. Unggah file PNG/JPG logo langsung (disarankan PNG transparan).
                  </p>
                </div>

                {logoWarning && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                    {logoWarning}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Logo Jaya Raya (Left) */}
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">Logo Kiri — Jaya Raya</span>
                      {logoJayaRaya && (
                        <button
                          type="button"
                          onClick={() => {
                            setLogoJayaRaya('');
                            setLogoJayaRayaUrl('');
                          }}
                          className="text-[11px] text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center overflow-hidden shrink-0">
                        {logoJayaRaya ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={logoJayaRaya}
                            alt="Logo Jaya Raya"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-slate-300" />
                        )}
                      </div>
                      <div className="flex-1 space-y-1.5 min-w-0">
                        <label className="h-8 px-2.5 bg-[#0F1E3D] hover:bg-[#172B54] text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>Upload PNG/JPG</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleLogoFileUpload('jayaRaya', e)}
                            className="hidden"
                          />
                        </label>
                        <input
                          type="text"
                          value={logoJayaRayaUrl}
                          onChange={(e) => handleApplyLogoUrl('jayaRaya', e.target.value)}
                          placeholder="Atau tempel URL / ID file gambar Drive"
                          className="w-full h-8 px-2 text-[11px] bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Logo Kesehatan (Right) */}
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">Logo Kanan — Kesehatan</span>
                      {logoKesehatan && (
                        <button
                          type="button"
                          onClick={() => {
                            setLogoKesehatan('');
                            setLogoKesehatanUrl('');
                          }}
                          className="text-[11px] text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center overflow-hidden shrink-0">
                        {logoKesehatan ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={logoKesehatan}
                            alt="Logo Kesehatan"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-slate-300" />
                        )}
                      </div>
                      <div className="flex-1 space-y-1.5 min-w-0">
                        <label className="h-8 px-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>Upload PNG/JPG</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleLogoFileUpload('kesehatan', e)}
                            className="hidden"
                          />
                        </label>
                        <input
                          type="text"
                          value={logoKesehatanUrl}
                          onChange={(e) => handleApplyLogoUrl('kesehatan', e.target.value)}
                          placeholder="Atau tempel URL / ID file gambar Drive"
                          className="w-full h-8 px-2 text-[11px] bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Mini Preview of Kop Surat */}
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-2">
                    Pratinjau Kop Surat PDF
                  </p>
                  <div className="flex items-center justify-between gap-3 pb-2 border-b-2 border-[#0F1E3D]">
                    <div className="w-11 h-11 flex items-center justify-center shrink-0">
                      {logoJayaRaya ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={logoJayaRaya}
                          alt="Pratinjau Logo Jaya Raya"
                          referrerPolicy="no-referrer"
                          className="max-w-full max-h-full object-contain"
                        />
                      ) : (
                        <span className="text-[9px] text-slate-400 text-center leading-tight">
                          Jaya Raya
                        </span>
                      )}
                    </div>
                    <div className="text-center min-w-0 flex-1">
                      <p className="text-[10px] font-bold text-[#0F1E3D] truncate">
                        {instName || 'NAMA INSTANSI'}
                      </p>
                      <p className="text-xs font-bold text-[#0F1E3D] truncate">
                        {instSub || 'SUB HEADER INSTANSI'}
                      </p>
                      <p className="text-[9px] text-slate-500 truncate">{instAddr}</p>
                    </div>
                    <div className="w-11 h-11 flex items-center justify-center shrink-0">
                      {logoKesehatan ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={logoKesehatan}
                          alt="Pratinjau Logo Kesehatan"
                          referrerPolicy="no-referrer"
                          className="max-w-full max-h-full object-contain"
                        />
                      ) : (
                        <span className="text-[9px] text-slate-400 text-center leading-tight">
                          Kesehatan
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="pt-2">
              <button
                type="submit"
                className="h-10 px-4 bg-[#0F1E3D] hover:bg-[#172B54] text-white font-semibold rounded-lg cursor-pointer"
              >
                Simpan Pengaturan Instansi
              </button>
            </div>
          </form>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h2 className="text-sm font-bold text-[#0F1E3D]">Backup &amp; Pemulihan Database</h2>
              <p className="text-slate-600 leading-relaxed">
                Seluruh koleksi database ({store.activity_logs.length} jurnal,{' '}
                {store.activity_photos.length} foto, {store.validations.length} validasi,{' '}
                {(store.employee_evaluations || []).length} penilaian pegawai,{' '}
                {store.audit_logs.length} log audit) tersimpan persisten pada IndexedDB peramban dan
                dapat dicadangkan kapan saja ke file JSON.
              </p>
              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="h-10 px-4 bg-[#0D9488] hover:bg-[#0F766E] text-white font-semibold rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Backup Database (.JSON)</span>
                </button>
                <label className="h-10 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-[#0F1E3D] font-semibold rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>Pulihkan Database dari File Backup</span>
                  <input
                    type="file"
                    accept="application/json"
                    onChange={handleImportBackup}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {activeMode === 'demo' && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                <h2 className="text-sm font-bold text-[#0F1E3D]">Reset Data Demonstrasi</h2>
                <p className="text-slate-600">
                  Mengembalikan dataset demonstrasi ke kondisi contoh awal. Tidak memengaruhi ruang
                  Data Operasional.
                </p>
                {confirmResetDemo ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await resetDemoMode();
                        setConfirmResetDemo(false);
                      }}
                      className="px-3.5 py-2 bg-red-600 text-white font-semibold rounded-lg cursor-pointer"
                    >
                      Ya, Atur Ulang Demo
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetDemo(false)}
                      className="px-3 py-2 text-slate-600 cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetDemo(true)}
                    className="h-9 px-3.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Atur Ulang Data Demo</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 7: AUDIT LOG */}
      {tab === 'audit' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#0F1E3D]">
                Jejak Audit Aktivitas Sistem (Asia/Jakarta — WIB)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Merekam login, pembuatan jurnal, validasi Kapustu/PIC, penilaian pegawai, serta
                sinkronisasi Spreadsheet
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {store.audit_logs.length} entri
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Waktu (WIB)</th>
                  <th className="py-2.5 px-3">Pelaku</th>
                  <th className="py-2.5 px-3">Aksi</th>
                  <th className="py-2.5 px-3">Koleksi</th>
                  <th className="py-2.5 px-4">Ringkasan Perubahan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {store.audit_logs.slice(0, 100).map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {formatJakartaDateTime(a.timestamp)}
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-slate-900">{a.actorName}</p>
                      <p className="text-[11px] text-slate-500 uppercase">{a.actorRole}</p>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#0F1E3D]">
                      {a.action}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{a.collection}</td>
                    <td className="py-2.5 px-4 text-slate-700">{a.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 8: INSTALLATION & DEPLOYMENT DOCUMENTATION */}
      {tab === 'docs' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 text-xs text-slate-700 leading-relaxed">
          <div>
            <h2 className="text-base font-bold text-[#0F1E3D]">
              Identitas, Filosofi &amp; Dokumentasi SIKENDI PJLP – Puskesmas Kepulauan Seribu Selatan
            </h2>
            <p className="text-[#0F766E] font-medium italic mt-0.5">
              &ldquo;Satu Aktivitas, Satu Catatan, Satu Bukti Kinerja.&rdquo;
            </p>
            <p className="text-slate-500 mt-1">
              Panduan identitas sistem dan operasional teknis untuk tim IT Puskesmas Kepulauan Seribu Selatan
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F1E3D]">
                Filosofi SIKENDI PJLP
              </h3>
              <ul className="space-y-1 text-slate-700">
                <li>
                  <strong>Sistem Informasi:</strong> Administrasi berbasis digital dan terintegrasi.
                </li>
                <li>
                  <strong>Kinerja Harian:</strong> Setiap pekerjaan didokumentasikan setiap hari.
                </li>
                <li>
                  <strong>Digital:</strong> Mewujudkan pencatatan yang modern, transparan, dan akuntabel.
                </li>
                <li>
                  <strong>PJLP:</strong> Mendukung pengelolaan kinerja petugas keamanan dan kebersihan.
                </li>
              </ul>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F1E3D]">
                8 Modul Utama Aplikasi
              </h3>
              <ol className="list-decimal pl-4 space-y-0.5 text-slate-700">
                <li>Dashboard kinerja PJLP.</li>
                <li>Kalender aktivitas harian.</li>
                <li>Catatan jam mulai dan selesai pekerjaan.</li>
                <li>Uraian kegiatan dan dokumentasi foto.</li>
                <li>Validasi pimpinan atau PIC.</li>
                <li>Penilaian kinerja harian.</li>
                <li>Rekapitulasi bulanan.</li>
                <li>Cetak laporan sebagai dasar administrasi dan SPJ.</li>
              </ol>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#0F1E3D]">
                1. Arsitektur Penyimpanan &amp; Spreadsheet Bridge
              </h3>
              <p>
                Aplikasi menyimpan seluruh data secara persisten menggunakan IndexedDB lokal
                (terisolasi antara ruang <strong>Data Demonstrasi</strong> dan{' '}
                <strong>Data Operasional</strong>) dan dapat disinkronkan ke Google Spreadsheet
                melalui endpoint Web App <span className="font-mono">Code.gs</span>.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#0F1E3D]">2. Alur 4 Peran Pengguna</h3>
              <ol className="list-decimal pl-4 space-y-1">
                <li>
                  <strong>Admin Kepegawaian</strong> mengelola akun 4 peran, lokasi, master
                  aktivitas, pengaturan instansi, dan sinkronisasi Spreadsheet.
                </li>
                <li>
                  <strong>Petugas PJLP</strong> mengisi jurnal harian pada Kalender Aktivitas
                  disertai foto bukti kegiatan.
                </li>
                <li>
                  <strong>Kapustu Pembantu &amp; PIC</strong> memvalidasi aktivitas PJLP serta
                  mengisi Form Penilaian Pegawai 3 kriteria (≥ 75 Baik, &lt; 75 Buruk).
                </li>
                <li>
                  Admin &amp; Pimpinan mencetak/mengunduh Laporan Rekapitulasi SPJ bulanan PDF
                  &amp; Excel.
                </li>
              </ol>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#0F1E3D]">3. Instalasi &amp; Build Lokal</h3>
              <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg font-mono text-[11px] overflow-x-auto">
{`npm install
npm run build
npm run start`}
              </pre>
              <p>
                Aplikasi dibangun dengan Next.js 15 (React 19 + TypeScript + Tailwind CSS v4) dan
                mendukung PWA (installable di desktop &amp; mobile).
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#0F1E3D]">
                4. Backup Berkala &amp; Sinkronisasi Spreadsheet
              </h3>
              <p>
                Gunakan tab <strong>Spreadsheet &amp; Code.gs</strong> untuk menghubungkan database
                ke Google Sheets instansi, serta tombol <strong>Unduh Backup Database (.JSON)</strong>{' '}
                setiap akhir bulan sebelum penutupan SPJ.
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
