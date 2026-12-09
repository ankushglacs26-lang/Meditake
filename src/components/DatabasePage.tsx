import { Check, Code2, Database, Shield } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { ActivePage, AuthUser, DevOverview, DoseLog, Medicine, TestLogEntry } from '../types';

interface DatabasePageProps {
  user: AuthUser;
  onNavigate: (page: ActivePage) => void;
  onSyncData: (medicines: Medicine[], history: DoseLog[]) => void;
  onFeedback: (type: 'success' | 'error', text: string) => void;
}

const MONGOOSE_SCHEMA_CODE = `// MediTrack MongoDB Collections (server/models.ts)
// 1. medicines(id, user_id, name, label_instructions, stock)
const medicineSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 140 },
  labelInstructions: { type: String, required: true, trim: true, maxlength: 500 },
  stock: { type: Number, required: true, min: 0, max: 9999, default: 0 },
}, { timestamps: true, collection: 'medicines' });

// 2. schedules(id, medicine_id, local_time)
const scheduleSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', required: true, index: true },
  localTime: { type: String, required: true, match: /^([01]\\d|2[0-3]):[0-5]\\d$/ },
}, { timestamps: true, collection: 'schedules' });

// 3. dose_logs(schedule_id, scheduled_date, status, logged_at)
const doseLogSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  scheduleId: { type: Schema.Types.ObjectId, ref: 'Schedule', required: true, index: true },
  medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', required: true },
  medicineName: { type: String, required: true },
  scheduledDate: { type: String, required: true, match: /^\\d{4}-\\d{2}-\\d{2}$/ },
  localTime: { type: String, required: true },
  status: { type: String, enum: ['Taken', 'Skipped'], required: true },
  loggedAt: { type: String, required: true },
}, { timestamps: true, collection: 'dose_logs' });

doseLogSchema.index({ scheduleId: 1, scheduledDate: 1 }, { unique: true });`;

const EXPRESS_API_CODE = `// Atomic Dose Transaction & Stock Reduction (server/routes.ts)
router.post('/doses/record', requireAuth, async (req, res) => {
  const ctx = await resolvePatientContext(req); // Owner or authorized caregiver
  if (!ctx.canLogDoses) return res.status(403).json({ error: 'View-only caregiver.' });

  const schedule = await ScheduleModel.findOne({ _id: scheduleId, userId: ctx.targetUser._id });
  const med = await MedicineModel.findOne({ _id: schedule.medicineId, userId: ctx.targetUser._id });

  // Unique (scheduleId, scheduledDate) index blocks duplicate actions on the same day
  const createdLog = await DoseLogModel.create({
    userId: ctx.targetUser._id, scheduleId: schedule._id, medicineId: med._id,
    medicineName: med.name, scheduledDate: targetDate, localTime: schedule.localTime,
    status, loggedAt: loggedTimeStr,
  });

  if (status === 'Taken') {
    const updated = await MedicineModel.findOneAndUpdate(
      { _id: med._id, userId: ctx.targetUser._id, stock: { $gt: 0 } },
      { $inc: { stock: -1 } },
      { new: true }
    );
    if (!updated) {
      await DoseLogModel.deleteOne({ _id: createdLog._id });
      return res.status(400).json({ error: 'Stock depleted.' });
    }
  }
});`;

export function DatabasePage({
  user,
  onNavigate,
  onSyncData,
  onFeedback,
}: DatabasePageProps) {
  const [overview, setOverview] = useState<DevOverview | null>(null);
  const [testLogs, setTestLogs] = useState<TestLogEntry[]>([]);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (user.role === 'developer') {
      api
        .getDevOverview()
        .then(setOverview)
        .catch(() => {});
    }
  }, [user.role]);

  if (user.role !== 'developer') {
    return (
      <div className="mb-6 rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xs">
        <div className="px-5 py-10 text-center text-[#64748b]">
          <div className="mb-3 inline-flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#fee2e2] text-[#b91c1c]">
            <Shield className="h-6 w-6" />
          </div>
          <h3 className="m-0 mb-1.5 text-base font-semibold text-[#0f172a]">
            403 Unauthorized Access
          </h3>
          <p className="mx-auto mb-4 max-w-[380px] text-sm">
            Developer or Admin credentials are required to view MongoDB backend tools.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="inline-flex cursor-pointer items-center rounded-lg bg-[#0284c7] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0369a1]"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const runTest = async (testNumber: string) => {
    setRunning(true);
    try {
      const res = await api.runDevTest(testNumber);
      setTestLogs((prev) => [...res.logs, ...prev]);
      onSyncData(res.medicines, res.history);
      const updatedOverview = await api.getDevOverview().catch(() => null);
      if (updatedOverview) setOverview(updatedOverview);
      onFeedback(
        'success',
        testNumber === 'ALL'
          ? 'All 6 MongoDB backend verification tests passed.'
          : `${res.logs[0]?.title}: ${res.logs[0]?.detail}`
      );
    } catch (err) {
      onFeedback('error', (err as Error).message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="m-0 text-[26px] font-bold tracking-tight text-[#0f172a]">
            Developer Testing &amp; MongoDB Inspector
          </h1>
          <p className="mt-1 mb-0 text-sm text-[#64748b]">
            Protected Developer Mode: Live MongoDB metrics, Mongoose schemas, Express routes, and 6 backend test scenarios.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
        >
          Back to User Dashboard
        </button>
      </div>

      {overview && (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs">
            <div className="text-xs font-semibold text-[#64748b]">MongoDB Engine Status</div>
            <div className="mt-1 text-base font-bold text-[#047857]">
              {overview.database.connected ? 'Connected' : 'Disconnected'} ({overview.database.mode})
            </div>
            <div className="mt-0.5 text-xs text-[#64748b]">Database: {overview.database.dbName}</div>
          </div>
          <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs">
            <div className="text-xs font-semibold text-[#64748b]">medicines Collection</div>
            <div className="mt-1 text-2xl font-bold text-[#0f172a]">
              {overview.collections.userMedicines}
            </div>
            <div className="mt-0.5 text-xs text-[#64748b]">Active prescriptions</div>
          </div>
          <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs">
            <div className="text-xs font-semibold text-[#64748b]">schedules Collection</div>
            <div className="mt-1 text-2xl font-bold text-[#0f172a]">
              {overview.collections.userSchedules}
            </div>
            <div className="mt-0.5 text-xs text-[#64748b]">Daily dose time slots</div>
          </div>
          <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs">
            <div className="text-xs font-semibold text-[#64748b]">dose_logs &amp; Caregivers</div>
            <div className="mt-1 text-2xl font-bold text-[#0f172a]">
              {overview.collections.userDoseLogs} / {overview.collections.userCaregivers}
            </div>
            <div className="mt-0.5 text-xs text-[#64748b]">Logs / Authorized caregivers</div>
          </div>
        </div>
      )}

      <div className="mb-6 rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3.5">
          <h2 className="m-0 flex items-center gap-2 text-lg font-bold text-[#0f172a]">
            <Check className="h-5 w-5" />
            6 Backend Test Scenarios (Live MongoDB)
          </h2>
          <button
            type="button"
            disabled={running}
            onClick={() => runTest('ALL')}
            className="inline-flex cursor-pointer items-center rounded-lg bg-[#0284c7] px-3 py-1.5 text-[13px] font-semibold text-white transition hover:bg-[#0369a1] disabled:opacity-55"
          >
            {running ? 'Running...' : 'Run All 6 Tests'}
          </button>
        </div>

        <p className="mt-0 mb-4 text-sm text-[#64748b]">
          Execute real MongoDB queries across medicines, schedules, and dose_logs collections with atomic stock updates and isolation checks.
        </p>

        <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[
            { id: '1', label: 'Add Medicine & Schedule' },
            { id: '2', label: 'Edit & Update Medicine' },
            { id: '3', label: 'Schedule & Dashboard Alignment' },
            { id: '4', label: 'Mark Taken (Stock -1 Exactly)' },
            { id: '5', label: 'Mark Skipped (Stock Unchanged)' },
            { id: '6', label: 'User Isolation & Duplicate Block' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={running}
              onClick={() => runTest(t.id)}
              className="inline-flex cursor-pointer items-center justify-start gap-1.5 rounded-lg border border-[#e2e8f0] bg-white px-4 py-2.5 text-left text-sm font-semibold text-[#334155] transition hover:bg-[#f1f5f9] disabled:opacity-55"
            >
              <strong>Test {t.id}:</strong> {t.label}
            </button>
          ))}
        </div>

        {testLogs.length > 0 ? (
          <div className="rounded-xl bg-[#0f172a] px-4 py-3.5 font-mono text-[13px] leading-relaxed text-[#a7f3d0]">
            {testLogs.map((log, idx) => (
              <div key={`${log.time}-${idx}`}>
                [{log.time}] <strong>{log.title}:</strong> {log.detail}
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg bg-[#f1f5f9] p-3 text-center text-[13px] text-[#64748b]">
            Click any test scenario above to execute against MongoDB and view verification output logs.
          </div>
        )}
      </div>

      <div className="mb-6 rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3.5">
          <h2 className="m-0 flex items-center gap-2 text-lg font-bold text-[#0f172a]">
            <Database className="h-5 w-5" />
            Mongoose Schemas (`medicines`, `schedules`, `dose_logs`)
          </h2>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(MONGOOSE_SCHEMA_CODE).catch(() => {});
              onFeedback('success', 'Mongoose schema copied to clipboard.');
            }}
            className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
          >
            Copy Schema
          </button>
        </div>
        <pre className="m-0 overflow-x-auto rounded-xl bg-[#0f172a] px-5 py-4 font-mono text-[13px] leading-relaxed whitespace-pre-wrap break-words text-[#e2e8f0]">
          {MONGOOSE_SCHEMA_CODE}
        </pre>
      </div>

      <div className="mb-6 rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3.5">
          <h2 className="m-0 flex items-center gap-2 text-lg font-bold text-[#0f172a]">
            <Code2 className="h-4 w-4" />
            Express API Atomic Dose &amp; Caregiver Handler
          </h2>
        </div>
        <pre className="m-0 overflow-x-auto rounded-xl bg-[#0f172a] px-5 py-4 font-mono text-[13px] leading-relaxed whitespace-pre-wrap break-words text-[#e2e8f0]">
          {EXPRESS_API_CODE}
        </pre>
      </div>
    </div>
  );
}
