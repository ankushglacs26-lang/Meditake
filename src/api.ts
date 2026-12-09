import type {
  AuthUser,
  CaregiverGrant,
  DatabaseStatus,
  DevAccessStatus,
  DevOverview,
  DoseLog,
  Medicine,
  PatientContextInfo,
  SharedPatient,
  TestLogEntry,
  UserSettings,
} from './types';

let inMemoryAuthToken: string | null = null;
let inMemoryPatientContext: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export function setPatientContext(patientId: string | null) {
  inMemoryPatientContext = patientId;
}

export function getPatientContext(): string | null {
  return inMemoryPatientContext;
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryAuthToken) {
    headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
  }
  if (inMemoryPatientContext) {
    headers.set('X-Patient-Context', inMemoryPatientContext);
  }

  const res = await fetch(`/api${path}`, {
    ...options,
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  initDemoSession: () =>
    apiRequest<{ token: string; user: AuthUser }>('/auth/demo', {
      method: 'POST',
    }),

  initDemoCaregiverSession: () =>
    apiRequest<{ token: string; user: AuthUser; sharedPatients: SharedPatient[] }>(
      '/auth/demo-caregiver',
      { method: 'POST' }
    ),

  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    pharmacyNote?: string;
  }) =>
    apiRequest<{ token: string; user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiRequest<{ token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () =>
    apiRequest<{
      user: AuthUser;
      sharedPatients: SharedPatient[];
      myCaregivers: CaregiverGrant[];
      devAccess: DevAccessStatus;
      database: DatabaseStatus;
    }>('/auth/me'),

  getCaregivers: () =>
    apiRequest<{ caregivers: CaregiverGrant[]; sharedPatients: SharedPatient[] }>(
      '/caregivers'
    ),

  addCaregiver: (payload: {
    caregiverEmail: string;
    caregiverName: string;
    permission: 'view_and_log' | 'view_only';
  }) =>
    apiRequest<{ caregiver: CaregiverGrant }>('/caregivers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeCaregiver: (id: string) =>
    apiRequest<{ deletedId: string }>(`/caregivers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  unlockDevRole: (passcode: string) =>
    apiRequest<{ user: AuthUser; message: string }>('/auth/dev-unlock', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  lockDevRole: () =>
    apiRequest<{ user: AuthUser; message: string }>('/auth/dev-lock', {
      method: 'POST',
    }),

  getMedicines: () =>
    apiRequest<{ medicines: Medicine[]; context: PatientContextInfo }>('/medicines'),

  createMedicine: (payload: {
    name: string;
    instructions: string;
    times: string[];
    stock: number;
  }) =>
    apiRequest<{ medicine: Medicine }>('/medicines', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMedicine: (
    id: string,
    payload: {
      name: string;
      instructions: string;
      times: string[];
      stock: number;
    }
  ) =>
    apiRequest<{ medicine: Medicine }>(`/medicines/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteMedicine: (id: string) =>
    apiRequest<{ deletedId: string }>(`/medicines/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getDoses: (filters?: { date?: string; status?: string }) => {
    const params = new URLSearchParams();
    if (filters?.date) params.set('date', filters.date);
    if (filters?.status && filters.status !== 'ALL') params.set('status', filters.status);
    const qs = params.toString();
    return apiRequest<{ history: DoseLog[] }>(`/doses${qs ? `?${qs}` : ''}`);
  },

  recordDose: (payload: {
    scheduleId: string;
    scheduledDate: string;
    status: 'Taken' | 'Skipped';
    loggedAt: string;
  }) =>
    apiRequest<{ log: DoseLog; medicine: Medicine }>('/doses/record', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  parsePrescriptionLabel: (labelText: string) =>
    apiRequest<{
      extracted: {
        name: string;
        labelInstructions: string;
        times: string[];
        stock: number | null;
      };
      mode: 'api' | 'labelled-mock';
      providerLabel: string;
    }>('/ai/parse-label', {
      method: 'POST',
      body: JSON.stringify({ labelText }),
    }),

  getAdherenceSummary: () =>
    apiRequest<{
      summary: string;
      mode: 'api' | 'labelled-mock';
      providerLabel: string;
    }>('/ai/adherence-summary', { method: 'POST' }),

  updateSettings: (settings: UserSettings) =>
    apiRequest<{ user: AuthUser }>('/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  updateProfile: (payload: {
    fullName: string;
    email: string;
    pharmacyNote: string;
  }) =>
    apiRequest<{ user: AuthUser }>('/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  resetDemoData: () =>
    apiRequest<{ user: AuthUser; medicines: Medicine[]; history: DoseLog[] }>(
      '/demo/reset',
      { method: 'POST' }
    ),

  getDevOverview: () => apiRequest<DevOverview>('/dev/overview'),

  runDevTest: (testNumber: string) =>
    apiRequest<{
      logs: TestLogEntry[];
      medicines: Medicine[];
      history: DoseLog[];
    }>('/dev/run-test', {
      method: 'POST',
      body: JSON.stringify({ testNumber }),
    }),
};
