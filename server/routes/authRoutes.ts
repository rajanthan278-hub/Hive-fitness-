import { Router } from 'express';
import crypto from 'node:crypto';
import { db, logActivity, nextClientId, nextSequentialCode, serverNowISO, serverTodayDate, syncExpiredMemberships } from '../db.ts';
import { hashPassword, requireAuth, signToken, verifyPassword } from '../auth.ts';
import type { UserRole } from '../../src/types/gym.ts';

export const authRouter = Router();

function isEnvAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

authRouter.get('/bootstrap-status', (_req, res) => {
  syncExpiredMemberships();
  const adminCount = db.prepare('SELECT COUNT(*) as c FROM admin_accounts').get() as { c: number };
  const plans = db.prepare('SELECT * FROM membership_plans WHERE is_active = 1 ORDER BY duration_days ASC').all();
  const paymentMethods = db.prepare('SELECT * FROM payment_methods WHERE is_active = 1 ORDER BY id ASC').all();
  const settingsRows = db.prepare('SELECT setting_key, setting_value FROM gym_settings').all() as Array<{ setting_key: string; setting_value: string }>;
  const settings = Object.fromEntries(settingsRows.map((r) => [r.setting_key, r.setting_value]));

  res.json({
    adminExists: adminCount.c > 0,
    envAdminConfigured: isEnvAdminConfigured(),
    plans,
    paymentMethods,
    settings,
    serverDate: serverTodayDate(),
  });
});

authRouter.post('/admin-bootstrap', (req, res) => {
  if (isEnvAdminConfigured()) {
    res.status(403).json({ error: 'Admin setup is managed by environment configuration.' });
    return;
  }

  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
    res.status(400).json({ error: 'Provide valid admin name, email, and a password of at least 8 characters.' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const existing = db.prepare('SELECT COUNT(*) as c FROM admin_accounts').get() as { c: number };
    if (existing.c > 0) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'Initial Admin account has already been claimed.' });
      return;
    }

    const adminCode = nextSequentialCode('ADMIN');
    const now = serverNowISO();
    const result = db
      .prepare('INSERT INTO admin_accounts (admin_code, name, email, password_hash, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)')
      .run(adminCode, name, email, hashPassword(password), now);

    const adminId = Number(result.lastInsertRowid);
    logActivity({
      userName: name,
      userIdCode: adminCode,
      userRole: 'ADMIN',
      actionPerformed: 'Initial Admin account created',
      updatedValue: email,
      relatedRecordId: adminCode,
    });
    db.exec('COMMIT');

    const token = signToken({ id: adminId, code: adminCode, role: 'ADMIN' });
    res.status(201).json({
      token,
      user: {
        id: adminId,
        code: adminCode,
        name,
        email,
        role: 'ADMIN' as UserRole,
        canTrainerDuties: true,
        roleTitle: 'Administrator',
      },
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Admin setup failed' });
  }
});

authRouter.post('/member-register', (req, res) => {
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const dob = typeof req.body?.dob === 'string' ? req.body.dob.trim() : '';
  const gender = typeof req.body?.gender === 'string' ? req.body.gender.trim() : '';
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Full Name is required.' });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
    res.status(400).json({ error: 'Valid Date of Birth (YYYY-MM-DD) is required.' });
    return;
  }
  if (!['Male', 'Female', 'Other', 'Prefer not to say'].includes(gender)) {
    res.status(400).json({ error: 'Please select a valid Gender.' });
    return;
  }
  if (!/^[+\d][\d\s-]{6,18}$/.test(mobile)) {
    res.status(400).json({ error: 'Please enter a valid Mobile Number.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid Email Address.' });
    return;
  }
  if (address.length < 5) {
    res.status(400).json({ error: 'Complete residential Address is required.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Password and Confirm Password do not match.' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const dupEmail = db.prepare('SELECT id FROM member_accounts WHERE lower(email) = ?').get(email);
    if (dupEmail) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'An account with this email address already exists.' });
      return;
    }
    const dupMobile = db.prepare('SELECT id FROM member_accounts WHERE mobile = ?').get(mobile);
    if (dupMobile) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'An account with this mobile number already exists.' });
      return;
    }

    const memberCode = nextSequentialCode('MEMBER');
    const clientId = nextClientId();
    const now = serverNowISO();
    const resInsert = db
      .prepare(`
        INSERT INTO member_accounts
        (member_code, client_id, full_name, dob, gender, mobile, email, address, password_hash, account_status, onboarding_step, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'MEDICAL', ?, ?)
      `)
      .run(memberCode, clientId, fullName, dob, gender, mobile, email, address, hashPassword(password), now, now);

    const memberId = Number(resInsert.lastInsertRowid);
    logActivity({
      userName: fullName,
      userIdCode: clientId,
      userRole: 'MEMBER',
      actionPerformed: 'Member registered',
      updatedValue: `${clientId} / ${memberCode} (${email})`,
      relatedRecordId: clientId,
    });
    db.exec('COMMIT');

    const token = signToken({ id: memberId, code: memberCode, role: 'MEMBER' });
    res.status(201).json({
      token,
      user: {
        id: memberId,
        code: memberCode,
        clientId,
        name: fullName,
        email,
        role: 'MEMBER' as UserRole,
        onboardingStep: 'MEDICAL',
      },
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Registration failed' });
  }
});

authRouter.post('/login', (req, res) => {
  syncExpiredMemberships();
  const role = req.body?.role as UserRole | undefined;
  const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!role || !['MEMBER', 'STAFF', 'ADMIN'].includes(role) || !identifier || !password) {
    res.status(400).json({ error: 'Role, ID/Email, and Password are required.' });
    return;
  }

  if (role === 'MEMBER') {
    const member = db
      .prepare('SELECT * FROM member_accounts WHERE lower(email) = lower(?) OR lower(member_code) = lower(?) OR lower(client_id) = lower(?)')
      .get(identifier, identifier, identifier) as
      | {
          id: number;
          member_code: string;
          client_id: string | null;
          full_name: string;
          email: string;
          password_hash: string;
          account_status: string;
          onboarding_step: 'MEDICAL' | 'TERMS' | 'PAYMENT' | 'COMPLETE';
        }
      | undefined;

    if (!member || !verifyPassword(password, member.password_hash)) {
      res.status(401).json({ error: 'Invalid Client ID/Member ID/Email or password.' });
      return;
    }
    if (member.account_status !== 'ACTIVE') {
      res.status(403).json({ error: 'Your Member account is currently suspended. Contact gym administration.' });
      return;
    }

    const token = signToken({ id: member.id, code: member.member_code, role: 'MEMBER' });
    res.json({
      token,
      user: {
        id: member.id,
        code: member.member_code,
        clientId: member.client_id || undefined,
        name: member.full_name,
        email: member.email,
        role: 'MEMBER' as UserRole,
        onboardingStep: member.onboarding_step,
      },
    });
    return;
  }

  if (role === 'STAFF') {
    const staff = db
      .prepare('SELECT * FROM staff_accounts WHERE lower(staff_code) = lower(?) OR lower(email) = lower(?)')
      .get(identifier, identifier) as
      | {
          id: number;
          staff_code: string;
          name: string;
          email: string;
          role_title: string;
          can_trainer_duties: number;
          is_active: number;
          password_hash: string;
        }
      | undefined;

    if (!staff || !verifyPassword(password, staff.password_hash)) {
      res.status(401).json({ error: 'Invalid Staff ID/Email or password.' });
      return;
    }
    if (!staff.is_active) {
      res.status(403).json({ error: 'This Staff account has been deactivated by Admin.' });
      return;
    }

    // Automatically record Staff In Time upon login using server time if no active session exists
    const today = serverTodayDate();
    const now = serverNowISO();
    const openSession = db
      .prepare("SELECT id FROM staff_attendance WHERE staff_id = ? AND status = 'CHECKED_IN'")
      .get(staff.id) as { id: number } | undefined;

    if (!openSession) {
      const attRes = db
        .prepare("INSERT INTO staff_attendance (staff_id, attendance_date, in_time, status, created_at) VALUES (?, ?, ?, 'CHECKED_IN', ?)")
        .run(staff.id, today, now, now);
      logActivity({
        userName: staff.name,
        userIdCode: staff.staff_code,
        userRole: 'STAFF',
        actionPerformed: 'Staff logged in and auto-checked in',
        updatedValue: `In Time: ${now}`,
        relatedRecordId: `SA-${attRes.lastInsertRowid}`,
      });
    } else {
      logActivity({
        userName: staff.name,
        userIdCode: staff.staff_code,
        userRole: 'STAFF',
        actionPerformed: 'Staff logged in (active attendance session resumed)',
        relatedRecordId: `SA-${openSession.id}`,
      });
    }

    const token = signToken({ id: staff.id, code: staff.staff_code, role: 'STAFF' });
    res.json({
      token,
      user: {
        id: staff.id,
        code: staff.staff_code,
        name: staff.name,
        email: staff.email,
        role: 'STAFF' as UserRole,
        canTrainerDuties: Boolean(staff.can_trainer_duties),
        roleTitle: staff.role_title,
      },
    });
    return;
  }

  // ADMIN LOGIN
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const envEmail = (process.env.ADMIN_EMAIL?.trim() || 'admin@hivefitness.local').toLowerCase();

  if (envPass && envPass.length > 0) {
    const passBuf = Buffer.from(password);
    const envBuf = Buffer.from(envPass);
    const passMatch = passBuf.length === envBuf.length && crypto.timingSafeEqual(passBuf, envBuf);
    const idLower = identifier.toLowerCase();
    if (passMatch && (idLower === envEmail || idLower === 'admin' || idLower === 'admin-0001')) {
      let admin = db.prepare('SELECT * FROM admin_accounts ORDER BY id ASC LIMIT 1').get() as
        | { id: number; admin_code: string; name: string; email: string }
        | undefined;
      if (!admin) {
        const code = nextSequentialCode('ADMIN');
        const now = serverNowISO();
        const ins = db
          .prepare('INSERT INTO admin_accounts (admin_code, name, email, password_hash, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)')
          .run(code, 'Gym Administrator', envEmail, hashPassword(envPass), now);
        admin = { id: Number(ins.lastInsertRowid), admin_code: code, name: 'Gym Administrator', email: envEmail };
      }
      const token = signToken({ id: admin.id, code: admin.admin_code, role: 'ADMIN' });
      res.json({
        token,
        user: {
          id: admin.id,
          code: admin.admin_code,
          name: admin.name,
          email: admin.email,
          role: 'ADMIN' as UserRole,
          canTrainerDuties: true,
          roleTitle: 'Administrator',
        },
      });
      return;
    }
  }

  const admin = db
    .prepare('SELECT * FROM admin_accounts WHERE lower(email) = lower(?) OR lower(admin_code) = lower(?)')
    .get(identifier, identifier) as
    | { id: number; admin_code: string; name: string; email: string; password_hash: string; is_active: number }
    | undefined;

  if (!admin || !verifyPassword(password, admin.password_hash)) {
    res.status(401).json({ error: 'Invalid Admin credentials.' });
    return;
  }
  if (!admin.is_active) {
    res.status(403).json({ error: 'Admin account is inactive.' });
    return;
  }

  const token = signToken({ id: admin.id, code: admin.admin_code, role: 'ADMIN' });
  res.json({
    token,
    user: {
      id: admin.id,
      code: admin.admin_code,
      name: admin.name,
      email: admin.email,
      role: 'ADMIN' as UserRole,
      canTrainerDuties: true,
      roleTitle: 'Administrator',
    },
  });
});

authRouter.get('/me', requireAuth, (req, res) => {
  const u = req.authUser!;
  let onboardingStep: 'MEDICAL' | 'TERMS' | 'PAYMENT' | 'COMPLETE' | undefined;
  if (u.role === 'MEMBER') {
    const row = db.prepare('SELECT onboarding_step FROM member_accounts WHERE id = ?').get(u.id) as { onboarding_step: 'MEDICAL' | 'TERMS' | 'PAYMENT' | 'COMPLETE' } | undefined;
    onboardingStep = row?.onboarding_step;
  }
  res.json({
    user: {
      ...u,
      onboardingStep,
    },
  });
});
