# MediTrack — Medicine Reminder Application

**Objective:** Track the user's existing prescription schedule and Taken or Skipped records without recommending treatment, suggesting dosage changes, or modifying prescriptions.

## Target Users & Permissions
1. **Adults Following Prescriptions (Owner):**
   - Full access to add, edit, and delete their own prescribed medicines and daily schedule times.
   - Record daily doses as **Taken** (atomically reduces stock by 1) or **Skipped** (stock unchanged).
   - Authorize or revoke family caregivers and configure reminder preferences.
2. **Authorized Family Caregivers:**
   - Patients can grant family members access by email in **Profile & Caregivers** with one of two server-enforced permission levels:
     - `view_and_log`: View the patient's daily schedule, medicines, and dose history, and record doses as **Taken** or **Skipped**. Cannot add, edit, or delete the patient's prescribed medicines.
     - `view_only`: Read-only access to view the patient's schedule, medicines, and dose history.
   - Server-side middleware (`resolvePatientContext`) verifies an active `caregiver_access` record on every API request using the `X-Patient-Context` header.
3. **Developer / Admin Inspector (Protected):**
   - Gated behind server-side role verification (`DEV_ACCESS_PASSCODE` or first-run claimed passcode in Profile).

## MongoDB Storage & Data Model
Data is stored in MongoDB via Mongoose (`server/models.ts`):
- **`medicines`**: `id`, `user_id` (`userId`), `name`, `label_instructions` (`labelInstructions`), `stock`
- **`schedules`**: `id`, `medicine_id` (`medicineId`), `local_time` (`localTime`, 24-hour `HH:MM`, unique per medicine + time)
- **`dose_logs`**: `schedule_id` (`scheduleId`), `scheduled_date` (`scheduledDate`, `YYYY-MM-DD`), `status` (`Taken` | `Skipped`), `logged_at` (`loggedAt`) — protected by a compound unique index on `(scheduleId, scheduledDate)` so each scheduled dose can only be recorded once per day
- **`caregiver_access`**: `patientUserId`, `caregiverEmail`, `caregiverName`, `permission` (`view_and_log` | `view_only`), `status`
- **`users`**: User accounts (`scrypt`-hashed passwords), profile details, and reminder settings

### Atomic Dose & Stock Update
When `POST /api/doses/record` records a **Taken** dose:
1. Inserts the `dose_logs` document (returning `409 Conflict` if that `scheduleId` already has a log for `scheduledDate`).
2. Atomically decrements `medicines.stock` by 1 using `{ $gt: 0 }` (rolling back the log if stock is 0).
3. **Skipped** doses insert the `dose_logs` document without modifying `medicines.stock`.

## AI-Assisted Feature (API vs. Mock Disclosure)
- **Implementation:** Uses a **Labelled Assistive Mock** (`mode: "labelled-mock"`, displayed in the UI as `Labelled Assistive Mock`) implemented on the Node.js/Express backend (`server/ai.ts`). This ensures zero external API key dependencies and full compatibility with student GCP deployment permissions.
- **Endpoints:**
  - `POST /api/ai/parse-label`: Extracts medicine name, exact label instructions, daily schedule times, and quantity from prescription label text pasted by the user.
  - `POST /api/ai/adherence-summary`: Generates a 2–3 sentence factual summary of today's recorded Taken/Skipped/Pending doses and low-stock counts.
- **Safety Constraint:** Organizes user-provided schedule data only and **never** recommends treatments, suggest medications, or offer clinical advice.

## Setup & Seed Instructions

### Environment Variables (`.env`)
- `MONGODB_URI` *(optional)*: External MongoDB connection string. If omitted, the server automatically boots an embedded persistent MongoDB instance in `.mongodb-data/`.
- `DEV_ACCESS_PASSCODE` *(optional)*: Passcode to unlock the Developer & MongoDB Inspector view (if unset, a first-run passcode can be claimed in **Profile & Caregivers**).

### Commands
```bash
npm install
npm run dev       # Starts Express + MongoDB + Vite dev server on port 3000
npm run build     # Builds the production frontend bundle
npm start         # Runs the Express server in production
```

### Seed Data & Demo Accounts
On startup, `server/seed.ts` automatically seeds:
- **Sample Patient Workspace** (`ankush.demo@example.edu`): 4 sample medicines (`Aethelgard 10mg`, `LuminaTab 250mg`, `VeloCare 50mg`, `ChronoPress 5mg`), their daily schedules, and sample historical dose logs.
- **Sample Authorized Caregiver** (`caregiver.demo@example.edu`): Pre-authorized with `view_and_log` permission for Ankush Sharma. You can test switching between them in **Profile & Caregivers** or restore initial sample records anytime using **Restore Default Demo Data**.

## Six Completed Backend Test Scenarios
All 6 scenarios can be executed live against MongoDB from **Dev Testing & MongoDB Inspector**:
1. **Test 1 — Add Medicine & Schedule:** Inserts a new record into `medicines` and its time slot into `schedules`, verified via persisted query.
2. **Test 2 — Edit & Update Medicine:** Updates stock/details in `medicines` and confirms schedule integrity.
3. **Test 3 — Schedule & Dashboard Alignment:** Verifies all `medicines` and `schedules` align with the Today Doses KPI counters.
4. **Test 4 — Mark Taken (Stock -1 Exactly):** Executes atomic `POST /api/doses/record` with `Taken` and confirms `medicines.stock` decreases by exactly 1.
5. **Test 5 — Mark Skipped (Stock Unchanged):** Executes `POST /api/doses/record` with `Skipped` and confirms `medicines.stock` stays identical.
6. **Test 6 — User Isolation & Duplicate Block:** Verifies cross-user query isolation (`null` returned for unauthorized user ID) and confirms the `(scheduleId, scheduledDate)` unique index blocks duplicate same-day submissions (`E11000` / `409 Conflict`).
