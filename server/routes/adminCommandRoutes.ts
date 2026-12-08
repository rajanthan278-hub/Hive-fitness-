import { Router } from 'express';
import {
  addDaysToDate,
  db,
  getSetting,
  logActivity,
  serverNowISO,
  serverTodayDate,
  syncExpiredMemberships,
} from '../db.ts';
import {
  hashPassword,
  parsePermissionsJson,
  requireAdminPermission,
  requireSuperAdmin,
  verifyPassword,
} from '../auth.ts';
import { ADMIN_PERMISSION_MODULES, type AdminTier } from '../../src/types/gym.ts';

export const adminCommandRouter = Router();

const VALID_MANAGER_MODULES = ADMIN_PERMISSION_MODULES.map((m) => m.key);

// ==================== ATTENDANCE MANAGEMENT ====================
adminCommandRouter.get('/attendance', requireAdminPermission('attendance'), (req, res) => {
  syncExpiredMemberships();
  const today = serverTodayDate();
  const dateFilter = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : '';
  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const clauses: string[] = [];
  const params: string[] = [];
  if (dateFilter) {
    clauses.push('ma.attendance_date = ?');
    params.push(dateFilter);
  }
  if (statusFilter && ['CHECKED_IN', 'CHECKED_OUT'].includes(statusFilter)) {
    clauses.push('ma.status = ?');
    params.push(statusFilter);
  }
  if (search) {
    clauses.push('(lower(m.full_name) LIKE ? OR lower(m.member_code) LIKE ? OR lower(COALESCE(m.client_id, \'\')) LIKE ? OR lower(m.mobile) LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const records = db
    .prepare(`
      SELECT ma.*, m.member_code, m.client_id, m.full_name, m.mobile, m.account_status,
             mm.plan_name, mm.status as membership_status, mm.expiry_date
      FROM member_attendance ma
      JOIN member_accounts m ON m.id = ma.member_id
      LEFT JOIN member_memberships mm ON mm.id = (
        SELECT id FROM member_memberships WHERE member_id = m.id ORDER BY id DESC LIMIT 1
      )
      ${where}
      ORDER BY ma.id DESC
      LIMIT 300
    `)
    .all(...params);

  const todayCount = (db.prepare('SELECT COUNT(*) as c FROM member_attendance WHERE attendance_date = ?').get(today) as { c: number }).c;
  const currentlyInside = (db.prepare("SELECT COUNT(*) as c FROM member_attendance WHERE status = 'CHECKED_IN'").get() as { c: number }).c;
  const completedToday = (
    db.prepare("SELECT COUNT(*) as c FROM member_attendance WHERE attendance_date = ? AND status = 'CHECKED_OUT'").get(today) as { c: number }
  ).c;

  const blockedOrInactiveMembers = db
    .prepare(`
      SELECT m.id, m.member_code, m.client_id, m.full_name, m.mobile, m.account_status,
             mm.plan_name, COALESCE(mm.status, 'NO_ACTIVE_PLAN') as membership_status, mm.expiry_date
      FROM member_accounts m
      LEFT JOIN member_memberships mm ON mm.id = (
        SELECT id FROM member_memberships WHERE member_id = m.id ORDER BY id DESC LIMIT 1
      )
      WHERE m.account_status != 'ACTIVE'
         OR mm.id IS NULL
         OR mm.status != 'ACTIVE'
      ORDER BY m.id DESC
    `)
    .all();

  const activeEligibleMembers = db
    .prepare(`
      SELECT m.id, m.member_code, m.client_id, m.full_name, mm.plan_name, mm.expiry_date
      FROM member_accounts m
      JOIN member_memberships mm ON mm.id = (
        SELECT id FROM member_memberships WHERE member_id = m.id ORDER BY id DESC LIMIT 1
      )
      WHERE m.account_status = 'ACTIVE'
        AND mm.status = 'ACTIVE'
        AND NOT EXISTS (
          SELECT 1 FROM member_attendance ma WHERE ma.member_id = m.id AND ma.status = 'CHECKED_IN'
        )
      ORDER BY m.full_name ASC
    `)
    .all();

  res.json({
    serverDate: today,
    summary: {
      todayCount,
      currentlyInside,
      completedToday,
      blockedMembersCount: blockedOrInactiveMembers.length,
    },
    records,
    blockedOrInactiveMembers,
    activeEligibleMembers,
  });
});

adminCommandRouter.post('/attendance/check-in', requireAdminPermission('attendance'), (req, res) => {
  syncExpiredMemberships();
  const memberId = Number(req.body?.memberId);
  if (!Number.isInteger(memberId) || memberId <= 0) {
    res.status(400).json({ error: 'Select a valid member.' });
    return;
  }

  const member = db
    .prepare('SELECT id, member_code, client_id, full_name, account_status FROM member_accounts WHERE id = ?')
    .get(memberId) as
    | { id: number; member_code: string; client_id: string | null; full_name: string; account_status: string }
    | undefined;

  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }
  if (member.account_status !== 'ACTIVE') {
    res.status(403).json({ error: 'Check-in blocked: Member account is suspended/inactive.' });
    return;
  }

  const latestMem = db
    .prepare('SELECT id, status, expiry_date FROM member_memberships WHERE member_id = ? ORDER BY id DESC LIMIT 1')
    .get(memberId) as { id: number; status: string; expiry_date: string } | undefined;

  if (!latestMem || latestMem.status !== 'ACTIVE' || !member.client_id) {
    res.status(403).json({
      error: `Check-in blocked: Member does not have a verified active membership (${latestMem?.status || 'NO_ACTIVE_PLAN'}).`,
    });
    return;
  }

  const openSession = db
    .prepare("SELECT id FROM member_attendance WHERE member_id = ? AND status = 'CHECKED_IN'")
    .get(memberId) as { id: number } | undefined;
  if (openSession) {
    res.status(409).json({ error: 'Member is already checked in.' });
    return;
  }

  const now = serverNowISO();
  const today = serverTodayDate();
  const ins = db
    .prepare("INSERT INTO member_attendance (member_id, attendance_date, in_time, status, created_at) VALUES (?, ?, ?, 'CHECKED_IN', ?)")
    .run(memberId, today, now, now);

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: 'Admin recorded front-desk member check-in',
    updatedValue: `${member.client_id} (${member.full_name})`,
    relatedRecordId: `MA-${ins.lastInsertRowid}`,
  });

  res.status(201).json({ ok: true, id: Number(ins.lastInsertRowid), inTime: now });
});

adminCommandRouter.post('/attendance/check-out/:id', requireAdminPermission('attendance'), (req, res) => {
  const attendanceId = Number(req.params.id);
  const att = db
    .prepare(`
      SELECT ma.*, m.member_code, m.client_id, m.full_name
      FROM member_attendance ma
      JOIN member_accounts m ON m.id = ma.member_id
      WHERE ma.id = ?
    `)
    .get(attendanceId) as
    | { id: number; status: string; member_code: string; client_id: string | null; full_name: string }
    | undefined;

  if (!att) {
    res.status(404).json({ error: 'Attendance record not found.' });
    return;
  }
  if (att.status !== 'CHECKED_IN') {
    res.status(400).json({ error: 'Member is already checked out.' });
    return;
  }

  const now = serverNowISO();
  db.prepare("UPDATE member_attendance SET out_time = ?, status = 'CHECKED_OUT' WHERE id = ?").run(now, attendanceId);
  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: 'Admin recorded member check-out',
    previousValue: 'CHECKED_IN',
    updatedValue: `CHECKED_OUT · ${att.client_id || att.member_code} (${att.full_name})`,
    relatedRecordId: `MA-${attendanceId}`,
  });

  res.json({ ok: true, outTime: now });
});

// ==================== REVIEWS & FEEDBACK ====================
adminCommandRouter.get('/reviews', requireAdminPermission('reviews'), (req, res) => {
  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const allRows = db
    .prepare(`
      SELECT r.*, m.member_code, m.client_id, m.full_name, m.email, m.mobile
      FROM member_reviews r
      JOIN member_accounts m ON m.id = r.member_id
      ORDER BY r.id DESC
    `)
    .all() as Array<Record<string, unknown>>;

  let sumOverall = 0;
  let sumCleanliness = 0;
  let sumTrainer = 0;
  let sumEquipment = 0;
  const counts = { PUBLISHED: 0, REVIEWED: 0, FLAGGED: 0, HIDDEN: 0 };

  for (const r of allRows) {
    sumOverall += Number(r.overall_rating || 0);
    sumCleanliness += Number(r.cleanliness_rating || 0);
    sumTrainer += Number(r.trainer_rating || 0);
    sumEquipment += Number(r.equipment_rating || 0);
    const st = String(r.status || 'PUBLISHED') as keyof typeof counts;
    if (st in counts) counts[st] += 1;
  }

  const total = allRows.length;
  const filtered = allRows.filter((r) => {
    const st = String(r.status || 'PUBLISHED');
    if (statusFilter && ['PUBLISHED', 'REVIEWED', 'FLAGGED', 'HIDDEN'].includes(statusFilter) && st !== statusFilter) {
      return false;
    }
    if (search) {
      const hay = `${r.full_name} ${r.member_code} ${r.client_id || ''} ${r.written_review} ${r.overall_feedback} ${r.trainer_feedback}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  res.json({
    summary: {
      totalReviews: total,
      avgOverall: total ? Number((sumOverall / total).toFixed(2)) : 0,
      avgCleanliness: total ? Number((sumCleanliness / total).toFixed(2)) : 0,
      avgTrainer: total ? Number((sumTrainer / total).toFixed(2)) : 0,
      avgEquipment: total ? Number((sumEquipment / total).toFixed(2)) : 0,
      counts,
    },
    reviews: filtered,
  });
});

adminCommandRouter.patch('/reviews/:id', requireAdminPermission('reviews'), (req, res) => {
  const reviewId = Number(req.params.id);
  const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
  const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim() : '';

  if (!['PUBLISHED', 'REVIEWED', 'FLAGGED', 'HIDDEN'].includes(status)) {
    res.status(400).json({ error: 'Invalid review status.' });
    return;
  }

  const existing = db
    .prepare(`
      SELECT r.id, r.status, m.member_code, m.client_id, m.full_name
      FROM member_reviews r
      JOIN member_accounts m ON m.id = r.member_id
      WHERE r.id = ?
    `)
    .get(reviewId) as
    | { id: number; status: string; member_code: string; client_id: string | null; full_name: string }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Review not found.' });
    return;
  }

  const now = serverNowISO();
  db.prepare(
    'UPDATE member_reviews SET status = ?, admin_note = ?, reviewed_by_admin_id = ?, reviewed_at = ?, is_public = ? WHERE id = ?'
  ).run(status, adminNote, req.authUser!.id, now, status === 'PUBLISHED' || status === 'REVIEWED' ? 1 : 0, reviewId);

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: `Admin updated client review status to ${status}`,
    previousValue: existing.status,
    updatedValue: `${status} · ${existing.client_id || existing.member_code}${adminNote ? ` (${adminNote})` : ''}`,
    relatedRecordId: `REV-${reviewId}`,
  });

  res.json({ ok: true });
});

// ==================== NOTIFICATIONS & EXPIRY REMINDERS ====================
adminCommandRouter.post('/notifications/expiry-reminders', requireAdminPermission('notifications'), (req, res) => {
  syncExpiredMemberships();
  const today = serverTodayDate();
  const reminderDays = Math.max(1, Number(getSetting('renewal_reminder_days', '7')) || 7);
  const windowEnd = addDaysToDate(today, reminderDays);

  const candidates = db
    .prepare(`
      SELECT m.id as member_id, m.member_code, m.client_id, m.full_name,
             mm.plan_name, mm.expiry_date, mm.status
      FROM member_memberships mm
      JOIN member_accounts m ON m.id = mm.member_id
      WHERE mm.id = (SELECT id FROM member_memberships WHERE member_id = m.id ORDER BY id DESC LIMIT 1)
        AND m.account_status = 'ACTIVE'
        AND (
          (mm.status = 'ACTIVE' AND mm.expiry_date BETWEEN ? AND ?)
          OR mm.status = 'EXPIRED'
        )
    `)
    .all(today, windowEnd) as Array<{
    member_id: number;
    member_code: string;
    client_id: string | null;
    full_name: string;
    plan_name: string;
    expiry_date: string;
    status: string;
  }>;

  if (candidates.length === 0) {
    res.json({ ok: true, sentCount: 0, message: 'No active expiring or recently expired memberships require reminders.' });
    return;
  }

  const now = serverNowISO();
  let sentCount = 0;
  const insertStmt = db.prepare(`
    INSERT INTO notifications (title, message, category, target_audience, recipient_role, recipient_id, recipient_label, created_by_admin_id, delivery_status, created_at)
    VALUES (?, ?, 'MEMBERSHIP', 'INDIVIDUAL', 'MEMBER', ?, ?, ?, 'DELIVERED', ?)
  `);

  for (const c of candidates) {
    const alreadySentToday = db
      .prepare(`
        SELECT id FROM notifications
        WHERE target_audience = 'INDIVIDUAL' AND recipient_role = 'MEMBER' AND recipient_id = ?
          AND category = 'MEMBERSHIP' AND substr(created_at, 1, 10) = ?
          AND title LIKE '%Membership%'
      `)
      .get(c.member_id, today);
    if (alreadySentToday) continue;

    const isExpired = c.status === 'EXPIRED' || c.expiry_date < today;
    const title = isExpired ? 'Membership Expired — Renew Now' : 'Membership Expiring Soon';
    const message = isExpired
      ? `Hi ${c.full_name}, your ${c.plan_name} expired on ${c.expiry_date}. Please renew your membership inside HIVE FITNESS to restore gym check-in access.`
      : `Hi ${c.full_name}, your ${c.plan_name} expires on ${c.expiry_date}. Renew in advance to avoid any interruption to your training access.`;

    insertStmt.run(title, message, c.member_id, `${c.full_name} (${c.client_id || c.member_code})`, req.authUser!.id, now);
    sentCount += 1;
  }

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: 'Admin triggered membership expiry reminders',
    updatedValue: `Sent ${sentCount} reminder notification(s)`,
    relatedRecordId: 'EXPIRY-REMINDERS',
  });

  res.status(201).json({ ok: true, sentCount, evaluatedCount: candidates.length });
});

// ==================== WEIGHT CORRECTION APPROVALS ====================
adminCommandRouter.post('/weight-correction-requests/:id/review', requireAdminPermission('approvals'), (req, res) => {
  const id = Number(req.params.id);
  const decision = req.body?.decision as 'APPROVED' | 'REJECTED';
  const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim() : '';

  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    res.status(400).json({ error: 'Invalid decision.' });
    return;
  }
  if (adminNote.length < 3) {
    res.status(400).json({ error: 'Please provide an audit review note (min 3 characters).' });
    return;
  }

  const row = db
    .prepare(`
      SELECT wcr.*, m.member_code, m.client_id, wh.entry_date, wh.session_type, wh.weight_kg as original_weight_kg
      FROM weight_correction_requests wcr
      JOIN member_accounts m ON m.id = wcr.member_id
      JOIN weight_history wh ON wh.id = wcr.weight_entry_id
      WHERE wcr.id = ?
    `)
    .get(id) as
    | {
        id: number;
        status: string;
        member_code: string;
        client_id: string | null;
        entry_date: string;
        session_type: string;
        original_weight_kg: number;
        requested_weight_kg: number;
      }
    | undefined;

  if (!row || row.status !== 'PENDING') {
    res.status(400).json({ error: 'Weight correction request not found or already reviewed.' });
    return;
  }

  db.prepare(
    'UPDATE weight_correction_requests SET status = ?, reviewed_by_admin_id = ?, admin_note = ?, reviewed_at = ? WHERE id = ?'
  ).run(decision, req.authUser!.id, adminNote, serverNowISO(), id);

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: `Admin ${decision.toLowerCase()} weight correction request (audited)`,
    previousValue: `${row.original_weight_kg.toFixed(3)} kg (${row.entry_date} ${row.session_type})`,
    updatedValue: `${decision} · Requested ${row.requested_weight_kg.toFixed(3)} kg (${adminNote})`,
    relatedRecordId: `WCR-${id}`,
  });

  res.json({ ok: true });
});

// ==================== ADMIN PROFILE & PASSWORD ====================
adminCommandRouter.get('/profile', (req, res) => {
  const admin = db
    .prepare('SELECT id, admin_code, name, email, role_tier, mobile, profile_photo, permissions_json, is_active, last_login_at, created_at FROM admin_accounts WHERE id = ?')
    .get(req.authUser!.id) as Record<string, unknown> | undefined;

  if (!admin) {
    res.status(404).json({ error: 'Admin profile not found.' });
    return;
  }

  const loginHistory = db
    .prepare("SELECT * FROM login_history WHERE user_role = 'ADMIN' AND (user_id = ? OR user_code = ?) ORDER BY id DESC LIMIT 20")
    .all(req.authUser!.id, req.authUser!.code);

  res.json({
    profile: {
      ...admin,
      permissions:
        admin.role_tier === 'SUPER_ADMIN'
          ? VALID_MANAGER_MODULES
          : parsePermissionsJson(String(admin.permissions_json || '[]')),
    },
    loginHistory,
  });
});

adminCommandRouter.patch('/profile', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  const profilePhoto = typeof req.body?.profilePhoto === 'string' ? req.body.profilePhoto.trim() : undefined;

  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Valid name and email are required.' });
    return;
  }
  if (mobile && !/^[+\d][\d\s-]{6,18}$/.test(mobile)) {
    res.status(400).json({ error: 'Please provide a valid mobile number.' });
    return;
  }
  if (profilePhoto !== undefined && profilePhoto.length > 0) {
    if (!profilePhoto.startsWith('data:image/') || profilePhoto.length > 350000) {
      res.status(400).json({ error: 'Profile photo must be a valid image under 350 KB.' });
      return;
    }
  }

  const dup = db
    .prepare('SELECT id FROM admin_accounts WHERE lower(email) = ? AND id != ?')
    .get(email, req.authUser!.id);
  if (dup) {
    res.status(409).json({ error: 'Another admin account already uses this email.' });
    return;
  }

  const current = db
    .prepare('SELECT name, email, mobile, profile_photo FROM admin_accounts WHERE id = ?')
    .get(req.authUser!.id) as { name: string; email: string; mobile: string; profile_photo: string } | undefined;
  if (!current) {
    res.status(404).json({ error: 'Admin account not found.' });
    return;
  }

  const nextPhoto = profilePhoto !== undefined ? profilePhoto : current.profile_photo;
  db.prepare('UPDATE admin_accounts SET name = ?, email = ?, mobile = ?, profile_photo = ? WHERE id = ?').run(
    name,
    email,
    mobile,
    nextPhoto,
    req.authUser!.id
  );

  logActivity({
    userName: name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: 'Admin updated own profile',
    previousValue: `${current.name} (${current.email})`,
    updatedValue: `${name} (${email})`,
    relatedRecordId: req.authUser!.code,
  });

  res.json({ ok: true });
});

adminCommandRouter.post('/change-password', (req, res) => {
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (!currentPassword || newPassword.length < 8) {
    res.status(400).json({ error: 'Current password and new password (min 8 chars) are required.' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'New password and confirmation do not match.' });
    return;
  }

  const admin = db
    .prepare('SELECT id, password_hash FROM admin_accounts WHERE id = ?')
    .get(req.authUser!.id) as { id: number; password_hash: string } | undefined;
  if (!admin || !verifyPassword(currentPassword, admin.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  db.prepare('UPDATE admin_accounts SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), admin.id);
  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: 'Admin changed account password',
    relatedRecordId: req.authUser!.code,
  });

  res.json({ ok: true });
});

// ==================== SECURITY, RBAC & LOGIN HISTORY ====================
adminCommandRouter.get('/security', requireAdminPermission('security'), (req, res) => {
  const roleFilter = typeof req.query.role === 'string' ? req.query.role.trim() : '';
  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';

  const admins = db
    .prepare('SELECT id, admin_code, name, email, role_tier, mobile, permissions_json, is_active, last_login_at, created_at FROM admin_accounts ORDER BY id ASC')
    .all() as Array<{ role_tier: string; is_active: number; permissions_json: string } & Record<string, unknown>>;

  const formattedAdmins = admins.map((a) => ({
    ...a,
    permissions:
      a.role_tier === 'SUPER_ADMIN'
        ? VALID_MANAGER_MODULES
        : parsePermissionsJson(String(a.permissions_json || '[]'), ['overview', 'attendance', 'reviews']),
  }));

  const staff = db
    .prepare('SELECT id, staff_code, name, email, role_title, can_trainer_duties, permissions_json, is_active FROM staff_accounts ORDER BY id DESC')
    .all() as Array<Record<string, unknown>>;

  const clauses: string[] = [];
  const params: string[] = [];
  if (roleFilter && ['MEMBER', 'STAFF', 'ADMIN'].includes(roleFilter)) {
    clauses.push('user_role = ?');
    params.push(roleFilter);
  }
  if (statusFilter && ['SUCCESS', 'FAILED', 'BLOCKED'].includes(statusFilter)) {
    clauses.push('status = ?');
    params.push(statusFilter);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const loginHistory = db.prepare(`SELECT * FROM login_history ${where} ORDER BY id DESC LIMIT 150`).all(...params);

  const failedLast24h = (
    db
      .prepare("SELECT COUNT(*) as c FROM login_history WHERE status IN ('FAILED', 'BLOCKED') AND created_at >= ?")
      .get(new Date(Date.now() - 86400000).toISOString()) as { c: number }
  ).c;

  res.json({
    admins: formattedAdmins,
    staff,
    loginHistory,
    stats: {
      adminCount: formattedAdmins.length,
      superAdminCount: formattedAdmins.filter((a) => a.role_tier === 'SUPER_ADMIN' && a.is_active === 1).length,
      managerCount: formattedAdmins.filter((a) => a.role_tier === 'MANAGER' && a.is_active === 1).length,
      failedLast24h,
    },
  });
});

adminCommandRouter.post('/admins', requireSuperAdmin, (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  const roleTier: AdminTier = req.body?.roleTier === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'MANAGER';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const rawPerms: unknown[] = Array.isArray(req.body?.permissions) ? req.body.permissions : ['overview', 'attendance', 'reviews'];
  const sanitizedPerms = Array.from(
    new Set(
      rawPerms.filter(
        (p): p is (typeof VALID_MANAGER_MODULES)[number] =>
          typeof p === 'string' && VALID_MANAGER_MODULES.includes(p as (typeof VALID_MANAGER_MODULES)[number])
      )
    )
  );
  const finalPerms = roleTier === 'SUPER_ADMIN' ? VALID_MANAGER_MODULES : sanitizedPerms.length > 0 ? sanitizedPerms : ['overview'];

  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
    res.status(400).json({ error: 'Valid name, email, and password (min 8 chars) are required.' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const dup = db.prepare('SELECT id FROM admin_accounts WHERE lower(email) = ?').get(email);
    if (dup) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'An admin or manager with this email already exists.' });
      return;
    }

    const row = db.prepare("SELECT last_val FROM sequences WHERE seq_key = 'ADMIN'").get() as { last_val: number } | undefined;
    const nextVal = (row ? row.last_val : 0) + 1;
    db.prepare("INSERT INTO sequences (seq_key, last_val) VALUES ('ADMIN', ?) ON CONFLICT(seq_key) DO UPDATE SET last_val = excluded.last_val").run(nextVal);
    const adminCode = `ADMIN-${String(nextVal).padStart(4, '0')}`;
    const now = serverNowISO();

    const ins = db
      .prepare(`
        INSERT INTO admin_accounts (admin_code, name, email, role_tier, mobile, permissions_json, password_hash, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
      `)
      .run(adminCode, name, email, roleTier, mobile, JSON.stringify(finalPerms), hashPassword(password), now);

    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.code,
      userRole: 'ADMIN',
      actionPerformed: `Super Admin created ${roleTier === 'SUPER_ADMIN' ? 'Super Admin' : 'Manager'} account`,
      updatedValue: `${adminCode} · ${name} (${email})`,
      relatedRecordId: adminCode,
    });
    db.exec('COMMIT');

    res.status(201).json({ ok: true, id: Number(ins.lastInsertRowid), adminCode });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create admin user' });
  }
});

adminCommandRouter.patch('/admins/:id', requireSuperAdmin, (req, res) => {
  const targetId = Number(req.params.id);
  const target = db.prepare('SELECT * FROM admin_accounts WHERE id = ?').get(targetId) as
    | { id: number; admin_code: string; name: string; email: string; role_tier: string; mobile: string; permissions_json: string; is_active: number }
    | undefined;

  if (!target) {
    res.status(404).json({ error: 'Admin/Manager account not found.' });
    return;
  }

  const nextActive = typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : target.is_active;
  const nextTier: AdminTier =
    req.body?.roleTier === 'MANAGER' || req.body?.roleTier === 'SUPER_ADMIN'
      ? req.body.roleTier
      : target.role_tier === 'MANAGER'
      ? 'MANAGER'
      : 'SUPER_ADMIN';

  if (target.id === req.authUser!.id && (!nextActive || nextTier !== 'SUPER_ADMIN')) {
    res.status(400).json({ error: 'You cannot deactivate or demote your own active Super Admin session.' });
    return;
  }

  const nextName = typeof req.body?.name === 'string' && req.body.name.trim().length >= 2 ? req.body.name.trim() : target.name;
  const nextMobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : target.mobile;
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (newPassword && newPassword.length < 8) {
    res.status(400).json({ error: 'Reset password must be at least 8 characters.' });
    return;
  }

  let nextPermsJson = target.permissions_json;
  if (Array.isArray(req.body?.permissions)) {
    const sanitized = Array.from(
      new Set(
        req.body.permissions.filter(
          (p: unknown): p is (typeof VALID_MANAGER_MODULES)[number] =>
            typeof p === 'string' && VALID_MANAGER_MODULES.includes(p as (typeof VALID_MANAGER_MODULES)[number])
        )
      )
    );
    nextPermsJson = JSON.stringify(nextTier === 'SUPER_ADMIN' ? VALID_MANAGER_MODULES : sanitized);
  } else if (nextTier === 'SUPER_ADMIN') {
    nextPermsJson = JSON.stringify(VALID_MANAGER_MODULES);
  }

  if (newPassword) {
    db.prepare(
      'UPDATE admin_accounts SET name = ?, mobile = ?, role_tier = ?, permissions_json = ?, is_active = ?, password_hash = ? WHERE id = ?'
    ).run(nextName, nextMobile, nextTier, nextPermsJson, nextActive, hashPassword(newPassword), targetId);
  } else {
    db.prepare(
      'UPDATE admin_accounts SET name = ?, mobile = ?, role_tier = ?, permissions_json = ?, is_active = ? WHERE id = ?'
    ).run(nextName, nextMobile, nextTier, nextPermsJson, nextActive, targetId);
  }

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'ADMIN',
    actionPerformed: 'Super Admin updated Admin/Manager access permissions',
    previousValue: `Tier: ${target.role_tier}, Active: ${target.is_active}`,
    updatedValue: `Tier: ${nextTier}, Active: ${nextActive}${newPassword ? ', Password Reset' : ''}`,
    relatedRecordId: target.admin_code,
  });

  res.json({ ok: true });
});
