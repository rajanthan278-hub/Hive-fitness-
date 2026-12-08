import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  Bell,
  Check,
  ClipboardCheck,
  CreditCard,
  Download,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Search,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, downloadCsv, formatDateTime, formatDurationMinutes, formatINR, formatTimeOnly } from '../lib/api';
import { AttendanceBarChart, WeightProgressChart, type WeightPoint } from './Charts';
import {
  formatWeightSessionLabel,
  MEDICAL_QUESTIONS,
  PLAN_DURATION_OPTIONS,
  type AuthUser,
  type MembershipPlan,
  type PaymentMethodConfig,
  type PlanDurationType,
} from '../types/gym';

interface AdminOverview {
  serverDate: string;
  kpis: {
    totalMembers: number;
    totalStaff: number;
    newRegistrations: number;
    activeMemberships: number;
    expiredMemberships: number;
    pendingPayments: number;
    totalRevenue: number;
    dailyAttendance: number;
    monthlyAttendance: number;
    pendingLeaves: number;
    pendingPermissions: number;
    pendingFreezes: number;
    pendingExtensions: number;
  };
  attendanceSeries: Array<{ date: string; members: number; staff: number }>;
  revenueByPlan: Array<{ plan_name: string; revenue: number; payment_count: number }>;
  recentActivities: Array<{
    id: number;
    user_name: string;
    user_id_code: string;
    user_role: string;
    action_performed: string;
    updated_value: string;
    created_at: string;
  }>;
  recentNotifications: Array<{
    id: number;
    title: string;
    recipient_label: string;
    created_at: string;
  }>;
}

type AdminTab = 'overview' | 'staff' | 'members' | 'payments' | 'approvals' | 'notifications' | 'reports';

export function AdminDashboard({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Staff state
  const [staffData, setStaffData] = useState<{
    staff: Array<{
      id: number;
      staff_code: string;
      name: string;
      email: string;
      role_title: string;
      responsibilities: string;
      can_trainer_duties: number;
      is_active: number;
      created_at: string;
    }>;
    attendance: Array<{
      id: number;
      staff_code: string;
      staff_name: string;
      attendance_date: string;
      in_time: string;
      out_time: string | null;
      total_minutes: number;
      status: string;
      correction_note: string;
    }>;
    audits: Array<{
      id: number;
      staff_attendance_id: number;
      previous_in_time: string;
      new_in_time: string;
      reason: string;
      admin_name: string;
      created_at: string;
    }>;
  } | null>(null);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffRole, setNewStaffRole] = useState('Trainer & Floor Coach');
  const [newStaffResp, setNewStaffResp] = useState('');
  const [newStaffTrainer, setNewStaffTrainer] = useState(true);
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [resetStaffId, setResetStaffId] = useState<number | null>(null);
  const [resetStaffPass, setResetStaffPass] = useState('');
  const [correctAttId, setCorrectAttId] = useState<number | null>(null);
  const [correctInTime, setCorrectInTime] = useState('');
  const [correctOutTime, setCorrectOutTime] = useState('');
  const [correctReason, setCorrectReason] = useState('');

  // Members state
  const [members, setMembers] = useState<
    Array<{
      id: number;
      member_code: string;
      client_id?: string | null;
      full_name: string;
      email: string;
      mobile: string;
      account_status: string;
      onboarding_step: string;
      created_at: string;
      starting_weight_kg: number | null;
      current_weight_kg: number | null;
      plan_name: string | null;
      expiry_date: string | null;
      membership_status: string | null;
    }>
  >([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [memberDetail, setMemberDetail] = useState<{
    member: Record<string, string>;
    questionnaire: Record<string, string> | null;
    medicalDetails: { height_cm: number; starting_weight_kg: number; current_weight_kg: number; updated_at: string } | null;
    termsAcceptance: { accepted_at: string; terms_version: string } | null;
    memberships: Array<Record<string, string>>;
    payments: Array<Record<string, unknown>>;
    attendance: Array<Record<string, string>>;
    weightHistory: WeightPoint[];
    reviews?: Array<{
      id: number;
      review_date: string;
      overall_rating: number;
      cleanliness_rating: number;
      trainer_rating: number;
      equipment_rating: number;
      overall_feedback: string;
      cleanliness_feedback: string;
      trainer_feedback: string;
      equipment_feedback: string;
      written_review: string;
      created_at: string;
    }>;
  } | null>(null);

  // Payments & Plans state
  const [payPeriod, setPayPeriod] = useState<'all' | 'today' | 'this_month' | 'this_quarter' | 'this_half_year' | 'this_year' | 'custom'>('all');
  const [payFrom, setPayFrom] = useState('');
  const [payTo, setPayTo] = useState('');
  const [payDurationFilter, setPayDurationFilter] = useState<'' | PlanDurationType>('');
  const [payStatusFilter, setPayStatusFilter] = useState<'' | 'PAID' | 'PENDING_VERIFICATION' | 'FAILED' | 'REFUNDED'>('');

  type AdminPaymentRow = {
    id: number;
    member_id: number;
    member_code: string;
    client_id?: string | null;
    full_name: string;
    member_email: string;
    member_mobile: string;
    plan_name: string;
    duration_type: PlanDurationType;
    duration_months: number;
    duration_days: number;
    membership_start_date: string;
    membership_expiry_date: string;
    membership_status: string;
    amount: number;
    payment_method: string;
    payment_status: string;
    transaction_ref: string;
    payment_date: string;
    notes: string | null;
    refund_amount: number;
    refund_reason: string | null;
    refunded_at: string | null;
    receipt_number: string | null;
  };

  const [payData, setPayData] = useState<{
    periodLabel: string;
    summary: {
      totalPaymentsCount: number;
      totalPaymentsAmount: number;
      monthlyCollections: number;
      quarterlyCollections: number;
      halfYearlyCollections: number;
      yearlyCollections: number;
      pendingCount: number;
      pendingAmount: number;
      successfulCount: number;
      successfulAmount: number;
      failedCount: number;
      failedAmount: number;
      refundCount: number;
      refundAmount: number;
      totalRevenue: number;
    };
    payments: AdminPaymentRow[];
    plans: MembershipPlan[];
    paymentMethods: PaymentMethodConfig[];
    settings: Record<string, string>;
  } | null>(null);

  const [selectedPaymentDetail, setSelectedPaymentDetail] = useState<AdminPaymentRow | null>(null);
  const [refundTarget, setRefundTarget] = useState<AdminPaymentRow | null>(null);
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [refundReasonInput, setRefundReasonInput] = useState('');

  // Plan create/edit form state
  const [editingPlanId, setEditingPlanId] = useState<number | null>(null);
  const [planName, setPlanName] = useState('');
  const [planDurationType, setPlanDurationType] = useState<PlanDurationType>('MONTHLY');
  const [planMonths, setPlanMonths] = useState('1');
  const [planDays, setPlanDays] = useState('30');
  const [planPrice, setPlanPrice] = useState('1000');
  const [planDesc, setPlanDesc] = useState('');
  const [planBenefits, setPlanBenefits] = useState('Full Gym Floor Access\nDaily Weight & Attendance Tracking\nFlexible Workout Timings');
  const [planStartDate, setPlanStartDate] = useState('');
  const [planExpiryRule, setPlanExpiryRule] = useState('1 Month (30 Days) from Start Date');
  const [planActive, setPlanActive] = useState(true);
  const [planFreeze, setPlanFreeze] = useState(true);
  const [planMaxFreeze, setPlanMaxFreeze] = useState('7');

  // Approvals state
  const [approvals, setApprovals] = useState<{
    leaves: Array<Record<string, unknown>>;
    permissions: Array<Record<string, unknown>>;
    freezes: Array<Record<string, unknown>>;
    extensions: Array<Record<string, unknown>>;
  } | null>(null);
  const [approvalSub, setApprovalSub] = useState<'leaves' | 'permissions' | 'freezes' | 'extensions'>('leaves');

  // Notifications state
  const [notifData, setNotifData] = useState<{
    notifications: Array<{
      id: number;
      title: string;
      message: string;
      category?: string;
      target_audience: string;
      recipient_label: string;
      delivery_status: string;
      read_count: number;
      created_at: string;
    }>;
    members: Array<{ id: number; code: string; name: string }>;
    staff: Array<{ id: number; code: string; name: string }>;
  } | null>(null);
  const [nTitle, setNTitle] = useState('');
  const [nMessage, setNMessage] = useState('');
  const [nCategory, setNCategory] = useState<'GENERAL' | 'MEMBERSHIP' | 'PAYMENTS' | 'ATTENDANCE' | 'MORNING_WEIGHT' | 'EVENING_WEIGHT'>('GENERAL');
  const [nAudience, setNAudience] = useState<'MEMBERS' | 'STAFF' | 'EVERYONE' | 'INDIVIDUAL'>('EVERYONE');
  const [nIndRole, setNIndRole] = useState<'MEMBER' | 'STAFF'>('MEMBER');
  const [nIndId, setNIndId] = useState<number>(0);

  // Admin Gym Four-Entry Daily Weight Submission Window settings
  const [morningInStart, setMorningInStart] = useState('05:00');
  const [morningInEnd, setMorningInEnd] = useState('10:30');
  const [morningOutStart, setMorningOutStart] = useState('06:00');
  const [morningOutEnd, setMorningOutEnd] = useState('12:00');
  const [eveningInStart, setEveningInStart] = useState('15:30');
  const [eveningInEnd, setEveningInEnd] = useState('20:30');
  const [eveningOutStart, setEveningOutStart] = useState('16:30');
  const [eveningOutEnd, setEveningOutEnd] = useState('22:30');
  const [tzOffsetMinutes, setTzOffsetMinutes] = useState('330');

  // Reports & Logs state
  const [reportType, setReportType] = useState('member_registrations');
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');
  const [reportRows, setReportRows] = useState<Array<Record<string, unknown>>>([]);
  const [logs, setLogs] = useState<Array<Record<string, string>>>([]);
  const [logRoleFilter, setLogRoleFilter] = useState('');
  const [logSearch, setLogSearch] = useState('');

  const loadOverview = useCallback(async () => {
    const res = await apiFetch<AdminOverview>('/api/admin/overview');
    setOverview(res);
    if (!reportTo) setReportTo(res.serverDate);
    if (!reportFrom) setReportFrom('2025-01-01');
    if (!planStartDate) setPlanStartDate(res.serverDate);
    if (!payTo) setPayTo(res.serverDate);
    if (!payFrom) setPayFrom(res.serverDate.slice(0, 7) + '-01');
  }, [reportFrom, reportTo, planStartDate, payFrom, payTo]);

  const loadStaff = useCallback(async () => {
    const res = await apiFetch<NonNullable<typeof staffData>>('/api/admin/staff');
    setStaffData(res);
  }, []);

  const loadMembers = useCallback(async () => {
    const res = await apiFetch<{ members: typeof members }>('/api/admin/members');
    setMembers(res.members);
  }, []);

  const loadPayments = useCallback(async () => {
    const qs = new URLSearchParams({ period: payPeriod });
    if (payPeriod === 'custom' && payFrom && payTo) {
      qs.set('from', payFrom);
      qs.set('to', payTo);
    }
    if (payDurationFilter) qs.set('durationType', payDurationFilter);
    if (payStatusFilter) qs.set('status', payStatusFilter);
    const res = await apiFetch<NonNullable<typeof payData>>(`/api/admin/payments?${qs.toString()}`);
    setPayData(res);
    if (res.settings) {
      if (res.settings.morning_in_weight_start) setMorningInStart(res.settings.morning_in_weight_start);
      if (res.settings.morning_in_weight_end) setMorningInEnd(res.settings.morning_in_weight_end);
      if (res.settings.morning_out_weight_start) setMorningOutStart(res.settings.morning_out_weight_start);
      if (res.settings.morning_out_weight_end) setMorningOutEnd(res.settings.morning_out_weight_end);
      if (res.settings.evening_in_weight_start) setEveningInStart(res.settings.evening_in_weight_start);
      if (res.settings.evening_in_weight_end) setEveningInEnd(res.settings.evening_in_weight_end);
      if (res.settings.evening_out_weight_start) setEveningOutStart(res.settings.evening_out_weight_start);
      if (res.settings.evening_out_weight_end) setEveningOutEnd(res.settings.evening_out_weight_end);
      if (res.settings.gym_timezone_offset_minutes) setTzOffsetMinutes(res.settings.gym_timezone_offset_minutes);
    }
  }, [payPeriod, payFrom, payTo, payDurationFilter, payStatusFilter]);

  const loadApprovals = useCallback(async () => {
    const res = await apiFetch<NonNullable<typeof approvals>>('/api/admin/approvals');
    setApprovals(res);
  }, []);

  const loadNotifications = useCallback(async () => {
    const res = await apiFetch<NonNullable<typeof notifData>>('/api/admin/notifications');
    setNotifData(res);
  }, []);

  const loadReportsAndLogs = useCallback(async () => {
    const [rep, lgs] = await Promise.all([
      apiFetch<{ rows: Array<Record<string, unknown>> }>(
        `/api/admin/reports?type=${encodeURIComponent(reportType)}&from=${encodeURIComponent(reportFrom)}&to=${encodeURIComponent(reportTo)}`
      ),
      apiFetch<{ logs: Array<Record<string, string>> }>(
        `/api/admin/activity-logs?role=${encodeURIComponent(logRoleFilter)}&search=${encodeURIComponent(logSearch)}`
      ),
    ]);
    setReportRows(rep.rows);
    setLogs(lgs.logs);
  }, [reportType, reportFrom, reportTo, logRoleFilter, logSearch]);

  useEffect(() => {
    (async () => {
      try {
        await Promise.all([loadOverview(), loadStaff(), loadMembers(), loadPayments(), loadApprovals(), loadNotifications()]);
      } catch (err) {
        setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load admin console' });
      } finally {
        setLoading(false);
      }
    })();
  }, [loadOverview, loadStaff, loadMembers, loadPayments, loadApprovals, loadNotifications]);

  useEffect(() => {
    if (tab === 'reports') {
      loadReportsAndLogs();
    }
  }, [tab, loadReportsAndLogs]);

  useEffect(() => {
    if (tab === 'payments') {
      loadPayments();
    }
  }, [tab, loadPayments]);

  function generateStaffPassword() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#';
    let out = '';
    for (let i = 0; i < 12; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    setNewStaffPassword(out);
  }

  async function handleCreateStaff(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ staffCode: string }>('/api/admin/staff', {
        method: 'POST',
        body: JSON.stringify({
          name: newStaffName,
          email: newStaffEmail,
          roleTitle: newStaffRole,
          responsibilities: newStaffResp,
          canTrainerDuties: newStaffTrainer,
          password: newStaffPassword,
        }),
      });
      setNewStaffName('');
      setNewStaffEmail('');
      setNewStaffResp('');
      setNewStaffPassword('');
      setFeedback({ type: 'ok', text: `Staff account created with ID ${res.staffCode}.` });
      await Promise.all([loadStaff(), loadOverview()]);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Staff creation failed' });
    } finally {
      setBusy(false);
    }
  }

  async function toggleStaffActive(id: number, current: number) {
    await apiFetch(`/api/admin/staff/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !current }),
    });
    await loadStaff();
  }

  async function toggleStaffTrainer(id: number, current: number) {
    await apiFetch(`/api/admin/staff/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ canTrainerDuties: !current }),
    });
    await loadStaff();
  }

  async function handleResetStaffPassword(e: FormEvent) {
    e.preventDefault();
    if (!resetStaffId) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/staff/${resetStaffId}`, {
        method: 'PATCH',
        body: JSON.stringify({ newPassword: resetStaffPass }),
      });
      setResetStaffId(null);
      setResetStaffPass('');
      setFeedback({ type: 'ok', text: 'Staff password reset successfully.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Reset failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleCorrectAttendance(e: FormEvent) {
    e.preventDefault();
    if (!correctAttId) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/staff-attendance/${correctAttId}`, {
        method: 'PATCH',
        body: JSON.stringify({ inTime: correctInTime, outTime: correctOutTime, reason: correctReason }),
      });
      setCorrectAttId(null);
      setCorrectReason('');
      setFeedback({ type: 'ok', text: 'Audited attendance correction recorded.' });
      await loadStaff();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Correction failed' });
    } finally {
      setBusy(false);
    }
  }

  async function openMemberDetail(id: number) {
    const res = await apiFetch<NonNullable<typeof memberDetail>>(`/api/admin/members/${id}`);
    setMemberDetail(res);
  }

  async function toggleMemberStatus(id: number, current: string) {
    const next = current === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    await apiFetch(`/api/admin/members/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ accountStatus: next }),
    });
    await loadMembers();
    if (memberDetail && Number(memberDetail.member.id) === id) {
      await openMemberDetail(id);
    }
  }

  async function handleVerifyPayment(id: number, action: 'APPROVE' | 'REJECT') {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/payments/${id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setFeedback({ type: 'ok', text: action === 'APPROVE' ? 'Payment verified & receipt generated.' : 'Payment rejected.' });
      await Promise.all([loadPayments(), loadOverview(), loadMembers()]);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Verification failed' });
    } finally {
      setBusy(false);
    }
  }

  function resetPlanForm() {
    setEditingPlanId(null);
    setPlanName('');
    setPlanDurationType('MONTHLY');
    setPlanMonths('1');
    setPlanDays('30');
    setPlanPrice('1000');
    setPlanDesc('');
    setPlanBenefits('Full Gym Floor Access\nDaily Weight & Attendance Tracking\nFlexible Workout Timings');
    setPlanStartDate(overview?.serverDate || '');
    setPlanExpiryRule('1 Month (30 Days) from Start Date');
    setPlanActive(true);
    setPlanFreeze(true);
    setPlanMaxFreeze('7');
  }

  function startEditingPlan(plan: MembershipPlan) {
    setEditingPlanId(plan.id);
    setPlanName(plan.name);
    setPlanDurationType(plan.duration_type);
    setPlanMonths(String(plan.duration_months));
    setPlanDays(String(plan.duration_days));
    setPlanPrice(String(plan.price));
    setPlanDesc(plan.description || '');
    setPlanBenefits(plan.benefits || '');
    setPlanStartDate(plan.effective_start_date || overview?.serverDate || '');
    setPlanExpiryRule(plan.expiry_rule || '');
    setPlanActive(Boolean(plan.is_active));
    setPlanFreeze(Boolean(plan.freeze_allowed));
    setPlanMaxFreeze(String(plan.max_freeze_days));
  }

  function selectPlanDurationOption(type: PlanDurationType) {
    const opt = PLAN_DURATION_OPTIONS.find((o) => o.type === type);
    if (!opt) return;
    setPlanDurationType(opt.type);
    setPlanMonths(String(opt.months));
    setPlanDays(String(opt.defaultDays));
    setPlanExpiryRule(opt.expiryRule);
  }

  async function handleSavePlan(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const payload = {
        name: planName,
        durationType: planDurationType,
        durationMonths: Number(planMonths),
        durationDays: Number(planDays),
        price: Number(planPrice),
        description: planDesc,
        benefits: planBenefits,
        effectiveStartDate: planStartDate || overview?.serverDate,
        expiryRule: planExpiryRule,
        isActive: planActive,
        freezeAllowed: planFreeze,
        maxFreezeDays: Number(planMaxFreeze),
      };
      if (editingPlanId !== null) {
        await apiFetch(`/api/admin/plans/${editingPlanId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'ok', text: `Membership plan "${planName}" updated.` });
      } else {
        await apiFetch('/api/admin/plans', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'ok', text: `Membership plan "${planName}" created.` });
      }
      resetPlanForm();
      await Promise.all([loadPayments(), loadOverview()]);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save plan' });
    } finally {
      setBusy(false);
    }
  }

  async function togglePlanStatus(plan: MembershipPlan) {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/plans/${plan.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !plan.is_active }),
      });
      setFeedback({
        type: 'ok',
        text: `Plan "${plan.name}" ${!plan.is_active ? 'activated' : 'deactivated'}.`,
      });
      await loadPayments();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Status update failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleRefundSubmit(e: FormEvent) {
    e.preventDefault();
    if (!refundTarget) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/payments/${refundTarget.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({
          refundAmount: Number(refundAmountInput),
          reason: refundReasonInput,
        }),
      });
      setFeedback({ type: 'ok', text: `Refund recorded for ${refundTarget.member_code} (${refundTarget.plan_name}).` });
      setRefundTarget(null);
      setRefundReasonInput('');
      setSelectedPaymentDetail(null);
      await Promise.all([loadPayments(), loadOverview(), loadMembers()]);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Refund failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleReview(kind: 'leave-requests' | 'permission-requests' | 'freeze-requests' | 'extension-requests', id: number, decision: 'APPROVED' | 'REJECTED') {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/${kind}/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, adminNote: `${decision} by Admin` }),
      });
      setFeedback({ type: 'ok', text: `Request marked ${decision}.` });
      await Promise.all([loadApprovals(), loadOverview(), loadMembers()]);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Review failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleSendNotification(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/admin/notifications', {
        method: 'POST',
        body: JSON.stringify({
          title: nTitle,
          message: nMessage,
          category: nCategory,
          targetAudience: nAudience,
          recipientRole: nAudience === 'INDIVIDUAL' ? nIndRole : undefined,
          recipientId: nAudience === 'INDIVIDUAL' ? nIndId : undefined,
        }),
      });
      setNTitle('');
      setNMessage('');
      setFeedback({ type: 'ok', text: 'Notification delivered to selected audience.' });
      await Promise.all([loadNotifications(), loadOverview()]);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to send notification' });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveWeightWindows(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          morning_in_weight_start: morningInStart,
          morning_in_weight_end: morningInEnd,
          morning_out_weight_start: morningOutStart,
          morning_out_weight_end: morningOutEnd,
          evening_in_weight_start: eveningInStart,
          evening_in_weight_end: eveningInEnd,
          evening_out_weight_start: eveningOutStart,
          evening_out_weight_end: eveningOutEnd,
          gym_timezone_offset_minutes: tzOffsetMinutes,
        }),
      });
      setFeedback({ type: 'ok', text: 'All four daily weight tracking windows updated.' });
      await loadPayments();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save settings' });
    } finally {
      setBusy(false);
    }
  }

  if (loading || !overview) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Loading Admin Control Center...
      </div>
    );
  }

  const filteredMembers = members.filter((m) => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (m.client_id || '').toLowerCase().includes(q) ||
      m.member_code.toLowerCase().includes(q) ||
      m.full_name.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q)
    );
  });

  const pendingTotal =
    overview.kpis.pendingLeaves +
    overview.kpis.pendingPermissions +
    overview.kpis.pendingFreezes +
    overview.kpis.pendingExtensions;

  const navItems: Array<{ key: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'staff', label: 'Staff Management', icon: UserCog },
    { key: 'members', label: 'Member Management', icon: Users },
    { key: 'payments', label: 'Payments & Plans', icon: CreditCard },
    { key: 'approvals', label: `Approvals${pendingTotal > 0 ? ` (${pendingTotal})` : ''}`, icon: ClipboardCheck },
    { key: 'notifications', label: 'Notifications', icon: Bell },
    { key: 'reports', label: 'Reports & Audit Logs', icon: FileBarChart2 },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <aside className="lg:w-64 bg-slate-950 text-slate-200 flex flex-col shrink-0">
        <div className="p-5 border-b border-slate-800">
          <div className="font-display text-2xl font-bold text-white">HIVE FITNESS</div>
          <div className="mt-1 text-xs text-slate-400">
            <span className="font-mono text-amber-400">{user.code}</span> · {user.name}
          </div>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto p-4 border-t border-slate-800 hidden lg:block">
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2 px-3 border border-slate-700 hover:border-slate-500 rounded-lg text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="text-sm font-semibold text-slate-900 truncate">
            Admin Controller / {navItems.find((n) => n.key === tab)?.label}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-mono text-slate-500 hidden sm:inline">Server Date: {overview.serverDate}</span>
            <button
              type="button"
              onClick={onLogout}
              className="lg:hidden text-xs font-semibold text-slate-700 border border-slate-200 px-2.5 py-1.5 rounded-md cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {feedback && (
            <div
              className={`p-3.5 rounded-lg border text-sm flex items-center justify-between gap-3 ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              <span>{feedback.text}</span>
              <button type="button" onClick={() => setFeedback(null)} className="text-xs font-semibold underline cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Members', val: overview.kpis.totalMembers },
                  { label: 'Total Staff', val: overview.kpis.totalStaff },
                  { label: 'New Registrations (7d)', val: overview.kpis.newRegistrations },
                  { label: 'Active Memberships', val: overview.kpis.activeMemberships },
                  { label: 'Expired Memberships', val: overview.kpis.expiredMemberships },
                  { label: 'Pending Payments', val: overview.kpis.pendingPayments },
                  { label: 'Total Revenue', val: formatINR(overview.kpis.totalRevenue) },
                  { label: 'Daily / Monthly Attendance', val: `${overview.kpis.dailyAttendance} / ${overview.kpis.monthlyAttendance}` },
                  { label: 'Pending Leave Requests', val: overview.kpis.pendingLeaves },
                  { label: 'Pending Permission Requests', val: overview.kpis.pendingPermissions },
                  { label: 'Pending Freeze Requests', val: overview.kpis.pendingFreezes },
                  { label: 'Pending Extension Requests', val: overview.kpis.pendingExtensions },
                ].map((k) => (
                  <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-4">
                    <div className="text-xs text-slate-500">{k.label}</div>
                    <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">{k.val}</div>
                  </div>
                ))}
              </div>

              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
                  <AttendanceBarChart series={overview.attendanceSeries} />
                </div>
                <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h2 className="text-base font-semibold text-slate-900">Revenue by Plan</h2>
                  <div className="space-y-3">
                    {overview.revenueByPlan.map((r) => (
                      <div key={r.plan_name} className="flex items-center justify-between text-sm border-b border-slate-100 pb-2">
                        <div>
                          <div className="font-medium text-slate-900">{r.plan_name}</div>
                          <div className="text-xs text-slate-500">{r.payment_count} confirmed payments</div>
                        </div>
                        <div className="font-mono font-bold text-slate-900 tabular-nums">{formatINR(r.revenue)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid lg:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-base font-semibold text-slate-900">Recent Activity Logs</h2>
                    <Activity className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                    {overview.recentActivities.length === 0 ? (
                      <div className="p-6 text-center text-sm text-slate-500">No activity logged yet.</div>
                    ) : (
                      overview.recentActivities.map((a) => (
                        <div key={a.id} className="px-6 py-3 text-xs space-y-0.5">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-900">
                              {a.user_name} ({a.user_id_code} · {a.user_role})
                            </span>
                            <span className="font-mono text-slate-400">{formatTimeOnly(a.created_at)}</span>
                          </div>
                          <div className="text-slate-600">{a.action_performed}</div>
                          {a.updated_value && <div className="font-mono text-[11px] text-amber-800">{a.updated_value}</div>}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-base font-semibold text-slate-900">Recent Notifications</h2>
                    <Bell className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="divide-y divide-slate-100">
                    {overview.recentNotifications.length === 0 ? (
                      <div className="p-6 text-center text-sm text-slate-500">No notifications dispatched yet.</div>
                    ) : (
                      overview.recentNotifications.map((n) => (
                        <div key={n.id} className="px-6 py-3 text-xs space-y-0.5">
                          <div className="font-semibold text-slate-900">{n.title}</div>
                          <div className="text-slate-500">
                            Audience: {n.recipient_label} · {formatDateTime(n.created_at)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'staff' && staffData && (
            <div className="space-y-6">
              <form onSubmit={handleCreateStaff} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">Provision New Staff Account</h2>
                  <span className="text-xs text-slate-500">Unique Staff ID (STF-0001) generated automatically</span>
                </div>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={newStaffName}
                      onChange={(e) => setNewStaffName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
                    <input
                      type="email"
                      required
                      value={newStaffEmail}
                      onChange={(e) => setNewStaffEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Role / Title *</label>
                    <input
                      type="text"
                      required
                      value={newStaffRole}
                      onChange={(e) => setNewStaffRole(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Responsibilities</label>
                    <input
                      type="text"
                      value={newStaffResp}
                      onChange={(e) => setNewStaffResp(e.target.value)}
                      placeholder="Floor supervision, batch coaching, front desk"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Password (min 8 chars) *</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        minLength={8}
                        value={newStaffPassword}
                        onChange={(e) => setNewStaffPassword(e.target.value)}
                        className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={generateStaffPassword}
                        className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        Generate
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setNewStaffTrainer((v) => !v)}
                  className={`p-3.5 rounded-lg border-2 text-left flex items-center gap-3 cursor-pointer ${
                    newStaffTrainer ? 'border-amber-600 bg-amber-50' : 'border-slate-200 bg-white'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 ${
                      newStaffTrainer ? 'bg-amber-600 border-amber-600 text-white' : 'border-slate-400'
                    }`}
                  >
                    {newStaffTrainer && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-slate-900">
                    Authorize Trainer Duties (Batches, Session Completion &amp; Privacy-Scoped Member Weight Progress)
                  </span>
                </button>

                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  Create Staff Account
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 font-semibold text-slate-900">
                  Staff Directory ({staffData.staff.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-6 py-3 font-semibold">Staff ID</th>
                        <th className="text-left px-6 py-3 font-semibold">Name &amp; Email</th>
                        <th className="text-left px-6 py-3 font-semibold">Role</th>
                        <th className="text-left px-6 py-3 font-semibold">Trainer Access</th>
                        <th className="text-left px-6 py-3 font-semibold">Status</th>
                        <th className="text-right px-6 py-3 font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {staffData.staff.map((s) => (
                        <tr key={s.id}>
                          <td className="px-6 py-3 font-mono font-semibold">{s.staff_code}</td>
                          <td className="px-6 py-3">
                            <div className="font-semibold text-slate-900">{s.name}</div>
                            <div className="text-xs text-slate-500">{s.email}</div>
                          </td>
                          <td className="px-6 py-3 text-xs">{s.role_title}</td>
                          <td className="px-6 py-3">
                            <button
                              type="button"
                              onClick={() => toggleStaffTrainer(s.id, s.can_trainer_duties)}
                              className="text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
                            >
                              {s.can_trainer_duties ? 'Enabled (Revoke)' : 'Disabled (Grant)'}
                            </button>
                          </td>
                          <td className="px-6 py-3 text-xs font-semibold">
                            {s.is_active ? 'ACTIVE' : 'DEACTIVATED'}
                          </td>
                          <td className="px-6 py-3 text-right space-x-3">
                            <button
                              type="button"
                              onClick={() => toggleStaffActive(s.id, s.is_active)}
                              className="text-xs font-semibold text-slate-700 hover:underline cursor-pointer"
                            >
                              {s.is_active ? 'Deactivate' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setResetStaffId(s.id)}
                              className="text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
                            >
                              Reset Password
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 font-semibold text-slate-900">
                  Staff Attendance &amp; Audited Corrections
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-6 py-3 font-semibold">Staff</th>
                        <th className="text-left px-6 py-3 font-semibold">Date</th>
                        <th className="text-left px-6 py-3 font-semibold">In / Out</th>
                        <th className="text-right px-6 py-3 font-semibold">Hours</th>
                        <th className="text-left px-6 py-3 font-semibold">Status</th>
                        <th className="text-right px-6 py-3 font-semibold">Audit Correction</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {staffData.attendance.map((a) => (
                        <tr key={a.id}>
                          <td className="px-6 py-3 text-xs">
                            <span className="font-mono font-semibold">{a.staff_code}</span> · {a.staff_name}
                          </td>
                          <td className="px-6 py-3 font-mono text-xs tabular-nums">{a.attendance_date}</td>
                          <td className="px-6 py-3 font-mono text-xs tabular-nums">
                            {formatTimeOnly(a.in_time)} / {formatTimeOnly(a.out_time)}
                          </td>
                          <td className="px-6 py-3 font-mono text-xs text-right tabular-nums">
                            {formatDurationMinutes(a.total_minutes)}
                          </td>
                          <td className="px-6 py-3 text-xs font-semibold">{a.status}</td>
                          <td className="px-6 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setCorrectAttId(a.id);
                                setCorrectInTime(a.in_time);
                                setCorrectOutTime(a.out_time || '');
                              }}
                              className="text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
                            >
                              Correct (Audited)
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'members' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="relative flex-1 min-w-[240px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Search by Client ID (HIVE0001), Name, or Email..."
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <span className="text-xs text-slate-500">
                  Admin can view full details and manage status, but cannot create/edit/delete Member weight entries.
                </span>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-6 py-3 font-semibold">Client ID</th>
                        <th className="text-left px-6 py-3 font-semibold">Member</th>
                        <th className="text-left px-6 py-3 font-semibold">Registered</th>
                        <th className="text-left px-6 py-3 font-semibold">Membership</th>
                        <th className="text-right px-6 py-3 font-semibold">Start / Current Wt</th>
                        <th className="text-left px-6 py-3 font-semibold">Account</th>
                        <th className="text-right px-6 py-3 font-semibold">Inspect</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMembers.map((m) => (
                        <tr key={m.id} className="hover:bg-slate-50">
                          <td className="px-6 py-3 font-mono font-semibold text-amber-700">{m.client_id || m.member_code}</td>
                          <td className="px-6 py-3">
                            <div className="font-semibold text-slate-900">{m.full_name}</div>
                            <div className="text-xs text-slate-500">{m.email} · {m.mobile}</div>
                          </td>
                          <td className="px-6 py-3 font-mono text-xs tabular-nums">{m.created_at.slice(0, 10)}</td>
                          <td className="px-6 py-3 text-xs">
                            <div className="font-semibold">{m.plan_name ?? m.onboarding_step}</div>
                            <div className="font-mono text-slate-500">
                              {m.membership_status ?? 'PENDING'} {m.expiry_date ? `(exp ${m.expiry_date})` : ''}
                            </div>
                          </td>
                          <td className="px-6 py-3 font-mono text-xs text-right tabular-nums">
                            {m.starting_weight_kg ? `${m.starting_weight_kg.toFixed(3)}` : '—'} /{' '}
                            {m.current_weight_kg ? `${m.current_weight_kg.toFixed(3)} kg` : '—'}
                          </td>
                          <td className="px-6 py-3 text-xs font-semibold">{m.account_status}</td>
                          <td className="px-6 py-3 text-right space-x-3">
                            <button
                              type="button"
                              onClick={() => openMemberDetail(m.id)}
                              className="text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
                            >
                              Full Record
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleMemberStatus(m.id, m.account_status)}
                              className="text-xs font-semibold text-slate-700 hover:underline cursor-pointer"
                            >
                              {m.account_status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'payments' && payData && (
            <div className="space-y-6">
              {/* Section 1: Admin Payment Dashboard Summary Cards */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Membership Plans &amp; Payment Dashboard</h2>
                    <p className="text-xs text-slate-500">
                      Reporting Period ({payData.periodLabel}) and Membership Plan Duration are filtered independently.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={payData.payments.length === 0}
                    onClick={() =>
                      downloadCsv(
                        `hive_fitness_payments_${payPeriod}.csv`,
                        payData.payments.map((p) => ({
                          payment_id: p.id,
                          date: p.payment_date,
                          client_id: p.client_id || p.member_code,
                          member_code: p.member_code,
                          member_name: p.full_name,
                          plan_name: p.plan_name,
                          plan_duration: p.duration_type,
                          amount_inr: p.amount,
                          method: p.payment_method,
                          status: p.payment_status,
                          transaction_ref: p.transaction_ref,
                          receipt_number: p.receipt_number || '',
                          refund_amount_inr: p.refund_amount || 0,
                          refund_reason: p.refund_reason || '',
                        }))
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 disabled:opacity-40 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Payment Report ({payData.payments.length})
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {[
                    { label: 'Total Payments', value: `${payData.summary.totalPaymentsCount} · ${formatINR(payData.summary.totalPaymentsAmount)}` },
                    { label: 'Monthly Plan Collections', value: formatINR(payData.summary.monthlyCollections) },
                    { label: 'Quarterly Plan Collections', value: formatINR(payData.summary.quarterlyCollections) },
                    { label: 'Half-Yearly Plan Collections', value: formatINR(payData.summary.halfYearlyCollections) },
                    { label: 'Yearly Plan Collections', value: formatINR(payData.summary.yearlyCollections) },
                    { label: 'Pending Payments', value: `${payData.summary.pendingCount} · ${formatINR(payData.summary.pendingAmount)}` },
                    { label: 'Successful Payments', value: `${payData.summary.successfulCount} · ${formatINR(payData.summary.successfulAmount)}` },
                    { label: 'Failed Payments', value: `${payData.summary.failedCount} · ${formatINR(payData.summary.failedAmount)}` },
                    { label: 'Refund Records', value: `${payData.summary.refundCount} · ${formatINR(payData.summary.refundAmount)}` },
                    { label: 'Total Revenue', value: formatINR(payData.summary.totalRevenue) },
                  ].map((item) => (
                    <div key={item.label} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                      <div className="text-[11px] font-medium text-slate-500">{item.label}</div>
                      <div className="mt-1 font-mono text-sm sm:text-base font-bold text-slate-900 tabular-nums">{item.value}</div>
                    </div>
                  ))}
                </div>

                {/* Independent Filters: Reporting Period vs Plan Duration vs Payment Status */}
                <div className="grid lg:grid-cols-12 gap-4 pt-2 border-t border-slate-200">
                  <div className="lg:col-span-6 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-700">Reporting Period Filter</div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { key: 'today', label: 'Today' },
                          { key: 'this_month', label: 'This Month' },
                          { key: 'this_quarter', label: 'This Quarter' },
                          { key: 'this_half_year', label: 'This Half-Year' },
                          { key: 'this_year', label: 'This Year' },
                          { key: 'all', label: 'All Time' },
                          { key: 'custom', label: 'Custom Range' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setPayPeriod(opt.key)}
                          className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                            payPeriod === opt.key ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {payPeriod === 'custom' && (
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <input
                          type="date"
                          value={payFrom}
                          onChange={(e) => setPayFrom(e.target.value)}
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                        />
                        <span className="text-xs text-slate-500">to</span>
                        <input
                          type="date"
                          value={payTo}
                          onChange={(e) => setPayTo(e.target.value)}
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-3 space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">Plan Duration Filter</label>
                    <select
                      value={payDurationFilter}
                      onChange={(e) => setPayDurationFilter(e.target.value as '' | PlanDurationType)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">All Plan Durations</option>
                      {PLAN_DURATION_OPTIONS.map((o) => (
                        <option key={o.type} value={o.type}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-3 space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">Payment Status Filter</label>
                    <select
                      value={payStatusFilter}
                      onChange={(e) => setPayStatusFilter(e.target.value as typeof payStatusFilter)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">All Payment Statuses</option>
                      <option value="PAID">Successful (PAID)</option>
                      <option value="PENDING_VERIFICATION">Pending Verification</option>
                      <option value="FAILED">Failed</option>
                      <option value="REFUNDED">Refunded</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Payment Transactions Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <span className="font-semibold text-slate-900">
                    Payment Transactions ({payData.payments.length})
                  </span>
                  <span className="text-xs font-mono text-slate-500">{payData.periodLabel}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-5 py-3 font-semibold">Date &amp; Member</th>
                        <th className="text-left px-5 py-3 font-semibold">Plan &amp; Duration</th>
                        <th className="text-left px-5 py-3 font-semibold">Method &amp; Ref</th>
                        <th className="text-right px-5 py-3 font-semibold">Amount</th>
                        <th className="text-left px-5 py-3 font-semibold">Status</th>
                        <th className="text-right px-5 py-3 font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {payData.payments.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-6 py-8 text-center text-sm text-slate-500">
                            No payment transactions match the selected reporting period and filters.
                          </td>
                        </tr>
                      ) : (
                        payData.payments.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3 text-xs">
                              <div className="font-mono font-semibold text-slate-900">
                                {p.client_id || p.member_code} · {p.full_name}
                              </div>
                              <div className="font-mono text-[11px] text-slate-500 tabular-nums">{formatDateTime(p.payment_date)}</div>
                            </td>
                            <td className="px-5 py-3 text-xs">
                              <div className="font-semibold text-slate-900">{p.plan_name}</div>
                              <div className="text-slate-500">
                                {PLAN_DURATION_OPTIONS.find((o) => o.type === p.duration_type)?.label ?? `${p.duration_days}d`}
                              </div>
                            </td>
                            <td className="px-5 py-3 text-xs">
                              <div className="text-slate-800">{p.payment_method}</div>
                              <div className="font-mono text-[11px] text-slate-500">{p.transaction_ref}</div>
                            </td>
                            <td className="px-5 py-3 font-mono font-semibold text-right tabular-nums">{formatINR(p.amount)}</td>
                            <td className="px-5 py-3 text-xs font-semibold">
                              <span
                                className={
                                  p.payment_status === 'PAID'
                                    ? 'text-emerald-700'
                                    : p.payment_status === 'PENDING_VERIFICATION'
                                    ? 'text-amber-700'
                                    : p.payment_status === 'REFUNDED'
                                    ? 'text-slate-600'
                                    : 'text-red-700'
                                }
                              >
                                {p.payment_status}
                              </span>
                              {p.receipt_number && (
                                <div className="font-mono text-[11px] text-slate-400">{p.receipt_number}</div>
                              )}
                            </td>
                            <td className="px-5 py-3 text-right whitespace-nowrap space-x-2">
                              <button
                                type="button"
                                onClick={() => setSelectedPaymentDetail(p)}
                                className="text-xs font-semibold text-slate-700 hover:underline cursor-pointer"
                              >
                                Details
                              </button>
                              {p.payment_status === 'PENDING_VERIFICATION' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleVerifyPayment(p.id, 'APPROVE')}
                                    className="px-2.5 py-1 bg-emerald-700 text-white text-xs font-semibold rounded cursor-pointer"
                                  >
                                    Verify
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleVerifyPayment(p.id, 'REJECT')}
                                    className="px-2.5 py-1 bg-red-700 text-white text-xs font-semibold rounded cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {p.payment_status === 'PAID' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRefundTarget(p);
                                    setRefundAmountInput(String(p.amount));
                                    setRefundReasonInput('');
                                  }}
                                  className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                                >
                                  Refund
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section 2: Membership Plan Management (Create, Edit, Activate/Deactivate) */}
              <div className="grid lg:grid-cols-12 gap-6">
                <form onSubmit={handleSavePlan} className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <h3 className="text-base font-semibold text-slate-900">
                      {editingPlanId !== null ? 'Edit Membership Plan' : 'Create Membership Plan'}
                    </h3>
                    {editingPlanId !== null && (
                      <button
                        type="button"
                        onClick={resetPlanForm}
                        className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Membership Duration *</label>
                    <div className="grid grid-cols-2 gap-2">
                      {PLAN_DURATION_OPTIONS.map((opt) => {
                        const active = planDurationType === opt.type;
                        return (
                          <button
                            key={opt.type}
                            type="button"
                            onClick={() => selectPlanDurationOption(opt.type)}
                            className={`px-3 py-2 rounded-lg border-2 text-left text-xs font-semibold cursor-pointer ${
                              active ? 'border-amber-600 bg-amber-50 text-slate-900' : 'border-slate-200 text-slate-700 hover:border-slate-300'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-1">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Plan Name *</label>
                      <input
                        type="text"
                        required
                        value={planName}
                        onChange={(e) => setPlanName(e.target.value)}
                        placeholder="e.g. Quarterly Plan"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Duration (Days) *</label>
                      <input
                        type="number"
                        required
                        min={1}
                        value={planDays}
                        onChange={(e) => setPlanDays(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Membership Fee (₹) *</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        min={1}
                        value={planPrice}
                        onChange={(e) => setPlanPrice(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Plan Description</label>
                    <input
                      type="text"
                      value={planDesc}
                      onChange={(e) => setPlanDesc(e.target.value)}
                      placeholder="Short summary for Member payment screen"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Plan Benefits (one per line)</label>
                    <textarea
                      rows={3}
                      value={planBenefits}
                      onChange={(e) => setPlanBenefits(e.target.value)}
                      placeholder="Full gym floor access&#10;Locker room access"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Plan Start Date</label>
                      <input
                        type="date"
                        value={planStartDate}
                        onChange={(e) => setPlanStartDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Expiry Calculation Rule</label>
                      <input
                        type="text"
                        value={planExpiryRule}
                        onChange={(e) => setPlanExpiryRule(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setPlanActive((v) => !v)}
                      className={`px-3 py-2 rounded-lg border-2 text-xs font-semibold cursor-pointer ${
                        planActive ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-slate-300 text-slate-600'
                      }`}
                    >
                      Plan Status: {planActive ? 'Active' : 'Inactive'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlanFreeze((v) => !v)}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                        planFreeze ? 'border-amber-600 bg-amber-50' : 'border-slate-300'
                      }`}
                    >
                      Freeze Allowed: {planFreeze ? 'Yes' : 'No'}
                    </button>
                    {planFreeze && (
                      <input
                        type="number"
                        min={0}
                        value={planMaxFreeze}
                        onChange={(e) => setPlanMaxFreeze(e.target.value)}
                        placeholder="Max freeze days"
                        className="w-28 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    {editingPlanId !== null ? 'Save Plan Changes' : 'Create Membership Plan'}
                  </button>
                </form>

                <div className="lg:col-span-6 space-y-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h3 className="text-base font-semibold text-slate-900">
                      Configured Membership Plans ({payData.plans.length})
                    </h3>
                    <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                      {payData.plans.map((pl) => {
                        const durLabel = PLAN_DURATION_OPTIONS.find((o) => o.type === pl.duration_type)?.label ?? `${pl.duration_days} Days`;
                        return (
                          <div
                            key={pl.id}
                            className={`p-4 rounded-xl border ${pl.is_active ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50 opacity-75'}`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="text-xs font-semibold text-amber-700">{durLabel}</div>
                                <div className="font-semibold text-slate-900">{pl.name}</div>
                                <div className="font-mono text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                                  {formatINR(pl.price)}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => startEditingPlan(pl)}
                                  className="px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => togglePlanStatus(pl)}
                                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                                    pl.is_active
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {pl.is_active ? 'Active' : 'Inactive'}
                                </button>
                              </div>
                            </div>
                            <div className="mt-2 text-xs text-slate-600">{pl.description}</div>
                            <div className="mt-2 text-[11px] font-mono text-slate-500">
                              Start: {pl.effective_start_date || 'Immediate'} · Expiry: {pl.expiry_rule}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h3 className="text-base font-semibold text-slate-900">Payment Methods &amp; Activation Rules</h3>
                    <div className="space-y-2.5">
                      {payData.paymentMethods.map((pm) => (
                        <div key={pm.id} className="p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-3 text-xs">
                          <div>
                            <div className="font-semibold text-slate-900">{pm.name}</div>
                            <div className="text-slate-500">
                              {pm.requires_verification ? 'Requires Admin Verification' : 'Instant Provider Confirmation'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/payment-methods/${pm.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ isActive: !pm.is_active }),
                              });
                              await loadPayments();
                            }}
                            className={`px-3 py-1.5 rounded font-semibold cursor-pointer ${
                              pm.is_active ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {pm.is_active ? 'Enabled' : 'Disabled'}
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">Auto-Activate on Verified Digital Payment</span>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = payData.settings.auto_activate_verified_payment === 'true' ? 'false' : 'true';
                          await apiFetch('/api/admin/settings', {
                            method: 'PATCH',
                            body: JSON.stringify({ auto_activate_verified_payment: next }),
                          });
                          await loadPayments();
                        }}
                        className="px-3 py-1.5 rounded border border-slate-300 font-semibold cursor-pointer"
                      >
                        {payData.settings.auto_activate_verified_payment === 'true' ? 'Enabled' : 'Manual Admin Only'}
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleSaveWeightWindows} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">Daily Weight Submission Windows (4 Entries)</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Configure separate submission windows for Morning IN/OUT and Evening IN/OUT enforced on Member weight entries.
                      </p>
                    </div>
                    <div className="space-y-3 text-xs">
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                        <div className="font-semibold text-slate-900">1A. Morning IN – Pre-Workout</div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block font-medium text-slate-600 mb-1">Start (HH:MM)</label>
                            <input
                              type="time"
                              required
                              value={morningInStart}
                              onChange={(e) => setMorningInStart(e.target.value)}
                              className="w-full px-3 py-2 font-mono border border-slate-300 bg-white rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-slate-600 mb-1">End (HH:MM)</label>
                            <input
                              type="time"
                              required
                              value={morningInEnd}
                              onChange={(e) => setMorningInEnd(e.target.value)}
                              className="w-full px-3 py-2 font-mono border border-slate-300 bg-white rounded-lg"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                        <div className="font-semibold text-slate-900">1B. Morning OUT – Post-Workout</div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block font-medium text-slate-600 mb-1">Start (HH:MM)</label>
                            <input
                              type="time"
                              required
                              value={morningOutStart}
                              onChange={(e) => setMorningOutStart(e.target.value)}
                              className="w-full px-3 py-2 font-mono border border-slate-300 bg-white rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-slate-600 mb-1">End (HH:MM)</label>
                            <input
                              type="time"
                              required
                              value={morningOutEnd}
                              onChange={(e) => setMorningOutEnd(e.target.value)}
                              className="w-full px-3 py-2 font-mono border border-slate-300 bg-white rounded-lg"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                        <div className="font-semibold text-slate-900">2A. Evening IN – Pre-Workout</div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block font-medium text-slate-600 mb-1">Start (HH:MM)</label>
                            <input
                              type="time"
                              required
                              value={eveningInStart}
                              onChange={(e) => setEveningInStart(e.target.value)}
                              className="w-full px-3 py-2 font-mono border border-slate-300 bg-white rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-slate-600 mb-1">End (HH:MM)</label>
                            <input
                              type="time"
                              required
                              value={eveningInEnd}
                              onChange={(e) => setEveningInEnd(e.target.value)}
                              className="w-full px-3 py-2 font-mono border border-slate-300 bg-white rounded-lg"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                        <div className="font-semibold text-slate-900">2B. Evening OUT – Post-Workout</div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block font-medium text-slate-600 mb-1">Start (HH:MM)</label>
                            <input
                              type="time"
                              required
                              value={eveningOutStart}
                              onChange={(e) => setEveningOutStart(e.target.value)}
                              className="w-full px-3 py-2 font-mono border border-slate-300 bg-white rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-slate-600 mb-1">End (HH:MM)</label>
                            <input
                              type="time"
                              required
                              value={eveningOutEnd}
                              onChange={(e) => setEveningOutEnd(e.target.value)}
                              className="w-full px-3 py-2 font-mono border border-slate-300 bg-white rounded-lg"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="text-xs">
                      <label className="block font-semibold text-slate-700 mb-1">Gym Timezone Offset (Minutes from UTC)</label>
                      <input
                        type="number"
                        required
                        min={-720}
                        max={840}
                        value={tzOffsetMinutes}
                        onChange={(e) => setTzOffsetMinutes(e.target.value)}
                        className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                      />
                      <p className="text-[11px] text-slate-500 mt-1">Default 330 = IST (+05:30). 0 = UTC.</p>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Save Weight Window Rules
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}

          {tab === 'approvals' && approvals && (
            <div className="space-y-4">
              <div className="inline-flex flex-wrap gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                {(
                  [
                    { key: 'leaves', label: `Staff Leaves (${approvals.leaves.length})` },
                    { key: 'permissions', label: `Staff Permissions (${approvals.permissions.length})` },
                    { key: 'freezes', label: `Member Freezes (${approvals.freezes.length})` },
                    { key: 'extensions', label: `Member Extensions (${approvals.extensions.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setApprovalSub(t.key)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                      approvalSub === t.key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {approvals[approvalSub].length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">No requests in this queue.</div>
                ) : (
                  approvals[approvalSub].map((item) => {
                    const id = Number(item.id);
                    const status = String(item.status);
                    const endpoint =
                      approvalSub === 'leaves'
                        ? 'leave-requests'
                        : approvalSub === 'permissions'
                        ? 'permission-requests'
                        : approvalSub === 'freezes'
                        ? 'freeze-requests'
                        : 'extension-requests';
                    return (
                      <div key={id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1 text-sm">
                          <div className="font-semibold text-slate-900">
                            {String(item.staff_name || item.full_name)} (
                            <span className="font-mono text-xs">{String(item.staff_code || item.member_code)}</span>)
                          </div>
                          <div className="text-xs font-mono text-slate-600">
                            {approvalSub === 'leaves' && `${item.start_date} → ${item.end_date} (${item.total_days} days)`}
                            {approvalSub === 'permissions' && `${item.request_date} · ${item.from_time}–${item.to_time}`}
                            {approvalSub === 'freezes' && `${item.plan_name} · ${item.start_date} → ${item.end_date}`}
                            {approvalSub === 'extensions' && `${item.plan_name} · +${item.requested_days} days (target ${item.new_requested_expiry})`}
                          </div>
                          <div className="text-xs text-slate-700">Reason: {String(item.reason)}</div>
                        </div>

                        {status === 'PENDING' ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleReview(endpoint, id, 'APPROVED')}
                              className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleReview(endpoint, id, 'REJECTED')}
                              className="px-3.5 py-2 bg-red-700 hover:bg-red-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs font-bold text-slate-700">{status}</span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === 'notifications' && notifData && (
            <div className="grid lg:grid-cols-12 gap-6">
              <form onSubmit={handleSendNotification} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-slate-900">Dispatch Targeted Notification</h2>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Target Audience *</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { key: 'MEMBERS', label: 'Members Only' },
                        { key: 'STAFF', label: 'Staff Only' },
                        { key: 'EVERYONE', label: 'Everyone' },
                        { key: 'INDIVIDUAL', label: 'Individual User' },
                      ] as const
                    ).map((a) => {
                      const active = nAudience === a.key;
                      return (
                        <button
                          key={a.key}
                          type="button"
                          onClick={() => setNAudience(a.key)}
                          className={`px-3 py-2.5 rounded-lg border-2 text-xs font-semibold flex items-center justify-between cursor-pointer ${
                            active ? 'border-amber-600 bg-amber-50 text-slate-900' : 'border-slate-200 text-slate-700'
                          }`}
                        >
                          <span>{a.label}</span>
                          {active && <Check className="w-3.5 h-3.5 text-amber-600" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {nAudience === 'INDIVIDUAL' && (
                  <div className="space-y-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="grid grid-cols-2 gap-2">
                      {(['MEMBER', 'STAFF'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => {
                            setNIndRole(r);
                            setNIndId(0);
                          }}
                          className={`py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                            nIndRole === r ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {r === 'MEMBER' ? 'Select Member' : 'Select Staff'}
                        </button>
                      ))}
                    </div>
                    <select
                      required
                      value={nIndId}
                      onChange={(e) => setNIndId(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value={0}>Choose recipient by Name / ID...</option>
                      {(nIndRole === 'MEMBER' ? notifData.members : notifData.staff).map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.code} — {u.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notification Category</label>
                  <select
                    value={nCategory}
                    onChange={(e) => setNCategory(e.target.value as typeof nCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="GENERAL">Gym Announcement / General</option>
                    <option value="MEMBERSHIP">Membership Expiry Reminder</option>
                    <option value="PAYMENTS">Payment Reminder</option>
                    <option value="MORNING_WEIGHT">Morning Weight Reminder</option>
                    <option value="EVENING_WEIGHT">Evening Weight Reminder</option>
                    <option value="ATTENDANCE">Attendance Notice</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notification Title *</label>
                  <input
                    type="text"
                    required
                    value={nTitle}
                    onChange={(e) => setNTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Message *</label>
                  <textarea
                    rows={3}
                    required
                    value={nMessage}
                    onChange={(e) => setNMessage(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  Send Notification
                </button>
              </form>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 font-semibold text-slate-900">
                  Dispatched Notification History
                </div>
                <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                  {notifData.notifications.map((n) => (
                    <div key={n.id} className="p-4 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-slate-900">{n.title}</span>
                        <span className="font-mono text-slate-500">
                          {n.category || 'GENERAL'} · {n.delivery_status} · {n.read_count} read
                        </span>
                      </div>
                      <p className="text-slate-700 text-sm">{n.message}</p>
                      <div className="text-slate-500">
                        Target: {n.recipient_label} · {formatDateTime(n.created_at)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'reports' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-slate-900">Gym Reports &amp; Export</h2>
                  <button
                    type="button"
                    disabled={reportRows.length === 0}
                    onClick={() => downloadCsv(`hive_fitness_${reportType}.csv`, reportRows)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 disabled:opacity-40 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV ({reportRows.length} rows)
                  </button>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <select
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="member_registrations">Member Registrations</option>
                    <option value="staff_attendance">Staff Attendance</option>
                    <option value="member_attendance">Member Attendance</option>
                    <option value="membership_payments">Membership Payments</option>
                    <option value="revenue">Revenue</option>
                    <option value="membership_renewals">Membership Renewals</option>
                    <option value="expired_memberships">Expired Memberships</option>
                    <option value="freeze_requests">Membership Freeze Requests</option>
                    <option value="extension_requests">Membership Extension Requests</option>
                    <option value="leave_requests">Leave Requests</option>
                    <option value="permission_requests">Permission Requests</option>
                    <option value="daily_weight_progress">Daily Weight Progress</option>
                    <option value="activity_logs">User Activity Logs</option>
                  </select>
                  <input
                    type="date"
                    value={reportFrom}
                    onChange={(e) => setReportFrom(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="date"
                    value={reportTo}
                    onChange={(e) => setReportTo(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  {reportRows.length === 0 ? (
                    <div className="p-6 text-center text-sm text-slate-500">No records match the selected report and date range.</div>
                  ) : (
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr>
                          {Object.keys(reportRows[0]).map((col) => (
                            <th key={col} className="text-left px-4 py-2.5 font-semibold text-slate-600 capitalize">
                              {col.replace(/_/g, ' ')}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {reportRows.map((row, idx) => (
                          <tr key={idx}>
                            {Object.values(row).map((val, cIdx) => (
                              <td key={cIdx} className="px-4 py-2 font-mono text-slate-800 whitespace-nowrap">
                                {val === null || val === undefined ? '—' : String(val)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Immutable Admin Activity Log */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">Immutable Admin Activity Logs</h2>
                    <p className="text-xs text-slate-500">All Member, Staff, Admin, and System actions recorded chronologically.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={logRoleFilter}
                      onChange={(e) => setLogRoleFilter(e.target.value)}
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">All Roles</option>
                      <option value="MEMBER">MEMBER</option>
                      <option value="STAFF">STAFF</option>
                      <option value="ADMIN">ADMIN</option>
                      <option value="SYSTEM">SYSTEM</option>
                    </select>
                    <input
                      type="text"
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Filter action or ID..."
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-96">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-4 py-2.5 font-semibold">Time</th>
                        <th className="text-left px-4 py-2.5 font-semibold">User &amp; Role</th>
                        <th className="text-left px-4 py-2.5 font-semibold">Action Performed</th>
                        <th className="text-left px-4 py-2.5 font-semibold">Previous → Updated</th>
                        <th className="text-left px-4 py-2.5 font-semibold">Record ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {logs.map((l) => (
                        <tr key={l.id}>
                          <td className="px-4 py-2 font-mono text-slate-500 whitespace-nowrap">{formatDateTime(l.created_at)}</td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <span className="font-semibold text-slate-900">{l.user_name}</span>{' '}
                            <span className="font-mono text-slate-500">({l.user_id_code} · {l.user_role})</span>
                          </td>
                          <td className="px-4 py-2 text-slate-800">{l.action_performed}</td>
                          <td className="px-4 py-2 font-mono text-slate-600">
                            {l.previous_value ? `${l.previous_value} → ` : ''}
                            {l.updated_value || '—'}
                          </td>
                          <td className="px-4 py-2 font-mono text-amber-800">{l.related_record_id || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Staff Password Reset Modal */}
      {resetStaffId !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleResetStaffPassword} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">Reset Staff Password</h3>
              <button type="button" onClick={() => setResetStaffId(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <input
              type="text"
              required
              minLength={8}
              value={resetStaffPass}
              onChange={(e) => setResetStaffPass(e.target.value)}
              placeholder="Enter new password (min 8 chars)"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
            <button type="submit" disabled={busy} className="w-full py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg cursor-pointer">
              Confirm Password Reset
            </button>
          </form>
        </div>
      )}

      {/* Audited Staff Attendance Correction Modal */}
      {correctAttId !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleCorrectAttendance} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">Audited Staff Attendance Correction</h3>
              <button type="button" onClick={() => setCorrectAttId(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">In Time (ISO)</label>
              <input
                type="text"
                required
                value={correctInTime}
                onChange={(e) => setCorrectInTime(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Out Time (ISO, optional)</label>
              <input
                type="text"
                value={correctOutTime}
                onChange={(e) => setCorrectOutTime(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mandatory Audit Reason *</label>
              <input
                type="text"
                required
                minLength={4}
                value={correctReason}
                onChange={(e) => setCorrectReason(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <button type="submit" disabled={busy} className="w-full py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg cursor-pointer">
              Save Audited Correction
            </button>
          </form>
        </div>
      )}

      {/* Full Authorized Member Detail Modal (Medical + Payments + Attendance + Read-Only Weight) */}
      {memberDetail && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="font-mono text-xs font-semibold text-amber-700">
                  {memberDetail.member.client_id || memberDetail.member.member_code}
                </div>
                <h3 className="text-xl font-bold text-slate-900">{memberDetail.member.full_name}</h3>
                <div className="text-xs text-slate-500">
                  {memberDetail.member.email} · {memberDetail.member.mobile} · DOB {memberDetail.member.dob}
                </div>
              </div>
              <button type="button" onClick={() => setMemberDetail(null)} className="p-2 hover:bg-slate-100 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-lg border border-slate-200 space-y-1">
                <div className="font-semibold text-slate-900">Personal &amp; Terms Record</div>
                <div>Address: {memberDetail.member.address}</div>
                <div>Gender: {memberDetail.member.gender}</div>
                <div>
                  Terms Accepted:{' '}
                  {memberDetail.termsAcceptance ? `${formatDateTime(memberDetail.termsAcceptance.accepted_at)} (v${memberDetail.termsAcceptance.terms_version})` : 'Pending'}
                </div>
              </div>
              <div className="p-4 rounded-lg border border-slate-200 space-y-1">
                <div className="font-semibold text-slate-900">Biometrics (Starting &amp; Current Weight)</div>
                <div>Height: {memberDetail.medicalDetails?.height_cm ?? '—'} cm</div>
                <div className="font-mono">Starting Weight: {memberDetail.medicalDetails?.starting_weight_kg.toFixed(3) ?? '—'} kg</div>
                <div className="font-mono">Current Weight: {memberDetail.medicalDetails?.current_weight_kg.toFixed(3) ?? '—'} kg</div>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-slate-900">Authorized Medical Questionnaire Review</h4>
              {!memberDetail.questionnaire ? (
                <div className="text-xs text-slate-500">Member has not completed the medical questionnaire yet.</div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                  {MEDICAL_QUESTIONS.map((q) => {
                    const ans = memberDetail.questionnaire![`${q.key}_ans`];
                    const det = memberDetail.questionnaire![`${q.key}_details`];
                    return (
                      <div key={q.key} className="p-3 rounded border border-slate-200 bg-slate-50">
                        <div className="font-medium text-slate-900">
                          {q.number}. {q.question}
                        </div>
                        <div className="mt-1 font-mono font-semibold text-amber-800">{ans}</div>
                        {det && <div className="mt-1 text-slate-600">{det}</div>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900">Member Daily Weight Progress (Read-Only)</h4>
                <span className="text-xs text-slate-500">Protected: Only the Member can submit weight entries</span>
              </div>
              <WeightProgressChart
                history={memberDetail.weightHistory}
                startingWeight={memberDetail.medicalDetails?.starting_weight_kg}
              />
              {memberDetail.weightHistory.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden max-h-56 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold">Day</th>
                        <th className="text-left px-3 py-2 font-semibold">Date</th>
                        <th className="text-left px-3 py-2 font-semibold">Entry Type</th>
                        <th className="text-left px-3 py-2 font-semibold">Recorded</th>
                        <th className="text-right px-3 py-2 font-semibold">Weight</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[...memberDetail.weightHistory].reverse().map((wh) => (
                        <tr key={wh.id}>
                          <td className="px-3 py-2 font-mono font-semibold">Day {wh.day_number}</td>
                          <td className="px-3 py-2 font-mono text-slate-500 tabular-nums">{wh.entry_date}</td>
                          <td className="px-3 py-2 font-medium text-slate-800">{formatWeightSessionLabel(wh.session_type)}</td>
                          <td className="px-3 py-2 font-mono text-slate-500 tabular-nums">{formatDateTime(wh.recorded_at)}</td>
                          <td className="px-3 py-2 font-mono text-right font-semibold tabular-nums">{wh.weight_kg.toFixed(3)} kg</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <h4 className="text-sm font-semibold text-slate-900">
                Member Reviews &amp; Gym Feedback (Private to Member &amp; Admin)
              </h4>
              {!memberDetail.reviews || memberDetail.reviews.length === 0 ? (
                <div className="text-xs text-slate-500">No reviews submitted by this member yet.</div>
              ) : (
                <div className="space-y-2">
                  {memberDetail.reviews.map((rev) => (
                    <div key={rev.id} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-900">{rev.review_date}</span>
                        <span className="font-mono text-amber-800">
                          Overall {rev.overall_rating}/5 · Cleanliness {rev.cleanliness_rating}/5 · Trainer {rev.trainer_rating}/5 · Equipment {rev.equipment_rating}/5
                        </span>
                      </div>
                      <p className="text-slate-700 text-sm">
                        {rev.written_review || rev.overall_feedback || 'No written comment'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Individual Member Payment Detail Modal */}
      {selectedPaymentDetail && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <div className="font-mono text-xs font-semibold text-amber-700">
                  {selectedPaymentDetail.client_id || selectedPaymentDetail.member_code}
                </div>
                <h3 className="text-lg font-bold text-slate-900">{selectedPaymentDetail.full_name} — Payment Details</h3>
              </div>
              <button type="button" onClick={() => setSelectedPaymentDetail(null)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Contact</span>
                <span>{selectedPaymentDetail.member_email} · {selectedPaymentDetail.member_mobile}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Plan &amp; Duration</span>
                <span className="font-semibold">
                  {selectedPaymentDetail.plan_name} ({selectedPaymentDetail.duration_type} · {selectedPaymentDetail.duration_days}d)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Membership Validity</span>
                <span className="font-mono tabular-nums">
                  {selectedPaymentDetail.membership_start_date} → {selectedPaymentDetail.membership_expiry_date} ({selectedPaymentDetail.membership_status})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Method</span>
                <span>{selectedPaymentDetail.payment_method}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Transaction Ref</span>
                <span className="font-mono">{selectedPaymentDetail.transaction_ref}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Date</span>
                <span className="font-mono tabular-nums">{formatDateTime(selectedPaymentDetail.payment_date)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt Number</span>
                <span className="font-mono">{selectedPaymentDetail.receipt_number || 'Pending'}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
                <span>Amount</span>
                <span className="font-mono tabular-nums">{formatINR(selectedPaymentDetail.amount)}</span>
              </div>
              {selectedPaymentDetail.payment_status === 'REFUNDED' && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="font-semibold text-red-700">Refund Recorded: {formatINR(selectedPaymentDetail.refund_amount)}</div>
                  <div className="text-slate-600">Reason: {selectedPaymentDetail.refund_reason}</div>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              {selectedPaymentDetail.payment_status === 'PAID' && (
                <button
                  type="button"
                  onClick={() => {
                    setRefundTarget(selectedPaymentDetail);
                    setRefundAmountInput(String(selectedPaymentDetail.amount));
                    setRefundReasonInput('');
                  }}
                  className="px-3.5 py-2 bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Record Refund
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedPaymentDetail(null)}
                className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Record Refund Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleRefundSubmit} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">Record Refund — {refundTarget.member_code}</h3>
              <button type="button" onClick={() => setRefundTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Refund Amount (₹, max {formatINR(refundTarget.amount)})</label>
              <input
                type="number"
                step="0.01"
                min={1}
                max={refundTarget.amount}
                required
                value={refundAmountInput}
                onChange={(e) => setRefundAmountInput(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mandatory Refund Reason *</label>
              <input
                type="text"
                required
                minLength={4}
                value={refundReasonInput}
                onChange={(e) => setRefundReasonInput(e.target.value)}
                placeholder="Reason for refund"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-red-700 hover:bg-red-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Confirm Refund &amp; Expire Membership
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
