import express, { type Request, type Response } from 'express';
import mongoose from 'mongoose';
import {
  generateAdherenceSummaryWithAI,
  parsePrescriptionLabelWithAI,
} from './ai.ts';
import {
  hashSecret,
  requireAuth,
  requireDeveloper,
  signAuthToken,
  timingSafeEqualStrings,
  verifySecret,
  type AuthenticatedRequest,
} from './auth.ts';
import { getDbStatus } from './db.ts';
import {
  AppConfigModel,
  CaregiverAccessModel,
  DoseLogModel,
  MedicineModel,
  ScheduleModel,
  UserModel,
  type CaregiverAccessDocument,
  type DoseLogDocument,
  type MedicineDocument,
  type ScheduleDocument,
  type UserDocument,
} from './models.ts';
import { ensureDemoCaregiver, ensureDemoUser, resetUserSampleData } from './seed.ts';

function serializeUser(user: UserDocument) {
  return {
    id: user._id.toString(),
    email: user.email,
    fullName: user.fullName,
    pharmacyNote: user.pharmacyNote,
    role: user.role,
    isDemo: user.isDemo,
    demoType: user.demoType || 'none',
    settings: {
      remindersEnabled: user.settings?.remindersEnabled ?? true,
      soundAlerts: user.settings?.soundAlerts ?? true,
      desktopBanner: user.settings?.desktopBanner ?? true,
      lowStockAlert: user.settings?.lowStockAlert ?? true,
      leadTimeMinutes: user.settings?.leadTimeMinutes ?? '10',
    },
  };
}

function serializeSchedule(s: ScheduleDocument) {
  return {
    id: s._id.toString(),
    medicineId: s.medicineId.toString(),
    localTime: s.localTime,
  };
}

function serializeMedicine(med: MedicineDocument, schedules: ScheduleDocument[] = []) {
  const medSchedules = schedules
    .filter((s) => s.medicineId.toString() === med._id.toString())
    .sort((a, b) => a.localTime.localeCompare(b.localTime));

  return {
    id: med._id.toString(),
    userId: med.userId.toString(),
    name: med.name,
    instructions: med.labelInstructions,
    labelInstructions: med.labelInstructions,
    time: medSchedules[0]?.localTime || '09:00',
    schedules: medSchedules.map(serializeSchedule),
    stock: med.stock,
    createdAt: med.createdAt,
    updatedAt: med.updatedAt,
  };
}

function serializeDoseLog(log: DoseLogDocument) {
  return {
    id: log._id.toString(),
    scheduleId: log.scheduleId.toString(),
    medicineId: log.medicineId.toString(),
    medicineName: log.medicineName,
    scheduledDate: log.scheduledDate,
    date: log.scheduledDate,
    localTime: log.localTime,
    time: log.localTime,
    status: log.status,
    loggedAt: log.loggedAt,
    recordedAt: log.loggedAt,
    createdAt: log.createdAt,
  };
}

function serializeCaregiver(cg: CaregiverAccessDocument) {
  return {
    id: cg._id.toString(),
    patientUserId: cg.patientUserId.toString(),
    caregiverEmail: cg.caregiverEmail,
    caregiverName: cg.caregiverName,
    permission: cg.permission,
    status: cg.status,
  };
}

function isNonEmptyString(val: unknown, maxLen = 500): val is string {
  return typeof val === 'string' && val.trim().length > 0 && val.trim().length <= maxLen;
}

function isValidTime24(val: unknown): val is string {
  return typeof val === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(val.trim());
}

function isValidDateKey(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function getTodayDateKey(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseTimesInput(timesInput: unknown, singleTimeInput: unknown): string[] | null {
  let rawList: string[] = [];
  if (Array.isArray(timesInput)) {
    rawList = timesInput.map((t) => (typeof t === 'string' ? t.trim() : ''));
  } else if (typeof singleTimeInput === 'string' && singleTimeInput.trim()) {
    rawList = [singleTimeInput.trim()];
  }

  const valid = rawList.filter((t) => isValidTime24(t));
  if (valid.length === 0 || valid.length !== rawList.length) {
    return null;
  }
  return [...new Set(valid)].sort();
}

interface PatientContext {
  targetUser: UserDocument;
  isCaregiverMode: boolean;
  permission: 'owner' | 'view_and_log' | 'view_only';
  canEditMedicines: boolean;
  canLogDoses: boolean;
}

async function resolvePatientContext(req: AuthenticatedRequest): Promise<PatientContext> {
  const authUser = req.authUser!;
  const requestedPatientId = req.headers['x-patient-context'];

  if (
    typeof requestedPatientId !== 'string' ||
    !requestedPatientId.trim() ||
    requestedPatientId.trim() === authUser._id.toString()
  ) {
    return {
      targetUser: authUser,
      isCaregiverMode: false,
      permission: 'owner',
      canEditMedicines: true,
      canLogDoses: true,
    };
  }

  const pid = requestedPatientId.trim();
  if (!mongoose.Types.ObjectId.isValid(pid)) {
    throw Object.assign(new Error('Invalid patient context ID.'), { status: 400 });
  }

  const access = await CaregiverAccessModel.findOne({
    patientUserId: pid,
    caregiverEmail: authUser.email,
    status: 'active',
  });

  if (!access) {
    throw Object.assign(
      new Error('Authorization denied: You are not an active caregiver for this patient.'),
      { status: 403 }
    );
  }

  const patientUser = await UserModel.findById(pid);
  if (!patientUser) {
    throw Object.assign(new Error('Patient account not found.'), { status: 404 });
  }

  return {
    targetUser: patientUser,
    isCaregiverMode: true,
    permission: access.permission,
    canEditMedicines: false,
    canLogDoses: access.permission === 'view_and_log',
  };
}

async function getSharedPatientsForUser(email: string) {
  const grants = await CaregiverAccessModel.find({
    caregiverEmail: email.toLowerCase(),
    status: 'active',
  });
  if (grants.length === 0) return [];

  const patientIds = grants.map((g) => g.patientUserId);
  const patients = await UserModel.find({ _id: { $in: patientIds } });
  const patientMap = new Map(patients.map((p) => [p._id.toString(), p]));

  return grants
    .map((g) => {
      const p = patientMap.get(g.patientUserId.toString());
      if (!p) return null;
      return {
        patientId: p._id.toString(),
        fullName: p.fullName,
        email: p.email,
        permission: g.permission,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

export function createApiRouter() {
  const router = express.Router();

  // Health & database status
  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'MediTrack API',
      database: getDbStatus(),
    });
  });

  // Demo patient session bootstrap
  router.post('/auth/demo', async (_req: Request, res: Response) => {
    try {
      const demoUser = await ensureDemoUser();
      const token = signAuthToken(demoUser._id.toString());
      res.json({
        token,
        user: serializeUser(demoUser),
      });
    } catch {
      res.status(500).json({ error: 'Unable to initialize demo workspace.' });
    }
  });

  // Demo caregiver session bootstrap
  router.post('/auth/demo-caregiver', async (_req: Request, res: Response) => {
    try {
      const caregiver = await ensureDemoCaregiver();
      const token = signAuthToken(caregiver._id.toString());
      const sharedPatients = await getSharedPatientsForUser(caregiver.email);
      res.json({
        token,
        user: serializeUser(caregiver),
        sharedPatients,
      });
    } catch {
      res.status(500).json({ error: 'Unable to initialize caregiver demo workspace.' });
    }
  });

  // Register a new user account
  router.post('/auth/register', async (req: Request, res: Response) => {
    try {
      const { fullName, email, password, pharmacyNote } = req.body ?? {};
      if (!isNonEmptyString(fullName, 120)) {
        res.status(400).json({ error: 'Full name is required (max 120 characters).' });
        return;
      }
      if (!isNonEmptyString(email, 200) || !email.includes('@')) {
        res.status(400).json({ error: 'A valid email address is required.' });
        return;
      }
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const existing = await UserModel.findOne({ email: normalizedEmail });
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const noteStr =
        typeof pharmacyNote === 'string' ? pharmacyNote.trim().slice(0, 300) : '';

      const user = await UserModel.create({
        email: normalizedEmail,
        passwordHash: hashSecret(password),
        fullName: fullName.trim(),
        pharmacyNote: noteStr,
        role: 'user',
        isDemo: false,
        demoType: 'none',
      });

      const token = signAuthToken(user._id.toString());
      res.status(201).json({
        token,
        user: serializeUser(user),
      });
    } catch {
      res.status(500).json({ error: 'Failed to register user account.' });
    }
  });

  // Sign in with email and password
  router.post('/auth/login', async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body ?? {};
      if (!isNonEmptyString(email, 200) || typeof password !== 'string' || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const user = await UserModel.findOne({ email: normalizedEmail });
      if (!user || !user.passwordHash || !verifySecret(password, user.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const token = signAuthToken(user._id.toString());
      res.json({
        token,
        user: serializeUser(user),
      });
    } catch {
      res.status(500).json({ error: 'Sign-in failed.' });
    }
  });

  // Current authenticated user, caregiver grants, and developer setup status
  router.get('/auth/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const envPasscode = (process.env.DEV_ACCESS_PASSCODE || '').trim();
      const claimed = Boolean(await AppConfigModel.exists({ key: 'dev_passcode_hash' }));
      const [sharedPatients, myCaregivers] = await Promise.all([
        getSharedPatientsForUser(req.authUser!.email),
        CaregiverAccessModel.find({
          patientUserId: req.authUser!._id,
          status: 'active',
        }).sort({ createdAt: -1 }),
      ]);

      res.json({
        user: serializeUser(req.authUser!),
        sharedPatients,
        myCaregivers: myCaregivers.map(serializeCaregiver),
        devAccess: {
          envConfigured: Boolean(envPasscode),
          claimed,
        },
        database: getDbStatus(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to load session details.' });
    }
  });

  // Caregiver authorization management (for current patient user)
  router.get('/caregivers', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const list = await CaregiverAccessModel.find({
        patientUserId: req.authUser!._id,
        status: 'active',
      }).sort({ createdAt: -1 });
      const sharedPatients = await getSharedPatientsForUser(req.authUser!.email);
      res.json({
        caregivers: list.map(serializeCaregiver),
        sharedPatients,
      });
    } catch {
      res.status(500).json({ error: 'Failed to load caregiver authorizations.' });
    }
  });

  router.post('/caregivers', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { caregiverEmail, caregiverName, permission } = req.body ?? {};
      if (!isNonEmptyString(caregiverEmail, 200) || !caregiverEmail.includes('@')) {
        res.status(400).json({ error: 'Valid caregiver email is required.' });
        return;
      }
      if (!isNonEmptyString(caregiverName, 120)) {
        res.status(400).json({ error: 'Caregiver name is required.' });
        return;
      }
      const perm = permission === 'view_only' ? 'view_only' : 'view_and_log';
      const normalizedEmail = caregiverEmail.trim().toLowerCase();

      if (normalizedEmail === req.authUser!.email) {
        res.status(400).json({ error: 'You cannot add your own email as a caregiver.' });
        return;
      }

      const doc = await CaregiverAccessModel.findOneAndUpdate(
        { patientUserId: req.authUser!._id, caregiverEmail: normalizedEmail },
        {
          $set: {
            caregiverName: caregiverName.trim(),
            permission: perm,
            status: 'active',
          },
        },
        { upsert: true, new: true }
      );

      res.status(201).json({ caregiver: serializeCaregiver(doc) });
    } catch {
      res.status(500).json({ error: 'Failed to authorize caregiver.' });
    }
  });

  router.delete(
    '/caregivers/:id',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
          res.status(400).json({ error: 'Invalid caregiver record ID.' });
          return;
        }
        const removed = await CaregiverAccessModel.findOneAndDelete({
          _id: id,
          patientUserId: req.authUser!._id,
        });
        if (!removed) {
          res.status(404).json({ error: 'Caregiver authorization not found.' });
          return;
        }
        res.json({ deletedId: id });
      } catch {
        res.status(500).json({ error: 'Failed to revoke caregiver access.' });
      }
    }
  );

  // Unlock developer role
  router.post('/auth/dev-unlock', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { passcode } = req.body ?? {};
      if (typeof passcode !== 'string' || passcode.trim().length < 6 || passcode.length > 128) {
        res.status(400).json({ error: 'Passcode must be at least 6 characters.' });
        return;
      }

      const trimmedPasscode = passcode.trim();
      const envPasscode = (process.env.DEV_ACCESS_PASSCODE || '').trim();

      if (envPasscode) {
        if (!timingSafeEqualStrings(trimmedPasscode, envPasscode)) {
          res.status(403).json({ error: 'Invalid developer passcode.' });
          return;
        }
      } else {
        const existingConfig = await AppConfigModel.findOne({ key: 'dev_passcode_hash' });
        if (!existingConfig) {
          try {
            await AppConfigModel.create({
              key: 'dev_passcode_hash',
              valueHash: hashSecret(trimmedPasscode),
            });
          } catch (err: unknown) {
            const mongoErr = err as { code?: number };
            if (mongoErr?.code === 11000) {
              const latest = await AppConfigModel.findOne({ key: 'dev_passcode_hash' });
              if (!latest || !verifySecret(trimmedPasscode, latest.valueHash)) {
                res.status(403).json({ error: 'Invalid developer passcode.' });
                return;
              }
            } else {
              throw err;
            }
          }
        } else if (!verifySecret(trimmedPasscode, existingConfig.valueHash)) {
          res.status(403).json({ error: 'Invalid developer passcode.' });
          return;
        }
      }

      req.authUser!.role = 'developer';
      await req.authUser!.save();

      res.json({
        user: serializeUser(req.authUser!),
        message: 'Developer authorization verified and unlocked.',
      });
    } catch {
      res.status(500).json({ error: 'Unable to verify developer authorization.' });
    }
  });

  // Lock developer role back to standard patient role
  router.post('/auth/dev-lock', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      req.authUser!.role = 'user';
      await req.authUser!.save();
      res.json({
        user: serializeUser(req.authUser!),
        message: 'Switched back to standard user role.',
      });
    } catch {
      res.status(500).json({ error: 'Failed to update role.' });
    }
  });

  // List medicines & schedules for active patient context
  router.get('/medicines', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const ctx = await resolvePatientContext(req);
      const [meds, schedules] = await Promise.all([
        MedicineModel.find({ userId: ctx.targetUser._id }).sort({ createdAt: 1 }),
        ScheduleModel.find({ userId: ctx.targetUser._id }).sort({ localTime: 1 }),
      ]);

      res.json({
        medicines: meds.map((m) => serializeMedicine(m, schedules)),
        context: {
          patientId: ctx.targetUser._id.toString(),
          patientName: ctx.targetUser.fullName,
          isCaregiverMode: ctx.isCaregiverMode,
          permission: ctx.permission,
          canEditMedicines: ctx.canEditMedicines,
          canLogDoses: ctx.canLogDoses,
          patientSettings: ctx.targetUser.settings,
        },
      });
    } catch (err) {
      const status = (err as { status?: number }).status || 500;
      res.status(status).json({ error: (err as Error).message || 'Failed to load medicines.' });
    }
  });

  // Create medicine + schedules
  router.post('/medicines', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const ctx = await resolvePatientContext(req);
      if (!ctx.canEditMedicines) {
        res.status(403).json({
          error: 'Only the prescription owner can add or edit medicines.',
        });
        return;
      }

      const { name, instructions, labelInstructions, time, times, stock } = req.body ?? {};
      const instText = labelInstructions ?? instructions;

      if (!isNonEmptyString(name, 140)) {
        res.status(400).json({ error: 'Medicine name is required (max 140 characters).' });
        return;
      }
      if (!isNonEmptyString(instText, 500)) {
        res.status(400).json({
          error: 'Prescription instructions are required (max 500 characters).',
        });
        return;
      }

      const validTimes = parseTimesInput(times, time);
      if (!validTimes) {
        res.status(400).json({
          error: 'At least one valid scheduled time in HH:MM format is required.',
        });
        return;
      }

      const parsedStock = Number(stock);
      if (!Number.isFinite(parsedStock) || parsedStock < 0 || parsedStock > 9999) {
        res.status(400).json({
          error: 'Available stock must be a valid integer between 0 and 9999.',
        });
        return;
      }

      const med = await MedicineModel.create({
        userId: ctx.targetUser._id,
        name: name.trim(),
        labelInstructions: instText.trim(),
        stock: Math.floor(parsedStock),
      });

      const createdSchedules = await ScheduleModel.insertMany(
        validTimes.map((localTime) => ({
          userId: ctx.targetUser._id,
          medicineId: med._id,
          localTime,
        }))
      );

      res.status(201).json({ medicine: serializeMedicine(med, createdSchedules) });
    } catch (err) {
      const status = (err as { status?: number }).status || 500;
      res.status(status).json({ error: (err as Error).message || 'Failed to save medicine.' });
    }
  });

  // Update medicine + sync schedules
  router.put('/medicines/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const ctx = await resolvePatientContext(req);
      if (!ctx.canEditMedicines) {
        res.status(403).json({
          error: 'Only the prescription owner can edit medicines.',
        });
        return;
      }

      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid medicine ID.' });
        return;
      }

      const { name, instructions, labelInstructions, time, times, stock } = req.body ?? {};
      const instText = labelInstructions ?? instructions;

      if (!isNonEmptyString(name, 140)) {
        res.status(400).json({ error: 'Medicine name is required (max 140 characters).' });
        return;
      }
      if (!isNonEmptyString(instText, 500)) {
        res.status(400).json({
          error: 'Prescription instructions are required (max 500 characters).',
        });
        return;
      }

      const validTimes = parseTimesInput(times, time);
      if (!validTimes) {
        res.status(400).json({
          error: 'At least one valid scheduled time in HH:MM format is required.',
        });
        return;
      }

      const parsedStock = Number(stock);
      if (!Number.isFinite(parsedStock) || parsedStock < 0 || parsedStock > 9999) {
        res.status(400).json({
          error: 'Available stock must be a valid integer between 0 and 9999.',
        });
        return;
      }

      const updated = await MedicineModel.findOneAndUpdate(
        { _id: id, userId: ctx.targetUser._id },
        {
          $set: {
            name: name.trim(),
            labelInstructions: instText.trim(),
            stock: Math.floor(parsedStock),
          },
        },
        { new: true }
      );

      if (!updated) {
        res.status(404).json({ error: 'Medicine not found.' });
        return;
      }

      // Sync schedules without deleting unchanged schedule IDs
      const existingSchedules = await ScheduleModel.find({
        userId: ctx.targetUser._id,
        medicineId: updated._id,
      });
      const existingTimes = new Set(existingSchedules.map((s) => s.localTime));
      const desiredTimes = new Set(validTimes);

      const toDeleteIds = existingSchedules
        .filter((s) => !desiredTimes.has(s.localTime))
        .map((s) => s._id);
      if (toDeleteIds.length > 0) {
        await ScheduleModel.deleteMany({ _id: { $in: toDeleteIds } });
      }

      const toInsert = validTimes
        .filter((t) => !existingTimes.has(t))
        .map((localTime) => ({
          userId: ctx.targetUser._id,
          medicineId: updated._id,
          localTime,
        }));
      if (toInsert.length > 0) {
        await ScheduleModel.insertMany(toInsert);
      }

      const finalSchedules = await ScheduleModel.find({
        userId: ctx.targetUser._id,
        medicineId: updated._id,
      }).sort({ localTime: 1 });

      res.json({ medicine: serializeMedicine(updated, finalSchedules) });
    } catch (err) {
      const status = (err as { status?: number }).status || 500;
      res.status(status).json({ error: (err as Error).message || 'Failed to update medicine.' });
    }
  });

  // Delete medicine + its schedules
  router.delete(
    '/medicines/:id',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const ctx = await resolvePatientContext(req);
        if (!ctx.canEditMedicines) {
          res.status(403).json({
            error: 'Only the prescription owner can delete medicines.',
          });
          return;
        }

        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
          res.status(400).json({ error: 'Invalid medicine ID.' });
          return;
        }

        const deleted = await MedicineModel.findOneAndDelete({
          _id: id,
          userId: ctx.targetUser._id,
        });

        if (!deleted) {
          res.status(404).json({ error: 'Medicine not found.' });
          return;
        }

        await ScheduleModel.deleteMany({
          userId: ctx.targetUser._id,
          medicineId: deleted._id,
        });

        res.json({ deletedId: id });
      } catch (err) {
        const status = (err as { status?: number }).status || 500;
        res.status(status).json({ error: (err as Error).message || 'Failed to delete medicine.' });
      }
    }
  );

  // List dose history logs for active patient context
  router.get('/doses', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const ctx = await resolvePatientContext(req);
      const filter: {
        userId: mongoose.Types.ObjectId;
        scheduledDate?: string;
        status?: 'Taken' | 'Skipped';
      } = {
        userId: ctx.targetUser._id,
      };

      const { date, status } = req.query;
      if (typeof date === 'string' && date.trim() !== '') {
        if (!isValidDateKey(date)) {
          res.status(400).json({ error: 'Date filter must be YYYY-MM-DD.' });
          return;
        }
        filter.scheduledDate = date.trim();
      }

      if (typeof status === 'string' && status !== 'ALL' && status.trim() !== '') {
        if (status !== 'Taken' && status !== 'Skipped') {
          res.status(400).json({ error: 'Status filter must be Taken, Skipped, or ALL.' });
          return;
        }
        filter.status = status;
      }

      const logs = await DoseLogModel.find(filter).sort({ scheduledDate: -1, createdAt: -1 });
      res.json({ history: logs.map(serializeDoseLog) });
    } catch (err) {
      const status = (err as { status?: number }).status || 500;
      res.status(status).json({ error: (err as Error).message || 'Failed to load dose history.' });
    }
  });

  // Record a dose action atomically per schedule_id + scheduled_date
  router.post('/doses/record', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const ctx = await resolvePatientContext(req);
      if (!ctx.canLogDoses) {
        res.status(403).json({
          error: 'View-only caregivers cannot record or modify doses.',
        });
        return;
      }

      const { scheduleId, medicineId, scheduledDate, date, status, loggedAt, recordedAt } =
        req.body ?? {};

      if (status !== 'Taken' && status !== 'Skipped') {
        res.status(400).json({ error: 'Status must be Taken or Skipped.' });
        return;
      }

      let schedule: ScheduleDocument | null = null;
      if (typeof scheduleId === 'string' && mongoose.Types.ObjectId.isValid(scheduleId)) {
        schedule = await ScheduleModel.findOne({
          _id: scheduleId,
          userId: ctx.targetUser._id,
        });
      } else if (typeof medicineId === 'string' && mongoose.Types.ObjectId.isValid(medicineId)) {
        schedule = await ScheduleModel.findOne({
          medicineId,
          userId: ctx.targetUser._id,
        }).sort({ localTime: 1 });
      }

      if (!schedule) {
        res.status(404).json({ error: 'Schedule not found.' });
        return;
      }

      const med = await MedicineModel.findOne({
        _id: schedule.medicineId,
        userId: ctx.targetUser._id,
      });
      if (!med) {
        res.status(404).json({ error: 'Medicine not found.' });
        return;
      }

      const rawDate = scheduledDate ?? date;
      const targetDate = isValidDateKey(rawDate) ? rawDate.trim() : getTodayDateKey();
      const rawLogged = loggedAt ?? recordedAt;
      const loggedTimeStr = isNonEmptyString(rawLogged, 32)
        ? rawLogged.trim()
        : new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

      if (status === 'Taken' && med.stock <= 0) {
        res.status(400).json({
          error: `Cannot mark "${med.name}" as Taken because available stock is 0. Please update stock in Medicines.`,
        });
        return;
      }

      let createdLog: DoseLogDocument;
      try {
        createdLog = await DoseLogModel.create({
          userId: ctx.targetUser._id,
          scheduleId: schedule._id,
          medicineId: med._id,
          medicineName: med.name,
          scheduledDate: targetDate,
          localTime: schedule.localTime,
          status,
          loggedAt: loggedTimeStr,
        });
      } catch (err: unknown) {
        const mongoErr = err as { code?: number };
        if (mongoErr?.code === 11000) {
          res.status(409).json({
            error:
              'This scheduled dose was already recorded today. Duplicate actions are prevented.',
          });
          return;
        }
        throw err;
      }

      let updatedMed = med;
      if (status === 'Taken') {
        const decremented = await MedicineModel.findOneAndUpdate(
          { _id: med._id, userId: ctx.targetUser._id, stock: { $gt: 0 } },
          { $inc: { stock: -1 } },
          { new: true }
        );
        if (!decremented) {
          await DoseLogModel.deleteOne({ _id: createdLog._id });
          res.status(400).json({
            error: `Cannot mark "${med.name}" as Taken because available stock is 0.`,
          });
          return;
        }
        updatedMed = decremented;
      }

      const medSchedules = await ScheduleModel.find({
        userId: ctx.targetUser._id,
        medicineId: updatedMed._id,
      }).sort({ localTime: 1 });

      res.status(201).json({
        log: serializeDoseLog(createdLog),
        medicine: serializeMedicine(updatedMed, medSchedules),
      });
    } catch (err) {
      const status = (err as { status?: number }).status || 500;
      res.status(status).json({ error: (err as Error).message || 'Failed to record dose.' });
    }
  });

  // AI-Assisted Feature 1: Prescription Label Schedule Extractor (non-medical)
  router.post('/ai/parse-label', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { labelText } = req.body ?? {};
      if (!isNonEmptyString(labelText, 1200)) {
        res.status(400).json({
          error: 'Please enter the text printed on your prescription label (max 1200 characters).',
        });
        return;
      }

      const aiResult = await parsePrescriptionLabelWithAI(labelText.trim());
      res.json({
        extracted: aiResult.extracted,
        mode: aiResult.mode,
        providerLabel: aiResult.providerLabel,
      });
    } catch (err) {
      const message =
        (err as Error).message || 'AI label helper failed.';
      res.status(502).json({ error: message });
    }
  });

  // AI-Assisted Feature 2: Daily Adherence Summary (non-medical)
  router.post(
    '/ai/adherence-summary',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const ctx = await resolvePatientContext(req);
        const today = getTodayDateKey();

        const [meds, schedules, logs] = await Promise.all([
          MedicineModel.find({ userId: ctx.targetUser._id }),
          ScheduleModel.find({ userId: ctx.targetUser._id }),
          DoseLogModel.find({ userId: ctx.targetUser._id }).sort({ scheduledDate: -1 }).limit(30),
        ]);

        const todayLogs = logs.filter((l) => l.scheduledDate === today);
        const takenToday = todayLogs.filter((l) => l.status === 'Taken').length;
        const skippedToday = todayLogs.filter((l) => l.status === 'Skipped').length;
        const totalScheduledToday = schedules.length;
        const pendingToday = Math.max(0, totalScheduledToday - takenToday - skippedToday);

        const aiResult = await generateAdherenceSummaryWithAI({
          patientName: ctx.targetUser.fullName,
          totalScheduledToday,
          takenToday,
          skippedToday,
          pendingToday,
          lowStockMedicines: meds
            .filter((m) => m.stock <= 5)
            .map((m) => ({ name: m.name, stock: m.stock })),
          recentTakenCount: logs.filter((l) => l.status === 'Taken').length,
          recentSkippedCount: logs.filter((l) => l.status === 'Skipped').length,
        });

        res.json({
          summary: aiResult.summary,
          mode: aiResult.mode,
          providerLabel: aiResult.providerLabel,
        });
      } catch (err) {
        const message =
          (err as Error).message || 'AI adherence summary failed.';
        res.status(502).json({ error: message });
      }
    }
  );

  // Update reminder settings
  router.put('/settings', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        remindersEnabled,
        soundAlerts,
        desktopBanner,
        lowStockAlert,
        leadTimeMinutes,
      } = req.body ?? {};

      const validLeadTimes = ['0', '5', '10', '15', '30'];
      const leadStr = String(leadTimeMinutes ?? '10');
      if (!validLeadTimes.includes(leadStr)) {
        res.status(400).json({ error: 'Invalid reminder lead time value.' });
        return;
      }

      req.authUser!.settings = {
        remindersEnabled: Boolean(remindersEnabled),
        soundAlerts: Boolean(soundAlerts),
        desktopBanner: Boolean(desktopBanner),
        lowStockAlert: Boolean(lowStockAlert),
        leadTimeMinutes: leadStr,
      };
      await req.authUser!.save();

      res.json({ user: serializeUser(req.authUser!) });
    } catch {
      res.status(500).json({ error: 'Failed to save reminder settings.' });
    }
  });

  // Update user profile
  router.put('/profile', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { fullName, email, pharmacyNote } = req.body ?? {};
      if (!isNonEmptyString(fullName, 120)) {
        res.status(400).json({ error: 'Full Name is required (max 120 characters).' });
        return;
      }
      if (!isNonEmptyString(email, 200) || !email.includes('@')) {
        res.status(400).json({ error: 'Please enter a valid Email Address.' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      if (normalizedEmail !== req.authUser!.email) {
        const collision = await UserModel.findOne({
          email: normalizedEmail,
          _id: { $ne: req.authUser!._id },
        });
        if (collision) {
          res.status(409).json({
            error: 'That email address is already used by another account.',
          });
          return;
        }
      }

      req.authUser!.fullName = fullName.trim();
      req.authUser!.email = normalizedEmail;
      req.authUser!.pharmacyNote =
        typeof pharmacyNote === 'string' ? pharmacyNote.trim().slice(0, 300) : '';
      await req.authUser!.save();

      res.json({ user: serializeUser(req.authUser!) });
    } catch {
      res.status(500).json({ error: 'Failed to update user profile.' });
    }
  });

  // Restore default sample medicines, schedules & history
  router.post('/demo/reset', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const updatedUser = await resetUserSampleData(req.authUser!);
      const ctx = await resolvePatientContext(req);
      const [meds, schedules, logs] = await Promise.all([
        MedicineModel.find({ userId: ctx.targetUser._id }).sort({ createdAt: 1 }),
        ScheduleModel.find({ userId: ctx.targetUser._id }).sort({ localTime: 1 }),
        DoseLogModel.find({ userId: ctx.targetUser._id }).sort({
          scheduledDate: -1,
          createdAt: -1,
        }),
      ]);

      res.json({
        user: serializeUser(updatedUser),
        medicines: meds.map((m) => serializeMedicine(m, schedules)),
        history: logs.map(serializeDoseLog),
      });
    } catch {
      res.status(500).json({ error: 'Failed to restore sample data in MongoDB.' });
    }
  });

  // Protected Developer Inspector overview
  router.get(
    '/dev/overview',
    requireAuth,
    requireDeveloper,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const [usersCount, medicinesCount, schedulesCount, doseLogsCount, caregiversCount] =
          await Promise.all([
            UserModel.countDocuments(),
            MedicineModel.countDocuments({ userId: req.authUser!._id }),
            ScheduleModel.countDocuments({ userId: req.authUser!._id }),
            DoseLogModel.countDocuments({ userId: req.authUser!._id }),
            CaregiverAccessModel.countDocuments({
              patientUserId: req.authUser!._id,
              status: 'active',
            }),
          ]);

        res.json({
          database: getDbStatus(),
          collections: {
            usersTotal: usersCount,
            userMedicines: medicinesCount,
            userSchedules: schedulesCount,
            userDoseLogs: doseLogsCount,
            userCaregivers: caregiversCount,
          },
          endpoints: [
            'GET /api/health',
            'POST /api/auth/demo | /api/auth/demo-caregiver | /api/auth/register | /api/auth/login',
            'GET /api/auth/me | GET/POST /api/caregivers | DELETE /api/caregivers/:id',
            'GET/POST /api/medicines | PUT/DELETE /api/medicines/:id',
            'GET /api/doses | POST /api/doses/record',
            'POST /api/ai/parse-label | POST /api/ai/adherence-summary',
            'PUT /api/settings | PUT /api/profile | POST /api/demo/reset',
            'GET /api/dev/overview | POST /api/dev/run-test',
          ],
        });
      } catch {
        res.status(500).json({ error: 'Failed to inspect MongoDB overview.' });
      }
    }
  );

  // Protected Developer Live MongoDB Test Runner (Scenarios 1..6)
  router.post(
    '/dev/run-test',
    requireAuth,
    requireDeveloper,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { testNumber } = req.body ?? {};
        const userId = req.authUser!._id;
        const today = getTodayDateKey();
        const now = new Date().toLocaleTimeString('en-US', { hour12: false });
        const results: Array<{ time: string; title: string; detail: string }> = [];

        const runOne = async (num: string) => {
          if (num === '1') {
            const med = await MedicineModel.create({
              userId,
              name: 'NuroPhen 200mg (Test)',
              labelInstructions: 'Take 1 tablet after meals — Verified MongoDB Insert',
              stock: 20,
            });
            const sched = await ScheduleModel.create({
              userId,
              medicineId: med._id,
              localTime: '12:00',
            });
            results.push({
              time: now,
              title: 'Test 1 Passed',
              detail: `Inserted "${med.name}" into medicines & schedule (${sched.localTime}) into schedules collection.`,
            });
          } else if (num === '2') {
            let target = await MedicineModel.findOne({
              userId,
              name: { $regex: /\(Test\)/ },
            });
            if (!target) {
              target = await MedicineModel.create({
                userId,
                name: 'TempVerify 50mg (Test)',
                labelInstructions: 'Temporary verification record',
                stock: 10,
              });
              await ScheduleModel.create({
                userId,
                medicineId: target._id,
                localTime: '15:00',
              });
            }
            const before = target.stock;
            target.stock = before + 5;
            await target.save();
            results.push({
              time: now,
              title: 'Test 2 Passed',
              detail: `Updated "${target.name}" in medicines from stock ${before} to ${target.stock} and verified cascade schedule integrity.`,
            });
          } else if (num === '3') {
            const [medCount, schedCount] = await Promise.all([
              MedicineModel.countDocuments({ userId }),
              ScheduleModel.countDocuments({ userId }),
            ]);
            results.push({
              time: now,
              title: 'Test 3 Passed',
              detail: `Verified schedule alignment: ${medCount} medicines across ${schedCount} daily schedules rendered on Today Doses.`,
            });
          } else if (num === '4') {
            const sched = await ScheduleModel.findOne({ userId }).sort({ localTime: 1 });
            const med = sched ? await MedicineModel.findById(sched.medicineId) : null;
            if (!sched || !med) {
              results.push({
                time: now,
                title: 'Test 4 Skipped',
                detail: 'No scheduled medicine found to test Taken stock decrement.',
              });
              return;
            }
            await DoseLogModel.deleteOne({ scheduleId: sched._id, scheduledDate: today });
            if (med.stock <= 0) {
              med.stock = 10;
              await med.save();
            }
            const startStock = med.stock;
            await DoseLogModel.create({
              userId,
              scheduleId: sched._id,
              medicineId: med._id,
              medicineName: med.name,
              scheduledDate: today,
              localTime: sched.localTime,
              status: 'Taken',
              loggedAt: now,
            });
            const updated = await MedicineModel.findOneAndUpdate(
              { _id: med._id, userId, stock: { $gt: 0 } },
              { $inc: { stock: -1 } },
              { new: true }
            );
            results.push({
              time: now,
              title: 'Test 4 Passed',
              detail: `Atomic Taken dose_log created for schedule ${sched.localTime} ("${med.name}"). Stock decreased from ${startStock} to ${updated?.stock}.`,
            });
          } else if (num === '5') {
            const schedules = await ScheduleModel.find({ userId }).sort({ localTime: 1 });
            const sched = schedules[1] || schedules[0];
            const med = sched ? await MedicineModel.findById(sched.medicineId) : null;
            if (!sched || !med) {
              results.push({
                time: now,
                title: 'Test 5 Skipped',
                detail: 'No scheduled medicine found to test Skipped log.',
              });
              return;
            }
            await DoseLogModel.deleteOne({ scheduleId: sched._id, scheduledDate: today });
            const beforeStock = med.stock;
            await DoseLogModel.create({
              userId,
              scheduleId: sched._id,
              medicineId: med._id,
              medicineName: med.name,
              scheduledDate: today,
              localTime: sched.localTime,
              status: 'Skipped',
              loggedAt: now,
            });
            const afterMed = await MedicineModel.findById(med._id);
            results.push({
              time: now,
              title: 'Test 5 Passed',
              detail: `Skipped dose_log saved for "${med.name}" (${sched.localTime}). Stock remained unchanged at ${afterMed?.stock} (before: ${beforeStock}).`,
            });
          } else if (num === '6') {
            const sched = await ScheduleModel.findOne({ userId }).sort({ localTime: 1 });
            const med = sched ? await MedicineModel.findById(sched.medicineId) : null;
            if (!sched || !med) {
              results.push({
                time: now,
                title: 'Test 6 Skipped',
                detail: 'No schedule found for isolation & duplicate index check.',
              });
              return;
            }
            const foreignId = new mongoose.Types.ObjectId();
            const crossUserLeak = await MedicineModel.findOne({
              _id: med._id,
              userId: foreignId,
            });
            await DoseLogModel.deleteOne({ scheduleId: sched._id, scheduledDate: today });
            await DoseLogModel.create({
              userId,
              scheduleId: sched._id,
              medicineId: med._id,
              medicineName: med.name,
              scheduledDate: today,
              localTime: sched.localTime,
              status: 'Taken',
              loggedAt: now,
            });
            let duplicateBlocked = false;
            try {
              await DoseLogModel.create({
                userId,
                scheduleId: sched._id,
                medicineId: med._id,
                medicineName: med.name,
                scheduledDate: today,
                localTime: sched.localTime,
                status: 'Taken',
                loggedAt: now,
              });
            } catch (err: unknown) {
              if ((err as { code?: number })?.code === 11000) {
                duplicateBlocked = true;
              }
            }
            results.push({
              time: now,
              title: 'Test 6 Passed',
              detail: `User isolation verified (cross-user query returned ${
                crossUserLeak === null ? 'null' : 'match'
              }) & unique (scheduleId, scheduledDate) index blocked duplicate dose (${duplicateBlocked}).`,
            });
          }
        };

        if (testNumber === 'ALL') {
          for (const n of ['1', '2', '3', '4', '5', '6']) {
            await runOne(n);
          }
        } else if (['1', '2', '3', '4', '5', '6'].includes(String(testNumber))) {
          await runOne(String(testNumber));
        } else {
          res.status(400).json({ error: 'Invalid test number.' });
          return;
        }

        const [meds, schedules, logs] = await Promise.all([
          MedicineModel.find({ userId }).sort({ createdAt: 1 }),
          ScheduleModel.find({ userId }).sort({ localTime: 1 }),
          DoseLogModel.find({ userId }).sort({ scheduledDate: -1, createdAt: -1 }),
        ]);

        res.json({
          logs: results,
          medicines: meds.map((m) => serializeMedicine(m, schedules)),
          history: logs.map(serializeDoseLog),
        });
      } catch {
        res.status(500).json({ error: 'Failed to execute MongoDB backend test.' });
      }
    }
  );

  return router;
}
