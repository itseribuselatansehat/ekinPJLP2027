'use client';

import React from 'react';
import {
  CheckCircle2,
  Clock,
  FileEdit,
  AlertTriangle,
  XCircle,
  Send,
  Shield,
  Sparkles,
  Lock,
  CalendarOff,
} from 'lucide-react';
import { ActivityStatus, PerformancePredicate, ScheduleStatus, WorkerCategory } from '@/lib/types';

export function ActivityStatusLabel({
  status,
  isLocked,
}: {
  status: ActivityStatus;
  isLocked?: boolean;
}) {
  const config: Record<
    ActivityStatus,
    { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
  > = {
    draft: { label: 'Draft', colorClass: 'text-slate-600', Icon: FileEdit },
    submitted: { label: 'Sudah Dikirim', colorClass: 'text-blue-700', Icon: Send },
    pending_validation: { label: 'Menunggu Validasi', colorClass: 'text-amber-700', Icon: Clock },
    approved: { label: 'Disetujui', colorClass: 'text-[#0F766E]', Icon: CheckCircle2 },
    rejected: { label: 'Ditolak', colorClass: 'text-red-700', Icon: XCircle },
    needs_revision: { label: 'Perlu Perbaikan', colorClass: 'text-orange-700', Icon: AlertTriangle },
  };

  const { label, colorClass, Icon } = config[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${colorClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
      {isLocked && <Lock className="w-3 h-3 text-slate-400 shrink-0" aria-label="Terkunci" />}
    </span>
  );
}

export function WorkerCategoryLabel({ category }: { category: WorkerCategory | 'manajemen' }) {
  if (category === 'keamanan') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F1E3D] whitespace-nowrap">
        <Shield className="w-3.5 h-3.5 text-[#0F1E3D] shrink-0" />
        <span>Keamanan</span>
      </span>
    );
  }
  if (category === 'kebersihan') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] whitespace-nowrap">
        <Sparkles className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
        <span>Kebersihan</span>
      </span>
    );
  }
  return <span className="text-xs font-medium text-slate-600 whitespace-nowrap">Manajemen / PIC</span>;
}

export function PredicateText({ predicate }: { predicate: PerformancePredicate }) {
  const colorMap: Record<PerformancePredicate, string> = {
    'Sangat Baik': 'text-[#0F766E] font-semibold',
    Baik: 'text-blue-700 font-semibold',
    Cukup: 'text-amber-700 font-semibold',
    'Perlu Pembinaan': 'text-red-700 font-semibold',
    'Belum Dinilai': 'text-slate-500 font-medium',
  };
  return <span className={`text-xs whitespace-nowrap ${colorMap[predicate]}`}>{predicate}</span>;
}

export function ScheduleStatusText({ status }: { status: ScheduleStatus }) {
  const map: Record<ScheduleStatus, { label: string; cls: string }> = {
    scheduled: { label: 'Hari Kerja Terjadwal', cls: 'text-slate-700' },
    holiday: { label: 'Hari Libur', cls: 'text-indigo-700' },
    leave: { label: 'Cuti', cls: 'text-blue-700' },
    permit: { label: 'Izin', cls: 'text-amber-700' },
    off_day: { label: 'Lepas Piket / Tidak Terjadwal', cls: 'text-slate-600' },
  };
  const item = map[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${item.cls}`}>
      <CalendarOff className="w-3.5 h-3.5 shrink-0" />
      <span>{item.label}</span>
    </span>
  );
}

export function EvaluationStatusLabel({ status }: { status: 'Baik' | 'Buruk' }) {
  if (status === 'Baik') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Baik</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 whitespace-nowrap">
      <XCircle className="w-3.5 h-3.5 shrink-0" />
      <span>Buruk</span>
    </span>
  );
}
