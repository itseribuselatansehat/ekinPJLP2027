import { DatasetStore, SpreadsheetConfig } from './types';

export const DEFAULT_SPREADSHEET_CONFIG: SpreadsheetConfig = {
  enabled: false,
  spreadsheetUrl: '',
  spreadsheetId: '',
  webAppUrl: '',
  apiKey: '',
  autoSync: false,
  lastSyncStatus: 'idle',
  lastSyncMessage: 'Belum terhubung ke Google Spreadsheet',
};

const MAX_SHEET_CELL_LENGTH = 45000;

/**
 * Extracts Google Spreadsheet ID from either a full Google Sheets URL or raw ID.
 */
export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return '';
}

/**
 * Validates a Google Apps Script Web App URL and returns a helpful Indonesian
 * error message when common setup mistakes are detected.
 */
export function validateAppsScriptUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'URL Web App Google Apps Script (/exec) wajib diisi.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error:
        'Format URL Web App tidak valid. Pastikan diawali https://script.google.com/macros/s/.../exec',
    };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'URL Web App Google Apps Script wajib menggunakan https://.' };
  }
  if (parsed.hostname === 'docs.google.com') {
    return {
      ok: false,
      error:
        'URL yang dimasukkan adalah link Google Spreadsheet, bukan URL Web App GAS. Buka Ekstensi → Apps Script → Terapkan → Aplikasi Web, lalu salin URL berakhiran /exec.',
    };
  }
  if (parsed.hostname !== 'script.google.com' && parsed.hostname !== 'script.googleusercontent.com') {
    return {
      ok: false,
      error:
        'URL Web App Google Apps Script tidak valid. Harus berasal dari https://script.google.com/macros/s/.../exec',
    };
  }
  if (parsed.pathname.endsWith('/dev')) {
    return {
      ok: false,
      error:
        'URL berakhiran /dev hanya untuk editor yang login. Gunakan URL deployment Aplikasi Web yang berakhiran /exec.',
    };
  }
  if (parsed.pathname.includes('/edit') || parsed.pathname.includes('/home/projects')) {
    return {
      ok: false,
      error:
        'URL yang dimasukkan adalah link editor Apps Script. Klik Terapkan → Deployment Baru → Aplikasi Web lalu salin URL berakhiran /exec.',
    };
  }
  if (parsed.hostname === 'script.google.com' && !parsed.pathname.endsWith('/exec')) {
    return {
      ok: false,
      error:
        'URL Web App Apps Script harus berakhiran /exec. Pastikan Anda menyalin URL hasil Deploy Aplikasi Web.',
    };
  }
  return { ok: true, url: parsed.toString() };
}

function safeCellString(value: string | undefined | null): string {
  if (!value) return '';
  if (value.length > MAX_SHEET_CELL_LENGTH) {
    // Google Sheets hard limit is 50,000 chars per cell; skip oversized base64 strings safely
    return '';
  }
  return value;
}

/**
 * Generates ready-to-deploy Google Apps Script (Code.gs) tailored for
 * SIKENDI PJLP – Puskesmas Kepulauan Seribu Selatan.
 */
export function generateAppsScriptCode(config?: Partial<SpreadsheetConfig>): string {
  const sheetId = (config?.spreadsheetId || '').trim() || 'ISI_DENGAN_ID_SPREADSHEET_ANDA';
  const apiKey = (config?.apiKey || '').trim();

  return `/**
 * ============================================================================
 * SIKENDI PJLP — PUSKESMAS KEPULAUAN SERIBU SELATAN
 * "Satu Aktivitas, Satu Catatan, Satu Bukti Kinerja."
 * Google Apps Script Database Connector (Code.gs)
 * ============================================================================
 * Cara Pemasangan:
 * 1. Buka Google Spreadsheet baru / existing -> Menu Ekstensi -> Apps Script.
 * 2. Hapus kode bawaan, tempel seluruh skrip ini ke file Code.gs, lalu Simpan.
 * 3. (Opsional) Pilih fungsi "seedDummyDanAkun" di toolbar lalu klik Jalankan (Run)
 *    untuk langsung mengisi 11 akun & data awal ke Spreadsheet.
 * 4. Klik Terapkan (Deploy) -> Deployment Baru -> Jenis: Aplikasi Web (Web App).
 *    - Jalankan sebagai: Saya (Me)
 *    - Yang memiliki akses: Siapa saja (Anyone)  <-- WAJIB agar tidak muncul HTML/<!DOCTYPE
 * 5. Salin URL Web App berakhiran /exec dan tempel pada tab Spreadsheet & Code.gs di aplikasi.
 * 6. Setiap kali mengubah Code.gs, WAJIB buat Deployment Baru / Kelola Deployment -> Versi Baru.
 * ============================================================================
 */

var SPREADSHEET_ID = '${sheetId}';
var API_KEY = '${apiKey}';
var MAX_CELL_CHARS = 45000;

var SHEET_SCHEMAS = {
  Akun_Pengguna: [
    'id',
    'username',
    'passwordHash',
    'role',
    'fullName',
    'employeeId',
    'isActive',
    'createdAt',
    'updatedAt',
    'isDemo',
  ],
  Pegawai_PJLP: [
    'id',
    'employeeCode',
    'internalIdNumber',
    'fullName',
    'category',
    'position',
    'locationId',
    'picId',
    'kapustuId',
    'userId',
    'phone',
    'dateOfBirth',
    'placeOfBirth',
    'bankAccountNumber',
    'employmentStatus',
    'address',
    'npwp',
    'nik',
    'photoDataUrl',
    'isActive',
    'createdAt',
    'updatedAt',
    'isDemo',
  ],
  Lokasi_Kerja: ['id', 'code', 'name', 'islandArea', 'address', 'isActive', 'createdAt', 'isDemo'],
  Katalog_Aktivitas: [
    'id',
    'code',
    'workerCategory',
    'name',
    'description',
    'isActive',
    'createdAt',
    'isDemo',
  ],
  Jurnal_Aktivitas: [
    'id',
    'date',
    'employeeId',
    'employeeName',
    'workerCategory',
    'locationId',
    'locationName',
    'picId',
    'kapustuId',
    'categoryId',
    'categoryName',
    'startTime',
    'endTime',
    'crossesMidnight',
    'durationMinutes',
    'description',
    'workResult',
    'photoIds',
    'status',
    'isLocked',
    'lastValidationId',
    'validatorName',
    'validatedAt',
    'taskComplianceScore',
    'qualityScore',
    'picNotes',
    'correctionCount',
    'lastCorrectionReason',
    'submittedAt',
    'createdAt',
    'updatedAt',
    'isDemo',
  ],
  Foto_Bukti: [
    'id',
    'activityLogId',
    'employeeId',
    'fileName',
    'mimeType',
    'dataUrl',
    'sizeBytes',
    'originalSizeBytes',
    'uploadedAt',
    'isDemo',
  ],
  Validasi_PIC_Kapustu: [
    'id',
    'activityLogId',
    'employeeId',
    'validatorId',
    'validatorName',
    'decision',
    'taskComplianceScore',
    'qualityScore',
    'notes',
    'validatedAt',
    'isDemo',
  ],
  Penilaian_Pegawai: [
    'id',
    'periodMonth',
    'evaluationDate',
    'employeeId',
    'employeeName',
    'workerCategory',
    'locationId',
    'locationName',
    'evaluatorId',
    'evaluatorName',
    'evaluatorRole',
    'disiplinKehadiran',
    'disiplinStatus',
    'tanggungJawabPenyelesaian',
    'tanggungJawabStatus',
    'kepatuhanKewajibanLarangan',
    'kepatuhanStatus',
    'averageScore',
    'overallStatus',
    'notes',
    'createdAt',
    'updatedAt',
    'isDemo',
  ],
  Jadwal_Kerja: [
    'id',
    'employeeId',
    'date',
    'status',
    'shiftStart',
    'shiftEnd',
    'note',
    'updatedBy',
    'updatedAt',
    'isDemo',
  ],
  Log_Audit: [
    'id',
    'timestamp',
    'actorId',
    'actorName',
    'actorRole',
    'action',
    'collection',
    'targetId',
    'summary',
    'details',
    'isDemo',
  ],
  Pengaturan_Instansi: ['key', 'value', 'updatedAt'],
};

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('SIKENDI PJLP')
      .addItem('Buat / Rapikan 11 Tab Database', 'setupSheets')
      .addItem('Isi Akun & Data Dummy Awal', 'seedDummyDanAkun')
      .addToUi();
  } catch (e) {
    // Ignore when run outside UI context
  }
}

function getTargetSpreadsheet_() {
  if (SPREADSHEET_ID && SPREADSHEET_ID !== 'ISI_DENGAN_ID_SPREADSHEET_ANDA') {
    return SpreadsheetApp.openById(SPREADSHEET_ID);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function authorizeRequest_(token) {
  if (!API_KEY) return true;
  return String(token || '') === API_KEY;
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function formatHeaderRow_(sheet, colCount) {
  sheet
    .getRange(1, 1, 1, colCount)
    .setBackground('#0F1E3D')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold');
  sheet.setFrozenRows(1);
}

function ensureSheet_(ss, sheetName, headers) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  if (sheet.getLastRow() === 0 && headers && headers.length > 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    formatHeaderRow_(sheet, headers.length);
  }
  return sheet;
}

function sanitizeCellValue_(val) {
  if (val === undefined || val === null) return '';
  if (Array.isArray(val) || typeof val === 'object') {
    var json = JSON.stringify(val);
    return json.length > MAX_CELL_CHARS ? '' : json;
  }
  if (typeof val === 'string') {
    return val.length > MAX_CELL_CHARS ? '' : val;
  }
  return val;
}

function writeCollectionToSheet_(ss, sheetName, headers, records) {
  var sheet = ensureSheet_(ss, sheetName, headers);
  sheet.clearContents();
  var rows = [headers];
  var list = Array.isArray(records) ? records : [];
  for (var i = 0; i < list.length; i++) {
    var rec = list[i] || {};
    var row = [];
    for (var j = 0; j < headers.length; j++) {
      row.push(sanitizeCellValue_(rec[headers[j]]));
    }
    rows.push(row);
  }
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
  formatHeaderRow_(sheet, headers.length);
  return list.length;
}

function normalizeSheetCell_(val) {
  if (val instanceof Date) {
    var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
    if (val.getHours() === 0 && val.getMinutes() === 0 && val.getSeconds() === 0) {
      return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
    }
    return Utilities.formatDate(val, tz, "yyyy-MM-dd'T'HH:mm:ss+07:00");
  }
  return val;
}

function readSheetAsObjects_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      obj[String(headers[j])] = normalizeSheetCell_(values[i][j]);
    }
    out.push(obj);
  }
  return out;
}

function getAllSheetCounts_(ss) {
  var counts = {};
  Object.keys(SHEET_SCHEMAS).forEach(function (name) {
    var sheet = ss.getSheetByName(name);
    counts[name] = sheet ? Math.max(0, sheet.getLastRow() - 1) : 0;
  });
  return counts;
}

function setupSheets() {
  var ss = getTargetSpreadsheet_();
  Object.keys(SHEET_SCHEMAS).forEach(function (name) {
    ensureSheet_(ss, name, SHEET_SCHEMAS[name]);
  });
  return { ok: true, spreadsheetName: ss.getName(), counts: getAllSheetCounts_(ss) };
}

function writeSettingsToSheet_(ss, settingsObj) {
  if (!settingsObj || typeof settingsObj !== 'object') {
    ensureSheet_(ss, 'Pengaturan_Instansi', SHEET_SCHEMAS.Pengaturan_Instansi);
    return 0;
  }
  var nowIso = new Date().toISOString();
  var rows = [];
  Object.keys(settingsObj).forEach(function (key) {
    var val = settingsObj[key];
    rows.push({
      key: key,
      value: sanitizeCellValue_(val),
      updatedAt: settingsObj.updatedAt || nowIso,
    });
  });
  return writeCollectionToSheet_(ss, 'Pengaturan_Instansi', SHEET_SCHEMAS.Pengaturan_Instansi, rows);
}

function readSettingsFromSheet_(ss) {
  var rows = readSheetAsObjects_(ss, 'Pengaturan_Instansi');
  if (!rows.length) return null;
  var out = {};
  for (var i = 0; i < rows.length; i++) {
    var k = String(rows[i].key || '').trim();
    if (!k) continue;
    var v = rows[i].value;
    if (k === 'weights' && typeof v === 'string' && v) {
      try {
        out[k] = JSON.parse(v);
      } catch (e) {
        out[k] = v;
      }
    } else {
      out[k] = v;
    }
  }
  return out;
}

function writeAllCollections_(ss, data) {
  data = data || {};
  return {
    Akun_Pengguna: writeCollectionToSheet_(ss, 'Akun_Pengguna', SHEET_SCHEMAS.Akun_Pengguna, data.users),
    Pegawai_PJLP: writeCollectionToSheet_(ss, 'Pegawai_PJLP', SHEET_SCHEMAS.Pegawai_PJLP, data.employees),
    Lokasi_Kerja: writeCollectionToSheet_(ss, 'Lokasi_Kerja', SHEET_SCHEMAS.Lokasi_Kerja, data.locations),
    Katalog_Aktivitas: writeCollectionToSheet_(
      ss,
      'Katalog_Aktivitas',
      SHEET_SCHEMAS.Katalog_Aktivitas,
      data.activity_categories
    ),
    Jurnal_Aktivitas: writeCollectionToSheet_(
      ss,
      'Jurnal_Aktivitas',
      SHEET_SCHEMAS.Jurnal_Aktivitas,
      data.activity_logs
    ),
    Foto_Bukti: writeCollectionToSheet_(ss, 'Foto_Bukti', SHEET_SCHEMAS.Foto_Bukti, data.activity_photos),
    Validasi_PIC_Kapustu: writeCollectionToSheet_(
      ss,
      'Validasi_PIC_Kapustu',
      SHEET_SCHEMAS.Validasi_PIC_Kapustu,
      data.validations
    ),
    Penilaian_Pegawai: writeCollectionToSheet_(
      ss,
      'Penilaian_Pegawai',
      SHEET_SCHEMAS.Penilaian_Pegawai,
      data.employee_evaluations
    ),
    Jadwal_Kerja: writeCollectionToSheet_(
      ss,
      'Jadwal_Kerja',
      SHEET_SCHEMAS.Jadwal_Kerja,
      data.work_schedules
    ),
    Log_Audit: writeCollectionToSheet_(ss, 'Log_Audit', SHEET_SCHEMAS.Log_Audit, data.audit_logs),
    Pengaturan_Instansi: writeSettingsToSheet_(ss, data.app_settings),
  };
}

/**
 * Dapat dijalankan langsung dari editor Apps Script (menu Run -> seedDummyDanAkun)
 * atau dipanggil dari aplikasi untuk mengisi akun demo & master data awal.
 */
function seedDummyDanAkun() {
  var ss = getTargetSpreadsheet_();
  var nowIso = new Date().toISOString();
  var seedUsers = [
    { id: 'usr_demo_admin', username: 'admin', passwordHash: 'v1_16cecce2bb54f1', role: 'admin', fullName: 'Hj. Siti Rahmawati, S.K.M.', employeeId: 'emp_demo_admin', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'usr_demo_pic1', username: 'pic.induk', passwordHash: 'v1_1341addaae6a4d', role: 'pic', fullName: 'Budi Santoso, S.Kep.', employeeId: 'emp_demo_pic1', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'usr_demo_pic2', username: 'pic.pulau', passwordHash: 'v1_1341addaae6a4d', role: 'pic', fullName: 'Dwi Lestari, A.Md.Kes.', employeeId: 'emp_demo_pic2', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'usr_demo_kapustu1', username: 'kapustu.lancang', passwordHash: 'v1_32d68ca949bd2', role: 'kapustu', fullName: 'Ns. Ratna Sari, S.Kep.', employeeId: 'emp_demo_kapustu1', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'usr_demo_kapustu2', username: 'kapustu.pari', passwordHash: 'v1_32d68ca949bd2', role: 'kapustu', fullName: 'drg. Hendro Wibowo', employeeId: 'emp_demo_kapustu2', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'usr_demo_kmn1', username: 'jaga.ahmad', passwordHash: 'v1_1bfde0e6efdf4', role: 'petugas', fullName: 'Ahmad Fauzi', employeeId: 'emp_demo_kmn1', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'usr_demo_kmn2', username: 'jaga.hendra', passwordHash: 'v1_1bfde0e6efdf4', role: 'petugas', fullName: 'Hendra Wijaya', employeeId: 'emp_demo_kmn2', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'usr_demo_kmn3', username: 'jaga.rizky', passwordHash: 'v1_1bfde0e6efdf4', role: 'petugas', fullName: 'Rizky Pratama', employeeId: 'emp_demo_kmn3', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'usr_demo_kbr1', username: 'bersih.sri', passwordHash: 'v1_1bfde0e6efdf4', role: 'petugas', fullName: 'Sri Wahyuni', employeeId: 'emp_demo_kbr1', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'usr_demo_kbr2', username: 'bersih.agus', passwordHash: 'v1_1bfde0e6efdf4', role: 'petugas', fullName: 'Agus Salim', employeeId: 'emp_demo_kbr2', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'usr_demo_kbr3', username: 'bersih.nina', passwordHash: 'v1_1bfde0e6efdf4', role: 'petugas', fullName: 'Nina Kartika', employeeId: 'emp_demo_kbr3', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
  ];
  var seedEmployees = [
    { id: 'emp_demo_admin', employeeCode: 'ASN-ADM-001', internalIdNumber: '198209152009022004', fullName: 'Hj. Siti Rahmawati, S.K.M.', category: 'manajemen', position: 'Kepala Sub Bagian Tata Usaha & Kepegawaian', locationId: 'loc_pkss_induk', userId: 'usr_demo_admin', phone: '0812-8801-1101', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'emp_demo_pic1', employeeCode: 'PIC-PKSS-01', internalIdNumber: '198603212011011005', fullName: 'Budi Santoso, S.Kep.', category: 'manajemen', position: 'PIC Koordinator PJLP Induk & Pulau Lancang', locationId: 'loc_pkss_induk', userId: 'usr_demo_pic1', phone: '0812-8801-1102', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'emp_demo_pic2', employeeCode: 'PIC-PKSS-02', internalIdNumber: '199007142015032009', fullName: 'Dwi Lestari, A.Md.Kes.', category: 'manajemen', position: 'PIC Koordinator PJLP Pulau Pari & Untung Jawa', locationId: 'loc_pustu_pari', userId: 'usr_demo_pic2', phone: '0812-8801-1103', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'emp_demo_kapustu1', employeeCode: 'KAP-PST-01', internalIdNumber: '198805192014032002', fullName: 'Ns. Ratna Sari, S.Kep.', category: 'manajemen', position: 'Kepala Pustu Pembantu Pulau Lancang', locationId: 'loc_pustu_lancang', userId: 'usr_demo_kapustu1', phone: '0812-8801-1104', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'emp_demo_kapustu2', employeeCode: 'KAP-PST-02', internalIdNumber: '198411022010011007', fullName: 'drg. Hendro Wibowo', category: 'manajemen', position: 'Kepala Pustu Pembantu Pulau Pari', locationId: 'loc_pustu_pari', userId: 'usr_demo_kapustu2', phone: '0812-8801-1105', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'emp_demo_kmn1', employeeCode: 'PJLP-KMN-001', internalIdNumber: '3101021405920001', fullName: 'Ahmad Fauzi', category: 'keamanan', position: 'PJLP Petugas Keamanan (PAM)', locationId: 'loc_pkss_induk', picId: 'emp_demo_pic1', userId: 'usr_demo_kmn1', phone: '0856-9100-2201', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'emp_demo_kmn2', employeeCode: 'PJLP-KMN-002', internalIdNumber: '3101022808940002', fullName: 'Hendra Wijaya', category: 'keamanan', position: 'PJLP Petugas Keamanan (PAM)', locationId: 'loc_pustu_pari', picId: 'emp_demo_pic2', kapustuId: 'emp_demo_kapustu2', userId: 'usr_demo_kmn2', phone: '0856-9100-2202', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'emp_demo_kmn3', employeeCode: 'PJLP-KMN-003', internalIdNumber: '3101021111950003', fullName: 'Rizky Pratama', category: 'keamanan', position: 'PJLP Petugas Keamanan (PAM)', locationId: 'loc_pustu_lancang', picId: 'emp_demo_pic1', kapustuId: 'emp_demo_kapustu1', userId: 'usr_demo_kmn3', phone: '0856-9100-2203', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'emp_demo_kbr1', employeeCode: 'PJLP-KBR-001', internalIdNumber: '3101024503910004', fullName: 'Sri Wahyuni', category: 'kebersihan', position: 'PJLP Petugas Kebersihan (CS)', locationId: 'loc_pkss_induk', picId: 'emp_demo_pic1', userId: 'usr_demo_kbr1', phone: '0857-9100-3301', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'emp_demo_kbr2', employeeCode: 'PJLP-KBR-002', internalIdNumber: '3101021909900005', fullName: 'Agus Salim', category: 'kebersihan', position: 'PJLP Petugas Kebersihan (CS)', locationId: 'loc_pustu_untung_jawa', picId: 'emp_demo_pic2', userId: 'usr_demo_kbr2', phone: '0857-9100-3302', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
    { id: 'emp_demo_kbr3', employeeCode: 'PJLP-KBR-003', internalIdNumber: '3101025206930006', fullName: 'Nina Kartika', category: 'kebersihan', position: 'PJLP Petugas Kebersihan (CS)', locationId: 'loc_pustu_lancang', picId: 'emp_demo_pic1', kapustuId: 'emp_demo_kapustu1', userId: 'usr_demo_kbr3', phone: '0857-9100-3303', isActive: true, createdAt: nowIso, updatedAt: nowIso, isDemo: true },
  ];
  var seedLocations = [
    { id: 'loc_pkss_induk', code: 'PKSS-01', name: 'Puskesmas Kepulauan Seribu Selatan', islandArea: 'Pulau Tidung (Induk)', address: 'Pulau Tidung, Kec. Kepulauan Seribu Selatan, Kab. Adm. Kepulauan Seribu', isActive: true, createdAt: nowIso, isDemo: true },
    { id: 'loc_pustu_lancang', code: 'PST-02', name: 'Pustu Pulau Lancang', islandArea: 'Pulau Lancang', address: 'Pulau Lancang, Kel. Pulau Pari, Kec. Kepulauan Seribu Selatan', isActive: true, createdAt: nowIso, isDemo: true },
    { id: 'loc_pustu_pari', code: 'PST-03', name: 'Pustu Pulau Pari', islandArea: 'Pulau Pari', address: 'Pulau Pari, Kec. Kepulauan Seribu Selatan, Kab. Adm. Kepulauan Seribu', isActive: true, createdAt: nowIso, isDemo: true },
    { id: 'loc_pustu_untung_jawa', code: 'PST-04', name: 'Pustu Pulau Untung Jawa', islandArea: 'Pulau Untung Jawa', address: 'Pulau Untung Jawa, Kec. Kepulauan Seribu Selatan, Kab. Adm. Kepulauan Seribu', isActive: true, createdAt: nowIso, isDemo: true },
  ];
  setupSheets();
  writeCollectionToSheet_(ss, 'Akun_Pengguna', SHEET_SCHEMAS.Akun_Pengguna, seedUsers);
  writeCollectionToSheet_(ss, 'Pegawai_PJLP', SHEET_SCHEMAS.Pegawai_PJLP, seedEmployees);
  writeCollectionToSheet_(ss, 'Lokasi_Kerja', SHEET_SCHEMAS.Lokasi_Kerja, seedLocations);
  return {
    ok: true,
    message: 'Akun (11) & data awal berhasil diisi ke Spreadsheet "' + ss.getName() + '". Untuk jurnal & katalog lengkap gunakan tombol "Simpan Data Dummy & Akun ke GAS" di aplikasi.',
    counts: getAllSheetCounts_(ss),
  };
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    if (!authorizeRequest_(params.token)) {
      return jsonResponse_({ ok: false, error: 'Token keamanan (API Key) tidak valid.' });
    }
    var ss = getTargetSpreadsheet_();
    var action = params.action || 'ping';

    if (action === 'ping') {
      Object.keys(SHEET_SCHEMAS).forEach(function (name) {
        ensureSheet_(ss, name, SHEET_SCHEMAS[name]);
      });
      return jsonResponse_({
        ok: true,
        message: 'Terhubung ke Spreadsheet: ' + ss.getName(),
        spreadsheetName: ss.getName(),
        spreadsheetId: ss.getId(),
        sheets: Object.keys(SHEET_SCHEMAS),
        counts: getAllSheetCounts_(ss),
        serverTime: new Date().toISOString(),
      });
    }

    if (action === 'pullAll') {
      return jsonResponse_({
        ok: true,
        spreadsheetName: ss.getName(),
        data: {
          users: readSheetAsObjects_(ss, 'Akun_Pengguna'),
          employees: readSheetAsObjects_(ss, 'Pegawai_PJLP'),
          locations: readSheetAsObjects_(ss, 'Lokasi_Kerja'),
          activity_categories: readSheetAsObjects_(ss, 'Katalog_Aktivitas'),
          activity_logs: readSheetAsObjects_(ss, 'Jurnal_Aktivitas'),
          activity_photos: readSheetAsObjects_(ss, 'Foto_Bukti'),
          validations: readSheetAsObjects_(ss, 'Validasi_PIC_Kapustu'),
          employee_evaluations: readSheetAsObjects_(ss, 'Penilaian_Pegawai'),
          work_schedules: readSheetAsObjects_(ss, 'Jadwal_Kerja'),
          audit_logs: readSheetAsObjects_(ss, 'Log_Audit'),
          app_settings: readSettingsFromSheet_(ss),
        },
      });
    }

    return jsonResponse_({ ok: false, error: 'Aksi GET tidak dikenali: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    var rawBody = (e && e.postData && e.postData.contents) || '{}';
    var body = JSON.parse(rawBody);
    if (!authorizeRequest_(body.token)) {
      return jsonResponse_({ ok: false, error: 'Token keamanan (API Key) tidak valid.' });
    }
    var ss = getTargetSpreadsheet_();
    var action = body.action || 'syncAll';

    if (action === 'syncAll' || action === 'seedDemo') {
      if (action === 'seedDemo' && (!body.data || !Object.keys(body.data).length)) {
        return jsonResponse_(seedDummyDanAkun());
      }
      var counts = writeAllCollections_(ss, body.data || {});
      return jsonResponse_({
        ok: true,
        message:
          (action === 'seedDemo'
            ? 'Data dummy & seluruh akun berhasil disimpan ke Spreadsheet "'
            : 'Sinkronisasi berhasil ke Spreadsheet "') +
          ss.getName() +
          '"',
        counts: counts,
        syncedAt: new Date().toISOString(),
      });
    }

    return jsonResponse_({ ok: false, error: 'Aksi POST tidak dikenali: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}
`;
}

export function buildSpreadsheetSyncPayload(store: DatasetStore) {
  const safeSettings = store.app_settings
    ? {
        id: store.app_settings.id,
        institutionName: store.app_settings.institutionName,
        institutionSubheader: store.app_settings.institutionSubheader,
        institutionAddress: store.app_settings.institutionAddress,
        institutionContact: store.app_settings.institutionContact,
        headOfPuskesmasName: store.app_settings.headOfPuskesmasName,
        headOfPuskesmasNip: store.app_settings.headOfPuskesmasNip,
        headOfAdminName: store.app_settings.headOfAdminName,
        headOfAdminNip: store.app_settings.headOfAdminNip,
        logoJayaRaya: safeCellString(store.app_settings.logoJayaRaya),
        logoKesehatan: safeCellString(store.app_settings.logoKesehatan),
        weights: store.app_settings.weights,
        updatedAt: store.app_settings.updatedAt,
        isDemo: store.app_settings.isDemo,
      }
    : undefined;

  return {
    users: store.users.map((u) => ({
      id: u.id,
      username: u.username,
      passwordHash: u.passwordHash,
      role: u.role,
      fullName: u.fullName,
      employeeId: u.employeeId || '',
      isActive: u.isActive,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      isDemo: u.isDemo,
    })),
    employees: store.employees.map((e) => ({
      ...e,
      photoDataUrl: safeCellString(e.photoDataUrl),
    })),
    locations: store.locations,
    activity_categories: store.activity_categories,
    activity_logs: store.activity_logs.map((log) => ({
      ...log,
      photoIds: Array.isArray(log.photoIds) ? JSON.stringify(log.photoIds) : '[]',
    })),
    activity_photos: store.activity_photos.map((p) => ({
      id: p.id,
      activityLogId: p.activityLogId,
      employeeId: p.employeeId,
      fileName: p.fileName,
      mimeType: p.mimeType,
      dataUrl: safeCellString(p.dataUrl),
      sizeBytes: p.sizeBytes,
      originalSizeBytes: p.originalSizeBytes ?? '',
      uploadedAt: p.uploadedAt,
      isDemo: p.isDemo,
    })),
    validations: store.validations,
    employee_evaluations: store.employee_evaluations || [],
    work_schedules: store.work_schedules,
    audit_logs: store.audit_logs.slice(0, 300),
    app_settings: safeSettings,
  };
}

export interface SpreadsheetBridgeResult {
  ok: boolean;
  message?: string;
  error?: string;
  spreadsheetName?: string;
  spreadsheetId?: string;
  counts?: Record<string, number>;
  data?: Record<string, unknown>;
}

function isHtmlLikeText(text: string, contentType: string | null): boolean {
  const trimmed = text.trimStart().toLowerCase();
  if (contentType && contentType.toLowerCase().includes('text/html')) return true;
  return trimmed.startsWith('<!doctype') || trimmed.startsWith('<html') || trimmed.startsWith('<');
}

function parseGasJsonResponse(text: string, contentType: string | null): SpreadsheetBridgeResult {
  if (!text.trim()) {
    return {
      ok: false,
      error:
        'Respons kosong dari Google Apps Script. Pastikan fungsi doGet/doPost pada Code.gs sudah disimpan dan di-deploy ulang sebagai Aplikasi Web.',
    };
  }
  if (isHtmlLikeText(text, contentType)) {
    return {
      ok: false,
      error:
        'Google Apps Script mengembalikan halaman HTML, bukan JSON. Periksa: (1) Deployment → Aplikasi Web → "Yang memiliki akses: Siapa saja (Anyone)", (2) URL wajib berakhiran /exec, (3) Setelah mengubah Code.gs, buat Deployment Baru / Versi Baru.',
    };
  }
  try {
    return JSON.parse(text) as SpreadsheetBridgeResult;
  } catch {
    return {
      ok: false,
      error:
        'Respons dari Google Apps Script tidak berformat JSON valid. Pastikan Anda menempel Code.gs terbaru dan melakukan Deploy Aplikasi Web dengan akses "Siapa saja (Anyone)".',
    };
  }
}

async function callAppsScriptDirect(params: {
  webAppUrl: string;
  apiKey?: string;
  action: 'ping' | 'syncAll' | 'pullAll' | 'seedDemo';
  data?: ReturnType<typeof buildSpreadsheetSyncPayload>;
}): Promise<SpreadsheetBridgeResult> {
  const validated = validateAppsScriptUrl(params.webAppUrl);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  try {
    if (params.action === 'ping' || params.action === 'pullAll') {
      const target = new URL(validated.url);
      target.searchParams.set('action', params.action);
      if (params.apiKey) target.searchParams.set('token', params.apiKey);
      const directRes = await fetch(target.toString(), {
        method: 'GET',
        redirect: 'follow',
        cache: 'no-store',
      });
      const text = await directRes.text();
      return parseGasJsonResponse(text, directRes.headers.get('content-type'));
    }

    const directRes = await fetch(validated.url, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: params.action,
        token: params.apiKey || '',
        data: params.data || {},
      }),
    });
    const text = await directRes.text();
    return parseGasJsonResponse(text, directRes.headers.get('content-type'));
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '';
    if (rawMsg.toLowerCase().includes('failed to fetch') || rawMsg.toLowerCase().includes('networkerror')) {
      return {
        ok: false,
        error:
          'Tidak dapat terhubung langsung ke Google Apps Script (diblokir CORS atau jaringan). Pastikan Web App di-deploy dengan "Jalankan sebagai: Saya" dan "Yang memiliki akses: Siapa saja (Anyone)", lalu gunakan URL berakhiran /exec.',
      };
    }
    return {
      ok: false,
      error: rawMsg || 'Gagal menghubungi Web App Google Apps Script.',
    };
  }
}

export async function callSpreadsheetBridge(params: {
  webAppUrl: string;
  apiKey?: string;
  action: 'ping' | 'syncAll' | 'pullAll' | 'seedDemo';
  data?: ReturnType<typeof buildSpreadsheetSyncPayload>;
}): Promise<SpreadsheetBridgeResult> {
  const validated = validateAppsScriptUrl(params.webAppUrl);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  try {
    const res = await fetch('/api/sheets-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...params, webAppUrl: validated.url }),
    });

    const contentType = res.headers.get('content-type');
    const text = await res.text();

    // On static hosting (e.g. Hostinger .htaccess SPA fallback), /api/sheets-sync returns
    // HTTP 200 with index.html ("<!DOCTYPE html>...") OR 404/405. Fall back to calling GAS directly.
    if (res.status === 404 || res.status === 405 || isHtmlLikeText(text, contentType)) {
      return await callAppsScriptDirect({ ...params, webAppUrl: validated.url });
    }

    if (!text.trim()) {
      return await callAppsScriptDirect({ ...params, webAppUrl: validated.url });
    }

    try {
      return JSON.parse(text) as SpreadsheetBridgeResult;
    } catch {
      return await callAppsScriptDirect({ ...params, webAppUrl: validated.url });
    }
  } catch {
    // If /api/sheets-sync cannot be reached at all, try direct Apps Script call
    return await callAppsScriptDirect({ ...params, webAppUrl: validated.url });
  }
}
