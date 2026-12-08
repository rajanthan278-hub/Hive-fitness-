import { useState, type FormEvent } from 'react';
import { Check, LogOut, ShieldCheck } from 'lucide-react';
import { apiFetch, formatINR } from '../lib/api';
import {
  MEDICAL_QUESTIONS,
  MEMBER_DECLARATION_TEXT,
  MEMBERSHIP_RULES,
  PLAN_DURATION_OPTIONS,
  TERMS_ACCEPTANCE_LABEL,
  type AuthUser,
  type MedicalAnswer,
  type MembershipPlan,
  type PaymentMethodConfig,
} from '../types/gym';

interface MemberOnboardingProps {
  user: AuthUser;
  plans: MembershipPlan[];
  paymentMethods: PaymentMethodConfig[];
  serverDate: string;
  onComplete: () => void;
  onLogout: () => void;
}

type AnswerMap = Record<string, { answer?: MedicalAnswer; details: string }>;

function addDaysPreview(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function MemberOnboarding({
  user,
  plans,
  paymentMethods,
  serverDate,
  onComplete,
  onLogout,
}: MemberOnboardingProps) {
  const initialStep =
    user.onboardingStep === 'TERMS' ? 2 : user.onboardingStep === 'PAYMENT' ? 3 : 1;
  const [step, setStep] = useState<1 | 2 | 3>(initialStep);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Medical Questionnaire + Height & Starting Weight
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [heightCm, setHeightCm] = useState('');
  const [startingWeightKg, setStartingWeightKg] = useState('');

  // Step 2: Terms & Declaration
  const [termsAccepted, setTermsAccepted] = useState(false);

  // Step 3: Plan & Payment
  const [selectedPlanId, setSelectedPlanId] = useState<number>(plans[0]?.id ?? 0);
  const [selectedMethodId, setSelectedMethodId] = useState<number>(paymentMethods[0]?.id ?? 0);
  const [transactionRef, setTransactionRef] = useState('');
  const [providerConfirmed, setProviderConfirmed] = useState(false);

  function selectAnswer(qKey: string, ans: MedicalAnswer) {
    setAnswers((prev) => ({
      ...prev,
      [qKey]: { answer: ans, details: prev[qKey]?.details ?? '' },
    }));
  }

  function updateDetails(qKey: string, details: string) {
    setAnswers((prev) => ({
      ...prev,
      [qKey]: { answer: prev[qKey]?.answer, details },
    }));
  }

  async function submitMedical(e: FormEvent) {
    e.preventDefault();
    setError('');
    for (const q of MEDICAL_QUESTIONS) {
      const entry = answers[q.key];
      if (!entry?.answer) {
        setError(`Please select an option for Question ${q.number}.`);
        return;
      }
      if (entry.answer === 'YES' && entry.details.trim().length < 2) {
        setError(`Please enter additional details for Question ${q.number}.`);
        return;
      }
    }
    setLoading(true);
    try {
      await apiFetch('/api/member/medical', {
        method: 'POST',
        body: JSON.stringify({
          answers,
          heightCm: Number(heightCm),
          startingWeightKg: Number(startingWeightKg),
        }),
      });
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save medical history');
    } finally {
      setLoading(false);
    }
  }

  async function submitTerms(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!termsAccepted) {
      setError('You must check the acceptance box to proceed.');
      return;
    }
    setLoading(true);
    try {
      await apiFetch('/api/member/terms', {
        method: 'POST',
        body: JSON.stringify({ accepted: true }),
      });
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save acceptance');
    } finally {
      setLoading(false);
    }
  }

  async function submitPayment(e: FormEvent) {
    e.preventDefault();
    setError('');
    const method = paymentMethods.find((m) => m.id === selectedMethodId);
    if (!selectedPlanId || !method) {
      setError('Please select a membership plan and payment method.');
      return;
    }
    if (method.requires_verification === 0 && !providerConfirmed) {
      setError('Please confirm payment verification before completing checkout.');
      return;
    }
    setLoading(true);
    try {
      await apiFetch('/api/member/payment', {
        method: 'POST',
        body: JSON.stringify({
          planId: selectedPlanId,
          paymentMethodId: selectedMethodId,
          transactionRef,
          providerConfirmed,
          isRenewal: false,
        }),
      });
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment submission failed');
    } finally {
      setLoading(false);
    }
  }

  const chosenPlan = plans.find((p) => p.id === selectedPlanId);
  const chosenMethod = paymentMethods.find((m) => m.id === selectedMethodId);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className="font-display text-xl font-bold text-slate-900 whitespace-nowrap shrink-0">HIVE FITNESS</span>
          <span className="text-xs font-mono text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded">
            {user.clientId || user.code}
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span className="hidden sm:inline text-sm text-slate-600">{user.name}</span>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
        {/* Progress Stepper */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { num: 1, label: '01. Medical History' },
            { num: 2, label: '02. Terms & Rules' },
            { num: 3, label: '03. Plan & Payment' },
          ].map((item) => {
            const done = step > item.num;
            const current = step === item.num;
            return (
              <div
                key={item.num}
                className={`p-3 rounded-lg border text-xs sm:text-sm font-semibold flex items-center justify-between ${
                  current
                    ? 'border-amber-600 bg-amber-50 text-slate-900'
                    : done
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-400'
                }`}
              >
                <span className="truncate">{item.label}</span>
                {done && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
              </div>
            );
          })}
        </div>

        {error && (
          <div className="p-4 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700" role="alert">
            {error}
          </div>
        )}

        {step === 1 && (
          <form onSubmit={submitMedical} className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h1 className="font-display text-3xl font-bold text-slate-900">Member Medical Questionnaire</h1>
                <p className="text-sm text-slate-600 mt-1">
                  Your Client ID <span className="font-mono font-semibold text-slate-900">{user.clientId || user.code}</span> has been assigned. Please answer all 10 health screening questions before proceeding.
                </p>
              </div>
              <ShieldCheck className="w-6 h-6 text-amber-600 shrink-0" />
            </div>

            <div className="space-y-5">
              {MEDICAL_QUESTIONS.map((q) => {
                const current = answers[q.key];
                const choices: Array<{ value: MedicalAnswer; label: string }> = q.allowNA
                  ? [
                      { value: 'YES', label: 'Yes' },
                      { value: 'NO', label: 'No' },
                      { value: 'NA', label: 'Not Applicable' },
                    ]
                  : [
                      { value: 'YES', label: 'Yes' },
                      { value: 'NO', label: 'No' },
                    ];

                return (
                  <div key={q.key} className="p-4 rounded-lg border border-slate-200 bg-slate-50/40 space-y-3">
                    <div className="text-sm font-semibold text-slate-900">
                      <span className="font-mono text-amber-700 mr-2">{q.number}.</span>
                      {q.question}
                    </div>

                    <div className={`grid gap-2.5 ${q.allowNA ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'}`}>
                      {choices.map((c) => {
                        const selected = current?.answer === c.value;
                        return (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => selectAnswer(q.key, c.value)}
                            className={`min-h-[44px] px-4 py-2.5 rounded-lg border-2 text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                              selected
                                ? c.value === 'YES'
                                  ? 'border-amber-600 bg-amber-50 text-slate-900'
                                  : 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                            }`}
                          >
                            <span>{c.label}</span>
                            <span
                              className={`w-5 h-5 rounded border flex items-center justify-center ${
                                selected
                                  ? c.value === 'YES'
                                    ? 'bg-amber-600 border-amber-600 text-white'
                                    : 'bg-white border-white text-slate-900'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {selected && <Check className="w-3.5 h-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {current?.answer === 'YES' && (
                      <div className="pt-1">
                        <label className="block text-xs font-semibold text-amber-900 mb-1.5">
                          {q.detailsLabel || 'Additional Details'} *
                        </label>
                        <textarea
                          rows={2}
                          required
                          value={current.details}
                          onChange={(e) => updateDetails(q.key, e.target.value)}
                          placeholder="Enter details here..."
                          className="w-full px-3.5 py-2 text-sm bg-white border border-amber-300 rounded-lg focus:outline-none focus:border-amber-600"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="border-t border-slate-200 pt-6 grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Height (cm) *</label>
                <input
                  type="number"
                  step="0.1"
                  min={80}
                  max={260}
                  required
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  placeholder="e.g. 175"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Starting Weight (kg) *</label>
                <input
                  type="number"
                  step="0.001"
                  min={20}
                  max={400}
                  required
                  value={startingWeightKg}
                  onChange={(e) => setStartingWeightKg(e.target.value)}
                  placeholder="e.g. 80.000"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                />
                <p className="mt-1 text-xs text-slate-500">Saved automatically as your Day 1 initial weight record.</p>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {loading ? 'Saving Medical Profile...' : 'Save Medical Information & Continue'}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={submitTerms} className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="border-b border-slate-200 pb-4">
              <h1 className="font-display text-3xl font-bold text-slate-900">Terms, Conditions &amp; Membership Rules</h1>
              <p className="text-sm text-slate-600 mt-1">
                Please read all 9 Membership Rules, the Privacy Policy notice, and the Member Declaration carefully.
              </p>
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Membership Rules</h2>
              <ol className="space-y-2.5 border border-slate-200 rounded-lg p-5 bg-slate-50">
                {MEMBERSHIP_RULES.map((rule, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm text-slate-700">
                    <span className="font-mono text-xs font-semibold text-amber-700 mt-0.5 tabular-nums">{i + 1}.</span>
                    <span>{rule}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="border border-slate-200 rounded-lg p-5 bg-slate-50 space-y-2">
              <h2 className="text-sm font-semibold text-slate-900">Privacy Policy &amp; Data Protection</h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Your medical questionnaire and personal contact records are encrypted and accessible only to you and authorized Gym Administrators. Gym Staff and Trainers cannot access your medical details, payment records, or contact information. Daily weight records are append-only and owned by you.
              </p>
            </div>

            <div className="border border-amber-200 rounded-lg p-5 bg-amber-50/60 space-y-2">
              <h2 className="text-xs font-bold tracking-wide text-amber-900">MEMBER DECLARATION</h2>
              <p className="text-sm text-slate-800 leading-relaxed">{MEMBER_DECLARATION_TEXT}</p>
            </div>

            {/* Interactive clickable acceptance checkbox box */}
            <button
              type="button"
              onClick={() => setTermsAccepted((v) => !v)}
              role="checkbox"
              aria-checked={termsAccepted}
              className={`w-full p-4 rounded-lg border-2 text-left flex items-start gap-3.5 transition-colors cursor-pointer ${
                termsAccepted
                  ? 'border-amber-600 bg-amber-50 text-slate-900'
                  : 'border-slate-300 bg-white hover:border-slate-400 text-slate-700'
              }`}
            >
              <span
                className={`mt-0.5 w-6 h-6 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${
                  termsAccepted ? 'bg-amber-600 border-amber-600 text-white' : 'bg-white border-slate-400'
                }`}
              >
                {termsAccepted && <Check className="w-4 h-4" />}
              </span>
              <span className="text-sm font-semibold leading-snug">{TERMS_ACCEPTANCE_LABEL}</span>
            </button>

            <button
              type="submit"
              disabled={loading || !termsAccepted}
              className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {loading ? 'Recording Acceptance...' : 'Accept & Proceed to Payment'}
            </button>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={submitPayment} className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="border-b border-slate-200 pb-4">
              <h1 className="font-display text-3xl font-bold text-slate-900">Membership Selection &amp; Payment</h1>
              <p className="text-sm text-slate-600 mt-1">
                Account registration is complete (<span className="font-mono font-semibold">{user.clientId || user.code}</span>). Select a plan and confirm your payment to activate gym access.
              </p>
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">Select Membership Plan *</label>
              <div className="grid sm:grid-cols-2 gap-4">
                {plans.map((p) => {
                  const active = selectedPlanId === p.id;
                  const durationMeta = PLAN_DURATION_OPTIONS.find((o) => o.type === p.duration_type);
                  const benefitLines = (p.benefits || '')
                    .split('\n')
                    .map((b) => b.trim())
                    .filter(Boolean);
                  return (
                    <div
                      key={p.id}
                      onClick={() => setSelectedPlanId(p.id)}
                      className={`p-4 rounded-xl border-2 text-left flex flex-col justify-between transition-colors cursor-pointer ${
                        active ? 'border-amber-600 bg-amber-50/70' : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-amber-800">
                            {durationMeta?.label ?? `${p.duration_days} Days`}
                          </span>
                          <span className="font-mono text-xs text-slate-500 tabular-nums">{p.duration_days} Days</span>
                        </div>
                        <div className="mt-1 font-semibold text-base text-slate-900">{p.name}</div>
                        <div className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
                          {formatINR(p.price)}
                        </div>
                        <p className="mt-1.5 text-xs text-slate-600">{p.description}</p>
                        {benefitLines.length > 0 && (
                          <ul className="mt-3 pt-3 border-t border-slate-200/80 space-y-1.5 text-xs text-slate-700">
                            {benefitLines.map((b, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setSelectedPlanId(p.id);
                        }}
                        className={`mt-4 w-full py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                          active ? 'bg-amber-600 text-white' : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" />}
                        {active ? 'Selected Plan' : 'Select Plan'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {chosenPlan && (
              <div className="grid sm:grid-cols-4 gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <div className="text-slate-500">Selected Plan</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{chosenPlan.name}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {PLAN_DURATION_OPTIONS.find((o) => o.type === chosenPlan.duration_type)?.label ?? `${chosenPlan.duration_days} Days`}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Start Date</div>
                  <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                    {chosenPlan.effective_start_date && chosenPlan.effective_start_date > serverDate
                      ? chosenPlan.effective_start_date
                      : serverDate}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Calculated Expiry</div>
                  <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                    {addDaysPreview(
                      chosenPlan.effective_start_date && chosenPlan.effective_start_date > serverDate
                        ? chosenPlan.effective_start_date
                        : serverDate,
                      chosenPlan.duration_days - 1
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Total Payable Amount</div>
                  <div className="font-mono text-base font-bold text-amber-700 mt-0.5 tabular-nums">
                    {formatINR(chosenPlan.price)}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">Select Payment Method *</label>
              <div className="grid sm:grid-cols-2 gap-3">
                {paymentMethods.map((pm) => {
                  const active = selectedMethodId === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => {
                        setSelectedMethodId(pm.id);
                        setProviderConfirmed(false);
                      }}
                      className={`p-3.5 rounded-lg border-2 text-left transition-colors cursor-pointer ${
                        active ? 'border-amber-600 bg-amber-50/70' : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-slate-900">{pm.name}</span>
                        {active && <Check className="w-4 h-4 text-amber-600 shrink-0" />}
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{pm.instructions}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Transaction Reference / Receipt Code *
              </label>
              <input
                type="text"
                required
                minLength={4}
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                placeholder="e.g. TXN-98451204 or FRONT-DESK-01"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
              />
            </div>

            {chosenMethod && chosenMethod.requires_verification === 0 ? (
              <button
                type="button"
                onClick={() => setProviderConfirmed((v) => !v)}
                className={`w-full p-4 rounded-lg border-2 text-left flex items-center gap-3 cursor-pointer ${
                  providerConfirmed
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                    : 'border-slate-300 bg-white hover:border-slate-400 text-slate-700'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 ${
                    providerConfirmed ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-400 bg-white'
                  }`}
                >
                  {providerConfirmed && <Check className="w-3.5 h-3.5" />}
                </span>
                <span className="text-sm font-semibold">
                  Confirm Payment Provider Authorization ({formatINR(chosenPlan?.price ?? 0)})
                </span>
              </button>
            ) : (
              <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900">
                This payment method requires Admin verification. Your payment will be recorded as Pending Verification and your membership will activate once verified by Gym Management.
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {loading ? 'Submitting Payment...' : 'Submit Payment & Enter Member Dashboard'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
