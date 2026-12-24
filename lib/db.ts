import {
  ActivityCategory,
  ActivityLog,
  ActivityPhoto,
  AppSettings,
  AuditLog,
  AuthSession,
  DatasetMode,
  DatasetStore,
  Employee,
  EmployeeEvaluation,
  LocationItem,
  MonthlyReportRecord,
  ScheduleStatus,
  SpreadsheetConfig,
  UserAccount,
  UserRole,
  ValidationDecision,
  ValidationRecord,
  WorkSchedule,
} from './types';
import { createDemoSeed, createSeedForMode, hashPasswordSync } from './seed';
import {
  computeEmployeePerformance,
  getEvaluationCategoryStatus,
  getMonthDateRange,
} from './scoring';
import {
  buildSpreadsheetSyncPayload,
  callSpreadsheetBridge,
  DEFAULT_SPREADSHEET_CONFIG,
} from './sheets';
import {
  findTimeConflict,
  getJakartaCurrentMonth,
  getJakartaNowISO,
  validateAndCalculateDuration,
} from './time';

const IDB_NAME = 'si_jaga_bersih_pkss_db';
const IDB_VERSION = 1;
const IDB_STORE = 'datasets';
const SESSION_KEY = 'sijagabersih_auth_session_v1';
const FALLBACK_PREFIX = 'sijagabersih_dataset_v1_';

function openIDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(key: string): Promise<DatasetStore | null> {
  const db = await openIDB();
  if (!db) {
    try {
      const raw = localStorage.getItem(FALLBACK_PREFIX + key);
      return raw ? (JSON.parse(raw) as DatasetStore) : null;
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as DatasetStore) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(key: string, value: DatasetStore): Promise<void> {
  const db = await openIDB();
  if (!db) {
    try {
      localStorage.setItem(FALLBACK_PREFIX + key, JSON.stringify(value));
    } catch {
      // Ignore quota errors on fallback
    }
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}

export function canSupervisorAccessEmployee(
  store: DatasetStore,
  session: AuthSession,
  emp: Employee
): boolean {
  if (session.role === 'admin') return true;
  if (session.role === 'pic') {
    return emp.picId === session.employeeId;
  }
  if (session.role === 'kapustu') {
    if (emp.kapustuId === session.employeeId || emp.picId === session.employeeId) return true;
    const kapustuEmp = store.employees.find((e) => e.id === session.employeeId);
    return Boolean(kapustuEmp?.locationId && emp.locationId === kapustuEmp.locationId);
  }
  return emp.id === session.employeeId;
}

export function canSupervisorAccessLog(
  store: DatasetStore,
  session: AuthSession,
  log: ActivityLog
): boolean {
  if (session.role === 'admin') return true;
  if (session.role === 'pic') {
    return log.picId === session.employeeId;
  }
  if (session.role === 'kapustu') {
    if (log.kapustuId === session.employeeId || log.picId === session.employeeId) return true;
    const kapustuEmp = store.employees.find((e) => e.id === session.employeeId);
    return Boolean(kapustuEmp?.locationId && log.locationId === kapustuEmp.locationId);
  }
  return log.employeeId === session.employeeId;
}

export async function loadDataset(mode: DatasetMode): Promise<DatasetStore> {
  const existing = await idbGet(mode);
  if (existing && existing.users && existing.locations && existing.activity_categories) {
    if (mode === 'demo' && (!existing.version || existing.version < 2)) {
      const freshDemo = createSeedForMode('demo');
      await idbSet('demo', freshDemo);
      return freshDemo;
    }
    const normalized: DatasetStore = {
      ...existing,
      employee_evaluations: existing.employee_evaluations || [],
      app_settings: {
        ...existing.app_settings,
        spreadsheetConfig: existing.app_settings.spreadsheetConfig || { ...DEFAULT_SPREADSHEET_CONFIG },
      },
    };
    return normalized;
  }
  const seeded = createSeedForMode(mode);
  await idbSet(mode, seeded);
  return seeded;
}

export async function saveDataset(store: DatasetStore): Promise<void> {
  await idbSet(store.mode, store);
}

export async function resetDataset(mode: DatasetMode): Promise<DatasetStore> {
  const fresh = createSeedForMode(mode);
  await idbSet(mode, fresh);
  return fresh;
}

export function loadSavedSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore
  }
}

function appendAudit(
  store: DatasetStore,
  actor: { id: string; name: string; role: UserRole },
  action: AuditLog['action'],
  collection: string,
  targetId: string,
  summary: string,
  details?: string
): AuditLog[] {
  const entry: AuditLog = {
    id: generateId('aud'),
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    collection,
    targetId,
    summary,
    details,
    timestamp: getJakartaNowISO(),
    isDemo: store.mode === 'demo',
  };
  return [entry, ...store.audit_logs].slice(0, 1000);
}

function recomputeCurrentMonthScores(store: DatasetStore): DatasetStore {
  const currentMonth = getJakartaCurrentMonth();
  const { startDate, endDate } = getMonthDateRange(currentMonth);
  const pjlp = store.employees.filter(
    (e) => e.category === 'keamanan' || e.category === 'kebersihan'
  );
  const scores = pjlp.map((emp) =>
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
  return {
    ...store,
    performance_scores: scores,
  };
}

/**
 * Authenticates username/password against the selected dataset mode (demo or operational).
 */
export async function authenticateUser(
  mode: DatasetMode,
  username: string,
  password: string
): Promise<{ ok: true; session: AuthSession; store: DatasetStore } | { ok: false; error: string }> {
  const store = await loadDataset(mode);
  const cleanUsername = username.trim().toLowerCase();
  const user = store.users.find((u) => u.username.toLowerCase() === cleanUsername);

  if (!user) {
    return { ok: false, error: 'Username tidak ditemukan pada mode data yang dipilih.' };
  }
  if (!user.isActive) {
    return { ok: false, error: 'Akun ini sedang dinonaktifkan oleh Admin Kepegawaian.' };
  }
  const hashed = hashPasswordSync(password);
  if (user.passwordHash !== hashed) {
    return { ok: false, error: 'Kata sandi salah. Silakan periksa kembali.' };
  }

  const nowISO = getJakartaNowISO();
  const session: AuthSession = {
    userId: user.id,
    username: user.username,
    role: user.role,
    fullName: user.fullName,
    employeeId: user.employeeId,
    mode,
    loginAt: nowISO,
  };

  const updatedStore: DatasetStore = {
    ...store,
    audit_logs: appendAudit(
      store,
      { id: user.id, name: user.fullName, role: user.role },
      'LOGIN',
      'users',
      user.id,
      `Pengguna ${user.username} (${user.role.toUpperCase()}) masuk ke sistem`
    ),
  };

  await saveDataset(updatedStore);
  saveSession(session);
  return { ok: true, session, store: updatedStore };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Resize an uploaded institutional logo while preserving PNG transparency
 * for sharp rendering on PDF letterheads.
 */
export function compressLogoFile(file: File, maxSize = 320): Promise<{
  dataUrl: string;
  sizeBytes: number;
  originalSizeBytes: number;
}> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('File logo harus berupa gambar (PNG, JPG, WebP, atau SVG).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file logo.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Format gambar logo tidak dapat diproses.'));
      img.onload = () => {
        const ratio = Math.min(1, maxSize / img.width, maxSize / img.height);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            dataUrl: reader.result as string,
            sizeBytes: file.size,
            originalSizeBytes: file.size,
          });
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/png');
        const base64Len = dataUrl.includes(',') ? dataUrl.split(',')[1].length : dataUrl.length;
        const sizeBytes = Math.round((base64Len * 3) / 4);
        resolve({ dataUrl, sizeBytes, originalSizeBytes: file.size });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Normalize a direct image URL or Google Drive file link for logo display.
 * Warns when a Google Drive folder link/ID is pasted instead of a direct image file.
 */
export function normalizeLogoUrl(raw: string): { url: string; warning?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { url: '' };
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('/')) {
    return { url: trimmed };
  }
  if (
    trimmed.includes('/drive/folders/') ||
    trimmed === '1XxJujvKp8Iz8SWOZRlQap0U9hlyEOTRc'
  ) {
    return {
      url: '',
      warning:
        'Tautan tersebut adalah folder Google Drive, bukan file gambar. Silakan unggah file PNG/JPG logo langsung atau tempel link file gambar masing-masing logo.',
    };
  }
  const fileMatch = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch?.[1]) {
    return { url: `https://drive.google.com/thumbnail?id=${fileMatch[1]}&sz=w400` };
  }
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (trimmed.includes('drive.google.com') && idMatch?.[1]) {
    return { url: `https://drive.google.com/thumbnail?id=${idMatch[1]}&sz=w400` };
  }
  if (/^[a-zA-Z0-9_-]{20,}$/.test(trimmed)) {
    return { url: `https://drive.google.com/thumbnail?id=${trimmed}&sz=w400` };
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return { url: trimmed };
  }
  return {
    url: trimmed,
    warning: 'Gunakan file gambar (PNG/JPG) atau URL gambar yang diawali https://',
  };
}

/**
 * Automatically compress an uploaded image File into a small JPEG dataURL
 * to save mobile bandwidth and local storage.
 */
export function compressImageFile(
  file: File,
  options?: {
    maxWidth?: number;
    maxHeight?: number;
    initialQuality?: number;
    maxBytes?: number;
  }
): Promise<{
  dataUrl: string;
  sizeBytes: number;
  originalSizeBytes: number;
  width: number;
  height: number;
  compressionRatio: number;
  mimeType: string;
}> {
  const maxWidth = options?.maxWidth ?? 720;
  const maxHeight = options?.maxHeight ?? 720;
  const initialQuality = options?.initialQuality ?? 0.58;
  const maxBytes = options?.maxBytes ?? 85 * 1024; // Target <= ~85 KB

  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('File harus berupa gambar (JPG, PNG, atau WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
      img.onload = () => {
        const calcDims = (capW: number, capH: number) => {
          const ratio = Math.min(1, capW / img.width, capH / img.height);
          return {
            w: Math.max(1, Math.round(img.width * ratio)),
            h: Math.max(1, Math.round(img.height * ratio)),
          };
        };

        let { w, h } = calcDims(maxWidth, maxHeight);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            dataUrl: reader.result as string,
            sizeBytes: file.size,
            originalSizeBytes: file.size,
            width: img.width,
            height: img.height,
            compressionRatio: 0,
            mimeType: file.type,
          });
          return;
        }

        const encode = (width: number, height: number, quality: number) => {
          canvas.width = width;
          canvas.height = height;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          const url = canvas.toDataURL('image/jpeg', quality);
          const base64Len = url.includes(',') ? url.split(',')[1].length : url.length;
          const bytes = Math.round((base64Len * 3) / 4);
          return { url, bytes };
        };

        let quality = initialQuality;
        let result = encode(w, h, quality);

        // Adaptive compression loop: lower quality first, then dimensions if still over budget
        while (result.bytes > maxBytes && quality > 0.36) {
          quality = Math.max(0.36, Number((quality - 0.08).toFixed(2)));
          result = encode(w, h, quality);
        }

        let shrinkSteps = 0;
        while (result.bytes > maxBytes && shrinkSteps < 3 && Math.max(w, h) > 360) {
          w = Math.max(1, Math.round(w * 0.8));
          h = Math.max(1, Math.round(h * 0.8));
          result = encode(w, h, quality);
          shrinkSteps += 1;
        }

        const saved =
          file.size > 0
            ? Math.max(0, Math.round(((file.size - result.bytes) / file.size) * 100))
            : 0;

        resolve({
          dataUrl: result.url,
          sizeBytes: result.bytes,
          originalSizeBytes: file.size,
          width: w,
          height: h,
          compressionRatio: saved,
          mimeType: 'image/jpeg',
        });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Create or update an Activity Log with strict RBAC, category segregation, time validation, and overlap prevention.
 */
export async function upsertActivityLog(
  store: DatasetStore,
  session: AuthSession,
  payload: {
    id?: string;
    employeeId?: string;
    date: string;
    categoryId: string;
    startTime: string;
    endTime: string;
    crossesMidnight: boolean;
    description: string;
    workResult: string;
    submitForValidation: boolean;
    newPhotos?: Array<{
      fileName: string;
      mimeType: string;
      dataUrl: string;
      sizeBytes: number;
      originalSizeBytes?: number;
    }>;
    keepPhotoIds?: string[];
    correctionReason?: string;
  }
): Promise<{ ok: true; store: DatasetStore; log: ActivityLog } | { ok: false; error: string }> {
  const targetEmployeeId =
    session.role === 'petugas' ? session.employeeId : payload.employeeId || session.employeeId;

  const employee = store.employees.find((e) => e.id === targetEmployeeId);
  if (!employee) {
    return { ok: false, error: 'Data pegawai tidak ditemukan.' };
  }
  if (employee.category !== 'keamanan' && employee.category !== 'kebersihan') {
    return { ok: false, error: 'Hanya pegawai PJLP Keamanan atau Kebersihan yang dapat mengisi jurnal aktivitas.' };
  }

  // Enforce strict category separation (Section 8 PENTING)
  const category = store.activity_categories.find((c) => c.id === payload.categoryId && c.isActive);
  if (!category) {
    return { ok: false, error: 'Jenis aktivitas tidak valid atau tidak aktif.' };
  }
  if (category.workerCategory !== employee.category) {
    return {
      ok: false,
      error: `Aktivitas "${category.name}" bukan milik kategori ${employee.category.toUpperCase()}.`,
    };
  }

  // Validate start/end time & midnight crossing
  const timeCheck = validateAndCalculateDuration(
    payload.startTime,
    payload.endTime,
    payload.crossesMidnight
  );
  if (!timeCheck.valid) {
    return { ok: false, error: timeCheck.error || 'Rentang waktu tidak valid.' };
  }

  // Check overlap for same employee
  const conflict = findTimeConflict(store.activity_logs, {
    id: payload.id,
    employeeId: employee.id,
    date: payload.date,
    startTime: payload.startTime,
    endTime: payload.endTime,
    crossesMidnight: payload.crossesMidnight,
  });
  if (conflict) {
    return {
      ok: false,
      error: `Benturan waktu dengan aktivitas "${conflict.categoryName}" (${conflict.startTime}–${conflict.endTime}${conflict.crossesMidnight ? ' +1h' : ''}) pada tanggal ${conflict.date}.`,
    };
  }

  if (payload.description.trim().length < 5) {
    return { ok: false, error: 'Uraian/keterangan pekerjaan wajib diisi minimal 5 karakter.' };
  }

  const nowISO = getJakartaNowISO();
  const location = store.locations.find((l) => l.id === employee.locationId);
  const existing = payload.id ? store.activity_logs.find((l) => l.id === payload.id) : undefined;

  if (existing) {
    // RBAC check
    if (session.role === 'petugas' && existing.employeeId !== session.employeeId) {
      return { ok: false, error: 'Akses ditolak: Anda hanya dapat mengubah jurnal milik Anda sendiri.' };
    }
    if (existing.isLocked || existing.status === 'approved') {
      if (session.role !== 'admin') {
        return {
          ok: false,
          error:
            'Catatan yang sudah disetujui berstatus terkunci dan tidak dapat diubah langsung oleh petugas. Hubungi Admin Kepegawaian untuk mekanisme koreksi resmi.',
        };
      }
      if (!payload.correctionReason || payload.correctionReason.trim().length < 10) {
        return {
          ok: false,
          error: 'Koreksi catatan yang sudah disetujui wajib menyertakan alasan koreksi (min. 10 karakter) untuk jejak audit.',
        };
      }
    }
  }

  const logId = existing ? existing.id : generateId('act');

  // Manage photos
  const retainedPhotoIds = payload.keepPhotoIds ?? existing?.photoIds ?? [];
  const addedPhotos: ActivityPhoto[] = (payload.newPhotos || []).map((p) => ({
    id: generateId('pho'),
    activityLogId: logId,
    employeeId: employee.id,
    fileName: p.fileName,
    mimeType: p.mimeType,
    dataUrl: p.dataUrl,
    sizeBytes: p.sizeBytes,
    originalSizeBytes: p.originalSizeBytes,
    uploadedAt: nowISO,
    isDemo: store.mode === 'demo',
  }));
  const finalPhotoIds = [...retainedPhotoIds, ...addedPhotos.map((p) => p.id)];

  const isAdminCorrection = Boolean(existing && existing.isLocked && session.role === 'admin');
  const nextStatus: ActivityLog['status'] = isAdminCorrection
    ? 'pending_validation'
    : payload.submitForValidation
      ? 'pending_validation'
      : 'draft';

  const savedLog: ActivityLog = {
    id: logId,
    employeeId: employee.id,
    employeeName: employee.fullName,
    workerCategory: employee.category,
    locationId: employee.locationId,
    locationName: location?.name || existing?.locationName || '-',
    picId: employee.picId,
    kapustuId: employee.kapustuId,
    date: payload.date,
    categoryId: category.id,
    categoryName: category.name,
    startTime: payload.startTime,
    endTime: payload.endTime,
    crossesMidnight: payload.crossesMidnight,
    durationMinutes: timeCheck.durationMinutes,
    description: payload.description.trim(),
    workResult: payload.workResult.trim(),
    photoIds: finalPhotoIds,
    status: nextStatus,
    isLocked: false,
    lastValidationId: isAdminCorrection ? undefined : existing?.lastValidationId,
    validatorName: isAdminCorrection ? undefined : existing?.validatorName,
    validatedAt: isAdminCorrection ? undefined : existing?.validatedAt,
    picNotes: isAdminCorrection ? undefined : existing?.picNotes,
    taskComplianceScore: isAdminCorrection ? undefined : existing?.taskComplianceScore,
    qualityScore: isAdminCorrection ? undefined : existing?.qualityScore,
    correctionCount: isAdminCorrection
      ? (existing?.correctionCount || 0) + 1
      : existing?.correctionCount || 0,
    lastCorrectionReason: isAdminCorrection
      ? payload.correctionReason?.trim()
      : existing?.lastCorrectionReason,
    submittedAt:
      nextStatus === 'pending_validation' ? nowISO : existing?.submittedAt,
    createdAt: existing ? existing.createdAt : nowISO,
    updatedAt: nowISO,
    isDemo: store.mode === 'demo',
  };

  const nextLogs = existing
    ? store.activity_logs.map((l) => (l.id === logId ? savedLog : l))
    : [savedLog, ...store.activity_logs];

  const nextPhotos = [
    ...store.activity_photos.filter(
      (p) => p.activityLogId !== logId || retainedPhotoIds.includes(p.id)
    ),
    ...addedPhotos,
  ];

  const actionType: AuditLog['action'] = isAdminCorrection
    ? 'CORRECTION'
    : payload.submitForValidation
      ? 'SUBMIT'
      : existing
        ? 'UPDATE'
        : 'CREATE';

  const auditSummary = isAdminCorrection
    ? `Koreksi resmi atas jurnal terkunci (${savedLog.employeeName}, ${savedLog.date}): ${payload.correctionReason}`
    : `${existing ? 'Memperbarui' : 'Membuat'} jurnal aktivitas "${savedLog.categoryName}" (${savedLog.date}, ${savedLog.startTime}–${savedLog.endTime}) — Status: ${nextStatus}`;

  let updatedStore: DatasetStore = {
    ...store,
    activity_logs: nextLogs,
    activity_photos: nextPhotos,
    audit_logs: appendAudit(
      store,
      { id: session.userId, name: session.fullName, role: session.role },
      actionType,
      'activity_logs',
      logId,
      auditSummary
    ),
  };
  updatedStore = recomputeCurrentMonthScores(updatedStore);
  await saveDataset(updatedStore);
  return { ok: true, store: updatedStore, log: savedLog };
}

export async function deleteActivityLog(
  store: DatasetStore,
  session: AuthSession,
  logId: string
): Promise<{ ok: true; store: DatasetStore } | { ok: false; error: string }> {
  const existing = store.activity_logs.find((l) => l.id === logId);
  if (!existing) return { ok: false, error: 'Catatan aktivitas tidak ditemukan.' };

  if (session.role === 'petugas') {
    if (existing.employeeId !== session.employeeId) {
      return { ok: false, error: 'Anda tidak berhak menghapus catatan petugas lain.' };
    }
    if (existing.status !== 'draft' && existing.status !== 'needs_revision') {
      return { ok: false, error: 'Hanya catatan berstatus Draft atau Perlu Perbaikan yang dapat dihapus.' };
    }
  } else if (session.role === 'pic') {
    return { ok: false, error: 'PIC tidak dapat menghapus catatan petugas; gunakan tindakan Tolak atau Kembalikan.' };
  }

  let updatedStore: DatasetStore = {
    ...store,
    activity_logs: store.activity_logs.filter((l) => l.id !== logId),
    activity_photos: store.activity_photos.filter((p) => p.activityLogId !== logId),
    audit_logs: appendAudit(
      store,
      { id: session.userId, name: session.fullName, role: session.role },
      'DELETE',
      'activity_logs',
      logId,
      `Menghapus jurnal "${existing.categoryName}" milik ${existing.employeeName} (${existing.date})`
    ),
  };
  updatedStore = recomputeCurrentMonthScores(updatedStore);
  await saveDataset(updatedStore);
  return { ok: true, store: updatedStore };
}

/**
 * PIC or Admin validates an activity log. Enforces PIC scope & mandatory reason on reject/revision.
 */
export async function validateActivityLog(
  store: DatasetStore,
  session: AuthSession,
  payload: {
    activityLogId: string;
    decision: ValidationDecision;
    notes: string;
    taskComplianceScore: number;
    qualityScore: number;
  }
): Promise<{ ok: true; store: DatasetStore } | { ok: false; error: string }> {
  if (session.role !== 'pic' && session.role !== 'kapustu' && session.role !== 'admin') {
    return {
      ok: false,
      error: 'Hanya Kapustu Pembantu, PIC, atau Admin Kepegawaian yang berwenang memvalidasi aktivitas.',
    };
  }

  const log = store.activity_logs.find((l) => l.id === payload.activityLogId);
  if (!log) return { ok: false, error: 'Aktivitas tidak ditemukan.' };

  if (!canSupervisorAccessLog(store, session, log)) {
    return {
      ok: false,
      error: 'Akses ditolak: Anda hanya dapat memvalidasi aktivitas petugas di unit/tanggung jawab Anda.',
    };
  }

  if (
    (payload.decision === 'rejected' || payload.decision === 'needs_revision') &&
    payload.notes.trim().length < 5
  ) {
    return {
      ok: false,
      error: 'Alasan penolakan atau catatan perbaikan wajib diisi (minimal 5 karakter).',
    };
  }

  const compliance = Math.max(0, Math.min(100, Math.round(payload.taskComplianceScore)));
  const quality = Math.max(0, Math.min(100, Math.round(payload.qualityScore)));
  const nowISO = getJakartaNowISO();

  const valRecord: ValidationRecord = {
    id: generateId('val'),
    activityLogId: log.id,
    employeeId: log.employeeId,
    validatorId: session.employeeId || session.userId,
    validatorName: session.fullName,
    decision: payload.decision,
    notes:
      payload.notes.trim() ||
      (payload.decision === 'approved' ? 'Disetujui sesuai bukti pelaksanaan.' : ''),
    taskComplianceScore: compliance,
    qualityScore: quality,
    validatedAt: nowISO,
    isDemo: store.mode === 'demo',
  };

  const updatedLog: ActivityLog = {
    ...log,
    status: payload.decision,
    isLocked: payload.decision === 'approved',
    lastValidationId: valRecord.id,
    validatorName: session.fullName,
    validatedAt: nowISO,
    picNotes: valRecord.notes,
    taskComplianceScore: compliance,
    qualityScore: quality,
    updatedAt: nowISO,
  };

  const decisionLabel =
    payload.decision === 'approved'
      ? 'MENYETUJUI'
      : payload.decision === 'rejected'
        ? 'MENOLAK'
        : 'MENGEMBALIKAN UNTUK PERBAIKAN';

  let updatedStore: DatasetStore = {
    ...store,
    activity_logs: store.activity_logs.map((l) => (l.id === log.id ? updatedLog : l)),
    validations: [valRecord, ...store.validations],
    audit_logs: appendAudit(
      store,
      { id: session.userId, name: session.fullName, role: session.role },
      'VALIDATE',
      'activity_logs',
      log.id,
      `${decisionLabel} aktivitas "${log.categoryName}" milik ${log.employeeName} (${log.date}). Nilai Kesesuaian: ${compliance}, Kualitas: ${quality}. Catatan: ${valRecord.notes}`
    ),
  };
  updatedStore = recomputeCurrentMonthScores(updatedStore);
  await saveDataset(updatedStore);
  return { ok: true, store: updatedStore };
}

/**
 * Admin Master Data: Upsert Employee + Linked User Account
 */
export async function upsertEmployeeAndAccount(
  store: DatasetStore,
  session: AuthSession,
  payload: {
    id?: string;
    employeeCode: string;
    internalIdNumber: string;
    fullName: string;
    category: Employee['category'];
    position: string;
    locationId: string;
    picId?: string;
    kapustuId?: string;
    phone?: string;
    isActive: boolean;
    role: UserRole;
    username: string;
    password?: string; // required on create, optional on edit
  }
): Promise<{ ok: true; store: DatasetStore } | { ok: false; error: string }> {
  if (session.role !== 'admin') {
    return { ok: false, error: 'Hanya Admin Kepegawaian yang dapat mengelola data akun & pegawai.' };
  }
  const cleanUsername = payload.username.trim().toLowerCase();
  if (!cleanUsername || cleanUsername.length < 3) {
    return { ok: false, error: 'Username minimal 3 karakter.' };
  }

  const existingEmp = payload.id ? store.employees.find((e) => e.id === payload.id) : undefined;
  const existingUser = existingEmp?.userId
    ? store.users.find((u) => u.id === existingEmp.userId)
    : undefined;

  const usernameClash = store.users.find(
    (u) => u.username.toLowerCase() === cleanUsername && u.id !== existingUser?.id
  );
  if (usernameClash) {
    return { ok: false, error: `Username "${cleanUsername}" sudah digunakan oleh akun lain.` };
  }

  if (!existingUser && (!payload.password || payload.password.length < 6)) {
    return { ok: false, error: 'Kata sandi awal minimal 6 karakter.' };
  }

  const nowISO = getJakartaNowISO();
  const empId = existingEmp ? existingEmp.id : generateId('emp');
  const userId = existingUser ? existingUser.id : generateId('usr');

  const empRecord: Employee = {
    id: empId,
    employeeCode: payload.employeeCode.trim(),
    internalIdNumber: payload.internalIdNumber.trim(),
    fullName: payload.fullName.trim(),
    category: payload.category,
    position: payload.position.trim(),
    locationId: payload.locationId,
    picId: payload.picId || undefined,
    kapustuId: payload.kapustuId || undefined,
    userId,
    phone: payload.phone?.trim(),
    isActive: payload.isActive,
    createdAt: existingEmp ? existingEmp.createdAt : nowISO,
    updatedAt: nowISO,
    isDemo: store.mode === 'demo',
  };

  const userRecord: UserAccount = {
    id: userId,
    username: cleanUsername,
    passwordHash:
      payload.password && payload.password.trim().length > 0
        ? hashPasswordSync(payload.password.trim())
        : existingUser!.passwordHash,
    role: payload.role,
    fullName: payload.fullName.trim(),
    employeeId: empId,
    isActive: payload.isActive,
    createdAt: existingUser ? existingUser.createdAt : nowISO,
    updatedAt: nowISO,
    isDemo: store.mode === 'demo',
  };

  const nextEmployees = existingEmp
    ? store.employees.map((e) => (e.id === empId ? empRecord : e))
    : [...store.employees, empRecord];
  const nextUsers = existingUser
    ? store.users.map((u) => (u.id === userId ? userRecord : u))
    : [...store.users, userRecord];

  let updatedStore: DatasetStore = {
    ...store,
    employees: nextEmployees,
    users: nextUsers,
    audit_logs: appendAudit(
      store,
      { id: session.userId, name: session.fullName, role: session.role },
      existingEmp ? 'UPDATE' : 'CREATE',
      'users',
      userId,
      `${existingEmp ? 'Memperbarui' : 'Menambahkan'} akun ${empRecord.fullName} (${userRecord.username}, role: ${userRecord.role.toUpperCase()})`
    ),
  };
  updatedStore = recomputeCurrentMonthScores(updatedStore);
  await saveDataset(updatedStore);
  return { ok: true, store: updatedStore };
}

export async function toggleAccountStatus(
  store: DatasetStore,
  session: AuthSession,
  employeeId: string
): Promise<{ ok: true; store: DatasetStore } | { ok: false; error: string }> {
  if (session.role !== 'admin') {
    return { ok: false, error: 'Hanya Admin Kepegawaian yang dapat mengubah status akun.' };
  }
  if (session.employeeId === employeeId) {
    return { ok: false, error: 'Anda tidak dapat menonaktifkan akun Anda sendiri yang sedang login.' };
  }
  const emp = store.employees.find((e) => e.id === employeeId);
  if (!emp) return { ok: false, error: 'Akun pegawai tidak ditemukan.' };
  const nextActive = !emp.isActive;
  const nowISO = getJakartaNowISO();

  const updatedStore: DatasetStore = {
    ...store,
    employees: store.employees.map((e) =>
      e.id === employeeId ? { ...e, isActive: nextActive, updatedAt: nowISO } : e
    ),
    users: store.users.map((u) =>
      u.employeeId === employeeId || u.id === emp.userId
        ? { ...u, isActive: nextActive, updatedAt: nowISO }
        : u
    ),
    audit_logs: appendAudit(
      store,
      { id: session.userId, name: session.fullName, role: session.role },
      'UPDATE',
      'users',
      emp.userId || emp.id,
      `${nextActive ? 'Mengaktifkan' : 'Menonaktifkan'} akun ${emp.fullName}`
    ),
  };
  await saveDataset(updatedStore);
  return { ok: true, store: updatedStore };
}

export async function updateEmployeeProfile(
  store: DatasetStore,
  session: AuthSession,
  payload: {
    employeeId: string;
    fullName: string;
    position: string;
    locationId: string;
    placeOfBirth?: string;
    dateOfBirth?: string;
    bankAccountNumber?: string;
    employmentStatus?: string;
    address?: string;
    phone?: string;
    npwp?: string;
    nik?: string;
    photoDataUrl?: string;
  }
): Promise<
  { ok: true; store: DatasetStore; employee: Employee; nextSession?: AuthSession } | { ok: false; error: string }
> {
  const isSelf = session.employeeId === payload.employeeId;
  if (!isSelf && session.role !== 'admin') {
    return { ok: false, error: 'Anda hanya dapat memperbarui profil milik Anda sendiri.' };
  }
  const existing = store.employees.find((e) => e.id === payload.employeeId);
  if (!existing) {
    return { ok: false, error: 'Data pegawai tidak ditemukan.' };
  }
  const cleanName = payload.fullName.trim();
  const cleanPosition = payload.position.trim();
  if (cleanName.length < 2) {
    return { ok: false, error: 'Nama lengkap wajib diisi.' };
  }
  if (cleanPosition.length < 2) {
    return { ok: false, error: 'Jabatan wajib diisi.' };
  }

  const locationId =
    session.role === 'admin' && payload.locationId ? payload.locationId : existing.locationId;
  const location = store.locations.find((l) => l.id === locationId);
  const nowISO = getJakartaNowISO();

  const updatedEmployee: Employee = {
    ...existing,
    fullName: cleanName,
    position: cleanPosition,
    locationId,
    placeOfBirth: payload.placeOfBirth?.trim() || '',
    dateOfBirth: payload.dateOfBirth?.trim() || '',
    bankAccountNumber: payload.bankAccountNumber?.trim() || '',
    employmentStatus: payload.employmentStatus?.trim() || '',
    address: payload.address?.trim() || '',
    phone: payload.phone?.trim() || '',
    npwp: payload.npwp?.trim() || '',
    nik: payload.nik?.trim() || '',
    photoDataUrl: payload.photoDataUrl,
    updatedAt: nowISO,
  };

  let updatedStore: DatasetStore = {
    ...store,
    employees: store.employees.map((e) => (e.id === existing.id ? updatedEmployee : e)),
    users: store.users.map((u) =>
      u.employeeId === existing.id || u.id === existing.userId
        ? { ...u, fullName: cleanName, updatedAt: nowISO }
        : u
    ),
    activity_logs: store.activity_logs.map((l) =>
      l.employeeId === existing.id
        ? {
            ...l,
            employeeName: cleanName,
            locationId,
            locationName: location?.name || l.locationName,
          }
        : l
    ),
    audit_logs: appendAudit(
      store,
      { id: session.userId, name: session.fullName, role: session.role },
      'UPDATE',
      'employees',
      existing.id,
      `Memperbarui profil pegawai: ${cleanName} (${cleanPosition})`
    ),
  };

  updatedStore = recomputeCurrentMonthScores(updatedStore);
  await saveDataset(updatedStore);

  let nextSession: AuthSession | undefined;
  if (isSelf && cleanName !== session.fullName) {
    nextSession = { ...session, fullName: cleanName };
    saveSession(nextSession);
  }

  return { ok: true, store: updatedStore, employee: updatedEmployee, nextSession };
}

export async function upsertLocation(
  store: DatasetStore,
  session: AuthSession,
  payload: Omit<LocationItem, 'id' | 'createdAt' | 'isDemo'> & { id?: string }
): Promise<{ ok: true; store: DatasetStore } | { ok: false; error: string }> {
  if (session.role !== 'admin') return { ok: false, error: 'Akses ditolak.' };
  const nowISO = getJakartaNowISO();
  const existing = payload.id ? store.locations.find((l) => l.id === payload.id) : undefined;
  const id = existing ? existing.id : generateId('loc');
  const item: LocationItem = {
    id,
    code: payload.code.trim(),
    name: payload.name.trim(),
    address: payload.address.trim(),
    islandArea: payload.islandArea.trim(),
    isActive: payload.isActive,
    createdAt: existing ? existing.createdAt : nowISO,
    isDemo: store.mode === 'demo',
  };
  const updatedStore: DatasetStore = {
    ...store,
    locations: existing
      ? store.locations.map((l) => (l.id === id ? item : l))
      : [...store.locations, item],
    audit_logs: appendAudit(
      store,
      { id: session.userId, name: session.fullName, role: session.role },
      existing ? 'UPDATE' : 'CREATE',
      'locations',
      id,
      `${existing ? 'Memperbarui' : 'Menambahkan'} lokasi penempatan: ${item.name}`
    ),
  };
  await saveDataset(updatedStore);
  return { ok: true, store: updatedStore };
}

export async function upsertActivityCategory(
  store: DatasetStore,
  session: AuthSession,
  payload: Omit<ActivityCategory, 'id' | 'createdAt' | 'isDemo'> & { id?: string }
): Promise<{ ok: true; store: DatasetStore } | { ok: false; error: string }> {
  if (session.role !== 'admin') return { ok: false, error: 'Akses ditolak.' };
  const nowISO = getJakartaNowISO();
  const existing = payload.id
    ? store.activity_categories.find((c) => c.id === payload.id)
    : undefined;
  const id = existing ? existing.id : generateId('cat');
  const item: ActivityCategory = {
    id,
    code: payload.code.trim(),
    name: payload.name.trim(),
    workerCategory: payload.workerCategory,
    description: payload.description.trim(),
    isActive: payload.isActive,
    createdAt: existing ? existing.createdAt : nowISO,
    isDemo: store.mode === 'demo',
  };
  const updatedStore: DatasetStore = {
    ...store,
    activity_categories: existing
      ? store.activity_categories.map((c) => (c.id === id ? item : c))
      : [...store.activity_categories, item],
    audit_logs: appendAudit(
      store,
      { id: session.userId, name: session.fullName, role: session.role },
      existing ? 'UPDATE' : 'CREATE',
      'activity_categories',
      id,
      `${existing ? 'Memperbarui' : 'Menambahkan'} master aktivitas (${item.workerCategory}): ${item.name}`
    ),
  };
  await saveDataset(updatedStore);
  return { ok: true, store: updatedStore };
}

export async function upsertWorkSchedule(
  store: DatasetStore,
  session: AuthSession,
  payload: {
    employeeId: string;
    date: string;
    status: ScheduleStatus;
    shiftStart?: string;
    shiftEnd?: string;
    note?: string;
  }
): Promise<{ ok: true; store: DatasetStore } | { ok: false; error: string }> {
  if (session.role !== 'admin' && session.role !== 'pic' && session.role !== 'kapustu') {
    return {
      ok: false,
      error: 'Hanya Admin, PIC, atau Kapustu Pembantu yang dapat mengatur status jadwal/cuti/izin.',
    };
  }
  const emp = store.employees.find((e) => e.id === payload.employeeId);
  if (!emp) return { ok: false, error: 'Pegawai tidak ditemukan.' };
  if (!canSupervisorAccessEmployee(store, session, emp)) {
    return { ok: false, error: 'Anda hanya dapat mengatur jadwal petugas binaan/unit Anda.' };
  }

  const nowISO = getJakartaNowISO();
  const existing = store.work_schedules.find(
    (s) => s.employeeId === payload.employeeId && s.date === payload.date
  );
  const id = existing ? existing.id : generateId('sch');
  const rec: WorkSchedule = {
    id,
    employeeId: payload.employeeId,
    date: payload.date,
    status: payload.status,
    shiftStart: payload.shiftStart,
    shiftEnd: payload.shiftEnd,
    note: payload.note?.trim(),
    updatedBy: session.fullName,
    updatedAt: nowISO,
    isDemo: store.mode === 'demo',
  };

  let updatedStore: DatasetStore = {
    ...store,
    work_schedules: existing
      ? store.work_schedules.map((s) => (s.id === id ? rec : s))
      : [...store.work_schedules, rec],
    audit_logs: appendAudit(
      store,
      { id: session.userId, name: session.fullName, role: session.role },
      existing ? 'UPDATE' : 'CREATE',
      'work_schedules',
      id,
      `Mengatur jadwal ${emp.fullName} tanggal ${payload.date}: ${payload.status}${payload.note ? ` (${payload.note})` : ''}`
    ),
  };
  updatedStore = recomputeCurrentMonthScores(updatedStore);
  await saveDataset(updatedStore);
  return { ok: true, store: updatedStore };
}

export async function updateAppSettings(
  store: DatasetStore,
  session: AuthSession,
  nextSettings: Omit<AppSettings, 'id' | 'updatedAt' | 'isDemo'>
): Promise<{ ok: true; store: DatasetStore } | { ok: false; error: string }> {
  if (session.role !== 'admin') {
    return { ok: false, error: 'Hanya Admin Kepegawaian yang dapat mengubah pengaturan sistem.' };
  }
  const w = nextSettings.weights;
  const total = w.completeness + w.compliance + w.timeliness + w.quality + w.discipline;
  if (total !== 100) {
    return { ok: false, error: `Total bobot penilaian harus tepat 100% (saat ini ${total}%).` };
  }

  const nowISO = getJakartaNowISO();
  let updatedStore: DatasetStore = {
    ...store,
    app_settings: {
      ...nextSettings,
      id: 'default',
      updatedAt: nowISO,
      isDemo: store.mode === 'demo',
    },
    audit_logs: appendAudit(
      store,
      { id: session.userId, name: session.fullName, role: session.role },
      'SETTINGS_UPDATE',
      'app_settings',
      'default',
      `Memperbarui pengaturan instansi & bobot penilaian (${w.completeness}/${w.compliance}/${w.timeliness}/${w.quality}/${w.discipline})`
    ),
  };
  updatedStore = recomputeCurrentMonthScores(updatedStore);
  await saveDataset(updatedStore);
  return { ok: true, store: updatedStore };
}

export async function recordReportExport(
  store: DatasetStore,
  session: AuthSession,
  report: Omit<MonthlyReportRecord, 'id' | 'generatedBy' | 'generatedByName' | 'generatedAt' | 'isDemo'>
): Promise<DatasetStore> {
  const nowISO = getJakartaNowISO();
  const rec: MonthlyReportRecord = {
    ...report,
    id: generateId('rep'),
    generatedBy: session.userId,
    generatedByName: session.fullName,
    generatedAt: nowISO,
    isDemo: store.mode === 'demo',
  };
  const updatedStore: DatasetStore = {
    ...store,
    monthly_reports: [rec, ...store.monthly_reports].slice(0, 200),
    audit_logs: appendAudit(
      store,
      { id: session.userId, name: session.fullName, role: session.role },
      'REPORT_EXPORT',
      'monthly_reports',
      rec.id,
      `Mengunduh/mencetak ${rec.title} (${rec.periodMonth})`
    ),
  };
  await saveDataset(updatedStore);
  return updatedStore;
}

export async function upsertEmployeeEvaluation(
  store: DatasetStore,
  session: AuthSession,
  payload: {
    id?: string;
    employeeId: string;
    periodMonth: string;
    evaluationDate: string;
    disiplinKehadiran: number;
    tanggungJawabPenyelesaian: number;
    kepatuhanKewajibanLarangan: number;
    notes: string;
  }
): Promise<{ ok: true; store: DatasetStore; evaluation: EmployeeEvaluation } | { ok: false; error: string }> {
  if (session.role !== 'admin' && session.role !== 'pic' && session.role !== 'kapustu') {
    return {
      ok: false,
      error: 'Hanya Kapustu Pembantu, PIC, atau Admin Kepegawaian yang dapat mengisi penilaian pegawai.',
    };
  }

  const emp = store.employees.find((e) => e.id === payload.employeeId);
  if (!emp || (emp.category !== 'keamanan' && emp.category !== 'kebersihan')) {
    return { ok: false, error: 'Pegawai PJLP tidak ditemukan.' };
  }

  if (!canSupervisorAccessEmployee(store, session, emp)) {
    return {
      ok: false,
      error: 'Akses ditolak: Anda hanya dapat menilai pegawai PJLP di unit/tanggung jawab Anda.',
    };
  }

  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
  const disiplin = clamp(payload.disiplinKehadiran);
  const tanggungJawab = clamp(payload.tanggungJawabPenyelesaian);
  const kepatuhan = clamp(payload.kepatuhanKewajibanLarangan);
  const avg = Math.round(((disiplin + tanggungJawab + kepatuhan) / 3) * 10) / 10;

  const existingList = store.employee_evaluations || [];
  const existing =
    (payload.id ? existingList.find((ev) => ev.id === payload.id) : undefined) ||
    existingList.find(
      (ev) => ev.employeeId === emp.id && ev.periodMonth === payload.periodMonth
    );

  const nowISO = getJakartaNowISO();
  const loc = store.locations.find((l) => l.id === emp.locationId);
  const id = existing ? existing.id : generateId('eval');

  const record: EmployeeEvaluation = {
    id,
    employeeId: emp.id,
    employeeName: emp.fullName,
    workerCategory: emp.category,
    locationId: emp.locationId,
    locationName: loc?.name || '-',
    periodMonth: payload.periodMonth,
    evaluationDate: payload.evaluationDate,
    evaluatorId: session.employeeId || session.userId,
    evaluatorName: session.fullName,
    evaluatorRole: session.role as 'admin' | 'pic' | 'kapustu',
    disiplinKehadiran: disiplin,
    disiplinStatus: getEvaluationCategoryStatus(disiplin),
    tanggungJawabPenyelesaian: tanggungJawab,
    tanggungJawabStatus: getEvaluationCategoryStatus(tanggungJawab),
    kepatuhanKewajibanLarangan: kepatuhan,
    kepatuhanStatus: getEvaluationCategoryStatus(kepatuhan),
    averageScore: avg,
    overallStatus: getEvaluationCategoryStatus(avg),
    notes: payload.notes.trim(),
    createdAt: existing ? existing.createdAt : nowISO,
    updatedAt: nowISO,
    isDemo: store.mode === 'demo',
  };

  const nextEvaluations = existing
    ? existingList.map((ev) => (ev.id === id ? record : ev))
    : [record, ...existingList];

  const updatedStore: DatasetStore = {
    ...store,
    employee_evaluations: nextEvaluations,
    audit_logs: appendAudit(
      store,
      { id: session.userId, name: session.fullName, role: session.role },
      'EVALUATE',
      'employee_evaluations',
      id,
      `Penilaian pegawai ${emp.fullName} (${payload.periodMonth}): Disiplin ${disiplin} (${record.disiplinStatus}), Tanggung Jawab ${tanggungJawab} (${record.tanggungJawabStatus}), Kepatuhan ${kepatuhan} (${record.kepatuhanStatus})`
    ),
  };
  await saveDataset(updatedStore);
  return { ok: true, store: updatedStore, evaluation: record };
}

export async function updateSpreadsheetConfig(
  store: DatasetStore,
  session: AuthSession,
  config: SpreadsheetConfig
): Promise<{ ok: true; store: DatasetStore } | { ok: false; error: string }> {
  if (session.role !== 'admin') {
    return { ok: false, error: 'Hanya Admin Kepegawaian yang dapat mengubah pengaturan Spreadsheet.' };
  }
  const nowISO = getJakartaNowISO();
  const updatedStore: DatasetStore = {
    ...store,
    app_settings: {
      ...store.app_settings,
      spreadsheetConfig: config,
      updatedAt: nowISO,
    },
    audit_logs: appendAudit(
      store,
      { id: session.userId, name: session.fullName, role: session.role },
      'SETTINGS_UPDATE',
      'app_settings',
      'spreadsheetConfig',
      `Memperbarui konfigurasi database Google Spreadsheet & Code.gs (Status: ${config.enabled ? 'Aktif' : 'Nonaktif'})`
    ),
  };
  await saveDataset(updatedStore);
  return { ok: true, store: updatedStore };
}

export async function syncDatabaseWithSpreadsheet(
  store: DatasetStore,
  session: AuthSession,
  config: SpreadsheetConfig
): Promise<{ ok: true; store: DatasetStore; message: string } | { ok: false; error: string }> {
  if (session.role !== 'admin') {
    return { ok: false, error: 'Hanya Admin Kepegawaian yang dapat melakukan sinkronisasi Spreadsheet.' };
  }
  const res = await callSpreadsheetBridge({
    webAppUrl: config.webAppUrl,
    apiKey: config.apiKey,
    action: 'syncAll',
    data: buildSpreadsheetSyncPayload(store),
  });

  const nowISO = getJakartaNowISO();
  if (!res.ok) {
    const failedConfig: SpreadsheetConfig = {
      ...config,
      lastSyncAt: nowISO,
      lastSyncStatus: 'error',
      lastSyncMessage: res.error || 'Gagal sinkronisasi ke Spreadsheet',
    };
    const nextStore: DatasetStore = {
      ...store,
      app_settings: { ...store.app_settings, spreadsheetConfig: failedConfig, updatedAt: nowISO },
    };
    await saveDataset(nextStore);
    return { ok: false, error: failedConfig.lastSyncMessage || 'Sinkronisasi gagal.' };
  }

  const okMsg = res.message || 'Berhasil mengirim seluruh data ke Google Spreadsheet.';
  const syncedConfig: SpreadsheetConfig = {
    ...config,
    enabled: true,
    lastSyncAt: nowISO,
    lastSyncStatus: 'success',
    lastSyncMessage: okMsg,
  };
  const updatedStore: DatasetStore = {
    ...store,
    app_settings: { ...store.app_settings, spreadsheetConfig: syncedConfig, updatedAt: nowISO },
    audit_logs: appendAudit(
      store,
      { id: session.userId, name: session.fullName, role: session.role },
      'SHEETS_SYNC',
      'database',
      config.spreadsheetId || 'spreadsheet',
      okMsg
    ),
  };
  await saveDataset(updatedStore);
  return { ok: true, store: updatedStore, message: okMsg };
}

function toBool(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const low = val.trim().toLowerCase();
    if (low === 'true' || low === '1' || low === 'ya' || low === 'yes') return true;
    if (low === 'false' || low === '0' || low === 'tidak' || low === 'no') return false;
  }
  if (typeof val === 'number') return val !== 0;
  return fallback;
}

function toNum(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function toStr(val: unknown, fallback = ''): string {
  if (val === undefined || val === null) return fallback;
  return String(val);
}

function toStringArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map((v) => String(v));
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed.map((v) => String(v));
    } catch {
      return val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

/**
 * Sends the complete dummy dataset (11 accounts with password hashes, employees,
 * locations, activity catalog, logs, photos metadata, validations, evaluations,
 * schedules, and settings) directly into the Google Apps Script Spreadsheet database.
 */
export async function syncDemoSeedWithSpreadsheet(
  currentStore: DatasetStore,
  session: AuthSession,
  config: SpreadsheetConfig
): Promise<{ ok: true; store: DatasetStore; message: string; counts?: Record<string, number> } | { ok: false; error: string }> {
  if (session.role !== 'admin') {
    return {
      ok: false,
      error: 'Hanya Admin Kepegawaian yang dapat menyimpan data dummy & akun ke GAS.',
    };
  }
  const demoSeed = createDemoSeed();
  const res = await callSpreadsheetBridge({
    webAppUrl: config.webAppUrl,
    apiKey: config.apiKey,
    action: 'seedDemo',
    data: buildSpreadsheetSyncPayload(demoSeed),
  });

  const nowISO = getJakartaNowISO();
  if (!res.ok) {
    const failedConfig: SpreadsheetConfig = {
      ...config,
      lastSyncAt: nowISO,
      lastSyncStatus: 'error',
      lastSyncMessage: res.error || 'Gagal menyimpan data dummy & akun ke GAS.',
    };
    const nextStore: DatasetStore = {
      ...currentStore,
      app_settings: {
        ...currentStore.app_settings,
        spreadsheetConfig: failedConfig,
        updatedAt: nowISO,
      },
    };
    await saveDataset(nextStore);
    return { ok: false, error: failedConfig.lastSyncMessage || 'Gagal menyimpan ke GAS.' };
  }

  const okMsg =
    res.message ||
    `Data dummy & ${demoSeed.users.length} akun berhasil disimpan ke database Google Apps Script.`;
  const syncedConfig: SpreadsheetConfig = {
    ...config,
    enabled: true,
    lastSyncAt: nowISO,
    lastSyncStatus: 'success',
    lastSyncMessage: okMsg,
  };
  const updatedStore: DatasetStore = {
    ...currentStore,
    app_settings: {
      ...currentStore.app_settings,
      spreadsheetConfig: syncedConfig,
      updatedAt: nowISO,
    },
    audit_logs: appendAudit(
      currentStore,
      { id: session.userId, name: session.fullName, role: session.role },
      'SHEETS_SYNC',
      'database',
      config.spreadsheetId || 'spreadsheet',
      `Seed dummy & ${demoSeed.users.length} akun ke GAS Spreadsheet`
    ),
  };
  await saveDataset(updatedStore);
  return { ok: true, store: updatedStore, message: okMsg, counts: res.counts };
}

/**
 * Applies pulled rows from Google Apps Script Spreadsheet into the local dataset store,
 * preserving login password hashes and current spreadsheet connection config.
 */
export async function applyPulledSpreadsheetData(
  currentStore: DatasetStore,
  session: AuthSession,
  rawData: Record<string, unknown>
): Promise<{ ok: true; store: DatasetStore; message: string } | { ok: false; error: string }> {
  if (session.role !== 'admin') {
    return {
      ok: false,
      error: 'Hanya Admin Kepegawaian yang dapat menerapkan data dari Google Spreadsheet.',
    };
  }
  const nowISO = getJakartaNowISO();
  const isDemo = currentStore.mode === 'demo';
  const existingUsersById = new Map(currentStore.users.map((u) => [u.id, u]));
  const existingEmpsById = new Map(currentStore.employees.map((e) => [e.id, e]));

  const rawUsers = Array.isArray(rawData.users) ? (rawData.users as Record<string, unknown>[]) : [];
  const rawEmployees = Array.isArray(rawData.employees)
    ? (rawData.employees as Record<string, unknown>[])
    : [];
  const rawLocations = Array.isArray(rawData.locations)
    ? (rawData.locations as Record<string, unknown>[])
    : [];
  const rawCategories = Array.isArray(rawData.activity_categories)
    ? (rawData.activity_categories as Record<string, unknown>[])
    : [];
  const rawLogs = Array.isArray(rawData.activity_logs)
    ? (rawData.activity_logs as Record<string, unknown>[])
    : [];
  const rawPhotos = Array.isArray(rawData.activity_photos)
    ? (rawData.activity_photos as Record<string, unknown>[])
    : [];
  const rawValidations = Array.isArray(rawData.validations)
    ? (rawData.validations as Record<string, unknown>[])
    : [];
  const rawEvaluations = Array.isArray(rawData.employee_evaluations)
    ? (rawData.employee_evaluations as Record<string, unknown>[])
    : [];
  const rawSchedules = Array.isArray(rawData.work_schedules)
    ? (rawData.work_schedules as Record<string, unknown>[])
    : [];
  const rawAudits = Array.isArray(rawData.audit_logs)
    ? (rawData.audit_logs as Record<string, unknown>[])
    : [];

  if (
    rawUsers.length === 0 &&
    rawEmployees.length === 0 &&
    rawLocations.length === 0 &&
    rawLogs.length === 0
  ) {
    return {
      ok: false,
      error:
        'Spreadsheet masih kosong. Klik "Simpan Data Dummy & Akun ke GAS" atau "Kirim Semua Data ke Sheet" terlebih dahulu.',
    };
  }

  const users: UserAccount[] =
    rawUsers.length > 0
      ? rawUsers
          .filter((r) => toStr(r.id) && toStr(r.username))
          .map((r) => {
            const id = toStr(r.id);
            const prev = existingUsersById.get(id);
            const roleStr = toStr(r.role, 'petugas');
            const role: UserRole =
              roleStr === 'admin' ||
              roleStr === 'pic' ||
              roleStr === 'kapustu' ||
              roleStr === 'petugas'
                ? roleStr
                : 'petugas';
            return {
              id,
              username: toStr(r.username),
              passwordHash:
                toStr(r.passwordHash) || prev?.passwordHash || hashPasswordSync('pjlp123'),
              role,
              fullName: toStr(r.fullName, toStr(r.username)),
              employeeId: toStr(r.employeeId) || undefined,
              isActive: toBool(r.isActive, true),
              createdAt: toStr(r.createdAt, prev?.createdAt || nowISO),
              updatedAt: toStr(r.updatedAt, nowISO),
              isDemo: toBool(r.isDemo, isDemo),
            };
          })
      : currentStore.users;

  // Ensure the active admin user remains accessible so they are not locked out mid-session
  if (!users.some((u) => u.id === session.userId && u.isActive)) {
    const activeAdmin = currentStore.users.find((u) => u.id === session.userId);
    if (activeAdmin) users.unshift(activeAdmin);
  }

  const employees: Employee[] =
    rawEmployees.length > 0
      ? rawEmployees
          .filter((r) => toStr(r.id) && toStr(r.fullName))
          .map((r) => {
            const id = toStr(r.id);
            const prev = existingEmpsById.get(id);
            const cat = toStr(r.category, 'keamanan');
            const category: Employee['category'] =
              cat === 'keamanan' || cat === 'kebersihan' || cat === 'manajemen'
                ? cat
                : 'keamanan';
            return {
              id,
              employeeCode: toStr(r.employeeCode, id),
              internalIdNumber: toStr(r.internalIdNumber),
              fullName: toStr(r.fullName),
              category,
              position: toStr(r.position),
              locationId: toStr(r.locationId, currentStore.locations[0]?.id || ''),
              picId: toStr(r.picId) || undefined,
              kapustuId: toStr(r.kapustuId) || undefined,
              userId: toStr(r.userId) || undefined,
              phone: toStr(r.phone) || undefined,
              photoDataUrl: toStr(r.photoDataUrl) || prev?.photoDataUrl,
              dateOfBirth: toStr(r.dateOfBirth) || undefined,
              placeOfBirth: toStr(r.placeOfBirth) || undefined,
              bankAccountNumber: toStr(r.bankAccountNumber) || undefined,
              employmentStatus: toStr(r.employmentStatus) || undefined,
              address: toStr(r.address) || undefined,
              npwp: toStr(r.npwp) || undefined,
              nik: toStr(r.nik) || undefined,
              isActive: toBool(r.isActive, true),
              createdAt: toStr(r.createdAt, prev?.createdAt || nowISO),
              updatedAt: toStr(r.updatedAt, nowISO),
              isDemo: toBool(r.isDemo, isDemo),
            };
          })
      : currentStore.employees;

  const locations: LocationItem[] =
    rawLocations.length > 0
      ? rawLocations
          .filter((r) => toStr(r.id) && toStr(r.name))
          .map((r) => ({
            id: toStr(r.id),
            code: toStr(r.code),
            name: toStr(r.name),
            islandArea: toStr(r.islandArea),
            address: toStr(r.address),
            isActive: toBool(r.isActive, true),
            createdAt: toStr(r.createdAt, nowISO),
            isDemo: toBool(r.isDemo, isDemo),
          }))
      : currentStore.locations;

  const activity_categories: ActivityCategory[] =
    rawCategories.length > 0
      ? rawCategories
          .filter((r) => toStr(r.id) && toStr(r.name))
          .map((r) => ({
            id: toStr(r.id),
            code: toStr(r.code),
            name: toStr(r.name),
            workerCategory:
              toStr(r.workerCategory) === 'kebersihan' ? 'kebersihan' : 'keamanan',
            description: toStr(r.description),
            isActive: toBool(r.isActive, true),
            createdAt: toStr(r.createdAt, nowISO),
            isDemo: toBool(r.isDemo, isDemo),
          }))
      : currentStore.activity_categories;

  const locNameMap = new Map(locations.map((l) => [l.id, l.name]));
  const catNameMap = new Map(activity_categories.map((c) => [c.id, c.name]));

  const activity_logs: ActivityLog[] =
    rawLogs.length > 0
      ? rawLogs
          .filter((r) => toStr(r.id) && toStr(r.employeeId))
          .map((r) => {
            const locId = toStr(r.locationId);
            const catId = toStr(r.categoryId);
            const statusStr = toStr(r.status, 'draft') as ActivityLog['status'];
            return {
              id: toStr(r.id),
              employeeId: toStr(r.employeeId),
              employeeName: toStr(r.employeeName),
              workerCategory:
                toStr(r.workerCategory) === 'kebersihan' ? 'kebersihan' : 'keamanan',
              locationId: locId,
              locationName: toStr(r.locationName, locNameMap.get(locId) || ''),
              picId: toStr(r.picId) || undefined,
              kapustuId: toStr(r.kapustuId) || undefined,
              date: toStr(r.date).slice(0, 10),
              categoryId: catId,
              categoryName: toStr(r.categoryName, catNameMap.get(catId) || ''),
              startTime: toStr(r.startTime, '07:00').slice(0, 5),
              endTime: toStr(r.endTime, '12:00').slice(0, 5),
              crossesMidnight: toBool(r.crossesMidnight, false),
              durationMinutes: toNum(r.durationMinutes, 0),
              description: toStr(r.description),
              workResult: toStr(r.workResult),
              photoIds: toStringArray(r.photoIds),
              status: statusStr,
              isLocked: toBool(r.isLocked, statusStr === 'approved'),
              lastValidationId: toStr(r.lastValidationId) || undefined,
              validatorName: toStr(r.validatorName) || undefined,
              validatedAt: toStr(r.validatedAt) || undefined,
              picNotes: toStr(r.picNotes) || undefined,
              taskComplianceScore:
                r.taskComplianceScore !== '' && r.taskComplianceScore !== undefined
                  ? toNum(r.taskComplianceScore)
                  : undefined,
              qualityScore:
                r.qualityScore !== '' && r.qualityScore !== undefined
                  ? toNum(r.qualityScore)
                  : undefined,
              correctionCount: toNum(r.correctionCount, 0),
              lastCorrectionReason: toStr(r.lastCorrectionReason) || undefined,
              submittedAt: toStr(r.submittedAt) || undefined,
              createdAt: toStr(r.createdAt, nowISO),
              updatedAt: toStr(r.updatedAt, nowISO),
              isDemo: toBool(r.isDemo, isDemo),
            };
          })
      : currentStore.activity_logs;

  const existingPhotosById = new Map(currentStore.activity_photos.map((p) => [p.id, p]));
  const activity_photos: ActivityPhoto[] =
    rawPhotos.length > 0
      ? rawPhotos
          .filter((r) => toStr(r.id))
          .map((r) => {
            const id = toStr(r.id);
            const prev = existingPhotosById.get(id);
            return {
              id,
              activityLogId: toStr(r.activityLogId),
              employeeId: toStr(r.employeeId),
              fileName: toStr(r.fileName, 'foto_bukti.jpg'),
              mimeType: toStr(r.mimeType, 'image/jpeg'),
              dataUrl: toStr(r.dataUrl) || prev?.dataUrl || '',
              sizeBytes: toNum(r.sizeBytes, 0),
              originalSizeBytes:
                r.originalSizeBytes !== '' && r.originalSizeBytes !== undefined
                  ? toNum(r.originalSizeBytes)
                  : undefined,
              uploadedAt: toStr(r.uploadedAt, nowISO),
              isDemo: toBool(r.isDemo, isDemo),
            };
          })
          .filter((p) => Boolean(p.dataUrl))
      : currentStore.activity_photos;

  const validations: ValidationRecord[] =
    rawValidations.length > 0
      ? rawValidations
          .filter((r) => toStr(r.id) && toStr(r.activityLogId))
          .map((r) => ({
            id: toStr(r.id),
            activityLogId: toStr(r.activityLogId),
            employeeId: toStr(r.employeeId),
            validatorId: toStr(r.validatorId),
            validatorName: toStr(r.validatorName),
            decision: (toStr(r.decision, 'approved') as ValidationDecision),
            notes: toStr(r.notes),
            taskComplianceScore: toNum(r.taskComplianceScore, 80),
            qualityScore: toNum(r.qualityScore, 80),
            validatedAt: toStr(r.validatedAt, nowISO),
            isDemo: toBool(r.isDemo, isDemo),
          }))
      : currentStore.validations;

  const employee_evaluations: EmployeeEvaluation[] =
    rawEvaluations.length > 0
      ? rawEvaluations
          .filter((r) => toStr(r.id) && toStr(r.employeeId))
          .map((r) => {
            const disiplin = toNum(r.disiplinKehadiran, 80);
            const tanggungJawab = toNum(r.tanggungJawabPenyelesaian, 80);
            const kepatuhan = toNum(r.kepatuhanKewajibanLarangan, 80);
            const avg =
              toNum(r.averageScore) ||
              Math.round(((disiplin + tanggungJawab + kepatuhan) / 3) * 10) / 10;
            const evalRoleStr = toStr(r.evaluatorRole, 'pic');
            return {
              id: toStr(r.id),
              employeeId: toStr(r.employeeId),
              employeeName: toStr(r.employeeName),
              workerCategory:
                toStr(r.workerCategory) === 'kebersihan' ? 'kebersihan' : 'keamanan',
              locationId: toStr(r.locationId),
              locationName: toStr(r.locationName),
              periodMonth: toStr(r.periodMonth, getJakartaCurrentMonth()),
              evaluationDate: toStr(r.evaluationDate).slice(0, 10),
              evaluatorId: toStr(r.evaluatorId),
              evaluatorName: toStr(r.evaluatorName),
              evaluatorRole:
                evalRoleStr === 'admin' || evalRoleStr === 'kapustu' ? evalRoleStr : 'pic',
              disiplinKehadiran: disiplin,
              disiplinStatus: getEvaluationCategoryStatus(disiplin),
              tanggungJawabPenyelesaian: tanggungJawab,
              tanggungJawabStatus: getEvaluationCategoryStatus(tanggungJawab),
              kepatuhanKewajibanLarangan: kepatuhan,
              kepatuhanStatus: getEvaluationCategoryStatus(kepatuhan),
              averageScore: avg,
              overallStatus: getEvaluationCategoryStatus(avg),
              notes: toStr(r.notes),
              createdAt: toStr(r.createdAt, nowISO),
              updatedAt: toStr(r.updatedAt, nowISO),
              isDemo: toBool(r.isDemo, isDemo),
            };
          })
      : currentStore.employee_evaluations || [];

  const work_schedules: WorkSchedule[] =
    rawSchedules.length > 0
      ? rawSchedules
          .filter((r) => toStr(r.id) && toStr(r.employeeId))
          .map((r) => ({
            id: toStr(r.id),
            employeeId: toStr(r.employeeId),
            date: toStr(r.date).slice(0, 10),
            status: toStr(r.status, 'scheduled') as ScheduleStatus,
            shiftStart: toStr(r.shiftStart) || undefined,
            shiftEnd: toStr(r.shiftEnd) || undefined,
            note: toStr(r.note) || undefined,
            updatedBy: toStr(r.updatedBy),
            updatedAt: toStr(r.updatedAt, nowISO),
            isDemo: toBool(r.isDemo, isDemo),
          }))
      : currentStore.work_schedules;

  const audit_logs: AuditLog[] =
    rawAudits.length > 0
      ? rawAudits
          .filter((r) => toStr(r.id))
          .map((r) => {
            const roleStr = toStr(r.actorRole, 'admin');
            return {
              id: toStr(r.id),
              actorId: toStr(r.actorId),
              actorName: toStr(r.actorName),
              actorRole: (roleStr === 'pic' || roleStr === 'kapustu' || roleStr === 'petugas'
                ? roleStr
                : 'admin') as UserRole,
              action: (toStr(r.action, 'UPDATE') as AuditLog['action']),
              collection: toStr(r.collection),
              targetId: toStr(r.targetId),
              summary: toStr(r.summary),
              details: toStr(r.details) || undefined,
              timestamp: toStr(r.timestamp, nowISO),
              isDemo: toBool(r.isDemo, isDemo),
            };
          })
      : currentStore.audit_logs;

  const rawSettings =
    rawData.app_settings && typeof rawData.app_settings === 'object'
      ? (rawData.app_settings as Record<string, unknown>)
      : null;
  const mergedSettings: AppSettings = rawSettings
    ? {
        ...currentStore.app_settings,
        institutionName: toStr(rawSettings.institutionName, currentStore.app_settings.institutionName),
        institutionSubheader: toStr(
          rawSettings.institutionSubheader,
          currentStore.app_settings.institutionSubheader
        ),
        institutionAddress: toStr(
          rawSettings.institutionAddress,
          currentStore.app_settings.institutionAddress
        ),
        institutionContact: toStr(
          rawSettings.institutionContact,
          currentStore.app_settings.institutionContact
        ),
        headOfPuskesmasName: toStr(
          rawSettings.headOfPuskesmasName,
          currentStore.app_settings.headOfPuskesmasName
        ),
        headOfPuskesmasNip: toStr(
          rawSettings.headOfPuskesmasNip,
          currentStore.app_settings.headOfPuskesmasNip
        ),
        headOfAdminName: toStr(rawSettings.headOfAdminName, currentStore.app_settings.headOfAdminName),
        headOfAdminNip: toStr(rawSettings.headOfAdminNip, currentStore.app_settings.headOfAdminNip),
        logoJayaRaya: toStr(rawSettings.logoJayaRaya) || currentStore.app_settings.logoJayaRaya,
        logoKesehatan: toStr(rawSettings.logoKesehatan) || currentStore.app_settings.logoKesehatan,
        weights:
          rawSettings.weights && typeof rawSettings.weights === 'object'
            ? (rawSettings.weights as AppSettings['weights'])
            : currentStore.app_settings.weights,
        spreadsheetConfig: currentStore.app_settings.spreadsheetConfig,
        updatedAt: nowISO,
      }
    : currentStore.app_settings;

  const msg = `Berhasil menerapkan ${users.length} akun, ${employees.length} pegawai, ${locations.length} lokasi, dan ${activity_logs.length} jurnal dari Google Apps Script.`;

  const baseStore: DatasetStore = {
    ...currentStore,
    users,
    employees,
    locations,
    activity_categories,
    activity_logs,
    activity_photos,
    validations,
    employee_evaluations,
    work_schedules,
    audit_logs: appendAudit(
      { ...currentStore, audit_logs },
      { id: session.userId, name: session.fullName, role: session.role },
      'SHEETS_SYNC',
      'database',
      currentStore.app_settings.spreadsheetConfig?.spreadsheetId || 'spreadsheet',
      msg
    ),
    app_settings: mergedSettings,
  };

  const finalStore = recomputeCurrentMonthScores(baseStore);
  await saveDataset(finalStore);
  return { ok: true, store: finalStore, message: msg };
}

export async function restoreDatabaseFromBackup(
  currentMode: DatasetMode,
  session: AuthSession,
  rawJson: string
): Promise<{ ok: true; store: DatasetStore } | { ok: false; error: string }> {
  if (session.role !== 'admin') {
    return { ok: false, error: 'Hanya Admin Kepegawaian yang dapat melakukan pemulihan backup database.' };
  }
  try {
    const parsed = JSON.parse(rawJson) as DatasetStore;
    if (
      !parsed ||
      !Array.isArray(parsed.users) ||
      !Array.isArray(parsed.employees) ||
      !Array.isArray(parsed.locations) ||
      !Array.isArray(parsed.activity_categories) ||
      !Array.isArray(parsed.activity_logs) ||
      !parsed.app_settings
    ) {
      return { ok: false, error: 'Struktur file backup JSON tidak valid.' };
    }
    const restored: DatasetStore = {
      ...parsed,
      mode: currentMode,
      employee_evaluations: parsed.employee_evaluations || [],
      audit_logs: appendAudit(
        parsed,
        { id: session.userId, name: session.fullName, role: session.role },
        'BACKUP_RESTORE',
        'database',
        currentMode,
        `Memulihkan cadangan database pada mode ${currentMode.toUpperCase()} (${parsed.activity_logs.length} jurnal aktivitas)`
      ),
    };
    await saveDataset(restored);
    return { ok: true, store: restored };
  } catch {
    return { ok: false, error: 'File JSON rusak atau tidak dapat dibaca.' };
  }
}
