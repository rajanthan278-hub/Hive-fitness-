import { ArrowRight, Check, Clock, ShieldCheck } from 'lucide-react';
import { formatINR } from '../lib/api';
import { MEMBERSHIP_RULES, PLAN_DURATION_OPTIONS, type MembershipPlan } from '../types/gym';
import { PWAInstallButton } from './PWAControls';

interface LandingPageProps {
  plans: MembershipPlan[];
  gymHours: { open: string; close: string };
  gymBrand?: {
    name: string;
    tagline?: string;
    phone?: string;
    email?: string;
    address?: string;
  };
  onOpenPortal: (mode?: 'login' | 'register') => void;
}

export function LandingPage({ plans, gymHours, gymBrand, onOpenPortal }: LandingPageProps) {
  const brandName = gymBrand?.name?.trim() || 'HIVE FITNESS';
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 exact zones */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="font-display text-2xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            {brandName}
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#facilities" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Facilities
            </a>
            <a href="#memberships" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Memberships
            </a>
            <a href="#operations" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              System
            </a>
            <a href="#rules" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Club Rules
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onOpenPortal('login')}
              className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Portal Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="relative bg-slate-950 text-white overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-24 grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-sm font-medium text-amber-400 tracking-wide">
              Strength · Conditioning · Verified Member Tracking
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.05] text-white">
              Structured gym operations built for serious daily training.
            </h1>
            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              Join HIVE FITNESS with instant Member ID onboarding, medical screening, server-verified check-ins, flexible workout sessions, and immutable daily weight tracking.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onOpenPortal('register')}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Register as Member
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenPortal('login')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-200 border border-slate-700 hover:border-slate-500 hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Staff &amp; Admin Login
              </button>
              <PWAInstallButton />
            </div>
            <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center gap-6 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                Open Daily {gymHours.open} – {gymHours.close}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                Role-Protected Medical &amp; Weight Records
              </span>
            </div>
          </div>

          <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-slate-800 bg-slate-900 min-h-[280px] lg:min-h-[420px]">
            <img
              src="/src/assets/images/hero_gym_floor_1796571839608.jpg"
              alt="HIVE FITNESS main strength floor with power racks and calibrated plates"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent pointer-events-none" />
            <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs text-slate-200 font-mono">
              <span>MAIN PERFORMANCE FLOOR</span>
              <span>FLEXIBLE TIMINGS</span>
            </div>
          </div>
        </div>
      </section>

      {/* Facilities Bento Grid */}
      <section id="facilities" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold text-amber-700 tracking-wide mb-1">Training Environment</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900">
              01. Flexible Zones &amp; Drop-In Sessions
            </h2>
          </div>
          <p className="text-sm text-slate-600 max-w-md">
            Members are never locked to a single batch or coach. Train during any open timing or join scheduled floor sessions.
          </p>
        </div>

        <div className="grid md:grid-cols-12 gap-6">
          <div className="md:col-span-7 border border-slate-200 rounded-xl overflow-hidden bg-white flex flex-col">
            <div className="aspect-[4/3] bg-slate-900 overflow-hidden">
              <img
                src="/src/assets/images/training_strength_zone_1796571839425.jpg"
                alt="Strength and turf conditioning zone with kettlebells"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6">
              <h3 className="text-lg font-semibold text-slate-900">Strength &amp; Turf Conditioning</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Calibrated barbell platforms, kettlebell rows, and turf lanes supported by authorized coaching staff throughout club hours.
              </p>
            </div>
          </div>

          <div className="md:col-span-5 border border-slate-200 rounded-xl overflow-hidden bg-white flex flex-col">
            <div className="aspect-[4/3] bg-slate-900 overflow-hidden">
              <img
                src="/src/assets/images/conditioning_studio_card_1796571840630.jpg"
                alt="Group conditioning studio with rowing ergometers"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">Open-Capacity Group Batches</h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  Drop into 2, 10, or 20+ participant conditioning sessions on any day that suits your schedule.
                </p>
              </div>
              <div className="mt-4 pt-4 border-t border-slate-100 text-xs text-slate-500">
                Server-timed attendance · Active membership required for entry
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Membership Plans */}
      <section id="memberships" className="bg-white border-y border-slate-200 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="mb-8">
            <p className="text-xs font-semibold text-amber-700 tracking-wide mb-1">Transparent INR Pricing</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900">
              02. Active Membership Plans
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {plans.map((plan) => {
              const durationMeta = PLAN_DURATION_OPTIONS.find((o) => o.type === plan.duration_type);
              const benefitLines = (plan.benefits || '')
                .split('\n')
                .map((b) => b.trim())
                .filter(Boolean);
              return (
                <div key={plan.id} className="border border-slate-200 rounded-xl p-6 flex flex-col justify-between bg-slate-50/50">
                  <div>
                    <div className="text-xs font-semibold text-amber-700">
                      {durationMeta?.label ?? `${plan.duration_days} Days`}
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <h3 className="text-lg font-semibold text-slate-900">{plan.name}</h3>
                      <span className="font-mono text-xs text-slate-500 tabular-nums">{plan.duration_days}d</span>
                    </div>
                    <div className="mt-4 font-display text-4xl font-bold text-slate-900 tabular-nums">
                      {formatINR(plan.price)}
                    </div>
                    <p className="mt-3 text-sm text-slate-600 leading-relaxed">{plan.description}</p>
                    <ul className="mt-5 space-y-2 text-xs text-slate-700 border-t border-slate-200 pt-4">
                      {benefitLines.length > 0 ? (
                        benefitLines.map((b, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <Check className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                            <span>{b}</span>
                          </li>
                        ))
                      ) : (
                        <>
                          <li className="flex items-center gap-2">
                            <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            Flexible gym floor &amp; batch access
                          </li>
                          <li className="flex items-center gap-2">
                            <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            Daily weight &amp; attendance portal
                          </li>
                        </>
                      )}
                      <li className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        {plan.freeze_allowed
                          ? `Up to ${plan.max_freeze_days} freeze days (with Admin approval)`
                          : 'No freeze allowance on this plan'}
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenPortal('register')}
                    className="mt-6 w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                  >
                    Select Plan in Onboarding
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Role Architecture */}
      <section id="operations" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 w-full">
        <div className="mb-8">
          <p className="text-xs font-semibold text-amber-700 tracking-wide mb-1">Three-Role Access Control</p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900">
            03. Dedicated Member, Staff &amp; Admin Portals
          </h2>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          <div className="border border-slate-200 rounded-xl bg-white p-6">
            <h3 className="text-base font-semibold text-slate-900">Member Portal</h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Self-registration with auto-generated sequential ID, 10-question medical disclosure, rules acceptance, payment &amp; receipts, server check-in, and immutable daily weight tracking.
            </p>
          </div>
          <div className="border border-slate-200 rounded-xl bg-white p-6">
            <h3 className="text-base font-semibold text-slate-900">Staff Portal (Includes Trainers)</h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Automatic server In-Time on login, shift check-out, leave &amp; permission requests, flexible batch coordination, and privacy-scoped member weight progress graphs.
            </p>
          </div>
          <div className="border border-slate-200 rounded-xl bg-white p-6">
            <h3 className="text-base font-semibold text-slate-900">Admin Controller</h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Full operational oversight: Staff provisioning, medical compliance review, payment verification, freeze/leave approvals, targeted notifications, reports, and tamper-evident audit logs.
            </p>
          </div>
        </div>
      </section>

      {/* Membership Rules */}
      <section id="rules" className="bg-white border-t border-slate-200 py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <p className="text-xs font-semibold text-amber-700 tracking-wide mb-1">Club Governance</p>
          <h2 className="font-display text-3xl font-bold text-slate-900 mb-6">
            Membership Rules &amp; Compliance
          </h2>
          <ol className="space-y-3 border border-slate-200 rounded-xl p-6 bg-slate-50">
            {MEMBERSHIP_RULES.map((rule, idx) => (
              <li key={idx} className="flex items-start gap-3 text-sm text-slate-700">
                <span className="font-mono text-xs font-semibold text-amber-700 mt-0.5 tabular-nums">{idx + 1}.</span>
                <span>{rule}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <footer className="mt-auto border-t border-slate-200 bg-slate-950 text-slate-400 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <span className="font-display text-base font-bold text-white tracking-tight">{brandName}</span>
          <span>
            Hours: {gymHours.open} – {gymHours.close}
            {gymBrand?.phone ? ` · ${gymBrand.phone}` : ''}
            {gymBrand?.email ? ` · ${gymBrand.email}` : ''}
            {' · Server-Verified Operations'}
          </span>
        </div>
      </footer>
    </div>
  );
}
