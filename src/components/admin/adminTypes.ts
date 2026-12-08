import type { AdminModuleKey, AdminTier, MembershipPlan, PaymentMethodConfig, PlanDurationType, ReviewStatus } from '../../types/gym';
import type { WeightPoint } from '../Charts';

export type AdminTab = AdminModuleKey;

export interface AdminOverviewData {
  serverDate: string;
  reminderDays: number;
  kpis: {
    totalMembers: number;
    activeMembers: number;
    inactiveMembers: number;
    totalStaff: number;
    newRegistrations: number;
    activeMemberships: number;
    expiringSoonCount: number;
    expiredMemberships: number;
    frozenMemberships: number;
    pendingPayments: number;
    totalRevenue: number;
    monthRevenue: number;
    dailyAttendance: number;
    currentlyInside: number;
    monthlyAttendance: number;
    totalReviews: number;
    avgRating: number;
    pendingLeaves: number;
    pendingPermissions: number;
    pendingFreezes: number;
    pendingExtensions: number;
    pendingWeightCorrections: number;
    totalPendingApprovals: number;
  };
  attendanceSeries: Array<{ date: string; members: number; staff: number }>;
  monthlyRevenueSeries: Array<{ month: string; revenue: number; count: number }>;
  revenueByPlan: Array<{ plan_name: string; duration_type: string; revenue: number; payment_count: number }>;
  expiringAlerts: Array<{
    id: number;
    member_id: number;
    plan_name: string;
    expiry_date: string;
    status: string;
    member_code: string;
    client_id: string | null;
    full_name: string;
    mobile: string;
  }>;
  recentReviews: Array<{
    id: number;
    member_id: number;
    review_date: string;
    overall_rating: number;
    cleanliness_rating: number;
    trainer_rating: number;
    equipment_rating: number;
    written_review: string;
    overall_feedback: string;
    status: ReviewStatus;
    created_at: string;
    full_name: string;
    member_code: string;
    client_id: string | null;
  }>;
  recentCheckIns: Array<{
    id: number;
    attendance_date: string;
    in_time: string;
    out_time: string | null;
    status: string;
    full_name: string;
    member_code: string;
    client_id: string | null;
  }>;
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

export interface AdminMemberRow {
  id: number;
  member_code: string;
  client_id?: string | null;
  full_name: string;
  dob: string;
  gender: string;
  mobile: string;
  email: string;
  address: string;
  account_status: string;
  onboarding_step: string;
  created_at: string;
  height_cm: number | null;
  starting_weight_kg: number | null;
  current_weight_kg: number | null;
  plan_name: string | null;
  start_date: string | null;
  expiry_date: string | null;
  membership_status: string | null;
  reviews_count?: number;
  total_paid?: number;
}

export interface AdminMemberDetail {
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
    status?: ReviewStatus;
    created_at: string;
  }>;
}

export interface AdminPaymentRow {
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
}

export interface AdminPaymentsPayload {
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
}

export interface AdminStaffRow {
  id: number;
  staff_code: string;
  name: string;
  email: string;
  role_title: string;
  responsibilities: string;
  can_trainer_duties: number;
  permissions: string[];
  is_active: number;
  created_at: string;
}

export interface AdminStaffPayload {
  staff: AdminStaffRow[];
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
  batches: Array<{
    id: number;
    title: string;
    session_date: string;
    session_time: string;
    capacity: number;
    workout_focus: string;
    description: string;
    coach_name: string | null;
    coach_code: string | null;
    status: string;
    participant_count: number;
  }>;
  staffActivities: Array<{
    id: number;
    user_name: string;
    user_id_code: string;
    action_performed: string;
    updated_value: string;
    created_at: string;
  }>;
}

export interface AdminReviewRow {
  id: number;
  member_id: number;
  member_code: string;
  client_id: string | null;
  full_name: string;
  email: string;
  mobile: string;
  review_date: string;
  overall_rating: number;
  overall_feedback: string;
  cleanliness_rating: number;
  cleanliness_feedback: string;
  trainer_rating: number;
  trainer_feedback: string;
  equipment_rating: number;
  equipment_feedback: string;
  written_review: string;
  status: ReviewStatus;
  admin_note: string;
  reviewed_at: string | null;
  created_at: string;
}

export interface AdminAccountRow {
  id: number;
  admin_code: string;
  name: string;
  email: string;
  role_tier: AdminTier;
  mobile: string;
  permissions: string[];
  is_active: number;
  last_login_at: string | null;
  created_at: string;
}

export interface LoginHistoryRow {
  id: number;
  user_role: string;
  user_id: number | null;
  user_code: string;
  identifier_used: string;
  user_name: string;
  status: 'SUCCESS' | 'FAILED' | 'BLOCKED';
  failure_reason: string;
  ip_address: string;
  user_agent: string;
  created_at: string;
}

export interface SensitiveConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger' | 'warning';
  requireText?: string;
  onConfirm: () => Promise<void> | void;
}

// Consistent Enterprise Dark Navy & Black + Orange/Gold Surface Styles
export const CMD_CARD = 'bg-[#0F172A] border border-white/[0.08] rounded-xl';
export const CMD_SUBCARD = 'bg-[#070B14] border border-white/[0.06] rounded-lg';
export const CMD_INPUT =
  'w-full px-3 py-2 text-sm bg-[#070B14] border border-white/15 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FF8A00]';
export const CMD_LABEL = 'block text-xs font-medium text-slate-300 mb-1.5';
export const CMD_BTN_PRIMARY =
  'px-4 py-2 bg-[#FF8A00] hover:bg-[#e57c00] text-[#070B14] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';
export const CMD_BTN_GOLD =
  'px-4 py-2 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-300 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';
export const CMD_BTN_SECONDARY =
  'px-3.5 py-2 bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-200 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';
export const CMD_BTN_DANGER =
  'px-3.5 py-2 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';

export function statusColorText(status: string | null | undefined): string {
  switch (status) {
    case 'ACTIVE':
    case 'PAID':
    case 'APPROVED':
    case 'SUCCESS':
    case 'PUBLISHED':
    case 'REVIEWED':
    case 'CHECKED_OUT':
      return 'text-emerald-400';
    case 'PENDING':
    case 'PENDING_VERIFICATION':
    case 'FROZEN':
    case 'CHECKED_IN':
    case 'FLAGGED':
    case 'CORRECTED':
      return 'text-amber-400';
    case 'EXPIRED':
    case 'SUSPENDED':
    case 'FAILED':
    case 'REJECTED':
    case 'REFUNDED':
    case 'BLOCKED':
    case 'HIDDEN':
      return 'text-rose-400';
    default:
      return 'text-slate-400';
  }
}
