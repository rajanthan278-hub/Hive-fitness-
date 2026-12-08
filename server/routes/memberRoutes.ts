import { Router } from 'express';
import {
  addDaysToDate,
  db,
  getSetting,
  gymCurrentHHMM,
  isTimeInWindow,
  logActivity,
  nextClientId,
  nextSequentialCode,
  serverNowISO,
  serverTodayDate,
  syncExpiredMemberships,
} from '../db.ts';
import { requireAuth, requireRole } from '../auth.ts';
import { MEDICAL_QUESTIONS, POLICY_VERSIONS } from '../../src/types/gym.ts';

export const memberRouter = Router();

memberRouter.use(requireAuth, requireRole('MEMBER'));

function parsePreferences(raw: unknown): Record<string, boolean> {
  const defaults: Record<string, boolean> = {
    emailAlerts: true,
    pushReminders: true,
    morningWeightReminder: true,
    eveningWeightReminder: true,
    compactCharts: false,
  };
  if (typeof raw !== 'string' || !raw.trim()) return defaults;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const k of Object.keys(defaults)) {
      if (typeof parsed[k] === 'boolean') defaults[k] = parsed[k] as boolean;
    }
  } catch {
    // ignore malformed json
  }
  return defaults;
}

memberRouter.get('/dashboard', (req, res) => {
  syncExpiredMemberships();
  const memberId = req.authUser!.id;
  const today = serverTodayDate();
  const currentGymTimeHHMM = gymCurrentHHMM();

  const memberRow = db
    .prepare(
      'SELECT id, member_code, client_id, full_name, dob, gender, mobile, email, address, profile_photo, preferences_json, account_status, onboarding_step, created_at, updated_at FROM member_accounts WHERE id = ?'
    )
    .get(memberId) as Record<string, unknown>;

  const member = {
    ...memberRow,
    preferences: parsePreferences(memberRow?.preferences_json),
  };

  const questionnaire = db.prepare('SELECT * FROM medical_questionnaires WHERE member_id = ?').get(memberId) ?? null;
  const medicalDetails = db.prepare('SELECT * FROM medical_details WHERE member_id = ?').get(memberId) ?? null;
  const termsAcceptance = db.prepare('SELECT * FROM terms_acceptance WHERE member_id = ?').get(memberId) ?? null;

  const memberships = db
    .prepare(`
      SELECT mm.*, mp.duration_days, mp.price, mp.freeze_allowed, mp.max_freeze_days
      FROM member_memberships mm
      JOIN membership_plans mp ON mp.id = mm.plan_id
      WHERE mm.member_id = ?
      ORDER BY mm.id DESC
    `)
    .all(memberId) as Array<Record<string, unknown>>;

  const payments = db
    .prepare(`
      SELECT p.*, mp.name as plan_name, r.receipt_number, r.issued_at as receipt_issued_at, r.details_json as receipt_details_json
      FROM payments p
      JOIN membership_plans mp ON mp.id = p.plan_id
      LEFT JOIN receipts r ON r.payment_id = p.id
      WHERE p.member_id = ?
      ORDER BY p.id DESC
    `)
    .all(memberId) as Array<Record<string, unknown>>;

  const hasPaidPayment = payments.some((p) => p.payment_status === 'PAID');
  const latestPaymentForMembership = memberships[0]
    ? payments.find((p) => Number(p.membership_id) === Number(memberships[0].id))
    : undefined;
  const activeOrLatestMembership =
    memberships[0] &&
    !(memberships[0].status === 'EXPIRED' && !hasPaidPayment && latestPaymentForMembership?.payment_status === 'FAILED')
      ? memberships[0]
      : null;

  const reminderDays = Number(getSetting('renewal_reminder_days', '7')) || 7;
  let renewalReminder: { show: boolean; daysRemaining: number; message: string } | null = null;
  if (activeOrLatestMembership && activeOrLatestMembership.status === 'ACTIVE') {
    const exp = new Date(String(activeOrLatestMembership.expiry_date) + 'T00:00:00Z').getTime();
    const cur = new Date(today + 'T00:00:00Z').getTime();
    const daysRemaining = Math.ceil((exp - cur) / (1000 * 60 * 60 * 24));
    if (daysRemaining <= reminderDays) {
      renewalReminder = {
        show: true,
        daysRemaining,
        message:
          daysRemaining <= 0
            ? 'Your membership expires today. Renew now to avoid gym access interruption.'
            : `Your membership expires in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} (${activeOrLatestMembership.expiry_date}). Please renew before expiry.`,
      };
    }
  }

  const renewals = db
    .prepare(`
      SELECT mr.*, mp.name as plan_name
      FROM membership_renewals mr
      JOIN membership_plans mp ON mp.id = mr.plan_id
      WHERE mr.member_id = ?
      ORDER BY mr.id DESC
    `)
    .all(memberId);

  const freezeRequests = db
    .prepare('SELECT * FROM membership_freeze_requests WHERE member_id = ? ORDER BY id DESC')
    .all(memberId);

  const extensionRequests = db
    .prepare('SELECT * FROM membership_extension_requests WHERE member_id = ? ORDER BY id DESC')
    .all(memberId);

  const attendance = db
    .prepare('SELECT * FROM member_attendance WHERE member_id = ? ORDER BY id DESC LIMIT 60')
    .all(memberId);

  const activeCheckIn = db
    .prepare("SELECT * FROM member_attendance WHERE member_id = ? AND status = 'CHECKED_IN' ORDER BY id DESC LIMIT 1")
    .get(memberId) ?? null;

  const weightHistory = db
    .prepare('SELECT * FROM weight_history WHERE member_id = ? ORDER BY day_number ASC, id ASC')
    .all(memberId) as Array<{
    id: number;
    member_id: number;
    day_number: number;
    entry_date: string;
    session_type: string;
    weight_kg: number;
    recorded_at: string;
  }>;

  const timezoneOffsetMinutes = Number(getSetting('gym_timezone_offset_minutes', '330')) || 330;

  const slotDefs = [
    {
      key: 'morningIn',
      sessionType: 'MORNING_IN',
      start: getSetting('morning_in_weight_start', '05:00'),
      end: getSetting('morning_in_weight_end', '10:30'),
    },
    {
      key: 'morningOut',
      sessionType: 'MORNING_OUT',
      start: getSetting('morning_out_weight_start', '06:00'),
      end: getSetting('morning_out_weight_end', '12:00'),
    },
    {
      key: 'eveningIn',
      sessionType: 'EVENING_IN',
      start: getSetting('evening_in_weight_start', '15:30'),
      end: getSetting('evening_in_weight_end', '20:30'),
    },
    {
      key: 'eveningOut',
      sessionType: 'EVENING_OUT',
      start: getSetting('evening_out_weight_start', '16:30'),
      end: getSetting('evening_out_weight_end', '22:30'),
    },
  ] as const;

  const buildSlotState = (start: string, end: string, sessionType: string) => {
    const entry = weightHistory.find((w) => w.entry_date === today && w.session_type === sessionType) ?? null;
    const windowOpen = isTimeInWindow(currentGymTimeHHMM, start, end);
    const passedEnd =
      start <= end
        ? currentGymTimeHHMM > end
        : currentGymTimeHHMM > end && currentGymTimeHHMM < start;
    const status: 'COMPLETED' | 'MISSED' | 'PENDING' = entry ? 'COMPLETED' : passedEnd ? 'MISSED' : 'PENDING';
    return { start, end, windowOpen, status, entry };
  };

  const morningInState = buildSlotState(slotDefs[0].start, slotDefs[0].end, slotDefs[0].sessionType);
  const morningOutState = buildSlotState(slotDefs[1].start, slotDefs[1].end, slotDefs[1].sessionType);
  const eveningInState = buildSlotState(slotDefs[2].start, slotDefs[2].end, slotDefs[2].sessionType);
  const eveningOutState = buildSlotState(slotDefs[3].start, slotDefs[3].end, slotDefs[3].sessionType);

  const reviews = db
    .prepare(
      'SELECT id, member_id, review_date, overall_rating, overall_feedback, cleanliness_rating, cleanliness_feedback, trainer_rating, trainer_feedback, equipment_rating, equipment_feedback, written_review, created_at FROM member_reviews WHERE member_id = ? ORDER BY id DESC'
    )
    .all(memberId);

  const weightCorrectionRequests = db
    .prepare('SELECT * FROM weight_correction_requests WHERE member_id = ? ORDER BY id DESC')
    .all(memberId);

  const plans = db.prepare('SELECT * FROM membership_plans WHERE is_active = 1 ORDER BY duration_days ASC').all();
  const paymentMethods = db.prepare('SELECT * FROM payment_methods WHERE is_active = 1 ORDER BY id ASC').all();

  const availableBatches = db
    .prepare(`
      SELECT b.id, b.title, b.session_date, b.session_time, b.capacity, b.workout_focus, b.description, b.status,
             s.name as coach_name,
             (SELECT COUNT(*) FROM workout_sessions ws WHERE ws.batch_id = b.id) as participant_count
      FROM batches b
      LEFT JOIN staff_accounts s ON s.id = b.coach_staff_id
      WHERE b.session_date >= ?
      ORDER BY b.session_date ASC, b.session_time ASC
    `)
    .all(today);

  const notifications = db
    .prepare(`
      SELECT n.*,
             CASE WHEN nr.id IS NOT NULL THEN 1 ELSE 0 END as is_read,
             nr.read_at
      FROM notifications n
      LEFT JOIN notification_reads nr
        ON nr.notification_id = n.id AND nr.user_role = 'MEMBER' AND nr.user_id = ?
      WHERE n.target_audience IN ('MEMBERS', 'EVERYONE')
         OR (n.target_audience = 'INDIVIDUAL' AND n.recipient_role = 'MEMBER' AND n.recipient_id = ?)
      ORDER BY n.id DESC
    `)
    .all(memberId, memberId);

  res.json({
    serverDate: today,
    serverTime: serverNowISO(),
    member,
    questionnaire,
    medicalDetails,
    termsAcceptance,
    currentMembership: activeOrLatestMembership,
    memberships,
    renewalReminder,
    payments,
    renewals,
    freezeRequests,
    extensionRequests,
    attendance,
    activeCheckIn,
    weightHistory,
    weightWindows: {
      timezoneOffsetMinutes,
      currentGymTimeHHMM,
      morningIn: {
        start: morningInState.start,
        end: morningInState.end,
        windowOpen: morningInState.windowOpen,
        status: morningInState.status,
      },
      morningOut: {
        start: morningOutState.start,
        end: morningOutState.end,
        windowOpen: morningOutState.windowOpen,
        status: morningOutState.status,
      },
      eveningIn: {
        start: eveningInState.start,
        end: eveningInState.end,
        windowOpen: eveningInState.windowOpen,
        status: eveningInState.status,
      },
      eveningOut: {
        start: eveningOutState.start,
        end: eveningOutState.end,
        windowOpen: eveningOutState.windowOpen,
        status: eveningOutState.status,
      },
    },
    todayWeightSessions: {
      morningIn: morningInState.entry,
      morningOut: morningOutState.entry,
      eveningIn: eveningInState.entry,
      eveningOut: eveningOutState.entry,
    },
    reviews,
    weightCorrectionRequests,
    plans,
    paymentMethods,
    availableBatches,
    notifications,
    gymHours: {
      open: getSetting('gym_open_time', '05:30'),
      close: getSetting('gym_close_time', '22:30'),
    },
  });
});

memberRouter.post('/medical', (req, res) => {
  const memberId = req.authUser!.id;
  const answers = req.body?.answers as Record<string, { answer?: string; details?: string }> | undefined;
  const heightCm = Number(req.body?.heightCm);
  const startingWeightKg = Number(req.body?.startingWeightKg);

  if (!answers || typeof answers !== 'object') {
    res.status(400).json({ error: 'All 10 medical questions must be answered.' });
    return;
  }

  for (const q of MEDICAL_QUESTIONS) {
    const entry = answers[q.key];
    const ans = entry?.answer;
    const validChoices = q.allowNA ? ['YES', 'NO', 'NA'] : ['YES', 'NO'];
    if (!ans || !validChoices.includes(ans)) {
      res.status(400).json({ error: `Please answer Question ${q.number}: ${q.question}` });
      return;
    }
    if (ans === 'YES' && (!entry.details || entry.details.trim().length < 2)) {
      res.status(400).json({ error: `Please provide additional details for Question ${q.number}.` });
      return;
    }
  }

  if (!Number.isFinite(heightCm) || heightCm < 80 || heightCm > 260) {
    res.status(400).json({ error: 'Please enter a valid Height in cm (80 - 260).' });
    return;
  }
  if (!Number.isFinite(startingWeightKg) || startingWeightKg < 20 || startingWeightKg > 400) {
    res.status(400).json({ error: 'Please enter a valid Starting Weight in kg (20 - 400).' });
    return;
  }

  const now = serverNowISO();
  const today = serverTodayDate();
  const roundedWeight = Math.round(startingWeightKg * 1000) / 1000;

  try {
    db.exec('BEGIN IMMEDIATE');
    const existingQ = db.prepare('SELECT id FROM medical_questionnaires WHERE member_id = ?').get(memberId);

    const cols = MEDICAL_QUESTIONS.map((q) => ({
      ans: answers[q.key].answer!,
      details: answers[q.key].answer === 'YES' ? (answers[q.key].details ?? '').trim() : '',
    }));

    if (existingQ) {
      db.prepare(`
        UPDATE medical_questionnaires SET
          q1_ans = ?, q1_details = ?, q2_ans = ?, q2_details = ?,
          q3_ans = ?, q3_details = ?, q4_ans = ?, q4_details = ?,
          q5_ans = ?, q5_details = ?, q6_ans = ?, q6_details = ?,
          q7_ans = ?, q7_details = ?, q8_ans = ?, q8_details = ?,
          q9_ans = ?, q9_details = ?, q10_ans = ?, q10_details = ?,
          updated_at = ?
        WHERE member_id = ?
      `).run(
        cols[0].ans, cols[0].details, cols[1].ans, cols[1].details,
        cols[2].ans, cols[2].details, cols[3].ans, cols[3].details,
        cols[4].ans, cols[4].details, cols[5].ans, cols[5].details,
        cols[6].ans, cols[6].details, cols[7].ans, cols[7].details,
        cols[8].ans, cols[8].details, cols[9].ans, cols[9].details,
        now, memberId
      );
    } else {
      db.prepare(`
        INSERT INTO medical_questionnaires (
          member_id,
          q1_ans, q1_details, q2_ans, q2_details,
          q3_ans, q3_details, q4_ans, q4_details,
          q5_ans, q5_details, q6_ans, q6_details,
          q7_ans, q7_details, q8_ans, q8_details,
          q9_ans, q9_details, q10_ans, q10_details,
          submitted_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        memberId,
        cols[0].ans, cols[0].details, cols[1].ans, cols[1].details,
        cols[2].ans, cols[2].details, cols[3].ans, cols[3].details,
        cols[4].ans, cols[4].details, cols[5].ans, cols[5].details,
        cols[6].ans, cols[6].details, cols[7].ans, cols[7].details,
        cols[8].ans, cols[8].details, cols[9].ans, cols[9].details,
        now, now
      );
    }

    const existingDetails = db.prepare('SELECT * FROM medical_details WHERE member_id = ?').get(memberId) as
      | { id: number; starting_weight_kg: number; current_weight_kg: number }
      | undefined;

    if (existingDetails) {
      db.prepare('UPDATE medical_details SET height_cm = ?, updated_at = ? WHERE member_id = ?').run(heightCm, now, memberId);
    } else {
      db.prepare(`
        INSERT INTO medical_details (member_id, height_cm, starting_weight_kg, current_weight_kg, updated_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(memberId, heightCm, roundedWeight, roundedWeight, now);

      // Seed Day 1 immutable baseline weight entry from Starting Weight (INITIAL session preserves Morning/Evening slots)
      db.prepare(`
        INSERT INTO weight_history (member_id, day_number, entry_date, session_type, weight_kg, recorded_at)
        VALUES (?, 1, ?, 'INITIAL', ?, ?)
      `).run(memberId, today, roundedWeight, now);
    }

    const memberRow = db.prepare('SELECT onboarding_step FROM member_accounts WHERE id = ?').get(memberId) as { onboarding_step: string };
    if (memberRow.onboarding_step === 'MEDICAL') {
      db.prepare("UPDATE member_accounts SET onboarding_step = 'TERMS', updated_at = ? WHERE id = ?").run(now, memberId);
    } else {
      db.prepare('UPDATE member_accounts SET updated_at = ? WHERE id = ?').run(now, memberId);
    }

    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.code,
      userRole: 'MEMBER',
      actionPerformed: existingQ ? 'Member updated medical information' : 'Member submitted medical questionnaire and initial metrics',
      updatedValue: `Height: ${heightCm} cm, Starting Weight: ${roundedWeight.toFixed(3)} kg`,
      relatedRecordId: req.authUser!.code,
    });

    db.exec('COMMIT');
    res.json({ ok: true, updatedAt: now });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Could not save medical information' });
  }
});

memberRouter.post('/terms', (req, res) => {
  const memberId = req.authUser!.id;
  const accepted = req.body?.accepted === true;
  if (!accepted) {
    res.status(400).json({ error: 'You must accept the Terms and Conditions, Membership Rules, Privacy Policy, and Member Declaration.' });
    return;
  }

  const now = serverNowISO();
  try {
    db.exec('BEGIN IMMEDIATE');
    const existing = db.prepare('SELECT id FROM terms_acceptance WHERE member_id = ?').get(memberId);
    if (!existing) {
      db.prepare(`
        INSERT INTO terms_acceptance (member_id, accepted, accepted_at, terms_version, privacy_version, rules_version)
        VALUES (?, 1, ?, ?, ?, ?)
      `).run(memberId, now, POLICY_VERSIONS.termsVersion, POLICY_VERSIONS.privacyVersion, POLICY_VERSIONS.rulesVersion);
    } else {
      db.prepare(`
        UPDATE terms_acceptance
        SET accepted = 1, accepted_at = ?, terms_version = ?, privacy_version = ?, rules_version = ?
        WHERE member_id = ?
      `).run(now, POLICY_VERSIONS.termsVersion, POLICY_VERSIONS.privacyVersion, POLICY_VERSIONS.rulesVersion, memberId);
    }

    const memberRow = db.prepare('SELECT onboarding_step FROM member_accounts WHERE id = ?').get(memberId) as { onboarding_step: string };
    if (memberRow.onboarding_step !== 'COMPLETE') {
      db.prepare("UPDATE member_accounts SET onboarding_step = 'COMPLETE', updated_at = ? WHERE id = ?").run(now, memberId);
    }

    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.code,
      userRole: 'MEMBER',
      actionPerformed: 'Member accepted Terms, Membership Rules, Privacy Policy & Declaration',
      updatedValue: `Terms v${POLICY_VERSIONS.termsVersion}`,
      relatedRecordId: req.authUser!.code,
    });
    db.exec('COMMIT');
    res.json({ ok: true, acceptedAt: now, onboardingStep: 'COMPLETE' });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to record terms acceptance' });
  }
});

memberRouter.post('/payment', (req, res) => {
  syncExpiredMemberships();
  const memberId = req.authUser!.id;
  const planId = Number(req.body?.planId);
  const paymentMethodId = Number(req.body?.paymentMethodId);
  const transactionRef = typeof req.body?.transactionRef === 'string' ? req.body.transactionRef.trim() : '';
  const providerConfirmed = req.body?.providerConfirmed === true;
  const isRenewal = req.body?.isRenewal === true;

  const terms = db.prepare('SELECT id FROM terms_acceptance WHERE member_id = ? AND accepted = 1').get(memberId);
  if (!terms) {
    res.status(400).json({ error: 'Please accept Terms & Conditions before submitting payment.' });
    return;
  }

  const plan = db.prepare('SELECT * FROM membership_plans WHERE id = ? AND is_active = 1').get(planId) as
    | { id: number; name: string; duration_type: string; duration_months: number; duration_days: number; price: number; effective_start_date: string }
    | undefined;
  if (!plan) {
    res.status(400).json({ error: 'Selected membership plan is invalid or inactive.' });
    return;
  }

  const method = db.prepare('SELECT * FROM payment_methods WHERE id = ? AND is_active = 1').get(paymentMethodId) as
    | { id: number; name: string; requires_verification: number }
    | undefined;
  if (!method) {
    res.status(400).json({ error: 'Selected payment method is invalid or inactive.' });
    return;
  }

  if (transactionRef.length < 4) {
    res.status(400).json({ error: 'Please enter a valid Transaction Reference / Receipt Code (at least 4 characters).' });
    return;
  }

  if (!method.requires_verification && !providerConfirmed) {
    res.status(400).json({ error: 'Payment provider confirmation is required before marking payment complete.' });
    return;
  }

  const now = serverNowISO();
  const today = serverTodayDate();
  const autoActivate = getSetting('auto_activate_verified_payment', 'true') === 'true';
  const instantPaid = method.requires_verification === 0 && providerConfirmed;
  const shouldActivateNow = instantPaid && autoActivate;

  try {
    db.exec('BEGIN IMMEDIATE');
    const prevMembership = db
      .prepare('SELECT * FROM member_memberships WHERE member_id = ? ORDER BY id DESC LIMIT 1')
      .get(memberId) as { id: number; expiry_date: string; status: string } | undefined;

    let startDate = plan.effective_start_date && plan.effective_start_date > today ? plan.effective_start_date : today;
    if (isRenewal && prevMembership && prevMembership.status === 'ACTIVE' && prevMembership.expiry_date >= today) {
      startDate = addDaysToDate(prevMembership.expiry_date, 1);
    }
    const expiryDate = addDaysToDate(startDate, plan.duration_days - 1);
    const membershipStatus = shouldActivateNow ? 'ACTIVE' : 'PENDING_PAYMENT';

    const memRes = db
      .prepare(`
        INSERT INTO member_memberships (member_id, plan_id, plan_name, start_date, expiry_date, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(memberId, plan.id, plan.name, startDate, expiryDate, membershipStatus, now, now);
    const newMembershipId = Number(memRes.lastInsertRowid);

    const payStatus = instantPaid ? 'PAID' : 'PENDING_VERIFICATION';
    const payRes = db
      .prepare(`
        INSERT INTO payments (member_id, membership_id, plan_id, amount, payment_method, payment_status, transaction_ref, payment_date, is_renewal, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        memberId,
        newMembershipId,
        plan.id,
        plan.price,
        method.name,
        payStatus,
        transactionRef,
        now,
        isRenewal ? 1 : 0,
        instantPaid ? 'Verified digital payment confirmation' : 'Awaiting Admin verification',
        now
      );
    const paymentId = Number(payRes.lastInsertRowid);

    const memberAcct = db
      .prepare('SELECT client_id FROM member_accounts WHERE id = ?')
      .get(memberId) as { client_id: string | null } | undefined;
    let assignedClientId = memberAcct?.client_id || null;
    if (shouldActivateNow && !assignedClientId) {
      assignedClientId = nextClientId();
      db.prepare('UPDATE member_accounts SET client_id = ?, updated_at = ? WHERE id = ?').run(assignedClientId, now, memberId);
    }

    let receiptNumber: string | null = null;
    if (instantPaid) {
      receiptNumber = nextSequentialCode('RECEIPT');
      const detailsJson = JSON.stringify({
        receiptNumber,
        clientId: assignedClientId || 'Pending Verification',
        memberCode: req.authUser!.code,
        memberName: req.authUser!.name,
        planName: plan.name,
        durationType: plan.duration_type,
        durationMonths: plan.duration_months,
        durationDays: plan.duration_days,
        startDate,
        expiryDate,
        amount: plan.price,
        paymentMethod: method.name,
        transactionRef,
        paymentDate: now,
        isRenewal,
      });
      db.prepare('INSERT INTO receipts (receipt_number, payment_id, member_id, issued_at, details_json) VALUES (?, ?, ?, ?, ?)').run(
        receiptNumber,
        paymentId,
        memberId,
        now,
        detailsJson
      );
    }

    if (isRenewal) {
      db.prepare(`
        INSERT INTO membership_renewals (member_id, previous_membership_id, new_membership_id, plan_id, payment_id, previous_expiry, new_expiry, renewed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        memberId,
        prevMembership ? prevMembership.id : null,
        newMembershipId,
        plan.id,
        paymentId,
        prevMembership ? prevMembership.expiry_date : null,
        expiryDate,
        now
      );
    }

    db.prepare("UPDATE member_accounts SET onboarding_step = 'COMPLETE', updated_at = ? WHERE id = ?").run(now, memberId);

    logActivity({
      userName: req.authUser!.name,
      userIdCode: assignedClientId || req.authUser!.code,
      userRole: 'MEMBER',
      actionPerformed: isRenewal ? 'Member renewed membership' : 'Member completed payment',
      previousValue: prevMembership ? `${prevMembership.status} (exp ${prevMembership.expiry_date})` : 'None',
      updatedValue: `${plan.name} · ${payStatus} · ₹${plan.price.toFixed(2)} (${method.name})${assignedClientId ? ` · ID ${assignedClientId}` : ''}`,
      relatedRecordId: receiptNumber ?? `PAY-${paymentId}`,
    });

    db.exec('COMMIT');
    res.status(201).json({
      ok: true,
      paymentStatus: payStatus,
      membershipStatus,
      receiptNumber,
      expiryDate,
      clientId: assignedClientId,
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Payment processing failed' });
  }
});

memberRouter.post('/attendance/check-in', (req, res) => {
  syncExpiredMemberships();
  const memberId = req.authUser!.id;
  const today = serverTodayDate();
  const now = serverNowISO();

  const latestMembership = db
    .prepare('SELECT * FROM member_memberships WHERE member_id = ? ORDER BY id DESC LIMIT 1')
    .get(memberId) as { id: number; status: string; expiry_date: string } | undefined;

  if (!latestMembership || latestMembership.status === 'PENDING_PAYMENT') {
    res.status(403).json({ error: 'No active membership found. Complete payment verification to access the gym.' });
    return;
  }
  if (latestMembership.status === 'EXPIRED' || latestMembership.expiry_date < today) {
    res.status(403).json({ error: 'Membership Expired. Expired memberships are not allowed gym access. Please renew your membership.' });
    return;
  }
  if (latestMembership.status === 'FROZEN') {
    res.status(403).json({ error: 'Your membership is currently frozen. Gym check-in is disabled during freeze period.' });
    return;
  }

  const openSession = db
    .prepare("SELECT id FROM member_attendance WHERE member_id = ? AND status = 'CHECKED_IN'")
    .get(memberId) as { id: number } | undefined;

  if (openSession) {
    res.status(409).json({ error: 'You already have an active check-in session. Please check out first.' });
    return;
  }

  const ins = db
    .prepare("INSERT INTO member_attendance (member_id, attendance_date, in_time, status, created_at) VALUES (?, ?, ?, 'CHECKED_IN', ?)")
    .run(memberId, today, now, now);

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'MEMBER',
    actionPerformed: 'Member checked in',
    updatedValue: `In Time: ${now}`,
    relatedRecordId: `MA-${ins.lastInsertRowid}`,
  });

  res.status(201).json({ ok: true, inTime: now, attendanceDate: today });
});

memberRouter.post('/attendance/check-out', (req, res) => {
  const memberId = req.authUser!.id;
  const now = serverNowISO();

  const openSession = db
    .prepare("SELECT * FROM member_attendance WHERE member_id = ? AND status = 'CHECKED_IN' ORDER BY id DESC LIMIT 1")
    .get(memberId) as { id: number; in_time: string } | undefined;

  if (!openSession) {
    res.status(400).json({ error: 'No active check-in session found to check out.' });
    return;
  }

  db.prepare("UPDATE member_attendance SET out_time = ?, status = 'CHECKED_OUT' WHERE id = ?").run(now, openSession.id);

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'MEMBER',
    actionPerformed: 'Member checked out',
    previousValue: `Checked In: ${openSession.in_time}`,
    updatedValue: `Checked Out: ${now}`,
    relatedRecordId: `MA-${openSession.id}`,
  });

  res.json({ ok: true, outTime: now });
});

memberRouter.post('/weight', (req, res) => {
  syncExpiredMemberships();
  const memberId = req.authUser!.id;
  const activeMembership = db
    .prepare('SELECT status, expiry_date FROM member_memberships WHERE member_id = ? ORDER BY id DESC LIMIT 1')
    .get(memberId) as { status: string; expiry_date: string } | undefined;
  const todayCheck = serverTodayDate();
  if (!activeMembership || activeMembership.status !== 'ACTIVE' || activeMembership.expiry_date < todayCheck) {
    res.status(403).json({
      error: 'Active membership required. Complete payment verification to unlock daily weight tracking.',
    });
    return;
  }
  const weightKg = Number(req.body?.weightKg);
  const sessionType = typeof req.body?.sessionType === 'string' ? req.body.sessionType.trim().toUpperCase() : '';

  const WEIGHT_WINDOW_CONFIG: Record<
    string,
    { label: string; startKey: string; defaultStart: string; endKey: string; defaultEnd: string }
  > = {
    MORNING_IN: {
      label: 'Morning IN – Pre-Workout',
      startKey: 'morning_in_weight_start',
      defaultStart: '05:00',
      endKey: 'morning_in_weight_end',
      defaultEnd: '10:30',
    },
    MORNING_OUT: {
      label: 'Morning OUT – Post-Workout',
      startKey: 'morning_out_weight_start',
      defaultStart: '06:00',
      endKey: 'morning_out_weight_end',
      defaultEnd: '12:00',
    },
    EVENING_IN: {
      label: 'Evening IN – Pre-Workout',
      startKey: 'evening_in_weight_start',
      defaultStart: '15:30',
      endKey: 'evening_in_weight_end',
      defaultEnd: '20:30',
    },
    EVENING_OUT: {
      label: 'Evening OUT – Post-Workout',
      startKey: 'evening_out_weight_start',
      defaultStart: '16:30',
      endKey: 'evening_out_weight_end',
      defaultEnd: '22:30',
    },
  };

  const slotMeta = WEIGHT_WINDOW_CONFIG[sessionType];
  if (!slotMeta) {
    res.status(400).json({
      error: 'Please select a valid daily weight entry (MORNING_IN, MORNING_OUT, EVENING_IN, or EVENING_OUT).',
    });
    return;
  }

  if (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 400) {
    res.status(400).json({ error: 'Please enter a valid weight in kg between 20 and 400.' });
    return;
  }

  const nowHHMM = gymCurrentHHMM();
  const winStart = getSetting(slotMeta.startKey, slotMeta.defaultStart);
  const winEnd = getSetting(slotMeta.endKey, slotMeta.defaultEnd);

  if (!isTimeInWindow(nowHHMM, winStart, winEnd)) {
    res.status(403).json({
      error: `${slotMeta.label} submissions are only allowed between ${winStart} and ${winEnd} (current gym time: ${nowHHMM}).`,
    });
    return;
  }

  const rounded = Math.round(weightKg * 1000) / 1000;
  const now = serverNowISO();
  const today = serverTodayDate();

  try {
    db.exec('BEGIN IMMEDIATE');
    const existingForSession = db
      .prepare('SELECT id FROM weight_history WHERE member_id = ? AND entry_date = ? AND session_type = ?')
      .get(memberId, today, sessionType);

    if (existingForSession) {
      db.exec('ROLLBACK');
      res.status(409).json({
        error: `You have already submitted ${slotMeta.label} for ${today}. Duplicate submissions are not permitted.`,
      });
      return;
    }

    const sameDayRow = db
      .prepare('SELECT day_number FROM weight_history WHERE member_id = ? AND entry_date = ? ORDER BY id ASC LIMIT 1')
      .get(memberId, today) as { day_number: number } | undefined;

    const prevLatest = db
      .prepare('SELECT day_number, weight_kg FROM weight_history WHERE member_id = ? ORDER BY day_number DESC, id DESC LIMIT 1')
      .get(memberId) as { day_number: number; weight_kg: number } | undefined;

    const nextDay = sameDayRow ? sameDayRow.day_number : prevLatest ? prevLatest.day_number + 1 : 1;
    const ins = db
      .prepare('INSERT INTO weight_history (member_id, day_number, entry_date, session_type, weight_kg, recorded_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(memberId, nextDay, today, sessionType, rounded, now);

    const med = db.prepare('SELECT id FROM medical_details WHERE member_id = ?').get(memberId);
    if (med) {
      db.prepare('UPDATE medical_details SET current_weight_kg = ?, updated_at = ? WHERE member_id = ?').run(rounded, now, memberId);
    } else {
      db.prepare('INSERT INTO medical_details (member_id, height_cm, starting_weight_kg, current_weight_kg, updated_at) VALUES (?, 170, ?, ?, ?)').run(
        memberId,
        rounded,
        rounded,
        now
      );
    }

    logActivity({
      userName: req.authUser!.name,
      userIdCode: req.authUser!.clientId || req.authUser!.code,
      userRole: 'MEMBER',
      actionPerformed: `Member submitted ${slotMeta.label} weight`,
      previousValue: prevLatest ? `${prevLatest.weight_kg.toFixed(3)} kg` : 'Initial',
      updatedValue: `Day ${nextDay} (${sessionType}): ${rounded.toFixed(3)} kg`,
      relatedRecordId: `WT-${ins.lastInsertRowid}`,
    });

    db.exec('COMMIT');
    res.status(201).json({ ok: true, dayNumber: nextDay, sessionType, weightKg: rounded, recordedAt: now });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to record weight' });
  }
});

memberRouter.post('/weight-correction-request', (req, res) => {
  const memberId = req.authUser!.id;
  const weightEntryId = Number(req.body?.weightEntryId);
  const requestedWeightKg = Number(req.body?.requestedWeightKg);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  const entry = db.prepare('SELECT * FROM weight_history WHERE id = ? AND member_id = ?').get(weightEntryId, memberId) as
    | { id: number; day_number: number; weight_kg: number }
    | undefined;
  if (!entry) {
    res.status(404).json({ error: 'Weight entry not found.' });
    return;
  }
  if (!Number.isFinite(requestedWeightKg) || requestedWeightKg < 20 || requestedWeightKg > 400 || reason.length < 5) {
    res.status(400).json({ error: 'Provide a valid corrected weight and explanation (min 5 chars).' });
    return;
  }

  const now = serverNowISO();
  const ins = db
    .prepare(`
      INSERT INTO weight_correction_requests (member_id, weight_entry_id, requested_weight_kg, reason, status, created_at)
      VALUES (?, ?, ?, ?, 'PENDING', ?)
    `)
    .run(memberId, weightEntryId, Math.round(requestedWeightKg * 1000) / 1000, reason, now);

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'MEMBER',
    actionPerformed: 'Member submitted audited weight correction note request',
    previousValue: `Day ${entry.day_number}: ${entry.weight_kg.toFixed(3)} kg`,
    updatedValue: `Requested: ${requestedWeightKg.toFixed(3)} kg`,
    relatedRecordId: `WCR-${ins.lastInsertRowid}`,
  });

  res.status(201).json({ ok: true });
});

memberRouter.post('/freeze-request', (req, res) => {
  const memberId = req.authUser!.id;
  const startDate = typeof req.body?.startDate === 'string' ? req.body.startDate.trim() : '';
  const endDate = typeof req.body?.endDate === 'string' ? req.body.endDate.trim() : '';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate) {
    res.status(400).json({ error: 'Please select a valid freeze start and end date.' });
    return;
  }
  if (reason.length < 5) {
    res.status(400).json({ error: 'Please provide a clear reason for the freeze request.' });
    return;
  }

  const membership = db
    .prepare(`
      SELECT mm.*, mp.freeze_allowed, mp.max_freeze_days
      FROM member_memberships mm
      JOIN membership_plans mp ON mp.id = mm.plan_id
      WHERE mm.member_id = ? AND mm.status = 'ACTIVE'
      ORDER BY mm.id DESC LIMIT 1
    `)
    .get(memberId) as { id: number; freeze_allowed: number; max_freeze_days: number } | undefined;

  if (!membership) {
    res.status(400).json({ error: 'Only an active membership can request a freeze.' });
    return;
  }
  if (!membership.freeze_allowed) {
    res.status(400).json({ error: 'Your current membership plan does not permit freezes.' });
    return;
  }

  const days = Math.round((new Date(endDate + 'T00:00:00Z').getTime() - new Date(startDate + 'T00:00:00Z').getTime()) / 86400000) + 1;
  if (days > membership.max_freeze_days) {
    res.status(400).json({ error: `Your plan allows a maximum of ${membership.max_freeze_days} freeze days.` });
    return;
  }

  const now = serverNowISO();
  const ins = db
    .prepare(`
      INSERT INTO membership_freeze_requests (member_id, membership_id, start_date, end_date, reason, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'PENDING', ?)
    `)
    .run(memberId, membership.id, startDate, endDate, reason, now);

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'MEMBER',
    actionPerformed: 'Member submitted membership freeze request',
    updatedValue: `${startDate} to ${endDate} (${days} days)`,
    relatedRecordId: `FRZ-${ins.lastInsertRowid}`,
  });

  res.status(201).json({ ok: true });
});

memberRouter.post('/extension-request', (req, res) => {
  const memberId = req.authUser!.id;
  const requestedDays = Number(req.body?.requestedDays);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (!Number.isInteger(requestedDays) || requestedDays < 1 || requestedDays > 90) {
    res.status(400).json({ error: 'Requested extension days must be between 1 and 90.' });
    return;
  }
  if (reason.length < 5) {
    res.status(400).json({ error: 'Please provide a clear reason for the extension request.' });
    return;
  }

  const membership = db
    .prepare('SELECT * FROM member_memberships WHERE member_id = ? ORDER BY id DESC LIMIT 1')
    .get(memberId) as { id: number; expiry_date: string } | undefined;

  if (!membership) {
    res.status(400).json({ error: 'No membership found to extend.' });
    return;
  }

  const newRequestedExpiry = addDaysToDate(membership.expiry_date, requestedDays);
  const now = serverNowISO();
  const ins = db
    .prepare(`
      INSERT INTO membership_extension_requests (member_id, membership_id, requested_days, new_requested_expiry, reason, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'PENDING', ?)
    `)
    .run(memberId, membership.id, requestedDays, newRequestedExpiry, reason, now);

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.code,
    userRole: 'MEMBER',
    actionPerformed: 'Member submitted membership extension request',
    updatedValue: `+${requestedDays} days (target ${newRequestedExpiry})`,
    relatedRecordId: `EXT-${ins.lastInsertRowid}`,
  });

  res.status(201).json({ ok: true });
});

memberRouter.post('/reviews', (req, res) => {
  syncExpiredMemberships();
  const memberId = req.authUser!.id;
  const activeMembership = db
    .prepare('SELECT status, expiry_date FROM member_memberships WHERE member_id = ? ORDER BY id DESC LIMIT 1')
    .get(memberId) as { status: string; expiry_date: string } | undefined;
  const todayCheck = serverTodayDate();
  if (!activeMembership || activeMembership.status !== 'ACTIVE' || activeMembership.expiry_date < todayCheck) {
    res.status(403).json({
      error: 'Active membership required. Complete payment verification to submit gym reviews.',
    });
    return;
  }
  const overallRating = Number(req.body?.overallRating);
  const cleanlinessRating = Number(req.body?.cleanlinessRating ?? overallRating);
  const trainerRating = Number(req.body?.trainerRating ?? overallRating);
  const equipmentRating = Number(req.body?.equipmentRating ?? overallRating);

  const validStar = (n: number) => Number.isInteger(n) && n >= 1 && n <= 5;
  if (!validStar(overallRating) || !validStar(cleanlinessRating) || !validStar(trainerRating) || !validStar(equipmentRating)) {
    res.status(400).json({ error: 'All rating fields must be between 1 and 5 stars.' });
    return;
  }

  const cleanText = (v: unknown, max = 600) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const overallFeedback = cleanText(req.body?.overallFeedback);
  const cleanlinessFeedback = cleanText(req.body?.cleanlinessFeedback);
  const trainerFeedback = cleanText(req.body?.trainerFeedback);
  const equipmentFeedback = cleanText(req.body?.equipmentFeedback);
  const writtenReview = cleanText(req.body?.writtenReview, 1200);

  if (!overallFeedback && !cleanlinessFeedback && !trainerFeedback && !equipmentFeedback && !writtenReview) {
    res.status(400).json({ error: 'Please include feedback or a written review comment before submitting.' });
    return;
  }

  const today = serverTodayDate();
  const now = serverNowISO();
  const existing = db.prepare('SELECT id FROM member_reviews WHERE member_id = ? AND review_date = ?').get(memberId, today);
  if (existing) {
    res.status(409).json({ error: 'You have already submitted a gym review for today.' });
    return;
  }

  const ins = db
    .prepare(`
      INSERT INTO member_reviews (
        member_id, review_date, overall_rating, overall_feedback,
        cleanliness_rating, cleanliness_feedback, trainer_rating, trainer_feedback,
        equipment_rating, equipment_feedback, written_review, is_public, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `)
    .run(
      memberId,
      today,
      overallRating,
      overallFeedback,
      cleanlinessRating,
      cleanlinessFeedback,
      trainerRating,
      trainerFeedback,
      equipmentRating,
      equipmentFeedback,
      writtenReview,
      now
    );

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.clientId || req.authUser!.code,
    userRole: 'MEMBER',
    actionPerformed: 'Member submitted gym feedback & review',
    updatedValue: `Overall ${overallRating}/5 · Cleanliness ${cleanlinessRating}/5 · Trainer ${trainerRating}/5 · Equipment ${equipmentRating}/5`,
    relatedRecordId: `REV-${ins.lastInsertRowid}`,
  });

  res.status(201).json({ ok: true, id: Number(ins.lastInsertRowid) });
});

memberRouter.patch('/profile', (req, res) => {
  const memberId = req.authUser!.id;
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
  const profilePhoto = typeof req.body?.profilePhoto === 'string' ? req.body.profilePhoto.trim() : undefined;

  if (!/^[+\d][\d\s-]{6,18}$/.test(mobile)) {
    res.status(400).json({ error: 'Please enter a valid Mobile Number.' });
    return;
  }
  if (address.length < 5 || address.length > 300) {
    res.status(400).json({ error: 'Please provide a valid residential Address (5–300 characters).' });
    return;
  }

  if (profilePhoto !== undefined && profilePhoto !== '') {
    if (profilePhoto.length > 350000 || !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(profilePhoto)) {
      res.status(400).json({ error: 'Profile photo must be a valid PNG, JPEG, or WebP image under 250KB.' });
      return;
    }
  }

  const dupMobile = db.prepare('SELECT id FROM member_accounts WHERE mobile = ? AND id != ?').get(mobile, memberId);
  if (dupMobile) {
    res.status(409).json({ error: 'This mobile number is already linked to another member account.' });
    return;
  }

  const now = serverNowISO();
  if (profilePhoto !== undefined) {
    db.prepare('UPDATE member_accounts SET mobile = ?, address = ?, profile_photo = ?, updated_at = ? WHERE id = ?').run(
      mobile,
      address,
      profilePhoto,
      now,
      memberId
    );
  } else {
    db.prepare('UPDATE member_accounts SET mobile = ?, address = ?, updated_at = ? WHERE id = ?').run(mobile, address, now, memberId);
  }

  logActivity({
    userName: req.authUser!.name,
    userIdCode: req.authUser!.clientId || req.authUser!.code,
    userRole: 'MEMBER',
    actionPerformed: 'Member updated permitted profile contact details',
    updatedValue: `Mobile: ${mobile}`,
    relatedRecordId: req.authUser!.clientId || req.authUser!.code,
  });

  res.json({ ok: true, updatedAt: now });
});

memberRouter.patch('/settings', (req, res) => {
  const memberId = req.authUser!.id;
  const currentRow = db.prepare('SELECT preferences_json FROM member_accounts WHERE id = ?').get(memberId) as
    | { preferences_json: string }
    | undefined;
  const prefs = parsePreferences(currentRow?.preferences_json);

  for (const key of ['emailAlerts', 'pushReminders', 'morningWeightReminder', 'eveningWeightReminder', 'compactCharts']) {
    if (typeof req.body?.[key] === 'boolean') {
      prefs[key] = req.body[key];
    }
  }

  const now = serverNowISO();
  db.prepare('UPDATE member_accounts SET preferences_json = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(prefs), now, memberId);
  res.json({ ok: true, preferences: prefs });
});

memberRouter.post('/notifications/:id/read', (req, res) => {
  const memberId = req.authUser!.id;
  const notifId = Number(req.params.id);
  const notif = db
    .prepare(`
      SELECT id FROM notifications
      WHERE id = ? AND (target_audience IN ('MEMBERS', 'EVERYONE') OR (target_audience = 'INDIVIDUAL' AND recipient_role = 'MEMBER' AND recipient_id = ?))
    `)
    .get(notifId, memberId);

  if (!notif) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  db.prepare('INSERT OR IGNORE INTO notification_reads (notification_id, user_role, user_id, read_at) VALUES (?, ?, ?, ?)').run(
    notifId,
    'MEMBER',
    memberId,
    serverNowISO()
  );
  res.json({ ok: true });
});
