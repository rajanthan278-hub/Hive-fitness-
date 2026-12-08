import { Router } from 'express';
import { db, logActivity, serverNowISO, serverTodayDate, syncExpiredMemberships } from '../db.ts';
import { requireAuth, requireRole, requireTrainerAuthorizedStaff } from '../auth.ts';

export const staffRouter = Router();

staffRouter.use(requireAuth, requireRole('STAFF'));

staffRouter.get('/dashboard', (req, res) => {
  syncExpiredMemberships();
  const staffId = req.authUser!.id;
  const today = serverTodayDate();

  const staff = db
    .prepare('SELECT id, staff_code, name, email, role_title, responsibilities, can_trainer_duties, permissions_json, is_active, created_at FROM staff_accounts WHERE id = ?')
    .get(staffId) as {
    id: number;
    staff_code: string;
    name: string;
    email: string;
    role_title: string;
    responsibilities: string;
    can_trainer_duties: number;
    permissions_json: string;
    is_active: number;
    created_at: string;
  };
  const staffPerms = req.authUser!.permissions || [];
  const canViewClientWeights = Boolean(staff.can_trainer_duties) || staffPerms.includes('client_weights');

  const activeSession = db
    .prepare("SELECT * FROM staff_attendance WHERE staff_id = ? AND status = 'CHECKED_IN' ORDER BY id DESC LIMIT 1")
    .get(staffId) ?? null;

  const attendanceHistory = db
    .prepare('SELECT * FROM staff_attendance WHERE staff_id = ? ORDER BY id DESC LIMIT 90')
    .all(staffId);

  const leaveRequests = db
    .prepare('SELECT * FROM leave_requests WHERE staff_id = ? ORDER BY id DESC')
    .all(staffId);

  const permissionRequests = db
    .prepare('SELECT * FROM permission_requests WHERE staff_id = ? ORDER BY id DESC')
    .all(staffId);

  const batches = db
    .prepare(`
      SELECT b.*, s.name as coach_name,
             (SELECT COUNT(*) FROM workout_sessions ws WHERE ws.batch_id = b.id) as participant_count
      FROM batches b
      LEFT JOIN staff_accounts s ON s.id = b.coach_staff_id
      ORDER BY b.session_date DESC, b.session_time ASC
    `)
    .all();

  const batchSessions = db
    .prepare(`
      SELECT ws.id, ws.batch_id, ws.member_id, ws.attended_date, ws.notes, ws.created_at,
             m.member_code, m.client_id, m.full_name
      FROM workout_sessions ws
      JOIN member_accounts m ON m.id = ws.member_id
      ORDER BY ws.id DESC
    `)
    .all();

  // Common active member selector for flexible drop-in sessions (ONLY ID & Name, zero PII!)
  const memberDirectoryForSessions = canViewClientWeights || staffPerms.includes('batches')
    ? db
        .prepare(`
          SELECT m.id, m.member_code, m.client_id, m.full_name
          FROM member_accounts m
          WHERE m.account_status = 'ACTIVE'
          ORDER BY m.id ASC
        `)
        .all()
    : [];

  const notifications = db
    .prepare(`
      SELECT n.*,
             CASE WHEN nr.id IS NOT NULL THEN 1 ELSE 0 END as is_read,
             nr.read_at
      FROM notifications n
      LEFT JOIN notification_reads nr
        ON nr.notification_id = n.id AND nr.user_role = 'STAFF' AND nr.user_id = ?
      WHERE n.target_audience IN ('STAFF', 'EVERYONE')
         OR (n.target_audience = 'INDIVIDUAL' AND n.recipient_role = 'STAFF' AND n.recipient_id = ?)
      ORDER BY n.id DESC
    `)
    .all(staffId, staffId);

  res.json({
    serverDate: today,
    serverTime: serverNowISO(),
    staff,
    activeSession,
    attendanceHistory,
    leaveRequests,
    permissionRequests,
    batches,
    batchSessions,
    memberDirectoryForSessions,
    notifications,
  });
});

staffRouter.post('/attendance/check-in', (req, res) => {
  const staffId = req.authUser!.id;
  const today = serverTodayDate();
  const now = serverNowISO();

  const existing = db
    .prepare("SELECT id FROM staff_attendance WHERE staff_id = ? AND status = 'CHECKED_IN'")
    .get(staffId) as { id: number } | undefined;

  if (existing) {
    res.status(409).json({ error: 'Active attendance session already exists. Check out before starting a new session.' });
    return;
  }

  const ins = db
    .prepare("INSERT INTO staff_attendance (staff_id, attendance_date, in_time, status, created_at) VALUES (?, ?, ?, 'CHECKED_IN', ?)")
    .run(staffId, today, now, now);

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'STAFF',
    actionPerformed: 'Staff checked in',
    updatedValue: `In Time: ${now}`,
    relatedRecordId: `SA-${ins.lastInsertRowid}`,
  });

  res.status(201).json({ ok: true, inTime: now });
});

staffRouter.post('/attendance/check-out', (req, res) => {
  const staffId = req.authUser!.id;
  const now = serverNowISO();

  const openSession = db
    .prepare("SELECT * FROM staff_attendance WHERE staff_id = ? AND status = 'CHECKED_IN' ORDER BY id DESC LIMIT 1")
    .get(staffId) as { id: number; in_time: string } | undefined;

  if (!openSession) {
    res.status(400).json({ error: 'No active check-in session found.' });
    return;
  }

  const totalMinutes = Math.max(0, Math.round((new Date(now).getTime() - new Date(openSession.in_time).getTime()) / 60000));
  db.prepare("UPDATE staff_attendance SET out_time = ?, total_minutes = ?, status = 'CHECKED_OUT' WHERE id = ?").run(
    now,
    totalMinutes,
    openSession.id
  );

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'STAFF',
    actionPerformed: 'Staff checked out',
    previousValue: `In: ${openSession.in_time}`,
    updatedValue: `Out: ${now} (${totalMinutes} min)`,
    relatedRecordId: `SA-${openSession.id}`,
  });

  res.json({ ok: true, outTime: now, totalMinutes });
});

staffRouter.post('/leave-request', (req, res) => {
  const staffId = req.authUser!.id;
  const startDate = typeof req.body?.startDate === 'string' ? req.body.startDate.trim() : '';
  const endDate = typeof req.body?.endDate === 'string' ? req.body.endDate.trim() : '';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate) {
    res.status(400).json({ error: 'Start Date and End Date must be valid and End Date cannot precede Start Date.' });
    return;
  }
  if (reason.length < 4) {
    res.status(400).json({ error: 'Please provide a reason for your leave request.' });
    return;
  }

  const totalDays = Math.round((new Date(endDate + 'T00:00:00Z').getTime() - new Date(startDate + 'T00:00:00Z').getTime()) / 86400000) + 1;
  const now = serverNowISO();
  const ins = db
    .prepare(`
      INSERT INTO leave_requests (staff_id, start_date, end_date, total_days, reason, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'PENDING', ?)
    `)
    .run(staffId, startDate, endDate, totalDays, reason, now);

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'STAFF',
    actionPerformed: 'Staff submitted leave request',
    updatedValue: `${startDate} to ${endDate} (${totalDays} days)`,
    relatedRecordId: `LVR-${ins.lastInsertRowid}`,
  });

  res.status(201).json({ ok: true, totalDays });
});

staffRouter.post('/permission-request', (req, res) => {
  const staffId = req.authUser!.id;
  const requestDate = typeof req.body?.requestDate === 'string' ? req.body.requestDate.trim() : '';
  const fromTime = typeof req.body?.fromTime === 'string' ? req.body.fromTime.trim() : '';
  const toTime = typeof req.body?.toTime === 'string' ? req.body.toTime.trim() : '';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (!/^\d{4}-\d{2}-\d{2}$/.test(requestDate) || !/^\d{2}:\d{2}$/.test(fromTime) || !/^\d{2}:\d{2}$/.test(toTime)) {
    res.status(400).json({ error: 'Please provide valid Date, From Time, and To Time.' });
    return;
  }
  if (toTime <= fromTime) {
    res.status(400).json({ error: 'To Time must be later than From Time.' });
    return;
  }
  if (reason.length < 4) {
    res.status(400).json({ error: 'Please provide a reason for your permission request.' });
    return;
  }

  const now = serverNowISO();
  const ins = db
    .prepare(`
      INSERT INTO permission_requests (staff_id, request_date, from_time, to_time, reason, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'PENDING', ?)
    `)
    .run(staffId, requestDate, fromTime, toTime, reason, now);

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'STAFF',
    actionPerformed: 'Staff submitted permission request',
    updatedValue: `${requestDate} (${fromTime} - ${toTime})`,
    relatedRecordId: `PMR-${ins.lastInsertRowid}`,
  });

  res.status(201).json({ ok: true });
});

// Trainer-Authorized Staff ONLY: Member Weight Progress (STRICT PRIVACY: NO PII, NO MEDICAL, NO PAYMENT!)
staffRouter.get('/members-weight', requireTrainerAuthorizedStaff, (_req, res) => {
  const members = db
    .prepare(`
      SELECT m.id, m.member_code, m.client_id, m.full_name,
             md.starting_weight_kg, md.current_weight_kg
      FROM member_accounts m
      LEFT JOIN medical_details md ON md.member_id = m.id
      ORDER BY m.id ASC
    `)
    .all() as Array<{
    id: number;
    member_code: string;
    client_id: string | null;
    full_name: string;
    starting_weight_kg: number | null;
    current_weight_kg: number | null;
  }>;

  const weightStmt = db.prepare(`
    SELECT id, day_number, entry_date, session_type, weight_kg, recorded_at
    FROM weight_history
    WHERE member_id = ?
    ORDER BY day_number ASC, id ASC
  `);

  const result = members.map((m) => ({
    id: m.id,
    memberCode: m.member_code,
    clientId: m.client_id || m.member_code,
    memberName: m.full_name,
    startingWeightKg: m.starting_weight_kg,
    currentWeightKg: m.current_weight_kg,
    history: weightStmt.all(m.id),
  }));

  res.json({ members: result });
});

// Trainer-Authorized Staff ONLY: Flexible Batch & Workout Session Management
staffRouter.post('/batches', requireTrainerAuthorizedStaff, (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const sessionDate = typeof req.body?.sessionDate === 'string' ? req.body.sessionDate.trim() : '';
  const sessionTime = typeof req.body?.sessionTime === 'string' ? req.body.sessionTime.trim() : '';
  const capacity = Number(req.body?.capacity);
  const workoutFocus = typeof req.body?.workoutFocus === 'string' ? req.body.workoutFocus.trim() : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';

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
    .run(title, sessionDate, sessionTime, safeCap, workoutFocus, description, req.authUser!.id, now);

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'STAFF',
    actionPerformed: 'Staff created flexible batch session',
    updatedValue: `${title} (${sessionDate} ${sessionTime}, cap ${safeCap})`,
    relatedRecordId: `BCH-${ins.lastInsertRowid}`,
  });

  res.status(201).json({ ok: true, id: Number(ins.lastInsertRowid) });
});

staffRouter.post('/batches/:id/participant', requireTrainerAuthorizedStaff, (req, res) => {
  syncExpiredMemberships();
  const batchId = Number(req.params.id);
  const memberId = Number(req.body?.memberId);
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

  const batch = db.prepare('SELECT * FROM batches WHERE id = ?').get(batchId) as { id: number; title: string; session_date: string; capacity: number; status: string } | undefined;
  if (!batch) {
    res.status(404).json({ error: 'Batch session not found.' });
    return;
  }
  if (batch.status === 'COMPLETED') {
    res.status(400).json({ error: 'Cannot add participants to an already completed session.' });
    return;
  }

  const member = db.prepare('SELECT id, member_code, full_name FROM member_accounts WHERE id = ?').get(memberId) as
    | { id: number; member_code: string; full_name: string }
    | undefined;
  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  const activeMem = db
    .prepare("SELECT id FROM member_memberships WHERE member_id = ? AND status = 'ACTIVE' ORDER BY id DESC LIMIT 1")
    .get(memberId);
  if (!activeMem) {
    res.status(403).json({ error: 'Member does not have an active membership.' });
    return;
  }

  const countRow = db.prepare('SELECT COUNT(*) as c FROM workout_sessions WHERE batch_id = ?').get(batchId) as { c: number };
  if (countRow.c >= batch.capacity) {
    res.status(409).json({ error: 'Batch session has reached maximum participant capacity.' });
    return;
  }

  try {
    const ins = db
      .prepare(`
        INSERT INTO workout_sessions (batch_id, member_id, attended_date, checked_in_by_staff_id, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(batchId, memberId, batch.session_date, req.authUser!.id, notes, serverNowISO());

    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.code,
      userRole: 'STAFF',
      actionPerformed: 'Staff logged flexible batch drop-in participant',
      updatedValue: `${member.member_code} in ${batch.title}`,
      relatedRecordId: `WS-${ins.lastInsertRowid}`,
    });

    res.status(201).json({ ok: true });
  } catch {
    res.status(409).json({ error: 'Member is already logged in this batch session.' });
  }
});

staffRouter.post('/batches/:id/complete', requireTrainerAuthorizedStaff, (req, res) => {
  const batchId = Number(req.params.id);
  const batch = db.prepare('SELECT * FROM batches WHERE id = ?').get(batchId) as { id: number; title: string; status: string } | undefined;
  if (!batch) {
    res.status(404).json({ error: 'Batch session not found.' });
    return;
  }
  if (batch.status === 'COMPLETED') {
    res.status(400).json({ error: 'Batch session is already marked completed.' });
    return;
  }

  const now = serverNowISO();
  db.prepare("UPDATE batches SET status = 'COMPLETED', completed_by_staff_id = ?, completed_at = ? WHERE id = ?").run(
    req.authUser!.id,
    now,
    batchId
  );

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'STAFF',
    actionPerformed: 'Staff completed batch workout session',
    previousValue: batch.status,
    updatedValue: `COMPLETED (${batch.title})`,
    relatedRecordId: `BCH-${batchId}`,
  });

  res.json({ ok: true, completedAt: now });
});

staffRouter.post('/notifications/:id/read', (req, res) => {
  const staffId = req.authUser!.id;
  const notifId = Number(req.params.id);
  const notif = db
    .prepare(`
      SELECT id FROM notifications
      WHERE id = ? AND (target_audience IN ('STAFF', 'EVERYONE') OR (target_audience = 'INDIVIDUAL' AND recipient_role = 'STAFF' AND recipient_id = ?))
    `)
    .get(notifId, staffId);

  if (!notif) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  db.prepare('INSERT OR IGNORE INTO notification_reads (notification_id, user_role, user_id, read_at) VALUES (?, ?, ?, ?)').run(
    notifId,
    'STAFF',
    staffId,
    serverNowISO()
  );
  res.json({ ok: true });
});
