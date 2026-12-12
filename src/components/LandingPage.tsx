import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Compass,
  Instagram,
  Mail,
  Menu,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { HIVE_LOGO_SRC, HiveLogo } from './HiveLogo';

interface LandingPageProps {
  settings: Record<string, string>;
}

const FITNESS_GOALS = [
  {
    num: '01',
    title: 'WEIGHT LOSS & FAT MANAGEMENT',
    desc: 'Build realistic movement and daily routine habits focused on sustainable weight management and lasting energy.',
  },
  {
    num: '02',
    title: 'BODY TRANSFORMATION',
    desc: 'Stay committed over time to reshape your physique through steady consistency, patience, and disciplined choices.',
  },
  {
    num: '03',
    title: 'STRENGTH & MUSCLE BUILDING',
    desc: 'Develop foundational physical strength, better posture, and functional muscle tone at a safe, steady pace.',
  },
  {
    num: '04',
    title: 'METABOLIC FITNESS & STAMINA',
    desc: 'Improve everyday cardiovascular endurance, stamina, and active metabolic wellness through consistent physical activity.',
  },
  {
    num: '05',
    title: "WOMEN'S FITNESS & WELLNESS",
    desc: "Encourage women's physical strength, confidence, energy balance, and sustainable weight management habits.",
  },
  {
    num: '06',
    title: 'LIFESTYLE RESET',
    desc: 'Replace sedentary routines with purposeful daily movement, mindful hydration, better rest, and personal discipline.',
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
  'Honest, Realistic Approach',
  'Discipline-First Mindset',
  'Beginner-Friendly Encouragement',
  'Weight Loss & Lifestyle Focus',
  'Strength & Stamina Priorities',
  'Supportive Community Spirit',
  'Zero Shortcuts, Zero Hype',
  'Transparent Pre-Launch Journey',
];

function cleanDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits || '919361370780';
}

function cleanInstagramHandle(raw: string): string {
  return raw.replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/+$/, '') || '_hivefit';
}

export function LandingPage({ settings }: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const brandName = settings.gym_name?.trim() || 'HIVE FITNESS';
  const mainTagline = settings.gym_tagline?.trim() || "DON'T JUST GET FIT. BECOME UNSTOPPABLE.";
  const brandSlogan = settings.gym_slogan?.trim() || 'BUILT BY DISCIPLINE. UNITED BY FITNESS.';
  const heroHeading = settings.site_hero_heading?.trim() || 'YOUR FITNESS. YOUR DISCIPLINE. YOUR NEW BEGINNING.';
  const heroBody =
    settings.site_hero_body?.trim() ||
    'Welcome to HIVE FITNESS — a new fitness brand preparing to launch. Built around discipline, realistic habits, and sustainable weight management, we are shaping a supportive path toward a stronger body and healthier lifestyle.';
  const aboutTitle = settings.site_about_title?.trim() || 'THE HIVE MOVEMENT';
  const aboutBody =
    settings.site_about_body?.trim() ||
    'HIVE FITNESS is a newly launching fitness brand created to inspire consistency, purposeful movement, and healthier daily living. As we prepare to begin our operations, our focus is clear: to build an honest, encouraging community centered on weight loss support, strength, and sustainable lifestyle habits.';

  const phoneDisplay = settings.gym_phone?.trim() || '9361370780';
  const whatsappDisplay = settings.gym_whatsapp?.trim() || phoneDisplay;
  const instagramDisplay = settings.gym_instagram?.trim() || '@_hivefit';
  const emailDisplay = settings.gym_email?.trim() || 'hivefitnesscenter@gmail.com';

  const phoneHref = `tel:+${cleanDigits(phoneDisplay)}`;
  const whatsappHref = `https://wa.me/${cleanDigits(whatsappDisplay)}`;
  const instagramSlug = cleanInstagramHandle(instagramDisplay);
  const instagramHref = `https://www.instagram.com/${instagramSlug}/`;
  const emailHref = `mailto:${emailDisplay}`;

  const showAbout = settings.site_show_about !== 'false';
  const showMissionVision = settings.site_show_mission_vision !== 'false';
  const showPrograms = settings.site_show_programs !== 'false';
  const showHealthWellness = settings.site_show_health_wellness !== 'false';
  const showWhyChoose = settings.site_show_why_choose !== 'false';
  const showFaqs = settings.site_show_faqs !== 'false';
  const showContact = settings.site_show_contact !== 'false';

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
        q: 'Has HIVE FITNESS started operations yet?',
        a: 'HIVE FITNESS is currently in our initial brand launch stage and has not begun active operations yet. Follow @_hivefit on Instagram or message us on WhatsApp for launch announcements.',
      },
      {
        q: 'What fitness goals will HIVE FITNESS focus on?',
        a: 'We are building our brand around sustainable weight loss, body transformation, strength development, metabolic stamina, women’s wellness, and everyday lifestyle discipline.',
      },
      {
        q: 'How can I contact HIVE FITNESS or stay updated?',
        a: `You can reach us directly by phone or WhatsApp at ${phoneDisplay}, follow ${instagramDisplay} on Instagram, or email ${emailDisplay}.`,
      },
    ];
  }, [settings.site_faqs_json, phoneDisplay, instagramDisplay, emailDisplay]);

  const navLinks = [
    { href: '#home', label: 'Home' },
    ...(showAbout ? [{ href: '#about', label: 'About' }] : []),
    ...(showMissionVision ? [{ href: '#mission-vision', label: 'Mission & Vision' }] : []),
    ...(showPrograms ? [{ href: '#fitness-goals', label: 'Fitness Goals' }] : []),
    ...(showHealthWellness ? [{ href: '#health-wellness', label: 'Health & Wellness' }] : []),
    ...(showWhyChoose ? [{ href: '#why-choose', label: 'Why Choose Us' }] : []),
    ...(showFaqs ? [{ href: '#faqs', label: 'FAQ' }] : []),
    ...(showContact ? [{ href: '#contact', label: 'Contact' }] : []),
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#050811] text-slate-100 flex flex-col">
        {/* Top Bar Navigation */}
        <header className="sticky top-0 z-40 bg-[#070B14]/95 backdrop-blur-md border-b border-white/[0.08]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <a href="#home" aria-label={brandName} className="whitespace-nowrap shrink-0">
              <HiveLogo brandName={brandName} size="sm" />
            </a>

            <nav className="hidden xl:flex items-center gap-5 text-xs font-medium text-slate-300">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="hover:text-[#FF8A00] transition-colors whitespace-nowrap shrink-0"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href="#contact"
                className="px-4 py-2 text-xs sm:text-sm font-bold text-[#050811] bg-gradient-to-r from-[#FF8A00] to-[#F59E0B] hover:from-[#ff961a] hover:to-[#fbbf24] rounded-lg transition-all duration-150 whitespace-nowrap shrink-0"
              >
                Connect With Us
              </a>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Toggle navigation menu"
                className="xl:hidden p-2 rounded-lg border border-white/10 bg-white/[0.04] text-slate-200 hover:text-white cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <div className="xl:hidden border-t border-white/[0.08] bg-[#070B14] px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2 px-2 rounded-lg text-slate-200 hover:text-[#FF8A00] hover:bg-white/[0.03] font-medium"
                >
                  {link.label}
                </a>
              ))}
            </div>
          )}
        </header>

        {/* 1. HOME (HERO SECTION) */}
        <section id="home" className="relative overflow-hidden border-b border-white/[0.08]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex flex-col justify-center space-y-5"
            >
              <div className="text-xs sm:text-sm font-semibold tracking-[0.18em] text-[#FF8A00] uppercase">
                LAUNCHING SOON · {mainTagline}
              </div>

              <h1 className="font-display font-bold tracking-tight leading-[0.98] text-white text-[clamp(2.35rem,4.7vw,4.1rem)]">
                {heroHeading}
              </h1>

              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">{heroBody}</p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href="#contact"
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold bg-gradient-to-r from-[#FF8A00] to-[#F59E0B] hover:from-[#ff961a] hover:to-[#fbbf24] text-[#050811] rounded-xl shadow-[0_12px_32px_rgba(255,138,0,0.28)] transition-all duration-150 whitespace-nowrap shrink-0"
                >
                  Connect With Us
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="#fitness-goals"
                  className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-medium text-slate-200 border border-white/15 hover:border-[#FF8A00]/60 hover:text-white rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Explore Fitness Goals
                </a>
              </div>

              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
                <span className="font-semibold text-amber-300 tracking-wide">{brandSlogan}</span>
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <Sparkles className="w-3.5 h-3.5 text-[#FF8A00]" />
                  Initial Brand Launch Stage
                </span>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-[#FF8A00]/25 bg-gradient-to-br from-[#0B1222] via-[#091020] to-[#050811] p-5 sm:p-7 flex flex-col justify-between gap-5 shadow-[0_18px_48px_rgba(0,0,0,0.45)]"
            >
              <div className="rounded-xl overflow-hidden border border-[#FF8A00]/30 bg-black">
                <img
                  src={HIVE_LOGO_SRC}
                  alt="HIVE FITNESS Weight Loss official brand logo"
                  className="w-full aspect-[3/2] object-cover"
                />
              </div>

              <div className="space-y-1.5 px-1">
                <div className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                  {brandSlogan}
                </div>
                <div className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight leading-tight">
                  {mainTagline}
                </div>
              </div>

              <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-300 px-1">
                <span>WEIGHT LOSS · STRENGTH · WELLNESS</span>
                <span className="text-[#FF8A00]">Launching Soon</span>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 2. ABOUT HIVE FITNESS */}
        {showAbout && (
          <section id="about" className="border-b border-white/[0.08] bg-[#080D19] py-16 lg:py-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
              <div className="max-w-4xl space-y-4">
                <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                  About {brandName}
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight">
                  {aboutTitle}
                </h2>
                <p className="text-base sm:text-lg text-slate-300 leading-relaxed">{aboutBody}</p>
              </div>

              <div className="grid sm:grid-cols-3 gap-4 pt-2">
                <div className="bg-[#0B1222] border border-white/[0.08] rounded-xl p-5 space-y-1.5">
                  <div className="text-xs font-semibold tracking-wider text-[#FF8A00] uppercase">Stage</div>
                  <div className="text-base font-bold text-white">Pre-Launch Preparation</div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Operations have not begun yet—we are carefully preparing our foundation before opening.
                  </p>
                </div>
                <div className="bg-[#0B1222] border border-white/[0.08] rounded-xl p-5 space-y-1.5">
                  <div className="text-xs font-semibold tracking-wider text-[#FF8A00] uppercase">Philosophy</div>
                  <div className="text-base font-bold text-white">Discipline Over Hype</div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Sustainable fitness grows from steady daily habits, honest expectations, and long-term patience.
                  </p>
                </div>
                <div className="bg-[#0B1222] border border-white/[0.08] rounded-xl p-5 space-y-1.5">
                  <div className="text-xs font-semibold tracking-wider text-[#FF8A00] uppercase">Priority</div>
                  <div className="text-base font-bold text-white">Weight &amp; Lifestyle Health</div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Designed to support everyday people working toward weight loss, strength, and better well-being.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 3. OUR MISSION & VISION */}
        {showMissionVision && (
          <section id="mission-vision" className="border-b border-white/[0.08] py-16 lg:py-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                  Purpose &amp; Direction
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight">
                  Our Mission &amp; Vision
                </h2>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div className="bg-[#0B1222] border border-white/[0.08] hover:border-[#FF8A00]/40 rounded-2xl p-7 sm:p-8 space-y-4 transition-colors">
                  <div className="w-11 h-11 rounded-xl bg-[#FF8A00]/15 text-[#FF8A00] flex items-center justify-center">
                    <Target className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
                    OUR MISSION
                  </h3>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    To encourage everyday individuals to take ownership of their health through steady movement, mindful habits, and personal discipline—making sustainable weight management and strength approachable from day one.
                  </p>
                </div>

                <div className="bg-[#0B1222] border border-white/[0.08] hover:border-[#F59E0B]/40 rounded-2xl p-7 sm:p-8 space-y-4 transition-colors">
                  <div className="w-11 h-11 rounded-xl bg-[#F59E0B]/15 text-[#F59E0B] flex items-center justify-center">
                    <Compass className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
                    OUR VISION
                  </h3>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    To grow {brandName} into a respected, community-driven fitness brand recognized for integrity, consistency, and meaningful lifestyle transformation—without unrealistic promises or shortcuts.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 4. FITNESS GOALS */}
        {showPrograms && (
          <section id="fitness-goals" className="border-b border-white/[0.08] bg-[#080D19] py-16 lg:py-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase mb-1">
                    Focused Direction
                  </p>
                  <h2 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight">
                    Fitness Goals
                  </h2>
                </div>
                <p className="text-sm text-slate-400 max-w-md">
                  Whether you are beginning your wellness journey or building lasting strength, {brandName} is being shaped around six core personal goals.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {FITNESS_GOALS.map((item) => (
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

        {/* 5. HEALTH & WELLNESS */}
        {showHealthWellness && (
          <section id="health-wellness" className="border-b border-white/[0.08] py-16 lg:py-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
              <div className="grid lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-5 space-y-4">
                  <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                    Health &amp; Wellness
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
                    Regular movement and healthy habits help support everyday well-being:
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Consistent physical activity, balanced nutrition, and quality rest play a vital role in supporting daily metabolic health, mobility, mood, and resilience for individuals focusing on:
                  </p>
                  <div className="text-xs text-slate-400 border-t border-white/[0.08] pt-4 leading-relaxed flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#FF8A00] shrink-0 mt-0.5" />
                    <span>
                      Wellness Notice: {brandName} does not provide medical diagnosis, treatment, or cures. Physical activity supports general wellness alongside guidance from a qualified healthcare professional.
                    </span>
                  </div>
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

        {/* 6. WHY CHOOSE HIVE FITNESS? */}
        {showWhyChoose && (
          <section id="why-choose" className="border-b border-white/[0.08] bg-[#080D19] py-16 lg:py-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
              <div className="grid lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-5 space-y-3">
                  <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                    Our Core Values
                  </p>
                  <h2 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight">
                    WHY CHOOSE {brandName}?
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    As a newly launching fitness brand, our commitment is built on transparency, realistic discipline, and genuine respect for every person&apos;s starting point.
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

              <div className="bg-gradient-to-r from-[#0F172A] via-[#131C31] to-[#0B1222] border border-[#FF8A00]/25 rounded-2xl p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                    PRE-LAUNCH COMMUNITY
                  </div>
                  <h3 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight">
                    ONE COMMUNITY. ONE MINDSET. STARTING SOON.
                  </h3>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    We are building {brandName} from the ground up. Reach out directly to follow our launch updates and be part of our journey from day one.
                  </p>
                </div>
                <a
                  href="#contact"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-bold bg-gradient-to-r from-[#FF8A00] to-[#F59E0B] hover:from-[#ff961a] hover:to-[#fbbf24] text-[#050811] rounded-xl transition-all duration-150 whitespace-nowrap shrink-0"
                >
                  Stay Connected
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          </section>
        )}

        {/* 7. FREQUENTLY ASKED QUESTIONS */}
        {showFaqs && faqs.length > 0 && (
          <section id="faqs" className="border-b border-white/[0.08] py-16 lg:py-20">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
              <div className="text-center space-y-2">
                <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                  Launch Information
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

        {/* 8. CONTACT US */}
        {showContact && (
          <section id="contact" className="bg-[#080D19] py-16 lg:py-20">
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
                    {brandName} is preparing for launch. Have questions about our upcoming brand or want to stay updated? Connect directly with us using any channel below.
                  </p>
                  <div className="bg-[#0B1222] border border-white/[0.08] rounded-xl p-4 space-y-1 text-xs">
                    <div className="font-semibold text-[#FF8A00]">Launch Status</div>
                    <div className="text-sm font-bold text-white">
                      Initial Brand Launch · Launching Soon
                    </div>
                    <div className="text-slate-400">
                      Follow our Instagram or reach out on WhatsApp for upcoming announcements.
                    </div>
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
                      <div className="text-xs text-amber-300 mt-1 font-medium">Follow {instagramDisplay}</div>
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

              <div className="bg-gradient-to-br from-[#0F172A] via-[#0B1222] to-[#070B14] border border-white/10 rounded-2xl p-8 sm:p-12 text-center space-y-5">
                <p className="text-xs font-semibold tracking-[0.2em] text-[#FF8A00] uppercase">
                  {brandName} – {brandSlogan}
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight max-w-3xl mx-auto">
                  GREAT HABITS START BEFORE DAY ONE.
                </h2>
                <p className="text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
                  Stay connected with {brandName} as we prepare to launch. Follow our journey and reach out anytime.
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-7 py-3.5 text-sm font-bold bg-gradient-to-r from-[#FF8A00] to-[#F59E0B] hover:from-[#ff961a] hover:to-[#fbbf24] text-[#050811] rounded-xl shadow-[0_12px_32px_rgba(255,138,0,0.28)] transition-all"
                  >
                    Message Us on WhatsApp
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <a
                    href={instagramHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white border border-white/15 hover:border-[#FF8A00]/60 rounded-xl transition-colors"
                  >
                    Follow {instagramDisplay}
                  </a>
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
              <a href={phoneHref} className="hover:text-[#FF8A00] transition-colors font-mono tabular-nums">
                {phoneDisplay}
              </a>
              <a
                href={instagramHref}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#FF8A00] transition-colors"
              >
                {instagramDisplay}
              </a>
              <a href={emailHref} className="hover:text-[#FF8A00] transition-colors">
                {emailDisplay}
              </a>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
