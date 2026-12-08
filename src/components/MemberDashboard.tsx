import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Lock,
  LogIn,
  LogOut,
  Moon,
  Ruler,
  Scale,
  Snowflake,
  Sun,
  X,
} from 'lucide-react';
import { apiFetch, formatDateTime, formatINR, formatTimeOnly } from '../lib/api';
import { WeightProgressChart, type WeightPoint } from './Charts';
import {
  getInitials,
  MemberHeaderAndDrawer,
  type MemberNotificationItem,
  type MemberScreen,
} from './member/MemberHeaderAndDrawer';
import { MemberPaymentsTab } from './member/MemberPaymentsTab';
import { MemberReviewsTab } from './member/MemberReviewsTab';
import { MemberMedicalPage, MemberProfilePage, MemberSettingsPage } from './member/MemberProfileSettings';
import {
  formatWeightSessionLabel,
  MEDICAL_QUESTIONS,
  PLAN_DURATION_OPTIONS,
  type AuthUser,
  type MedicalAnswer,
  type MemberReview,
  type MembershipPlan,
  type PaymentMethodConfig,
  type WeightSessionType,
} from '../types/gym';

interface MemberDashboardData {
  serverDate: string;
  serverTime: string;
  member: {
    id: number;
    member_code: string;
    client_id: string | null;
    full_name: string;
    dob: string;
    gender: string;
    mobile: string;
    email: string;
    address: string;
    profile_photo: string;
    preferences: Record<string, boolean>;
    account_status: string;
    created_at: string;
  };
  questionnaire: Record<string, string> | null;
  medicalDetails: {
    height_cm: number;
    starting_weight_kg: number;
    current_weight_kg: number;
    updated_at: string;
  } | null;
  termsAcceptance: {
    accepted_at: string;
    terms_version: string;
    privacy_version: string;
    rules_version: string;
  } | null;
  currentMembership: {
    id: number;
    plan_id: number;
    plan_name: string;
    start_date: string;
    expiry_date: string;
    duration_days?: number;
    price?: number;
    status: 'PENDING_PAYMENT' | 'ACTIVE' | 'EXPIRED' | 'FROZEN';
    freeze_until: string | null;
    freeze_allowed: number;
    max_freeze_days: number;
  } | null;
  renewalReminder: { show: boolean; daysRemaining: number; message: string } | null;
  payments: Array<{
    id: number;
    plan_name: string;
    amount: number;
    payment_method: string;
    payment_status: string;
    transaction_ref: string;
    payment_date: string;
    is_renewal: number;
    receipt_number: string | null;
    receipt_details_json: string | null;
  }>;
  freezeRequests: Array<{
    id: number;
    start_date: string;
    end_date: string;
    reason: string;
    status: string;
    admin_note: string;
    created_at: string;
  }>;
  extensionRequests: Array<{
    id: number;
    requested_days: number;
    new_requested_expiry: string;
    reason: string;
    status: string;
    admin_note: string;
    created_at: string;
  }>;
  attendance: Array<{
    id: number;
    attendance_date: string;
    in_time: string;
    out_time: string | null;
    status: string;
  }>;
  activeCheckIn: { id: number; in_time: string; attendance_date: string } | null;
  weightHistory: WeightPoint[];
  weightWindows: {
    timezoneOffsetMinutes: number;
    currentGymTimeHHMM: string;
    morningIn: WeightSlotWindow;
    morningOut: WeightSlotWindow;
    eveningIn: WeightSlotWindow;
    eveningOut: WeightSlotWindow;
  };
  todayWeightSessions: {
    morningIn: WeightPoint | null;
    morningOut: WeightPoint | null;
    eveningIn: WeightPoint | null;
    eveningOut: WeightPoint | null;
  };
  reviews: MemberReview[];
  weightCorrectionRequests: Array<{
    id: number;
    weight_entry_id: number;
    requested_weight_kg: number;
    reason: string;
    status: string;
    created_at: string;
  }>;
  plans: MembershipPlan[];
  paymentMethods: PaymentMethodConfig[];
  notifications: MemberNotificationItem[];
  gymHours: { open: string; close: string };
}

interface WeightSlotWindow {
  start: string;
  end: string;
  windowOpen: boolean;
  status: 'PENDING' | 'COMPLETED' | 'MISSED';
}

function daysBetweenUTC(fromDate: string, toDate: string): number {
  const a = new Date(fromDate + 'T00:00:00Z').getTime();
  const b = new Date(toDate + 'T00:00:00Z').getTime();
  return Math.round((b - a) / 86400000);
}

function bmiCategory(bmi: number): string {
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Normal';
  if (bmi < 30) return 'Overweight';
  return 'Obese';
}

export function MemberDashboard({
  user,
  onLogout,
  onSessionRefresh,
}: {
  user: AuthUser;
  onLogout: () => void;
  onSessionRefresh?: () => Promise<void>;
}) {
  const [screen, setScreen] = useState<MemberScreen>('home');
  const [data, setData] = useState<MemberDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // One-time per-login welcome banner
  const welcomeKey = `hive_welcome_seen_${user.id}`;
  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    try {
      return !sessionStorage.getItem(welcomeKey);
    } catch {
      return true;
    }
  });

  // In-dashboard plan selection & checkout for members with No Active Plan
  const [homePlanId, setHomePlanId] = useState<number>(0);
  const [homeMethodId, setHomeMethodId] = useState<number>(0);
  const [homeTxRef, setHomeTxRef] = useState('');
  const [homeConfirmed, setHomeConfirmed] = useState(false);

  // Four independent daily weight inputs & history filter
  const [morningInInput, setMorningInInput] = useState('');
  const [morningOutInput, setMorningOutInput] = useState('');
  const [eveningInInput, setEveningInInput] = useState('');
  const [eveningOutInput, setEveningOutInput] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'ALL' | WeightSessionType>('ALL');

  // Attendance history & membership freeze/extension disclosures
  const [showAttendanceHistory, setShowAttendanceHistory] = useState(false);
  const [showMembershipTools, setShowMembershipTools] = useState(false);
  const [freezeStart, setFreezeStart] = useState('');
  const [freezeEnd, setFreezeEnd] = useState('');
  const [freezeReason, setFreezeReason] = useState('');
  const [extDays, setExtDays] = useState('7');
  const [extReason, setExtReason] = useState('');

  // Audited weight correction modal
  const [corrEntry, setCorrEntry] = useState<WeightPoint | null>(null);
  const [corrWeight, setCorrWeight] = useState('');
  const [corrReason, setCorrReason] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch<MemberDashboardData>('/api/member/dashboard');
      setData(res);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load dashboard' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Mark welcome seen once member navigates away from home or dismisses
  function handleNavigate(next: MemberScreen) {
    if (showWelcome) {
      try {
        sessionStorage.setItem(welcomeKey, '1');
      } catch {
        // ignore
      }
      setShowWelcome(false);
    }
    setScreen(next);
    setFeedback(null);
  }

  function dismissWelcome() {
    try {
      sessionStorage.setItem(welcomeKey, '1');
    } catch {
      // ignore
    }
    setShowWelcome(false);
  }

  // Remaining days & duration progress computed strictly from serverDate + actual membership dates
  const membershipStats = useMemo(() => {
    const cm = data?.currentMembership;
    if (!cm || !data?.serverDate) {
      return { totalDays: 0, remainingDays: null as number | null, progressPct: 0 };
    }
    const totalDays = cm.duration_days || Math.max(1, daysBetweenUTC(cm.start_date, cm.expiry_date) + 1);
    const remainingDays = daysBetweenUTC(data.serverDate, cm.expiry_date);
    const elapsedDays = Math.max(0, Math.min(totalDays, daysBetweenUTC(cm.start_date, data.serverDate) + 1));
    const progressPct = cm.status === 'EXPIRED' ? 100 : Math.min(100, Math.max(4, Math.round((elapsedDays / totalDays) * 100)));
    return { totalDays, remainingDays, progressPct };
  }, [data]);

  // Combined notification center feed (real DB alerts + live actionable reminders)
  const allNotifications = useMemo<MemberNotificationItem[]>(() => {
    if (!data) return [];
    const list: MemberNotificationItem[] = [...data.notifications];
    if (data.renewalReminder?.show) {
      list.unshift({
        id: -101,
        title: 'Membership Expiry Reminder',
        message: data.renewalReminder.message,
        category: 'MEMBERSHIP',
        created_at: data.serverTime,
        is_read: 0,
        isSystem: true,
      });
    }
    const slotRemDefs: Array<{
      id: number;
      title: string;
      slot: WeightSlotWindow;
      category: 'MORNING_WEIGHT' | 'EVENING_WEIGHT';
    }> = [
      {
        id: -102,
        title: 'Morning IN Weight Window Open',
        slot: data.weightWindows.morningIn,
        category: 'MORNING_WEIGHT',
      },
      {
        id: -103,
        title: 'Morning OUT Weight Window Open',
        slot: data.weightWindows.morningOut,
        category: 'MORNING_WEIGHT',
      },
      {
        id: -105,
        title: 'Evening IN Weight Window Open',
        slot: data.weightWindows.eveningIn,
        category: 'EVENING_WEIGHT',
      },
      {
        id: -106,
        title: 'Evening OUT Weight Window Open',
        slot: data.weightWindows.eveningOut,
        category: 'EVENING_WEIGHT',
      },
    ];
    for (const rem of slotRemDefs) {
      if (rem.slot.status === 'PENDING' && rem.slot.windowOpen) {
        list.unshift({
          id: rem.id,
          title: rem.title,
          message: `Submission window open until ${rem.slot.end}. Submit on Home.`,
          category: rem.category,
          created_at: data.serverTime,
          is_read: 0,
          isSystem: true,
        });
      }
    }
    const hasPendingPay = data.payments.some((p) => p.payment_status === 'PENDING_VERIFICATION');
    if (hasPendingPay) {
      list.unshift({
        id: -104,
        title: 'Payment Verification Pending',
        message: 'Your recent payment submission is awaiting Admin verification.',
        category: 'PAYMENTS',
        created_at: data.serverTime,
        is_read: 0,
        isSystem: true,
      });
    }
    return list;
  }, [data]);

  async function handleCheckIn() {
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/member/attendance/check-in', { method: 'POST' });
      setFeedback({ type: 'ok', text: 'Checked in successfully using server time.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Check-in failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckOut() {
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/member/attendance/check-out', { method: 'POST' });
      setFeedback({ type: 'ok', text: 'Checked out successfully. Session closed.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Check-out failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleSessionWeightSubmit(e: FormEvent, sessionType: WeightSessionType) {
    e.preventDefault();
    const rawMap: Record<WeightSessionType, string> = {
      MORNING_IN: morningInInput,
      MORNING_OUT: morningOutInput,
      EVENING_IN: eveningInInput,
      EVENING_OUT: eveningOutInput,
    };
    const raw = rawMap[sessionType];
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/member/weight', {
        method: 'POST',
        body: JSON.stringify({ weightKg: Number(raw), sessionType }),
      });
      if (sessionType === 'MORNING_IN') setMorningInInput('');
      else if (sessionType === 'MORNING_OUT') setMorningOutInput('');
      else if (sessionType === 'EVENING_IN') setEveningInInput('');
      else setEveningOutInput('');

      setFeedback({
        type: 'ok',
        text: `${formatWeightSessionLabel(sessionType)} recorded (append-only).`,
      });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Weight submission failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleCorrectionSubmit(e: FormEvent) {
    e.preventDefault();
    if (!corrEntry) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/member/weight-correction-request', {
        method: 'POST',
        body: JSON.stringify({
          weightEntryId: corrEntry.id,
          requestedWeightKg: Number(corrWeight),
          reason: corrReason,
        }),
      });
      setCorrEntry(null);
      setCorrWeight('');
      setCorrReason('');
      setFeedback({ type: 'ok', text: 'Audited weight correction request submitted.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Request failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleFreezeRequest(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/member/freeze-request', {
        method: 'POST',
        body: JSON.stringify({ startDate: freezeStart, endDate: freezeEnd, reason: freezeReason }),
      });
      setFreezeStart('');
      setFreezeEnd('');
      setFreezeReason('');
      setFeedback({ type: 'ok', text: 'Freeze request submitted for Admin review.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Freeze request failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleExtensionRequest(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/member/extension-request', {
        method: 'POST',
        body: JSON.stringify({ requestedDays: Number(extDays), reason: extReason }),
      });
      setExtReason('');
      setFeedback({ type: 'ok', text: 'Extension request submitted for Admin review.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Extension request failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handlePaymentSubmit(payload: {
    planId: number;
    paymentMethodId: number;
    transactionRef: string;
    providerConfirmed: boolean;
    isRenewal: boolean;
  }): Promise<boolean> {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        paymentStatus: string;
        membershipStatus: string;
        clientId?: string | null;
      }>('/api/member/payment', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setFeedback({
        type: 'ok',
        text:
          res.membershipStatus === 'ACTIVE' && res.clientId
            ? `Payment verified! Your membership is active and your permanent Member ID is ${res.clientId}.`
            : 'Payment submitted! Your permanent Member ID and gym access will activate once Admin verifies your payment.',
      });
      await Promise.all([loadDashboard(), onSessionRefresh ? onSessionRefresh() : Promise.resolve()]);
      return true;
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Payment submission failed' });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleHomePlanCheckout(e: FormEvent) {
    e.preventDefault();
    if (!data) return;
    const pid = homePlanId || data.plans[0]?.id;
    const mid = homeMethodId || data.paymentMethods[0]?.id;
    if (!pid || !mid) return;
    const ok = await handlePaymentSubmit({
      planId: pid,
      paymentMethodId: mid,
      transactionRef: homeTxRef,
      providerConfirmed: homeConfirmed,
      isRenewal: false,
    });
    if (ok) {
      setHomeTxRef('');
      setHomeConfirmed(false);
    }
  }

  async function handleReviewSubmit(payload: {
    overallRating: number;
    overallFeedback: string;
    cleanlinessRating: number;
    cleanlinessFeedback: string;
    trainerRating: number;
    trainerFeedback: string;
    equipmentRating: number;
    equipmentFeedback: string;
    writtenReview: string;
  }): Promise<boolean> {
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/member/reviews', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setFeedback({ type: 'ok', text: 'Review submitted! Thank you for sharing your feedback.' });
      await loadDashboard();
      return true;
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to submit review' });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProfile(payload: { mobile: string; address: string; profilePhoto?: string }): Promise<boolean> {
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/member/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setFeedback({ type: 'ok', text: 'Profile updated successfully.' });
      await loadDashboard();
      return true;
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to update profile' });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePreferences(next: Record<string, boolean>) {
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/member/settings', {
        method: 'PATCH',
        body: JSON.stringify(next),
      });
      setFeedback({ type: 'ok', text: 'Preferences saved.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not update preferences' });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveMedical(nextAnswers: Record<string, { answer: MedicalAnswer; details: string }>, nextHeight: number) {
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/member/medical', {
        method: 'POST',
        body: JSON.stringify({
          answers: nextAnswers,
          heightCm: nextHeight,
          startingWeightKg: data?.medicalDetails?.starting_weight_kg ?? 70,
        }),
      });
      setFeedback({ type: 'ok', text: 'Medical profile updated securely.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not update medical profile' });
    } finally {
      setBusy(false);
    }
  }

  async function markNotificationRead(id: number) {
    await apiFetch(`/api/member/notifications/${id}/read`, { method: 'POST' });
    await loadDashboard();
  }

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-[#0B0D10] text-[#A1A8B3] flex items-center justify-center text-sm font-medium">
        Loading HIVE FITNESS Member Portal...
      </div>
    );
  }

  const permanentClientId = data.member.client_id || null;
  const cm = data.currentMembership;
  const isMembershipActive = cm?.status === 'ACTIVE';
  const canRenew = Boolean(cm && (cm.status === 'EXPIRED' || data.renewalReminder?.show));
  const selectedHomePlan = data.plans.find((p) => p.id === (homePlanId || data.plans[0]?.id));
  const selectedHomeMethod = data.paymentMethods.find((m) => m.id === (homeMethodId || data.paymentMethods[0]?.id));
  const med = data.medicalDetails;
  const startWt = med?.starting_weight_kg ?? null;
  const curWt = med?.current_weight_kg ?? null;
  const heightCm = med?.height_cm ?? null;
  const validBmi =
    heightCm && curWt && heightCm > 0 && curWt > 0
      ? Number((curWt / Math.pow(heightCm / 100, 2)).toFixed(1))
      : null;

  const todayVisits = data.attendance.filter((a) => a.attendance_date === data.serverDate);
  const monthVisits = data.attendance.filter((a) => a.attendance_date.startsWith(data.serverDate.slice(0, 7))).length;
  const unreadNotifsCount = allNotifications.filter((n) => !n.is_read).length;

  const morningInEntry = data.todayWeightSessions.morningIn;
  const morningOutEntry = data.todayWeightSessions.morningOut;
  const eveningInEntry = data.todayWeightSessions.eveningIn;
  const eveningOutEntry = data.todayWeightSessions.eveningOut;

  const morningWorkoutDiff =
    morningInEntry && morningOutEntry ? morningOutEntry.weight_kg - morningInEntry.weight_kg : null;
  const eveningWorkoutDiff =
    eveningInEntry && eveningOutEntry ? eveningOutEntry.weight_kg - eveningInEntry.weight_kg : null;

  const filteredWeightHistory =
    historyFilter === 'ALL'
      ? data.weightHistory
      : data.weightHistory.filter((w) => w.session_type === historyFilter);

  // Map medical answers for MemberMedicalPage
  const mappedMedAnswers: Record<string, { answer: MedicalAnswer; details: string }> = {};
  for (const q of MEDICAL_QUESTIONS) {
    mappedMedAnswers[q.key] = {
      answer: (data.questionnaire?.[`${q.key}_ans`] as MedicalAnswer) || 'NO',
      details: data.questionnaire?.[`${q.key}_details`] || '',
    };
  }

  const membershipStatusColor =
    cm?.status === 'ACTIVE'
      ? 'text-[#22C55E]'
      : cm?.status === 'EXPIRED'
      ? 'text-[#EF4444]'
      : 'text-[#F59E0B]';

  const membershipDotColor =
    cm?.status === 'ACTIVE'
      ? 'bg-[#22C55E]'
      : cm?.status === 'EXPIRED'
      ? 'bg-[#EF4444]'
      : 'bg-[#F59E0B]';

  return (
    <div className="min-h-screen bg-[#0B0D10] text-white overflow-x-hidden pb-24">
      <MemberHeaderAndDrawer
        activeScreen={screen}
        onNavigate={handleNavigate}
        memberName={data.member.full_name}
        clientId={permanentClientId}
        profilePhoto={data.member.profile_photo}
        planName={cm?.plan_name || 'No Active Plan'}
        expiryDate={cm?.expiry_date || null}
        remainingDays={membershipStats.remainingDays}
        notifications={allNotifications}
        onMarkRead={markNotificationRead}
        onLogout={() => {
          try {
            sessionStorage.removeItem(welcomeKey);
          } catch {
            // ignore
          }
          onLogout();
        }}
      />

      <main className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 space-y-5">
        {feedback && (
          <div
            role="status"
            className={`p-3.5 rounded-2xl border text-xs sm:text-sm flex items-center justify-between gap-3 ${
              feedback.type === 'ok'
                ? 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E]'
                : 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#EF4444]'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss notification"
              className="p-1 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {screen === 'home' && (
          <div className="space-y-5">
            {/* One-Time Personalized Welcome Experience (Not shown repeatedly on tab switches) */}
            {showWelcome && (
              <section className="rounded-2xl bg-gradient-to-br from-[#171B22] via-[#171B22] to-[#FF8A00]/15 border border-[#FF8A00]/35 p-4 sm:p-5 transition-all duration-300">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {data.member.profile_photo ? (
                      <img
                        src={data.member.profile_photo}
                        alt={data.member.full_name}
                        className="w-12 h-12 rounded-full object-cover border-2 border-[#FF8A00] shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-[#FF8A00] text-[#0B0D10] font-bold text-base flex items-center justify-center shrink-0">
                        {getInitials(data.member.full_name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h1 className="text-lg sm:text-2xl font-bold text-white truncate">
                        Welcome Back, {data.member.full_name}!
                      </h1>
                      <p className="text-xs sm:text-sm text-[#A1A8B3] mt-0.5">
                        Welcome to HIVE FITNESS. Let&apos;s continue your fitness journey.
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-[#A1A8B3] tabular-nums">
                        <span className="text-[#FF8A00] font-semibold">
                          {permanentClientId || 'No Active Plan · ID Pending'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{data.serverDate}</span>
                        {unreadNotifsCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#F59E0B] inline-flex items-center gap-1">
                              <Bell className="w-3 h-3" /> {unreadNotifsCount} alerts
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={dismissWelcome}
                    aria-label="Dismiss welcome banner"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#A1A8B3] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </section>
            )}

            {/* Expiry Alert Strip when approaching expiry or expired */}
            {data.renewalReminder?.show && (
              <div className="rounded-2xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs sm:text-sm text-[#F59E0B]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{data.renewalReminder.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleNavigate('payment')}
                  className="min-h-[40px] px-4 rounded-xl bg-[#FF8A00] text-[#0B0D10] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Renew Now
                </button>
              </div>
            )}

            {/* Top Grid: A. Membership Information Card + C. Daily Attendance Card */}
            <div className="grid lg:grid-cols-12 gap-5">
              {/* A. Membership Information Card */}
              <section className="lg:col-span-7 rounded-2xl bg-[#171B22] border border-white/[0.08] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#FF8A00]">
                        Membership Package
                      </div>
                      <h2 className="text-xl sm:text-2xl font-bold text-white mt-0.5">
                        {cm ? cm.plan_name : 'No Active Plan'}
                      </h2>
                    </div>

                    <div className="flex items-center gap-2 font-mono text-xs font-bold">
                      <span className={`w-2 h-2 rounded-full ${membershipDotColor}`} />
                      <span className={membershipStatusColor}>
                        {!cm ? 'No Active Plan' : cm.status === 'PENDING_PAYMENT' ? 'Pending Verification' : cm.status}
                      </span>
                    </div>
                  </div>

                  {cm ? (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-[#202630]">
                          <div className="text-[#A1A8B3]">Start Date</div>
                          <div className="font-mono font-semibold text-white mt-1 tabular-nums">{cm.start_date}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-[#202630]">
                          <div className="text-[#A1A8B3]">Expiry Date</div>
                          <div className="font-mono font-semibold text-white mt-1 tabular-nums">{cm.expiry_date}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-[#202630]">
                          <div className="text-[#A1A8B3]">Duration</div>
                          <div className="font-mono font-semibold text-white mt-1 tabular-nums">
                            {membershipStats.totalDays} days
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-[#202630]">
                          <div className="text-[#A1A8B3]">Remaining</div>
                          <div
                            className={`font-mono font-bold mt-1 tabular-nums ${
                              membershipStats.remainingDays !== null && membershipStats.remainingDays <= 5
                                ? 'text-[#F59E0B]'
                                : 'text-[#22C55E]'
                            }`}
                          >
                            {membershipStats.remainingDays !== null
                              ? `${Math.max(0, membershipStats.remainingDays)} days`
                              : '—'}
                          </div>
                        </div>
                      </div>

                      {cm.status === 'PENDING_PAYMENT' ? (
                        <div className="p-3.5 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-xs text-[#F59E0B]">
                          Your payment is awaiting Admin verification. Your permanent Member ID and attendance check-in will unlock automatically once verified.
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] text-[#A1A8B3] font-mono tabular-nums">
                            <span>Plan Elapsed</span>
                            <span>{membershipStats.progressPct}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-[#202630] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#FF8A00] transition-all duration-300"
                              style={{ width: `${membershipStats.progressPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <form onSubmit={handleHomePlanCheckout} className="space-y-4">
                      <div className="p-3.5 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-xs text-[#F59E0B]">
                        You currently have <span className="font-bold">No Active Plan</span>. Select a membership plan and complete payment below to generate your permanent Member ID and unlock gym check-in.
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        {data.plans.map((pl) => {
                          const selected = (homePlanId || data.plans[0]?.id) === pl.id;
                          const durLabel =
                            PLAN_DURATION_OPTIONS.find((o) => o.type === pl.duration_type)?.label ?? `${pl.duration_days} Days`;
                          const benefitList = (pl.benefits || '')
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .slice(0, 3);
                          return (
                            <button
                              key={pl.id}
                              type="button"
                              onClick={() => setHomePlanId(pl.id)}
                              className={`p-3.5 rounded-xl border-2 text-left transition-colors cursor-pointer space-y-1.5 ${
                                selected
                                  ? 'border-[#FF8A00] bg-[#FF8A00]/10'
                                  : 'border-white/[0.08] bg-[#202630] hover:border-white/20'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-[#FF8A00]">{durLabel}</span>
                                <span className="font-mono text-[11px] text-[#A1A8B3] tabular-nums">{pl.duration_days}d</span>
                              </div>
                              <div className="font-bold text-sm text-white">{pl.name}</div>
                              <div className="font-mono text-lg font-bold text-white tabular-nums">{formatINR(pl.price)}</div>
                              {benefitList.length > 0 && (
                                <ul className="space-y-0.5 text-[11px] text-[#A1A8B3] pt-1">
                                  {benefitList.map((b, idx) => (
                                    <li key={idx} className="flex items-start gap-1.5">
                                      <Check className="w-3 h-3 text-[#22C55E] shrink-0 mt-0.5" />
                                      <span className="line-clamp-1">{b}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid sm:grid-cols-2 gap-2.5">
                        {data.paymentMethods.map((pm) => {
                          const selected = (homeMethodId || data.paymentMethods[0]?.id) === pm.id;
                          return (
                            <button
                              key={pm.id}
                              type="button"
                              onClick={() => {
                                setHomeMethodId(pm.id);
                                setHomeConfirmed(false);
                              }}
                              className={`min-h-[44px] p-3 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                                selected ? 'border-[#FF8A00] bg-[#FF8A00]/10' : 'border-white/[0.08] bg-[#202630]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-white">{pm.name}</span>
                                {selected && <Check className="w-3.5 h-3.5 text-[#FF8A00]" />}
                              </div>
                              <div className="text-[11px] text-[#A1A8B3] mt-0.5 line-clamp-2">{pm.instructions}</div>
                            </button>
                          );
                        })}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#A1A8B3] mb-1">Transaction Reference / UTR *</label>
                        <input
                          type="text"
                          required
                          minLength={4}
                          value={homeTxRef}
                          onChange={(e) => setHomeTxRef(e.target.value)}
                          placeholder="e.g. TXN-849201"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D10] border border-white/[0.12] text-white font-mono text-sm focus:outline-none focus:border-[#FF8A00]"
                        />
                      </div>

                      {selectedHomeMethod?.requires_verification === 0 && (
                        <button
                          type="button"
                          onClick={() => setHomeConfirmed((v) => !v)}
                          className={`w-full min-h-[44px] p-3 rounded-xl border-2 text-left flex items-center gap-3 cursor-pointer ${
                            homeConfirmed ? 'border-[#22C55E] bg-[#22C55E]/10 text-white' : 'border-white/[0.12] bg-[#202630] text-[#A1A8B3]'
                          }`}
                        >
                          <span
                            className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                              homeConfirmed ? 'bg-[#22C55E] border-[#22C55E] text-[#0B0D10]' : 'border-white/30'
                            }`}
                          >
                            {homeConfirmed && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <span className="text-xs font-semibold">
                            Confirm Payment Authorization ({formatINR(selectedHomePlan?.price ?? 0)})
                          </span>
                        </button>
                      )}

                      <button
                        type="submit"
                        disabled={busy || data.plans.length === 0}
                        className="w-full min-h-[48px] px-4 rounded-xl bg-[#FF8A00] hover:bg-[#FF9E2C] disabled:opacity-50 text-[#0B0D10] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <CreditCard className="w-4 h-4" />
                        {busy
                          ? 'Processing Payment...'
                          : selectedHomeMethod?.requires_verification === 1
                          ? `Submit ${formatINR(selectedHomePlan?.price ?? 0)} for Verification`
                          : `Pay ${formatINR(selectedHomePlan?.price ?? 0)} & Activate Membership`}
                      </button>
                    </form>
                  )}
                </div>

                {cm && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/[0.08]">
                    {canRenew ? (
                      <button
                        type="button"
                        onClick={() => handleNavigate('payment')}
                        className="min-h-[44px] px-4 rounded-xl bg-[#FF8A00] hover:bg-[#FF9E2C] text-[#0B0D10] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        Renew Membership
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleNavigate('payment')}
                        className="min-h-[44px] px-4 rounded-xl bg-[#202630] hover:bg-[#2A313D] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {cm.status === 'PENDING_PAYMENT' ? 'View Payment Status' : 'Payments & Receipts'}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {cm.status !== 'PENDING_PAYMENT' && (
                      <button
                        type="button"
                        onClick={() => setShowMembershipTools((s) => !s)}
                        className="min-h-[44px] px-3.5 rounded-xl bg-[#202630] text-[#A1A8B3] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Snowflake className="w-3.5 h-3.5 text-[#FF8A00]" />
                        Freeze / Extend
                        {showMembershipTools ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                )}

                {/* Collapsible Freeze & Extension Requests */}
                {showMembershipTools && (
                  <div className="pt-3 border-t border-white/[0.08] grid sm:grid-cols-2 gap-4 text-xs">
                    <form onSubmit={handleFreezeRequest} className="p-3.5 rounded-xl bg-[#202630] space-y-2.5">
                      <div className="font-semibold text-white">Request Membership Freeze</div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="date"
                          required
                          value={freezeStart}
                          onChange={(e) => setFreezeStart(e.target.value)}
                          className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#0B0D10] border border-white/[0.1] text-white font-mono"
                        />
                        <input
                          type="date"
                          required
                          value={freezeEnd}
                          onChange={(e) => setFreezeEnd(e.target.value)}
                          className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#0B0D10] border border-white/[0.1] text-white font-mono"
                        />
                      </div>
                      <input
                        type="text"
                        required
                        minLength={5}
                        value={freezeReason}
                        onChange={(e) => setFreezeReason(e.target.value)}
                        placeholder="Reason (travel, recovery...)"
                        className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#0B0D10] border border-white/[0.1] text-white"
                      />
                      <button
                        type="submit"
                        disabled={busy || !cm?.freeze_allowed}
                        className="w-full min-h-[40px] rounded-lg bg-[#FF8A00] disabled:opacity-40 text-[#0B0D10] font-bold cursor-pointer"
                      >
                        {cm?.freeze_allowed ? 'Submit Freeze Request' : 'Freeze Not Allowed on Plan'}
                      </button>
                    </form>

                    <form onSubmit={handleExtensionRequest} className="p-3.5 rounded-xl bg-[#202630] space-y-2.5">
                      <div className="font-semibold text-white">Request Membership Extension</div>
                      <input
                        type="number"
                        min={1}
                        max={90}
                        required
                        value={extDays}
                        onChange={(e) => setExtDays(e.target.value)}
                        placeholder="Requested days"
                        className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#0B0D10] border border-white/[0.1] text-white font-mono"
                      />
                      <input
                        type="text"
                        required
                        minLength={5}
                        value={extReason}
                        onChange={(e) => setExtReason(e.target.value)}
                        placeholder="Reason for extension"
                        className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#0B0D10] border border-white/[0.1] text-white"
                      />
                      <button
                        type="submit"
                        disabled={busy || !cm}
                        className="w-full min-h-[40px] rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white font-bold cursor-pointer"
                      >
                        Submit Extension Request
                      </button>
                    </form>
                  </div>
                )}
              </section>

              {/* C. Daily Attendance Card */}
              <section className="lg:col-span-5 rounded-2xl bg-[#171B22] border border-white/[0.08] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#FF8A00]">
                        Daily Attendance
                      </div>
                      <h2 className="text-xl font-bold text-white mt-0.5">
                        {data.activeCheckIn
                          ? 'Checked In Now'
                          : todayVisits.length > 0
                          ? 'Completed Today'
                          : 'Ready to Train'}
                      </h2>
                    </div>
                    <Clock className="w-5 h-5 text-[#FF8A00] shrink-0" />
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-[#202630]">
                      <div className="text-[#A1A8B3]">Today&apos;s Check-In</div>
                      <div className="font-mono font-bold text-white mt-1 tabular-nums">
                        {data.activeCheckIn
                          ? formatTimeOnly(data.activeCheckIn.in_time)
                          : todayVisits[0]
                          ? formatTimeOnly(todayVisits[0].in_time)
                          : 'Not yet'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#202630]">
                      <div className="text-[#A1A8B3]">Month Visits</div>
                      <div className="font-mono font-bold text-white mt-1 tabular-nums">
                        {monthVisits} session{monthVisits === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {data.activeCheckIn ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleCheckOut}
                      className="w-full min-h-[48px] px-4 rounded-xl bg-white hover:bg-slate-200 disabled:opacity-50 text-[#0B0D10] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                      Check Out Session
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || !isMembershipActive}
                      onClick={handleCheckIn}
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[#FF8A00] hover:bg-[#FF9E2C] disabled:opacity-40 disabled:cursor-not-allowed text-[#0B0D10] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      {isMembershipActive ? <LogIn className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                      {isMembershipActive
                        ? 'Check In Now'
                        : !cm
                        ? 'Check-In Disabled · No Active Plan'
                        : cm.status === 'PENDING_PAYMENT'
                        ? 'Check-In Disabled · Pending Verification'
                        : `Check-In Disabled (${cm.status})`}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowAttendanceHistory((s) => !s)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#202630] text-xs font-semibold text-[#A1A8B3] hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    {showAttendanceHistory ? 'Hide Attendance History' : `Attendance History (${data.attendance.length})`}
                  </button>

                  {showAttendanceHistory && (
                    <div className="max-h-48 overflow-y-auto divide-y divide-white/[0.06] rounded-xl bg-[#0B0D10] border border-white/[0.08]">
                      {data.attendance.length === 0 ? (
                        <div className="p-4 text-center text-xs text-[#A1A8B3]">No attendance logs yet.</div>
                      ) : (
                        data.attendance.slice(0, 20).map((a) => (
                          <div key={a.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs font-mono tabular-nums">
                            <span className="text-white">{a.attendance_date}</span>
                            <span className="text-[#A1A8B3]">
                              {formatTimeOnly(a.in_time)} → {a.out_time ? formatTimeOnly(a.out_time) : 'Active'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* B. Member Body Information (4 Separate Cards) */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#A1A8B3]">Body Metrics</h2>
                <span className="font-mono text-xs text-[#A1A8B3]">Gym Hours {data.gymHours.open} – {data.gymHours.close}</span>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[#A1A8B3]">
                    <span>Starting Weight</span>
                    <Scale className="w-4 h-4 text-[#A1A8B3]" />
                  </div>
                  <div className="font-mono text-2xl font-bold text-white tabular-nums">
                    {startWt !== null ? `${startWt.toFixed(3)}` : '—'}
                    <span className="text-xs font-normal text-[#A1A8B3] ml-1">kg</span>
                  </div>
                  <div className="text-[11px] text-[#A1A8B3]">Locked baseline</div>
                </div>

                <div className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[#A1A8B3]">
                    <span>Current Weight</span>
                    <Scale className="w-4 h-4 text-[#FF8A00]" />
                  </div>
                  <div className="font-mono text-2xl font-bold text-[#FF8A00] tabular-nums">
                    {curWt !== null ? `${curWt.toFixed(3)}` : '—'}
                    <span className="text-xs font-normal text-[#A1A8B3] ml-1">kg</span>
                  </div>
                  <div className="font-mono text-[11px] text-[#A1A8B3] tabular-nums">
                    {startWt !== null && curWt !== null
                      ? `${curWt - startWt >= 0 ? '+' : ''}${(curWt - startWt).toFixed(3)} kg vs start`
                      : 'Awaiting first weigh-in'}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[#A1A8B3]">
                    <span>Height</span>
                    <Ruler className="w-4 h-4 text-[#A1A8B3]" />
                  </div>
                  <div className="font-mono text-2xl font-bold text-white tabular-nums">
                    {heightCm !== null ? `${heightCm}` : '—'}
                    <span className="text-xs font-normal text-[#A1A8B3] ml-1">cm</span>
                  </div>
                  <div className="text-[11px] text-[#A1A8B3]">Recorded biometric</div>
                </div>

                <div className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[#A1A8B3]">
                    <span>BMI Index</span>
                    <Activity className="w-4 h-4 text-[#22C55E]" />
                  </div>
                  {validBmi !== null ? (
                    <>
                      <div className="font-mono text-2xl font-bold text-white tabular-nums">{validBmi}</div>
                      <div className="text-[11px] font-semibold text-[#22C55E]">{bmiCategory(validBmi)}</div>
                    </>
                  ) : (
                    <>
                      <div className="text-sm font-semibold text-[#A1A8B3] pt-1">Not enough data</div>
                      <div className="text-[11px] text-[#A1A8B3]">Requires height &amp; weight</div>
                    </>
                  )}
                </div>
              </div>
            </section>

            {/* D. Four Independent Daily Weight Entries (1. Morning Weight & 2. Evening Weight) */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#FF8A00]">
                    Daily Weight Update
                  </div>
                  <h2 className="text-lg font-bold text-white mt-0.5">Four Daily Weight Entries</h2>
                </div>
                <span className="font-mono text-xs text-[#A1A8B3] tabular-nums">
                  Gym Time {data.weightWindows.currentGymTimeHHMM}
                </span>
              </div>

              {!isMembershipActive && (
                <div className="p-3.5 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-xs text-[#F59E0B] flex items-center gap-2 font-medium">
                  <Lock className="w-4 h-4 shrink-0" />
                  Daily weight logging unlocks once your membership plan is active.
                </div>
              )}

              <div className="space-y-4">
                {/* 1. MORNING WEIGHT */}
                <div className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-[#FF8A00]/15 text-[#FF8A00] flex items-center justify-center shrink-0">
                        <Sun className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-white">1. Morning Weight</h3>
                        <p className="text-xs text-[#A1A8B3]">Independent Pre-Workout &amp; Post-Workout entries</p>
                      </div>
                    </div>
                  </div>

                  <div className="grid md:grid-cols-2 gap-4">
                    {(
                      [
                        {
                          slotTitle: 'A. IN Weight – Pre-Workout',
                          sessionType: 'MORNING_IN' as WeightSessionType,
                          win: data.weightWindows.morningIn,
                          entry: morningInEntry,
                          inputVal: morningInInput,
                          setInputVal: setMorningInInput,
                          placeholder: 'e.g. 78.450',
                        },
                        {
                          slotTitle: 'B. OUT Weight – Post-Workout',
                          sessionType: 'MORNING_OUT' as WeightSessionType,
                          win: data.weightWindows.morningOut,
                          entry: morningOutEntry,
                          inputVal: morningOutInput,
                          setInputVal: setMorningOutInput,
                          placeholder: 'e.g. 77.950',
                        },
                      ] as const
                    ).map((slot) => (
                      <div key={slot.sessionType} className="rounded-xl bg-[#202630] border border-white/[0.08] p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-white">{slot.slotTitle}</div>
                            <div className="text-[11px] font-mono text-[#A1A8B3] tabular-nums mt-0.5">
                              Window {slot.win.start} – {slot.win.end}
                            </div>
                          </div>
                          <span
                            className={`font-mono text-xs font-bold shrink-0 ${
                              slot.win.status === 'COMPLETED'
                                ? 'text-[#22C55E]'
                                : slot.win.status === 'MISSED'
                                ? 'text-[#EF4444]'
                                : 'text-[#F59E0B]'
                            }`}
                          >
                            {slot.win.status === 'COMPLETED'
                              ? 'Completed'
                              : slot.win.status === 'MISSED'
                              ? 'Missed'
                              : 'Pending'}
                          </span>
                        </div>

                        {slot.entry ? (
                          <div className="p-3.5 rounded-xl bg-[#0B0D10] border border-[#22C55E]/30 flex items-center justify-between gap-3">
                            <div>
                              <div className="text-[11px] text-[#A1A8B3]">Submitted Weight</div>
                              <div className="font-mono text-2xl font-bold text-white tabular-nums mt-0.5">
                                {slot.entry.weight_kg.toFixed(3)}{' '}
                                <span className="text-xs font-normal text-[#A1A8B3]">kg</span>
                              </div>
                            </div>
                            <div className="text-right text-xs font-mono text-[#22C55E] tabular-nums">
                              <CheckCircle2 className="w-5 h-5 ml-auto mb-1" />
                              <div>{formatTimeOnly(slot.entry.recorded_at)}</div>
                              <div className="text-[10px] text-[#A1A8B3]">{slot.entry.entry_date}</div>
                            </div>
                          </div>
                        ) : (
                          <form onSubmit={(e) => handleSessionWeightSubmit(e, slot.sessionType)} className="space-y-2.5">
                            <div className="flex gap-2">
                                <input
                                  type="number"
                                  step="0.001"
                                  min={20}
                                  max={400}
                                  required
                                  disabled={busy || !isMembershipActive || !slot.win.windowOpen}
                                  value={slot.inputVal}
                                  onChange={(e) => slot.setInputVal(e.target.value)}
                                  placeholder={slot.placeholder}
                                  aria-label={slot.slotTitle}
                                  className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D10] border border-white/[0.12] font-mono text-sm text-white tabular-nums disabled:opacity-40 focus:outline-none focus:border-[#FF8A00]"
                                />
                                <button
                                  type="submit"
                                  disabled={busy || !isMembershipActive || !slot.win.windowOpen}
                                  className="min-h-[44px] px-4 rounded-xl bg-[#FF8A00] hover:bg-[#FF9E2C] disabled:opacity-40 text-[#0B0D10] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Submit
                                </button>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-[#A1A8B3]">
                              <span>
                                {!slot.win.windowOpen
                                  ? slot.win.status === 'MISSED'
                                    ? `Closed at ${slot.win.end}`
                                    : `Opens at ${slot.win.start}`
                                  : `Open now until ${slot.win.end}`}
                              </span>
                              <span className="font-mono">Timestamp: —</span>
                            </div>
                          </form>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2. EVENING WEIGHT */}
                <div className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-[#202630] text-[#FF8A00] flex items-center justify-center shrink-0">
                        <Moon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-white">2. Evening Weight</h3>
                        <p className="text-xs text-[#A1A8B3]">Independent Pre-Workout &amp; Post-Workout entries</p>
                      </div>
                    </div>
                  </div>

                  <div className="grid md:grid-cols-2 gap-4">
                    {(
                      [
                        {
                          slotTitle: 'A. IN Weight – Pre-Workout',
                          sessionType: 'EVENING_IN' as WeightSessionType,
                          win: data.weightWindows.eveningIn,
                          entry: eveningInEntry,
                          inputVal: eveningInInput,
                          setInputVal: setEveningInInput,
                          placeholder: 'e.g. 78.800',
                        },
                        {
                          slotTitle: 'B. OUT Weight – Post-Workout',
                          sessionType: 'EVENING_OUT' as WeightSessionType,
                          win: data.weightWindows.eveningOut,
                          entry: eveningOutEntry,
                          inputVal: eveningOutInput,
                          setInputVal: setEveningOutInput,
                          placeholder: 'e.g. 78.300',
                        },
                      ] as const
                    ).map((slot) => (
                      <div key={slot.sessionType} className="rounded-xl bg-[#202630] border border-white/[0.08] p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-white">{slot.slotTitle}</div>
                            <div className="text-[11px] font-mono text-[#A1A8B3] tabular-nums mt-0.5">
                              Window {slot.win.start} – {slot.win.end}
                            </div>
                          </div>
                          <span
                            className={`font-mono text-xs font-bold shrink-0 ${
                              slot.win.status === 'COMPLETED'
                                ? 'text-[#22C55E]'
                                : slot.win.status === 'MISSED'
                                ? 'text-[#EF4444]'
                                : 'text-[#F59E0B]'
                            }`}
                          >
                            {slot.win.status === 'COMPLETED'
                              ? 'Completed'
                              : slot.win.status === 'MISSED'
                              ? 'Missed'
                              : 'Pending'}
                          </span>
                        </div>

                        {slot.entry ? (
                          <div className="p-3.5 rounded-xl bg-[#0B0D10] border border-[#22C55E]/30 flex items-center justify-between gap-3">
                            <div>
                              <div className="text-[11px] text-[#A1A8B3]">Submitted Weight</div>
                              <div className="font-mono text-2xl font-bold text-white tabular-nums mt-0.5">
                                {slot.entry.weight_kg.toFixed(3)}{' '}
                                <span className="text-xs font-normal text-[#A1A8B3]">kg</span>
                              </div>
                            </div>
                            <div className="text-right text-xs font-mono text-[#22C55E] tabular-nums">
                              <CheckCircle2 className="w-5 h-5 ml-auto mb-1" />
                              <div>{formatTimeOnly(slot.entry.recorded_at)}</div>
                              <div className="text-[10px] text-[#A1A8B3]">{slot.entry.entry_date}</div>
                            </div>
                          </div>
                        ) : (
                          <form onSubmit={(e) => handleSessionWeightSubmit(e, slot.sessionType)} className="space-y-2.5">
                            <div className="flex gap-2">
                                <input
                                  type="number"
                                  step="0.001"
                                  min={20}
                                  max={400}
                                  required
                                  disabled={busy || !isMembershipActive || !slot.win.windowOpen}
                                  value={slot.inputVal}
                                  onChange={(e) => slot.setInputVal(e.target.value)}
                                  placeholder={slot.placeholder}
                                  aria-label={slot.slotTitle}
                                  className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D10] border border-white/[0.12] font-mono text-sm text-white tabular-nums disabled:opacity-40 focus:outline-none focus:border-[#FF8A00]"
                                />
                                <button
                                  type="submit"
                                  disabled={busy || !isMembershipActive || !slot.win.windowOpen}
                                  className="min-h-[44px] px-4 rounded-xl bg-[#FF8A00] hover:bg-[#FF9E2C] disabled:opacity-40 text-[#0B0D10] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Submit
                                </button>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-[#A1A8B3]">
                              <span>
                                {!slot.win.windowOpen
                                  ? slot.win.status === 'MISSED'
                                    ? `Closed at ${slot.win.end}`
                                    : `Opens at ${slot.win.start}`
                                  : `Open now until ${slot.win.end}`}
                              </span>
                              <span className="font-mono">Timestamp: —</span>
                            </div>
                          </form>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* F. Weight Comparison + Progress Chart + Append-Only History */}
            <section className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#FF8A00]">
                    Four-Entry Comparison &amp; Trend
                  </div>
                  <h2 className="text-lg font-bold text-white mt-0.5">Today&apos;s Four Entries &amp; Progress</h2>
                </div>
                <span className="text-xs text-[#A1A8B3]">
                  {permanentClientId ? `Append-only records owned by ${permanentClientId}` : 'Append-only weight records (ID assigned on activation)'}
                </span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[#202630] border border-white/[0.06]">
                  <div className="text-[#FF8A00] font-semibold">Morning IN (Pre)</div>
                  <div className="font-mono text-base sm:text-lg font-bold text-white mt-1 tabular-nums">
                    {morningInEntry ? `${morningInEntry.weight_kg.toFixed(3)} kg` : '—'}
                  </div>
                  <div className="font-mono text-[11px] text-[#A1A8B3] mt-0.5">
                    {morningInEntry ? formatTimeOnly(morningInEntry.recorded_at) : data.weightWindows.morningIn.status}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#202630] border border-white/[0.06]">
                  <div className="text-[#38BDF8] font-semibold">Morning OUT (Post)</div>
                  <div className="font-mono text-base sm:text-lg font-bold text-white mt-1 tabular-nums">
                    {morningOutEntry ? `${morningOutEntry.weight_kg.toFixed(3)} kg` : '—'}
                  </div>
                  <div className="font-mono text-[11px] text-[#A1A8B3] mt-0.5">
                    {morningOutEntry ? formatTimeOnly(morningOutEntry.recorded_at) : data.weightWindows.morningOut.status}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#202630] border border-white/[0.06]">
                  <div className="text-[#22C55E] font-semibold">Evening IN (Pre)</div>
                  <div className="font-mono text-base sm:text-lg font-bold text-white mt-1 tabular-nums">
                    {eveningInEntry ? `${eveningInEntry.weight_kg.toFixed(3)} kg` : '—'}
                  </div>
                  <div className="font-mono text-[11px] text-[#A1A8B3] mt-0.5">
                    {eveningInEntry ? formatTimeOnly(eveningInEntry.recorded_at) : data.weightWindows.eveningIn.status}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#202630] border border-white/[0.06]">
                  <div className="text-[#C084FC] font-semibold">Evening OUT (Post)</div>
                  <div className="font-mono text-base sm:text-lg font-bold text-white mt-1 tabular-nums">
                    {eveningOutEntry ? `${eveningOutEntry.weight_kg.toFixed(3)} kg` : '—'}
                  </div>
                  <div className="font-mono text-[11px] text-[#A1A8B3] mt-0.5">
                    {eveningOutEntry ? formatTimeOnly(eveningOutEntry.recorded_at) : data.weightWindows.eveningOut.status}
                  </div>
                </div>
              </div>

              {(morningWorkoutDiff !== null || eveningWorkoutDiff !== null) && (
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#0B0D10] border border-white/[0.06] flex items-center justify-between font-mono tabular-nums">
                    <span className="text-[#A1A8B3]">Morning Session Shift (OUT − IN)</span>
                    <span className={morningWorkoutDiff !== null && morningWorkoutDiff <= 0 ? 'text-[#22C55E] font-bold' : 'text-[#F59E0B] font-bold'}>
                      {morningWorkoutDiff !== null
                        ? `${morningWorkoutDiff >= 0 ? '+' : ''}${morningWorkoutDiff.toFixed(3)} kg`
                        : 'Pending'}
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#0B0D10] border border-white/[0.06] flex items-center justify-between font-mono tabular-nums">
                    <span className="text-[#A1A8B3]">Evening Session Shift (OUT − IN)</span>
                    <span className={eveningWorkoutDiff !== null && eveningWorkoutDiff <= 0 ? 'text-[#22C55E] font-bold' : 'text-[#F59E0B] font-bold'}>
                      {eveningWorkoutDiff !== null
                        ? `${eveningWorkoutDiff >= 0 ? '+' : ''}${eveningWorkoutDiff.toFixed(3)} kg`
                        : 'Pending'}
                    </span>
                  </div>
                </div>
              )}

              <WeightProgressChart history={data.weightHistory} startingWeight={startWt} theme="dark" />

              {/* Daily Weight History */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white">Daily Weight History</h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { key: 'ALL', label: 'All' },
                        { key: 'MORNING_IN', label: 'Morning IN' },
                        { key: 'MORNING_OUT', label: 'Morning OUT' },
                        { key: 'EVENING_IN', label: 'Evening IN' },
                        { key: 'EVENING_OUT', label: 'Evening OUT' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setHistoryFilter(f.key)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          historyFilter === f.key
                            ? 'bg-[#FF8A00] border-[#FF8A00] text-[#0B0D10]'
                            : 'bg-[#0B0D10] border-white/[0.08] text-[#A1A8B3] hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
                {filteredWeightHistory.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#A1A8B3] rounded-xl bg-[#202630]">
                    No weight entries recorded for this selection yet.
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.06] rounded-xl bg-[#0B0D10] border border-white/[0.08] max-h-80 overflow-y-auto">
                    {[...filteredWeightHistory].reverse().map((w) => (
                      <div key={w.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="space-y-0.5">
                          <div className="font-mono font-semibold text-white tabular-nums">
                            Day {w.day_number} · {w.entry_date} ·{' '}
                            <span className="text-[#FF8A00]">{formatWeightSessionLabel(w.session_type)}</span>
                          </div>
                          <div className="font-mono text-[11px] text-[#A1A8B3] tabular-nums">
                            {formatDateTime(w.recorded_at)}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-sm font-bold text-white tabular-nums">
                            {w.weight_kg.toFixed(3)} kg
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setCorrEntry(w);
                              setCorrWeight(String(w.weight_kg));
                            }}
                            className="text-[11px] font-semibold text-[#FF8A00] hover:underline cursor-pointer"
                          >
                            Correction
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {screen === 'payment' && (
          <MemberPaymentsTab
            clientId={permanentClientId}
            memberCode={data.member.member_code}
            memberName={data.member.full_name}
            currentMembership={cm}
            renewalDue={canRenew}
            payments={data.payments}
            plans={data.plans}
            paymentMethods={data.paymentMethods}
            busy={busy}
            onPaymentSubmit={handlePaymentSubmit}
          />
        )}

        {screen === 'review' && (
          <MemberReviewsTab
            serverDate={data.serverDate}
            reviews={data.reviews}
            membershipActive={isMembershipActive}
            busy={busy}
            onSubmitReview={handleReviewSubmit}
          />
        )}

        {screen === 'profile' && (
          <MemberProfilePage
            member={data.member}
            medicalDetails={med}
            currentMembership={cm}
            busy={busy}
            onSaveProfile={handleSaveProfile}
            onOpenMedical={() => handleNavigate('medical')}
          />
        )}

        {screen === 'settings' && (
          <MemberSettingsPage
            clientId={permanentClientId}
            email={data.member.email}
            accountStatus={data.member.account_status}
            preferences={data.member.preferences}
            busy={busy}
            onSavePreferences={handleSavePreferences}
            onLogout={onLogout}
          />
        )}

        {screen === 'medical' && (
          <MemberMedicalPage
            answers={mappedMedAnswers}
            heightCm={heightCm ?? 170}
            startingWeightKg={startWt ?? 0}
            termsAcceptance={data.termsAcceptance}
            busy={busy}
            onSaveMedical={handleSaveMedical}
          />
        )}
      </main>

      {/* Audited Weight Correction Modal */}
      {corrEntry && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCorrectionSubmit}
            className="bg-[#171B22] border border-white/[0.12] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                Request Correction (Day {corrEntry.day_number})
              </h3>
              <button
                type="button"
                onClick={() => setCorrEntry(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#A1A8B3] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#A1A8B3]">
              Original weight ({corrEntry.weight_kg.toFixed(3)} kg) remains immutable; Admin reviews audited correction notes.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#A1A8B3] mb-1">Requested Weight (kg)</label>
              <input
                type="number"
                step="0.001"
                min={20}
                max={400}
                required
                value={corrWeight}
                onChange={(e) => setCorrWeight(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D10] border border-white/[0.12] font-mono text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#A1A8B3] mb-1">Reason *</label>
              <input
                type="text"
                required
                minLength={5}
                value={corrReason}
                onChange={(e) => setCorrReason(e.target.value)}
                placeholder="Explain discrepancy..."
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D10] border border-white/[0.12] text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] rounded-xl bg-[#FF8A00] hover:bg-[#FF9E2C] text-[#0B0D10] text-sm font-bold cursor-pointer"
            >
              Submit Correction Request
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
