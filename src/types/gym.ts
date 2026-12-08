export type UserRole = 'MEMBER' | 'STAFF' | 'ADMIN';

export type MedicalAnswer = 'YES' | 'NO' | 'NA';

export interface MedicalQuestionDef {
  key: 'q1' | 'q2' | 'q3' | 'q4' | 'q5' | 'q6' | 'q7' | 'q8' | 'q9' | 'q10';
  number: number;
  question: string;
  allowNA?: boolean;
  detailsLabel?: string;
}

export const MEDICAL_QUESTIONS: MedicalQuestionDef[] = [
  {
    key: 'q1',
    number: 1,
    question: 'Do you have any existing medical conditions?',
    detailsLabel: 'Please specify your existing medical condition(s)',
  },
  {
    key: 'q2',
    number: 2,
    question: 'Do you have any heart-related problems?',
    detailsLabel: 'Please describe any heart-related condition or diagnosis',
  },
  {
    key: 'q3',
    number: 3,
    question: 'Do you have high blood pressure or low blood pressure?',
    detailsLabel: 'Please specify whether high or low blood pressure and management details',
  },
  {
    key: 'q4',
    number: 4,
    question: 'Do you have diabetes?',
    detailsLabel: 'Please specify diabetes type and management details',
  },
  {
    key: 'q5',
    number: 5,
    question: 'Do you have asthma or any breathing-related problems?',
    detailsLabel: 'Please describe your breathing condition or inhaler usage',
  },
  {
    key: 'q6',
    number: 6,
    question: 'Are you currently taking any medications?',
    detailsLabel: 'Please list current medications and dosages if relevant to exercise',
  },
  {
    key: 'q7',
    number: 7,
    question: 'Have you undergone any surgery recently?',
    detailsLabel: 'Please specify the surgery type and approximate date',
  },
  {
    key: 'q8',
    number: 8,
    question: 'Do you have any current pain, injury or physical discomfort?',
    detailsLabel: 'Please describe the affected area, injury, or limitation',
  },
  {
    key: 'q9',
    number: 9,
    question: 'Are you pregnant or breastfeeding? (If applicable)',
    allowNA: true,
    detailsLabel: 'Please share any trimester or exercise clearance notes from your physician',
  },
  {
    key: 'q10',
    number: 10,
    question: 'Is there anything else about your health we should know?',
    detailsLabel: 'Please provide additional health information',
  },
];

export const MEMBERSHIP_RULES: string[] = [
  'Members must renew their membership before expiry.',
  'Expired memberships will not be allowed access.',
  'Membership freeze or extension is allowed only if approved by management and subject to the applicable plan.',
  'Late arrivals do not qualify for additional workout time.',
  "Members must follow the gym's opening and closing timings.",
  'Personal training charges are separate unless included in the membership package.',
  'Any promotional offer is subject to its specific terms and validity.',
  'Management reserves the right to revise membership pricing for future renewals.',
  'Membership cancellation does not entitle the member to a refund, subject to applicable law.',
];

export const MEMBER_DECLARATION_TEXT =
  'I hereby declare that the information provided by me is true and accurate. I have read, understood, and agreed to the Gym Terms and Conditions, Membership Rules, and Privacy Policy. I agree to follow the gym rules and regulations. I understand that membership renewal, expiry, freeze, extension, cancellation, and refund policies are subject to the applicable terms and management approval.';

export const TERMS_ACCEPTANCE_LABEL =
  'I have read and agree to the Terms and Conditions, Membership Rules, Privacy Policy, and Member Declaration.';

export const POLICY_VERSIONS = {
  termsVersion: '2026.1',
  privacyVersion: '2026.1',
  rulesVersion: '2026.1',
};

export interface RegistrationPolicySection {
  id: 'rules' | 'privacy' | 'misconduct' | 'refund';
  title: string;
  pointCountLabel: string;
  points: string[];
}

export const REGISTRATION_POLICY_SECTIONS: RegistrationPolicySection[] = [
  {
    id: 'rules',
    title: 'Gym Rules & Regulations',
    pointCountLabel: '6 Points',
    points: [
      'Members must follow the official gym opening and closing timings.',
      'Members must maintain discipline and respect gym staff and other members.',
      'All gym equipment must be used safely and returned to its proper place after use.',
      'Members must maintain personal hygiene and cleanliness.',
      "Members must follow the fitness instructor's guidance during workout sessions.",
      'Members must avoid disturbing other members during their workouts.',
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy Policy',
    pointCountLabel: '5 Points',
    points: [
      'All client personal information must be kept confidential.',
      'Medical information must only be accessible to authorized management.',
      'Client contact details must not be shared with unauthorized persons.',
      'Personal records must be securely stored and protected.',
      'Client information must only be used for legitimate gym management purposes.',
    ],
  },
  {
    id: 'misconduct',
    title: 'Wrong Activities & Misconduct Policy',
    pointCountLabel: '8 Points',
    points: [
      'Any inappropriate behaviour inside the gym is strictly prohibited.',
      'Harassment, threats or abusive language towards members or staff are not allowed.',
      "Any personal relationship or outside activity that negatively affects the gym's reputation will be taken seriously.",
      'Creating unnecessary conflicts or spreading false information about the gym is prohibited.',
      'Misconduct complaints will be reviewed by senior management.',
      'Senior management has the authority to investigate reported incidents.',
      'Appropriate disciplinary action may be taken based on the seriousness of the incident.',
      'Serious violations may result in suspension or termination of gym membership, subject to applicable laws and fair review.',
    ],
  },
  {
    id: 'refund',
    title: 'Refund & Cancellation Policy',
    pointCountLabel: '5 Points',
    points: [
      'All membership payments are non-refundable, subject to applicable law.',
      'No refund will be provided for unused membership days, except where required by law.',
      'Cancellation of membership does not automatically qualify for a refund.',
      'Membership transfers are not allowed without management approval.',
      'All cancellation requests will be handled according to gym policies and applicable laws.',
    ],
  },
];

export const REGISTRATION_DECLARATION_TEXT =
  'I confirm that I have read, understood and agree to all the above policies, rules and regulations. I understand that violations may result in appropriate disciplinary action by senior management.';

export const REGISTRATION_TERMS_CHECKBOX_LABEL =
  'I agree to all Terms & Conditions and Policies.';

export type NotificationCategory =
  | 'MEMBERSHIP'
  | 'PAYMENTS'
  | 'ATTENDANCE'
  | 'MORNING_WEIGHT'
  | 'EVENING_WEIGHT'
  | 'GENERAL';

export type WeightSessionType =
  | 'MORNING_IN'
  | 'MORNING_OUT'
  | 'EVENING_IN'
  | 'EVENING_OUT';

export const WEIGHT_SESSION_LABELS: Record<string, string> = {
  MORNING_IN: 'Morning IN – Pre-Workout',
  MORNING_OUT: 'Morning OUT – Post-Workout',
  EVENING_IN: 'Evening IN – Pre-Workout',
  EVENING_OUT: 'Evening OUT – Post-Workout',
  INITIAL: 'Starting Baseline',
  MORNING: 'Morning (Legacy)',
  EVENING: 'Evening (Legacy)',
  LEGACY: 'Daily Entry',
};

export function formatWeightSessionLabel(sessionType?: string): string {
  if (!sessionType) return 'Daily Entry';
  return WEIGHT_SESSION_LABELS[sessionType] || sessionType;
}

export type ReviewStatus = 'PUBLISHED' | 'REVIEWED' | 'FLAGGED' | 'HIDDEN';

export interface MemberReview {
  id: number;
  member_id: number;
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
  status?: ReviewStatus;
  admin_note?: string;
  reviewed_at?: string | null;
  created_at: string;
}

export type AdminTier = 'SUPER_ADMIN' | 'MANAGER';

export type AdminModuleKey =
  | 'overview'
  | 'members'
  | 'staff'
  | 'plans'
  | 'payments'
  | 'attendance'
  | 'reviews'
  | 'notifications'
  | 'approvals'
  | 'reports'
  | 'profile'
  | 'settings'
  | 'security';

export const ADMIN_PERMISSION_MODULES: Array<{ key: AdminModuleKey; label: string; description: string }> = [
  { key: 'overview', label: 'Executive Dashboard', description: 'KPI summary, charts, expiry alerts, and recent activity' },
  { key: 'members', label: 'Member Management', description: 'Create, edit, inspect, deactivate, and export members' },
  { key: 'staff', label: 'Staff & Trainers', description: 'Manage staff/trainer accounts, permissions, batches, and attendance' },
  { key: 'plans', label: 'Membership & Plans', description: 'Create/edit plans, manage renewals, and track expiring memberships' },
  { key: 'payments', label: 'Payment Management', description: 'Verify payments, inspect receipts, issue refunds, and configure methods' },
  { key: 'attendance', label: 'Attendance Management', description: 'Monitor daily member check-ins, access blocks, and exports' },
  { key: 'reviews', label: 'Reviews & Feedback', description: 'View all client reviews, moderate status, and log admin responses' },
  { key: 'notifications', label: 'Notifications', description: 'Send broadcasts, individual messages, and expiry reminders' },
  { key: 'approvals', label: 'Approvals Queue', description: 'Approve or reject freezes, extensions, leaves, permissions, and corrections' },
  { key: 'reports', label: 'Reports & Analytics', description: 'Generate date-filtered operational reports and CSV exports' },
  { key: 'settings', label: 'Global Settings', description: 'Edit gym branding, hours, weight windows, terms, and privacy policy' },
  { key: 'security', label: 'Security & Audit', description: 'Inspect login history, audit logs, and role permissions' },
  { key: 'profile', label: 'Admin Profile', description: 'Update personal admin profile, photo, and password' },
];

export const STAFF_PERMISSION_MODULES: Array<{ key: string; label: string; description: string }> = [
  { key: 'attendance_self', label: 'Self Attendance', description: 'Staff check-in and check-out tracking' },
  { key: 'leave_requests', label: 'Leave Requests', description: 'Submit and track leave requests' },
  { key: 'permission_requests', label: 'Short Permission Requests', description: 'Submit and track time-off permissions' },
  { key: 'batches', label: 'Batch Management', description: 'Create flexible sessions and mark drop-in attendance' },
  { key: 'client_weights', label: 'Client Weight Progress', description: 'Read-only access to member daily weight charts' },
];

export interface AuthUser {
  id: number;
  code: string;
  clientId?: string;
  name: string;
  email: string;
  role: UserRole;
  adminTier?: AdminTier;
  permissions?: string[];
  mobile?: string;
  profilePhoto?: string;
  canTrainerDuties?: boolean;
  roleTitle?: string;
  onboardingStep?: 'MEDICAL' | 'TERMS' | 'PAYMENT' | 'COMPLETE';
}

export type PlanDurationType = 'MONTHLY' | 'QUARTERLY' | 'HALF_YEARLY' | 'YEARLY';

export const PLAN_DURATION_OPTIONS: Array<{
  type: PlanDurationType;
  label: string;
  months: number;
  defaultDays: number;
  expiryRule: string;
}> = [
  { type: 'MONTHLY', label: 'Monthly – 1 Month', months: 1, defaultDays: 30, expiryRule: '1 Month (30 Days) from Start Date' },
  { type: 'QUARTERLY', label: 'Quarterly – 3 Months', months: 3, defaultDays: 90, expiryRule: '3 Months (90 Days) from Start Date' },
  { type: 'HALF_YEARLY', label: 'Half-Yearly – 6 Months', months: 6, defaultDays: 180, expiryRule: '6 Months (180 Days) from Start Date' },
  { type: 'YEARLY', label: 'Yearly – 12 Months', months: 12, defaultDays: 365, expiryRule: '12 Months (365 Days) from Start Date' },
];

export interface MembershipPlan {
  id: number;
  name: string;
  duration_type: PlanDurationType;
  duration_months: number;
  duration_days: number;
  price: number;
  description: string;
  benefits: string;
  effective_start_date: string;
  expiry_rule: string;
  freeze_allowed: number;
  max_freeze_days: number;
  is_active: number;
}

export interface PaymentMethodConfig {
  id: number;
  name: string;
  instructions: string;
  requires_verification: number;
  is_active: number;
}
