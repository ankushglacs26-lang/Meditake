import type mongoose from 'mongoose';
import {
  CaregiverAccessModel,
  DoseLogModel,
  MedicineModel,
  ScheduleModel,
  UserModel,
  type UserDocument,
} from './models.ts';

function getDateKey(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const DEMO_EMAIL = 'ankush.demo@example.edu';
export const DEMO_CAREGIVER_EMAIL = 'caregiver.demo@example.edu';

const SAMPLE_MEDICINES = [
  {
    name: 'Aethelgard 10mg (Demo)',
    labelInstructions: 'Take 1 tablet after breakfast with water — Prescribed schedule',
    times: ['08:00'],
    stock: 18,
  },
  {
    name: 'LuminaTab 250mg (Demo)',
    labelInstructions: 'Take 1 capsule after lunch — Do not crush',
    times: ['13:30'],
    stock: 12,
  },
  {
    name: 'VeloCare 50mg (Demo)',
    labelInstructions: 'Take 1 tablet 30 minutes before dinner',
    times: ['19:00'],
    stock: 4,
  },
  {
    name: 'ChronoPress 5mg (Demo)',
    labelInstructions: 'Take 1 tablet at bedtime as listed on prescription label',
    times: ['21:30'],
    stock: 25,
  },
];

async function seedMedicinesAndHistoryForUser(userId: mongoose.Types.ObjectId): Promise<void> {
  const createdMeds = await MedicineModel.insertMany(
    SAMPLE_MEDICINES.map((m) => ({
      userId,
      name: m.name,
      labelInstructions: m.labelInstructions,
      stock: m.stock,
    }))
  );

  const schedulePayloads: Array<{
    userId: mongoose.Types.ObjectId;
    medicineId: mongoose.Types.ObjectId;
    localTime: string;
  }> = [];

  createdMeds.forEach((med, idx) => {
    for (const t of SAMPLE_MEDICINES[idx].times) {
      schedulePayloads.push({
        userId,
        medicineId: med._id,
        localTime: t,
      });
    }
  });

  const createdSchedules = await ScheduleModel.insertMany(schedulePayloads);

  const yesterday = getDateKey(-1);
  const twoDaysAgo = getDateKey(-2);

  await DoseLogModel.insertMany([
    {
      userId,
      scheduleId: createdSchedules[0]._id,
      medicineId: createdMeds[0]._id,
      medicineName: createdMeds[0].name,
      scheduledDate: yesterday,
      localTime: createdSchedules[0].localTime,
      status: 'Taken',
      loggedAt: '08:03 AM',
    },
    {
      userId,
      scheduleId: createdSchedules[1]._id,
      medicineId: createdMeds[1]._id,
      medicineName: createdMeds[1].name,
      scheduledDate: yesterday,
      localTime: createdSchedules[1].localTime,
      status: 'Taken',
      loggedAt: '01:35 PM',
    },
    {
      userId,
      scheduleId: createdSchedules[2]._id,
      medicineId: createdMeds[2]._id,
      medicineName: createdMeds[2].name,
      scheduledDate: yesterday,
      localTime: createdSchedules[2].localTime,
      status: 'Skipped',
      loggedAt: '07:45 PM',
    },
    {
      userId,
      scheduleId: createdSchedules[3]._id,
      medicineId: createdMeds[3]._id,
      medicineName: createdMeds[3].name,
      scheduledDate: twoDaysAgo,
      localTime: createdSchedules[3].localTime,
      status: 'Taken',
      loggedAt: '09:32 PM',
    },
  ]);
}

export async function ensureDemoUser(): Promise<UserDocument> {
  let demoUser = await UserModel.findOne({ email: DEMO_EMAIL, isDemo: true });
  if (!demoUser) {
    demoUser = await UserModel.create({
      email: DEMO_EMAIL,
      passwordHash: '',
      fullName: 'Ankush Sharma',
      pharmacyNote: 'City Care Pharmacy — Refill Desk #4 (Demo Record)',
      role: 'user',
      isDemo: true,
      demoType: 'patient',
      settings: {
        remindersEnabled: true,
        soundAlerts: true,
        desktopBanner: true,
        lowStockAlert: true,
        leadTimeMinutes: '10',
      },
    });
    await seedMedicinesAndHistoryForUser(demoUser._id);
  } else {
    // Ensure schedules exist if migrating from earlier single-collection demo state
    const scheduleCount = await ScheduleModel.countDocuments({ userId: demoUser._id });
    if (scheduleCount === 0) {
      await MedicineModel.deleteMany({ userId: demoUser._id });
      await DoseLogModel.deleteMany({ userId: demoUser._id });
      await seedMedicinesAndHistoryForUser(demoUser._id);
    }
  }

  // Ensure demo caregiver account and active caregiver authorization exist
  let caregiverUser = await UserModel.findOne({ email: DEMO_CAREGIVER_EMAIL, isDemo: true });
  if (!caregiverUser) {
    caregiverUser = await UserModel.create({
      email: DEMO_CAREGIVER_EMAIL,
      passwordHash: '',
      fullName: 'Priya Sharma (Family Caregiver)',
      pharmacyNote: 'Authorized caregiver for Ankush Sharma',
      role: 'user',
      isDemo: true,
      demoType: 'caregiver',
      settings: {
        remindersEnabled: true,
        soundAlerts: true,
        desktopBanner: true,
        lowStockAlert: true,
        leadTimeMinutes: '10',
      },
    });
  }

  await CaregiverAccessModel.updateOne(
    { patientUserId: demoUser._id, caregiverEmail: DEMO_CAREGIVER_EMAIL },
    {
      $setOnInsert: {
        patientUserId: demoUser._id,
        caregiverEmail: DEMO_CAREGIVER_EMAIL,
        caregiverName: 'Priya Sharma (Family Caregiver)',
        permission: 'view_and_log',
        status: 'active',
      },
    },
    { upsert: true }
  );

  return demoUser;
}

export async function ensureDemoCaregiver(): Promise<UserDocument> {
  await ensureDemoUser();
  const caregiver = await UserModel.findOne({ email: DEMO_CAREGIVER_EMAIL, isDemo: true });
  if (!caregiver) {
    throw new Error('Demo caregiver account unavailable.');
  }
  return caregiver;
}

export async function resetUserSampleData(user: UserDocument): Promise<UserDocument> {
  const demoUser = await ensureDemoUser();
  const targetUser = user.demoType === 'caregiver' ? demoUser : user;

  await MedicineModel.deleteMany({ userId: targetUser._id });
  await ScheduleModel.deleteMany({ userId: targetUser._id });
  await DoseLogModel.deleteMany({ userId: targetUser._id });

  targetUser.settings = {
    remindersEnabled: true,
    soundAlerts: true,
    desktopBanner: true,
    lowStockAlert: true,
    leadTimeMinutes: '10',
  };
  if (targetUser.isDemo && targetUser.demoType === 'patient') {
    targetUser.fullName = 'Ankush Sharma';
    targetUser.email = DEMO_EMAIL;
    targetUser.pharmacyNote = 'City Care Pharmacy — Refill Desk #4 (Demo Record)';
  }
  await targetUser.save();
  await seedMedicinesAndHistoryForUser(targetUser._id);
  return user;
}
