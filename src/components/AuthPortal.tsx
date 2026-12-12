import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Lock, Shield, UserCheck, Users } from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { apiFetch, setAuthToken } from '../lib/api';
import type { AuthUser, UserRole } from '../types/gym';
import { HIVE_LOGO_SRC } from './HiveLogo';

interface AuthPortalProps {
  initialMode?: 'login' | 'register';
  adminExists: boolean;
  envAdminConfigured: boolean;
  onSuccess: (user: AuthUser) => void;
  onBackHome: () => void;
}

const CLUB_INTERIOR_IMAGE = '/src/assets/images/login_club_interior_1796752958559.jpg';

const DARK_INPUT_CLASS =
  'w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-[#060B16]/85 border border-white/15 rounded-xl text-white placeholder:text-slate-500 transition-colors focus:outline-none focus:border-[#FF8A00] focus:ring-1 focus:ring-[#FF8A00]/40';

const DARK_LABEL_CLASS = 'block text-xs font-medium text-slate-300 mb-1.5';

export function AuthPortal({
  initialMode = 'login',
  adminExists,
  envAdminConfigured,
  onSuccess,
  onBackHome,
}: AuthPortalProps) {
  const [role, setRole] = useState<UserRole>('MEMBER');
  const [memberMode, setMemberMode] = useState<'login' | 'register'>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [bgFailed, setBgFailed] = useState(false);

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Member Registration fields (no payment fields — payment occurs inside portal after onboarding)
  const [fullName, setFullName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('Male');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Admin first-run bootstrap fields
  const [adminName, setAdminName] = useState('Gym Administrator');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ role, identifier, password }),
      });
      setAuthToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleMemberRegister(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (regPassword !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/member-register', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          dob,
          gender,
          mobile,
          email,
          address,
          password: regPassword,
          confirmPassword,
        }),
      });
      setAuthToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminBootstrap(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/admin-bootstrap', {
        method: 'POST',
        body: JSON.stringify({ name: adminName, email: adminEmail, password: adminPassword }),
      });
      setAuthToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin setup failed');
    } finally {
      setLoading(false);
    }
  }

  const roleCards: Array<{ key: UserRole; label: string; icon: typeof UserCheck }> = [
    { key: 'MEMBER', label: 'Member', icon: UserCheck },
    { key: 'STAFF', label: 'Staff', icon: Users },
    { key: 'ADMIN', label: 'Admin', icon: Shield },
  ];

  const showAdminBootstrap = role === 'ADMIN' && !adminExists && !envAdminConfigured;
  const isRegistering = role === 'MEMBER' && memberMode === 'register';

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen bg-gradient-to-br from-[#04070F] via-[#081020] to-[#050811] text-white flex flex-col justify-center px-4 py-6 sm:px-6 overflow-x-hidden">
        {/* Background Gym Interior + Subtle Dark Overlay */}
        <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden">
          {!bgFailed && (
            <img
              src={CLUB_INTERIOR_IMAGE}
              alt="HIVE FITNESS gym interior"
              referrerPolicy="no-referrer"
              onError={() => setBgFailed(true)}
              className="w-full h-full object-cover object-center opacity-50 scale-[1.02]"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-[#040710]/85 via-[#070D1B]/78 to-[#040710]/92" />
        </div>

        {/* Minimal Back Navigation */}
        <div className="relative z-10 w-full max-w-md sm:max-w-lg mx-auto mb-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer py-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#FF8A00]" />
            Back
          </button>
        </div>

        {/* Centered Compact Brand + Direct Login Card */}
        <main className={`relative z-10 w-full mx-auto ${isRegistering ? 'max-w-xl' : 'max-w-md sm:max-w-lg'}`}>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="text-center space-y-2 mb-5"
          >
            <img
              src={HIVE_LOGO_SRC}
              alt="HIVE FITNESS logo"
              className="h-16 sm:h-20 w-auto mx-auto rounded-xl object-cover border border-[#FF8A00]/40 shadow-[0_10px_28px_rgba(255,138,0,0.18)]"
            />
            <h1 className="font-display font-bold tracking-tight leading-none text-white text-3xl sm:text-5xl">
              WELCOME TO{' '}
              <span className="bg-gradient-to-r from-[#FF8A00] via-[#FFB347] to-[#F59E0B] bg-clip-text text-transparent">
                HIVE FITNESS
              </span>
            </h1>
            <p className="font-display text-lg sm:text-2xl font-bold tracking-[0.14em] text-[#FF8A00] uppercase">
              RUN FOR YOUR HEALTH
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="bg-[#0A1222]/85 backdrop-blur-xl border border-white/[0.12] rounded-2xl p-5 sm:p-6 shadow-[0_24px_80px_rgba(0,0,0,0.65)] space-y-4"
          >
            {/* Role Selection */}
            <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="Select account role">
              {roleCards.map((rc) => {
                const Icon = rc.icon;
                const selected = role === rc.key;
                return (
                  <button
                    key={rc.key}
                    type="button"
                    onClick={() => {
                      setRole(rc.key);
                      setError('');
                    }}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 min-h-[44px] rounded-xl border text-xs sm:text-sm font-semibold transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A00] ${
                      selected
                        ? 'border-[#FF8A00] bg-[#FF8A00]/15 text-white shadow-[0_0_20px_rgba(255,138,0,0.14)]'
                        : 'border-white/[0.1] bg-[#060B16]/70 hover:border-white/25 text-slate-300'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${selected ? 'text-[#FF8A00]' : 'text-slate-400'}`} />
                    <span className="whitespace-nowrap">{rc.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Member Sign In / Registration Toggle */}
            {role === 'MEMBER' && (
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#050914]/90 rounded-xl border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => {
                    setMemberMode('login');
                    setError('');
                  }}
                  className={`py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-all duration-150 cursor-pointer whitespace-nowrap truncate ${
                    memberMode === 'login'
                      ? 'bg-gradient-to-r from-[#FF8A00] to-[#F59E0B] text-[#050811]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Member Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMemberMode('register');
                    setError('');
                  }}
                  className={`py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-all duration-150 cursor-pointer whitespace-nowrap truncate ${
                    memberMode === 'register'
                      ? 'bg-gradient-to-r from-[#FF8A00] to-[#F59E0B] text-[#050811]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  New Member Registration
                </button>
              </div>
            )}

            {error && (
              <div
                className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/12 text-xs sm:text-sm text-rose-200"
                role="alert"
              >
                {error}
              </div>
            )}

            {isRegistering ? (
              <form onSubmit={handleMemberRegister} className="space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className={DARK_LABEL_CLASS}>Full Name *</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Arjun Nair"
                      className={DARK_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={DARK_LABEL_CLASS}>Date of Birth *</label>
                    <input
                      type="date"
                      required
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className={DARK_INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <label className={DARK_LABEL_CLASS}>Gender *</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {['Male', 'Female', 'Other', 'Prefer not to say'].map((g) => {
                      const active = gender === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setGender(g)}
                          className={`px-2.5 py-2 min-h-[40px] text-xs font-semibold rounded-xl border flex items-center justify-between gap-1 transition-all duration-150 cursor-pointer ${
                            active
                              ? 'border-[#FF8A00] bg-[#FF8A00]/15 text-white'
                              : 'border-white/10 bg-[#060B16]/70 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <span className="truncate">{g}</span>
                          {active && <Check className="w-3.5 h-3.5 text-[#FF8A00] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className={DARK_LABEL_CLASS}>Mobile Number *</label>
                    <input
                      type="tel"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="+91 98765 43210"
                      className={DARK_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={DARK_LABEL_CLASS}>Email Address *</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className={DARK_INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <label className={DARK_LABEL_CLASS}>Residential Address *</label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street, City, Postal Code"
                    className={DARK_INPUT_CLASS}
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className={DARK_LABEL_CLASS}>Password (min 8 chars) *</label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className={DARK_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={DARK_LABEL_CLASS}>Confirm Password *</label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className={DARK_INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-start">
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white cursor-pointer py-1"
                  >
                    {showPassword ? (
                      <EyeOff className="w-3.5 h-3.5 text-[#FF8A00]" />
                    ) : (
                      <Eye className="w-3.5 h-3.5 text-[#FF8A00]" />
                    )}
                    {showPassword ? 'Hide passwords' : 'Show passwords'}
                  </button>
                </div>

                <motion.button
                  type="submit"
                  disabled={loading}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.985 }}
                  className="w-full py-3 px-5 min-h-[46px] bg-gradient-to-r from-[#FF8A00] to-[#F59E0B] hover:from-[#ff961a] hover:to-[#fbbf24] disabled:opacity-50 text-[#050811] text-sm font-bold rounded-xl shadow-[0_10px_28px_rgba(255,138,0,0.28)] transition-all duration-150 cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>{loading ? 'Creating Account...' : 'Create Account'}</span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </motion.button>
              </form>
            ) : showAdminBootstrap ? (
              <form onSubmit={handleAdminBootstrap} className="space-y-3.5">
                <div className="p-3 rounded-xl border border-amber-400/25 bg-amber-500/10 text-xs text-amber-200 flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0 text-amber-300" />
                  <span className="font-semibold text-white">First-Run Admin Setup</span>
                </div>

                <div>
                  <label className={DARK_LABEL_CLASS}>Admin Full Name *</label>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    className={DARK_INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className={DARK_LABEL_CLASS}>Admin Email *</label>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="owner@hivefitness.com"
                    className={DARK_INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className={DARK_LABEL_CLASS}>Admin Password (min 8 chars) *</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className={`${DARK_INPUT_CLASS} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer p-1"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <motion.button
                  type="submit"
                  disabled={loading}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.985 }}
                  className="w-full py-3 px-5 min-h-[46px] bg-gradient-to-r from-[#FF8A00] to-[#F59E0B] hover:from-[#ff961a] hover:to-[#fbbf24] disabled:opacity-50 text-[#050811] text-sm font-bold rounded-xl shadow-[0_10px_28px_rgba(255,138,0,0.28)] transition-all duration-150 cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>{loading ? 'Creating Admin...' : 'Create Admin Account'}</span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </motion.button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-3.5">
                <div>
                  <label className={DARK_LABEL_CLASS}>
                    {role === 'MEMBER'
                      ? 'Email or Member ID'
                      : role === 'STAFF'
                      ? 'Staff ID or Email'
                      : 'Admin ID or Email'}
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={
                      role === 'MEMBER'
                        ? 'email@example.com or HIVE0001'
                        : role === 'STAFF'
                        ? 'STF-0001 or staff@example.com'
                        : 'admin@example.com'
                    }
                    className={DARK_INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className={DARK_LABEL_CLASS}>Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className={`${DARK_INPUT_CLASS} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer p-1"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <motion.button
                  type="submit"
                  disabled={loading}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.985 }}
                  className="w-full py-3 px-5 min-h-[46px] bg-gradient-to-r from-[#FF8A00] to-[#F59E0B] hover:from-[#ff961a] hover:to-[#fbbf24] disabled:opacity-50 text-[#050811] text-sm font-bold rounded-xl shadow-[0_10px_28px_rgba(255,138,0,0.28)] transition-all duration-150 cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>
                    {loading
                      ? 'Signing In...'
                      : `Sign In as ${role === 'MEMBER' ? 'Member' : role === 'STAFF' ? 'Staff' : 'Admin'}`}
                  </span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </motion.button>
              </form>
            )}
          </motion.div>
        </main>
      </div>
    </MotionConfig>
  );
}
