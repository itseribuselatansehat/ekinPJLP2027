export type DatasetMode = 'demo' | 'operational';

export type UserRole = 'admin' | 'pic' | 'kapustu' | 'petugas';

export type WorkerCategory = 'keamanan' | 'kebersihan';

export type EmployeeCategory = WorkerCategory | 'manajemen';

export type ActivityStatus =
  | 'draft'
  | 'submitted'
  | 'pending_validation'
  | 'approved'
  | 'rejected'
  | 'needs_revision';

export type ValidationDecision = 'approved' | 'rejected' | 'needs_revision';

export type ScheduleStatus = 'scheduled' | 'holiday' | 'leave' | 'permit' | 'off_day';

export type PerformancePredicate =
  | 'Sangat Baik'
  | 'Baik'
  | 'Cukup'
  | 'Perlu Pembinaan'
  | 'Belum Dinilai';

export type EvaluationCategoryStatus = 'Baik' | 'Buruk';

// 1. users
export interface UserAccount {
  id: string;
  username: string;
  passwordHash: string;
  role: UserRole;
  fullName: string;
  employeeId?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
}

// 2. employees
export interface Employee {
  id: string;
  employeeCode: string; // ID Pegawai e.g. PJLP-KMN-001
  internalIdNumber: string; // Nomor identitas internal
  fullName: string;
  category: EmployeeCategory;
  position: string; // Jabatan
  locationId: string;
  picId?: string; // Reference to PIC employee ID
  kapustuId?: string; // Reference to Kapustu Pembantu employee ID
  userId?: string;
  phone?: string;
  photoDataUrl?: string; // Compressed profile photo base64
  dateOfBirth?: string; // YYYY-MM-DD
  placeOfBirth?: string;
  bankAccountNumber?: string; // Nomor Rekening
  employmentStatus?: string; // Status
  address?: string; // Alamat
  npwp?: string; // NPWP
  nik?: string; // NIK
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
}

// 3. locations
export interface LocationItem {
  id: string;
  code: string;
  name: string;
  address: string;
  islandArea: string;
  isActive: boolean;
  createdAt: string;
  isDemo: boolean;
}

// 4. activity_categories
export interface ActivityCategory {
  id: string;
  code: string;
  name: string;
  workerCategory: WorkerCategory;
  description: string;
  isActive: boolean;
  createdAt: string;
  isDemo: boolean;
}

// 5. activity_logs
export interface ActivityLog {
  id: string;
  employeeId: string;
  employeeName: string;
  workerCategory: WorkerCategory;
  locationId: string;
  locationName: string;
  picId?: string;
  kapustuId?: string;
  date: string; // YYYY-MM-DD (Asia/Jakarta)
  categoryId: string;
  categoryName: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  crossesMidnight: boolean;
  durationMinutes: number;
  description: string; // Keterangan / uraian pekerjaan
  workResult: string; // Hasil pekerjaan
  photoIds: string[];
  status: ActivityStatus;
  isLocked: boolean;
  lastValidationId?: string;
  validatorName?: string;
  validatedAt?: string;
  picNotes?: string;
  taskComplianceScore?: number; // 0-100 from PIC / Kapustu
  qualityScore?: number; // 0-100 from PIC / Kapustu
  correctionCount: number;
  lastCorrectionReason?: string;
  submittedAt?: string;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
}

// 6. activity_photos
export interface ActivityPhoto {
  id: string;
  activityLogId: string;
  employeeId: string;
  fileName: string;
  mimeType: string;
  dataUrl: string; // Base64 compressed JPEG or static /images/... asset for demo
  sizeBytes: number;
  originalSizeBytes?: number;
  uploadedAt: string;
  isDemo: boolean;
}

// 7. validations
export interface ValidationRecord {
  id: string;
  activityLogId: string;
  employeeId: string;
  validatorId: string;
  validatorName: string;
  decision: ValidationDecision;
  notes: string;
  taskComplianceScore: number; // 0-100
  qualityScore: number; // 0-100
  validatedAt: string;
  isDemo: boolean;
}

// 8. performance_scores
export interface PerformanceScore {
  id: string;
  employeeId: string;
  employeeName: string;
  workerCategory: WorkerCategory;
  locationId: string;
  periodType: 'daily' | 'weekly' | 'monthly';
  periodKey: string; // YYYY-MM-DD, YYYY-Wxx, or YYYY-MM
  completenessScore: number;
  complianceScore: number;
  timelinessScore: number;
  qualityScore: number;
  disciplineScore: number;
  finalScore: number;
  predicate: PerformancePredicate;
  validatedLogCount: number;
  scheduledWorkDays: number;
  reportedWorkDays: number;
  exemptDays: number; // holiday + leave + permit + off_day
  calculatedAt: string;
  isDemo: boolean;
}

// 8b. employee_evaluations (Penilaian Resmi Kapustu / PIC / Admin)
export interface EmployeeEvaluation {
  id: string;
  employeeId: string;
  employeeName: string;
  workerCategory: WorkerCategory;
  locationId: string;
  locationName: string;
  periodMonth: string; // YYYY-MM
  evaluationDate: string; // YYYY-MM-DD
  evaluatorId: string;
  evaluatorName: string;
  evaluatorRole: 'admin' | 'pic' | 'kapustu';
  disiplinKehadiran: number; // 0-100 (>=75 Baik, <75 Buruk)
  disiplinStatus: EvaluationCategoryStatus;
  tanggungJawabPenyelesaian: number; // 0-100 (>=75 Baik, <75 Buruk)
  tanggungJawabStatus: EvaluationCategoryStatus;
  kepatuhanKewajibanLarangan: number; // 0-100 (>=75 Baik, <75 Buruk)
  kepatuhanStatus: EvaluationCategoryStatus;
  averageScore: number;
  overallStatus: EvaluationCategoryStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
}

// 9. work_schedules
export interface WorkSchedule {
  id: string;
  employeeId: string;
  date: string; // YYYY-MM-DD
  status: ScheduleStatus;
  shiftStart?: string; // HH:mm
  shiftEnd?: string; // HH:mm
  note?: string;
  updatedBy: string;
  updatedAt: string;
  isDemo: boolean;
}

// 10. monthly_reports
export interface MonthlyReportRecord {
  id: string;
  periodMonth: string; // YYYY-MM
  reportType: string;
  title: string;
  employeeId?: string;
  locationId?: string;
  generatedBy: string;
  generatedByName: string;
  generatedAt: string;
  totalActivities: number;
  approvedActivities: number;
  totalDurationMinutes: number;
  averageScore: number;
  isDemo: boolean;
}

// 11. audit_logs
export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action:
    | 'LOGIN'
    | 'LOGOUT'
    | 'CREATE'
    | 'UPDATE'
    | 'DELETE'
    | 'SUBMIT'
    | 'VALIDATE'
    | 'EVALUATE'
    | 'CORRECTION'
    | 'SETTINGS_UPDATE'
    | 'SHEETS_SYNC'
    | 'REPORT_EXPORT'
    | 'BACKUP_EXPORT'
    | 'BACKUP_RESTORE';
  collection: string;
  targetId: string;
  summary: string;
  details?: string;
  timestamp: string; // Asia/Jakarta ISO with +07:00
  isDemo: boolean;
}

// 12. app_settings
export interface ScoringWeights {
  completeness: number; // default 20
  compliance: number; // default 30
  timeliness: number; // default 20
  quality: number; // default 20
  discipline: number; // default 10
}

export interface SpreadsheetConfig {
  enabled: boolean;
  spreadsheetUrl: string;
  spreadsheetId: string;
  webAppUrl: string;
  apiKey: string;
  autoSync: boolean;
  lastSyncAt?: string;
  lastSyncStatus?: 'idle' | 'success' | 'error';
  lastSyncMessage?: string;
}

export interface AppSettings {
  id: string;
  institutionName: string;
  institutionSubheader: string;
  institutionAddress: string;
  institutionContact: string;
  headOfPuskesmasName: string;
  headOfPuskesmasNip: string;
  headOfAdminName: string;
  headOfAdminNip: string;
  logoJayaRaya?: string; // Data URL or image URL for left letterhead logo (Jaya Raya)
  logoKesehatan?: string; // Data URL or image URL for right letterhead logo (Kesehatan)
  weights: ScoringWeights;
  spreadsheetConfig?: SpreadsheetConfig;
  updatedAt: string;
  isDemo: boolean;
}

export interface DatasetStore {
  mode: DatasetMode;
  version: number;
  users: UserAccount[];
  employees: Employee[];
  locations: LocationItem[];
  activity_categories: ActivityCategory[];
  activity_logs: ActivityLog[];
  activity_photos: ActivityPhoto[];
  validations: ValidationRecord[];
  performance_scores: PerformanceScore[];
  employee_evaluations?: EmployeeEvaluation[];
  work_schedules: WorkSchedule[];
  monthly_reports: MonthlyReportRecord[];
  audit_logs: AuditLog[];
  app_settings: AppSettings;
}

export interface AuthSession {
  userId: string;
  username: string;
  role: UserRole;
  fullName: string;
  employeeId?: string;
  mode: DatasetMode;
  loginAt: string;
}
