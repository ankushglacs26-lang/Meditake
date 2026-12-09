import {
  Bell,
  Code2,
  History,
  LayoutDashboard,
  Menu,
  Pill,
  Shield,
  User,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api, setAuthToken, setPatientContext } from './api';
import { DashboardPage } from './components/DashboardPage';
import { DatabasePage } from './components/DatabasePage';
import { HistoryPage } from './components/HistoryPage';
import { MedicinesPage } from './components/MedicinesPage';
import { ProfilePage } from './components/ProfilePage';
import { SettingsPage } from './components/SettingsPage';
import type {
  ActivePage,
  AuthUser,
  CaregiverGrant,
  DevAccessStatus,
  DoseLog,
  Medicine,
  PatientContextInfo,
  SharedPatient,
  UserSettings,
} from './types';
import { getDateKey } from './utils/format';

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [myCaregivers, setMyCaregivers] = useState<CaregiverGrant[]>([]);
  const [sharedPatients, setSharedPatients] = useState<SharedPatient[]>([]);
  const [activePatientId, setActivePatientId] = useState<string | null>(null);
  const [patientContext, setPatientContextState] = useState<PatientContextInfo>({
    patientId: '',
    patientName: '',
    isCaregiverMode: false,
    permission: 'owner',
    canEditMedicines: true,
    canLogDoses: true,
  });

  const [devAccess, setDevAccess] = useState<DevAccessStatus>({
    envConfigured: false,
    claimed: false,
  });
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [history, setHistory] = useState<DoseLog[]>([]);
  const [busyScheduleId, setBusyScheduleId] = useState<string | null>(null);
  const [quickAddMed, setQuickAddMed] = useState(false);

  const showFeedback = useCallback((type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
  }, []);

  const refreshPatientData = useCallback(async () => {
    const [medsRes, dosesRes] = await Promise.all([api.getMedicines(), api.getDoses()]);
    setMedicines(medsRes.medicines);
    setPatientContextState(medsRes.context);
    setHistory(dosesRes.history);
  }, []);

  const loadWorkspaceData = useCallback(
    async (preferredPatientId?: string | null) => {
      const meRes = await api.getMe();
      setUser(meRes.user);
      setDevAccess(meRes.devAccess);
      setMyCaregivers(meRes.myCaregivers || []);
      setSharedPatients(meRes.sharedPatients || []);

      // If logging in as caregiver demo with no personal medicines, default to first shared patient
      let nextPatientId: string | null =
        preferredPatientId !== undefined ? preferredPatientId : null;
      if (
        preferredPatientId === undefined &&
        meRes.user.demoType === 'caregiver' &&
        meRes.sharedPatients.length > 0
      ) {
        nextPatientId = meRes.sharedPatients[0].patientId;
      }

      setPatientContext(nextPatientId);
      setActivePatientId(nextPatientId);
      await refreshPatientData();
    },
    [refreshPatientData]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const session = await api.initDemoSession();
        if (!mounted) return;
        setAuthToken(session.token);
        await loadWorkspaceData(null);
      } catch (err) {
        if (mounted) {
          showFeedback(
            'error',
            (err as Error).message || 'Failed to connect to MediTrack backend.'
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadWorkspaceData, showFeedback]);

  const navigateTo = (page: ActivePage) => {
    if (page === 'database' && user?.role !== 'developer') {
      showFeedback(
        'error',
        'Access Denied: Developer or Admin authorization required to access backend tools.'
      );
      setActivePage('dashboard');
      setMobileNavOpen(false);
      return;
    }
    setActivePage(page);
    setMobileNavOpen(false);
  };

  const handleSelectPatientContext = async (patientId: string | null) => {
    try {
      setPatientContext(patientId);
      setActivePatientId(patientId);
      await refreshPatientData();
      if (patientId) {
        const sp = sharedPatients.find((p) => p.patientId === patientId);
        showFeedback(
          'success',
          `Switched to Caregiver View for ${sp?.fullName || 'patient'}.`
        );
      } else {
        showFeedback('success', 'Switched back to your personal prescription workspace.');
      }
    } catch (err) {
      showFeedback('error', (err as Error).message);
    }
  };

  const handleMarkDose = async (scheduleId: string, status: 'Taken' | 'Skipped') => {
    setBusyScheduleId(scheduleId);
    try {
      const loggedAt = new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const res = await api.recordDose({
        scheduleId,
        scheduledDate: getDateKey(0),
        status,
        loggedAt,
      });

      setHistory((prev) => [res.log, ...prev]);
      setMedicines((prev) =>
        prev.map((m) => (m.id === res.medicine.id ? res.medicine : m))
      );

      showFeedback(
        'success',
        status === 'Taken'
          ? `Marked "${res.medicine.name}" as Taken. Stock decreased to ${res.medicine.stock} units.`
          : `Marked "${res.medicine.name}" as Skipped for today.`
      );
    } catch (err) {
      showFeedback('error', (err as Error).message);
    } finally {
      setBusyScheduleId(null);
    }
  };

  const handleCreateMedicine = async (payload: {
    name: string;
    instructions: string;
    times: string[];
    stock: number;
  }): Promise<boolean> => {
    try {
      const res = await api.createMedicine(payload);
      setMedicines((prev) =>
        [...prev, res.medicine].sort((a, b) => a.time.localeCompare(b.time))
      );
      showFeedback('success', `Added "${res.medicine.name}" and its schedules to MongoDB.`);
      return true;
    } catch (err) {
      showFeedback('error', (err as Error).message);
      return false;
    }
  };

  const handleUpdateMedicine = async (
    id: string,
    payload: {
      name: string;
      instructions: string;
      times: string[];
      stock: number;
    }
  ): Promise<boolean> => {
    try {
      const res = await api.updateMedicine(id, payload);
      setMedicines((prev) =>
        prev
          .map((m) => (m.id === id ? res.medicine : m))
          .sort((a, b) => a.time.localeCompare(b.time))
      );
      showFeedback('success', `Saved details and schedules for "${res.medicine.name}".`);
      return true;
    } catch (err) {
      showFeedback('error', (err as Error).message);
      return false;
    }
  };

  const handleDeleteMedicine = async (id: string) => {
    const target = medicines.find((m) => m.id === id);
    try {
      await api.deleteMedicine(id);
      setMedicines((prev) => prev.filter((m) => m.id !== id));
      showFeedback(
        'success',
        `Deleted "${target ? target.name : 'medicine'}" and its schedules from MongoDB.`
      );
    } catch (err) {
      showFeedback('error', (err as Error).message);
    }
  };

  const handleSaveSettings = async (settings: UserSettings) => {
    try {
      const res = await api.updateSettings(settings);
      setUser(res.user);
      showFeedback('success', 'Reminder settings saved to MongoDB.');
    } catch (err) {
      showFeedback('error', (err as Error).message);
    }
  };

  const handleSaveProfile = async (payload: {
    fullName: string;
    email: string;
    pharmacyNote: string;
  }) => {
    try {
      const res = await api.updateProfile(payload);
      setUser(res.user);
      showFeedback('success', 'Profile saved to MongoDB database.');
    } catch (err) {
      showFeedback('error', (err as Error).message);
    }
  };

  const handleResetDemoData = async () => {
    try {
      const res = await api.resetDemoData();
      setUser(res.user);
      setMedicines(res.medicines);
      setHistory(res.history);
      showFeedback(
        'success',
        'Demo data restored to original sample medicines, schedules, and history in MongoDB.'
      );
    } catch (err) {
      showFeedback('error', (err as Error).message);
    }
  };

  const handleRegister = async (payload: {
    fullName: string;
    email: string;
    password: string;
    pharmacyNote: string;
  }): Promise<boolean> => {
    try {
      const res = await api.register(payload);
      setAuthToken(res.token);
      await loadWorkspaceData(null);
      showFeedback('success', `Welcome, ${res.user.fullName}! Your MongoDB account is active.`);
      return true;
    } catch (err) {
      showFeedback('error', (err as Error).message);
      return false;
    }
  };

  const handleLogin = async (payload: {
    email: string;
    password: string;
  }): Promise<boolean> => {
    try {
      const res = await api.login(payload);
      setAuthToken(res.token);
      await loadWorkspaceData(null);
      showFeedback('success', `Signed in as ${res.user.fullName}.`);
      return true;
    } catch (err) {
      showFeedback('error', (err as Error).message);
      return false;
    }
  };

  const handleSwitchToDemo = async () => {
    try {
      const res = await api.initDemoSession();
      setAuthToken(res.token);
      await loadWorkspaceData(null);
      setActivePage('dashboard');
      showFeedback('success', 'Switched to Patient Demo Workspace (Ankush Sharma).');
    } catch (err) {
      showFeedback('error', (err as Error).message);
    }
  };

  const handleSwitchToDemoCaregiver = async () => {
    try {
      const res = await api.initDemoCaregiverSession();
      setAuthToken(res.token);
      await loadWorkspaceData(undefined);
      setActivePage('dashboard');
      showFeedback(
        'success',
        'Switched to Authorized Family Caregiver Demo (Priya Sharma). You can view and log doses for Ankush Sharma.'
      );
    } catch (err) {
      showFeedback('error', (err as Error).message);
    }
  };

  const handleAddCaregiver = async (payload: {
    caregiverEmail: string;
    caregiverName: string;
    permission: 'view_and_log' | 'view_only';
  }): Promise<boolean> => {
    try {
      const res = await api.addCaregiver(payload);
      setMyCaregivers((prev) => {
        const filtered = prev.filter((c) => c.id !== res.caregiver.id);
        return [res.caregiver, ...filtered];
      });
      showFeedback(
        'success',
        `Authorized ${res.caregiver.caregiverName} (${res.caregiver.caregiverEmail}) as a family caregiver.`
      );
      return true;
    } catch (err) {
      showFeedback('error', (err as Error).message);
      return false;
    }
  };

  const handleRemoveCaregiver = async (id: string) => {
    try {
      await api.removeCaregiver(id);
      setMyCaregivers((prev) => prev.filter((c) => c.id !== id));
      showFeedback('success', 'Caregiver access revoked.');
    } catch (err) {
      showFeedback('error', (err as Error).message);
    }
  };

  const handleUnlockDev = async (passcode: string): Promise<boolean> => {
    try {
      const res = await api.unlockDevRole(passcode);
      setUser(res.user);
      const meRes = await api.getMe();
      setDevAccess(meRes.devAccess);
      showFeedback('success', res.message);
      return true;
    } catch (err) {
      showFeedback('error', (err as Error).message);
      return false;
    }
  };

  const handleLockDev = async () => {
    try {
      const res = await api.lockDevRole();
      setUser(res.user);
      if (activePage === 'database') setActivePage('dashboard');
      showFeedback('success', res.message);
    } catch (err) {
      showFeedback('error', (err as Error).message);
    }
  };

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 animate-pulse items-center justify-center rounded-xl bg-gradient-to-br from-[#0284c7] to-[#10b981] text-white shadow-md">
            <Pill className="h-6 w-6" />
          </div>
          <div className="text-base font-bold text-[#0f172a]">Connecting to MediTrack...</div>
          <div className="text-sm text-[#64748b]">Loading your MongoDB workspace</div>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: ActivePage; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Today Doses', icon: LayoutDashboard },
    { id: 'medicines', label: 'Medicines', icon: Pill },
    { id: 'history', label: 'Dose History', icon: History },
    { id: 'settings', label: 'Reminder Settings', icon: Bell },
    { id: 'profile', label: 'Profile & Caregivers', icon: User },
  ];

  const isDevRole = user.role === 'developer';

  return (
    <div className="flex min-h-screen bg-[#f8fafc] text-[#0f172a]">
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-35 bg-[#0f172a]/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[268px] flex-col border-r border-[#e2e8f0] bg-white transition-transform duration-200 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#e2e8f0] px-6 py-5">
          <div className="flex items-center gap-3 text-[#0f172a]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#0284c7] to-[#10b981] text-white shadow-sm">
              <Pill className="h-5 w-5" />
            </div>
            <div>
              <div className="text-lg leading-tight font-bold tracking-tight">MediTrack</div>
              <div className="text-xs font-medium text-[#64748b]">Prescription Reminder</div>
            </div>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-4" aria-label="Main Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-[10px] px-3.5 py-3 text-left text-sm font-semibold transition ${
                  isActive
                    ? 'bg-[#e0f2fe] text-[#0369a1]'
                    : 'bg-transparent text-[#334155] hover:bg-[#f1f5f9] hover:text-[#0284c7]'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#e2e8f0] bg-[#f8fafc] p-4">
          <div className="rounded-lg border border-[#e2e8f0] border-l-3 border-l-[#0284c7] bg-white px-3 py-2.5 text-xs leading-snug text-[#64748b]">
            <strong className="mb-0.5 block text-[#334155]">Prescription Tracker Only</strong>
            Tracks existing prescriptions only. Does not recommend medicines, suggest treatments, or modify prescriptions.
          </div>

          {isDevRole && (
            <div className="mt-2.5 text-center">
              <button
                type="button"
                onClick={() => navigateTo('database')}
                title="Developer Authorized Session Active"
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#e2e8f0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#334155] opacity-90 transition hover:bg-[#f1f5f9]"
              >
                <Code2 className="h-3.5 w-3.5" />
                Dev Testing &amp; MongoDB Inspector
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex min-w-0 flex-1 flex-col lg:ml-[268px]">
        {/* Mobile Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#e2e8f0] bg-white px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2.5 text-[#0f172a]">
            <div className="flex h-8.5 w-8.5 items-center justify-center rounded-lg bg-gradient-to-br from-[#0284c7] to-[#10b981] text-white">
              <Pill className="h-4.5 w-4.5" />
            </div>
            <span className="text-lg font-bold tracking-tight">MediTrack</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-label="Open Navigation Menu"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-[#e2e8f0] bg-[#f1f5f9] text-[#0f172a]"
          >
            <Menu className="h-5.5 w-5.5" />
          </button>
        </header>

        {/* Top Information Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] bg-white px-4 py-3.5 lg:px-8">
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                user.isDemo
                  ? 'border-[#bae6fd] bg-[#e0f2fe] text-[#0369a1]'
                  : 'border-[#a7f3d0] bg-[#d1fae5] text-[#047857]'
              }`}
            >
              <span>
                {user.demoType === 'caregiver'
                  ? 'Caregiver Demo Mode — Authorized Access'
                  : user.isDemo
                    ? 'Demo Data Mode — Fictional Sample Medicines Loaded'
                    : 'Live MongoDB Account — Synced'}
              </span>
            </div>

            {sharedPatients.length > 0 && (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-1 text-xs font-semibold text-[#334155]">
                <Users className="h-3.5 w-3.5 text-[#0284c7]" />
                <select
                  aria-label="Active patient workspace"
                  value={activePatientId || ''}
                  onChange={(e) =>
                    handleSelectPatientContext(e.target.value ? e.target.value : null)
                  }
                  className="cursor-pointer border-none bg-transparent text-xs font-semibold text-[#0f172a] focus:outline-none"
                >
                  <option value="">My Workspace ({user.fullName})</option>
                  {sharedPatients.map((sp) => (
                    <option key={sp.patientId} value={sp.patientId}>
                      Caregiver for: {sp.fullName}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => navigateTo('profile')}
              title="Manage Account, Caregivers & Profile"
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#a7f3d0] bg-[#f0fdf4] px-3 py-1 text-[13px] font-semibold text-[#047857] transition hover:bg-[#dcfce7]"
            >
              <Shield className="h-4 w-4" />
              <span>{user.fullName}</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('settings')}
              title="Click to configure Reminder Settings"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-medium text-[#0f172a] transition hover:bg-[#f1f5f9]"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  user.settings.remindersEnabled
                    ? 'bg-[#10b981] ring-3 ring-[#d1fae5]'
                    : 'bg-[#64748b]'
                }`}
              />
              <span>Reminders: {user.settings.remindersEnabled ? 'Enabled' : 'Disabled'}</span>
            </button>
          </div>
        </div>

        {/* Active Page Content */}
        <main className="mx-auto w-full max-w-[1160px] px-4 pt-5 pb-10 lg:px-8 lg:pt-7 lg:pb-12">
          {feedback && (
            <div
              role="status"
              className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
                feedback.type === 'success'
                  ? 'border-[#a7f3d0] bg-[#d1fae5] text-[#047857]'
                  : 'border-[#fecaca] bg-[#fee2e2] text-[#b91c1c]'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Dismiss notification"
                className="flex cursor-pointer items-center rounded-md bg-transparent p-1 text-inherit hover:bg-black/5"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          )}

          {activePage === 'dashboard' && (
            <DashboardPage
              user={user}
              patientContext={patientContext}
              medicines={medicines}
              history={history}
              busyScheduleId={busyScheduleId}
              onMarkDose={handleMarkDose}
              onNavigate={navigateTo}
              onQuickAddMedicine={() => {
                setQuickAddMed(true);
                navigateTo('medicines');
              }}
              onError={(msg) => showFeedback('error', msg)}
            />
          )}

          {activePage === 'medicines' && (
            <MedicinesPage
              medicines={medicines}
              patientContext={patientContext}
              lowStockAlert={
                patientContext.patientSettings?.lowStockAlert ?? user.settings.lowStockAlert
              }
              initialOpenForm={quickAddMed}
              onResetQuickOpen={() => setQuickAddMed(false)}
              onCreateMedicine={handleCreateMedicine}
              onUpdateMedicine={handleUpdateMedicine}
              onDeleteMedicine={handleDeleteMedicine}
              onValidationError={(msg) => showFeedback('error', msg)}
              onSuccessMessage={(msg) => showFeedback('success', msg)}
            />
          )}

          {activePage === 'history' && <HistoryPage history={history} />}

          {activePage === 'settings' && (
            <SettingsPage
              settings={user.settings}
              medicines={medicines}
              onSaveSettings={handleSaveSettings}
              onNavigate={navigateTo}
            />
          )}

          {activePage === 'profile' && (
            <ProfilePage
              user={user}
              myCaregivers={myCaregivers}
              sharedPatients={sharedPatients}
              activePatientId={activePatientId}
              devAccess={devAccess}
              onSaveProfile={handleSaveProfile}
              onResetDemoData={handleResetDemoData}
              onRegister={handleRegister}
              onLogin={handleLogin}
              onSwitchToDemo={handleSwitchToDemo}
              onSwitchToDemoCaregiver={handleSwitchToDemoCaregiver}
              onAddCaregiver={handleAddCaregiver}
              onRemoveCaregiver={handleRemoveCaregiver}
              onSelectPatientContext={handleSelectPatientContext}
              onUnlockDev={handleUnlockDev}
              onLockDev={handleLockDev}
              onValidationError={(msg) => showFeedback('error', msg)}
            />
          )}

          {activePage === 'database' && (
            <DatabasePage
              user={user}
              onNavigate={navigateTo}
              onSyncData={(newMeds, newHistory) => {
                setMedicines(newMeds);
                setHistory(newHistory);
              }}
              onFeedback={showFeedback}
            />
          )}
        </main>
      </div>
    </div>
  );
}
