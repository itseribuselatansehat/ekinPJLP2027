import {
  ActivityLog,
  Employee,
  PerformancePredicate,
  PerformanceScore,
  ScoringWeights,
  WorkSchedule,
} from './types';
import {
  getDaysInMonth,
  getDayOfWeek,
  getJakartaNowISO,
  getJakartaTodayDate,
  shiftDateString,
} from './time';

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  completeness: 20, // Kelengkapan jurnal aktivitas
  compliance: 30, // Kesesuaian pelaksanaan tugas (PIC)
  timeliness: 20, // Ketepatan waktu
  quality: 20, // Kualitas hasil pekerjaan (PIC)
  discipline: 10, // Kedisiplinan pelaporan
};

export function getPerformancePredicate(
  score: number,
  validatedLogCount: number
): PerformancePredicate {
  if (validatedLogCount === 0) return 'Belum Dinilai';
  if (score >= 90) return 'Sangat Baik';
  if (score >= 80) return 'Baik';
  if (score >= 70) return 'Cukup';
  return 'Perlu Pembinaan';
}

export function getEvaluationCategoryStatus(score: number): 'Baik' | 'Buruk' {
  return score >= 75 ? 'Baik' : 'Buruk';
}

export function getPredicateTone(predicate: PerformancePredicate): {
  textClass: string;
  bgClass: string;
  borderClass: string;
} {
  switch (predicate) {
    case 'Sangat Baik':
      return {
        textClass: 'text-[#0F766E]',
        bgClass: 'bg-[#F0FDFA]',
        borderClass: 'border-[#99F6E4]',
      };
    case 'Baik':
      return {
        textClass: 'text-[#1D4ED8]',
        bgClass: 'bg-[#EFF6FF]',
        borderClass: 'border-[#BFDBFE]',
      };
    case 'Cukup':
      return {
        textClass: 'text-[#B45309]',
        bgClass: 'bg-[#FFFBEB]',
        borderClass: 'border-[#FDE68A]',
      };
    case 'Perlu Pembinaan':
      return {
        textClass: 'text-[#B91C1C]',
        bgClass: 'bg-[#FEF2F2]',
        borderClass: 'border-[#FECACA]',
      };
    default:
      return {
        textClass: 'text-slate-600',
        bgClass: 'bg-slate-50',
        borderClass: 'border-slate-200',
      };
  }
}

/**
 * Generates an array of YYYY-MM-DD dates between startDate and endDate (inclusive),
 * capped at today (Asia/Jakarta) so future days are not penalized.
 */
function buildDateRange(startDate: string, endDate: string): string[] {
  const today = getJakartaTodayDate();
  const effectiveEnd = endDate > today ? today : endDate;
  if (startDate > effectiveEnd) return [];
  const dates: string[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= effectiveEnd && guard < 400) {
    dates.push(cursor);
    cursor = shiftDateString(cursor, 1);
    guard++;
  }
  return dates;
}

/**
 * Computes an employee's performance score strictly from PIC-validated logs
 * and work schedule records (exempting holiday, leave, permit, off_day).
 */
export function computeEmployeePerformance(params: {
  employee: Employee;
  logs: ActivityLog[];
  schedules: WorkSchedule[];
  weights: ScoringWeights;
  periodType: 'daily' | 'weekly' | 'monthly';
  periodKey: string;
  startDate: string;
  endDate: string;
}): PerformanceScore {
  const { employee, logs, schedules, weights, periodType, periodKey, startDate, endDate } = params;
  const workerCategory = employee.category === 'kebersihan' ? 'kebersihan' : 'keamanan';

  const periodLogs = logs.filter(
    (l) => l.employeeId === employee.id && l.date >= startDate && l.date <= endDate
  );

  // Only approved logs contribute to quality & compliance scoring (anti-manipulation rule)
  const approvedLogs = periodLogs.filter((l) => l.status === 'approved');

  const scheduleMap = new Map<string, WorkSchedule>();
  for (const s of schedules) {
    if (s.employeeId === employee.id && s.date >= startDate && s.date <= endDate) {
      scheduleMap.set(s.date, s);
    }
  }

  const datesToEvaluate = buildDateRange(startDate, endDate);
  let scheduledWorkDays = 0;
  let exemptDays = 0;
  const reportedWorkDaysSet = new Set<string>();

  for (const d of datesToEvaluate) {
    const sched = scheduleMap.get(d);
    if (sched) {
      if (
        sched.status === 'holiday' ||
        sched.status === 'leave' ||
        sched.status === 'permit' ||
        sched.status === 'off_day'
      ) {
        exemptDays++;
        continue;
      }
      scheduledWorkDays++;
    } else {
      // Default schedule: Monday-Saturday working days for Puskesmas PJLP (Sunday off unless scheduled)
      const dow = getDayOfWeek(d);
      if (dow === 0) {
        exemptDays++;
        continue;
      }
      scheduledWorkDays++;
    }
  }

  for (const l of approvedLogs) {
    reportedWorkDaysSet.add(l.date);
  }
  const reportedWorkDays = reportedWorkDaysSet.size;

  if (approvedLogs.length === 0) {
    return {
      id: `${employee.id}_${periodType}_${periodKey}`,
      employeeId: employee.id,
      employeeName: employee.fullName,
      workerCategory,
      locationId: employee.locationId,
      periodType,
      periodKey,
      completenessScore: 0,
      complianceScore: 0,
      timelinessScore: 0,
      qualityScore: 0,
      disciplineScore: 0,
      finalScore: 0,
      predicate: 'Belum Dinilai',
      validatedLogCount: 0,
      scheduledWorkDays,
      reportedWorkDays: 0,
      exemptDays,
      calculatedAt: getJakartaNowISO(),
      isDemo: employee.isDemo,
    };
  }

  // 1. Kelengkapan Jurnal Aktivitas (20%):
  // Evaluates documentation completeness of approved logs (description >= 20 chars, workResult filled, photo evidence attached)
  let completenessSum = 0;
  for (const l of approvedLogs) {
    let pts = 40; // Base for approved structured log
    if (l.description.trim().length >= 20) pts += 20;
    if (l.workResult.trim().length >= 10) pts += 20;
    if (l.photoIds && l.photoIds.length > 0) pts += 20;
    completenessSum += Math.min(100, pts);
  }
  const completenessScore = Math.round(completenessSum / approvedLogs.length);

  // 2. Kesesuaian Pelaksanaan Tugas (30%):
  // Driven directly by PIC validation's taskComplianceScore (never auto-inflated by raw count)
  const complianceSum = approvedLogs.reduce(
    (acc, l) => acc + (typeof l.taskComplianceScore === 'number' ? l.taskComplianceScore : 80),
    0
  );
  const complianceScore = Math.round(complianceSum / approvedLogs.length);

  // 3. Ketepatan Waktu (20%):
  // Checks whether activity was submitted within 24 hours of activity date and has realistic duration
  let timelinessSum = 0;
  for (const l of approvedLogs) {
    let pts = 100;
    if (l.submittedAt) {
      const submittedDate = l.submittedAt.slice(0, 10);
      const nextDay = shiftDateString(l.date, 1);
      const twoDaysLater = shiftDateString(l.date, 2);
      if (submittedDate > twoDaysLater) {
        pts = 75;
      } else if (submittedDate > nextDay) {
        pts = 88;
      }
    }
    if (l.durationMinutes < 15) {
      pts = Math.max(60, pts - 15);
    }
    timelinessSum += pts;
  }
  const timelinessScore = Math.round(timelinessSum / approvedLogs.length);

  // 4. Kualitas Hasil Pekerjaan (20%):
  // Driven directly by PIC validation's qualityScore based on evidence reviewed
  const qualitySum = approvedLogs.reduce(
    (acc, l) => acc + (typeof l.qualityScore === 'number' ? l.qualityScore : 80),
    0
  );
  const qualityScore = Math.round(qualitySum / approvedLogs.length);

  // 5. Kedisiplinan Pelaporan (10%):
  // Ratio of scheduled working days with validated reports (holiday/leave/permit/off_day excluded)
  // Also factors in rejection/revision penalty modestly
  const rejectedCount = periodLogs.filter((l) => l.status === 'rejected').length;
  const effectiveDenominator = Math.max(1, scheduledWorkDays);
  const rawDiscipline = Math.min(100, Math.round((reportedWorkDays / effectiveDenominator) * 100));
  const disciplineScore = Math.max(0, rawDiscipline - rejectedCount * 5);

  const totalWeight =
    weights.completeness +
    weights.compliance +
    weights.timeliness +
    weights.quality +
    weights.discipline;
  const norm = totalWeight > 0 ? totalWeight : 100;

  const weightedFinal =
    (completenessScore * weights.completeness +
      complianceScore * weights.compliance +
      timelinessScore * weights.timeliness +
      qualityScore * weights.quality +
      disciplineScore * weights.discipline) /
    norm;

  const finalScore = Math.round(weightedFinal * 10) / 10;
  const predicate = getPerformancePredicate(finalScore, approvedLogs.length);

  return {
    id: `${employee.id}_${periodType}_${periodKey}`,
    employeeId: employee.id,
    employeeName: employee.fullName,
    workerCategory,
    locationId: employee.locationId,
    periodType,
    periodKey,
    completenessScore,
    complianceScore,
    timelinessScore,
    qualityScore,
    disciplineScore,
    finalScore,
    predicate,
    validatedLogCount: approvedLogs.length,
    scheduledWorkDays,
    reportedWorkDays,
    exemptDays,
    calculatedAt: getJakartaNowISO(),
    isDemo: employee.isDemo,
  };
}

export function getMonthDateRange(yyyyMm: string): { startDate: string; endDate: string } {
  const [y, m] = yyyyMm.split('-').map(Number);
  const lastDay = getDaysInMonth(y, m);
  return {
    startDate: `${y}-${String(m).padStart(2, '0')}-01`,
    endDate: `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
  };
}
