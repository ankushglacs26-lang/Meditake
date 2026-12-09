import {
  Bell,
  Calendar,
  Check,
  Clock,
  Pill,
  Plus,
  Shield,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { api } from '../api';
import type { ActivePage, AuthUser, DoseLog, Medicine, PatientContextInfo } from '../types';
import { formatTime12h, getDateKey } from '../utils/format';

interface DashboardPageProps {
  user: AuthUser;
  patientContext: PatientContextInfo;
  medicines: Medicine[];
  history: DoseLog[];
  busyScheduleId: string | null;
  onMarkDose: (scheduleId: string, status: 'Taken' | 'Skipped') => void;
  onNavigate: (page: ActivePage) => void;
  onQuickAddMedicine: () => void;
  onError: (msg: string) => void;
}

interface ScheduledSlot {
  scheduleId: string;
  localTime: string;
  medicine: Medicine;
}

export function DashboardPage({
  user,
  patientContext,
  medicines,
  history,
  busyScheduleId,
  onMarkDose,
  onNavigate,
  onQuickAddMedicine,
  onError,
}: DashboardPageProps) {
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiProviderLabel, setAiProviderLabel] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const todayKey = getDateKey(0);

  // Flatten all schedule slots from schedules collection
  const scheduledSlots: ScheduledSlot[] = medicines
    .flatMap((med) =>
      (med.schedules && med.schedules.length > 0
        ? med.schedules
        : [{ id: med.id, medicineId: med.id, localTime: med.time }]
      ).map((sched) => ({
        scheduleId: sched.id,
        localTime: sched.localTime,
        medicine: med,
      }))
    )
    .sort((a, b) => a.localTime.localeCompare(b.localTime));

  const getTodayRecord = (scheduleId: string) =>
    history.find(
      (item) => item.scheduleId === scheduleId && item.scheduledDate === todayKey
    );

  const totalMedicines = medicines.length;
  const scheduledToday = scheduledSlots.length;
  let takenToday = 0;
  let skippedToday = 0;

  scheduledSlots.forEach((slot) => {
    const rec = getTodayRecord(slot.scheduleId);
    if (rec?.status === 'Taken') takenToday += 1;
    if (rec?.status === 'Skipped') skippedToday += 1;
  });

  const pendingToday = Math.max(0, scheduledToday - takenToday - skippedToday);

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const handleGenerateAiSummary = async () => {
    setAiLoading(true);
    try {
      const res = await api.getAdherenceSummary();
      setAiSummary(res.summary);
      setAiProviderLabel(res.providerLabel);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setAiLoading(false);
    }
  };

  const lowStockEnabled =
    patientContext.patientSettings?.lowStockAlert ?? user.settings.lowStockAlert;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="m-0 text-[26px] font-bold tracking-tight text-[#0f172a]">
            {patientContext.isCaregiverMode
              ? `Caregiver View: ${patientContext.patientName}`
              : `Welcome back, ${user.fullName}!`}
          </h1>
          <p className="mt-1 mb-0 text-sm text-[#64748b]">
            {patientContext.isCaregiverMode
              ? `Viewing authorized prescription schedule (${
                  patientContext.permission === 'view_and_log'
                    ? 'View & Log Doses'
                    : 'View Only'
                }).`
              : 'Here is your daily prescription reminder schedule and adherence overview.'}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-sm font-semibold text-[#334155] shadow-xs">
          <Calendar className="h-[18px] w-[18px]" />
          <span>{todayFormatted}</span>
        </div>
      </div>

      {/* 4 KPI Stat Cards */}
      <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex min-h-[104px] items-center justify-between gap-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
          <div>
            <div className="mb-1.5 text-[13px] font-semibold text-[#64748b]">Total Medicines</div>
            <div className="text-[30px] leading-tight font-bold text-[#0f172a]">
              {totalMedicines}
            </div>
            <div className="mt-1 text-xs text-[#64748b]">Active prescriptions</div>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#e0f2fe] text-[#0284c7]">
            <Pill className="h-6 w-6" />
          </div>
        </div>

        <div className="flex min-h-[104px] items-center justify-between gap-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
          <div>
            <div className="mb-1.5 text-[13px] font-semibold text-[#64748b]">
              Today&apos;s Scheduled Doses
            </div>
            <div className="text-[30px] leading-tight font-bold text-[#0f172a]">
              {scheduledToday}
            </div>
            <div className="mt-1 text-xs text-[#64748b]">Scheduled for today</div>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#ccfbf1] text-[#0d9488]">
            <Clock className="h-6 w-6" />
          </div>
        </div>

        <div className="flex min-h-[104px] items-center justify-between gap-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
          <div>
            <div className="mb-1.5 text-[13px] font-semibold text-[#64748b]">Taken Doses</div>
            <div className="text-[30px] leading-tight font-bold text-[#0f172a]">{takenToday}</div>
            <div className="mt-1 text-xs text-[#64748b]">
              {skippedToday > 0 ? `${skippedToday} skipped today` : 'Completed today'}
            </div>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#d1fae5] text-[#10b981]">
            <Check className="h-6 w-6" />
          </div>
        </div>

        <div className="flex min-h-[104px] items-center justify-between gap-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
          <div>
            <div className="mb-1.5 text-[13px] font-semibold text-[#64748b]">Pending Doses</div>
            <div className="text-[30px] leading-tight font-bold text-[#0f172a]">{pendingToday}</div>
            <div className="mt-1 text-xs text-[#64748b]">
              {pendingToday === 0 ? 'All caught up!' : 'Awaiting action'}
            </div>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#fef3c7] text-[#f59e0b]">
            <Bell className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* AI-Assisted Daily Adherence Summary */}
      <div className="mb-6 rounded-2xl border border-[#bae6fd] bg-[#f0f9ff] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0284c7] text-white">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="m-0 text-sm font-bold text-[#0f172a]">
                AI-Assisted Adherence Summary
              </h2>
              <p className="m-0 text-xs text-[#0369a1]">
                Summarizes recorded doses only (never recommends treatment). Mode:{' '}
                <strong>{aiProviderLabel || 'Labelled Assistive Mock'}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={aiLoading}
            onClick={handleGenerateAiSummary}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0284c7] px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-[#0369a1] disabled:opacity-55"
          >
            <Sparkles className="h-4 w-4" />
            {aiLoading ? 'Summarizing...' : 'Summarize Today'}
          </button>
        </div>

        {aiSummary && (
          <div className="mt-3 rounded-xl border border-[#bae6fd] bg-white px-4 py-3 text-sm leading-relaxed text-[#0f172a]">
            {aiSummary}
          </div>
        )}
      </div>

      {/* Today's Scheduled Medicines Card */}
      <div className="mb-6 rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3.5">
          <h2 className="m-0 flex items-center gap-2 text-lg font-bold text-[#0f172a]">
            <Clock className="h-[18px] w-[18px]" />
            Today Doses — Scheduled Medicines
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('medicines')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
          >
            {patientContext.canEditMedicines ? 'Manage Medicines' : 'View Medicines'}
          </button>
        </div>

        {scheduledSlots.length === 0 ? (
          <div className="px-5 py-10 text-center text-[#64748b]">
            <div className="mb-3 inline-flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#f1f5f9] text-[#0284c7]">
              <Pill className="h-6 w-6" />
            </div>
            <h3 className="m-0 mb-1.5 text-base font-semibold text-[#0f172a]">
              No scheduled medicines for today
            </h3>
            <p className="mx-auto mb-4 max-w-[380px] text-sm">
              {patientContext.canEditMedicines
                ? 'Add your prescribed medicines to start tracking your daily doses and stock.'
                : 'This patient currently has no scheduled prescriptions.'}
            </p>
            {patientContext.canEditMedicines && (
              <button
                type="button"
                onClick={onQuickAddMedicine}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#0284c7] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0369a1]"
              >
                <Plus className="h-4 w-4" />
                Add Medicine
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {scheduledSlots.map((slot) => {
              const { medicine: med, scheduleId, localTime } = slot;
              const rec = getTodayRecord(scheduleId);
              const isTaken = rec?.status === 'Taken';
              const isSkipped = rec?.status === 'Skipped';
              const isLowStock = lowStockEnabled && med.stock <= 5;
              const isBusy = busyScheduleId === scheduleId;

              const rowBg = isTaken
                ? 'bg-[#f0fdf4] border-[#bbf7d0]'
                : isSkipped
                  ? 'bg-[#fffbeb] border-[#fde68a]'
                  : 'bg-white border-[#e2e8f0] hover:border-[#cbd5e1] hover:shadow-xs';

              return (
                <div
                  key={scheduleId}
                  className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border px-5 py-4 transition ${rowBg}`}
                >
                  <div className="flex min-w-[240px] flex-1 items-center gap-4">
                    <div className="inline-flex min-w-[88px] flex-col items-center justify-center rounded-[10px] bg-[#e0f2fe] px-3 py-2 text-center text-sm font-bold text-[#0369a1]">
                      <span>{formatTime12h(localTime)}</span>
                    </div>
                    <div>
                      <h3 className="m-0 mb-1 text-base font-bold text-[#0f172a]">{med.name}</h3>
                      <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-[#64748b]">
                        <span>{med.labelInstructions || med.instructions}</span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${
                            isLowStock
                              ? 'bg-[#fee2e2] text-[#b91c1c]'
                              : 'bg-[#f1f5f9] text-[#334155]'
                          }`}
                        >
                          Stock: {med.stock} left
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {rec ? (
                      <>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold whitespace-nowrap ${
                            isTaken
                              ? 'bg-[#d1fae5] text-[#047857]'
                              : 'bg-[#fef3c7] text-[#b45309]'
                          }`}
                        >
                          {isTaken ? (
                            <Check className="h-4 w-4" />
                          ) : (
                            <SkipForward className="h-4 w-4" />
                          )}
                          {rec.status} ({rec.loggedAt || rec.recordedAt || 'Today'})
                        </span>
                        <button
                          type="button"
                          disabled
                          title="Dose already recorded for today"
                          className="inline-flex cursor-not-allowed items-center rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#334155] opacity-55"
                        >
                          Recorded
                        </button>
                      </>
                    ) : !patientContext.canLogDoses ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f1f5f9] px-3 py-1 text-xs font-semibold text-[#64748b]">
                        <Shield className="h-3.5 w-3.5" />
                        View-Only Caregiver
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onMarkDose(scheduleId, 'Taken')}
                          className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#10b981] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#059669] disabled:cursor-not-allowed disabled:opacity-55"
                        >
                          <Check className="h-4 w-4" />
                          Mark as Taken
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onMarkDose(scheduleId, 'Skipped')}
                          className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#fcd34d] bg-white px-4 py-2 text-sm font-semibold text-[#b45309] transition hover:bg-[#fef3c7] disabled:cursor-not-allowed disabled:opacity-55"
                        >
                          <SkipForward className="h-4 w-4" />
                          Mark as Skipped
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
