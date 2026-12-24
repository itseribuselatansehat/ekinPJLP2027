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
 * 3. Klik Terapkan (Deploy) -> Deployment Baru -> Jenis: Aplikasi Web (Web App).
 *    - Jalankan sebagai: Saya (Me)
 *    - Yang memiliki akses: Siapa saja (Anyone)
 * 4. Salin URL Web App (/exec) dan tempel pada menu Pengaturan Spreadsheet di aplikasi.
 * ============================================================================
 */

const SPREADSHEET_ID = '${sheetId}';
const API_KEY = '${apiKey}';

const SHEET_SCHEMAS = {
  Akun_Pengguna: ['id', 'username', 'role', 'fullName', 'employeeId', 'isActive', 'updatedAt'],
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
    'phone',
    'isActive',
    'updatedAt',
  ],
  Lokasi_Kerja: ['id', 'code', 'name', 'islandArea', 'address', 'isActive', 'createdAt'],
  Katalog_Aktivitas: ['id', 'code', 'workerCategory', 'name', 'description', 'isActive'],
  Jurnal_Aktivitas: [
    'id',
    'date',
    'employeeId',
    'employeeName',
    'workerCategory',
    'locationName',
    'categoryName',
    'startTime',
    'endTime',
    'crossesMidnight',
    'durationMinutes',
    'description',
    'workResult',
    'status',
    'isLocked',
    'validatorName',
    'validatedAt',
    'taskComplianceScore',
    'qualityScore',
    'picNotes',
    'updatedAt',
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
  ],
  Penilaian_Pegawai: [
    'id',
    'periodMonth',
    'evaluationDate',
    'employeeId',
    'employeeName',
    'workerCategory',
    'locationName',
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
    'updatedAt',
  ],
  Jadwal_Kerja: ['id', 'employeeId', 'date', 'status', 'shiftStart', 'shiftEnd', 'note', 'updatedBy', 'updatedAt'],
  Log_Audit: ['id', 'timestamp', 'actorName', 'actorRole', 'action', 'collection', 'targetId', 'summary'],
};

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

function ensureSheet_(ss, sheetName, headers) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  if (sheet.getLastRow() === 0 && headers && headers.length > 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet
      .getRange(1, 1, 1, headers.length)
      .setBackground('#0F1E3D')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function writeCollectionToSheet_(ss, sheetName, headers, records) {
  const sheet = ensureSheet_(ss, sheetName, headers);
  sheet.clearContents();
  const rows = [headers];
  const list = Array.isArray(records) ? records : [];
  for (var i = 0; i < list.length; i++) {
    var rec = list[i] || {};
    var row = [];
    for (var j = 0; j < headers.length; j++) {
      var val = rec[headers[j]];
      row.push(val === undefined || val === null ? '' : val);
    }
    rows.push(row);
  }
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
  sheet
    .getRange(1, 1, 1, headers.length)
    .setBackground('#0F1E3D')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold');
  sheet.setFrozenRows(1);
  return list.length;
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
      obj[String(headers[j])] = values[i][j];
    }
    out.push(obj);
  }
  return out;
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    if (!authorizeRequest_(params.token)) {
      return jsonResponse_({ ok: false, error: 'Token keamanan tidak valid.' });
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
        serverTime: new Date().toISOString(),
      });
    }

    if (action === 'pullAll') {
      return jsonResponse_({
        ok: true,
        spreadsheetName: ss.getName(),
        data: {
          locations: readSheetAsObjects_(ss, 'Lokasi_Kerja'),
          activity_categories: readSheetAsObjects_(ss, 'Katalog_Aktivitas'),
          activity_logs: readSheetAsObjects_(ss, 'Jurnal_Aktivitas'),
          validations: readSheetAsObjects_(ss, 'Validasi_PIC_Kapustu'),
          employee_evaluations: readSheetAsObjects_(ss, 'Penilaian_Pegawai'),
          work_schedules: readSheetAsObjects_(ss, 'Jadwal_Kerja'),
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
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!authorizeRequest_(body.token)) {
      return jsonResponse_({ ok: false, error: 'Token keamanan tidak valid.' });
    }
    var ss = getTargetSpreadsheet_();
    var action = body.action || 'syncAll';

    if (action === 'syncAll') {
      var data = body.data || {};
      var counts = {
        users: writeCollectionToSheet_(ss, 'Akun_Pengguna', SHEET_SCHEMAS.Akun_Pengguna, data.users),
        employees: writeCollectionToSheet_(ss, 'Pegawai_PJLP', SHEET_SCHEMAS.Pegawai_PJLP, data.employees),
        locations: writeCollectionToSheet_(ss, 'Lokasi_Kerja', SHEET_SCHEMAS.Lokasi_Kerja, data.locations),
        categories: writeCollectionToSheet_(
          ss,
          'Katalog_Aktivitas',
          SHEET_SCHEMAS.Katalog_Aktivitas,
          data.activity_categories
        ),
        logs: writeCollectionToSheet_(
          ss,
          'Jurnal_Aktivitas',
          SHEET_SCHEMAS.Jurnal_Aktivitas,
          data.activity_logs
        ),
        validations: writeCollectionToSheet_(
          ss,
          'Validasi_PIC_Kapustu',
          SHEET_SCHEMAS.Validasi_PIC_Kapustu,
          data.validations
        ),
        evaluations: writeCollectionToSheet_(
          ss,
          'Penilaian_Pegawai',
          SHEET_SCHEMAS.Penilaian_Pegawai,
          data.employee_evaluations
        ),
        schedules: writeCollectionToSheet_(
          ss,
          'Jadwal_Kerja',
          SHEET_SCHEMAS.Jadwal_Kerja,
          data.work_schedules
        ),
        audits: writeCollectionToSheet_(ss, 'Log_Audit', SHEET_SCHEMAS.Log_Audit, data.audit_logs),
      };

      return jsonResponse_({
        ok: true,
        message: 'Sinkronisasi berhasil ke Spreadsheet "' + ss.getName() + '"',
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
  return {
    users: store.users.map((u) => ({
      id: u.id,
      username: u.username,
      role: u.role,
      fullName: u.fullName,
      employeeId: u.employeeId || '',
      isActive: u.isActive,
      updatedAt: u.updatedAt,
    })),
    employees: store.employees,
    locations: store.locations,
    activity_categories: store.activity_categories,
    activity_logs: store.activity_logs,
    validations: store.validations,
    employee_evaluations: store.employee_evaluations || [],
    work_schedules: store.work_schedules,
    audit_logs: store.audit_logs.slice(0, 300),
  };
}

function isValidAppsScriptUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return (
      u.protocol === 'https:' &&
      (u.hostname === 'script.google.com' || u.hostname === 'script.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

export async function callSpreadsheetBridge(params: {
  webAppUrl: string;
  apiKey?: string;
  action: 'ping' | 'syncAll' | 'pullAll';
  data?: ReturnType<typeof buildSpreadsheetSyncPayload>;
}): Promise<{ ok: boolean; message?: string; error?: string; data?: Record<string, unknown> }> {
  try {
    const res = await fetch('/api/sheets-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    // If running on static hosting where /api/sheets-sync doesn't exist, call Apps Script directly
    if (res.status === 404 || res.status === 405) {
      if (!isValidAppsScriptUrl(params.webAppUrl)) {
        return {
          ok: false,
          error:
            'URL Web App Google Apps Script tidak valid. Harus diawali https://script.google.com/macros/s/...',
        };
      }
      if (params.action === 'ping' || params.action === 'pullAll') {
        const target = new URL(params.webAppUrl);
        target.searchParams.set('action', params.action);
        if (params.apiKey) target.searchParams.set('token', params.apiKey);
        const directRes = await fetch(target.toString(), { method: 'GET', cache: 'no-store' });
        return await directRes.json();
      }
      const directRes = await fetch(params.webAppUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'syncAll',
          token: params.apiKey || '',
          data: params.data || {},
        }),
      });
      return await directRes.json();
    }

    const json = await res.json();
    return json;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menghubungi server sinkronisasi.',
    };
  }
}
