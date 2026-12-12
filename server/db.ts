import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.HIVE_DB_PATH || path.join(DATA_DIR, 'hive_fitness.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
`);

export function serverNowISO(): string {
  return new Date().toISOString();
}

export function serverTodayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysToDate(dateStr: string, days: number): string {
  const base = new Date(dateStr + 'T00:00:00.000Z');
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sequences (
      seq_key TEXT PRIMARY KEY,
      last_val INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS admin_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      role_tier TEXT NOT NULL DEFAULT 'SUPER_ADMIN',
      mobile TEXT NOT NULL DEFAULT '',
      profile_photo TEXT NOT NULL DEFAULT '',
      permissions_json TEXT NOT NULL DEFAULT '[]',
      last_login_at TEXT,
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staff_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      role_title TEXT NOT NULL DEFAULT 'Gym Staff',
      responsibilities TEXT NOT NULL DEFAULT '',
      can_trainer_duties INTEGER NOT NULL DEFAULT 0,
      permissions_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS member_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_code TEXT NOT NULL UNIQUE,
      client_id TEXT UNIQUE,
      full_name TEXT NOT NULL,
      dob TEXT NOT NULL,
      gender TEXT NOT NULL,
      mobile TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      address TEXT NOT NULL,
      profile_photo TEXT NOT NULL DEFAULT '',
      preferences_json TEXT NOT NULL DEFAULT '{}',
      password_hash TEXT NOT NULL,
      account_status TEXT NOT NULL DEFAULT 'ACTIVE',
      onboarding_step TEXT NOT NULL DEFAULT 'MEDICAL',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS medical_questionnaires (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL UNIQUE REFERENCES member_accounts(id) ON DELETE CASCADE,
      q1_ans TEXT NOT NULL, q1_details TEXT NOT NULL DEFAULT '',
      q2_ans TEXT NOT NULL, q2_details TEXT NOT NULL DEFAULT '',
      q3_ans TEXT NOT NULL, q3_details TEXT NOT NULL DEFAULT '',
      q4_ans TEXT NOT NULL, q4_details TEXT NOT NULL DEFAULT '',
      q5_ans TEXT NOT NULL, q5_details TEXT NOT NULL DEFAULT '',
      q6_ans TEXT NOT NULL, q6_details TEXT NOT NULL DEFAULT '',
      q7_ans TEXT NOT NULL, q7_details TEXT NOT NULL DEFAULT '',
      q8_ans TEXT NOT NULL, q8_details TEXT NOT NULL DEFAULT '',
      q9_ans TEXT NOT NULL, q9_details TEXT NOT NULL DEFAULT '',
      q10_ans TEXT NOT NULL, q10_details TEXT NOT NULL DEFAULT '',
      submitted_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS medical_details (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL UNIQUE REFERENCES member_accounts(id) ON DELETE CASCADE,
      height_cm REAL NOT NULL,
      starting_weight_kg REAL NOT NULL,
      current_weight_kg REAL NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS terms_acceptance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL UNIQUE REFERENCES member_accounts(id) ON DELETE CASCADE,
      accepted INTEGER NOT NULL DEFAULT 1,
      accepted_at TEXT NOT NULL,
      terms_version TEXT NOT NULL,
      privacy_version TEXT NOT NULL,
      rules_version TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS membership_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      duration_type TEXT NOT NULL DEFAULT 'MONTHLY',
      duration_months INTEGER NOT NULL DEFAULT 1,
      duration_days INTEGER NOT NULL,
      price REAL NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      benefits TEXT NOT NULL DEFAULT '',
      effective_start_date TEXT NOT NULL DEFAULT '',
      expiry_rule TEXT NOT NULL DEFAULT 'Start Date + Plan Duration',
      freeze_allowed INTEGER NOT NULL DEFAULT 1,
      max_freeze_days INTEGER NOT NULL DEFAULT 14,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_methods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      instructions TEXT NOT NULL DEFAULT '',
      requires_verification INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS gym_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS member_memberships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
      plan_id INTEGER NOT NULL REFERENCES membership_plans(id),
      plan_name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      expiry_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
      freeze_until TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
      membership_id INTEGER NOT NULL REFERENCES member_memberships(id) ON DELETE CASCADE,
      plan_id INTEGER NOT NULL REFERENCES membership_plans(id),
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION',
      transaction_ref TEXT NOT NULL,
      payment_date TEXT NOT NULL,
      verified_by_admin_id INTEGER,
      is_renewal INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      refund_amount REAL NOT NULL DEFAULT 0,
      refund_reason TEXT NOT NULL DEFAULT '',
      refunded_at TEXT,
      refunded_by_admin_id INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_number TEXT NOT NULL UNIQUE,
      payment_id INTEGER NOT NULL UNIQUE REFERENCES payments(id) ON DELETE CASCADE,
      member_id INTEGER NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
      issued_at TEXT NOT NULL,
      details_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS membership_renewals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
      previous_membership_id INTEGER,
      new_membership_id INTEGER NOT NULL REFERENCES member_memberships(id),
      plan_id INTEGER NOT NULL REFERENCES membership_plans(id),
      payment_id INTEGER NOT NULL REFERENCES payments(id),
      previous_expiry TEXT,
      new_expiry TEXT NOT NULL,
      renewed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS membership_freeze_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
      membership_id INTEGER NOT NULL REFERENCES member_memberships(id) ON DELETE CASCADE,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      reviewed_by_admin_id INTEGER,
      admin_note TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS membership_extension_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
      membership_id INTEGER NOT NULL REFERENCES member_memberships(id) ON DELETE CASCADE,
      requested_days INTEGER NOT NULL,
      new_requested_expiry TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      reviewed_by_admin_id INTEGER,
      admin_note TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS member_attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
      attendance_date TEXT NOT NULL,
      in_time TEXT NOT NULL,
      out_time TEXT,
      status TEXT NOT NULL DEFAULT 'CHECKED_IN',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staff_attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_id INTEGER NOT NULL REFERENCES staff_accounts(id) ON DELETE CASCADE,
      attendance_date TEXT NOT NULL,
      in_time TEXT NOT NULL,
      out_time TEXT,
      total_minutes INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'CHECKED_IN',
      correction_note TEXT NOT NULL DEFAULT '',
      corrected_by_admin_id INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staff_attendance_audits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_attendance_id INTEGER NOT NULL REFERENCES staff_attendance(id) ON DELETE CASCADE,
      previous_in_time TEXT NOT NULL,
      previous_out_time TEXT,
      new_in_time TEXT NOT NULL,
      new_out_time TEXT,
      reason TEXT NOT NULL,
      admin_id INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS weight_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
      day_number INTEGER NOT NULL,
      entry_date TEXT NOT NULL,
      session_type TEXT NOT NULL DEFAULT 'LEGACY',
      weight_kg REAL NOT NULL,
      recorded_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS member_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
      review_date TEXT NOT NULL,
      overall_rating INTEGER NOT NULL,
      overall_feedback TEXT NOT NULL DEFAULT '',
      cleanliness_rating INTEGER NOT NULL DEFAULT 5,
      cleanliness_feedback TEXT NOT NULL DEFAULT '',
      trainer_rating INTEGER NOT NULL DEFAULT 5,
      trainer_feedback TEXT NOT NULL DEFAULT '',
      equipment_rating INTEGER NOT NULL DEFAULT 5,
      equipment_feedback TEXT NOT NULL DEFAULT '',
      written_review TEXT NOT NULL DEFAULT '',
      is_public INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PUBLISHED',
      admin_note TEXT NOT NULL DEFAULT '',
      reviewed_by_admin_id INTEGER,
      reviewed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS weight_correction_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
      weight_entry_id INTEGER NOT NULL REFERENCES weight_history(id) ON DELETE CASCADE,
      requested_weight_kg REAL NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      reviewed_by_admin_id INTEGER,
      admin_note TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      session_date TEXT NOT NULL,
      session_time TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 20,
      workout_focus TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      coach_staff_id INTEGER REFERENCES staff_accounts(id),
      status TEXT NOT NULL DEFAULT 'SCHEDULED',
      completed_by_staff_id INTEGER,
      completed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workout_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      member_id INTEGER NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
      attended_date TEXT NOT NULL,
      checked_in_by_staff_id INTEGER REFERENCES staff_accounts(id),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE(batch_id, member_id)
    );

    CREATE TABLE IF NOT EXISTS leave_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_id INTEGER NOT NULL REFERENCES staff_accounts(id) ON DELETE CASCADE,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      total_days INTEGER NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      reviewed_by_admin_id INTEGER,
      admin_note TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS permission_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_id INTEGER NOT NULL REFERENCES staff_accounts(id) ON DELETE CASCADE,
      request_date TEXT NOT NULL,
      from_time TEXT NOT NULL,
      to_time TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      reviewed_by_admin_id INTEGER,
      admin_note TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'GENERAL',
      target_audience TEXT NOT NULL,
      recipient_role TEXT,
      recipient_id INTEGER,
      recipient_label TEXT NOT NULL DEFAULT '',
      created_by_admin_id INTEGER NOT NULL,
      delivery_status TEXT NOT NULL DEFAULT 'DELIVERED',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notification_reads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notification_id INTEGER NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
      user_role TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      read_at TEXT NOT NULL,
      UNIQUE(notification_id, user_role, user_id)
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_name TEXT NOT NULL,
      user_id_code TEXT NOT NULL,
      user_role TEXT NOT NULL,
      action_performed TEXT NOT NULL,
      previous_value TEXT NOT NULL DEFAULT '',
      updated_value TEXT NOT NULL DEFAULT '',
      related_record_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS login_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_role TEXT NOT NULL,
      user_id INTEGER,
      user_code TEXT NOT NULL DEFAULT '',
      identifier_used TEXT NOT NULL DEFAULT '',
      user_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      failure_reason TEXT NOT NULL DEFAULT '',
      ip_address TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  // Seed default configuration catalogs ONLY (no fake users, payments, attendance, or weights)
  const seqDefaults = ['MEMBER', 'CLIENT_ID', 'STAFF', 'ADMIN', 'RECEIPT'];
  const insertSeq = db.prepare('INSERT OR IGNORE INTO sequences (seq_key, last_val) VALUES (?, 0)');
  for (const key of seqDefaults) {
    insertSeq.run(key);
  }

  // Safe schema migrations for existing SQLite databases
  const adminCols = db.prepare('PRAGMA table_info(admin_accounts)').all() as Array<{ name: string }>;
  const adminColSet = new Set(adminCols.map((c) => c.name));
  if (!adminColSet.has('role_tier')) db.exec("ALTER TABLE admin_accounts ADD COLUMN role_tier TEXT NOT NULL DEFAULT 'SUPER_ADMIN'");
  if (!adminColSet.has('mobile')) db.exec("ALTER TABLE admin_accounts ADD COLUMN mobile TEXT NOT NULL DEFAULT ''");
  if (!adminColSet.has('profile_photo')) db.exec("ALTER TABLE admin_accounts ADD COLUMN profile_photo TEXT NOT NULL DEFAULT ''");
  if (!adminColSet.has('permissions_json')) db.exec("ALTER TABLE admin_accounts ADD COLUMN permissions_json TEXT NOT NULL DEFAULT '[]'");
  if (!adminColSet.has('last_login_at')) db.exec('ALTER TABLE admin_accounts ADD COLUMN last_login_at TEXT');

  const staffCols = db.prepare('PRAGMA table_info(staff_accounts)').all() as Array<{ name: string }>;
  const staffColSet = new Set(staffCols.map((c) => c.name));
  if (!staffColSet.has('permissions_json')) db.exec("ALTER TABLE staff_accounts ADD COLUMN permissions_json TEXT NOT NULL DEFAULT '[]'");

  const reviewCols = db.prepare('PRAGMA table_info(member_reviews)').all() as Array<{ name: string }>;
  const reviewColSet = new Set(reviewCols.map((c) => c.name));
  if (!reviewColSet.has('status')) db.exec("ALTER TABLE member_reviews ADD COLUMN status TEXT NOT NULL DEFAULT 'PUBLISHED'");
  if (!reviewColSet.has('admin_note')) db.exec("ALTER TABLE member_reviews ADD COLUMN admin_note TEXT NOT NULL DEFAULT ''");
  if (!reviewColSet.has('reviewed_by_admin_id')) db.exec('ALTER TABLE member_reviews ADD COLUMN reviewed_by_admin_id INTEGER');
  if (!reviewColSet.has('reviewed_at')) db.exec('ALTER TABLE member_reviews ADD COLUMN reviewed_at TEXT');

  const memberCols = db.prepare('PRAGMA table_info(member_accounts)').all() as Array<{ name: string }>;
  const memberColSet = new Set(memberCols.map((c) => c.name));
  if (!memberColSet.has('client_id')) {
    db.exec('ALTER TABLE member_accounts ADD COLUMN client_id TEXT');
  }
  if (!memberColSet.has('profile_photo')) {
    db.exec("ALTER TABLE member_accounts ADD COLUMN profile_photo TEXT NOT NULL DEFAULT ''");
  }
  if (!memberColSet.has('preferences_json')) {
    db.exec("ALTER TABLE member_accounts ADD COLUMN preferences_json TEXT NOT NULL DEFAULT '{}'");
  }
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_member_client_id ON member_accounts(client_id) WHERE client_id IS NOT NULL AND client_id != ''");

  // Backfill HIVE0001-format client_id ONLY for pre-existing members with verified payment or non-pending membership
  const membersMissingClientId = db
    .prepare(`
      SELECT m.id
      FROM member_accounts m
      WHERE (m.client_id IS NULL OR m.client_id = '')
        AND (
          EXISTS (SELECT 1 FROM payments p WHERE p.member_id = m.id AND p.payment_status = 'PAID')
          OR EXISTS (SELECT 1 FROM member_memberships mm WHERE mm.member_id = m.id AND mm.status IN ('ACTIVE', 'EXPIRED', 'FROZEN'))
        )
      ORDER BY m.id ASC
    `)
    .all() as Array<{ id: number }>;
  if (membersMissingClientId.length > 0) {
    const seqRow = db.prepare("SELECT last_val FROM sequences WHERE seq_key = 'CLIENT_ID'").get() as { last_val: number } | undefined;
    let seqVal = seqRow ? seqRow.last_val : 0;
    const existingMaxRow = db
      .prepare("SELECT MAX(CAST(substr(client_id, 5) AS INTEGER)) as max_num FROM member_accounts WHERE client_id LIKE 'HIVE%'")
      .get() as { max_num: number | null };
    if (existingMaxRow?.max_num && existingMaxRow.max_num > seqVal) {
      seqVal = existingMaxRow.max_num;
    }
    const updClientStmt = db.prepare('UPDATE member_accounts SET client_id = ? WHERE id = ?');
    for (const m of membersMissingClientId) {
      seqVal += 1;
      const cid = `HIVE${String(seqVal).padStart(4, '0')}`;
      updClientStmt.run(cid, m.id);
    }
    db.prepare("INSERT INTO sequences (seq_key, last_val) VALUES ('CLIENT_ID', ?) ON CONFLICT(seq_key) DO UPDATE SET last_val = excluded.last_val").run(seqVal);
  }

  const weightCols = db.prepare('PRAGMA table_info(weight_history)').all() as Array<{ name: string }>;
  const weightColSet = new Set(weightCols.map((c) => c.name));
  if (!weightColSet.has('session_type')) {
    db.exec("ALTER TABLE weight_history ADD COLUMN session_type TEXT NOT NULL DEFAULT 'LEGACY'");
  }
  db.exec(`
    DROP INDEX IF EXISTS idx_weight_member_date_session;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_weight_member_date_session
      ON weight_history(member_id, entry_date, session_type)
      WHERE session_type IN ('MORNING_IN', 'MORNING_OUT', 'EVENING_IN', 'EVENING_OUT', 'MORNING', 'EVENING');
  `);

  const notifCols = db.prepare('PRAGMA table_info(notifications)').all() as Array<{ name: string }>;
  const notifColSet = new Set(notifCols.map((c) => c.name));
  if (!notifColSet.has('category')) {
    db.exec("ALTER TABLE notifications ADD COLUMN category TEXT NOT NULL DEFAULT 'GENERAL'");
  }

  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_member_reviews_daily ON member_reviews(member_id, review_date)');

  const planCols = db.prepare('PRAGMA table_info(membership_plans)').all() as Array<{ name: string }>;
  const planColSet = new Set(planCols.map((c) => c.name));
  if (!planColSet.has('duration_type')) {
    db.exec("ALTER TABLE membership_plans ADD COLUMN duration_type TEXT NOT NULL DEFAULT 'MONTHLY'");
  }
  if (!planColSet.has('duration_months')) {
    db.exec('ALTER TABLE membership_plans ADD COLUMN duration_months INTEGER NOT NULL DEFAULT 1');
  }
  if (!planColSet.has('benefits')) db.exec("ALTER TABLE membership_plans ADD COLUMN benefits TEXT NOT NULL DEFAULT ''");
  if (!planColSet.has('effective_start_date')) db.exec("ALTER TABLE membership_plans ADD COLUMN effective_start_date TEXT NOT NULL DEFAULT ''");
  if (!planColSet.has('expiry_rule')) db.exec("ALTER TABLE membership_plans ADD COLUMN expiry_rule TEXT NOT NULL DEFAULT 'Start Date + Plan Duration'");

  // Backfill duration metadata on migrated rows if needed
  db.exec(`
    UPDATE membership_plans SET duration_type = 'YEARLY', duration_months = 12 WHERE duration_days >= 360 AND duration_type = 'MONTHLY';
    UPDATE membership_plans SET duration_type = 'HALF_YEARLY', duration_months = 6 WHERE duration_days >= 175 AND duration_days < 360 AND duration_type = 'MONTHLY';
    UPDATE membership_plans SET duration_type = 'QUARTERLY', duration_months = 3 WHERE duration_days >= 85 AND duration_days < 175 AND duration_type = 'MONTHLY';
  `);

  const payCols = db.prepare('PRAGMA table_info(payments)').all() as Array<{ name: string }>;
  const payColSet = new Set(payCols.map((c) => c.name));
  if (!payColSet.has('refund_amount')) db.exec('ALTER TABLE payments ADD COLUMN refund_amount REAL NOT NULL DEFAULT 0');
  if (!payColSet.has('refund_reason')) db.exec("ALTER TABLE payments ADD COLUMN refund_reason TEXT NOT NULL DEFAULT ''");
  if (!payColSet.has('refunded_at')) db.exec('ALTER TABLE payments ADD COLUMN refunded_at TEXT');
  if (!payColSet.has('refunded_by_admin_id')) db.exec('ALTER TABLE payments ADD COLUMN refunded_by_admin_id INTEGER');

  const now = serverNowISO();
  const today = serverTodayDate();
  const planCount = db.prepare('SELECT COUNT(*) as c FROM membership_plans').get() as { c: number };
  const payCount = db.prepare('SELECT COUNT(*) as c FROM payments').get() as { c: number };
  if (planCount.c === 0) {
    const insertPlan = db.prepare(`
      INSERT INTO membership_plans (
        name, duration_type, duration_months, duration_days, price, description, benefits,
        effective_start_date, expiry_rule, freeze_allowed, max_freeze_days, is_active, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    insertPlan.run(
      'Monthly Plan',
      'MONTHLY',
      1,
      30,
      1000.0,
      'Flexible 1-month full gym floor access with daily weight & attendance tracking.',
      'Full gym floor access\nFlexible batch drop-ins\nDaily weight progress tracking\nServer-verified attendance',
      today,
      '1 Month (30 Days) from Start Date',
      0,
      0,
      now
    );
    insertPlan.run(
      'Quarterly Plan',
      'QUARTERLY',
      3,
      90,
      2700.0,
      '3-month structured strength & conditioning access with freeze protection.',
      'Full gym floor & turf access\nOpen-capacity group conditioning\nUp to 10 freeze days (with Admin approval)\nPriority renewal reminders',
      today,
      '3 Months (90 Days) from Start Date',
      1,
      10,
      now
    );
    insertPlan.run(
      'Half-Yearly Plan',
      'HALF_YEARLY',
      6,
      180,
      5000.0,
      '6-month transformation membership with extended freeze allowance.',
      'Unrestricted club access\nAll flexible conditioning batches\nUp to 15 freeze days (with Admin approval)\nDetailed progress analytics',
      today,
      '6 Months (180 Days) from Start Date',
      1,
      15,
      now
    );
    insertPlan.run(
      'Yearly Plan',
      'YEARLY',
      12,
      365,
      9000.0,
      'Best-value 12-month all-access membership for year-round athletic training.',
      '365-day all-zone club access\nAll flexible group sessions\nUp to 30 freeze days (with Admin approval)\nLowest effective monthly rate',
      today,
      '12 Months (365 Days) from Start Date',
      1,
      30,
      now
    );
  } else if (payCount.c === 0) {
    // If legacy initial plans exist with zero payments, add Half-Yearly if missing and normalize duration types
    const hasHalf = db.prepare("SELECT id FROM membership_plans WHERE duration_type = 'HALF_YEARLY'").get();
    if (!hasHalf) {
      db.prepare("UPDATE membership_plans SET duration_type = 'QUARTERLY', duration_months = 3 WHERE duration_days = 90").run();
      db.prepare("UPDATE membership_plans SET duration_type = 'YEARLY', duration_months = 12 WHERE duration_days = 365").run();
    }
  }

  const pmCount = db.prepare('SELECT COUNT(*) as c FROM payment_methods').get() as { c: number };
  if (pmCount.c === 0) {
    const insertPm = db.prepare(`
      INSERT INTO payment_methods (name, instructions, requires_verification, is_active)
      VALUES (?, ?, ?, ?)
    `);
    insertPm.run('Card / Online Gateway', 'Instant payment gateway confirmation with authorization reference.', 0, 1);
    insertPm.run('UPI Instant Transfer', 'Instant UPI verification with UTR / transaction reference.', 0, 1);
    insertPm.run('Front Desk Cash', 'Pay at reception; Admin verifies receipt before activating membership.', 1, 1);
    insertPm.run('Bank Transfer (NEFT/IMPS)', 'Transfer to gym bank account; Admin verifies transaction reference.', 1, 1);
  }

  const oldDefaultFaqs = JSON.stringify([
    {
      q: 'How do I join HIVE FITNESS and activate my membership?',
      a: 'Register with your personal details, accept the club rules, complete your initial health disclosure, and choose your preferred membership plan inside the Member Portal. Your permanent Member ID is generated as soon as payment is verified.',
    },
    {
      q: 'What are the official gym opening hours?',
      a: 'HIVE FITNESS operates daily with server-verified check-in hours configured by management (default 05:30 AM to 10:30 PM).',
    },
    {
      q: 'How does the daily four-entry weight tracking system work?',
      a: 'Active members can log Morning IN (Pre-Workout), Morning OUT (Post-Workout), Evening IN (Pre-Workout), and Evening OUT (Post-Workout) weights inside their portal during active submission windows.',
    },
    {
      q: 'Can beginners or women looking for lifestyle transformation join?',
      a: 'Yes. We offer structured workouts, weight loss and fat loss support, muscle building guidance, and dedicated support for women’s strength and metabolic wellness.',
    },
    {
      q: 'Can I pause or freeze my membership while travelling?',
      a: 'Quarterly, Half-Yearly, and Yearly plans include freeze allowances subject to Admin approval directly from your Member Portal.',
    },
  ]);

  const defaultFaqs = JSON.stringify([
    {
      q: 'Has HIVE FITNESS started operations yet?',
      a: 'HIVE FITNESS is currently in our initial brand launch stage and has not begun active operations yet. Follow @_hivefit on Instagram or message us on WhatsApp for launch announcements.',
    },
    {
      q: 'What fitness goals will HIVE FITNESS focus on?',
      a: 'We are building our brand around sustainable weight loss, body transformation, strength development, metabolic stamina, women’s wellness, and everyday lifestyle discipline.',
    },
    {
      q: 'Are memberships or pricing available right now?',
      a: 'Membership plans and pricing are not open during our pre-launch stage. We will announce details transparently once we are ready to begin.',
    },
    {
      q: 'How can I contact HIVE FITNESS or stay updated?',
      a: 'You can reach us directly by phone or WhatsApp at 9361370780, follow @_hivefit on Instagram, or email hivefitnesscenter@gmail.com.',
    },
  ]);

  const oldHeroHeading = 'YOUR FITNESS. YOUR RULES. YOUR TRANSFORMATION.';
  const newHeroHeading = 'YOUR FITNESS. YOUR DISCIPLINE. YOUR NEW BEGINNING.';
  const oldHeroBody =
    "Welcome to HIVE FITNESS – where your journey towards a stronger body, healthier lifestyle, and greater confidence begins. We believe fitness is more than just exercise. It's about building discipline, developing healthy habits, and becoming the best version of yourself.";
  const newHeroBody =
    'Welcome to HIVE FITNESS — a new fitness brand preparing to launch. Built around discipline, realistic habits, and sustainable weight management, we are shaping a supportive path toward a stronger body and healthier lifestyle.';
  const oldAboutBody =
    'We are building a fitness community that inspires people to transform their bodies and improve their lifestyles. Whether your goal is weight loss, fat loss, muscle building, or better health, we help you move towards your goals with consistency and dedication.';
  const newAboutBody =
    'HIVE FITNESS is a newly launching fitness brand created to inspire consistency, purposeful movement, and healthier daily living. As we prepare to begin our operations, our focus is clear: to build an honest, encouraging community centered on weight loss support, strength, and sustainable lifestyle habits.';

  const settingsDefaults: Array<[string, string]> = [
    ['gym_name', 'HIVE FITNESS'],
    ['gym_tagline', "DON'T JUST GET FIT. BECOME UNSTOPPABLE."],
    ['gym_slogan', 'BUILT BY DISCIPLINE. UNITED BY FITNESS.'],
    ['gym_phone', '9361370780'],
    ['gym_whatsapp', '9361370780'],
    ['gym_instagram', '@_hivefit'],
    ['gym_email', 'hivefitnesscenter@gmail.com'],
    ['gym_address', 'Initial Brand Launch'],
    ['site_show_about', 'true'],
    ['site_show_mission_vision', 'true'],
    ['site_show_programs', 'true'],
    ['site_show_health_wellness', 'true'],
    ['site_show_facilities', 'false'],
    ['site_show_plans', 'false'],
    ['site_show_why_choose', 'true'],
    ['site_show_faqs', 'true'],
    ['site_show_contact', 'true'],
    ['site_show_policies', 'false'],
    ['site_show_trainers', 'false'],
    ['site_show_reviews', 'false'],
    ['site_hero_heading', newHeroHeading],
    ['site_hero_body', newHeroBody],
    ['site_about_title', 'THE HIVE MOVEMENT'],
    ['site_about_body', newAboutBody],
    ['site_faqs_json', defaultFaqs],
    ['auto_activate_verified_payment', 'true'],
    ['expiry_reminder_enabled', 'true'],
    ['auto_review_publish', 'true'],
    ['gym_open_time', '05:30'],
    ['gym_close_time', '22:30'],
    ['renewal_reminder_days', '7'],
    ['morning_weight_start', '05:00'],
    ['morning_weight_end', '11:00'],
    ['evening_weight_start', '16:00'],
    ['evening_weight_end', '22:00'],
    ['morning_in_weight_start', '05:00'],
    ['morning_in_weight_end', '10:30'],
    ['morning_out_weight_start', '06:00'],
    ['morning_out_weight_end', '12:00'],
    ['evening_in_weight_start', '15:30'],
    ['evening_in_weight_end', '20:30'],
    ['evening_out_weight_start', '16:30'],
    ['evening_out_weight_end', '22:30'],
    ['gym_timezone_offset_minutes', '330'],
    [
      'terms_and_conditions_text',
      'Members must follow official gym hours, equipment safety rules, instructor guidance, and code of conduct. Memberships must be renewed before expiry; fees are non-refundable except where required by law.',
    ],
    [
      'privacy_policy_text',
      'Client personal, contact, and medical information is kept confidential, stored securely, accessible only to authorized management, and used strictly for legitimate gym operations.',
    ],
  ];
  const insertSetting = db.prepare('INSERT OR IGNORE INTO gym_settings (setting_key, setting_value) VALUES (?, ?)');
  for (const [k, v] of settingsDefaults) {
    insertSetting.run(k, v);
  }

  // Upgrade untouched placeholder brand/contact/launch defaults on existing databases cleanly
  db.prepare("UPDATE gym_settings SET setting_value = ? WHERE setting_key = 'gym_tagline' AND setting_value = 'Strength · Conditioning · Verified Member Tracking'").run(
    "DON'T JUST GET FIT. BECOME UNSTOPPABLE."
  );
  db.prepare("UPDATE gym_settings SET setting_value = '9361370780' WHERE setting_key = 'gym_phone' AND setting_value = '+91 98400 00000'").run();
  db.prepare("UPDATE gym_settings SET setting_value = 'hivefitnesscenter@gmail.com' WHERE setting_key = 'gym_email' AND setting_value = 'support@hivefitness.local'").run();
  db.prepare("UPDATE gym_settings SET setting_value = ? WHERE setting_key = 'site_faqs_json' AND setting_value = ?").run(defaultFaqs, oldDefaultFaqs);
  db.prepare("UPDATE gym_settings SET setting_value = ? WHERE setting_key = 'site_hero_heading' AND setting_value = ?").run(newHeroHeading, oldHeroHeading);
  db.prepare("UPDATE gym_settings SET setting_value = ? WHERE setting_key = 'site_hero_body' AND setting_value = ?").run(newHeroBody, oldHeroBody);
  db.prepare("UPDATE gym_settings SET setting_value = ? WHERE setting_key = 'site_about_body' AND setting_value = ?").run(newAboutBody, oldAboutBody);
  db.prepare("UPDATE gym_settings SET setting_value = 'Initial Brand Launch' WHERE setting_key = 'gym_address' AND setting_value = 'HIVE FITNESS Training Floor'").run();
}

export function nextSequentialCode(seqKey: 'MEMBER' | 'STAFF' | 'ADMIN' | 'RECEIPT'): string {
  const row = db.prepare('SELECT last_val FROM sequences WHERE seq_key = ?').get(seqKey) as { last_val: number } | undefined;
  const nextVal = (row ? row.last_val : 0) + 1;
  db.prepare('INSERT INTO sequences (seq_key, last_val) VALUES (?, ?) ON CONFLICT(seq_key) DO UPDATE SET last_val = excluded.last_val').run(seqKey, nextVal);
  if (seqKey === 'MEMBER') return `Member ${String(nextVal).padStart(4, '0')}`;
  if (seqKey === 'STAFF') return `STF-${String(nextVal).padStart(4, '0')}`;
  if (seqKey === 'ADMIN') return `ADMIN-${String(nextVal).padStart(4, '0')}`;
  return `RCP-${String(nextVal).padStart(5, '0')}`;
}

export function nextClientId(): string {
  const row = db.prepare("SELECT last_val FROM sequences WHERE seq_key = 'CLIENT_ID'").get() as { last_val: number } | undefined;
  const nextVal = (row ? row.last_val : 0) + 1;
  db.prepare("INSERT INTO sequences (seq_key, last_val) VALUES ('CLIENT_ID', ?) ON CONFLICT(seq_key) DO UPDATE SET last_val = excluded.last_val").run(nextVal);
  return `HIVE${String(nextVal).padStart(4, '0')}`;
}

export function logActivity(params: {
  userName: string;
  userIdCode: string;
  userRole: string;
  actionPerformed: string;
  previousValue?: string;
  updatedValue?: string;
  relatedRecordId?: string;
}): void {
  db.prepare(`
    INSERT INTO activity_logs (user_name, user_id_code, user_role, action_performed, previous_value, updated_value, related_record_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.userName,
    params.userIdCode,
    params.userRole,
    params.actionPerformed,
    params.previousValue ?? '',
    params.updatedValue ?? '',
    params.relatedRecordId ?? '',
    serverNowISO()
  );
}

export function syncExpiredMemberships(): void {
  const today = serverTodayDate();
  const now = serverNowISO();
  const toExpire = db.prepare(`
    SELECT mm.id, mm.member_id, mm.expiry_date, m.full_name, m.member_code
    FROM member_memberships mm
    JOIN member_accounts m ON m.id = mm.member_id
    WHERE mm.status = 'ACTIVE' AND mm.expiry_date < ?
  `).all(today) as Array<{ id: number; member_id: number; expiry_date: string; full_name: string; member_code: string }>;

  if (toExpire.length === 0) return;

  const updateStmt = db.prepare(`UPDATE member_memberships SET status = 'EXPIRED', updated_at = ? WHERE id = ?`);
  for (const row of toExpire) {
    updateStmt.run(now, row.id);
    logActivity({
      userName: row.full_name,
      userIdCode: row.member_code,
      userRole: 'SYSTEM',
      actionPerformed: 'Membership automatically marked Expired by server clock',
      previousValue: 'ACTIVE',
      updatedValue: `EXPIRED (expired ${row.expiry_date})`,
      relatedRecordId: `MS-${row.id}`,
    });
  }

  // Also unfreeze memberships whose freeze_until has passed
  const toUnfreeze = db.prepare(`
    SELECT id FROM member_memberships WHERE status = 'FROZEN' AND freeze_until IS NOT NULL AND freeze_until < ?
  `).all(today) as Array<{ id: number }>;
  for (const f of toUnfreeze) {
    db.prepare(`UPDATE member_memberships SET status = 'ACTIVE', freeze_until = NULL, updated_at = ? WHERE id = ?`).run(now, f.id);
  }
}

export function getSetting(key: string, fallback = ''): string {
  const row = db.prepare('SELECT setting_value FROM gym_settings WHERE setting_key = ?').get(key) as { setting_value: string } | undefined;
  return row ? row.setting_value : fallback;
}

export function gymCurrentHHMM(): string {
  const offsetMin = Number(getSetting('gym_timezone_offset_minutes', '330'));
  const safeOffset = Number.isFinite(offsetMin) ? offsetMin : 330;
  const shifted = new Date(Date.now() + safeOffset * 60000);
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function isTimeInWindow(currentHHMM: string, startHHMM: string, endHHMM: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(startHHMM) || !/^\d{2}:\d{2}$/.test(endHHMM)) return false;
  if (startHHMM <= endHHMM) {
    return currentHHMM >= startHHMM && currentHHMM <= endHHMM;
  }
  // Overnight wrap support
  return currentHHMM >= startHHMM || currentHHMM <= endHHMM;
}
