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
  created_at: string;
}

export interface AuthUser {
  id: number;
  code: string;
  clientId?: string;
  name: string;
  email: string;
  role: UserRole;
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
