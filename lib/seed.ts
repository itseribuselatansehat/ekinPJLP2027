import {
  ActivityCategory,
  ActivityLog,
  ActivityPhoto,
  AppSettings,
  AuditLog,
  DatasetMode,
  DatasetStore,
  Employee,
  EmployeeEvaluation,
  LocationItem,
  UserAccount,
  ValidationRecord,
  WorkSchedule,
} from './types';
import {
  DEFAULT_SCORING_WEIGHTS,
  computeEmployeePerformance,
  getEvaluationCategoryStatus,
  getMonthDateRange,
} from './scoring';
import { DEFAULT_SPREADSHEET_CONFIG } from './sheets';
import {
  getJakartaCurrentMonth,
  getJakartaNowISO,
  getJakartaTodayDate,
  shiftDateString,
} from './time';

/**
 * Deterministic password hashing helper (synchronous fallback + SHA-256 async in db.ts).
 * Uses a salted deterministic hash format so seeded accounts work immediately across any browser context.
 */
export function hashPasswordSync(raw: string): string {
  const salted = `sijagabersih_pkss_v1::${raw}`;
  let h1 = 0xdeadbeef ^ salted.length;
  let h2 = 0x41c6ce57 ^ salted.length;
  for (let i = 0; i < salted.length; i++) {
    const ch = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `v1_${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)}`;
}

export const KEAMANAN_MASTER_LIST: Array<{ code: string; name: string; description: string }> = [
  { code: 'KMN-01', name: 'Penjagaan pintu masuk kantor', description: 'Menjaga akses masuk utama dan memastikan keamanan lingkungan kerja.' },
  { code: 'KMN-02', name: 'Pemeriksaan tamu dan pengunjung', description: 'Mencatat identitas tamu, keperluan kunjungan, dan memberikan kartu tamu.' },
  { code: 'KMN-03', name: 'Pengawasan keluar masuk kendaraan', description: 'Memantau lalu lintas kendaraan operasional dan pengunjung di area puskesmas.' },
  { code: 'KMN-04', name: 'Patroli lingkungan kantor', description: 'Keliling area gedung dan halaman secara berkala untuk mendeteksi potensi gangguan.' },
  { code: 'KMN-05', name: 'Pengawasan ruang dan fasilitas', description: 'Memastikan seluruh ruangan terkunci aman di luar jam pelayanan serta lampu/AC terkendali.' },
  { code: 'KMN-06', name: 'Pengawasan aset kantor', description: 'Menjaga keamanan barang inventaris, alat medis, dan perangkat operasional instansi.' },
  { code: 'KMN-07', name: 'Pengaturan parkir kendaraan', description: 'Menata ketertiban parkir sepeda, motor, dan kendaraan dinas agar tidak menghalangi akses.' },
  { code: 'KMN-08', name: 'Monitoring keamanan gedung', description: 'Memantau CCTV, penerangan luar gedung, panel listrik, dan akses darurat.' },
  { code: 'KMN-09', name: 'Pengamanan kegiatan kantor', description: 'Mengawal ketertiban acara pelayanan khusus, vaksinasi, apel, atau rapat dinas.' },
  { code: 'KMN-10', name: 'Pencatatan kejadian atau insiden', description: 'Mendokumentasikan setiap insiden keamanan dan melaporkan segera kepada PIC.' },
  { code: 'KMN-11', name: 'Serah terima tugas jaga', description: 'Melaksanakan serah terima inventaris pos jaga dan informasi kondisi antar shift.' },
  { code: 'KMN-12', name: 'Pelaporan kondisi keamanan', description: 'Menyusun laporan situasi keamanan harian kepada koordinator atau PIC.' },
  { code: 'KMN-13', name: 'Pemeriksaan area lingkungan', description: 'Pengecekan batas pagar, area belakang gedung, dermaga akses, dan genset.' },
  { code: 'KMN-14', name: 'Aktivitas lainnya', description: 'Tugas pengamanan insidental lainnya sesuai arahan pimpinan atau PIC.' },
];

export const KEBERSIHAN_MASTER_LIST: Array<{ code: string; name: string; description: string }> = [
  { code: 'KBR-01', name: 'Menyapu lantai', description: 'Membersihkan debu dan kotoran kering pada lantai ruangan dan koridor.' },
  { code: 'KBR-02', name: 'Mengepel lantai', description: 'Mengepel lantai menggunakan cairan disinfektan standar fasilitas kesehatan.' },
  { code: 'KBR-03', name: 'Membersihkan ruang pelayanan', description: 'Mensterilkan meja periksa, poli umum, KIA, gigi, dan ruang tindakan.' },
  { code: 'KBR-04', name: 'Membersihkan ruang kantor', description: 'Merapikan dan membersihkan ruang administrasi, tata usaha, dan ruang rapat.' },
  { code: 'KBR-05', name: 'Membersihkan ruang tunggu', description: 'Menata kursi tunggu pasien, mengelap sandaran, dan menjaga kenyamanan pengunjung.' },
  { code: 'KBR-06', name: 'Membersihkan toilet', description: 'Menyikat lantai/kloset, mengisi sabun cuci tangan, dan memastikan tidak berbau.' },
  { code: 'KBR-07', name: 'Membersihkan kaca dan jendela', description: 'Mengelap kaca pintu utama, jendela poli, dan partisi loket pendaftaran.' },
  { code: 'KBR-08', name: 'Membersihkan halaman', description: 'Menyapu daun gugur, sampah plastik, dan merapikan area halaman depan serta belakang.' },
  { code: 'KBR-09', name: 'Membersihkan area parkir', description: 'Menjaga kebersihan area parkir kendaraan dinas dan pengunjung.' },
  { code: 'KBR-10', name: 'Membersihkan saluran air', description: 'Mengangkat endapan dan sampah dari selokan/drainase agar aliran air lancar.' },
  { code: 'KBR-11', name: 'Membersihkan tempat sampah', description: 'Mencuci tempat sampah, mengganti kantong plastik medis/non-medis secara berkala.' },
  { code: 'KBR-12', name: 'Mengumpulkan dan memilah sampah', description: 'Memisahkan sampah organik, anorganik, serta memastikan jalur limbah aman.' },
  { code: 'KBR-13', name: 'Merapikan taman', description: 'Menyiram tanaman, memangkas rumput/ranting kering, dan merawat pot bunga.' },
  { code: 'KBR-14', name: 'Membersihkan fasilitas umum', description: 'Membersihkan mushola, wastafel umum, selasar, dan area cuci tangan.' },
  { code: 'KBR-15', name: 'Pemeriksaan kebersihan lingkungan', description: 'Inspeksi menyeluruh kondisi kebersihan sebelum dan sesudah jam pelayanan.' },
  { code: 'KBR-16', name: 'Aktivitas lainnya', description: 'Tugas kebersihan insidental lainnya sesuai arahan pimpinan atau PIC.' },
];

export function buildBaseLocations(isDemo: boolean, nowISO: string): LocationItem[] {
  return [
    {
      id: 'loc_pkss_induk',
      code: 'PKSS-01',
      name: 'Puskesmas Kepulauan Seribu Selatan',
      address: 'Pulau Tidung, Kec. Kepulauan Seribu Selatan, Kab. Adm. Kepulauan Seribu',
      islandArea: 'Pulau Tidung (Induk)',
      isActive: true,
      createdAt: nowISO,
      isDemo,
    },
    {
      id: 'loc_pustu_lancang',
      code: 'PST-02',
      name: 'Pustu Pulau Lancang',
      address: 'Pulau Lancang, Kel. Pulau Pari, Kec. Kepulauan Seribu Selatan',
      islandArea: 'Pulau Lancang',
      isActive: true,
      createdAt: nowISO,
      isDemo,
    },
    {
      id: 'loc_pustu_pari',
      code: 'PST-03',
      name: 'Pustu Pulau Pari',
      address: 'Pulau Pari, Kec. Kepulauan Seribu Selatan, Kab. Adm. Kepulauan Seribu',
      islandArea: 'Pulau Pari',
      isActive: true,
      createdAt: nowISO,
      isDemo,
    },
    {
      id: 'loc_pustu_untung_jawa',
      code: 'PST-04',
      name: 'Pustu Pulau Untung Jawa',
      address: 'Pulau Untung Jawa, Kec. Kepulauan Seribu Selatan, Kab. Adm. Kepulauan Seribu',
      islandArea: 'Pulau Untung Jawa',
      isActive: true,
      createdAt: nowISO,
      isDemo,
    },
  ];
}

export function buildBaseCategories(isDemo: boolean, nowISO: string): ActivityCategory[] {
  const keamanan: ActivityCategory[] = KEAMANAN_MASTER_LIST.map((item, idx) => ({
    id: `cat_kmn_${String(idx + 1).padStart(2, '0')}`,
    code: item.code,
    name: item.name,
    workerCategory: 'keamanan',
    description: item.description,
    isActive: true,
    createdAt: nowISO,
    isDemo,
  }));

  const kebersihan: ActivityCategory[] = KEBERSIHAN_MASTER_LIST.map((item, idx) => ({
    id: `cat_kbr_${String(idx + 1).padStart(2, '0')}`,
    code: item.code,
    name: item.name,
    workerCategory: 'kebersihan',
    description: item.description,
    isActive: true,
    createdAt: nowISO,
    isDemo,
  }));

  return [...keamanan, ...kebersihan];
}

export function buildDefaultSettings(isDemo: boolean, nowISO: string): AppSettings {
  return {
    id: 'default',
    institutionName: 'PEMERINTAH PROVINSI DAERAH KHUSUS IBUKOTA JAKARTA',
    institutionSubheader: 'DINAS KESEHATAN — PUSKESMAS KEPULAUAN SERIBU SELATAN',
    institutionAddress:
      'Jl. Pendidikan Pulau Tidung, Kec. Kepulauan Seribu Selatan, Kab. Adm. Kepulauan Seribu 14520',
    institutionContact: 'Email: pkss.dinkes@jakarta.go.id · Telp: (021) 2949-0118',
    headOfPuskesmasName: 'dr. H. Rahmat Hidayat, M.K.M.',
    headOfPuskesmasNip: '197804122006041008',
    headOfAdminName: 'Hj. Siti Rahmawati, S.K.M.',
    headOfAdminNip: '198209152009022004',
    weights: { ...DEFAULT_SCORING_WEIGHTS },
    spreadsheetConfig: { ...DEFAULT_SPREADSHEET_CONFIG },
    updatedAt: nowISO,
    isDemo,
  };
}

/**
 * Operational Dataset: strictly clean, zero demo logs/employees, ready for real daily operation.
 */
export function createOperationalSeed(): DatasetStore {
  const nowISO = getJakartaNowISO();
  const locations = buildBaseLocations(false, nowISO);
  const categories = buildBaseCategories(false, nowISO);
  const settings = buildDefaultSettings(false, nowISO);

  const adminUser: UserAccount = {
    id: 'usr_op_admin',
    username: 'admin.op',
    passwordHash: hashPasswordSync('Admin#2026'),
    role: 'admin',
    fullName: 'Administrator Kepegawaian PKSS',
    employeeId: 'emp_op_admin',
    isActive: true,
    createdAt: nowISO,
    updatedAt: nowISO,
    isDemo: false,
  };

  const adminEmp: Employee = {
    id: 'emp_op_admin',
    employeeCode: 'ASN-ADM-001',
    internalIdNumber: '198209152009022004',
    fullName: 'Administrator Kepegawaian PKSS',
    category: 'manajemen',
    position: 'Pengelola Kepegawaian PJLP',
    locationId: 'loc_pkss_induk',
    userId: 'usr_op_admin',
    isActive: true,
    createdAt: nowISO,
    updatedAt: nowISO,
    isDemo: false,
  };

  const initialAudit: AuditLog = {
    id: 'aud_op_init',
    actorId: 'usr_op_admin',
    actorName: adminUser.fullName,
    actorRole: 'admin',
    action: 'CREATE',
    collection: 'app_settings',
    targetId: 'default',
    summary: 'Inisialisasi database operasional Puskesmas Kepulauan Seribu Selatan',
    timestamp: nowISO,
    isDemo: false,
  };

  return {
    mode: 'operational',
    version: 1,
    users: [adminUser],
    employees: [adminEmp],
    locations,
    activity_categories: categories,
    activity_logs: [],
    activity_photos: [],
    validations: [],
    performance_scores: [],
    employee_evaluations: [],
    work_schedules: [],
    monthly_reports: [],
    audit_logs: [initialAudit],
    app_settings: settings,
  };
}

/**
 * Demo Dataset: isolated completely from Operational data (`isDemo: true`),
 * richly populated so every workflow (Petugas -> PIC -> Penilaian -> Laporan SPJ) can be tested immediately.
 */
export function createDemoSeed(): DatasetStore {
  const nowISO = getJakartaNowISO();
  const today = getJakartaTodayDate();
  const currentMonth = getJakartaCurrentMonth();
  const locations = buildBaseLocations(true, nowISO);
  const categories = buildBaseCategories(true, nowISO);
  const settings = buildDefaultSettings(true, nowISO);

  const users: UserAccount[] = [
    {
      id: 'usr_demo_admin',
      username: 'admin',
      passwordHash: hashPasswordSync('admin123'),
      role: 'admin',
      fullName: 'Hj. Siti Rahmawati, S.K.M.',
      employeeId: 'emp_demo_admin',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'usr_demo_pic1',
      username: 'pic.induk',
      passwordHash: hashPasswordSync('pic123'),
      role: 'pic',
      fullName: 'Budi Santoso, S.Kep.',
      employeeId: 'emp_demo_pic1',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'usr_demo_pic2',
      username: 'pic.pulau',
      passwordHash: hashPasswordSync('pic123'),
      role: 'pic',
      fullName: 'Dwi Lestari, A.Md.Kes.',
      employeeId: 'emp_demo_pic2',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'usr_demo_kapustu1',
      username: 'kapustu.lancang',
      passwordHash: hashPasswordSync('kapustu123'),
      role: 'kapustu',
      fullName: 'Ns. Ratna Sari, S.Kep.',
      employeeId: 'emp_demo_kapustu1',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'usr_demo_kapustu2',
      username: 'kapustu.pari',
      passwordHash: hashPasswordSync('kapustu123'),
      role: 'kapustu',
      fullName: 'drg. Hendro Wibowo',
      employeeId: 'emp_demo_kapustu2',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'usr_demo_kmn1',
      username: 'jaga.ahmad',
      passwordHash: hashPasswordSync('pjlp123'),
      role: 'petugas',
      fullName: 'Ahmad Fauzi',
      employeeId: 'emp_demo_kmn1',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'usr_demo_kmn2',
      username: 'jaga.hendra',
      passwordHash: hashPasswordSync('pjlp123'),
      role: 'petugas',
      fullName: 'Hendra Wijaya',
      employeeId: 'emp_demo_kmn2',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'usr_demo_kmn3',
      username: 'jaga.rizky',
      passwordHash: hashPasswordSync('pjlp123'),
      role: 'petugas',
      fullName: 'Rizky Pratama',
      employeeId: 'emp_demo_kmn3',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'usr_demo_kbr1',
      username: 'bersih.sri',
      passwordHash: hashPasswordSync('pjlp123'),
      role: 'petugas',
      fullName: 'Sri Wahyuni',
      employeeId: 'emp_demo_kbr1',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'usr_demo_kbr2',
      username: 'bersih.agus',
      passwordHash: hashPasswordSync('pjlp123'),
      role: 'petugas',
      fullName: 'Agus Salim',
      employeeId: 'emp_demo_kbr2',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'usr_demo_kbr3',
      username: 'bersih.nina',
      passwordHash: hashPasswordSync('pjlp123'),
      role: 'petugas',
      fullName: 'Nina Kartika',
      employeeId: 'emp_demo_kbr3',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
  ];

  const employees: Employee[] = [
    {
      id: 'emp_demo_admin',
      employeeCode: 'ASN-ADM-001',
      internalIdNumber: '198209152009022004',
      fullName: 'Hj. Siti Rahmawati, S.K.M.',
      category: 'manajemen',
      position: 'Kepala Sub Bagian Tata Usaha & Kepegawaian',
      locationId: 'loc_pkss_induk',
      userId: 'usr_demo_admin',
      phone: '0812-8801-1101',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'emp_demo_pic1',
      employeeCode: 'PIC-PKSS-01',
      internalIdNumber: '198603212011011005',
      fullName: 'Budi Santoso, S.Kep.',
      category: 'manajemen',
      position: 'PIC Koordinator PJLP Induk & Pulau Lancang',
      locationId: 'loc_pkss_induk',
      userId: 'usr_demo_pic1',
      phone: '0812-8801-1102',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'emp_demo_pic2',
      employeeCode: 'PIC-PKSS-02',
      internalIdNumber: '199007142015032009',
      fullName: 'Dwi Lestari, A.Md.Kes.',
      category: 'manajemen',
      position: 'PIC Koordinator PJLP Pulau Pari & Untung Jawa',
      locationId: 'loc_pustu_pari',
      userId: 'usr_demo_pic2',
      phone: '0812-8801-1103',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'emp_demo_kapustu1',
      employeeCode: 'KAP-PST-01',
      internalIdNumber: '198805192014032002',
      fullName: 'Ns. Ratna Sari, S.Kep.',
      category: 'manajemen',
      position: 'Kepala Pustu Pembantu Pulau Lancang',
      locationId: 'loc_pustu_lancang',
      userId: 'usr_demo_kapustu1',
      phone: '0812-8801-1104',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'emp_demo_kapustu2',
      employeeCode: 'KAP-PST-02',
      internalIdNumber: '198411022010011007',
      fullName: 'drg. Hendro Wibowo',
      category: 'manajemen',
      position: 'Kepala Pustu Pembantu Pulau Pari',
      locationId: 'loc_pustu_pari',
      userId: 'usr_demo_kapustu2',
      phone: '0812-8801-1105',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'emp_demo_kmn1',
      employeeCode: 'PJLP-KMN-001',
      internalIdNumber: '3101021405920001',
      fullName: 'Ahmad Fauzi',
      category: 'keamanan',
      position: 'PJLP Petugas Keamanan (PAM)',
      locationId: 'loc_pkss_induk',
      picId: 'emp_demo_pic1',
      userId: 'usr_demo_kmn1',
      phone: '0856-9100-2201',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'emp_demo_kmn2',
      employeeCode: 'PJLP-KMN-002',
      internalIdNumber: '3101022808940002',
      fullName: 'Hendra Wijaya',
      category: 'keamanan',
      position: 'PJLP Petugas Keamanan (PAM)',
      locationId: 'loc_pustu_pari',
      picId: 'emp_demo_pic2',
      kapustuId: 'emp_demo_kapustu2',
      userId: 'usr_demo_kmn2',
      phone: '0856-9100-2202',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'emp_demo_kmn3',
      employeeCode: 'PJLP-KMN-003',
      internalIdNumber: '3101021111950003',
      fullName: 'Rizky Pratama',
      category: 'keamanan',
      position: 'PJLP Petugas Keamanan (PAM)',
      locationId: 'loc_pustu_lancang',
      picId: 'emp_demo_pic1',
      kapustuId: 'emp_demo_kapustu1',
      userId: 'usr_demo_kmn3',
      phone: '0856-9100-2203',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'emp_demo_kbr1',
      employeeCode: 'PJLP-KBR-001',
      internalIdNumber: '3101024503910004',
      fullName: 'Sri Wahyuni',
      category: 'kebersihan',
      position: 'PJLP Petugas Kebersihan (CS)',
      locationId: 'loc_pkss_induk',
      picId: 'emp_demo_pic1',
      userId: 'usr_demo_kbr1',
      phone: '0857-9100-3301',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'emp_demo_kbr2',
      employeeCode: 'PJLP-KBR-002',
      internalIdNumber: '3101021909900005',
      fullName: 'Agus Salim',
      category: 'kebersihan',
      position: 'PJLP Petugas Kebersihan (CS)',
      locationId: 'loc_pustu_untung_jawa',
      picId: 'emp_demo_pic2',
      userId: 'usr_demo_kbr2',
      phone: '0857-9100-3302',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'emp_demo_kbr3',
      employeeCode: 'PJLP-KBR-003',
      internalIdNumber: '3101025206930006',
      fullName: 'Nina Kartika',
      category: 'kebersihan',
      position: 'PJLP Petugas Kebersihan (CS)',
      locationId: 'loc_pustu_lancang',
      picId: 'emp_demo_pic1',
      kapustuId: 'emp_demo_kapustu1',
      userId: 'usr_demo_kbr3',
      phone: '0857-9100-3303',
      isActive: true,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    },
  ];

  const locMap = new Map(locations.map((l) => [l.id, l.name]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  // Build dynamic dates inside current month up to today so charts & monthly reports look great
  const d0 = today;
  const d1 = shiftDateString(today, -1);
  const d2 = shiftDateString(today, -2);
  const d3 = shiftDateString(today, -3);
  const d4 = shiftDateString(today, -4);
  const d5 = shiftDateString(today, -5);

  const activity_photos: ActivityPhoto[] = [];
  const validations: ValidationRecord[] = [];
  const activity_logs: ActivityLog[] = [];

  let logSeq = 1;
  function addDemoLog(cfg: {
    empId: string;
    date: string;
    catId: string;
    startTime: string;
    endTime: string;
    crossesMidnight?: boolean;
    durationMinutes: number;
    description: string;
    workResult: string;
    status: ActivityLog['status'];
    withPhoto?: boolean;
    validatorId?: string;
    validatorName?: string;
    picNotes?: string;
    compliance?: number;
    quality?: number;
  }) {
    const emp = employees.find((e) => e.id === cfg.empId)!;
    const id = `act_demo_${String(logSeq++).padStart(3, '0')}`;
    const photoIds: string[] = [];

    if (cfg.withPhoto) {
      const photoId = `pho_${id}`;
      photoIds.push(photoId);
      activity_photos.push({
        id: photoId,
        activityLogId: id,
        employeeId: emp.id,
        fileName:
          emp.category === 'keamanan'
            ? `bukti_keamanan_${cfg.date}.jpg`
            : `bukti_kebersihan_${cfg.date}.jpg`,
        mimeType: 'image/jpeg',
        dataUrl:
          emp.category === 'keamanan'
            ? '/images/demo-security.jpg'
            : '/images/demo-cleaning.jpg',
        sizeBytes: 148200,
        uploadedAt: `${cfg.date}T${cfg.endTime}:00+07:00`,
        isDemo: true,
      });
    }

    const isValidated =
      cfg.status === 'approved' || cfg.status === 'rejected' || cfg.status === 'needs_revision';
    let lastValidationId: string | undefined;

    if (isValidated && cfg.validatorId && cfg.validatorName) {
      lastValidationId = `val_${id}`;
      validations.push({
        id: lastValidationId,
        activityLogId: id,
        employeeId: emp.id,
        validatorId: cfg.validatorId,
        validatorName: cfg.validatorName,
        decision: cfg.status as 'approved' | 'rejected' | 'needs_revision',
        notes: cfg.picNotes || 'Pelaksanaan tugas sesuai standar operasional.',
        taskComplianceScore: cfg.compliance ?? 90,
        qualityScore: cfg.quality ?? 88,
        validatedAt: `${cfg.date}T16:30:00+07:00`,
        isDemo: true,
      });
    }

    activity_logs.push({
      id,
      employeeId: emp.id,
      employeeName: emp.fullName,
      workerCategory: emp.category === 'kebersihan' ? 'kebersihan' : 'keamanan',
      locationId: emp.locationId,
      locationName: locMap.get(emp.locationId) || '',
      picId: emp.picId,
      kapustuId: emp.kapustuId,
      date: cfg.date,
      categoryId: cfg.catId,
      categoryName: catMap.get(cfg.catId) || '',
      startTime: cfg.startTime,
      endTime: cfg.endTime,
      crossesMidnight: Boolean(cfg.crossesMidnight),
      durationMinutes: cfg.durationMinutes,
      description: cfg.description,
      workResult: cfg.workResult,
      photoIds,
      status: cfg.status,
      isLocked: cfg.status === 'approved',
      lastValidationId,
      validatorName: isValidated ? cfg.validatorName : undefined,
      validatedAt: isValidated ? `${cfg.date}T16:30:00+07:00` : undefined,
      picNotes: isValidated ? cfg.picNotes : undefined,
      taskComplianceScore: isValidated ? cfg.compliance : undefined,
      qualityScore: isValidated ? cfg.quality : undefined,
      correctionCount: 0,
      submittedAt: cfg.status === 'draft' ? undefined : `${cfg.date}T${cfg.endTime}:00+07:00`,
      createdAt: `${cfg.date}T${cfg.startTime}:00+07:00`,
      updatedAt: `${cfg.date}T${cfg.endTime}:00+07:00`,
      isDemo: true,
    });
  }

  // --- Ahmad Fauzi (Keamanan, PKSS Induk, PIC Budi Santoso) ---
  addDemoLog({
    empId: 'emp_demo_kmn1',
    date: d0,
    catId: 'cat_kmn_01',
    startTime: '07:00',
    endTime: '11:00',
    durationMinutes: 240,
    description: 'Penjagaan pintu masuk utama Puskesmas Kepulauan Seribu Selatan dan pengaturan alur pendaftaran pasien pagi.',
    workResult: 'Seluruh tamu tercatat rapi pada buku tamu, akses IGD lancar dan aman terkendali.',
    status: 'pending_validation',
    withPhoto: true,
  });
  addDemoLog({
    empId: 'emp_demo_kmn1',
    date: d0,
    catId: 'cat_kmn_04',
    startTime: '11:30',
    endTime: '13:30',
    durationMinutes: 120,
    description: 'Patroli lingkungan gedung utama, ruang genset, pagar sisi dermaga, dan area penyimpanan oksigen.',
    workResult: 'Area lingkungan aman, kunci gudang tertutup rapat, tidak ada potensi gangguan.',
    status: 'draft',
    withPhoto: true,
  });
  addDemoLog({
    empId: 'emp_demo_kmn1',
    date: d1,
    catId: 'cat_kmn_08',
    startTime: '22:00',
    endTime: '06:00',
    crossesMidnight: true,
    durationMinutes: 480,
    description: 'Shift jaga malam monitoring keamanan gedung, CCTV, panel listrik, dan pengecekan pintu seluruh poli.',
    workResult: 'Kondisi malam hari kondusif, serah terima shift pagi pukul 06.00 WIB berjalan lengkap.',
    status: 'approved',
    withPhoto: true,
    validatorId: 'emp_demo_pic1',
    validatorName: 'Budi Santoso, S.Kep.',
    picNotes: 'Laporan jaga malam lengkap beserta pengecekan CCTV dan log serah terima.',
    compliance: 95,
    quality: 94,
  });
  addDemoLog({
    empId: 'emp_demo_kmn1',
    date: d2,
    catId: 'cat_kmn_02',
    startTime: '07:30',
    endTime: '12:00',
    durationMinutes: 270,
    description: 'Pemeriksaan tamu dinas, pengunjung layanan KIA dan laboratorium, serta penertiban parkir sepeda motor.',
    workResult: 'Tamu terdata 38 orang, area parkir tertib tanpa menghalangi jalur ambulans.',
    status: 'approved',
    withPhoto: true,
    validatorId: 'emp_demo_pic1',
    validatorName: 'Budi Santoso, S.Kep.',
    picNotes: 'Pelayanan ramah dan tertib administrasi pos jaga.',
    compliance: 92,
    quality: 90,
  });
  addDemoLog({
    empId: 'emp_demo_kmn1',
    date: d3,
    catId: 'cat_kmn_06',
    startTime: '08:00',
    endTime: '15:00',
    durationMinutes: 420,
    description: 'Pengawasan aset kantor selama pengiriman logistik obat dan peralatan medis dari dermaga ke gudang farmasi.',
    workResult: 'Seluruh 14 koli logistik masuk gudang farmasi dalam kondisi aman dan utuh.',
    status: 'approved',
    withPhoto: true,
    validatorId: 'emp_demo_pic1',
    validatorName: 'Budi Santoso, S.Kep.',
    picNotes: 'Sangat baik dalam pengawalan aset logistik.',
    compliance: 96,
    quality: 92,
  });

  // --- Sri Wahyuni (Kebersihan, PKSS Induk, PIC Budi Santoso) ---
  addDemoLog({
    empId: 'emp_demo_kbr1',
    date: d0,
    catId: 'cat_kbr_03',
    startTime: '06:30',
    endTime: '09:30',
    durationMinutes: 180,
    description: 'Membersihkan dan disinfeksi ruang pelayanan Poli Umum, Poli Gigi, KIA, serta ruang tunggu pasien sebelum jam buka.',
    workResult: 'Seluruh ruang pelayanan bersih, harum, dan siap menerima pasien pukul 07.30 WIB.',
    status: 'pending_validation',
    withPhoto: true,
  });
  addDemoLog({
    empId: 'emp_demo_kbr1',
    date: d0,
    catId: 'cat_kbr_06',
    startTime: '10:00',
    endTime: '12:00',
    durationMinutes: 120,
    description: 'Pembersihan menyeluruh 4 unit toilet pasien dan pegawai, pengisian ulang sabun cair dan tisu.',
    workResult: 'Toilet kering, bebas bau, perlengkapan sanitasi terisi penuh.',
    status: 'pending_validation',
    withPhoto: true,
  });
  addDemoLog({
    empId: 'emp_demo_kbr1',
    date: d1,
    catId: 'cat_kbr_02',
    startTime: '06:30',
    endTime: '10:30',
    durationMinutes: 240,
    description: 'Menyapu dan mengepel lantai seluruh koridor lantai 1 dan lantai 2 dengan larutan antiseptik.',
    workResult: 'Lantai bersih mengilap, tanda lantai basah dipasang dengan benar.',
    status: 'approved',
    withPhoto: true,
    validatorId: 'emp_demo_pic1',
    validatorName: 'Budi Santoso, S.Kep.',
    picNotes: 'Hasil kebersihan koridor sangat rapi dan sesuai SOP PPI.',
    compliance: 94,
    quality: 96,
  });
  addDemoLog({
    empId: 'emp_demo_kbr1',
    date: d2,
    catId: 'cat_kbr_12',
    startTime: '13:00',
    endTime: '15:30',
    durationMinutes: 150,
    description: 'Mengumpulkan dan memilah sampah domestik organik/anorganik di seluruh ruangan serta mengganti kantong sampah.',
    workResult: 'Sampah terpilah bersih dan diangkut ke TPS sementara tanpa ceceran.',
    status: 'needs_revision',
    withPhoto: false,
    validatorId: 'emp_demo_pic1',
    validatorName: 'Budi Santoso, S.Kep.',
    picNotes: 'Mohon lengkapi dokumentasi foto pemilahan tempat sampah serta rincikan volume kantong yang diganti.',
    compliance: 80,
    quality: 78,
  });
  addDemoLog({
    empId: 'emp_demo_kbr1',
    date: d4,
    catId: 'cat_kbr_05',
    startTime: '07:00',
    endTime: '11:30',
    durationMinutes: 270,
    description: 'Membersihkan ruang tunggu utama, mengelap kaca loket pendaftaran, dan menata brosur informasi kesehatan.',
    workResult: 'Ruang tunggu nyaman dan bebas debu.',
    status: 'approved',
    withPhoto: true,
    validatorId: 'emp_demo_pic1',
    validatorName: 'Budi Santoso, S.Kep.',
    picNotes: 'Pelaksanaan tugas baik dan konsisten.',
    compliance: 90,
    quality: 92,
  });

  // --- Rizky Pratama (Keamanan, Pustu Pulau Lancang, PIC Budi Santoso) ---
  addDemoLog({
    empId: 'emp_demo_kmn3',
    date: d1,
    catId: 'cat_kmn_01',
    startTime: '07:00',
    endTime: '14:00',
    durationMinutes: 420,
    description: 'Penjagaan pintu masuk dan pengawasan fasilitas Pustu Pulau Lancang selama jam pelayanan.',
    workResult: 'Situasi pelayanan aman dan tertib.',
    status: 'approved',
    withPhoto: true,
    validatorId: 'emp_demo_pic1',
    validatorName: 'Budi Santoso, S.Kep.',
    picNotes: 'Disiplin dan lengkap.',
    compliance: 88,
    quality: 86,
  });
  addDemoLog({
    empId: 'emp_demo_kmn3',
    date: d3,
    catId: 'cat_kmn_13',
    startTime: '14:00',
    endTime: '17:00',
    durationMinutes: 180,
    description: 'Pemeriksaan area pagar belakang dan ruang pompa air Pustu Pulau Lancang.',
    workResult: 'Pagar aman, pompa air bekerja normal.',
    status: 'rejected',
    withPhoto: false,
    validatorId: 'emp_demo_pic1',
    validatorName: 'Budi Santoso, S.Kep.',
    picNotes: 'Waktu laporan tidak sesuai jadwal shift pagi dan tidak melampirkan bukti foto inspeksi.',
    compliance: 55,
    quality: 50,
  });

  // --- Nina Kartika (Kebersihan, Pustu Pulau Lancang, PIC Budi Santoso) ---
  addDemoLog({
    empId: 'emp_demo_kbr3',
    date: d0,
    catId: 'cat_kbr_08',
    startTime: '07:00',
    endTime: '10:30',
    durationMinutes: 210,
    description: 'Membersihkan halaman depan, menyapu dedaunan, dan membersihkan saluran air sekitar Pustu Pulau Lancang.',
    workResult: 'Halaman bersih, saluran drainase bebas sumbatan.',
    status: 'pending_validation',
    withPhoto: true,
  });
  addDemoLog({
    empId: 'emp_demo_kbr3',
    date: d2,
    catId: 'cat_kbr_01',
    startTime: '06:45',
    endTime: '11:45',
    durationMinutes: 300,
    description: 'Menyapu dan mengepel ruang periksa, ruang obat, dan toilet Pustu Pulau Lancang.',
    workResult: 'Seluruh ruangan bersih dan higienis.',
    status: 'approved',
    withPhoto: true,
    validatorId: 'emp_demo_pic1',
    validatorName: 'Budi Santoso, S.Kep.',
    picNotes: 'Sangat bersih dan rapi.',
    compliance: 91,
    quality: 93,
  });

  // --- Hendra Wijaya (Keamanan, Pustu Pulau Pari, PIC Dwi Lestari) ---
  addDemoLog({
    empId: 'emp_demo_kmn2',
    date: d0,
    catId: 'cat_kmn_09',
    startTime: '08:00',
    endTime: '12:30',
    durationMinutes: 270,
    description: 'Pengamanan kegiatan posyandu terpadu dan pemeriksaan kesehatan warga di Pustu Pulau Pari.',
    workResult: 'Kegiatan berjalan lancar, antrean warga tertib dan terkendali.',
    status: 'pending_validation',
    withPhoto: true,
  });
  addDemoLog({
    empId: 'emp_demo_kmn2',
    date: d1,
    catId: 'cat_kmn_04',
    startTime: '07:00',
    endTime: '13:00',
    durationMinutes: 360,
    description: 'Patroli lingkungan Pustu Pulau Pari, pengecekan kunci gudang obat dan penerangan luar.',
    workResult: 'Tidak ditemukan kendala keamanan, seluruh lampu menyala normal.',
    status: 'approved',
    withPhoto: true,
    validatorId: 'emp_demo_pic2',
    validatorName: 'Dwi Lestari, A.Md.Kes.',
    picNotes: 'Patroli rutin dilaksanakan sangat baik.',
    compliance: 90,
    quality: 89,
  });
  addDemoLog({
    empId: 'emp_demo_kmn2',
    date: d4,
    catId: 'cat_kmn_11',
    startTime: '07:00',
    endTime: '14:00',
    durationMinutes: 420,
    description: 'Serah terima tugas jaga dan penjagaan pintu gerbang Pustu Pulau Pari.',
    workResult: 'Buku mutasi jaga lengkap, area kantor aman.',
    status: 'approved',
    withPhoto: true,
    validatorId: 'emp_demo_pic2',
    validatorName: 'Dwi Lestari, A.Md.Kes.',
    picNotes: 'Sesuai prosedur.',
    compliance: 87,
    quality: 88,
  });

  // --- Agus Salim (Kebersihan, Pustu Pulau Untung Jawa, PIC Dwi Lestari) ---
  addDemoLog({
    empId: 'emp_demo_kbr2',
    date: d1,
    catId: 'cat_kbr_13',
    startTime: '07:00',
    endTime: '11:00',
    durationMinutes: 240,
    description: 'Merapikan taman depan, membersihkan area parkir, dan menyapu koridor Pustu Pulau Untung Jawa.',
    workResult: 'Taman rapi, tanaman disiram, sampah daun dibersihkan tuntas.',
    status: 'approved',
    withPhoto: true,
    validatorId: 'emp_demo_pic2',
    validatorName: 'Dwi Lestari, A.Md.Kes.',
    picNotes: 'Taman tampak asri dan bersih.',
    compliance: 89,
    quality: 91,
  });
  addDemoLog({
    empId: 'emp_demo_kbr2',
    date: d3,
    catId: 'cat_kbr_07',
    startTime: '07:30',
    endTime: '11:30',
    durationMinutes: 240,
    description: 'Membersihkan kaca jendela ruang poli, pintu masuk utama, dan fasilitas wastafel pengunjung.',
    workResult: 'Kaca jernih tanpa bercak, wastafel bersih berfungsi baik.',
    status: 'approved',
    withPhoto: true,
    validatorId: 'emp_demo_pic2',
    validatorName: 'Dwi Lestari, A.Md.Kes.',
    picNotes: 'Kerja teliti dan hasil memuaskan.',
    compliance: 86,
    quality: 88,
  });

  // Work schedules showing Holiday / Leave / Permit / Off-day exemptions so they are NOT penalized
  const work_schedules: WorkSchedule[] = [
    {
      id: 'sch_demo_01',
      employeeId: 'emp_demo_kmn1',
      date: d4,
      status: 'off_day',
      note: 'Lepas piket pasca shift jaga malam',
      updatedBy: 'Hj. Siti Rahmawati, S.K.M.',
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'sch_demo_02',
      employeeId: 'emp_demo_kbr2',
      date: d2,
      status: 'permit',
      note: 'Izin keperluan keluarga (surat izin disetujui PIC)',
      updatedBy: 'Hj. Siti Rahmawati, S.K.M.',
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'sch_demo_03',
      employeeId: 'emp_demo_kbr3',
      date: d3,
      status: 'leave',
      note: 'Cuti tahunan terjadwal',
      updatedBy: 'Hj. Siti Rahmawati, S.K.M.',
      updatedAt: nowISO,
      isDemo: true,
    },
    {
      id: 'sch_demo_04',
      employeeId: 'emp_demo_kmn3',
      date: d5,
      status: 'holiday',
      note: 'Hari libur nasional / tidak terjadwal',
      updatedBy: 'Hj. Siti Rahmawati, S.K.M.',
      updatedAt: nowISO,
      isDemo: true,
    },
  ];

  // Compute initial monthly performance scores
  const { startDate, endDate } = getMonthDateRange(currentMonth);
  const pjlpEmployees = employees.filter(
    (e) => e.category === 'keamanan' || e.category === 'kebersihan'
  );
  const performance_scores = pjlpEmployees.map((emp) =>
    computeEmployeePerformance({
      employee: emp,
      logs: activity_logs,
      schedules: work_schedules,
      weights: settings.weights,
      periodType: 'monthly',
      periodKey: currentMonth,
      startDate,
      endDate,
    })
  );

  const buildEval = (cfg: {
    id: string;
    empId: string;
    evaluatorId: string;
    evaluatorName: string;
    evaluatorRole: 'admin' | 'pic' | 'kapustu';
    disiplin: number;
    tanggungJawab: number;
    kepatuhan: number;
    notes: string;
  }): EmployeeEvaluation => {
    const emp = employees.find((e) => e.id === cfg.empId)!;
    const avg = Math.round(((cfg.disiplin + cfg.tanggungJawab + cfg.kepatuhan) / 3) * 10) / 10;
    return {
      id: cfg.id,
      employeeId: emp.id,
      employeeName: emp.fullName,
      workerCategory: emp.category === 'kebersihan' ? 'kebersihan' : 'keamanan',
      locationId: emp.locationId,
      locationName: locMap.get(emp.locationId) || '-',
      periodMonth: currentMonth,
      evaluationDate: d0,
      evaluatorId: cfg.evaluatorId,
      evaluatorName: cfg.evaluatorName,
      evaluatorRole: cfg.evaluatorRole,
      disiplinKehadiran: cfg.disiplin,
      disiplinStatus: getEvaluationCategoryStatus(cfg.disiplin),
      tanggungJawabPenyelesaian: cfg.tanggungJawab,
      tanggungJawabStatus: getEvaluationCategoryStatus(cfg.tanggungJawab),
      kepatuhanKewajibanLarangan: cfg.kepatuhan,
      kepatuhanStatus: getEvaluationCategoryStatus(cfg.kepatuhan),
      averageScore: avg,
      overallStatus: getEvaluationCategoryStatus(avg),
      notes: cfg.notes,
      createdAt: nowISO,
      updatedAt: nowISO,
      isDemo: true,
    };
  };

  const employee_evaluations: EmployeeEvaluation[] = [
    buildEval({
      id: 'eval_demo_01',
      empId: 'emp_demo_kmn1',
      evaluatorId: 'emp_demo_pic1',
      evaluatorName: 'Budi Santoso, S.Kep.',
      evaluatorRole: 'pic',
      disiplin: 92,
      tanggungJawab: 90,
      kepatuhan: 94,
      notes: 'Hadir tepat waktu setiap pergantian shift, bertanggung jawab menjaga aset dan tata tertib gedung induk.',
    }),
    buildEval({
      id: 'eval_demo_02',
      empId: 'emp_demo_kbr3',
      evaluatorId: 'emp_demo_kapustu1',
      evaluatorName: 'Ns. Ratna Sari, S.Kep.',
      evaluatorRole: 'kapustu',
      disiplin: 88,
      tanggungJawab: 91,
      kepatuhan: 89,
      notes: 'Kebersihan poli dan halaman Pustu Pulau Lancang terjaga sangat baik sebelum jam pelayanan.',
    }),
    buildEval({
      id: 'eval_demo_03',
      empId: 'emp_demo_kmn2',
      evaluatorId: 'emp_demo_kapustu2',
      evaluatorName: 'drg. Hendro Wibowo',
      evaluatorRole: 'kapustu',
      disiplin: 86,
      tanggungJawab: 85,
      kepatuhan: 88,
      notes: 'Aktif mendukung pengamanan kegiatan posyandu dan patroli rutin Pustu Pulau Pari.',
    }),
    buildEval({
      id: 'eval_demo_04',
      empId: 'emp_demo_kmn3',
      evaluatorId: 'emp_demo_kapustu1',
      evaluatorName: 'Ns. Ratna Sari, S.Kep.',
      evaluatorRole: 'kapustu',
      disiplin: 72,
      tanggungJawab: 78,
      kepatuhan: 70,
      notes: 'Perlu pembinaan kedisiplinan jam apel dan kepatuhan pelaporan foto dokumentasi tepat waktu.',
    }),
  ];

  const audit_logs: AuditLog[] = [
    {
      id: 'aud_demo_01',
      actorId: 'usr_demo_admin',
      actorName: 'Hj. Siti Rahmawati, S.K.M.',
      actorRole: 'admin',
      action: 'CREATE',
      collection: 'app_settings',
      targetId: 'default',
      summary: 'Inisialisasi dataset demonstrasi SIKENDI PJLP (terpisah dari data operasional)',
      timestamp: nowISO,
      isDemo: true,
    },
    {
      id: 'aud_demo_02',
      actorId: 'usr_demo_pic1',
      actorName: 'Budi Santoso, S.Kep.',
      actorRole: 'pic',
      action: 'VALIDATE',
      collection: 'activity_logs',
      targetId: 'act_demo_003',
      summary: 'Menyetujui jurnal shift malam Ahmad Fauzi (Kesesuaian: 95, Kualitas: 94)',
      timestamp: `${d1}T16:30:00+07:00`,
      isDemo: true,
    },
    {
      id: 'aud_demo_03',
      actorId: 'usr_demo_kapustu1',
      actorName: 'Ns. Ratna Sari, S.Kep.',
      actorRole: 'kapustu',
      action: 'EVALUATE',
      collection: 'employee_evaluations',
      targetId: 'eval_demo_02',
      summary: 'Penilaian resmi Kapustu untuk Nina Kartika: Disiplin 88 (Baik), Tanggung Jawab 91 (Baik), Kepatuhan 89 (Baik)',
      timestamp: `${d1}T17:00:00+07:00`,
      isDemo: true,
    },
  ];

  return {
    mode: 'demo',
    version: 2,
    users,
    employees,
    locations,
    activity_categories: categories,
    activity_logs,
    activity_photos,
    validations,
    performance_scores,
    employee_evaluations,
    work_schedules,
    monthly_reports: [],
    audit_logs,
    app_settings: settings,
  };
}

export function createSeedForMode(mode: DatasetMode): DatasetStore {
  return mode === 'demo' ? createDemoSeed() : createOperationalSeed();
}
