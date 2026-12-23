import { ActivityLog } from './types';

export const JAKARTA_TIMEZONE = 'Asia/Jakarta';

/**
 * Returns current date/time parts in Asia/Jakarta (WIB, UTC+7)
 */
export function getJakartaDateParts(dateInput: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(dateInput);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = parseInt(p.value, 10);
    }
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Returns ISO-8601 timestamp string explicitly anchored to Asia/Jakarta (+07:00)
 */
export function getJakartaNowISO(dateInput: Date = new Date()): string {
  const p = getJakartaDateParts(dateInput);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}+07:00`;
}

/**
 * Returns YYYY-MM-DD in Asia/Jakarta
 */
export function getJakartaTodayDate(dateInput: Date = new Date()): string {
  const p = getJakartaDateParts(dateInput);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

/**
 * Returns YYYY-MM in Asia/Jakarta
 */
export function getJakartaCurrentMonth(dateInput: Date = new Date()): string {
  const p = getJakartaDateParts(dateInput);
  return `${p.year}-${pad2(p.month)}`;
}

/**
 * Adds or subtracts days from a YYYY-MM-DD string safely (timezone-agnostic calendar math)
 */
export function shiftDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function getDaysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function getDayOfWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
}

export const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const INDONESIAN_DAYS_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const INDONESIAN_DAYS_FULL = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export function formatIndonesianDate(dateStr: string, includeDayName = false): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '-';
  const [y, m, d] = dateStr.split('-').map(Number);
  const monthName = INDONESIAN_MONTHS[m - 1] || '';
  if (includeDayName) {
    const dow = getDayOfWeek(dateStr);
    return `${INDONESIAN_DAYS_FULL[dow]}, ${d} ${monthName} ${y}`;
  }
  return `${d} ${monthName} ${y}`;
}

export function formatIndonesianMonth(yyyyMm: string): string {
  if (!yyyyMm || !/^\d{4}-\d{2}$/.test(yyyyMm)) return yyyyMm || '-';
  const [y, m] = yyyyMm.split('-').map(Number);
  return `${INDONESIAN_MONTHS[m - 1] || ''} ${y}`;
}

export function formatJakartaDateTime(isoStr?: string): string {
  if (!isoStr) return '-';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr;
  const p = getJakartaDateParts(dt);
  return `${pad2(p.day)} ${INDONESIAN_MONTHS[p.month - 1].slice(0, 3)} ${p.year}, ${pad2(p.hour)}:${pad2(p.minute)} WIB`;
}

export function parseTimeToMinutes(hhmm: string): number {
  const parts = hhmm.split(':');
  if (parts.length !== 2) return NaN;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return NaN;
  return h * 60 + m;
}

export function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0 menit';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} menit`;
  if (m === 0) return `${h} jam`;
  return `${h} jam ${m} mnt`;
}

export function formatDurationHoursDecimal(minutes: number): string {
  return `${(minutes / 60).toFixed(1)} jam`;
}

/**
 * Validates start/end time, supports midnight crossing, and returns calculated duration.
 */
export function validateAndCalculateDuration(
  startTime: string,
  endTime: string,
  crossesMidnight: boolean
): { valid: boolean; durationMinutes: number; error?: string } {
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);

  if (Number.isNaN(startMin) || Number.isNaN(endMin)) {
    return { valid: false, durationMinutes: 0, error: 'Format jam mulai atau jam selesai tidak valid.' };
  }

  if (!crossesMidnight) {
    if (endMin <= startMin) {
      return {
        valid: false,
        durationMinutes: 0,
        error:
          'Jam selesai tidak boleh lebih awal dari atau sama dengan jam mulai. Centang opsi "Melewati tengah malam" jika tugas berlanjut ke hari berikutnya.',
      };
    }
    return { valid: true, durationMinutes: endMin - startMin };
  } else {
    if (endMin >= startMin) {
      return {
        valid: false,
        durationMinutes: 0,
        error:
          'Untuk aktivitas melewati tengah malam, jam selesai (hari berikutnya) harus lebih kecil dari jam mulai (contoh: 22:00 s/d 06:00).',
      };
    }
    const duration = 1440 - startMin + endMin;
    if (duration > 16 * 60) {
      return {
        valid: false,
        durationMinutes: 0,
        error: 'Durasi satu aktivitas melewati batas maksimal 16 jam.',
      };
    }
    return { valid: true, durationMinutes: duration };
  }
}

/**
 * Converts an activity log to absolute minute interval [start, end) relative to a reference date epoch.
 */
function getAbsoluteMinuteInterval(
  dateStr: string,
  startTime: string,
  endTime: string,
  crossesMidnight: boolean
): [number, number] {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dayIndex = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  const absStart = dayIndex * 1440 + startMin;
  const absEnd = dayIndex * 1440 + endMin + (crossesMidnight ? 1440 : 0);
  return [absStart, absEnd];
}

/**
 * Prevents time overlap for the same employee (including midnight-crossing shifts from adjacent days).
 */
export function findTimeConflict(
  existingLogs: ActivityLog[],
  candidate: {
    id?: string;
    employeeId: string;
    date: string;
    startTime: string;
    endTime: string;
    crossesMidnight: boolean;
  }
): ActivityLog | null {
  const prevDate = shiftDateString(candidate.date, -1);
  const nextDate = shiftDateString(candidate.date, 1);

  const [candStart, candEnd] = getAbsoluteMinuteInterval(
    candidate.date,
    candidate.startTime,
    candidate.endTime,
    candidate.crossesMidnight
  );

  for (const log of existingLogs) {
    if (log.employeeId !== candidate.employeeId) continue;
    if (candidate.id && log.id === candidate.id) continue;
    // Ignore rejected logs so officer can re-log corrected times without ghost conflicts
    if (log.status === 'rejected') continue;
    if (log.date !== candidate.date && log.date !== prevDate && log.date !== nextDate) continue;

    const [logStart, logEnd] = getAbsoluteMinuteInterval(
      log.date,
      log.startTime,
      log.endTime,
      log.crossesMidnight
    );

    // Overlap condition for half-open intervals [start, end)
    if (candStart < logEnd && logStart < candEnd) {
      return log;
    }
  }
  return null;
}

/**
 * Returns ISO week range [mondayYYYYMMDD, sundayYYYYMMDD] containing dateStr
 */
export function getWeekRange(dateStr: string): { start: string; end: string; weekKey: string } {
  const dow = getDayOfWeek(dateStr); // 0=Sun..6=Sat
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const start = shiftDateString(dateStr, diffToMonday);
  const end = shiftDateString(start, 6);
  const [y, m, d] = start.split('-').map(Number);
  const jan1 = Date.UTC(y, 0, 1);
  const curr = Date.UTC(y, m - 1, d);
  const weekNum = Math.ceil(((curr - jan1) / 86400000 + 1) / 7);
  return { start, end, weekKey: `${y}-W${pad2(weekNum)}` };
}
