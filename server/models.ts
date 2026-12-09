import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface UserSettings {
  remindersEnabled: boolean;
  soundAlerts: boolean;
  desktopBanner: boolean;
  lowStockAlert: boolean;
  leadTimeMinutes: string;
}

export interface UserDocument extends Document {
  email: string;
  passwordHash: string;
  fullName: string;
  pharmacyNote: string;
  role: 'user' | 'developer';
  isDemo: boolean;
  demoType?: 'patient' | 'caregiver' | 'none';
  settings: UserSettings;
  createdAt: Date;
  updatedAt: Date;
}

export interface MedicineDocument extends Document {
  userId: mongoose.Types.ObjectId;
  name: string;
  labelInstructions: string;
  stock: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ScheduleDocument extends Document {
  userId: mongoose.Types.ObjectId;
  medicineId: mongoose.Types.ObjectId;
  localTime: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DoseLogDocument extends Document {
  userId: mongoose.Types.ObjectId;
  scheduleId: mongoose.Types.ObjectId;
  medicineId: mongoose.Types.ObjectId;
  medicineName: string;
  scheduledDate: string;
  localTime: string;
  status: 'Taken' | 'Skipped';
  loggedAt: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CaregiverAccessDocument extends Document {
  patientUserId: mongoose.Types.ObjectId;
  caregiverEmail: string;
  caregiverName: string;
  permission: 'view_and_log' | 'view_only';
  status: 'active' | 'revoked';
  createdAt: Date;
  updatedAt: Date;
}

export interface AppConfigDocument extends Document {
  key: string;
  valueHash: string;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 200,
    },
    passwordHash: {
      type: String,
      default: '',
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    pharmacyNote: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    role: {
      type: String,
      enum: ['user', 'developer'],
      default: 'user',
    },
    isDemo: {
      type: Boolean,
      default: false,
    },
    demoType: {
      type: String,
      enum: ['patient', 'caregiver', 'none'],
      default: 'none',
    },
    settings: {
      remindersEnabled: { type: Boolean, default: true },
      soundAlerts: { type: Boolean, default: true },
      desktopBanner: { type: Boolean, default: true },
      lowStockAlert: { type: Boolean, default: true },
      leadTimeMinutes: {
        type: String,
        enum: ['0', '5', '10', '15', '30'],
        default: '10',
      },
    },
  },
  { timestamps: true }
);

// 1. medicines(id, user_id, name, label_instructions, stock)
const medicineSchema = new Schema<MedicineDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    labelInstructions: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    stock: {
      type: Number,
      required: true,
      min: 0,
      max: 9999,
      default: 0,
    },
  },
  { timestamps: true, collection: 'medicines' }
);

// 2. schedules(id, medicine_id, local_time)
const scheduleSchema = new Schema<ScheduleDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    medicineId: {
      type: Schema.Types.ObjectId,
      ref: 'Medicine',
      required: true,
      index: true,
    },
    localTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
  },
  { timestamps: true, collection: 'schedules' }
);

scheduleSchema.index({ medicineId: 1, localTime: 1 }, { unique: true });

// 3. dose_logs(schedule_id, scheduled_date, status, logged_at)
const doseLogSchema = new Schema<DoseLogDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    scheduleId: {
      type: Schema.Types.ObjectId,
      ref: 'Schedule',
      required: true,
      index: true,
    },
    medicineId: {
      type: Schema.Types.ObjectId,
      ref: 'Medicine',
      required: true,
    },
    medicineName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    scheduledDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    localTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    status: {
      type: String,
      enum: ['Taken', 'Skipped'],
      required: true,
    },
    loggedAt: {
      type: String,
      required: true,
      maxlength: 32,
    },
  },
  { timestamps: true, collection: 'dose_logs' }
);

// Prevent duplicate dose action per schedule per scheduled_date
doseLogSchema.index({ scheduleId: 1, scheduledDate: 1 }, { unique: true });

// 4. caregiver_access(patient_user_id, caregiver_email, permission, status)
const caregiverAccessSchema = new Schema<CaregiverAccessDocument>(
  {
    patientUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    caregiverEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 200,
    },
    caregiverName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    permission: {
      type: String,
      enum: ['view_and_log', 'view_only'],
      default: 'view_and_log',
    },
    status: {
      type: String,
      enum: ['active', 'revoked'],
      default: 'active',
    },
  },
  { timestamps: true, collection: 'caregiver_access' }
);

caregiverAccessSchema.index({ patientUserId: 1, caregiverEmail: 1 }, { unique: true });

const appConfigSchema = new Schema<AppConfigDocument>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
    },
    valueHash: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

export const UserModel: Model<UserDocument> =
  mongoose.models.User || mongoose.model<UserDocument>('User', userSchema);

export const MedicineModel: Model<MedicineDocument> =
  mongoose.models.Medicine || mongoose.model<MedicineDocument>('Medicine', medicineSchema);

export const ScheduleModel: Model<ScheduleDocument> =
  mongoose.models.Schedule || mongoose.model<ScheduleDocument>('Schedule', scheduleSchema);

export const DoseLogModel: Model<DoseLogDocument> =
  mongoose.models.DoseLog || mongoose.model<DoseLogDocument>('DoseLog', doseLogSchema);

export const CaregiverAccessModel: Model<CaregiverAccessDocument> =
  mongoose.models.CaregiverAccess ||
  mongoose.model<CaregiverAccessDocument>('CaregiverAccess', caregiverAccessSchema);

export const AppConfigModel: Model<AppConfigDocument> =
  mongoose.models.AppConfig || mongoose.model<AppConfigDocument>('AppConfig', appConfigSchema);
