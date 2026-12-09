import { Bell, Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ActivePage, Medicine, UserSettings } from '../types';
import { formatTime12h } from '../utils/format';

interface SettingsPageProps {
  settings: UserSettings;
  medicines: Medicine[];
  onSaveSettings: (settings: UserSettings) => Promise<void>;
  onNavigate: (page: ActivePage) => void;
}

export function SettingsPage({
  settings,
  medicines,
  onSaveSettings,
  onNavigate,
}: SettingsPageProps) {
  const [draft, setDraft] = useState<UserSettings>(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const scheduledSlots = medicines
    .flatMap((med) =>
      (med.schedules && med.schedules.length > 0
        ? med.schedules
        : [{ id: med.id, medicineId: med.id, localTime: med.time }]
      ).map((s) => ({
        scheduleId: s.id,
        localTime: s.localTime,
        medicine: med,
      }))
    )
    .sort((a, b) => a.localTime.localeCompare(b.localTime));

  const toggleField = async (key: keyof Omit<UserSettings, 'leadTimeMinutes'>) => {
    const updated = { ...draft, [key]: !draft[key] };
    setDraft(updated);
    await onSaveSettings(updated);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveSettings(draft);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="m-0 text-[26px] font-bold tracking-tight text-[#0f172a]">
            Reminder Settings
          </h1>
          <p className="mt-1 mb-0 text-sm text-[#64748b]">
            Configure your reminder alerts, notification preferences, and view scheduled reminder times.
          </p>
        </div>
      </div>

      <div className="mb-6 rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3.5">
          <h2 className="m-0 flex items-center gap-2 text-lg font-bold text-[#0f172a]">
            <Bell className="h-5 w-5" />
            Notification Preferences
          </h2>
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-[13px] font-semibold ${
              draft.remindersEnabled
                ? 'bg-[#d1fae5] text-[#047857]'
                : 'bg-[#f1f5f9] text-[#64748b]'
            }`}
          >
            {draft.remindersEnabled ? 'Reminders Active' : 'Reminders Paused'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 border-b border-[#e2e8f0] py-4">
          <div>
            <h4 className="m-0 mb-1 text-[15px] font-semibold text-[#0f172a]">
              Enable Medicine Reminders
            </h4>
            <p className="m-0 text-[13px] text-[#64748b]">
              Turn master schedule notifications on or off across the application.
            </p>
          </div>
          <button
            type="button"
            aria-label="Toggle Enable Medicine Reminders"
            onClick={() => toggleField('remindersEnabled')}
            className={`relative h-[26px] w-12 shrink-0 cursor-pointer rounded-full border-none p-0 transition ${
              draft.remindersEnabled ? 'bg-[#10b981]' : 'bg-[#cbd5e1]'
            }`}
          >
            <span
              className={`absolute top-[3px] left-[3px] h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                draft.remindersEnabled ? 'translate-x-[22px]' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 border-b border-[#e2e8f0] py-4">
          <div>
            <h4 className="m-0 mb-1 text-[15px] font-semibold text-[#0f172a]">Audio Sound Alert</h4>
            <p className="m-0 text-[13px] text-[#64748b]">
              Play a gentle chime when a scheduled medicine dose is due.
            </p>
          </div>
          <button
            type="button"
            aria-label="Toggle Audio Sound Alert"
            onClick={() => toggleField('soundAlerts')}
            className={`relative h-[26px] w-12 shrink-0 cursor-pointer rounded-full border-none p-0 transition ${
              draft.soundAlerts ? 'bg-[#10b981]' : 'bg-[#cbd5e1]'
            }`}
          >
            <span
              className={`absolute top-[3px] left-[3px] h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                draft.soundAlerts ? 'translate-x-[22px]' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 border-b border-[#e2e8f0] py-4">
          <div>
            <h4 className="m-0 mb-1 text-[15px] font-semibold text-[#0f172a]">
              In-App Reminder Banner
            </h4>
            <p className="m-0 text-[13px] text-[#64748b]">
              Display visual reminder banners on the dashboard at dose time.
            </p>
          </div>
          <button
            type="button"
            aria-label="Toggle In-App Reminder Banner"
            onClick={() => toggleField('desktopBanner')}
            className={`relative h-[26px] w-12 shrink-0 cursor-pointer rounded-full border-none p-0 transition ${
              draft.desktopBanner ? 'bg-[#10b981]' : 'bg-[#cbd5e1]'
            }`}
          >
            <span
              className={`absolute top-[3px] left-[3px] h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                draft.desktopBanner ? 'translate-x-[22px]' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 border-b border-[#e2e8f0] py-4">
          <div>
            <h4 className="m-0 mb-1 text-[15px] font-semibold text-[#0f172a]">
              Low Medicine Stock Alert
            </h4>
            <p className="m-0 text-[13px] text-[#64748b]">
              Highlight medicines in red when available stock drops to 5 units or fewer.
            </p>
          </div>
          <button
            type="button"
            aria-label="Toggle Low Medicine Stock Alert"
            onClick={() => toggleField('lowStockAlert')}
            className={`relative h-[26px] w-12 shrink-0 cursor-pointer rounded-full border-none p-0 transition ${
              draft.lowStockAlert ? 'bg-[#10b981]' : 'bg-[#cbd5e1]'
            }`}
          >
            <span
              className={`absolute top-[3px] left-[3px] h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                draft.lowStockAlert ? 'translate-x-[22px]' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 py-4">
          <div>
            <h4 className="m-0 mb-1 text-[15px] font-semibold text-[#0f172a]">
              Reminder Lead Time
            </h4>
            <p className="m-0 text-[13px] text-[#64748b]">
              Choose when you want to be notified before a scheduled dose.
            </p>
          </div>
          <select
            aria-label="Reminder Lead Time"
            value={draft.leadTimeMinutes}
            onChange={(e) => setDraft({ ...draft, leadTimeMinutes: e.target.value })}
            className="w-full max-w-[200px] rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-sm text-[#0f172a] focus:border-[#0284c7] focus:ring-3 focus:ring-[#0284c7]/15 focus:outline-none"
          >
            <option value="0">At exact scheduled time</option>
            <option value="5">5 minutes before</option>
            <option value="10">10 minutes before</option>
            <option value="15">15 minutes before</option>
            <option value="30">30 minutes before</option>
          </select>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex cursor-pointer items-center rounded-lg bg-[#0284c7] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0369a1] disabled:opacity-55"
          >
            {saving ? 'Saving...' : 'Save Reminder Preferences'}
          </button>
        </div>
      </div>

      <div className="mb-6 rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3.5">
          <h2 className="m-0 flex items-center gap-2 text-lg font-bold text-[#0f172a]">
            <Clock className="h-[18px] w-[18px]" />
            Scheduled Reminder Times
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('medicines')}
            className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
          >
            Edit Times in Medicines
          </button>
        </div>

        {scheduledSlots.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-[#64748b]">
            No scheduled reminder times configured. Add medicines to see their daily reminder times here.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {scheduledSlots.map((slot) => (
              <div
                key={slot.scheduleId}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e2e8f0] bg-white px-5 py-4"
              >
                <div className="flex min-w-[240px] flex-1 items-center gap-4">
                  <div className="inline-flex min-w-[88px] flex-col items-center justify-center rounded-[10px] bg-[#e0f2fe] px-3 py-2 text-center text-sm font-bold text-[#0369a1]">
                    {formatTime12h(slot.localTime)}
                  </div>
                  <div>
                    <h3 className="m-0 mb-1 text-base font-bold text-[#0f172a]">
                      {slot.medicine.name}
                    </h3>
                    <div className="text-[13px] text-[#64748b]">
                      {slot.medicine.labelInstructions || slot.medicine.instructions}
                    </div>
                  </div>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-[13px] font-semibold ${
                    draft.remindersEnabled
                      ? 'bg-[#d1fae5] text-[#047857]'
                      : 'bg-[#f1f5f9] text-[#64748b]'
                  }`}
                >
                  {draft.remindersEnabled ? 'Active Daily Reminder' : 'Paused'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
