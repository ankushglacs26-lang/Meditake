import { LogIn, Shield, Trash2, User, UserCheck, UserPlus, Users } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { AuthUser, CaregiverGrant, DevAccessStatus, SharedPatient } from '../types';

interface ProfilePageProps {
  user: AuthUser;
  myCaregivers: CaregiverGrant[];
  sharedPatients: SharedPatient[];
  activePatientId: string | null;
  devAccess: DevAccessStatus;
  onSaveProfile: (payload: {
    fullName: string;
    email: string;
    pharmacyNote: string;
  }) => Promise<void>;
  onResetDemoData: () => Promise<void>;
  onRegister: (payload: {
    fullName: string;
    email: string;
    password: string;
    pharmacyNote: string;
  }) => Promise<boolean>;
  onLogin: (payload: { email: string; password: string }) => Promise<boolean>;
  onSwitchToDemo: () => Promise<void>;
  onSwitchToDemoCaregiver: () => Promise<void>;
  onAddCaregiver: (payload: {
    caregiverEmail: string;
    caregiverName: string;
    permission: 'view_and_log' | 'view_only';
  }) => Promise<boolean>;
  onRemoveCaregiver: (id: string) => Promise<void>;
  onSelectPatientContext: (patientId: string | null) => Promise<void>;
  onUnlockDev: (passcode: string) => Promise<boolean>;
  onLockDev: () => Promise<void>;
  onValidationError: (msg: string) => void;
}

export function ProfilePage({
  user,
  myCaregivers,
  sharedPatients,
  activePatientId,
  devAccess,
  onSaveProfile,
  onResetDemoData,
  onRegister,
  onLogin,
  onSwitchToDemo,
  onSwitchToDemoCaregiver,
  onAddCaregiver,
  onRemoveCaregiver,
  onSelectPatientContext,
  onUnlockDev,
  onLockDev,
  onValidationError,
}: ProfilePageProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [email, setEmail] = useState(user.email);
  const [pharmacyNote, setPharmacyNote] = useState(user.pharmacyNote);
  const [confirmReset, setConfirmReset] = useState(false);
  const [saving, setSaving] = useState(false);

  const [cgName, setCgName] = useState('');
  const [cgEmail, setCgEmail] = useState('');
  const [cgPerm, setCgPerm] = useState<'view_and_log' | 'view_only'>('view_and_log');
  const [cgBusy, setCgBusy] = useState(false);

  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPharmacy, setRegPharmacy] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [devPasscode, setDevPasscode] = useState('');
  const [devBusy, setDevBusy] = useState(false);

  useEffect(() => {
    setFullName(user.fullName);
    setEmail(user.email);
    setPharmacyNote(user.pharmacyNote);
  }, [user]);

  const isDevRole = user.role === 'developer';

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fn = fullName.trim();
    const em = email.trim();
    if (!fn || !em || !em.includes('@')) {
      onValidationError('Please enter a valid Full Name and Email Address.');
      return;
    }
    setSaving(true);
    try {
      await onSaveProfile({
        fullName: fn,
        email: em,
        pharmacyNote: pharmacyNote.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddCaregiverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cgName.trim() || !cgEmail.trim() || !cgEmail.includes('@')) {
      onValidationError('Please enter a valid caregiver name and email address.');
      return;
    }
    setCgBusy(true);
    try {
      const ok = await onAddCaregiver({
        caregiverName: cgName.trim(),
        caregiverEmail: cgEmail.trim(),
        permission: cgPerm,
      });
      if (ok) {
        setCgName('');
        setCgEmail('');
      }
    } finally {
      setCgBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const ok = await onLogin({ email: loginEmail.trim(), password: loginPassword });
      if (ok) setLoginPassword('');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const ok = await onRegister({
        fullName: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        pharmacyNote: regPharmacy.trim(),
      });
      if (ok) setRegPassword('');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDevUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setDevBusy(true);
    try {
      const ok = await onUnlockDev(devPasscode);
      if (ok) setDevPasscode('');
    } finally {
      setDevBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="m-0 text-[26px] font-bold tracking-tight text-[#0f172a]">User Profile</h1>
          <p className="mt-1 mb-0 text-sm text-[#64748b]">
            Manage your personal information, authorized family caregivers, and MongoDB account session.
          </p>
        </div>
      </div>

      {/* Personal Details Card */}
      <div className="mb-6 rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3.5">
          <h2 className="m-0 flex items-center gap-2 text-lg font-bold text-[#0f172a]">
            <User className="h-5 w-5" />
            Personal Details
          </h2>
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
              user.isDemo
                ? 'bg-[#e0f2fe] text-[#0369a1]'
                : 'bg-[#d1fae5] text-[#047857]'
            }`}
          >
            {user.demoType === 'caregiver'
              ? 'Demo Caregiver Account'
              : user.isDemo
                ? 'Demo Patient Workspace'
                : 'Personal MongoDB Account'}
          </span>
        </div>

        <form onSubmit={handleProfileSubmit} noValidate>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-[#334155]" htmlFor="profile-name">
                Full Name *
              </label>
              <input
                id="profile-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2.5 text-sm text-[#0f172a] focus:border-[#0284c7] focus:ring-3 focus:ring-[#0284c7]/15 focus:outline-none"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-[#334155]" htmlFor="profile-email">
                Email Address *
              </label>
              <input
                id="profile-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2.5 text-sm text-[#0f172a] focus:border-[#0284c7] focus:ring-3 focus:ring-[#0284c7]/15 focus:outline-none"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5 md:col-span-2">
              <label
                className="text-[13px] font-semibold text-[#334155]"
                htmlFor="profile-pharmacy"
              >
                Pharmacy / Prescription Reference Note
              </label>
              <input
                id="profile-pharmacy"
                type="text"
                value={pharmacyNote}
                onChange={(e) => setPharmacyNote(e.target.value)}
                className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2.5 text-sm text-[#0f172a] focus:border-[#0284c7] focus:ring-3 focus:ring-[#0284c7]/15 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] pt-4">
            <div>
              {confirmReset ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-[13px] font-semibold text-[#b91c1c]">
                    Restore initial sample data?
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await onResetDemoData();
                      setConfirmReset(false);
                    }}
                    className="inline-flex cursor-pointer items-center rounded-lg border border-[#fecaca] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#b91c1c] transition hover:bg-[#fee2e2]"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-4 py-2 text-sm font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
                >
                  Restore Default Demo Data
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center rounded-lg bg-[#0284c7] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0369a1] disabled:opacity-55"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>

      {/* Authorized Family Caregivers Card */}
      <div className="mb-6 rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3.5">
          <h2 className="m-0 flex items-center gap-2 text-lg font-bold text-[#0f172a]">
            <Users className="h-5 w-5" />
            Authorized Family Caregivers
          </h2>
          {user.demoType !== 'caregiver' ? (
            <button
              type="button"
              onClick={onSwitchToDemoCaregiver}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#bae6fd] bg-[#e0f2fe] px-3 py-1.5 text-[13px] font-semibold text-[#0369a1] transition hover:bg-[#bae6fd]/60"
            >
              <UserCheck className="h-4 w-4" />
              Test as Caregiver Demo (Priya Sharma)
            </button>
          ) : (
            <button
              type="button"
              onClick={onSwitchToDemo}
              className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
            >
              Switch to Patient Demo (Ankush Sharma)
            </button>
          )}
        </div>

        {/* Shared Patients visible to this user as an authorized caregiver */}
        {sharedPatients.length > 0 && (
          <div className="mb-5 rounded-xl border border-[#a7f3d0] bg-[#f0fdf4] p-4">
            <h3 className="m-0 mb-2 text-sm font-bold text-[#047857]">
              Patients Who Authorized You as a Family Caregiver
            </h3>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onSelectPatientContext(null)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activePatientId === null
                    ? 'bg-[#0284c7] text-white'
                    : 'border border-[#e2e8f0] bg-white text-[#334155] hover:bg-[#f1f5f9]'
                }`}
              >
                My Own Account ({user.fullName})
              </button>
              {sharedPatients.map((sp) => (
                <button
                  key={sp.patientId}
                  type="button"
                  onClick={() => onSelectPatientContext(sp.patientId)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activePatientId === sp.patientId
                      ? 'bg-[#10b981] text-white'
                      : 'border border-[#a7f3d0] bg-white text-[#047857] hover:bg-[#d1fae5]'
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  {sp.fullName} ({sp.permission === 'view_and_log' ? 'View & Log' : 'View Only'})
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Authorize a new family caregiver for your own prescriptions */}
        <p className="mt-0 mb-3 text-[13px] text-[#64748b]">
          Grant an adult family caregiver permission to view your schedule or mark daily doses Taken/Skipped. Caregivers cannot edit or delete your prescribed medicines.
        </p>

        <form onSubmit={handleAddCaregiverSubmit} className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            type="text"
            value={cgName}
            onChange={(e) => setCgName(e.target.value)}
            placeholder="Caregiver Name"
            className="rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-sm text-[#0f172a] focus:border-[#0284c7] focus:outline-none"
            required
          />
          <input
            type="email"
            value={cgEmail}
            onChange={(e) => setCgEmail(e.target.value)}
            placeholder="Caregiver Email"
            className="rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-sm text-[#0f172a] focus:border-[#0284c7] focus:outline-none"
            required
          />
          <select
            value={cgPerm}
            onChange={(e) => setCgPerm(e.target.value as 'view_and_log' | 'view_only')}
            className="rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-sm text-[#0f172a] focus:border-[#0284c7] focus:outline-none"
          >
            <option value="view_and_log">View &amp; Log Doses</option>
            <option value="view_only">View Only</option>
          </select>
          <button
            type="submit"
            disabled={cgBusy}
            className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-[#0284c7] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0369a1] disabled:opacity-55"
          >
            {cgBusy ? 'Authorizing...' : 'Authorize Caregiver'}
          </button>
        </form>

        {myCaregivers.length === 0 ? (
          <div className="rounded-lg bg-[#f1f5f9] p-3 text-center text-xs text-[#64748b]">
            No family caregivers currently authorized for your account.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {myCaregivers.map((cg) => (
              <div
                key={cg.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2e8f0] px-4 py-3"
              >
                <div>
                  <div className="text-sm font-bold text-[#0f172a]">{cg.caregiverName}</div>
                  <div className="text-xs text-[#64748b]">{cg.caregiverEmail}</div>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="rounded-full bg-[#e0f2fe] px-2.5 py-0.5 text-xs font-semibold text-[#0369a1]">
                    {cg.permission === 'view_and_log' ? 'View & Log Doses' : 'View Only'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveCaregiver(cg.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#fecaca] bg-white px-2.5 py-1 text-xs font-semibold text-[#b91c1c] hover:bg-[#fee2e2]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Revoke
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MongoDB Account Session Card */}
      <div className="mb-6 rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3.5">
          <h2 className="m-0 flex items-center gap-2 text-lg font-bold text-[#0f172a]">
            <LogIn className="h-5 w-5" />
            Account Sign In &amp; Registration (MongoDB)
          </h2>
          {!user.isDemo && (
            <button
              type="button"
              onClick={onSwitchToDemo}
              className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
            >
              Switch Back to Demo Workspace
            </button>
          )}
        </div>

        <div className="mb-4 flex gap-2">
          <button
            type="button"
            onClick={() => setAuthTab('login')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition ${
              authTab === 'login'
                ? 'bg-[#e0f2fe] text-[#0369a1]'
                : 'border border-[#e2e8f0] bg-white text-[#334155] hover:bg-[#f1f5f9]'
            }`}
          >
            <LogIn className="h-4 w-4" />
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setAuthTab('register')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition ${
              authTab === 'register'
                ? 'bg-[#e0f2fe] text-[#0369a1]'
                : 'border border-[#e2e8f0] bg-white text-[#334155] hover:bg-[#f1f5f9]'
            }`}
          >
            <UserPlus className="h-4 w-4" />
            Create Personal Account
          </button>
        </div>

        {authTab === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-[#334155]" htmlFor="login-email">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2.5 text-sm text-[#0f172a] focus:border-[#0284c7] focus:outline-none"
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-[#334155]" htmlFor="login-pass">
                Password
              </label>
              <input
                id="login-pass"
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2.5 text-sm text-[#0f172a] focus:border-[#0284c7] focus:outline-none"
                required
              />
            </div>
            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={authBusy}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#0284c7] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0369a1] disabled:opacity-55"
              >
                {authBusy ? 'Signing In...' : 'Sign In'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-[#334155]" htmlFor="reg-name">
                Full Name *
              </label>
              <input
                id="reg-name"
                type="text"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Your full name"
                className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2.5 text-sm text-[#0f172a] focus:border-[#0284c7] focus:outline-none"
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-[#334155]" htmlFor="reg-email">
                Email Address *
              </label>
              <input
                id="reg-email"
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2.5 text-sm text-[#0f172a] focus:border-[#0284c7] focus:outline-none"
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-[#334155]" htmlFor="reg-pass">
                Password (min 8 chars) *
              </label>
              <input
                id="reg-pass"
                type="password"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2.5 text-sm text-[#0f172a] focus:border-[#0284c7] focus:outline-none"
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-[#334155]" htmlFor="reg-pharmacy">
                Pharmacy Note (Optional)
              </label>
              <input
                id="reg-pharmacy"
                type="text"
                value={regPharmacy}
                onChange={(e) => setRegPharmacy(e.target.value)}
                placeholder="Local pharmacy reference"
                className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2.5 text-sm text-[#0f172a] focus:border-[#0284c7] focus:outline-none"
              />
            </div>
            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={authBusy}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#10b981] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#059669] disabled:opacity-55"
              >
                {authBusy ? 'Creating Account...' : 'Create Personal Account'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Authorization & Role Controls Card */}
      <div className="mb-6 rounded-2xl border border-dashed border-[#cbd5e1] bg-[#f8fafc] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3.5">
          <h2 className="m-0 flex items-center gap-2 text-[15px] font-bold text-[#0f172a]">
            <Shield className="h-4 w-4" />
            Authorization &amp; Role Controls
          </h2>
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-[13px] font-semibold ${
              isDevRole ? 'bg-[#d1fae5] text-[#047857]' : 'bg-[#f1f5f9] text-[#64748b]'
            }`}
          >
            Role: {isDevRole ? 'Developer / Admin' : 'Standard User'}
          </span>
        </div>

        <p className="mt-0 mb-3 text-[13px] text-[#64748b]">
          Developer tools and MongoDB backend inspection are restricted to authorized Developer/Admin accounts.
        </p>

        {isDevRole ? (
          <button
            type="button"
            onClick={onLockDev}
            className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
          >
            Switch to Standard User Role
          </button>
        ) : (
          <form onSubmit={handleDevUnlock} className="flex flex-wrap items-center gap-2.5">
            <input
              type="password"
              value={devPasscode}
              onChange={(e) => setDevPasscode(e.target.value)}
              placeholder={
                !devAccess.envConfigured && !devAccess.claimed
                  ? 'Set first-run developer passcode (min 6 chars)'
                  : 'Enter developer passcode'
              }
              className="min-w-[260px] flex-1 max-w-[360px] rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-[13px] text-[#0f172a] focus:border-[#0284c7] focus:outline-none"
              required
            />
            <button
              type="submit"
              disabled={devBusy}
              className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#334155] transition hover:bg-[#f1f5f9] disabled:opacity-55"
            >
              {devBusy
                ? 'Verifying...'
                : !devAccess.envConfigured && !devAccess.claimed
                  ? 'Claim & Unlock Developer Role'
                  : 'Unlock Developer Role'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
