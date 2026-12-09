export type UserRole = 'user' | 'developer';

export type ActivePage =
  | 'dashboard'
  | 'medicines'
  | 'history'
  | 'settings'
  | 'profile'
  | 'database';

export interface UserSettings {
  remindersEnabled: boolean;
  soundAlerts: boolean;
  desktopBanner: boolean;
  lowStockAlert: boolean;
  leadTimeMinutes: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  pharmacyNote: string;
  role: UserRole;
  isDemo: boolean;
  demoType?: 'patient' | 'caregiver' | 'none';
  settings: UserSettings;
}

export interface ScheduleItem {
  id: string;
  medicineId: string;
  localTime: string;
}

export interface Medicine {
  id: string;
  userId: string;
  name: string;
  instructions: string;
  labelInstructions: string;
  time: string;
  schedules: ScheduleItem[];
  stock: number;
}

export interface DoseLog {
  id: string;
  scheduleId: string;
  medicineId: string;
  medicineName: string;
  scheduledDate: string;
  date: string;
  localTime: string;
  time: string;
  status: 'Taken' | 'Skipped';
  loggedAt: string;
  recordedAt: string;
}

export interface CaregiverGrant {
  id: string;
  patientUserId: string;
  caregiverEmail: string;
  caregiverName: string;
  permission: 'view_and_log' | 'view_only';
  status: 'active' | 'revoked';
}

export interface SharedPatient {
  patientId: string;
  fullName: string;
  email: string;
  permission: 'view_and_log' | 'view_only';
}

export interface PatientContextInfo {
  patientId: string;
  patientName: string;
  isCaregiverMode: boolean;
  permission: 'owner' | 'view_and_log' | 'view_only';
  canEditMedicines: boolean;
  canLogDoses: boolean;
  patientSettings?: UserSettings;
}

export interface DevAccessStatus {
  envConfigured: boolean;
  claimed: boolean;
}

export interface DatabaseStatus {
  connected: boolean;
  mode: string;
  dbName: string;
}

export interface DevOverview {
  database: DatabaseStatus;
  collections: {
    usersTotal: number;
    userMedicines: number;
    userSchedules: number;
    userDoseLogs: number;
    userCaregivers: number;
  };
  endpoints: string[];
}

export interface TestLogEntry {
  time: string;
  title: string;
  detail: string;
}
