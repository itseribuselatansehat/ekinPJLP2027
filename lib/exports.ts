import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  ActivityLog,
  AppSettings,
  Employee,
  EmployeeEvaluation,
  LocationItem,
  PerformanceScore,
} from './types';
import {
  formatDuration,
  formatIndonesianDate,
  formatIndonesianMonth,
  getJakartaTodayDate,
} from './time';

export const STATUS_LABELS_ID: Record<ActivityLog['status'], string> = {
  draft: 'Draft',
  submitted: 'Terkirim',
  pending_validation: 'Menunggu Validasi',
  approved: 'Disetujui',
  rejected: 'Ditolak',
  needs_revision: 'Perlu Perbaikan',
};

export function exportActivitiesToExcel(params: {
  fileName: string;
  sheetTitle: string;
  logs: ActivityLog[];
  scores?: PerformanceScore[];
  evaluations?: EmployeeEvaluation[];
  locations: LocationItem[];
  employees: Employee[];
  periodLabel: string;
}) {
  const { fileName, sheetTitle, logs, scores, evaluations, locations, periodLabel } = params;
  const wb = XLSX.utils.book_new();

  // Sheet 1: Daftar Aktivitas
  const rows = logs.map((l, idx) => ({
    No: idx + 1,
    'ID Aktivitas': l.id,
    Tanggal: l.date,
    'Nama Petugas': l.employeeName,
    'Jenis Petugas': l.workerCategory === 'keamanan' ? 'Keamanan' : 'Kebersihan',
    'Lokasi Penempatan': l.locationName,
    'Jenis Aktivitas': l.categoryName,
    'Jam Mulai': l.startTime,
    'Jam Selesai': l.crossesMidnight ? `${l.endTime} (+1h)` : l.endTime,
    'Durasi (Menit)': l.durationMinutes,
    'Durasi (Format)': formatDuration(l.durationMinutes),
    'Uraian Pekerjaan': l.description,
    'Hasil Pekerjaan': l.workResult,
    'Status Validasi': STATUS_LABELS_ID[l.status],
    Validator: l.validatorName || '-',
    'Nilai Kesesuaian': l.taskComplianceScore ?? '-',
    'Nilai Kualitas': l.qualityScore ?? '-',
    'Catatan PIC': l.picNotes || '-',
  }));

  const wsLogs = XLSX.utils.json_to_sheet(
    rows.length > 0
      ? rows
      : [{ Keterangan: `Tidak ada data aktivitas pada periode ${periodLabel}` }]
  );
  XLSX.utils.book_append_sheet(wb, wsLogs, sheetTitle.slice(0, 31));

  // Sheet 2: Rekap Penilaian Kinerja (if provided)
  if (scores && scores.length > 0) {
    const locMap = new Map(locations.map((l) => [l.id, l.name]));
    const scoreRows = scores.map((s, idx) => ({
      No: idx + 1,
      'Nama Petugas': s.employeeName,
      Kategori: s.workerCategory === 'keamanan' ? 'Keamanan' : 'Kebersihan',
      Lokasi: locMap.get(s.locationId) || '-',
      Periode: s.periodKey,
      'Aktivitas Disetujui': s.validatedLogCount,
      'Hari Kerja Terjadwal': s.scheduledWorkDays,
      'Hari Dilaporkan': s.reportedWorkDays,
      'Hari Libur/Cuti/Izin': s.exemptDays,
      'Kelengkapan (20%)': s.completenessScore,
      'Kesesuaian (30%)': s.complianceScore,
      'Ketepatan Waktu (20%)': s.timelinessScore,
      'Kualitas (20%)': s.qualityScore,
      'Kedisiplinan (10%)': s.disciplineScore,
      'Nilai Akhir': s.finalScore,
      Predikat: s.predicate,
    }));
    const wsScores = XLSX.utils.json_to_sheet(scoreRows);
    XLSX.utils.book_append_sheet(wb, wsScores, 'Penilaian Kinerja');
  }

  // Sheet 3: Penilaian Resmi Kapustu / PIC (3 Kriteria: Disiplin, Tanggung Jawab, Kepatuhan)
  if (evaluations && evaluations.length > 0) {
    const evalRows = evaluations.map((ev, idx) => ({
      No: idx + 1,
      Periode: ev.periodMonth,
      'Tanggal Penilaian': ev.evaluationDate,
      'Nama Pegawai': ev.employeeName,
      Kategori: ev.workerCategory === 'keamanan' ? 'Keamanan' : 'Kebersihan',
      Lokasi: ev.locationName,
      Penilai: `${ev.evaluatorName} (${ev.evaluatorRole.toUpperCase()})`,
      'Disiplin Kehadiran (Nilai)': ev.disiplinKehadiran,
      'Disiplin Kehadiran (Kategori)': ev.disiplinStatus,
      'Tanggung Jawab Penyelesaian (Nilai)': ev.tanggungJawabPenyelesaian,
      'Tanggung Jawab (Kategori)': ev.tanggungJawabStatus,
      'Kepatuhan Kewajiban & Larangan (Nilai)': ev.kepatuhanKewajibanLarangan,
      'Kepatuhan (Kategori)': ev.kepatuhanStatus,
      'Rata-Rata': ev.averageScore,
      'Hasil Akhir (>=75 Baik / <75 Buruk)': ev.overallStatus,
      'Catatan Penilai': ev.notes || '-',
    }));
    const wsEval = XLSX.utils.json_to_sheet(evalRows);
    XLSX.utils.book_append_sheet(wb, wsEval, 'Form Penilaian Pegawai');
  }

  XLSX.writeFile(wb, `${fileName}.xlsx`);
}

/**
 * Generates official PDF report with Puskesmas Kepulauan Seribu Selatan letterhead,
 * tabular activity log / evaluation data, and SPJ signature blocks.
 */
export function generateOfficialPDF(params: {
  action: 'download' | 'print';
  fileName: string;
  reportTitle: string;
  periodLabel: string;
  settings: AppSettings;
  logs: ActivityLog[];
  scores?: PerformanceScore[];
  subjectEmployee?: Employee;
  picName?: string;
  locationName?: string;
  isSpjOfficial?: boolean;
}) {
  const {
    action,
    fileName,
    reportTitle,
    periodLabel,
    settings,
    logs,
    scores,
    subjectEmployee,
    picName,
    locationName,
    isSpjOfficial,
  } = params;

  const doc = new jsPDF({
    orientation: isSpjOfficial ? 'portrait' : 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 14;

  // Kop Instansi Resmi
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 30, 61);
  doc.text(settings.institutionName, pageWidth / 2, y, { align: 'center' });
  y += 5;

  doc.setFontSize(12);
  doc.text(settings.institutionSubheader, pageWidth / 2, y, { align: 'center' });
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(settings.institutionAddress, pageWidth / 2, y, { align: 'center' });
  y += 4;
  doc.text(settings.institutionContact, pageWidth / 2, y, { align: 'center' });
  y += 3;

  // Double institutional divider line
  doc.setDrawColor(15, 30, 61);
  doc.setLineWidth(0.8);
  doc.line(14, y, pageWidth - 14, y);
  doc.setLineWidth(0.25);
  doc.line(14, y + 1.1, pageWidth - 14, y + 1.1);
  y += 8;

  // Report Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(reportTitle.toUpperCase(), pageWidth / 2, y, { align: 'center' });
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(`Periode: ${periodLabel}`, pageWidth / 2, y, { align: 'center' });
  y += 4;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 118, 110);
  doc.text(
    'SIKENDI PJLP – Puskesmas Kepulauan Seribu Selatan  |  "Satu Aktivitas, Satu Catatan, Satu Bukti Kinerja."',
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 5;

  // Metadata identity block for SPJ / Individual Report
  if (subjectEmployee) {
    doc.setFontSize(8.5);
    const metaLeft = [
      `Nama Petugas     : ${subjectEmployee.fullName}`,
      `ID Pegawai       : ${subjectEmployee.employeeCode} (${subjectEmployee.internalIdNumber})`,
      `Jenis Pekerjaan  : PJLP ${subjectEmployee.category === 'keamanan' ? 'Petugas Keamanan' : 'Petugas Kebersihan'}`,
    ];
    const metaRight = [
      `Jabatan          : ${subjectEmployee.position}`,
      `Lokasi Tugas     : ${locationName || '-'}`,
      `PIC / Koordinator: ${picName || '-'}`,
    ];
    metaLeft.forEach((line, i) => doc.text(line, 14, y + i * 4.5));
    metaRight.forEach((line, i) => doc.text(line, pageWidth / 2 + 4, y + i * 4.5));
    y += 16;
  }

  // Activity Table
  const totalMinutes = logs.reduce((acc, l) => acc + l.durationMinutes, 0);
  const approvedCount = logs.filter((l) => l.status === 'approved').length;

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [15, 30, 61],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    head: [
      subjectEmployee
        ? ['No', 'Tanggal', 'Aktivitas & Uraian', 'Waktu', 'Durasi', 'Status Validasi', 'Catatan PIC']
        : ['No', 'Tanggal', 'Petugas', 'Kategori', 'Lokasi', 'Aktivitas', 'Waktu', 'Durasi', 'Status'],
    ],
    body:
      logs.length > 0
        ? logs.map((l, idx) =>
            subjectEmployee
              ? [
                  String(idx + 1),
                  l.date,
                  `${l.categoryName}\n${l.description}`,
                  `${l.startTime}–${l.endTime}${l.crossesMidnight ? ' (+1h)' : ''}`,
                  formatDuration(l.durationMinutes),
                  STATUS_LABELS_ID[l.status],
                  l.picNotes || '-',
                ]
              : [
                  String(idx + 1),
                  l.date,
                  l.employeeName,
                  l.workerCategory === 'keamanan' ? 'Keamanan' : 'Kebersihan',
                  l.locationName,
                  l.categoryName,
                  `${l.startTime}–${l.endTime}`,
                  formatDuration(l.durationMinutes),
                  STATUS_LABELS_ID[l.status],
                ]
          )
        : [
            subjectEmployee
              ? ['-', '-', 'Belum ada catatan aktivitas pada periode ini', '-', '-', '-', '-']
              : ['-', '-', 'Belum ada catatan aktivitas pada periode ini', '-', '-', '-', '-', '-', '-'],
          ],
  });

  const docWithTable = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  let finalY = (docWithTable.lastAutoTable?.finalY || y + 20) + 6;

  // Recap box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 30, 61);
  doc.text('Rekapitulasi Aktivitas:', 14, finalY);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);
  doc.text(
    `Total Aktivitas: ${logs.length} kegiatan   |   Disetujui/Tervalidasi: ${approvedCount} kegiatan   |   Total Durasi Kerja: ${formatDuration(totalMinutes)}`,
    14,
    finalY + 5
  );
  finalY += 11;

  // Performance Score summary table if provided
  if (scores && scores.length > 0) {
    if (finalY > doc.internal.pageSize.getHeight() - 60) {
      doc.addPage();
      finalY = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 30, 61);
    doc.text('Rekapitulasi Penilaian Kinerja (Berdasarkan Aktivitas Tervalidasi PIC):', 14, finalY);

    autoTable(doc, {
      startY: finalY + 3,
      margin: { left: 14, right: 14 },
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [13, 148, 136], textColor: [255, 255, 255] },
      head: [
        [
          'Nama Petugas',
          'Kategori',
          'Tervalidasi',
          'Kelengkapan',
          'Kesesuaian',
          'Ketepatan',
          'Kualitas',
          'Disiplin',
          'Nilai Akhir',
          'Predikat',
        ],
      ],
      body: scores.map((s) => [
        s.employeeName,
        s.workerCategory === 'keamanan' ? 'Keamanan' : 'Kebersihan',
        String(s.validatedLogCount),
        String(s.completenessScore),
        String(s.complianceScore),
        String(s.timelinessScore),
        String(s.qualityScore),
        String(s.disciplineScore),
        String(s.finalScore),
        s.predicate,
      ]),
    });

    finalY = (docWithTable.lastAutoTable?.finalY || finalY + 24) + 10;
  }

  // Signature block (Petugas, PIC, Pengesahan Pimpinan)
  const pageHeight = doc.internal.pageSize.getHeight();
  if (finalY > pageHeight - 48) {
    doc.addPage();
    finalY = 20;
  }

  const todayIndo = formatIndonesianDate(getJakartaTodayDate());
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Kepulauan Seribu Selatan, ${todayIndo}`, pageWidth - 14, finalY, { align: 'right' });
  finalY += 6;

  const col1X = 14 + (pageWidth - 28) * 0.16;
  const col2X = pageWidth / 2;
  const col3X = pageWidth - 14 - (pageWidth - 28) * 0.16;

  doc.text(subjectEmployee ? 'Petugas PJLP,' : 'Disusun Oleh,', col1X, finalY, { align: 'center' });
  doc.text('Diperiksa & Divalidasi Oleh,', col2X, finalY, { align: 'center' });
  doc.text('Mengetahui / Mengesahkan,', col3X, finalY, { align: 'center' });

  doc.text(
    subjectEmployee ? subjectEmployee.position : 'Admin Kepegawaian',
    col1X,
    finalY + 4,
    { align: 'center' }
  );
  doc.text('PIC / Koordinator PJLP', col2X, finalY + 4, { align: 'center' });
  doc.text('Kepala Puskesmas Kepulauan Seribu Selatan', col3X, finalY + 4, { align: 'center' });

  const sigY = finalY + 24;
  doc.setFont('helvetica', 'bold');
  doc.text(
    subjectEmployee ? subjectEmployee.fullName : settings.headOfAdminName,
    col1X,
    sigY,
    { align: 'center' }
  );
  doc.text(picName || 'PIC Koordinator PJLP', col2X, sigY, { align: 'center' });
  doc.text(settings.headOfPuskesmasName, col3X, sigY, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(
    subjectEmployee ? `ID: ${subjectEmployee.employeeCode}` : `NIP. ${settings.headOfAdminNip}`,
    col1X,
    sigY + 4,
    { align: 'center' }
  );
  doc.text('Puskesmas Kepulauan Seribu Selatan', col2X, sigY + 4, { align: 'center' });
  doc.text(`NIP. ${settings.headOfPuskesmasNip}`, col3X, sigY + 4, { align: 'center' });

  if (action === 'print') {
    doc.autoPrint();
    const blobUrl = doc.output('bloburl');
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = String(blobUrl);
    document.body.appendChild(iframe);
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        doc.save(`${fileName}.pdf`);
      }
    }, 500);
  } else {
    doc.save(`${fileName}.pdf`);
  }
}

export function formatPeriodLabel(type: string, value: string): string {
  if (type === 'monthly' && /^\d{4}-\d{2}$/.test(value)) {
    return formatIndonesianMonth(value);
  }
  if (type === 'daily' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return formatIndonesianDate(value, true);
  }
  return value;
}
