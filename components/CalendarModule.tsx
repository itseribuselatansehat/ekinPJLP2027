'use client';

import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Edit3,
  Trash2,
  Camera,
  CalendarOff,
  Lock,
  X,
} from 'lucide-react';
import { useApp } from './AppContext';
import { ActivityLog, ActivityStatus, ScheduleStatus } from '@/lib/types';
import { canSupervisorAccessEmployee, deleteActivityLog, upsertWorkSchedule } from '@/lib/db';
import {
  formatDuration,
  formatIndonesianDate,
  formatIndonesianMonth,
  getDaysInMonth,
  getDayOfWeek,
  getJakartaTodayDate,
  getWeekRange,
  INDONESIAN_DAYS_SHORT,
  shiftDateString,
} from '@/lib/time';
import {
  ActivityStatusLabel,
  ScheduleStatusText,
  WorkerCategoryLabel,
} from './StatusText';

interface CalendarModuleProps {
  onOpenNewActivity: (date: string, employeeId?: string) => void;
  onEditActivity: (logId: string) => void;
}

type CalendarViewMode = 'month' | 'week' | 'day';

function getDaySummaryStatus(
  logs: ActivityLog[],
  scheduleStatus?: ScheduleStatus
): { label: string; dotColor: string; cellBg: string } {
  if (scheduleStatus && scheduleStatus !== 'scheduled') {
    const labelMap: Record<Exclude<ScheduleStatus, 'scheduled'>, string> = {
      holiday: 'Libur',
      leave: 'Cuti',
      permit: 'Izin',
      off_day: 'Lepas Piket',
    };
    return {
      label: labelMap[scheduleStatus],
      dotColor: 'text-indigo-700',
      cellBg: 'bg-indigo-50/40',
    };
  }
  if (logs.length === 0) {
    return { label: 'Belum mengisi', dotColor: 'text-slate-400', cellBg: 'bg-white' };
  }
  const statuses = new Set<ActivityStatus>(logs.map((l) => l.status));
  if (statuses.has('rejected')) {
    return { label: 'Ditolak', dotColor: 'text-red-700', cellBg: 'bg-red-50/50' };
  }
  if (statuses.has('needs_revision')) {
    return { label: 'Perlu perbaikan', dotColor: 'text-orange-700', cellBg: 'bg-orange-50/50' };
  }
  if (statuses.has('pending_validation') || statuses.has('submitted')) {
    return { label: 'Menunggu validasi', dotColor: 'text-amber-700', cellBg: 'bg-amber-50/40' };
  }
  if (statuses.has('draft')) {
    return { label: 'Draft', dotColor: 'text-slate-600', cellBg: 'bg-slate-50' };
  }
  return { label: 'Disetujui', dotColor: 'text-[#0F766E]', cellBg: 'bg-[#F0FDFA]/60' };
}

export default function CalendarModule({
  onOpenNewActivity,
  onEditActivity,
}: CalendarModuleProps) {
  const { store, session, updateStore, notify } = useApp();
  const today = getJakartaTodayDate();

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [cursorMonth, setCursorMonth] = useState<string>(today.slice(0, 7)); // YYYY-MM
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [scheduleEditorOpen, setScheduleEditorOpen] = useState<boolean>(false);
  const [scheduleStatusInput, setScheduleStatusInput] = useState<ScheduleStatus>('holiday');
  const [scheduleNoteInput, setScheduleNoteInput] = useState<string>('');

  const selectableEmployees = useMemo(() => {
    if (!store || !session) return [];
    const pjlp = store.employees.filter(
      (e) => e.isActive && (e.category === 'keamanan' || e.category === 'kebersihan')
    );
    if (session.role === 'petugas') {
      return pjlp.filter((e) => e.id === session.employeeId);
    }
    if (session.role === 'pic' || session.role === 'kapustu') {
      return pjlp.filter((e) => canSupervisorAccessEmployee(store, session, e));
    }
    return pjlp;
  }, [store, session]);

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const effectiveEmployeeId =
    session?.role === 'petugas'
      ? session.employeeId || ''
      : selectedEmployeeId || selectableEmployees[0]?.id || '';

  const activeEmployee = useMemo(
    () => selectableEmployees.find((e) => e.id === effectiveEmployeeId) || null,
    [selectableEmployees, effectiveEmployeeId]
  );

  const employeeLogs = useMemo(() => {
    if (!store || !effectiveEmployeeId) return [];
    return store.activity_logs.filter((l) => l.employeeId === effectiveEmployeeId);
  }, [store, effectiveEmployeeId]);

  const employeeSchedules = useMemo(() => {
    if (!store || !effectiveEmployeeId) return new Map<string, ScheduleStatus>();
    const map = new Map<string, ScheduleStatus>();
    for (const s of store.work_schedules) {
      if (s.employeeId === effectiveEmployeeId) {
        map.set(s.date, s.status);
      }
    }
    return map;
  }, [store, effectiveEmployeeId]);

  if (!store || !session) return null;

  const logsByDate = new Map<string, ActivityLog[]>();
  for (const log of employeeLogs) {
    const arr = logsByDate.get(log.date) || [];
    arr.push(log);
    logsByDate.set(log.date, arr);
  }

  const selectedDateLogs = (logsByDate.get(selectedDate) || []).sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  );
  const selectedDateSchedule = store.work_schedules.find(
    (s) => s.employeeId === effectiveEmployeeId && s.date === selectedDate
  );

  // Month grid generation
  const [yearNum, monthNum] = cursorMonth.split('-').map(Number);
  const daysInMonth = getDaysInMonth(yearNum, monthNum);
  const firstDow = getDayOfWeek(`${cursorMonth}-01`); // 0=Sun..6=Sat
  const monthCells: Array<{ date: string | null; dayNumber?: number }> = [];
  for (let i = 0; i < firstDow; i++) monthCells.push({ date: null });
  for (let d = 1; d <= daysInMonth; d++) {
    monthCells.push({
      date: `${cursorMonth}-${String(d).padStart(2, '0')}`,
      dayNumber: d,
    });
  }

  // Week grid generation
  const weekInfo = getWeekRange(selectedDate);
  const weekDates: string[] = Array.from({ length: 7 }, (_, i) =>
    shiftDateString(weekInfo.start, i)
  );

  const navigatePrev = () => {
    if (viewMode === 'month') {
      const prevM = monthNum === 1 ? 12 : monthNum - 1;
      const prevY = monthNum === 1 ? yearNum - 1 : yearNum;
      const nextKey = `${prevY}-${String(prevM).padStart(2, '0')}`;
      setCursorMonth(nextKey);
      setSelectedDate(`${nextKey}-01`);
    } else if (viewMode === 'week') {
      const d = shiftDateString(selectedDate, -7);
      setSelectedDate(d);
      setCursorMonth(d.slice(0, 7));
    } else {
      const d = shiftDateString(selectedDate, -1);
      setSelectedDate(d);
      setCursorMonth(d.slice(0, 7));
    }
  };

  const navigateNext = () => {
    if (viewMode === 'month') {
      const nextM = monthNum === 12 ? 1 : monthNum + 1;
      const nextY = monthNum === 12 ? yearNum + 1 : yearNum;
      const nextKey = `${nextY}-${String(nextM).padStart(2, '0')}`;
      setCursorMonth(nextKey);
      setSelectedDate(`${nextKey}-01`);
    } else if (viewMode === 'week') {
      const d = shiftDateString(selectedDate, 7);
      setSelectedDate(d);
      setCursorMonth(d.slice(0, 7));
    } else {
      const d = shiftDateString(selectedDate, 1);
      setSelectedDate(d);
      setCursorMonth(d.slice(0, 7));
    }
  };

  const handleDeleteLog = async (logId: string) => {
    const res = await deleteActivityLog(store, session, logId);
    if (!res.ok) {
      notify('error', res.error);
      return;
    }
    updateStore(res.store);
    setConfirmDeleteId(null);
    notify('success', 'Catatan aktivitas berhasil dihapus.');
  };

  const handleSaveSchedule = async () => {
    if (!effectiveEmployeeId) return;
    const res = await upsertWorkSchedule(store, session, {
      employeeId: effectiveEmployeeId,
      date: selectedDate,
      status: scheduleStatusInput,
      note: scheduleNoteInput,
    });
    if (!res.ok) {
      notify('error', res.error);
      return;
    }
    updateStore(res.store);
    setScheduleEditorOpen(false);
    setScheduleNoteInput('');
    notify('success', `Status jadwal tanggal ${selectedDate} berhasil diperbarui.`);
  };

  const canCreateForSelected =
    session.role === 'petugas' || (session.role === 'admin' && Boolean(effectiveEmployeeId));

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1E3D] tracking-tight">
            Kalender Catatan Harian
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Klik tanggal untuk melihat atau mengisi jurnal aktivitas harian PJLP
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {session.role !== 'petugas' && selectableEmployees.length > 0 && (
            <select
              value={effectiveEmployeeId}
              onChange={(e) => setSelectedEmployeeId(e.target.value)}
              aria-label="Pilih petugas"
              className="h-10 px-3 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800"
            >
              {selectableEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} ({emp.category === 'keamanan' ? 'Keamanan' : 'Kebersihan'})
                </option>
              ))}
            </select>
          )}

          {canCreateForSelected && (
            <button
              type="button"
              onClick={() => onOpenNewActivity(selectedDate, effectiveEmployeeId)}
              className="h-10 px-4 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Aktivitas</span>
            </button>
          )}
        </div>
      </div>

      {/* Calendar Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={navigatePrev}
            aria-label="Sebelumnya"
            className="w-9 h-9 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedDate(today);
              setCursorMonth(today.slice(0, 7));
            }}
            className="h-9 px-3 text-xs font-semibold text-[#0F1E3D] border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            Hari Ini
          </button>
          <button
            type="button"
            onClick={navigateNext}
            aria-label="Berikutnya"
            className="w-9 h-9 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <h2 className="text-sm sm:text-base font-bold text-[#0F1E3D] ml-2">
            {viewMode === 'month'
              ? formatIndonesianMonth(cursorMonth)
              : viewMode === 'week'
                ? `Minggu ${weekInfo.start} s/d ${weekInfo.end}`
                : formatIndonesianDate(selectedDate, true)}
          </h2>
        </div>

        {/* View Mode Switcher: Bulanan / Mingguan / Harian */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 self-start sm:self-auto">
          {(
            [
              { id: 'month', label: 'Bulanan' },
              { id: 'week', label: 'Mingguan' },
              { id: 'day', label: 'Harian' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === tab.id
                  ? 'bg-white text-[#0F1E3D] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Calendar Canvas + Selected Date Detail Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Calendar Grid */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          {viewMode === 'month' && (
            <>
              <div className="grid grid-cols-7 gap-1 mb-2">
                {INDONESIAN_DAYS_SHORT.map((day) => (
                  <div
                    key={day}
                    className="text-center text-[11px] font-semibold text-slate-500 py-1.5"
                  >
                    {day}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {monthCells.map((cell, idx) => {
                  if (!cell.date) {
                    return <div key={`empty_${idx}`} className="h-20 sm:h-24 rounded-lg bg-slate-50/40" />;
                  }
                  const dayLogs = logsByDate.get(cell.date) || [];
                  const sched = employeeSchedules.get(cell.date);
                  const summary = getDaySummaryStatus(dayLogs, sched);
                  const isSelected = cell.date === selectedDate;
                  const isToday = cell.date === today;

                  return (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => setSelectedDate(cell.date!)}
                      className={`h-20 sm:h-24 p-2 rounded-lg border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[#0D9488] ring-2 ring-[#0D9488]/25 bg-[#F0FDFA]/40'
                          : `border-slate-200 hover:border-slate-300 ${summary.cellBg}`
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          className={`text-xs font-mono font-semibold ${
                            isToday
                              ? 'text-white bg-[#0F1E3D] px-1.5 py-0.5 rounded'
                              : 'text-slate-800'
                          }`}
                        >
                          {cell.dayNumber}
                        </span>
                        {dayLogs.length > 0 && (
                          <span className="text-[10px] font-mono text-slate-500">
                            {dayLogs.length}x
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[10px] sm:text-[11px] font-medium leading-tight truncate w-full ${summary.dotColor}`}
                      >
                        {summary.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {viewMode === 'week' && (
            <div className="space-y-2">
              {weekDates.map((d) => {
                const dayLogs = (logsByDate.get(d) || []).sort((a, b) =>
                  a.startTime.localeCompare(b.startTime)
                );
                const sched = employeeSchedules.get(d);
                const summary = getDaySummaryStatus(dayLogs, sched);
                const isSelected = d === selectedDate;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelectedDate(d)}
                    className={`w-full p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#0D9488] bg-[#F0FDFA]/40'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#0F1E3D]">
                        {formatIndonesianDate(d, true)}
                      </p>
                      <span className={`text-xs font-medium ${summary.dotColor}`}>
                        {summary.label} · {dayLogs.length} aktivitas
                      </span>
                    </div>
                    {dayLogs.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {dayLogs.map((l) => (
                          <div
                            key={l.id}
                            className="text-xs text-slate-600 flex items-center justify-between gap-2"
                          >
                            <span className="truncate">
                              <span className="font-mono text-slate-800">
                                {l.startTime}–{l.endTime}
                              </span>{' '}
                              · {l.categoryName}
                            </span>
                            <ActivityStatusLabel status={l.status} isLocked={l.isLocked} />
                          </div>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {viewMode === 'day' && (
            <div className="space-y-3">
              <div className="pb-3 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-[#0F1E3D]">
                    Timeline Harian — {formatIndonesianDate(selectedDate, true)}
                  </p>
                  <p className="text-xs text-slate-500">
                    {activeEmployee ? activeEmployee.fullName : 'Belum ada petugas dipilih'}
                  </p>
                </div>
                {canCreateForSelected && (
                  <button
                    type="button"
                    onClick={() => onOpenNewActivity(selectedDate, effectiveEmployeeId)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-lg cursor-pointer"
                  >
                    + Tambah
                  </button>
                )}
              </div>
              {selectedDateLogs.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  Belum ada catatan aktivitas pada tanggal ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {selectedDateLogs.map((l) => (
                    <div
                      key={l.id}
                      className="p-3.5 border border-slate-200 rounded-lg flex items-start justify-between gap-3"
                    >
                      <div>
                        <p className="text-xs font-mono font-semibold text-[#0F1E3D]">
                          {l.startTime}–{l.endTime}
                          {l.crossesMidnight ? ' (+1 hari)' : ''} ·{' '}
                          {formatDuration(l.durationMinutes)}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 mt-1">
                          {l.categoryName}
                        </p>
                        <p className="text-xs text-slate-600 mt-1">{l.description}</p>
                      </div>
                      <ActivityStatusLabel status={l.status} isLocked={l.isLocked} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Legend */}
          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
            <span className="font-semibold text-slate-700">Keterangan Status:</span>
            <span className="text-slate-400">Belum mengisi</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-600">Draft</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-700">Menunggu validasi</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#0F766E]">Disetujui</span>
            <span aria-hidden="true">·</span>
            <span className="text-orange-700">Perlu perbaikan</span>
            <span aria-hidden="true">·</span>
            <span className="text-red-700">Ditolak</span>
            <span aria-hidden="true">·</span>
            <span className="text-indigo-700">Libur / Cuti / Izin</span>
          </div>
        </div>

        {/* Selected Date Detail Panel */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <p className="text-xs font-medium text-[#0D9488]">Detail Tanggal Dipilih</p>
              <h3 className="text-base font-bold text-[#0F1E3D] mt-0.5">
                {formatIndonesianDate(selectedDate, true)}
              </h3>
              {activeEmployee && (
                <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
                  <span>{activeEmployee.fullName}</span>
                  <span aria-hidden="true">·</span>
                  <WorkerCategoryLabel category={activeEmployee.category} />
                </div>
              )}
            </div>
            {canCreateForSelected && (
              <button
                type="button"
                onClick={() => onOpenNewActivity(selectedDate, effectiveEmployeeId)}
                className="h-9 px-3 bg-[#0F1E3D] hover:bg-[#172B54] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Aktivitas</span>
              </button>
            )}
          </div>

          {/* Schedule Status Banner + Admin/PIC Schedule Override */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              {selectedDateSchedule ? (
                <div className="space-y-0.5">
                  <ScheduleStatusText status={selectedDateSchedule.status} />
                  {selectedDateSchedule.note && (
                    <p className="text-[11px] text-slate-500">{selectedDateSchedule.note}</p>
                  )}
                </div>
              ) : (
                <span className="text-slate-500">Status Hari: Hari Kerja Normal</span>
              )}
            </div>
            {(session.role === 'admin' || session.role === 'pic' || session.role === 'kapustu') &&
              effectiveEmployeeId && (
              <button
                type="button"
                onClick={() => {
                  setScheduleStatusInput(selectedDateSchedule?.status || 'holiday');
                  setScheduleNoteInput(selectedDateSchedule?.note || '');
                  setScheduleEditorOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] cursor-pointer"
              >
                <CalendarOff className="w-3.5 h-3.5" />
                <span>Atur Libur / Cuti / Izin</span>
              </button>
            )}
          </div>

          {scheduleEditorOpen && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5 text-xs">
              <p className="font-semibold text-[#0F1E3D]">
                Tetapkan Status Jadwal ({selectedDate})
              </p>
              <p className="text-[11px] text-slate-500">
                Hari libur, cuti, izin, dan lepas piket dikecualikan otomatis agar tidak mengurangi
                nilai kedisiplinan.
              </p>
              <select
                value={scheduleStatusInput}
                onChange={(e) => setScheduleStatusInput(e.target.value as ScheduleStatus)}
                className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs"
              >
                <option value="scheduled">Hari Kerja Terjadwal</option>
                <option value="holiday">Hari Libur</option>
                <option value="leave">Cuti</option>
                <option value="permit">Izin</option>
                <option value="off_day">Lepas Piket / Tidak Terjadwal</option>
              </select>
              <input
                type="text"
                value={scheduleNoteInput}
                onChange={(e) => setScheduleNoteInput(e.target.value)}
                placeholder="Keterangan (opsional, misal: Cuti tahunan / Lepas jaga malam)"
                className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setScheduleEditorOpen(false)}
                  className="px-3 py-1.5 text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveSchedule}
                  className="px-3 py-1.5 bg-[#0F1E3D] text-white font-semibold rounded-lg cursor-pointer"
                >
                  Simpan Status Jadwal
                </button>
              </div>
            </div>
          )}

          {/* Activities List for Selected Date */}
          {selectedDateLogs.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-slate-200 rounded-lg">
              <p className="text-xs font-semibold text-slate-700">
                Belum ada jurnal pada {formatIndonesianDate(selectedDate)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Satu hari dapat diisi dengan beberapa aktivitas tanpa benturan waktu.
              </p>
              {canCreateForSelected && (
                <button
                  type="button"
                  onClick={() => onOpenNewActivity(selectedDate, effectiveEmployeeId)}
                  className="mt-3 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-lg cursor-pointer"
                >
                  Isi Jurnal Tanggal Ini
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {selectedDateLogs.map((log) => {
                const photos = store.activity_photos.filter((p) => log.photoIds.includes(p.id));
                const canOfficerEdit =
                  session.role === 'petugas' &&
                  !log.isLocked &&
                  (log.status === 'draft' || log.status === 'needs_revision');
                const canAdminEdit = session.role === 'admin';
                const canDelete =
                  (session.role === 'petugas' &&
                    (log.status === 'draft' || log.status === 'needs_revision')) ||
                  session.role === 'admin';

                return (
                  <article
                    key={log.id}
                    className="p-4 border border-slate-200 rounded-lg space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono font-semibold text-[#0F1E3D]">
                          {log.startTime}–{log.endTime}
                          {log.crossesMidnight ? ' (+1h)' : ''} ·{' '}
                          {formatDuration(log.durationMinutes)}
                        </p>
                        <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                          {log.categoryName}
                        </h4>
                      </div>
                      <ActivityStatusLabel status={log.status} isLocked={log.isLocked} />
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed">{log.description}</p>
                    {log.workResult && (
                      <p className="text-xs text-slate-600">
                        <span className="font-semibold text-slate-800">Hasil:</span>{' '}
                        {log.workResult}
                      </p>
                    )}

                    {log.picNotes && (
                      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700">
                        <span className="font-semibold text-[#0F1E3D]">
                          Catatan PIC ({log.validatorName}):
                        </span>{' '}
                        {log.picNotes}
                      </div>
                    )}

                    {photos.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {photos.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setPreviewPhotoUrl(p.dataUrl)}
                            className="relative group w-20 h-16 rounded-md overflow-hidden border border-slate-200 cursor-pointer"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={p.dataUrl}
                              alt={p.fileName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute inset-0 bg-black/0 group-hover:bg-black/30 flex items-center justify-center transition-colors">
                              <Camera className="w-4 h-4 text-white opacity-0 group-hover:opacity-100" />
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[11px] font-mono text-slate-400">ID: {log.id}</span>
                      <div className="flex items-center gap-3">
                        {canOfficerEdit && (
                          <button
                            type="button"
                            onClick={() => onEditActivity(log.id)}
                            className="inline-flex items-center gap-1 font-semibold text-[#0D9488] hover:text-[#0F766E] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        )}
                        {canAdminEdit && (
                          <button
                            type="button"
                            onClick={() => onEditActivity(log.id)}
                            className="inline-flex items-center gap-1 font-semibold text-[#0F1E3D] hover:underline cursor-pointer"
                          >
                            {log.isLocked ? (
                              <>
                                <Lock className="w-3.5 h-3.5 text-amber-600" />
                                <span>Koreksi Resmi</span>
                              </>
                            ) : (
                              <>
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </>
                            )}
                          </button>
                        )}
                        {canDelete && (
                          <>
                            {confirmDeleteId === log.id ? (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLog(log.id)}
                                  className="font-semibold text-red-700 hover:underline cursor-pointer"
                                >
                                  Ya, Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-slate-500 cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(log.id)}
                                className="inline-flex items-center gap-1 text-red-600 hover:text-red-800 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Photo Lightbox */}
      {previewPhotoUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 flex items-center justify-center p-4"
          onClick={() => setPreviewPhotoUrl(null)}
        >
          <div
            className="relative max-w-3xl w-full bg-white rounded-xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <p className="text-xs font-semibold text-[#0F1E3D]">Foto Dokumentasi Aktivitas</p>
              <button
                type="button"
                onClick={() => setPreviewPhotoUrl(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewPhotoUrl}
              alt="Dokumentasi bukti aktivitas"
              referrerPolicy="no-referrer"
              className="w-full max-h-[75vh] object-contain bg-slate-950"
            />
          </div>
        </div>
      )}
    </div>
  );
}
