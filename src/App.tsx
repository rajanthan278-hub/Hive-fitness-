import { useCallback, useEffect, useState } from 'react';
import { apiFetch, setAuthToken } from './lib/api';
import { LandingPage } from './components/LandingPage';
import { AuthPortal } from './components/AuthPortal';
import { MemberOnboarding } from './components/MemberOnboarding';
import { MemberDashboard } from './components/MemberDashboard';
import { StaffDashboard } from './components/StaffDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { OfflineIndicator } from './components/PWAControls';
import type { AuthUser, MembershipPlan, PaymentMethodConfig } from './types/gym';

interface BootstrapData {
  adminExists: boolean;
  envAdminConfigured: boolean;
  plans: MembershipPlan[];
  paymentMethods: PaymentMethodConfig[];
  settings: Record<string, string>;
  serverDate: string;
}

export default function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [view, setView] = useState<'landing' | 'auth'>('landing');
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');

  const loadBootstrap = useCallback(async () => {
    const res = await apiFetch<BootstrapData>('/api/auth/bootstrap-status');
    setBootstrap(res);
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  async function refreshUserSession() {
    const res = await apiFetch<{ user: AuthUser }>('/api/auth/me');
    setUser(res.user);
  }

  function handleLogout() {
    setAuthToken(null);
    setUser(null);
    setView('landing');
    loadBootstrap();
  }

  let content = null;
  if (!bootstrap) {
    content = (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Initializing HIVE FITNESS...
      </div>
    );
  } else if (user) {
    if (user.role === 'MEMBER') {
      if (user.onboardingStep === 'MEDICAL' || user.onboardingStep === 'TERMS') {
        content = (
          <MemberOnboarding
            user={user}
            onComplete={refreshUserSession}
            onLogout={handleLogout}
          />
        );
      } else {
        content = <MemberDashboard user={user} onLogout={handleLogout} onSessionRefresh={refreshUserSession} />;
      }
    } else if (user.role === 'STAFF') {
      content = <StaffDashboard user={user} onLogout={handleLogout} />;
    } else if (user.role === 'ADMIN') {
      content = (
        <AdminDashboard
          user={user}
          onLogout={handleLogout}
          onSessionRefresh={refreshUserSession}
          onSettingsUpdated={loadBootstrap}
        />
      );
    }
  } else if (view === 'auth') {
    content = (
      <AuthPortal
        initialMode={authInitialMode}
        adminExists={bootstrap.adminExists}
        envAdminConfigured={bootstrap.envAdminConfigured}
        onSuccess={(u) => {
          setUser(u);
          loadBootstrap();
        }}
        onBackHome={() => setView('landing')}
      />
    );
  } else {
    content = (
      <LandingPage
        plans={bootstrap.plans}
        gymHours={{
          open: bootstrap.settings.gym_open_time || '05:30',
          close: bootstrap.settings.gym_close_time || '22:30',
        }}
        gymBrand={{
          name: bootstrap.settings.gym_name || 'HIVE FITNESS',
          tagline: bootstrap.settings.gym_tagline || '',
          phone: bootstrap.settings.gym_phone || '',
          email: bootstrap.settings.gym_email || '',
          address: bootstrap.settings.gym_address || '',
        }}
        onOpenPortal={(mode = 'login') => {
          setAuthInitialMode(mode);
          setView('auth');
        }}
      />
    );
  }

  return (
    <>
      <OfflineIndicator />
      {content}
    </>
  );
}
