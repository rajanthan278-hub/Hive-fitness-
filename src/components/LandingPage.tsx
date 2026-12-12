import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  Instagram,
  Mail,
  Menu,
  MessageCircle,
  Phone,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import type { PublicReview, PublicTrainer } from '../App';
import { MEMBERSHIP_RULES, REGISTRATION_POLICY_SECTIONS } from '../types/gym';
import { HiveLogo } from './HiveLogo';
import { PWAInstallButton } from './PWAControls';

interface LandingPageProps {
  settings: Record<string, string>;
  publicTrainers: PublicTrainer[];
  publicReviews: PublicReview[];
  onOpenPortal: (mode?: 'login' | 'register') => void;
}

const PROGRAMS = [
  {
    num: '01',
    title: 'BODY TRANSFORMATION',
    desc: 'Work towards your ideal physique with structured workouts and sustainable lifestyle habits.',
  },
  {
    num: '02',
    title: 'FAT LOSS JOURNEY',
    desc: 'Reduce excess body fat while maintaining strength, energy, and overall fitness.',
  },
  {
    num: '03',
    title: 'MUSCLE DEVELOPMENT',
    desc: 'Build strength, improve muscle definition, and develop a stronger physique.',
  },
  {
    num: '04',
    title: 'METABOLIC FITNESS',
    desc: 'Improve physical fitness, support metabolic health, and develop healthier daily habits.',
  },
  {
    num: '05',
    title: "WOMEN'S FITNESS",
    desc: "Fitness support for women's strength, weight management, and hormonal wellness.",
  },
  {
    num: '06',
    title: 'LIFESTYLE RESET',
    desc: 'Build better habits through movement, nutrition, consistency, and self-discipline.',
  },
];

const HEALTH_CONDITIONS = [
  'Diabetes',
  'High Blood Pressure',
  'PCOD / PCOS',
  'Obesity',
  'High Cholesterol',
  'Thyroid-Related Weight Issues',
  'Fatty Liver',
  'Heart Health',
  'Stress & Anxiety',
  'Joint Mobility',
  'Muscle Weakness',
  'Sleep Quality',
];

const WHY_CHOOSE_ITEMS = [
  'Goal-Based Fitness Guidance',
  'Structured Workout Programs',
  'Weight Loss & Fat Loss Support',
  'Muscle Building Guidance',
  'Healthy Lifestyle Coaching',
  'Nutrition Guidance',
  'Consistent Progress Tracking',
  'Supportive Fitness Community',
];

function cleanDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits || '919361370780';
}

function cleanInstagramHandle(raw: string): string {
  return raw.replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/+$/, '') || '_hivefit';
}

export function LandingPage({
  settings,
  publicTrainers,
  publicReviews,
  onOpenPortal,
}: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [policyModal, setPolicyModal] = useState<'terms' | 'privacy' | null>(null);

  const brandName = settings.gym_name?.trim() || 'HIVE FITNESS';
  const mainTagline = settings.gym_tagline?.trim() || "DON'T JUST GET FIT. BECOME UNSTOPPABLE.";
  const brandSlogan = settings.gym_slogan?.trim() || 'BUILT BY DISCIPLINE. UNITED BY FITNESS.';
  const heroHeading = settings.site_hero_heading?.trim() || 'YOUR FITNESS. YOUR RULES. YOUR TRANSFORMATION.';
  const heroBody =
    settings.site_hero_body?.trim() ||
    "Welcome to HIVE FITNESS – where your journey towards a stronger body, healthier lifestyle, and greater confidence begins. We believe fitness is more than just exercise. It's about building discipline, developing healthy habits, and becoming the best version of yourself.";
  const aboutTitle = settings.site_about_title?.trim() || 'THE HIVE MOVEMENT';
  const aboutBody =
    settings.site_about_body?.trim() ||
    'We are building a fitness community that inspires people to transform their bodies and improve their lifestyles. Whether your goal is weight loss, fat loss, muscle building, or better health, we help you move towards your goals with consistency and dedication.';

  const openTime = settings.gym_open_time || '05:30';
  const closeTime = settings.gym_close_time || '22:30';
  const phoneDisplay = settings.gym_phone?.trim() || '9361370780';
  const whatsappDisplay = settings.gym_whatsapp?.trim() || phoneDisplay;
  const instagramDisplay = settings.gym_instagram?.trim() || '@_hivefit';
  const emailDisplay = settings.gym_email?.trim() || 'hivefitnesscenter@gmail.com';
  const addressDisplay = settings.gym_address?.trim() || 'HIVE FITNESS Training Floor';

  const phoneHref = `tel:+${cleanDigits(phoneDisplay)}`;
  const whatsappHref = `https://wa.me/${cleanDigits(whatsappDisplay)}`;
  const instagramSlug = cleanInstagramHandle(instagramDisplay);
  const instagramHref = `https://www.instagram.com/${instagramSlug}/`;
  const emailHref = `mailto:${emailDisplay}`;

  const showAbout = settings.site_show_about !== 'false';
  const showPrograms = settings.site_show_programs !== 'false';
  const showHealthWellness = settings.site_show_health_wellness !== 'false';
  const showWhyChoose = settings.site_show_why_choose !== 'false';
  const showFaqs = settings.site_show_faqs !== 'false';
  const showContact = settings.site_show_contact !== 'false';
  const showPolicies = settings.site_show_policies !== 'false';
  const showVerifiedTrainers = settings.site_show_trainers === 'true' && publicTrainers.length > 0;
  const showVerifiedReviews = settings.site_show_reviews === 'true' && publicReviews.length > 0;

  const faqs = useMemo(() => {
    try {
      const parsed = JSON.parse(settings.site_faqs_json || '[]');
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter((x) => x && typeof x.q === 'string' && typeof x.a === 'string') as Array<{
          q: string;
          a: string;
        }>;
      }
    } catch {
      // fallback below
    }
    return [
      {
        q: 'How do I join HIVE FITNESS and activate my membership?',
        a: 'Register with your personal details, complete your initial health disclosure, accept the club rules, and select a plan inside your Member Portal.',
      },
      {
        q: 'What are the official opening hours?',
        a: `HIVE FITNESS is open daily from ${openTime} to ${closeTime}.`,
      },
    ];
  }, [settings.site_faqs_json, openTime, closeTime]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#050811] text-slate-100 flex flex-col">
        {/* Top Bar Contract: 3 Exact Zones */}
        <header className="sticky top-0 z-40 bg-[#070B14]/92 backdrop-blur-md border-b border-white/[0.08]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
            <a href="#home" aria-label={brandName} className="whitespace-nowrap shrink-0">
              <HiveLogo brandName={brandName} size="sm" />
            </a>

            <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-300">
              <a href="#home" className="hover:text-[#FF8A00] transition-colors whitespace-nowrap shrink-0">
                Home
              </a>
              <a href="#about" className="hover:text-[#FF8A00] transition-colors whitespace-nowrap shrink-0">
                About
              </a>
              <a href="#programs" className="hover:text-[#FF8A00] transition-colors whitespace-nowrap shrink-0">
                Programs
              </a>
              <a href="#health-wellness" className="hover:text-[#FF8A00] transition-colors whitespace-nowrap shrink-0">
                Health &amp; Wellness
              </a>
              <a href="#contact" className="hover:text-[#FF8A00] transition-colors whitespace-nowrap shrink-0">
                Contact
              </a>
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onOpenPortal('login')}
                className="px-4 py-2 text-xs sm:text-sm font-bold text-[#050811] bg-gradient-to-r from-[#FF8A00] to-[#F59E0B] hover:from-[#ff961a] hover:to-[#fbbf24] rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Portal Sign In
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Toggle navigation menu"
                className="lg:hidden p-2 rounded-lg border border-white/10 bg-white/[0.04] text-slate-200 hover:text-white cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <div className="lg:hidden border-t border-white/[0.08] bg-[#070B14] px-4 py-3 flex flex-col gap-2 text-sm">
              {[
                { href: '#home', label: 'Home' },
                { href: '#about', label: 'About' },
                { href: '#programs', label: 'Programs' },
                { href: '#health-wellness', label: 'Health & Wellness' },
                { href: '#contact', label: 'Contact' },
              ].map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2 text-slate-200 hover:text-[#FF8A00] font-medium"
                >
                  {link.label}
                </a>
              ))}
            </div>
          )}
        </header>

        {/* 1. HERO SECTION */}
        <section id="home" className="relative overflow-hidden border-b border-white/[0.08]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex flex-col justify-center space-y-5"
            >
              <div className="text-xs sm:text-sm font-semibold tracking-[0.18em] text-[#FF8A00] uppercase">
                {mainTagline}
              </div>

              <h1 className="font-display font-bold tracking-tight leading-[0.98] text-white text-[clamp(2.4rem,4.8vw,4.15rem)]">
                {heroHeading}
              </h1>

              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                {heroBody}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenPortal('register')}
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold bg-gradient-to-r from-[#FF8A00] to-[#F59E0B] hover:from-[#ff961a] hover:to-[#fbbf24] text-[#050811] rounded-xl shadow-[0_12px_32px_rgba(255,138,0,0.28)] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  START YOUR JOURNEY TODAY
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#programs"
                  className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-medium text-slate-200 border border-white/15 hover:border-[#FF8A00]/60 hover:text-white rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Explore Programs
                </a>
                <PWAInstallButton />
              </div>

              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
                <span className="font-semibold text-amber-300 tracking-wide">{brandSlogan}</span>
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-[#FF8A00]" />
                  Open Daily {openTime} – {closeTime}
                </span>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-white/10 bg-gradient-to-br from-[#0B1222] via-[#091020] to-[#050811] min-h-[280px] lg:min-h-[400px] p-8 sm:p-10 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-4">
                <HiveLogo brandName={brandName} size="md" />
                <span className="text-[11px] font-mono tracking-widest text-[#FF8A00] uppercase">
                  {openTime} – {closeTime}
                </span>
              </div>

              <div className="my-auto py-8 space-y-3">
                <div className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                  {brandSlogan}
                </div>
                <div className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight leading-tight">
                  {mainTagline}
                </div>
                <p className="text-sm text-slate-300 leading-relaxed max-w-md">
                  Structured strength, fat loss, metabolic conditioning, and daily accountability in a focused community environment.
                </p>
              </div>

              <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-300">
                <span>STRENGTH · METABOLIC · LIFESTYLE</span>
                <span className="text-[#FF8A00]">{addressDisplay}</span>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 2. ABOUT HIVE FITNESS */}
        {showAbout && (
          <section id="about" className="border-b border-white/[0.08] bg-[#080D19] py-16 lg:py-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="max-w-4xl space-y-4">
                <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                  About {brandName}
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight">
                  {aboutTitle}
                </h2>
                <p className="text-base sm:text-lg text-slate-300 leading-relaxed">{aboutBody}</p>
                <div className="pt-2 flex flex-wrap items-center gap-6 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#FF8A00]" />
                    Server-Verified Attendance &amp; Progress Logs
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#FF8A00]" />
                    Flexible Daily Training Windows
                  </span>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 3. WHAT WE HELP YOU ACHIEVE (PROGRAMS) */}
        {showPrograms && (
          <section id="programs" className="border-b border-white/[0.08] py-16 lg:py-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase mb-1">
                    Structured Transformation Pillars
                  </p>
                  <h2 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight">
                    What We Help You Achieve
                  </h2>
                </div>
                <p className="text-sm text-slate-400 max-w-md">
                  Focused programming tailored to fat loss, lean strength, metabolic resilience, women’s wellness, and daily consistency.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {PROGRAMS.map((item) => (
                  <div
                    key={item.num}
                    className="bg-[#0B1222] border border-white/[0.08] hover:border-[#FF8A00]/45 rounded-xl p-6 transition-colors flex flex-col justify-between"
                  >
                    <div>
                      <div className="font-mono text-sm font-bold text-[#FF8A00] tabular-nums">{item.num}.</div>
                      <h3 className="mt-2 font-display text-2xl font-bold text-white tracking-wide">
                        {item.title}
                      </h3>
                      <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 4. HEALTH & WELLNESS */}
        {showHealthWellness && (
          <section id="health-wellness" className="border-b border-white/[0.08] bg-[#080D19] py-16 lg:py-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
              <div className="grid lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-5 space-y-4">
                  <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                    Health &amp; Wellness Support
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
                    Regular fitness and healthy lifestyle habits can help manage and improve:
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Consistent resistance training, cardiovascular movement, sleep discipline, and balanced nutrition actively support daily metabolic function, strength, and quality of life.
                  </p>
                  <p className="text-xs text-slate-400 border-t border-white/[0.08] pt-4 leading-relaxed">
                    Wellness Notice: Structured exercise supports long-term health management and physical resilience alongside guidance from a qualified healthcare professional—fitness programs are not a medical cure or clinical treatment.
                  </p>
                </div>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                  {HEALTH_CONDITIONS.map((cond) => (
                    <div
                      key={cond}
                      className="bg-[#0B1222] border border-white/[0.08] rounded-xl px-4 py-3.5 flex items-center gap-2.5 text-sm font-medium text-slate-200"
                    >
                      <Check className="w-4 h-4 text-[#FF8A00] shrink-0" />
                      <span>{cond}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}


        {/* 6. WHY CHOOSE HIVE FITNESS & COMMUNITY */}
        {showWhyChoose && (
          <section id="why-choose" className="border-b border-white/[0.08] bg-[#080D19] py-16 lg:py-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
              <div className="grid lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-5 space-y-3">
                  <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                    Why Choose Us
                  </p>
                  <h2 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight">
                    WHY CHOOSE {brandName}?
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Every detail is built around discipline, steady habit formation, measurable weight and workout logs, and an encouraging training floor.
                  </p>
                </div>

                <div className="lg:col-span-7 grid sm:grid-cols-2 gap-3.5">
                  {WHY_CHOOSE_ITEMS.map((reason) => (
                    <div
                      key={reason}
                      className="bg-[#0B1222] border border-white/[0.08] rounded-xl p-4 flex items-center gap-3 text-sm font-medium text-white"
                    >
                      <Check className="w-4 h-4 text-[#FF8A00] shrink-0" />
                      <span>{reason}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Community Banner */}
              <div className="bg-gradient-to-r from-[#0F172A] via-[#131C31] to-[#0B1222] border border-[#FF8A00]/25 rounded-2xl p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                    JOIN THE HIVE COMMUNITY
                  </div>
                  <h3 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight">
                    ONE COMMUNITY. ONE MINDSET. ENDLESS POSSIBILITIES.
                  </h3>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    Be part of a community that motivates you to stay active, build discipline, and achieve your fitness goals.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPortal('register')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-bold bg-gradient-to-r from-[#FF8A00] to-[#F59E0B] hover:from-[#ff961a] hover:to-[#fbbf24] text-[#050811] rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Join {brandName}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </section>
        )}


        {/* 8. OPTIONAL VERIFIED TRAINERS & REVIEWS (STRICTLY HIDDEN UNLESS ADMIN ENABLES WITH REAL DB RECORDS) */}
        {showVerifiedTrainers && (
          <section id="trainers" className="border-b border-white/[0.08] bg-[#080D19] py-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
              <div>
                <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase mb-1">
                  Verified Floor Coaching
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">Club Coaching Staff</h2>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {publicTrainers.map((tr) => (
                  <div key={tr.id} className="bg-[#0B1222] border border-white/[0.08] rounded-xl p-6 space-y-2">
                    <div className="text-xs font-mono text-[#FF8A00]">{tr.staff_code}</div>
                    <h3 className="text-lg font-bold text-white">{tr.name}</h3>
                    <div className="text-xs font-medium text-amber-300">{tr.role_title}</div>
                    {tr.responsibilities && (
                      <p className="text-xs text-slate-300 pt-2 border-t border-white/[0.06] leading-relaxed">
                        {tr.responsibilities}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {showVerifiedReviews && (
          <section id="reviews" className="border-b border-white/[0.08] py-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
              <div>
                <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase mb-1">
                  Verified Member Feedback
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">Member Reviews</h2>
              </div>
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
                {publicReviews.map((rev) => (
                  <div key={rev.id} className="bg-[#0B1222] border border-white/[0.08] rounded-xl p-6 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">{rev.full_name}</span>
                      <span className="inline-flex items-center gap-1 font-mono text-amber-300 tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        {rev.overall_rating}/5
                      </span>
                    </div>
                    {rev.written_review && (
                      <p className="text-sm text-slate-300 leading-relaxed">{rev.written_review}</p>
                    )}
                    <div className="text-[11px] font-mono text-slate-500">{rev.review_date}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 9. FAQs */}
        {showFaqs && faqs.length > 0 && (
          <section id="faqs" className="border-b border-white/[0.08] bg-[#080D19] py-16 lg:py-20">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
              <div className="text-center space-y-2">
                <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                  Answers &amp; Club Information
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight">
                  Frequently Asked Questions
                </h2>
              </div>

              <div className="space-y-3">
                {faqs.map((faq, idx) => {
                  const isOpen = openFaqIdx === idx;
                  return (
                    <div key={idx} className="bg-[#0B1222] border border-white/[0.08] rounded-xl overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                        className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left text-sm sm:text-base font-semibold text-white hover:text-[#FF8A00] transition-colors cursor-pointer"
                      >
                        <span>{faq.q}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#FF8A00] shrink-0 transition-transform duration-150 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="px-5 pb-4 text-sm text-slate-300 leading-relaxed border-t border-white/[0.06] pt-3">
                          {faq.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* 10. CONTACT US, OPENING HOURS & FINAL CTA */}
        {showContact && (
          <section id="contact" className="py-16 lg:py-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
              <div className="grid lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-5 space-y-4">
                  <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                    Contact Us
                  </p>
                  <h2 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight">
                    LET&apos;S CONNECT!
                  </h2>
                  <p className="text-base text-slate-300 leading-relaxed">
                    Have questions about our programs? Contact {brandName} and take your first step towards transformation.
                  </p>
                  <div className="bg-[#0B1222] border border-white/[0.08] rounded-xl p-4 space-y-1 text-xs">
                    <div className="font-semibold text-[#FF8A00]">Opening Hours</div>
                    <div className="font-mono text-sm font-bold text-white tabular-nums">
                      Daily {openTime} – {closeTime}
                    </div>
                    <div className="text-slate-400">{addressDisplay}</div>
                  </div>
                </div>

                <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
                  <a
                    href={phoneHref}
                    className="bg-[#0B1222] border border-white/[0.08] hover:border-[#FF8A00] rounded-xl p-5 flex items-start gap-4 transition-colors"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#FF8A00]/15 text-[#FF8A00] flex items-center justify-center shrink-0">
                      <Phone className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs text-slate-400">Call Mobile</div>
                      <div className="font-mono text-base font-bold text-white mt-0.5 tabular-nums">
                        {phoneDisplay}
                      </div>
                      <div className="text-xs text-[#FF8A00] mt-1 font-medium">Tap to call directly</div>
                    </div>
                  </a>

                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-[#0B1222] border border-white/[0.08] hover:border-emerald-400/70 rounded-xl p-5 flex items-start gap-4 transition-colors"
                  >
                    <div className="w-10 h-10 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                      <MessageCircle className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs text-slate-400">WhatsApp</div>
                      <div className="font-mono text-base font-bold text-white mt-0.5 tabular-nums">
                        {whatsappDisplay}
                      </div>
                      <div className="text-xs text-emerald-400 mt-1 font-medium">Message on WhatsApp</div>
                    </div>
                  </a>

                  <a
                    href={instagramHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-[#0B1222] border border-white/[0.08] hover:border-[#FF8A00] rounded-xl p-5 flex items-start gap-4 transition-colors"
                  >
                    <div className="w-10 h-10 rounded-lg bg-amber-500/15 text-amber-300 flex items-center justify-center shrink-0">
                      <Instagram className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs text-slate-400">Instagram</div>
                      <div className="font-mono text-base font-bold text-white mt-0.5 truncate">
                        {instagramDisplay}
                      </div>
                      <div className="text-xs text-amber-300 mt-1 font-medium">Follow @_hivefit</div>
                    </div>
                  </a>

                  <a
                    href={emailHref}
                    className="bg-[#0B1222] border border-white/[0.08] hover:border-[#FF8A00] rounded-xl p-5 flex items-start gap-4 transition-colors"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#FF8A00]/15 text-[#FF8A00] flex items-center justify-center shrink-0">
                      <Mail className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs text-slate-400">Email</div>
                      <div className="text-sm font-bold text-white mt-0.5 break-all">{emailDisplay}</div>
                      <div className="text-xs text-[#FF8A00] mt-1 font-medium">Send us an email</div>
                    </div>
                  </a>
                </div>
              </div>

              {/* FINAL TRANSFORMATION SECTION */}
              <div className="bg-gradient-to-br from-[#0F172A] via-[#0B1222] to-[#070B14] border border-white/10 rounded-2xl p-8 sm:p-12 text-center space-y-5">
                <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                  {brandName} – {brandSlogan}
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight max-w-3xl mx-auto">
                  YOUR TRANSFORMATION STARTS WITH ONE DECISION.
                </h2>
                <p className="text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
                  Stop waiting for the perfect day. Start building the body, strength, and lifestyle you deserve.
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenPortal('register')}
                    className="inline-flex items-center gap-2 px-7 py-3.5 text-sm font-bold bg-gradient-to-r from-[#FF8A00] to-[#F59E0B] hover:from-[#ff961a] hover:to-[#fbbf24] text-[#050811] rounded-xl shadow-[0_12px_32px_rgba(255,138,0,0.28)] transition-all cursor-pointer"
                  >
                    START YOUR JOURNEY TODAY
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPortal('login')}
                    className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white border border-white/15 hover:border-[#FF8A00]/60 rounded-xl transition-colors cursor-pointer"
                  >
                    Member &amp; Staff Login
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* FOOTER */}
        <footer className="mt-auto border-t border-white/[0.08] bg-[#040710] py-8 text-xs text-slate-400">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <HiveLogo brandName={brandName} size="sm" />
              <span className="text-slate-600">·</span>
              <span>{brandSlogan}</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-5">
              <span className="font-mono tabular-nums">
                Hours: {openTime} – {closeTime}
              </span>
              {showPolicies && (
                <>
                  <button
                    type="button"
                    onClick={() => setPolicyModal('terms')}
                    className="hover:text-[#FF8A00] transition-colors cursor-pointer"
                  >
                    Terms &amp; Conditions
                  </button>
                  <button
                    type="button"
                    onClick={() => setPolicyModal('privacy')}
                    className="hover:text-[#FF8A00] transition-colors cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                </>
              )}
            </div>
          </div>
        </footer>


        {/* Terms & Conditions / Privacy Policy Modal */}
        {policyModal && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="max-w-2xl w-full bg-[#0B1222] border border-white/15 rounded-2xl p-6 space-y-4 max-h-[85vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
                <h3 className="font-display text-2xl font-bold text-white">
                  {policyModal === 'terms' ? `${brandName} — Terms & Conditions` : `${brandName} — Privacy Policy`}
                </h3>
                <button
                  type="button"
                  onClick={() => setPolicyModal(null)}
                  className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {policyModal === 'terms' ? (
                <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
                  {settings.terms_and_conditions_text && (
                    <p className="p-4 rounded-xl bg-[#070B14] border border-white/[0.08] text-slate-200">
                      {settings.terms_and_conditions_text}
                    </p>
                  )}
                  <ol className="space-y-2.5 list-decimal pl-5">
                    {MEMBERSHIP_RULES.map((rule, i) => (
                      <li key={i}>{rule}</li>
                    ))}
                  </ol>
                </div>
              ) : (
                <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
                  {settings.privacy_policy_text && (
                    <p className="p-4 rounded-xl bg-[#070B14] border border-white/[0.08] text-slate-200">
                      {settings.privacy_policy_text}
                    </p>
                  )}
                  <ol className="space-y-2.5 list-decimal pl-5">
                    {(REGISTRATION_POLICY_SECTIONS.find((s) => s.id === 'privacy')?.points || []).map(
                      (pt: string, i: number) => (
                        <li key={i}>{pt}</li>
                      )
                    )}
                  </ol>
                </div>
              )}

              <div className="pt-3 border-t border-white/[0.08] flex justify-end">
                <button
                  type="button"
                  onClick={() => setPolicyModal(null)}
                  className="px-4 py-2 text-xs font-bold bg-[#FF8A00] text-[#050811] rounded-lg cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
