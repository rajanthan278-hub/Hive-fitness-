import { Router } from 'express';
import { addDaysToDate, db, getSetting, logActivity, nextClientId, nextSequentialCode, serverNowISO, serverTodayDate, syncExpiredMemberships } from '../db.ts';
import {
  defaultStaffPermissions,
  hasAdminPermission,
  hashPassword,
  parsePermissionsJson,
  requireAdminPermission,
  requireAuth,
  requireRole,
} from '../auth.ts';
import { adminCommandRouter } from './adminCommandRoutes.ts';
import { STAFF_PERMISSION_MODULES } from '../../src/types/gym.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN'));
adminRouter.use(adminCommandRouter);

const VALID_STAFF_PERMS = STAFF_PERMISSION_MODULES.map((m) => m.key);

adminRouter.get('/overview', requireAdminPermission('overview'), (_req, res) => {
  syncExpiredMemberships();
  const today = serverTodayDate();
  const monthPrefix = today.slice(0, 7);
  const sevenDaysAgo = addDaysToDate(today, -7);
  const reminderDays = Math.max(1, Number(getSetting('renewal_reminder_days', '7')) || 7);
  const reminderHorizon = addDaysToDate(today, reminderDays);

  const totalMembers = (db.prepare('SELECT COUNT(*) as c FROM member_accounts').get() as { c: number }).c;
  const activeAccountMembers = (db.prepare("SELECT COUNT(*) as c FROM member_accounts WHERE account_status = 'ACTIVE'").get() as { c: number }).c;
  const suspendedMembers = totalMembers - activeAccountMembers;
  const totalStaff = (db.prepare('SELECT COUNT(*) as c FROM staff_accounts').get() as { c: number }).c;
  const newRegistrations = (db.prepare('SELECT COUNT(*) as c FROM member_accounts WHERE substr(created_at, 1, 10) >= ?').get(sevenDaysAgo) as { c: number }).c;

  // Latest membership per member
  const latestMemberships = db
    .prepare(`
      SELECT mm.*, m.member_code, m.client_id, m.full_name, m.mobile, m.email, m.account_status
      FROM member_memberships mm
      JOIN member_accounts m ON m.id = mm.member_id
      INNER JOIN (
        SELECT member_id, MAX(id) as max_id FROM member_memberships GROUP BY member_id
      ) latest ON latest.max_id = mm.id
      ORDER BY mm.expiry_date ASC
    `)
    .all() as Array<{
      id: number;
      member_id: number;
      plan_name: string;
      start_date: string;
      expiry_date: string;
      status: string;
      member_code: string;
      client_id: string | null;
      full_name: string;
      mobile: string;
      email: string;
      account_status: string;
    }>;

  const activeMemberships = latestMemberships.filter((m) => m.status === 'ACTIVE').length;
  const expiredMemberships = latestMemberships.filter((m) => m.status === 'EXPIRED').length;
  const frozenMemberships = latestMemberships.filter((m) => m.status === 'FROZEN').length;
  const expiringSoonAlerts = latestMemberships
    .filter((m) => (m.status === 'ACTIVE' && m.expiry_date >= today && m.expiry_date <= reminderHorizon) || m.status === 'EXPIRED')
    .slice(0, 12);
  const expiringSoonCount = latestMemberships.filter((m) => m.status === 'ACTIVE' && m.expiry_date >= today && m.expiry_date <= reminderHorizon).length;

  const pendingPayments = (db.prepare("SELECT COUNT(*) as c FROM payments WHERE payment_status = 'PENDING_VERIFICATION'").get() as { c: number }).c;
  const totalRevenueRow = db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE payment_status = 'PAID'").get() as { total: number };
  const monthRevenueRow = db
    .prepare("SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE payment_status = 'PAID' AND substr(payment_date, 1, 7) = ?")
    .get(monthPrefix) as { total: number };
  const dailyAttendance = (db.prepare('SELECT COUNT(*) as c FROM member_attendance WHERE attendance_date = ?').get(today) as { c: number }).c;
  const currentlyInside = (db.prepare("SELECT COUNT(*) as c FROM member_attendance WHERE status = 'CHECKED_IN'").get() as { c: number }).c;
  const monthlyAttendance = (db.prepare('SELECT COUNT(*) as c FROM member_attendance WHERE substr(attendance_date, 1, 7) = ?').get(monthPrefix) as { c: number }).c;

  const pendingLeaves = (db.prepare("SELECT COUNT(*) as c FROM leave_requests WHERE status = 'PENDING'").get() as { c: number }).c;
  const pendingPermissions = (db.prepare("SELECT COUNT(*) as c FROM permission_requests WHERE status = 'PENDING'").get() as { c: number }).c;
  const pendingFreezes = (db.prepare("SELECT COUNT(*) as c FROM membership_freeze_requests WHERE status = 'PENDING'").get() as { c: number }).c;
  const pendingExtensions = (db.prepare("SELECT COUNT(*) as c FROM membership_extension_requests WHERE status = 'PENDING'").get() as { c: number }).c;
  const pendingWeightCorrections = (db.prepare("SELECT COUNT(*) as c FROM weight_correction_requests WHERE status = 'PENDING'").get() as { c: number }).c;

  const reviewStats = db
    .prepare('SELECT COUNT(*) as c, COALESCE(AVG(overall_rating), 0) as avg_rating FROM member_reviews')
    .get() as { c: number; avg_rating: number };

  const recentReviews = db
    .prepare(`
      SELECT r.id, r.member_id, r.review_date, r.overall_rating, r.cleanliness_rating, r.trainer_rating, r.equipment_rating,
             r.written_review, r.overall_feedback, r.status, r.created_at,
             m.full_name, m.member_code, m.client_id
      FROM member_reviews r
      JOIN member_accounts m ON m.id = r.member_id
      ORDER BY r.id DESC LIMIT 5
    `)
    .all();

  const recentCheckIns = db
    .prepare(`
      SELECT ma.id, ma.attendance_date, ma.in_time, ma.out_time, ma.status,
             m.full_name, m.member_code, m.client_id
      FROM member_attendance ma
      JOIN member_accounts m ON m.id = ma.member_id
      ORDER BY ma.id DESC LIMIT 8
    `)
    .all();

  const recentActivities = db.prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 18').all();
  const recentNotifications = db.prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT 8').all();

  // Last 14 days attendance series
  const attendanceSeries: Array<{ date: string; members: number; staff: number }> = [];
  for (let i = 13; i >= 0; i--) {
    const d = addDaysToDate(today, -i);
    const mc = (db.prepare('SELECT COUNT(*) as c FROM member_attendance WHERE attendance_date = ?').get(d) as { c: number }).c;
    const sc = (db.prepare('SELECT COUNT(*) as c FROM staff_attendance WHERE attendance_date = ?').get(d) as { c: number }).c;
    attendanceSeries.push({ date: d, members: mc, staff: sc });
  }

  // Last 6 months revenue series
  const monthlyRevenueSeries: Array<{ month: string; revenue: number; count: number }> = [];
  const baseDate = new Date(today + 'T00:00:00Z');
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth() - i, 1));
    const ym = d.toISOString().slice(0, 7);
    const r = db
      .prepare("SELECT COALESCE(SUM(amount), 0) as rev, COUNT(*) as cnt FROM payments WHERE payment_status = 'PAID' AND substr(payment_date, 1, 7) = ?")
      .get(ym) as { rev: number; cnt: number };
    monthlyRevenueSeries.push({ month: ym, revenue: r.rev, count: r.cnt });
  }

  const revenueByPlan = db
    .prepare(`
      SELECT mp.name as plan_name, mp.duration_type, COALESCE(SUM(p.amount), 0) as revenue, COUNT(p.id) as payment_count
      FROM membership_plans mp
      LEFT JOIN payments p ON p.plan_id = mp.id AND p.payment_status = 'PAID'
      GROUP BY mp.id
      ORDER BY revenue DESC
    `)
    .all();

  res.json({
    serverDate: today,
    reminderDays,
    kpis: {
      totalMembers,
      activeMembers: activeAccountMembers,
      inactiveMembers: suspendedMembers,
      totalStaff,
      newRegistrations,
      activeMemberships,
      expiringSoonCount,
      expiredMemberships,
      frozenMemberships,
      pendingPayments,
      totalRevenue: totalRevenueRow.total,
      monthRevenue: monthRevenueRow.total,
      dailyAttendance,
      currentlyInside,
      monthlyAttendance,
      totalReviews: reviewStats.c,
      avgRating: Number(reviewStats.avg_rating.toFixed(2)),
      pendingLeaves,
      pendingPermissions,
      pendingFreezes,
      pendingExtensions,
      pendingWeightCorrections,
      totalPendingApprovals: pendingPayments + pendingLeaves + pendingPermissions + pendingFreezes + pendingExtensions + pendingWeightCorrections,
    },
    attendanceSeries,
    monthlyRevenueSeries,
    revenueByPlan,
    expiringAlerts: expiringSoonAlerts,
    recentReviews,
    recentCheckIns,
    recentActivities,
    recentNotifications,
  });
});

// STAFF & TRAINER MANAGEMENT
adminRouter.get('/staff', requireAdminPermission('staff'), (_req, res) => {
  const rawStaff = db
    .prepare('SELECT id, staff_code, name, email, role_title, responsibilities, can_trainer_duties, permissions_json, is_active, created_at, updated_at FROM staff_accounts ORDER BY id DESC')
    .all() as Array<Record<string, unknown>>;

  const staff = rawStaff.map((s) => {
    const parsed = parsePermissionsJson(String(s.permissions_json || '[]'), []);
    return {
      ...s,
      permissions: parsed.length > 0 ? parsed : defaultStaffPermissions(Boolean(s.can_trainer_duties)),
    };
  });

  const attendance = db
    .prepare(`
      SELECT sa.*, s.staff_code, s.name as staff_name
      FROM staff_attendance sa
      JOIN staff_accounts s ON s.id = sa.staff_id
      ORDER BY sa.id DESC LIMIT 200
    `)
    .all();
  const audits = db
    .prepare(`
      SELECT saa.*, a.name as admin_name
      FROM staff_attendance_audits saa
      JOIN admin_accounts a ON a.id = saa.admin_id
      ORDER BY saa.id DESC LIMIT 100
    `)
    .all();
  const batches = db
    .prepare(`
      SELECT b.*, s.name as coach_name, s.staff_code as coach_code,
             (SELECT COUNT(*) FROM workout_sessions ws WHERE ws.batch_id = b.id) as participant_count
      FROM batches b
      LEFT JOIN staff_accounts s ON s.id = b.coach_staff_id
      ORDER BY b.session_date DESC, b.id DESC
    `)
    .all();
  const staffActivities = db
    .prepare("SELECT * FROM activity_logs WHERE user_role = 'STAFF' ORDER BY id DESC LIMIT 80")
    .all();

  res.json({ staff, attendance, audits, batches, staffActivities });
});

adminRouter.post('/staff', requireAdminPermission('staff'), (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const roleTitle = typeof req.body?.roleTitle === 'string' ? req.body.roleTitle.trim() : 'Gym Staff';
  const responsibilities = typeof req.body?.responsibilities === 'string' ? req.body.responsibilities.trim() : '';
  const canTrainerDuties = req.body?.canTrainerDuties === true ? 1 : 0;
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const rawPerms: unknown[] = Array.isArray(req.body?.permissions)
    ? req.body.permissions
    : defaultStaffPermissions(Boolean(canTrainerDuties));
  const sanitizedPerms = Array.from(
    new Set(rawPerms.filter((p): p is string => typeof p === 'string' && VALID_STAFF_PERMS.includes(p)))
  );

  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
    res.status(400).json({ error: 'Valid name, email, and password (min 8 chars) are required.' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const dup = db.prepare('SELECT id FROM staff_accounts WHERE lower(email) = ?').get(email);
    if (dup) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'A Staff account with this email already exists.' });
      return;
    }

    const staffCode = nextSequentialCode('STAFF');
    const now = serverNowISO();
    const ins = db
      .prepare(`
        INSERT INTO staff_accounts (staff_code, name, email, role_title, responsibilities, can_trainer_duties, permissions_json, is_active, password_hash, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
      `)
      .run(
        staffCode,
        name,
        email,
        roleTitle || 'Gym Staff',
        responsibilities,
        canTrainerDuties,
        JSON.stringify(sanitizedPerms),
        hashPassword(password),
        now,
        now
      );

    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.code,
      userRole: 'ADMIN',
      actionPerformed: 'Admin created Staff account',
      updatedValue: `${staffCode} · ${name} (${canTrainerDuties ? 'Trainer-authorized' : 'Operations'})`,
      relatedRecordId: staffCode,
    });
    db.exec('COMMIT');

    res.status(201).json({ ok: true, id: Number(ins.lastInsertRowid), staffCode });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create staff' });
  }
});

adminRouter.patch('/staff/:id', requireAdminPermission('staff'), (req, res) => {
  const staffId = Number(req.params.id);
  const staff = db.prepare('SELECT * FROM staff_accounts WHERE id = ?').get(staffId) as
    | {
        id: number;
        staff_code: string;
        name: string;
        email: string;
        responsibilities: string;
        permissions_json: string;
        is_active: number;
        can_trainer_duties: number;
        role_title: string;
      }
    | undefined;
  if (!staff) {
    res.status(404).json({ error: 'Staff member not found.' });
    return;
  }

  const now = serverNowISO();
  const nextName = typeof req.body?.name === 'string' && req.body.name.trim().length >= 2 ? req.body.name.trim() : staff.name;
  const nextEmail =
    typeof req.body?.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req.body.email.trim().toLowerCase())
      ? req.body.email.trim().toLowerCase()
      : staff.email;
  const nextActive = typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : staff.is_active;
  const nextTrainer = typeof req.body?.canTrainerDuties === 'boolean' ? (req.body.canTrainerDuties ? 1 : 0) : staff.can_trainer_duties;
  const nextRoleTitle = typeof req.body?.roleTitle === 'string' && req.body.roleTitle.trim() ? req.body.roleTitle.trim() : staff.role_title;
  const nextResp = typeof req.body?.responsibilities === 'string' ? req.body.responsibilities.trim() : staff.responsibilities;
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (nextEmail !== staff.email) {
    const dup = db.prepare('SELECT id FROM staff_accounts WHERE lower(email) = ? AND id != ?').get(nextEmail, staffId);
    if (dup) {
      res.status(409).json({ error: 'Another staff account already uses this email.' });
      return;
    }
  }

  let nextPermissionsJson = staff.permissions_json;
  if (Array.isArray(req.body?.permissions)) {
    const sanitized = Array.from(
      new Set(req.body.permissions.filter((p: unknown): p is string => typeof p === 'string' && VALID_STAFF_PERMS.includes(p)))
    );
    nextPermissionsJson = JSON.stringify(sanitized);
  }

  if (newPassword && newPassword.length < 8) {
    res.status(400).json({ error: 'Reset password must be at least 8 characters.' });
    return;
  }

  if (newPassword) {
    db.prepare(
      'UPDATE staff_accounts SET name = ?, email = ?, responsibilities = ?, is_active = ?, can_trainer_duties = ?, role_title = ?, permissions_json = ?, password_hash = ?, updated_at = ? WHERE id = ?'
    ).run(nextName, nextEmail, nextResp, nextActive, nextTrainer, nextRoleTitle, nextPermissionsJson, hashPassword(newPassword), now, staffId);
  } else {
    db.prepare(
      'UPDATE staff_accounts SET name = ?, email = ?, responsibilities = ?, is_active = ?, can_trainer_duties = ?, role_title = ?, permissions_json = ?, updated_at = ? WHERE id = ?'
    ).run(nextName, nextEmail, nextResp, nextActive, nextTrainer, nextRoleTitle, nextPermissionsJson, now, staffId);
  }

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: newPassword ? 'Admin updated Staff account and reset password' : 'Admin updated Staff account',
    previousValue: `Active: ${staff.is_active}, Trainer: ${staff.can_trainer_duties}`,
    updatedValue: `Active: ${nextActive}, Trainer: ${nextTrainer}, Role: ${nextRoleTitle}`,
    relatedRecordId: staff.staff_code,
  });

  res.json({ ok: true });
});

adminRouter.post('/batches', requireAdminPermission('staff'), (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const sessionDate = typeof req.body?.sessionDate === 'string' ? req.body.sessionDate.trim() : '';
  const sessionTime = typeof req.body?.sessionTime === 'string' ? req.body.sessionTime.trim() : '';
  const capacity = Number(req.body?.capacity);
  const workoutFocus = typeof req.body?.workoutFocus === 'string' ? req.body.workoutFocus.trim() : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  const coachStaffId = req.body?.coachStaffId ? Number(req.body.coachStaffId) : null;

  if (title.length < 3 || !/^\d{4}-\d{2}-\d{2}$/.test(sessionDate) || sessionTime.length < 3 || workoutFocus.length < 3) {
    res.status(400).json({ error: 'Batch Title, Session Date, Timing, and Workout Focus are required.' });
    return;
  }
  const safeCap = Number.isInteger(capacity) && capacity >= 2 && capacity <= 200 ? capacity : 20;
  const now = serverNowISO();
  const ins = db
    .prepare(`
      INSERT INTO batches (title, session_date, session_time, capacity, workout_focus, description, coach_staff_id, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?)
    `)
    .run(title, sessionDate, sessionTime, safeCap, workoutFocus, description, coachStaffId, now);

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: 'Admin scheduled workout batch',
    updatedValue: `${title} (${sessionDate} ${sessionTime})`,
    relatedRecordId: `BCH-${ins.lastInsertRowid}`,
  });

  res.status(201).json({ ok: true, id: Number(ins.lastInsertRowid) });
});

adminRouter.post('/batches/:id/complete', requireAdminPermission('staff'), (req, res) => {
  const batchId = Number(req.params.id);
  const batch = db.prepare('SELECT id, title, status FROM batches WHERE id = ?').get(batchId) as
    | { id: number; title: string; status: string }
    | undefined;
  if (!batch) {
    res.status(404).json({ error: 'Batch not found.' });
    return;
  }
  if (batch.status === 'COMPLETED') {
    res.status(400).json({ error: 'Batch already completed.' });
    return;
  }
  const now = serverNowISO();
  db.prepare("UPDATE batches SET status = 'COMPLETED', completed_at = ? WHERE id = ?").run(now, batchId);
  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: 'Admin marked workout batch completed',
    updatedValue: batch.title,
    relatedRecordId: `BCH-${batchId}`,
  });
  res.json({ ok: true });
});

adminRouter.patch('/staff-attendance/:id', requireAdminPermission('staff'), (req, res) => {
  const attId = Number(req.params.id);
  const newInTime = typeof req.body?.inTime === 'string' ? req.body.inTime.trim() : '';
  const newOutTime = typeof req.body?.outTime === 'string' && req.body.outTime.trim() ? req.body.outTime.trim() : null;
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  const att = db
    .prepare(`
      SELECT sa.*, s.staff_code, s.name as staff_name
      FROM staff_attendance sa
      JOIN staff_accounts s ON s.id = sa.staff_id
      WHERE sa.id = ?
    `)
    .get(attId) as { id: number; in_time: string; out_time: string | null; staff_code: string; staff_name: string } | undefined;

  if (!att) {
    res.status(404).json({ error: 'Attendance record not found.' });
    return;
  }
  if (!newInTime || reason.length < 4) {
    res.status(400).json({ error: 'Valid In Time and an audit reason (min 4 chars) are required.' });
    return;
  }

  const totalMinutes = newOutTime
    ? Math.max(0, Math.round((new Date(newOutTime).getTime() - new Date(newInTime).getTime()) / 60000))
    : 0;

  try {
    db.exec('BEGIN IMMEDIATE');
    db.prepare(`
      INSERT INTO staff_attendance_audits (staff_attendance_id, previous_in_time, previous_out_time, new_in_time, new_out_time, reason, admin_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(attId, att.in_time, att.out_time, newInTime, newOutTime, reason, req.authUser!.id, serverNowISO());

    db.prepare(`
      UPDATE staff_attendance
      SET in_time = ?, out_time = ?, total_minutes = ?, status = 'CORRECTED', correction_note = ?, corrected_by_admin_id = ?
      WHERE id = ?
    `).run(newInTime, newOutTime, totalMinutes, reason, req.authUser!.id, attId);

    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.code,
      userRole: 'ADMIN',
      actionPerformed: 'Admin performed audited Staff attendance correction',
      previousValue: `In: ${att.in_time}, Out: ${att.out_time ?? 'Open'}`,
      updatedValue: `In: ${newInTime}, Out: ${newOutTime ?? 'Open'} (${reason})`,
      relatedRecordId: `SA-${attId}`,
    });

    db.exec('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Correction failed' });
  }
});

// MEMBER MANAGEMENT (Read-only on weights; Admin CANNOT create, edit, or delete Member weight entries!)
adminRouter.get('/members', requireAdminPermission('members'), (_req, res) => {
  syncExpiredMemberships();
  const members = db
    .prepare(`
      SELECT m.id, m.member_code, m.client_id, m.full_name, m.dob, m.gender, m.mobile, m.email, m.address, m.account_status, m.onboarding_step, m.created_at,
             md.height_cm, md.starting_weight_kg, md.current_weight_kg,
             mm.plan_name, mm.start_date, mm.expiry_date, mm.status as membership_status,
             (SELECT COUNT(*) FROM member_reviews mr WHERE mr.member_id = m.id) as reviews_count,
             (SELECT COALESCE(SUM(p.amount), 0) FROM payments p WHERE p.member_id = m.id AND p.payment_status = 'PAID') as total_paid
      FROM member_accounts m
      LEFT JOIN medical_details md ON md.member_id = m.id
      LEFT JOIN member_memberships mm ON mm.id = (
        SELECT id FROM member_memberships WHERE member_id = m.id ORDER BY id DESC LIMIT 1
      )
      ORDER BY m.id DESC
    `)
    .all();
  res.json({ members });
});

adminRouter.post('/members', requireAdminPermission('members'), (req, res) => {
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const dob = typeof req.body?.dob === 'string' ? req.body.dob.trim() : '';
  const gender = typeof req.body?.gender === 'string' ? req.body.gender.trim() : '';
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const onboardingStep = req.body?.skipOnboarding === true ? 'PAYMENT' : 'MEDICAL';

  if (
    fullName.length < 2 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dob) ||
    !['Male', 'Female', 'Other', 'Prefer not to say'].includes(gender) ||
    !/^[+\d][\d\s-]{6,18}$/.test(mobile) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    address.length < 5 ||
    password.length < 8
  ) {
    res.status(400).json({ error: 'Provide valid Full Name, DOB, Gender, Mobile, Email, Address, and Password (min 8 chars).' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const dupEmail = db.prepare('SELECT id FROM member_accounts WHERE lower(email) = ?').get(email);
    if (dupEmail) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'A member with this email already exists.' });
      return;
    }
    const dupMobile = db.prepare('SELECT id FROM member_accounts WHERE mobile = ?').get(mobile);
    if (dupMobile) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'A member with this mobile number already exists.' });
      return;
    }

    const memberCode = nextSequentialCode('MEMBER');
    const now = serverNowISO();
    const ins = db
      .prepare(`
        INSERT INTO member_accounts (member_code, client_id, full_name, dob, gender, mobile, email, address, password_hash, account_status, onboarding_step, created_at, updated_at)
        VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)
      `)
      .run(memberCode, fullName, dob, gender, mobile, email, address, hashPassword(password), onboardingStep, now, now);

    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.code,
      userRole: 'ADMIN',
      actionPerformed: 'Admin created Member account',
      updatedValue: `${memberCode} · ${fullName} (${email})`,
      relatedRecordId: memberCode,
    });
    db.exec('COMMIT');

    res.status(201).json({ ok: true, id: Number(ins.lastInsertRowid), memberCode });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create member' });
  }
});

adminRouter.put('/members/:id', requireAdminPermission('members'), (req, res) => {
  const memberId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM member_accounts WHERE id = ?').get(memberId) as
    | { id: number; member_code: string; full_name: string; email: string; mobile: string; account_status: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const dob = typeof req.body?.dob === 'string' ? req.body.dob.trim() : '';
  const gender = typeof req.body?.gender === 'string' ? req.body.gender.trim() : '';
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
  const accountStatus = req.body?.accountStatus === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';

  if (
    fullName.length < 2 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dob) ||
    !['Male', 'Female', 'Other', 'Prefer not to say'].includes(gender) ||
    !/^[+\d][\d\s-]{6,18}$/.test(mobile) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    address.length < 5
  ) {
    res.status(400).json({ error: 'Provide valid Full Name, DOB, Gender, Mobile, Email, and Address.' });
    return;
  }

  const dupEmail = db.prepare('SELECT id FROM member_accounts WHERE lower(email) = ? AND id != ?').get(email, memberId);
  if (dupEmail) {
    res.status(409).json({ error: 'Another member account uses this email.' });
    return;
  }
  const dupMobile = db.prepare('SELECT id FROM member_accounts WHERE mobile = ? AND id != ?').get(mobile, memberId);
  if (dupMobile) {
    res.status(409).json({ error: 'Another member account uses this mobile number.' });
    return;
  }

  db.prepare(`
    UPDATE member_accounts
    SET full_name = ?, dob = ?, gender = ?, mobile = ?, email = ?, address = ?, account_status = ?, updated_at = ?
    WHERE id = ?
  `).run(fullName, dob, gender, mobile, email, address, accountStatus, serverNowISO(), memberId);

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: 'Admin edited Member profile',
    previousValue: `${existing.full_name} (${existing.email})`,
    updatedValue: `${fullName} (${email}) · ${accountStatus}`,
    relatedRecordId: existing.member_code,
  });

  res.json({ ok: true });
});

adminRouter.post('/members/:id/reset-password', requireAdminPermission('members'), (req, res) => {
  const memberId = Number(req.params.id);
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }

  const member = db.prepare('SELECT id, member_code, full_name FROM member_accounts WHERE id = ?').get(memberId) as
    | { id: number; member_code: string; full_name: string }
    | undefined;
  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  db.prepare('UPDATE member_accounts SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    hashPassword(newPassword),
    serverNowISO(),
    memberId
  );

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: 'Admin reset Member password',
    updatedValue: `${member.member_code} (${member.full_name})`,
    relatedRecordId: member.member_code,
  });

  res.json({ ok: true });
});

adminRouter.get('/members/:id', requireAdminPermission('members'), (req, res) => {
  syncExpiredMemberships();
  const memberId = Number(req.params.id);
  const member = db
    .prepare('SELECT id, member_code, client_id, full_name, dob, gender, mobile, email, address, account_status, onboarding_step, created_at, updated_at FROM member_accounts WHERE id = ?')
    .get(memberId);
  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  const questionnaire = db.prepare('SELECT * FROM medical_questionnaires WHERE member_id = ?').get(memberId) ?? null;
  const medicalDetails = db.prepare('SELECT * FROM medical_details WHERE member_id = ?').get(memberId) ?? null;
  const termsAcceptance = db.prepare('SELECT * FROM terms_acceptance WHERE member_id = ?').get(memberId) ?? null;
  const memberships = db.prepare('SELECT * FROM member_memberships WHERE member_id = ? ORDER BY id DESC').all(memberId);
  const payments = db
    .prepare(`
      SELECT p.*, mp.name as plan_name, r.receipt_number
      FROM payments p
      JOIN membership_plans mp ON mp.id = p.plan_id
      LEFT JOIN receipts r ON r.payment_id = p.id
      WHERE p.member_id = ?
      ORDER BY p.id DESC
    `)
    .all(memberId);
  const attendance = db.prepare('SELECT * FROM member_attendance WHERE member_id = ? ORDER BY id DESC LIMIT 60').all(memberId);
  const weightHistory = db.prepare('SELECT * FROM weight_history WHERE member_id = ? ORDER BY day_number ASC, id ASC').all(memberId);
  const reviews = db.prepare('SELECT * FROM member_reviews WHERE member_id = ? ORDER BY id DESC').all(memberId);

  res.json({
    member,
    questionnaire,
    medicalDetails,
    termsAcceptance,
    memberships,
    payments,
    attendance,
    weightHistory,
    reviews,
  });
});

adminRouter.patch('/members/:id/status', requireAdminPermission('members'), (req, res) => {
  const memberId = Number(req.params.id);
  const accountStatus = req.body?.accountStatus;
  if (!['ACTIVE', 'SUSPENDED'].includes(accountStatus)) {
    res.status(400).json({ error: 'Invalid account status.' });
    return;
  }

  const member = db.prepare('SELECT id, member_code, full_name, account_status FROM member_accounts WHERE id = ?').get(memberId) as
    | { id: number; member_code: string; full_name: string; account_status: string }
    | undefined;
  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  db.prepare('UPDATE member_accounts SET account_status = ?, updated_at = ? WHERE id = ?').run(accountStatus, serverNowISO(), memberId);
  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: 'Admin updated Member account status',
    previousValue: member.account_status,
    updatedValue: accountStatus,
    relatedRecordId: member.member_code,
  });

  res.json({ ok: true });
});

// PAYMENTS, PLANS & SETTINGS
function getReportingPeriodBounds(period: string, today: string, customFrom: string, customTo: string): { from: string; to: string; label: string } {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)); // 1-12
  if (period === 'today') return { from: today, to: today, label: 'Today' };
  if (period === 'this_month') {
    return { from: `${today.slice(0, 7)}-01`, to: today, label: 'This Month' };
  }
  if (period === 'this_quarter') {
    const qStartMonth = Math.floor((month - 1) / 3) * 3 + 1;
    return { from: `${year}-${String(qStartMonth).padStart(2, '0')}-01`, to: today, label: 'This Quarter' };
  }
  if (period === 'this_half_year') {
    const hStartMonth = month <= 6 ? 1 : 7;
    return { from: `${year}-${String(hStartMonth).padStart(2, '0')}-01`, to: today, label: 'This Half-Year' };
  }
  if (period === 'this_year') {
    return { from: `${year}-01-01`, to: today, label: 'This Year' };
  }
  if (period === 'custom' && /^\d{4}-\d{2}-\d{2}$/.test(customFrom) && /^\d{4}-\d{2}-\d{2}$/.test(customTo)) {
    return { from: customFrom, to: customTo, label: `${customFrom} to ${customTo}` };
  }
  return { from: '2000-01-01', to: '2099-12-31', label: 'All Time' };
}

adminRouter.get('/payments', requireAdminPermission('payments'), (req, res) => {
  syncExpiredMemberships();
  const today = serverTodayDate();
  const period = typeof req.query.period === 'string' ? req.query.period : 'all';
  const customFrom = typeof req.query.from === 'string' ? req.query.from : '';
  const customTo = typeof req.query.to === 'string' ? req.query.to : '';
  const durationType = typeof req.query.durationType === 'string' ? req.query.durationType : '';
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';

  const bounds = getReportingPeriodBounds(period, today, customFrom, customTo);

  const periodClauses = ['substr(p.payment_date, 1, 10) BETWEEN ? AND ?'];
  const periodParams: Array<string> = [bounds.from, bounds.to];

  // Summary metrics computed over the Reporting Period (independent of status/duration table filters)
  const periodPayments = db
    .prepare(`
      SELECT p.amount, p.payment_status, p.refund_amount, mp.duration_type
      FROM payments p
      JOIN membership_plans mp ON mp.id = p.plan_id
      WHERE ${periodClauses.join(' AND ')}
    `)
    .all(...periodParams) as Array<{ amount: number; payment_status: string; refund_amount: number; duration_type: string }>;

  let totalPaymentsAmount = 0;
  let monthlyCollections = 0;
  let quarterlyCollections = 0;
  let halfYearlyCollections = 0;
  let yearlyCollections = 0;
  let pendingCount = 0;
  let pendingAmount = 0;
  let successfulCount = 0;
  let successfulAmount = 0;
  let failedCount = 0;
  let failedAmount = 0;
  let refundCount = 0;
  let refundAmount = 0;

  for (const row of periodPayments) {
    totalPaymentsAmount += row.amount;
    if (row.payment_status === 'PAID') {
      successfulCount += 1;
      successfulAmount += row.amount;
      if (row.duration_type === 'MONTHLY') monthlyCollections += row.amount;
      else if (row.duration_type === 'QUARTERLY') quarterlyCollections += row.amount;
      else if (row.duration_type === 'HALF_YEARLY') halfYearlyCollections += row.amount;
      else if (row.duration_type === 'YEARLY') yearlyCollections += row.amount;
    } else if (row.payment_status === 'PENDING_VERIFICATION') {
      pendingCount += 1;
      pendingAmount += row.amount;
    } else if (row.payment_status === 'FAILED') {
      failedCount += 1;
      failedAmount += row.amount;
    } else if (row.payment_status === 'REFUNDED') {
      refundCount += 1;
      refundAmount += row.refund_amount > 0 ? row.refund_amount : row.amount;
    }
  }

  const listClauses = [...periodClauses];
  const listParams: Array<string> = [...periodParams];
  if (durationType && ['MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY'].includes(durationType)) {
    listClauses.push('mp.duration_type = ?');
    listParams.push(durationType);
  }
  if (statusFilter && ['PAID', 'PENDING_VERIFICATION', 'FAILED', 'REFUNDED'].includes(statusFilter)) {
    listClauses.push('p.payment_status = ?');
    listParams.push(statusFilter);
  }

  const payments = db
    .prepare(`
      SELECT p.*, m.member_code, m.client_id, m.full_name, m.email as member_email, m.mobile as member_mobile,
             mp.name as plan_name, mp.duration_type, mp.duration_months, mp.duration_days,
             mm.start_date as membership_start_date, mm.expiry_date as membership_expiry_date, mm.status as membership_status,
             r.receipt_number, r.details_json as receipt_details_json
      FROM payments p
      JOIN member_accounts m ON m.id = p.member_id
      JOIN membership_plans mp ON mp.id = p.plan_id
      JOIN member_memberships mm ON mm.id = p.membership_id
      LEFT JOIN receipts r ON r.payment_id = p.id
      WHERE ${listClauses.join(' AND ')}
      ORDER BY p.id DESC
    `)
    .all(...listParams);

  const plans = db.prepare('SELECT * FROM membership_plans ORDER BY duration_days ASC, id ASC').all();
  const paymentMethods = db.prepare('SELECT * FROM payment_methods ORDER BY id ASC').all();
  const settingsRows = db.prepare('SELECT setting_key, setting_value FROM gym_settings').all() as Array<{ setting_key: string; setting_value: string }>;
  const settings = Object.fromEntries(settingsRows.map((r) => [r.setting_key, r.setting_value]));

  res.json({
    periodLabel: bounds.label,
    bounds,
    summary: {
      totalPaymentsCount: periodPayments.length,
      totalPaymentsAmount,
      monthlyCollections,
      quarterlyCollections,
      halfYearlyCollections,
      yearlyCollections,
      pendingCount,
      pendingAmount,
      successfulCount,
      successfulAmount,
      failedCount,
      failedAmount,
      refundCount,
      refundAmount,
      totalRevenue: successfulAmount,
    },
    payments,
    plans,
    paymentMethods,
    settings,
  });
});

adminRouter.post('/payments/:id/verify', requireAdminPermission('payments'), (req, res) => {
  const paymentId = Number(req.params.id);
  const action = req.body?.action as 'APPROVE' | 'REJECT';
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

  if (!['APPROVE', 'REJECT'].includes(action)) {
    res.status(400).json({ error: 'Invalid verification action.' });
    return;
  }

  const payment = db
    .prepare(`
      SELECT p.*, m.member_code, m.client_id, m.full_name, mp.name as plan_name, mp.duration_type, mp.duration_months, mp.duration_days, mm.start_date, mm.expiry_date
      FROM payments p
      JOIN member_accounts m ON m.id = p.member_id
      JOIN membership_plans mp ON mp.id = p.plan_id
      JOIN member_memberships mm ON mm.id = p.membership_id
      WHERE p.id = ?
    `)
    .get(paymentId) as
    | {
        id: number;
        member_id: number;
        membership_id: number;
        amount: number;
        payment_method: string;
        payment_status: string;
        transaction_ref: string;
        is_renewal: number;
        member_code: string;
        client_id: string | null;
        full_name: string;
        plan_name: string;
        duration_type: string;
        duration_months: number;
        duration_days: number;
        start_date: string;
        expiry_date: string;
      }
    | undefined;

  if (!payment) {
    res.status(404).json({ error: 'Payment not found.' });
    return;
  }
  if (payment.payment_status !== 'PENDING_VERIFICATION') {
    res.status(400).json({ error: 'Payment has already been processed.' });
    return;
  }

  const now = serverNowISO();
  const today = serverTodayDate();

  try {
    db.exec('BEGIN IMMEDIATE');
    if (action === 'APPROVE') {
      const startDate = payment.start_date < today && !payment.is_renewal ? today : payment.start_date;
      const expiryDate = addDaysToDate(startDate, payment.duration_days - 1);

      db.prepare("UPDATE payments SET payment_status = 'PAID', verified_by_admin_id = ?, notes = ? WHERE id = ?").run(
        req.authUser!.id,
        notes || 'Verified by Admin',
        paymentId
      );
      db.prepare("UPDATE member_memberships SET start_date = ?, expiry_date = ?, status = 'ACTIVE', updated_at = ? WHERE id = ?").run(
        startDate,
        expiryDate,
        now,
        payment.membership_id
      );

      let assignedClientId = payment.client_id;
      if (!assignedClientId) {
        assignedClientId = nextClientId();
        db.prepare('UPDATE member_accounts SET client_id = ?, updated_at = ? WHERE id = ?').run(
          assignedClientId,
          now,
          payment.member_id
        );
      }

      const receiptNumber = nextSequentialCode('RECEIPT');
      const detailsJson = JSON.stringify({
        receiptNumber,
        clientId: assignedClientId,
        memberCode: payment.member_code,
        memberName: payment.full_name,
        planName: payment.plan_name,
        durationType: payment.duration_type,
        durationMonths: payment.duration_months,
        durationDays: payment.duration_days,
        startDate,
        expiryDate,
        amount: payment.amount,
        paymentMethod: payment.payment_method,
        transactionRef: payment.transaction_ref,
        paymentDate: now,
        isRenewal: Boolean(payment.is_renewal),
      });
      db.prepare('INSERT INTO receipts (receipt_number, payment_id, member_id, issued_at, details_json) VALUES (?, ?, ?, ?, ?)').run(
        receiptNumber,
        paymentId,
        payment.member_id,
        now,
        detailsJson
      );

      logActivity({
        userName: req.authUser!.name,
        userIdCode: req.authUser!.code,
        userRole: 'ADMIN',
        actionPerformed: 'Admin verified payment and activated membership',
        previousValue: 'PENDING_VERIFICATION',
        updatedValue: `PAID · ${assignedClientId} (${payment.member_code}) active until ${expiryDate}`,
        relatedRecordId: receiptNumber,
      });
      db.exec('COMMIT');
      res.json({ ok: true, clientId: assignedClientId });
      return;
    } else {
      db.prepare("UPDATE payments SET payment_status = 'FAILED', verified_by_admin_id = ?, notes = ? WHERE id = ?").run(
        req.authUser!.id,
        notes || 'Rejected by Admin',
        paymentId
      );
      db.prepare("UPDATE member_memberships SET status = 'EXPIRED', updated_at = ? WHERE id = ?").run(now, payment.membership_id);

      logActivity({
        userName: req.authUser!.name,
        userIdCode: req.authUser!.code,
        userRole: 'ADMIN',
        actionPerformed: 'Admin rejected unverified payment',
        previousValue: 'PENDING_VERIFICATION',
        updatedValue: `FAILED (${notes || 'Rejected'})`,
        relatedRecordId: `PAY-${paymentId}`,
      });
    }
    db.exec('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Verification failed' });
  }
});

adminRouter.post('/payments/:id/refund', requireAdminPermission('payments'), (req, res) => {
  const paymentId = Number(req.params.id);
  const refundReason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  const payment = db
    .prepare(`
      SELECT p.*, m.member_code, m.full_name
      FROM payments p
      JOIN member_accounts m ON m.id = p.member_id
      WHERE p.id = ?
    `)
    .get(paymentId) as { id: number; amount: number; payment_status: string; membership_id: number; member_code: string } | undefined;

  if (!payment) {
    res.status(404).json({ error: 'Payment not found.' });
    return;
  }
  if (payment.payment_status !== 'PAID') {
    res.status(400).json({ error: 'Only completed (PAID) payments can be refunded.' });
    return;
  }
  if (refundReason.length < 4) {
    res.status(400).json({ error: 'Please provide a refund reason (min 4 characters).' });
    return;
  }

  const refundAmount = Number(req.body?.refundAmount) > 0 ? Math.min(payment.amount, Number(req.body.refundAmount)) : payment.amount;
  const now = serverNowISO();

  try {
    db.exec('BEGIN IMMEDIATE');
    db.prepare(
      "UPDATE payments SET payment_status = 'REFUNDED', refund_amount = ?, refund_reason = ?, refunded_at = ?, refunded_by_admin_id = ? WHERE id = ?"
    ).run(refundAmount, refundReason, now, req.authUser!.id, paymentId);

    db.prepare("UPDATE member_memberships SET status = 'EXPIRED', updated_at = ? WHERE id = ?").run(now, payment.membership_id);

    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.code,
      userRole: 'ADMIN',
      actionPerformed: 'Admin recorded payment refund',
      previousValue: `PAID ₹${payment.amount.toFixed(2)}`,
      updatedValue: `REFUNDED ₹${refundAmount.toFixed(2)} (${refundReason})`,
      relatedRecordId: `PAY-${paymentId}`,
    });
    db.exec('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Refund failed' });
  }
});

// MEMBERSHIP PLANS, EXPIRY TRACKING & ADMIN-ASSISTED RENEWAL
adminRouter.get('/memberships-expiry', requireAdminPermission('plans'), (req, res) => {
  syncExpiredMemberships();
  const today = serverTodayDate();
  const horizonDays = Math.max(1, Number(req.query.days) || Number(getSetting('renewal_reminder_days', '7')) || 7);
  const horizonDate = addDaysToDate(today, horizonDays);

  const plans = db.prepare('SELECT * FROM membership_plans ORDER BY duration_days ASC, id ASC').all();
  const latestMemberships = db
    .prepare(`
      SELECT mm.*, m.member_code, m.client_id, m.full_name, m.mobile, m.email, m.account_status
      FROM member_memberships mm
      JOIN member_accounts m ON m.id = mm.member_id
      INNER JOIN (SELECT member_id, MAX(id) as max_id FROM member_memberships GROUP BY member_id) l ON l.max_id = mm.id
      ORDER BY mm.expiry_date ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const expiringSoon = latestMemberships.filter(
    (m) => m.status === 'ACTIVE' && String(m.expiry_date) >= today && String(m.expiry_date) <= horizonDate
  );
  const expired = latestMemberships.filter((m) => m.status === 'EXPIRED');
  const frozen = latestMemberships.filter((m) => m.status === 'FROZEN');

  const unpaidMembers = db
    .prepare(`
      SELECT m.id, m.member_code, m.client_id, m.full_name, m.mobile, m.email, m.account_status, m.onboarding_step, m.created_at
      FROM member_accounts m
      WHERE NOT EXISTS (SELECT 1 FROM member_memberships mm WHERE mm.member_id = m.id AND mm.status IN ('ACTIVE', 'FROZEN', 'EXPIRED'))
      ORDER BY m.id DESC
    `)
    .all();

  const recentRenewals = db
    .prepare(`
      SELECT mr.*, m.member_code, m.client_id, m.full_name, mp.name as plan_name, p.amount, p.payment_method
      FROM membership_renewals mr
      JOIN member_accounts m ON m.id = mr.member_id
      JOIN membership_plans mp ON mp.id = mr.plan_id
      JOIN payments p ON p.id = mr.payment_id
      ORDER BY mr.id DESC LIMIT 40
    `)
    .all();

  const allMembers = db
    .prepare('SELECT id, member_code, client_id, full_name, mobile, email, account_status FROM member_accounts ORDER BY full_name ASC')
    .all();

  res.json({
    serverDate: today,
    horizonDays,
    plans,
    expiringSoon,
    expired,
    frozen,
    unpaidMembers,
    recentRenewals,
    allMembers,
  });
});

adminRouter.post('/memberships/:memberId/renew', requireAdminPermission('plans'), (req, res) => {
  syncExpiredMemberships();
  const memberId = Number(req.params.memberId);
  const planId = Number(req.body?.planId);
  const paymentMethod = typeof req.body?.paymentMethod === 'string' && req.body.paymentMethod.trim() ? req.body.paymentMethod.trim() : 'Front Desk Cash';
  const transactionRefInput = typeof req.body?.transactionRef === 'string' ? req.body.transactionRef.trim() : '';
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : 'Admin-assisted plan activation/renewal';

  const member = db.prepare('SELECT * FROM member_accounts WHERE id = ?').get(memberId) as
    | { id: number; member_code: string; client_id: string | null; full_name: string; onboarding_step: string }
    | undefined;
  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  const plan = db.prepare('SELECT * FROM membership_plans WHERE id = ?').get(planId) as
    | { id: number; name: string; duration_type: string; duration_months: number; duration_days: number; price: number }
    | undefined;
  if (!plan) {
    res.status(404).json({ error: 'Selected plan not found.' });
    return;
  }

  const customAmount = Number(req.body?.customAmount);
  const finalAmount = Number.isFinite(customAmount) && customAmount > 0 ? customAmount : plan.price;
  const now = serverNowISO();
  const today = serverTodayDate();
  const transactionRef = transactionRefInput || `ADM-${Date.now().toString(36).toUpperCase()}`;

  try {
    db.exec('BEGIN IMMEDIATE');
    const prev = db
      .prepare("SELECT id, expiry_date, status FROM member_memberships WHERE member_id = ? AND status IN ('ACTIVE', 'EXPIRED', 'FROZEN') ORDER BY id DESC LIMIT 1")
      .get(memberId) as { id: number; expiry_date: string; status: string } | undefined;

    const requestedStart = typeof req.body?.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.startDate) ? req.body.startDate : '';
    const startDate =
      requestedStart ||
      (prev && prev.status === 'ACTIVE' && prev.expiry_date >= today ? addDaysToDate(prev.expiry_date, 1) : today);
    const expiryDate = addDaysToDate(startDate, plan.duration_days - 1);

    const memIns = db
      .prepare(`
        INSERT INTO member_memberships (member_id, plan_id, plan_name, start_date, expiry_date, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
      `)
      .run(memberId, plan.id, plan.name, startDate, expiryDate, now, now);
    const newMembershipId = Number(memIns.lastInsertRowid);

    const isRenewal = prev ? 1 : 0;
    const payIns = db
      .prepare(`
        INSERT INTO payments (member_id, membership_id, plan_id, amount, payment_method, payment_status, transaction_ref, payment_date, verified_by_admin_id, is_renewal, notes, created_at)
        VALUES (?, ?, ?, ?, ?, 'PAID', ?, ?, ?, ?, ?, ?)
      `)
      .run(memberId, newMembershipId, plan.id, finalAmount, paymentMethod, transactionRef, now, req.authUser!.id, isRenewal, notes, now);
    const paymentId = Number(payIns.lastInsertRowid);

    let assignedClientId = member.client_id;
    if (!assignedClientId) {
      assignedClientId = nextClientId();
    }
    db.prepare("UPDATE member_accounts SET client_id = ?, onboarding_step = 'COMPLETE', updated_at = ? WHERE id = ?").run(
      assignedClientId,
      now,
      memberId
    );

    if (prev) {
      db.prepare(`
        INSERT INTO membership_renewals (member_id, previous_membership_id, new_membership_id, plan_id, payment_id, previous_expiry, new_expiry, renewed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(memberId, prev.id, newMembershipId, plan.id, paymentId, prev.expiry_date, expiryDate, now);
    }

    const receiptNumber = nextSequentialCode('RECEIPT');
    db.prepare('INSERT INTO receipts (receipt_number, payment_id, member_id, issued_at, details_json) VALUES (?, ?, ?, ?, ?)').run(
      receiptNumber,
      paymentId,
      memberId,
      now,
      JSON.stringify({
        receiptNumber,
        clientId: assignedClientId,
        memberCode: member.member_code,
        memberName: member.full_name,
        planName: plan.name,
        durationType: plan.duration_type,
        durationMonths: plan.duration_months,
        durationDays: plan.duration_days,
        startDate,
        expiryDate,
        amount: finalAmount,
        paymentMethod,
        transactionRef,
        paymentDate: now,
        isRenewal: Boolean(isRenewal),
      })
    );

    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.code,
      userRole: 'ADMIN',
      actionPerformed: isRenewal ? 'Admin processed membership renewal' : 'Admin activated new membership & Member ID',
      updatedValue: `${assignedClientId} · ${plan.name} until ${expiryDate} (₹${finalAmount.toFixed(2)})`,
      relatedRecordId: receiptNumber,
    });

    db.exec('COMMIT');
    res.status(201).json({ ok: true, clientId: assignedClientId, receiptNumber, expiryDate });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to activate membership' });
  }
});

adminRouter.post('/plans', requireAdminPermission('plans'), (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const durationType = req.body?.durationType as 'MONTHLY' | 'QUARTERLY' | 'HALF_YEARLY' | 'YEARLY';
  const durationMonths = Number(req.body?.durationMonths);
  const durationDays = Number(req.body?.durationDays);
  const price = Number(req.body?.price);
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  const benefits = typeof req.body?.benefits === 'string' ? req.body.benefits.trim() : '';
  const effectiveStartDate = typeof req.body?.effectiveStartDate === 'string' ? req.body.effectiveStartDate.trim() : serverTodayDate();
  const expiryRule = typeof req.body?.expiryRule === 'string' && req.body.expiryRule.trim() ? req.body.expiryRule.trim() : `${durationMonths || 1} Month(s) (${durationDays} Days) from Start Date`;
  const freezeAllowed = req.body?.freezeAllowed === true ? 1 : 0;
  const maxFreezeDays = Number(req.body?.maxFreezeDays) || 0;
  const isActive = req.body?.isActive === false ? 0 : 1;

  if (
    name.length < 2 ||
    !['MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY'].includes(durationType) ||
    !Number.isInteger(durationDays) ||
    durationDays < 1 ||
    !Number.isFinite(price) ||
    price <= 0
  ) {
    res.status(400).json({ error: 'Valid plan name, duration option, days, and fee are required.' });
    return;
  }

  try {
    const ins = db
      .prepare(`
        INSERT INTO membership_plans (
          name, duration_type, duration_months, duration_days, price, description, benefits,
          effective_start_date, expiry_rule, freeze_allowed, max_freeze_days, is_active, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        name,
        durationType,
        Number.isInteger(durationMonths) && durationMonths > 0 ? durationMonths : 1,
        durationDays,
        price,
        description,
        benefits,
        effectiveStartDate,
        expiryRule,
        freezeAllowed,
        maxFreezeDays,
        isActive,
        serverNowISO()
      );
    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.code,
      userRole: 'ADMIN',
      actionPerformed: 'Admin created membership plan',
      updatedValue: `${name} (${durationType} · ${durationDays}d · ₹${price.toFixed(2)})`,
      relatedRecordId: `PLN-${ins.lastInsertRowid}`,
    });
    res.status(201).json({ ok: true });
  } catch {
    res.status(409).json({ error: 'A plan with that name already exists.' });
  }
});

adminRouter.put('/plans/:id', requireAdminPermission('plans'), (req, res) => {
  const planId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM membership_plans WHERE id = ?').get(planId) as
    | { id: number; name: string; price: number; duration_type: string; is_active: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Plan not found.' });
    return;
  }

  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const durationType = req.body?.durationType as 'MONTHLY' | 'QUARTERLY' | 'HALF_YEARLY' | 'YEARLY';
  const durationMonths = Number(req.body?.durationMonths);
  const durationDays = Number(req.body?.durationDays);
  const price = Number(req.body?.price);
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  const benefits = typeof req.body?.benefits === 'string' ? req.body.benefits.trim() : '';
  const effectiveStartDate = typeof req.body?.effectiveStartDate === 'string' ? req.body.effectiveStartDate.trim() : serverTodayDate();
  const expiryRule = typeof req.body?.expiryRule === 'string' && req.body.expiryRule.trim() ? req.body.expiryRule.trim() : `${durationMonths || 1} Month(s) (${durationDays} Days) from Start Date`;
  const freezeAllowed = req.body?.freezeAllowed === true ? 1 : 0;
  const maxFreezeDays = Number(req.body?.maxFreezeDays) || 0;
  const isActive = req.body?.isActive === false ? 0 : 1;

  if (
    name.length < 2 ||
    !['MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY'].includes(durationType) ||
    !Number.isInteger(durationDays) ||
    durationDays < 1 ||
    !Number.isFinite(price) ||
    price <= 0
  ) {
    res.status(400).json({ error: 'Valid plan name, duration option, days, and fee are required.' });
    return;
  }

  try {
    db.prepare(`
      UPDATE membership_plans
      SET name = ?, duration_type = ?, duration_months = ?, duration_days = ?, price = ?,
          description = ?, benefits = ?, effective_start_date = ?, expiry_rule = ?,
          freeze_allowed = ?, max_freeze_days = ?, is_active = ?
      WHERE id = ?
    `).run(
      name,
      durationType,
      Number.isInteger(durationMonths) && durationMonths > 0 ? durationMonths : 1,
      durationDays,
      price,
      description,
      benefits,
      effectiveStartDate,
      expiryRule,
      freezeAllowed,
      maxFreezeDays,
      isActive,
      planId
    );
    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.code,
      userRole: 'ADMIN',
      actionPerformed: 'Admin updated membership plan',
      previousValue: `${existing.name} (₹${existing.price.toFixed(2)})`,
      updatedValue: `${name} (${durationType} · ${durationDays}d · ₹${price.toFixed(2)} · ${isActive ? 'Active' : 'Inactive'})`,
      relatedRecordId: `PLN-${planId}`,
    });
    res.json({ ok: true });
  } catch {
    res.status(409).json({ error: 'A plan with that name already exists.' });
  }
});

adminRouter.patch('/plans/:id', requireAdminPermission('plans'), (req, res) => {
  const planId = Number(req.params.id);
  const plan = db.prepare('SELECT * FROM membership_plans WHERE id = ?').get(planId) as
    | { id: number; name: string; is_active: number }
    | undefined;
  if (!plan) {
    res.status(404).json({ error: 'Plan not found.' });
    return;
  }
  const isActive = typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : plan.is_active;
  db.prepare('UPDATE membership_plans SET is_active = ? WHERE id = ?').run(isActive, planId);
  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: `Admin ${isActive ? 'activated' : 'deactivated'} membership plan`,
    previousValue: plan.is_active ? 'Active' : 'Inactive',
    updatedValue: `${plan.name} -> ${isActive ? 'Active' : 'Inactive'}`,
    relatedRecordId: `PLN-${planId}`,
  });
  res.json({ ok: true });
});

adminRouter.post('/payment-methods', requireAdminPermission('payments'), (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const instructions = typeof req.body?.instructions === 'string' ? req.body.instructions.trim() : '';
  const requiresVerification = req.body?.requiresVerification === true ? 1 : 0;
  if (name.length < 2) {
    res.status(400).json({ error: 'Payment method name is required.' });
    return;
  }
  try {
    const ins = db
      .prepare('INSERT INTO payment_methods (name, instructions, requires_verification, is_active) VALUES (?, ?, ?, 1)')
      .run(name, instructions, requiresVerification);
    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.code,
      userRole: 'ADMIN',
      actionPerformed: 'Admin added payment method',
      updatedValue: name,
      relatedRecordId: `PM-${ins.lastInsertRowid}`,
    });
    res.status(201).json({ ok: true, id: Number(ins.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Payment method with this name already exists.' });
  }
});

adminRouter.patch('/payment-methods/:id', (req, res, next) => {
  if (!hasAdminPermission(req.authUser, 'payments') && !hasAdminPermission(req.authUser, 'settings')) {
    res.status(403).json({ error: 'Payments or Settings permission required.' });
    return;
  }
  next();
}, (req, res) => {
  const id = Number(req.params.id);
  const pm = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(id) as
    | { id: number; name: string; instructions: string; requires_verification: number; is_active: number }
    | undefined;
  if (!pm) {
    res.status(404).json({ error: 'Payment method not found.' });
    return;
  }
  const isActive = typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : pm.is_active;
  const requiresVerification = typeof req.body?.requiresVerification === 'boolean' ? (req.body.requiresVerification ? 1 : 0) : pm.requires_verification;
  const nextInstructions = typeof req.body?.instructions === 'string' ? req.body.instructions.trim() : pm.instructions;
  db.prepare('UPDATE payment_methods SET is_active = ?, requires_verification = ?, instructions = ? WHERE id = ?').run(
    isActive,
    requiresVerification,
    nextInstructions,
    id
  );
  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: 'Admin updated payment method rules',
    updatedValue: `${pm.name} · Active=${isActive}, Verification=${requiresVerification}`,
    relatedRecordId: `PM-${id}`,
  });
  res.json({ ok: true });
});

adminRouter.get('/settings', (req, res, next) => {
  if (!hasAdminPermission(req.authUser, 'settings') && !hasAdminPermission(req.authUser, 'payments') && !hasAdminPermission(req.authUser, 'plans')) {
    res.status(403).json({ error: 'Settings permission required.' });
    return;
  }
  next();
}, (_req, res) => {
  const rows = db.prepare('SELECT setting_key, setting_value FROM gym_settings').all() as Array<{ setting_key: string; setting_value: string }>;
  const settings = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  const paymentMethods = db.prepare('SELECT * FROM payment_methods ORDER BY id ASC').all();
  res.json({ settings, paymentMethods });
});

adminRouter.patch('/settings', (req, res, next) => {
  if (!hasAdminPermission(req.authUser, 'settings') && !hasAdminPermission(req.authUser, 'payments')) {
    res.status(403).json({ error: 'Settings permission required.' });
    return;
  }
  next();
}, (req, res) => {
  const updates = req.body as Record<string, string>;
  const timeKeys = [
    'gym_open_time',
    'gym_close_time',
    'morning_weight_start',
    'morning_weight_end',
    'evening_weight_start',
    'evening_weight_end',
    'morning_in_weight_start',
    'morning_in_weight_end',
    'morning_out_weight_start',
    'morning_out_weight_end',
    'evening_in_weight_start',
    'evening_in_weight_end',
    'evening_out_weight_start',
    'evening_out_weight_end',
  ];
  for (const tk of timeKeys) {
    if (typeof updates[tk] === 'string' && !/^\d{2}:\d{2}$/.test(updates[tk].trim())) {
      res.status(400).json({ error: `Invalid time format for ${tk}. Expected HH:MM.` });
      return;
    }
  }
  if (typeof updates.gym_timezone_offset_minutes === 'string') {
    const tz = Number(updates.gym_timezone_offset_minutes.trim());
    if (!Number.isInteger(tz) || tz < -720 || tz > 840) {
      res.status(400).json({ error: 'Timezone offset must be an integer between -720 and 840 minutes.' });
      return;
    }
  }
  if (typeof updates.renewal_reminder_days === 'string') {
    const rrd = Number(updates.renewal_reminder_days.trim());
    if (!Number.isInteger(rrd) || rrd < 1 || rrd > 90) {
      res.status(400).json({ error: 'Renewal reminder days must be between 1 and 90.' });
      return;
    }
  }
  if (typeof updates.site_faqs_json === 'string' && updates.site_faqs_json.trim()) {
    try {
      const parsed = JSON.parse(updates.site_faqs_json);
      if (!Array.isArray(parsed)) {
        res.status(400).json({ error: 'FAQs must be a valid JSON list.' });
        return;
      }
    } catch {
      res.status(400).json({ error: 'FAQs JSON format is invalid.' });
      return;
    }
  }
  const allowed = [
    'gym_name',
    'gym_tagline',
    'gym_slogan',
    'gym_phone',
    'gym_whatsapp',
    'gym_instagram',
    'gym_email',
    'gym_address',
    'site_show_about',
    'site_show_mission_vision',
    'site_show_programs',
    'site_show_health_wellness',
    'site_show_facilities',
    'site_show_plans',
    'site_show_why_choose',
    'site_show_faqs',
    'site_show_contact',
    'site_show_policies',
    'site_show_trainers',
    'site_show_reviews',
    'site_hero_heading',
    'site_hero_body',
    'site_about_title',
    'site_about_body',
    'site_faqs_json',
    'auto_activate_verified_payment',
    'expiry_reminder_enabled',
    'auto_review_publish',
    'gym_open_time',
    'gym_close_time',
    'renewal_reminder_days',
    'morning_weight_start',
    'morning_weight_end',
    'evening_weight_start',
    'evening_weight_end',
    'morning_in_weight_start',
    'morning_in_weight_end',
    'morning_out_weight_start',
    'morning_out_weight_end',
    'evening_in_weight_start',
    'evening_in_weight_end',
    'evening_out_weight_start',
    'evening_out_weight_end',
    'gym_timezone_offset_minutes',
    'terms_and_conditions_text',
    'privacy_policy_text',
  ];
  const stmt = db.prepare('INSERT INTO gym_settings (setting_key, setting_value) VALUES (?, ?) ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value');
  for (const key of allowed) {
    if (typeof updates[key] === 'string') {
      stmt.run(key, updates[key].trim());
    }
  }
  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: 'Admin updated global gym settings, website sections, and operating rules',
    relatedRecordId: 'SETTINGS',
  });
  res.json({ ok: true });
});

// APPROVAL WORKFLOWS (Leave, Permission, Freeze, Extension, Weight Corrections, Pending Payments)
adminRouter.get('/approvals', requireAdminPermission('approvals'), (_req, res) => {
  const leaves = db
    .prepare(`
      SELECT lr.*, s.staff_code, s.name as staff_name, s.role_title
      FROM leave_requests lr
      JOIN staff_accounts s ON s.id = lr.staff_id
      ORDER BY lr.id DESC
    `)
    .all();
  const permissions = db
    .prepare(`
      SELECT pr.*, s.staff_code, s.name as staff_name, s.role_title
      FROM permission_requests pr
      JOIN staff_accounts s ON s.id = pr.staff_id
      ORDER BY pr.id DESC
    `)
    .all();
  const freezes = db
    .prepare(`
      SELECT fr.*, m.member_code, m.client_id, m.full_name, mm.plan_name, mm.expiry_date
      FROM membership_freeze_requests fr
      JOIN member_accounts m ON m.id = fr.member_id
      JOIN member_memberships mm ON mm.id = fr.membership_id
      ORDER BY fr.id DESC
    `)
    .all();
  const extensions = db
    .prepare(`
      SELECT er.*, m.member_code, m.client_id, m.full_name, mm.plan_name, mm.expiry_date as current_expiry
      FROM membership_extension_requests er
      JOIN member_accounts m ON m.id = er.member_id
      JOIN member_memberships mm ON mm.id = er.membership_id
      ORDER BY er.id DESC
    `)
    .all();
  const weightCorrections = db
    .prepare(`
      SELECT wcr.*, m.member_code, m.client_id, m.full_name, wh.entry_date, wh.session_type, wh.weight_kg as current_weight_kg
      FROM weight_correction_requests wcr
      JOIN member_accounts m ON m.id = wcr.member_id
      JOIN weight_history wh ON wh.id = wcr.weight_entry_id
      ORDER BY wcr.id DESC
    `)
    .all();
  const pendingPayments = db
    .prepare(`
      SELECT p.*, m.member_code, m.client_id, m.full_name, mp.name as plan_name, mp.duration_type
      FROM payments p
      JOIN member_accounts m ON m.id = p.member_id
      JOIN membership_plans mp ON mp.id = p.plan_id
      WHERE p.payment_status = 'PENDING_VERIFICATION'
      ORDER BY p.id DESC
    `)
    .all();
  res.json({ leaves, permissions, freezes, extensions, weightCorrections, pendingPayments });
});

adminRouter.post('/leave-requests/:id/review', requireAdminPermission('approvals'), (req, res) => {
  const id = Number(req.params.id);
  const decision = req.body?.decision as 'APPROVED' | 'REJECTED';
  const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim() : '';
  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    res.status(400).json({ error: 'Invalid decision.' });
    return;
  }

  const row = db
    .prepare('SELECT lr.*, s.staff_code, s.name as staff_name FROM leave_requests lr JOIN staff_accounts s ON s.id = lr.staff_id WHERE lr.id = ?')
    .get(id) as { id: number; status: string; staff_code: string; staff_name: string } | undefined;
  if (!row || row.status !== 'PENDING') {
    res.status(400).json({ error: 'Leave request not found or already reviewed.' });
    return;
  }

  db.prepare('UPDATE leave_requests SET status = ?, reviewed_by_admin_id = ?, admin_note = ?, reviewed_at = ? WHERE id = ?').run(
    decision,
    req.authUser!.id,
    adminNote,
    serverNowISO(),
    id
  );
  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: `Admin ${decision.toLowerCase()} Staff leave request`,
    previousValue: 'PENDING',
    updatedValue: `${decision} (${row.staff_code})`,
    relatedRecordId: `LVR-${id}`,
  });
  res.json({ ok: true });
});

adminRouter.post('/permission-requests/:id/review', requireAdminPermission('approvals'), (req, res) => {
  const id = Number(req.params.id);
  const decision = req.body?.decision as 'APPROVED' | 'REJECTED';
  const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim() : '';
  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    res.status(400).json({ error: 'Invalid decision.' });
    return;
  }

  const row = db
    .prepare('SELECT pr.*, s.staff_code FROM permission_requests pr JOIN staff_accounts s ON s.id = pr.staff_id WHERE pr.id = ?')
    .get(id) as { id: number; status: string; staff_code: string } | undefined;
  if (!row || row.status !== 'PENDING') {
    res.status(400).json({ error: 'Permission request not found or already reviewed.' });
    return;
  }

  db.prepare('UPDATE permission_requests SET status = ?, reviewed_by_admin_id = ?, admin_note = ?, reviewed_at = ? WHERE id = ?').run(
    decision,
    req.authUser!.id,
    adminNote,
    serverNowISO(),
    id
  );
  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: `Admin ${decision.toLowerCase()} Staff permission request`,
    previousValue: 'PENDING',
    updatedValue: `${decision} (${row.staff_code})`,
    relatedRecordId: `PMR-${id}`,
  });
  res.json({ ok: true });
});

adminRouter.post('/freeze-requests/:id/review', requireAdminPermission('approvals'), (req, res) => {
  const id = Number(req.params.id);
  const decision = req.body?.decision as 'APPROVED' | 'REJECTED';
  const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim() : '';
  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    res.status(400).json({ error: 'Invalid decision.' });
    return;
  }

  const row = db
    .prepare(`
      SELECT fr.*, m.member_code, mm.expiry_date
      FROM membership_freeze_requests fr
      JOIN member_accounts m ON m.id = fr.member_id
      JOIN member_memberships mm ON mm.id = fr.membership_id
      WHERE fr.id = ?
    `)
    .get(id) as
    | { id: number; membership_id: number; start_date: string; end_date: string; status: string; member_code: string; expiry_date: string }
    | undefined;

  if (!row || row.status !== 'PENDING') {
    res.status(400).json({ error: 'Freeze request not found or already reviewed.' });
    return;
  }

  const now = serverNowISO();
  try {
    db.exec('BEGIN IMMEDIATE');
    db.prepare('UPDATE membership_freeze_requests SET status = ?, reviewed_by_admin_id = ?, admin_note = ?, reviewed_at = ? WHERE id = ?').run(
      decision,
      req.authUser!.id,
      adminNote,
      now,
      id
    );

    if (decision === 'APPROVED') {
      const days = Math.round((new Date(row.end_date + 'T00:00:00Z').getTime() - new Date(row.start_date + 'T00:00:00Z').getTime()) / 86400000) + 1;
      const newExpiry = addDaysToDate(row.expiry_date, days);
      db.prepare("UPDATE member_memberships SET status = 'FROZEN', freeze_until = ?, expiry_date = ?, updated_at = ? WHERE id = ?").run(
        row.end_date,
        newExpiry,
        now,
        row.membership_id
      );
    }

    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.code,
      userRole: 'ADMIN',
      actionPerformed: `Admin ${decision.toLowerCase()} Member freeze request`,
      previousValue: 'PENDING',
      updatedValue: `${decision} (${row.member_code})`,
      relatedRecordId: `FRZ-${id}`,
    });
    db.exec('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Review failed' });
  }
});

adminRouter.post('/extension-requests/:id/review', requireAdminPermission('approvals'), (req, res) => {
  const id = Number(req.params.id);
  const decision = req.body?.decision as 'APPROVED' | 'REJECTED';
  const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim() : '';
  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    res.status(400).json({ error: 'Invalid decision.' });
    return;
  }

  const row = db
    .prepare(`
      SELECT er.*, m.member_code, mm.expiry_date
      FROM membership_extension_requests er
      JOIN member_accounts m ON m.id = er.member_id
      JOIN member_memberships mm ON mm.id = er.membership_id
      WHERE er.id = ?
    `)
    .get(id) as
    | { id: number; membership_id: number; requested_days: number; status: string; member_code: string; expiry_date: string }
    | undefined;

  if (!row || row.status !== 'PENDING') {
    res.status(400).json({ error: 'Extension request not found or already reviewed.' });
    return;
  }

  const now = serverNowISO();
  const today = serverTodayDate();
  try {
    db.exec('BEGIN IMMEDIATE');
    db.prepare('UPDATE membership_extension_requests SET status = ?, reviewed_by_admin_id = ?, admin_note = ?, reviewed_at = ? WHERE id = ?').run(
      decision,
      req.authUser!.id,
      adminNote,
      now,
      id
    );

    if (decision === 'APPROVED') {
      const base = row.expiry_date >= today ? row.expiry_date : today;
      const newExpiry = addDaysToDate(base, row.requested_days);
      db.prepare("UPDATE member_memberships SET expiry_date = ?, status = 'ACTIVE', updated_at = ? WHERE id = ?").run(
        newExpiry,
        now,
        row.membership_id
      );
    }

    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.code,
      userRole: 'ADMIN',
      actionPerformed: `Admin ${decision.toLowerCase()} Member extension request`,
      previousValue: 'PENDING',
      updatedValue: `${decision} (${row.member_code} +${row.requested_days}d)`,
      relatedRecordId: `EXT-${id}`,
    });
    db.exec('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Review failed' });
  }
});

// NOTIFICATIONS
adminRouter.get('/notifications', requireAdminPermission('notifications'), (_req, res) => {
  const notifications = db
    .prepare(`
      SELECT n.*,
             (SELECT COUNT(*) FROM notification_reads nr WHERE nr.notification_id = n.id) as read_count
      FROM notifications n
      ORDER BY n.id DESC
    `)
    .all();

  const members = db.prepare('SELECT id, COALESCE(client_id, member_code) as code, full_name as name FROM member_accounts ORDER BY id ASC').all();
  const staff = db.prepare('SELECT id, staff_code as code, name FROM staff_accounts ORDER BY id ASC').all();
  res.json({ notifications, members, staff });
});

adminRouter.post('/notifications', requireAdminPermission('notifications'), (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const category =
    typeof req.body?.category === 'string' &&
    ['MEMBERSHIP', 'PAYMENTS', 'ATTENDANCE', 'MORNING_WEIGHT', 'EVENING_WEIGHT', 'GENERAL'].includes(req.body.category)
      ? req.body.category
      : 'GENERAL';
  const targetAudience = req.body?.targetAudience as 'MEMBERS' | 'STAFF' | 'EVERYONE' | 'INDIVIDUAL';
  const recipientRole = req.body?.recipientRole as 'MEMBER' | 'STAFF' | undefined;
  const recipientId = req.body?.recipientId ? Number(req.body.recipientId) : null;

  if (title.length < 2 || message.length < 3 || !['MEMBERS', 'STAFF', 'EVERYONE', 'INDIVIDUAL'].includes(targetAudience)) {
    res.status(400).json({ error: 'Title, Message, and valid Target Audience are required.' });
    return;
  }

  let recipientLabel = targetAudience === 'MEMBERS' ? 'Members Only' : targetAudience === 'STAFF' ? 'Staff Only' : 'Everyone';
  if (targetAudience === 'INDIVIDUAL') {
    if (!recipientRole || !['MEMBER', 'STAFF'].includes(recipientRole) || !recipientId) {
      res.status(400).json({ error: 'Please select an individual Member or Staff recipient.' });
      return;
    }
    if (recipientRole === 'MEMBER') {
      const m = db.prepare('SELECT member_code, client_id, full_name FROM member_accounts WHERE id = ?').get(recipientId) as
        | { member_code: string; client_id: string | null; full_name: string }
        | undefined;
      if (!m) {
        res.status(404).json({ error: 'Selected member not found.' });
        return;
      }
      recipientLabel = `${m.full_name} (${m.client_id || m.member_code})`;
    } else {
      const s = db.prepare('SELECT staff_code, name FROM staff_accounts WHERE id = ?').get(recipientId) as
        | { staff_code: string; name: string }
        | undefined;
      if (!s) {
        res.status(404).json({ error: 'Selected staff member not found.' });
        return;
      }
      recipientLabel = `${s.name} (${s.staff_code})`;
    }
  }

  const now = serverNowISO();
  const ins = db
    .prepare(`
      INSERT INTO notifications (title, message, category, target_audience, recipient_role, recipient_id, recipient_label, created_by_admin_id, delivery_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DELIVERED', ?)
    `)
    .run(
      title,
      message,
      category,
      targetAudience,
      targetAudience === 'INDIVIDUAL' ? recipientRole! : null,
      targetAudience === 'INDIVIDUAL' ? recipientId : null,
      recipientLabel,
      req.authUser!.id,
      now
    );

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: 'Admin sent notification',
    updatedValue: `${title} -> ${recipientLabel}`,
    relatedRecordId: `NTF-${ins.lastInsertRowid}`,
  });

  res.status(201).json({ ok: true });
});

// ACTIVITY LOGS & REPORTS
adminRouter.get('/activity-logs', (req, res, next) => {
  if (!hasAdminPermission(req.authUser, 'security') && !hasAdminPermission(req.authUser, 'overview') && !hasAdminPermission(req.authUser, 'reports')) {
    res.status(403).json({ error: 'Security or Audit permission required.' });
    return;
  }
  next();
}, (req, res) => {
  const roleFilter = typeof req.query.role === 'string' ? req.query.role.trim() : '';
  const from = typeof req.query.from === 'string' ? req.query.from.trim() : '';
  const to = typeof req.query.to === 'string' ? req.query.to.trim() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const clauses: string[] = [];
  const params: Array<string> = [];

  if (roleFilter && ['MEMBER', 'STAFF', 'ADMIN', 'SYSTEM'].includes(roleFilter)) {
    clauses.push('user_role = ?');
    params.push(roleFilter);
  }
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    clauses.push('substr(created_at, 1, 10) >= ?');
    params.push(from);
  }
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    clauses.push('substr(created_at, 1, 10) <= ?');
    params.push(to);
  }
  if (search) {
    clauses.push('(lower(user_name) LIKE ? OR lower(user_id_code) LIKE ? OR lower(action_performed) LIKE ? OR lower(related_record_id) LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const logs = db.prepare(`SELECT * FROM activity_logs ${where} ORDER BY id DESC LIMIT 300`).all(...params);
  res.json({ logs });
});

adminRouter.get('/reports', requireAdminPermission('reports'), (req, res) => {
  syncExpiredMemberships();
  const type = typeof req.query.type === 'string' ? req.query.type : 'member_registrations';
  const from = typeof req.query.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from) ? req.query.from : '2000-01-01';
  const to = typeof req.query.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to) ? req.query.to : '2099-12-31';

  let rows: Array<Record<string, unknown>> = [];

  switch (type) {
    case 'member_registrations':
      rows = db
        .prepare(`
          SELECT COALESCE(client_id, member_code) as client_id, member_code, full_name, email, mobile, gender, account_status, onboarding_step, substr(created_at, 1, 10) as registered_date
          FROM member_accounts
          WHERE substr(created_at, 1, 10) BETWEEN ? AND ?
          ORDER BY id DESC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    case 'staff_directory':
      rows = db
        .prepare(`
          SELECT staff_code, name, email, role_title, can_trainer_duties, is_active, substr(created_at, 1, 10) as joined_date
          FROM staff_accounts
          WHERE substr(created_at, 1, 10) BETWEEN ? AND ?
          ORDER BY id DESC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    case 'staff_attendance':
      rows = db
        .prepare(`
          SELECT s.staff_code, s.name as staff_name, sa.attendance_date, sa.in_time, sa.out_time, sa.total_minutes, sa.status
          FROM staff_attendance sa
          JOIN staff_accounts s ON s.id = sa.staff_id
          WHERE sa.attendance_date BETWEEN ? AND ?
          ORDER BY sa.id DESC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    case 'member_attendance':
      rows = db
        .prepare(`
          SELECT COALESCE(m.client_id, m.member_code) as client_id, m.member_code, m.full_name, ma.attendance_date, ma.in_time, ma.out_time, ma.status
          FROM member_attendance ma
          JOIN member_accounts m ON m.id = ma.member_id
          WHERE ma.attendance_date BETWEEN ? AND ?
          ORDER BY ma.id DESC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    case 'membership_payments':
    case 'revenue':
      rows = db
        .prepare(`
          SELECT COALESCE(m.client_id, m.member_code) as client_id, m.member_code, m.full_name, mp.name as plan_name, p.amount, p.payment_method, p.payment_status, p.transaction_ref, substr(p.payment_date, 1, 10) as payment_date, r.receipt_number
          FROM payments p
          JOIN member_accounts m ON m.id = p.member_id
          JOIN membership_plans mp ON mp.id = p.plan_id
          LEFT JOIN receipts r ON r.payment_id = p.id
          WHERE substr(p.payment_date, 1, 10) BETWEEN ? AND ?
          ORDER BY p.id DESC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    case 'membership_renewals':
      rows = db
        .prepare(`
          SELECT COALESCE(m.client_id, m.member_code) as client_id, m.member_code, m.full_name, mp.name as plan_name, mr.previous_expiry, mr.new_expiry, substr(mr.renewed_at, 1, 10) as renewed_date
          FROM membership_renewals mr
          JOIN member_accounts m ON m.id = mr.member_id
          JOIN membership_plans mp ON mp.id = mr.plan_id
          WHERE substr(mr.renewed_at, 1, 10) BETWEEN ? AND ?
          ORDER BY mr.id DESC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    case 'expired_memberships':
      rows = db
        .prepare(`
          SELECT COALESCE(m.client_id, m.member_code) as client_id, m.member_code, m.full_name, m.mobile, mm.plan_name, mm.start_date, mm.expiry_date, mm.status
          FROM member_memberships mm
          JOIN member_accounts m ON m.id = mm.member_id
          WHERE mm.status = 'EXPIRED' AND mm.expiry_date BETWEEN ? AND ?
          ORDER BY mm.expiry_date DESC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    case 'reviews':
      rows = db
        .prepare(`
          SELECT COALESCE(m.client_id, m.member_code) as client_id, m.member_code, m.full_name, r.review_date,
                 r.overall_rating, r.cleanliness_rating, r.trainer_rating, r.equipment_rating,
                 r.written_review, r.status, r.admin_note
          FROM member_reviews r
          JOIN member_accounts m ON m.id = r.member_id
          WHERE r.review_date BETWEEN ? AND ?
          ORDER BY r.id DESC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    case 'freeze_requests':
      rows = db
        .prepare(`
          SELECT COALESCE(m.client_id, m.member_code) as client_id, m.member_code, m.full_name, fr.start_date, fr.end_date, fr.reason, fr.status, substr(fr.created_at, 1, 10) as requested_date
          FROM membership_freeze_requests fr
          JOIN member_accounts m ON m.id = fr.member_id
          WHERE substr(fr.created_at, 1, 10) BETWEEN ? AND ?
          ORDER BY fr.id DESC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    case 'extension_requests':
      rows = db
        .prepare(`
          SELECT COALESCE(m.client_id, m.member_code) as client_id, m.member_code, m.full_name, er.requested_days, er.new_requested_expiry, er.reason, er.status, substr(er.created_at, 1, 10) as requested_date
          FROM membership_extension_requests er
          JOIN member_accounts m ON m.id = er.member_id
          WHERE substr(er.created_at, 1, 10) BETWEEN ? AND ?
          ORDER BY er.id DESC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    case 'leave_requests':
      rows = db
        .prepare(`
          SELECT s.staff_code, s.name as staff_name, lr.start_date, lr.end_date, lr.total_days, lr.reason, lr.status
          FROM leave_requests lr
          JOIN staff_accounts s ON s.id = lr.staff_id
          WHERE lr.start_date BETWEEN ? AND ?
          ORDER BY lr.id DESC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    case 'permission_requests':
      rows = db
        .prepare(`
          SELECT s.staff_code, s.name as staff_name, pr.request_date, pr.from_time, pr.to_time, pr.reason, pr.status
          FROM permission_requests pr
          JOIN staff_accounts s ON s.id = pr.staff_id
          WHERE pr.request_date BETWEEN ? AND ?
          ORDER BY pr.id DESC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    case 'daily_weight_progress':
      rows = db
        .prepare(`
          SELECT COALESCE(m.client_id, m.member_code) as client_id, m.member_code, m.full_name, wh.day_number, wh.entry_date, wh.session_type, wh.weight_kg, wh.recorded_at
          FROM weight_history wh
          JOIN member_accounts m ON m.id = wh.member_id
          WHERE wh.entry_date BETWEEN ? AND ?
          ORDER BY m.id ASC, wh.day_number ASC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    case 'login_history':
      rows = db
        .prepare(`
          SELECT user_role, user_code, user_name, identifier_used, status, failure_reason, ip_address, created_at
          FROM login_history
          WHERE substr(created_at, 1, 10) BETWEEN ? AND ?
          ORDER BY id DESC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    case 'activity_logs':
      rows = db
        .prepare(`
          SELECT user_name, user_id_code, user_role, action_performed, previous_value, updated_value, related_record_id, created_at
          FROM activity_logs
          WHERE substr(created_at, 1, 10) BETWEEN ? AND ?
          ORDER BY id DESC
        `)
        .all(from, to) as Array<Record<string, unknown>>;
      break;
    default:
      rows = [];
  }

  res.json({ type, from, to, rows });
});
