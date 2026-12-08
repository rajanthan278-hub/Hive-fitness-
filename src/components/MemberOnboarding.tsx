import { useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  FileCheck2,
  Lock,
  LogOut,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  MEDICAL_QUESTIONS,
  POLICY_VERSIONS,
  REGISTRATION_DECLARATION_TEXT,
  REGISTRATION_POLICY_SECTIONS,
  REGISTRATION_TERMS_CHECKBOX_LABEL,
  type AuthUser,
  type MedicalAnswer,
  type RegistrationPolicySection,
} from '../types/gym';

interface MemberOnboardingProps {
  user: AuthUser;
  onComplete: () => void;
  onLogout: () => void;
}

type AnswerMap = Record<string, { answer?: MedicalAnswer; details: string }>;

const SECTION_ICONS: Record<RegistrationPolicySection['id'], typeof Dumbbell> = {
  rules: Dumbbell,
  privacy: Lock,
  misconduct: ShieldAlert,
  refund: RotateCcw,
};

export function MemberOnboarding({ user, onComplete, onLogout }: MemberOnboardingProps) {
  const initialStep: 1 | 2 = user.onboardingStep === 'TERMS' ? 2 : 1;
  const [step, setStep] = useState<1 | 2>(initialStep);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Medical Questionnaire + Height & Starting Weight
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [heightCm, setHeightCm] = useState('');
  const [startingWeightKg, setStartingWeightKg] = useState('');

  // Step 2: Expandable Policy Accordions + Mandatory Declaration Checkbox
  const [openSections, setOpenSections] = useState<Record<RegistrationPolicySection['id'], boolean>>({
    rules: true,
    privacy: false,
    misconduct: false,
    refund: false,
  });
  const [termsAccepted, setTermsAccepted] = useState(false);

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

  function togglePolicySection(id: RegistrationPolicySection['id']) {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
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
      setError('You must check the mandatory agreement box to continue registration.');
      return;
    }
    setLoading(true);
    try {
      await apiFetch('/api/member/terms', {
        method: 'POST',
        body: JSON.stringify({
          accepted: true,
          termsVersion: POLICY_VERSIONS.termsVersion,
          privacyVersion: POLICY_VERSIONS.privacyVersion,
          rulesVersion: POLICY_VERSIONS.rulesVersion,
        }),
      });
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save policy acceptance');
    } finally {
      setLoading(false);
    }
  }

  const isTermsStep = step === 2;

  return (
    <div className={`min-h-screen flex flex-col ${isTermsStep ? 'bg-[#000000] text-white' : 'bg-slate-50 text-slate-900'}`}>
      <header
        className={`px-4 sm:px-6 h-16 flex items-center justify-between border-b ${
          isTermsStep ? 'bg-[#000000] border-white/10' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <span
            className={`font-display text-xl font-bold whitespace-nowrap shrink-0 ${
              isTermsStep ? 'text-white' : 'text-slate-900'
            }`}
          >
            HIVE FITNESS
          </span>
          <span
            className={`text-xs font-mono px-2.5 py-1 rounded border shrink-0 ${
              isTermsStep
                ? 'text-[#FF8A00] bg-[#FF8A00]/10 border-[#FF8A00]/30'
                : 'text-amber-800 bg-amber-50 border-amber-200'
            }`}
          >
            {user.clientId || 'ID Pending Payment'}
          </span>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <span className={`hidden sm:inline text-sm ${isTermsStep ? 'text-white/75' : 'text-slate-600'}`}>
            {user.name}
          </span>
          <button
            type="button"
            onClick={onLogout}
            className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer min-h-[40px] px-2 rounded-lg ${
              isTermsStep ? 'text-white/80 hover:text-white hover:bg-white/10' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Progress Stepper (2 Registration Steps: Medical History & Terms/Policies) */}
        <div className="grid grid-cols-2 gap-3">
          {[
            { num: 1, label: '01. Medical History' },
            { num: 2, label: '02. Terms & Policies' },
          ].map((item) => {
            const done = step > item.num;
            const current = step === item.num;
            return (
              <div
                key={item.num}
                className={`p-3 sm:p-3.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 ${
                  isTermsStep
                    ? current
                      ? 'border-[#FF8A00] bg-[#12161F] text-white'
                      : done
                      ? 'border-[#22C55E]/40 bg-[#12161F] text-[#22C55E]'
                      : 'border-white/10 bg-[#0C0F14] text-white/50'
                    : current
                    ? 'border-amber-600 bg-amber-50 text-slate-900'
                    : done
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-400'
                }`}
              >
                <span className="truncate">{item.label}</span>
                {done && (
                  <Check className={`w-4 h-4 shrink-0 ${isTermsStep ? 'text-[#22C55E]' : 'text-emerald-600'}`} />
                )}
              </div>
            );
          })}
        </div>

        {error && (
          <div
            className={`p-4 rounded-xl border text-sm ${
              isTermsStep
                ? 'border-red-500/40 bg-red-500/15 text-red-200'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
            role="alert"
          >
            {error}
          </div>
        )}

        {step === 1 && (
          <form onSubmit={submitMedical} className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h1 className="font-display text-3xl font-bold text-slate-900">Member Medical Questionnaire</h1>
                <p className="text-sm text-slate-600 mt-1">
                  Your account registration is in progress. Your permanent Member ID will be generated after plan selection and payment verification inside the app. Please answer all 10 health screening questions before proceeding.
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
          <form onSubmit={submitTerms} className="space-y-6">
            {/* Pure Black Header Block for Registration Policy Section */}
            <div className="space-y-2 pb-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#FF8A00]">
                Client Account Registration · Policies &amp; Compliance
              </div>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                Terms &amp; Policies
              </h1>
              <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-2xl">
                Review each policy section below by expanding the cards, then confirm the Member Declaration to complete your registration.
              </p>
            </div>

            {/* 4 Separate Expandable Accordion Cards */}
            <div className="space-y-4">
              {REGISTRATION_POLICY_SECTIONS.map((section) => {
                const isOpen = openSections[section.id];
                const Icon = SECTION_ICONS[section.id];
                return (
                  <div
                    key={section.id}
                    className={`rounded-2xl border transition-colors overflow-hidden ${
                      isOpen
                        ? 'bg-[#12161F] border-[#FF8A00]/60'
                        : 'bg-[#0C0F14] border-white/15 hover:border-white/30'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => togglePolicySection(section.id)}
                      aria-expanded={isOpen}
                      className="w-full p-4 sm:p-6 flex items-center justify-between gap-4 text-left cursor-pointer min-h-[76px]"
                    >
                      <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                        <div className="w-12 h-12 rounded-xl bg-[#FF8A00]/15 border border-[#FF8A00]/35 text-[#FF8A00] flex items-center justify-center shrink-0">
                          <Icon className="w-6 h-6" />
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-lg sm:text-2xl font-bold text-white leading-tight">
                            {section.title}
                          </h2>
                          <div className="text-xs sm:text-sm font-semibold text-[#FF8A00] mt-1 font-mono tabular-nums">
                            {section.pointCountLabel}
                          </div>
                        </div>
                      </div>

                      <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0 text-white">
                        {isOpen ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-4 sm:px-6 pb-5 sm:pb-6 pt-4 border-t border-white/10 bg-[#080A0E]">
                        <ol className="space-y-3">
                          {section.points.map((point, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-3 text-sm sm:text-base text-white/95 leading-relaxed"
                            >
                              <span className="font-mono text-xs sm:text-sm font-bold text-[#FF8A00] mt-1 shrink-0 tabular-nums">
                                {idx + 1}.
                              </span>
                              <span>{point}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Member Declaration */}
            <div className="rounded-2xl bg-[#12161F] border border-[#FF8A00]/40 p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <FileCheck2 className="w-5 h-5 text-[#FF8A00] shrink-0" />
                <h2 className="text-base sm:text-lg font-bold text-white">Member Declaration</h2>
              </div>
              <p className="text-sm sm:text-base text-white/90 leading-relaxed">
                {REGISTRATION_DECLARATION_TEXT}
              </p>

              {/* Mandatory Agreement Checkbox */}
              <label
                className={`w-full p-4 rounded-xl border-2 flex items-start gap-3.5 transition-colors cursor-pointer min-h-[56px] ${
                  termsAccepted
                    ? 'border-[#FF8A00] bg-[#FF8A00]/15 text-white'
                    : 'border-white/20 bg-[#080A0E] hover:border-white/35 text-white/90'
                }`}
              >
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`mt-0.5 w-6 h-6 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${
                    termsAccepted ? 'bg-[#FF8A00] border-[#FF8A00] text-black' : 'bg-[#000000] border-white/40'
                  }`}
                >
                  {termsAccepted && <Check className="w-4 h-4 stroke-[3]" />}
                </span>
                <span className="text-sm sm:text-base font-bold leading-snug text-white">
                  {REGISTRATION_TERMS_CHECKBOX_LABEL}
                </span>
              </label>
            </div>

            {/* Continue Registration Button */}
            <button
              type="submit"
              disabled={loading || !termsAccepted}
              className="w-full min-h-[54px] py-3.5 px-6 rounded-xl bg-[#FF8A00] hover:bg-[#FF9E2C] disabled:bg-white/10 disabled:text-white/40 disabled:cursor-not-allowed text-black text-base font-bold transition-colors cursor-pointer"
            >
              {loading ? 'Saving Policy Acceptance...' : 'Continue Registration'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
