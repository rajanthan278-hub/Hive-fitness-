import { useState, type FormEvent } from 'react';
import { ArrowLeft, Check, Eye, EyeOff, Lock, Shield, UserCheck, Users } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import type { AuthUser, UserRole } from '../types/gym';

interface AuthPortalProps {
  initialMode?: 'login' | 'register';
  adminExists: boolean;
  envAdminConfigured: boolean;
  onSuccess: (user: AuthUser) => void;
  onBackHome: () => void;
}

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

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Member Registration fields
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

  const roleCards: Array<{ key: UserRole; label: string; sub: string; icon: typeof UserCheck }> = [
    { key: 'MEMBER', label: 'Member', sub: 'Self-register & train', icon: UserCheck },
    { key: 'STAFF', label: 'Staff', sub: 'Includes Trainers', icon: Users },
    { key: 'ADMIN', label: 'Admin', sub: 'Full gym control', icon: Shield },
  ];

  const showAdminBootstrap = role === 'ADMIN' && !adminExists && !envAdminConfigured;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Website
        </button>
        <span className="font-display text-xl font-bold text-slate-900 whitespace-nowrap shrink-0">HIVE FITNESS</span>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="font-display text-3xl font-bold text-slate-900">Access Portal</h1>
            <p className="text-sm text-slate-600 mt-1">
              Select your account role to sign in or register as a new Member.
            </p>
          </div>

          {/* Clickable Role Selection Boxes */}
          <div className="grid grid-cols-3 gap-3">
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
                  className={`relative text-left p-3.5 rounded-lg border-2 transition-colors cursor-pointer min-h-[72px] ${
                    selected
                      ? 'border-amber-600 bg-amber-50/70 text-slate-900'
                      : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Icon className={`w-4 h-4 ${selected ? 'text-amber-700' : 'text-slate-400'}`} />
                    {selected && (
                      <span className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <div className="mt-2 font-semibold text-sm">{rc.label}</div>
                  <div className="text-xs text-slate-500">{rc.sub}</div>
                </button>
              );
            })}
          </div>

          {role === 'MEMBER' && (
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setMemberMode('login');
                  setError('');
                }}
                className={`py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                  memberMode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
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
                className={`py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                  memberMode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                New Member Registration
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700" role="alert">
              {error}
            </div>
          )}

          {role === 'MEMBER' && memberMode === 'register' ? (
            <form onSubmit={handleMemberRegister} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Arjun Nair"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Date of Birth *</label>
                  <input
                    type="date"
                    required
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Gender *</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {['Male', 'Female', 'Other', 'Prefer not to say'].map((g) => {
                    const active = gender === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGender(g)}
                        className={`px-3 py-2.5 text-xs font-semibold rounded-lg border-2 flex items-center justify-between transition-colors cursor-pointer ${
                          active
                            ? 'border-amber-600 bg-amber-50 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <span className="truncate">{g}</span>
                        {active && <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Mobile Number *</label>
                  <input
                    type="tel"
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="+1 555 014 8890"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Residential Address *</label>
                <textarea
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, City, Postal Code"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password (min 8 chars) *</label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Confirm Password *</label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showPassword ? 'Hide passwords' : 'Show passwords'}
                </button>
                <span className="text-xs text-slate-500">Permanent Member ID (e.g. HIVE0001) is generated after payment verification</span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {loading ? 'Creating Member Account...' : 'Create Account & Continue to Medical Form'}
              </button>
            </form>
          ) : showAdminBootstrap ? (
            <form onSubmit={handleAdminBootstrap} className="space-y-4">
              <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-start gap-2.5">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <div>
                  <div className="font-semibold">First-Run Admin Setup</div>
                  <p className="mt-0.5 text-amber-800">
                    No Administrator account exists yet. Create the primary Admin controller account below. This one-time setup locks automatically once claimed.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Admin Full Name *</label>
                <input
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Admin Email *</label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="owner@hivefitness.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Admin Password (min 8 chars) *</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {loading ? 'Provisioning Admin...' : 'Claim Primary Admin Account'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              {role === 'STAFF' && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  All gym Staff and Trainers sign in here using their Admin-issued Staff ID (e.g. <span className="font-mono">STF-0001</span>) or Email. Your server In-Time is recorded automatically on sign in.
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {role === 'MEMBER' ? 'Email or Permanent Member ID (e.g. HIVE0001)' : role === 'STAFF' ? 'Staff ID (e.g. STF-0001) or Email' : 'Admin ID or Email'}
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={role === 'MEMBER' ? 'email@example.com or HIVE0001' : role === 'STAFF' ? 'STF-0001 or staff@example.com' : 'admin@example.com'}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {loading ? 'Signing In...' : `Sign In as ${role === 'MEMBER' ? 'Member' : role === 'STAFF' ? 'Staff' : 'Admin'}`}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
