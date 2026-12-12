import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  CheckSquare,
  Clock,
  CreditCard,
  FileBarChart,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareHeart,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AuthUser } from '../types/gym';
import { HIVE_LOGO_SRC } from './HiveLogo';
import { AdminApprovalsTab, type AdminApprovalsPayload } from './admin/AdminApprovalsTab';
import { AdminAttendanceTab, type AdminAttendancePayload } from './admin/AdminAttendanceTab';
import { AdminMembersTab } from './admin/AdminMembersTab';
import { AdminNotificationsTab, type AdminNotificationsPayload } from './admin/AdminNotificationsTab';
import { AdminOverviewTab } from './admin/AdminOverviewTab';
import { AdminPaymentsTab } from './admin/AdminPaymentsTab';
import { AdminPlansTab, type MembershipsExpiryPayload } from './admin/AdminPlansTab';
import { AdminProfileTab, type AdminProfilePayload } from './admin/AdminProfileTab';
import { AdminReportsTab } from './admin/AdminReportsTab';
import { AdminReviewsTab, type AdminReviewsPayload } from './admin/AdminReviewsTab';
import { AdminSecurityTab, type ActivityLogRow, type AdminSecurityPayload } from './admin/AdminSecurityTab';
import { AdminSettingsTab, type AdminSettingsPayload } from './admin/AdminSettingsTab';
import { AdminStaffTab } from './admin/AdminStaffTab';
import { SensitiveConfirmModal } from './admin/SensitiveConfirmModal';
import {
  CMD_BTN_SECONDARY,
  type AdminMemberRow,
  type AdminOverviewData,
  type AdminPaymentsPayload,
  type AdminStaffPayload,
  type AdminTab,
  type SensitiveConfirmState,
} from './admin/adminTypes';

interface AdminDashboardProps {
  user: AuthUser;
  onLogout: () => void;
  onSessionRefresh?: () => Promise<void>;
  onSettingsUpdated?: () => Promise<void>;
}

interface NavGroup {
  groupLabel: string;
  items: Array<{
    key: AdminTab;
    label: string;
    subtitle: string;
    icon: typeof LayoutDashboard;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    groupLabel: 'Command',
    items: [
      {
        key: 'overview',
        label: 'Executive Dashboard',
        subtitle: 'Real-time KPIs, revenue, expiry alerts & operations pulse',
        icon: LayoutDashboard,
      },
      {
        key: 'approvals',
        label: 'Approvals Queue',
        subtitle: 'Payments, freezes, extensions, staff leaves & weight audits',
        icon: CheckSquare,
      },
    ],
  },
  {
    groupLabel: 'Operations',
    items: [
      {
        key: 'members',
        label: 'Members',
        subtitle: 'Profiles, medical disclosures, attendance & weight logs',
        icon: Users,
      },
      {
        key: 'staff',
        label: 'Staff & Trainers',
        subtitle: 'Employee directory, granular permissions, shifts & batches',
        icon: UserCheck,
      },
      {
        key: 'attendance',
        label: 'Attendance',
        subtitle: 'Live member floor check-in/out & blocked account guard',
        icon: Clock,
      },
      {
        key: 'plans',
        label: 'Membership & Plans',
        subtitle: 'Pricing plans, expiring alerts & admin-assisted renewals',
        icon: Sparkles,
      },
    ],
  },
  {
    groupLabel: 'Finance & Feedback',
    items: [
      {
        key: 'payments',
        label: 'Payments',
        subtitle: 'Collections, verification queue, printable receipts & refunds',
        icon: CreditCard,
      },
      {
        key: 'reviews',
        label: 'Reviews & Feedback',
        subtitle: 'Live member ratings, comments & moderation controls',
        icon: MessageSquareHeart,
      },
      {
        key: 'notifications',
        label: 'Notifications',
        subtitle: 'Targeted broadcasts & one-click membership expiry alerts',
        icon: Bell,
      },
      {
        key: 'reports',
        label: 'Reports & Analytics',
        subtitle: '15 operational datasets with date filters & CSV export',
        icon: FileBarChart,
      },
    ],
  },
  {
    groupLabel: 'System & Security',
    items: [
      {
        key: 'profile',
        label: 'Admin Profile',
        subtitle: 'Account details, profile photo, password & login sessions',
        icon: UserCog,
      },
      {
        key: 'settings',
        label: 'Global Settings',
        subtitle: 'Gym identity, hours, weight windows & legal policies',
        icon: Settings,
      },
      {
        key: 'security',
        label: 'Security & Audit',
        subtitle: 'Super Admin / Manager RBAC, login history & audit trail',
        icon: ShieldCheck,
      },
    ],
  },
];

export function AdminDashboard({
  user,
  onLogout,
  onSessionRefresh,
  onSettingsUpdated,
}: AdminDashboardProps) {
  const isSuperAdmin = user.adminTier !== 'MANAGER';

  const canAccessTab = useCallback(
    (tab: AdminTab): boolean => {
      if (isSuperAdmin) return true;
      if (tab === 'profile') return true;
      return Boolean(user.permissions?.includes(tab));
    },
    [isSuperAdmin, user.permissions]
  );

  const permittedItems = useMemo(
    () => NAV_GROUPS.flatMap((g) => g.items).filter((item) => canAccessTab(item.key)),
    [canAccessTab]
  );

  const [activeTab, setActiveTab] = useState<AdminTab>(() => {
    if (canAccessTab('overview')) return 'overview';
    return permittedItems[0]?.key || 'profile';
  });

  useEffect(() => {
    if (!canAccessTab(activeTab)) {
      setActiveTab(permittedItems[0]?.key || 'profile');
    }
  }, [activeTab, canAccessTab, permittedItems]);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingTab, setLoadingTab] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmState, setConfirmState] = useState<SensitiveConfirmState | null>(null);

  const showFeedback = useCallback((type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
  }, []);

  // Module payloads
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [members, setMembers] = useState<AdminMemberRow[] | null>(null);
  const [staffData, setStaffData] = useState<AdminStaffPayload | null>(null);
  const [plansData, setPlansData] = useState<MembershipsExpiryPayload | null>(null);

  const [payPeriod, setPayPeriod] = useState('month');
  const [payFrom, setPayFrom] = useState('');
  const [payTo, setPayTo] = useState('');
  const [payDurationFilter, setPayDurationFilter] = useState('');
  const [payStatusFilter, setPayStatusFilter] = useState('');
  const [payData, setPayData] = useState<AdminPaymentsPayload | null>(null);

  const [attDate, setAttDate] = useState('');
  const [attStatus, setAttStatus] = useState('');
  const [attSearch, setAttSearch] = useState('');
  const [attData, setAttData] = useState<AdminAttendancePayload | null>(null);

  const [revStatus, setRevStatus] = useState('');
  const [revSearch, setRevSearch] = useState('');
  const [revData, setRevData] = useState<AdminReviewsPayload | null>(null);

  const [notifData, setNotifData] = useState<AdminNotificationsPayload | null>(null);
  const [approvalsData, setApprovalsData] = useState<AdminApprovalsPayload | null>(null);
  const [profileData, setProfileData] = useState<AdminProfilePayload | null>(null);
  const [settingsData, setSettingsData] = useState<AdminSettingsPayload | null>(null);

  const [secLoginRole, setSecLoginRole] = useState('');
  const [secLoginStatus, setSecLoginStatus] = useState('');
  const [secAuditRole, setSecAuditRole] = useState('');
  const [secAuditSearch, setSecAuditSearch] = useState('');
  const [securityData, setSecurityData] = useState<AdminSecurityPayload | null>(null);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRow[]>([]);

  const loadTab = useCallback(
    async (tab: AdminTab) => {
      setLoadingTab(true);
      try {
        if (tab === 'overview') {
          const data = await apiFetch<AdminOverviewData>('/api/admin/overview');
          setOverview(data);
        } else if (tab === 'members') {
          const res = await apiFetch<{ members: AdminMemberRow[] }>('/api/admin/members');
          setMembers(res.members);
        } else if (tab === 'staff') {
          const res = await apiFetch<AdminStaffPayload>('/api/admin/staff');
          setStaffData(res);
        } else if (tab === 'plans') {
          const res = await apiFetch<MembershipsExpiryPayload>('/api/admin/memberships-expiry');
          setPlansData(res);
        } else if (tab === 'payments') {
          const qs = new URLSearchParams({ period: payPeriod });
          if (payPeriod === 'custom' && payFrom) qs.set('from', payFrom);
          if (payPeriod === 'custom' && payTo) qs.set('to', payTo);
          if (payDurationFilter) qs.set('durationType', payDurationFilter);
          if (payStatusFilter) qs.set('status', payStatusFilter);
          const res = await apiFetch<AdminPaymentsPayload>(`/api/admin/payments?${qs.toString()}`);
          setPayData(res);
        } else if (tab === 'attendance') {
          const qs = new URLSearchParams();
          if (attDate) qs.set('date', attDate);
          if (attStatus) qs.set('status', attStatus);
          if (attSearch.trim()) qs.set('search', attSearch.trim());
          const res = await apiFetch<AdminAttendancePayload>(`/api/admin/attendance?${qs.toString()}`);
          setAttData(res);
        } else if (tab === 'reviews') {
          const qs = new URLSearchParams();
          if (revStatus) qs.set('status', revStatus);
          if (revSearch.trim()) qs.set('search', revSearch.trim());
          const res = await apiFetch<AdminReviewsPayload>(`/api/admin/reviews?${qs.toString()}`);
          setRevData(res);
        } else if (tab === 'notifications') {
          const res = await apiFetch<AdminNotificationsPayload>('/api/admin/notifications');
          setNotifData(res);
        } else if (tab === 'approvals') {
          const res = await apiFetch<AdminApprovalsPayload>('/api/admin/approvals');
          setApprovalsData(res);
        } else if (tab === 'profile') {
          const res = await apiFetch<AdminProfilePayload>('/api/admin/profile');
          setProfileData(res);
        } else if (tab === 'settings') {
          const res = await apiFetch<AdminSettingsPayload>('/api/admin/settings');
          setSettingsData(res);
        } else if (tab === 'security') {
          const secQs = new URLSearchParams();
          if (secLoginRole) secQs.set('role', secLoginRole);
          if (secLoginStatus) secQs.set('status', secLoginStatus);
          const logQs = new URLSearchParams();
          if (secAuditRole) logQs.set('role', secAuditRole);
          if (secAuditSearch.trim()) logQs.set('search', secAuditSearch.trim());
          const [sec, logsRes] = await Promise.all([
            apiFetch<AdminSecurityPayload>(`/api/admin/security?${secQs.toString()}`),
            apiFetch<{ logs: ActivityLogRow[] }>(`/api/admin/activity-logs?${logQs.toString()}`),
          ]);
          setSecurityData(sec);
          setActivityLogs(logsRes.logs || []);
        }
      } catch (err) {
        showFeedback('err', err instanceof Error ? err.message : 'Failed to load module data');
      } finally {
        setLoadingTab(false);
      }
    },
    [
      attDate,
      attSearch,
      attStatus,
      payDurationFilter,
      payFrom,
      payPeriod,
      payStatusFilter,
      payTo,
      revSearch,
      revStatus,
      secAuditRole,
      secAuditSearch,
      secLoginRole,
      secLoginStatus,
      showFeedback,
    ]
  );

  useEffect(() => {
    if (activeTab !== 'reports') {
      loadTab(activeTab);
    }
  }, [activeTab, loadTab]);

  // Also grab overview counts silently on mount if permitted for badge counts
  useEffect(() => {
    if (canAccessTab('overview') && !overview) {
      apiFetch<AdminOverviewData>('/api/admin/overview')
        .then(setOverview)
        .catch(() => {
          // ignore silent pre-fetch failure
        });
    }
  }, [canAccessTab, overview]);

  const activeMeta = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.key === activeTab);
  const pendingApprovalsCount = overview?.kpis.totalPendingApprovals ?? 0;

  const initials = (user.name || 'AD')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  function handleNavClick(tab: AdminTab) {
    setActiveTab(tab);
    setMobileNavOpen(false);
  }

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#0B1120] border-r border-white/[0.08]">
      {/* Brand Lockup */}
      <div className="px-4 h-16 flex items-center justify-between gap-2 border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={HIVE_LOGO_SRC}
            alt="HIVE FITNESS logo"
            className="h-9 w-12 rounded-lg object-cover border border-[#FF8A00]/40 shrink-0"
          />
          <div className="min-w-0">
            <div className="font-display text-lg font-bold tracking-tight text-white truncate">
              HIVE <span className="text-[#FF8A00]">FITNESS</span>
            </div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300/90">
              Admin Command Center
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((i) => canAccessTab(i.key));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.groupLabel} className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                {group.groupLabel}
              </div>
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleNavClick(item.key)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#FF8A00] text-[#070B14] font-semibold'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#070B14]' : 'text-slate-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.key === 'approvals' && pendingApprovalsCount > 0 && (
                      <span
                        className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums ${
                          isActive ? 'bg-[#070B14] text-[#FF8A00]' : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {pendingApprovalsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Sidebar Footer Account Summary */}
      <div className="p-3 border-t border-white/[0.08] space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick('profile')}
          className="w-full p-2.5 rounded-lg bg-[#070B14] border border-white/[0.06] hover:border-[#FF8A00]/40 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
        >
          {user.profilePhoto ? (
            <img
              src={user.profilePhoto}
              alt={user.name}
              className="w-8 h-8 rounded-lg object-cover border border-[#FF8A00]/40 shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-[#FF8A00]/15 text-[#FF8A00] flex items-center justify-center font-mono text-xs font-bold shrink-0">
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white truncate">{user.name}</div>
            <div className="text-[10px] font-mono text-amber-300 truncate">
              {isSuperAdmin ? 'SUPER ADMIN' : 'MANAGER'} · {user.code}
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-white/[0.04] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-500/30 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-68 max-w-[85vw] h-full">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
            className="flex-1 bg-black/70 backdrop-blur-xs"
          />
        </div>
      )}

      {/* Main Content Canvas */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Command Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#0B1120]/95 backdrop-blur border-b border-white/[0.08] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-white/[0.05] text-slate-200 hover:text-white cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-white truncate">
                {activeMeta?.label || 'Admin Command Center'}
              </h1>
              <p className="hidden sm:block text-[11px] text-slate-400 truncate">
                {activeMeta?.subtitle || 'Complete gym operational control'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canAccessTab('approvals') && pendingApprovalsCount > 0 && activeTab !== 'approvals' && (
              <button
                type="button"
                onClick={() => setActiveTab('approvals')}
                className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {pendingApprovalsCount} Pending Approvals
              </button>
            )}
            {activeTab !== 'reports' && (
              <button
                type="button"
                onClick={() => loadTab(activeTab)}
                disabled={loadingTab}
                className={CMD_BTN_SECONDARY}
              >
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingTab ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Refresh</span>
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="lg:hidden p-2 rounded-lg bg-white/[0.05] text-slate-300 hover:text-white cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Feedback Notification Strip */}
        {feedback && (
          <div className="px-4 sm:px-6 pt-4">
            <div
              className={`px-4 py-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {feedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">{feedback.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="p-1 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Active Module Workspace */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'overview' && canAccessTab('overview') && (
            overview ? (
              <AdminOverviewTab overview={overview} onNavigate={setActiveTab} canAccessTab={canAccessTab} />
            ) : (
              <ModuleLoading label="Loading Executive Dashboard..." />
            )
          )}

          {activeTab === 'members' && canAccessTab('members') && (
            members ? (
              <AdminMembersTab
                members={members}
                busy={busy}
                setBusy={setBusy}
                onFeedback={showFeedback}
                onRefresh={() => loadTab('members')}
                requestConfirm={setConfirmState}
              />
            ) : (
              <ModuleLoading label="Loading Member Directory..." />
            )
          )}

          {activeTab === 'staff' && canAccessTab('staff') && (
            staffData ? (
              <AdminStaffTab
                staffData={staffData}
                busy={busy}
                setBusy={setBusy}
                onFeedback={showFeedback}
                onRefresh={() => loadTab('staff')}
                requestConfirm={setConfirmState}
              />
            ) : (
              <ModuleLoading label="Loading Staff & Trainer Operations..." />
            )
          )}

          {activeTab === 'plans' && canAccessTab('plans') && (
            plansData ? (
              <AdminPlansTab
                data={plansData}
                busy={busy}
                setBusy={setBusy}
                onFeedback={showFeedback}
                onRefresh={() => loadTab('plans')}
                requestConfirm={setConfirmState}
              />
            ) : (
              <ModuleLoading label="Loading Membership Plans & Expiry Queue..." />
            )
          )}

          {activeTab === 'payments' && canAccessTab('payments') && (
            payData ? (
              <AdminPaymentsTab
                payData={payData}
                payPeriod={payPeriod}
                setPayPeriod={setPayPeriod}
                payFrom={payFrom}
                setPayFrom={setPayFrom}
                payTo={payTo}
                setPayTo={setPayTo}
                payDurationFilter={payDurationFilter}
                setPayDurationFilter={setPayDurationFilter}
                payStatusFilter={payStatusFilter}
                setPayStatusFilter={setPayStatusFilter}
                busy={busy}
                setBusy={setBusy}
                onFeedback={showFeedback}
                onRefresh={() => loadTab('payments')}
                requestConfirm={setConfirmState}
              />
            ) : (
              <ModuleLoading label="Loading Payment Ledger..." />
            )
          )}

          {activeTab === 'attendance' && canAccessTab('attendance') && (
            attData ? (
              <AdminAttendanceTab
                data={attData}
                dateFilter={attDate}
                setDateFilter={setAttDate}
                statusFilter={attStatus}
                setStatusFilter={setAttStatus}
                search={attSearch}
                setSearch={setAttSearch}
                busy={busy}
                setBusy={setBusy}
                onFeedback={showFeedback}
                onRefresh={() => loadTab('attendance')}
              />
            ) : (
              <ModuleLoading label="Loading Floor Attendance..." />
            )
          )}

          {activeTab === 'reviews' && canAccessTab('reviews') && (
            revData ? (
              <AdminReviewsTab
                data={revData}
                statusFilter={revStatus}
                setStatusFilter={setRevStatus}
                search={revSearch}
                setSearch={setRevSearch}
                busy={busy}
                setBusy={setBusy}
                onFeedback={showFeedback}
                onRefresh={() => loadTab('reviews')}
              />
            ) : (
              <ModuleLoading label="Loading Member Reviews..." />
            )
          )}

          {activeTab === 'notifications' && canAccessTab('notifications') && (
            notifData ? (
              <AdminNotificationsTab
                data={notifData}
                busy={busy}
                setBusy={setBusy}
                onFeedback={showFeedback}
                onRefresh={() => loadTab('notifications')}
              />
            ) : (
              <ModuleLoading label="Loading Notifications Center..." />
            )
          )}

          {activeTab === 'approvals' && canAccessTab('approvals') && (
            approvalsData ? (
              <AdminApprovalsTab
                data={approvalsData}
                busy={busy}
                setBusy={setBusy}
                onFeedback={showFeedback}
                onRefresh={async () => {
                  await loadTab('approvals');
                  if (canAccessTab('overview')) {
                    apiFetch<AdminOverviewData>('/api/admin/overview').then(setOverview).catch(() => {});
                  }
                }}
              />
            ) : (
              <ModuleLoading label="Loading Approvals Queue..." />
            )
          )}

          {activeTab === 'reports' && canAccessTab('reports') && <AdminReportsTab onFeedback={showFeedback} />}

          {activeTab === 'profile' && (
            profileData ? (
              <AdminProfileTab
                data={profileData}
                busy={busy}
                setBusy={setBusy}
                onFeedback={showFeedback}
                onRefresh={() => loadTab('profile')}
                onProfileUpdated={onSessionRefresh}
              />
            ) : (
              <ModuleLoading label="Loading Admin Profile..." />
            )
          )}

          {activeTab === 'settings' && canAccessTab('settings') && (
            settingsData ? (
              <AdminSettingsTab
                data={settingsData}
                busy={busy}
                setBusy={setBusy}
                onFeedback={showFeedback}
                onRefresh={() => loadTab('settings')}
                onGlobalSettingsUpdated={onSettingsUpdated}
                requestConfirm={setConfirmState}
              />
            ) : (
              <ModuleLoading label="Loading Global Configuration..." />
            )
          )}

          {activeTab === 'security' && canAccessTab('security') && (
            securityData ? (
              <AdminSecurityTab
                currentAdminId={user.id}
                isSuperAdmin={isSuperAdmin}
                securityData={securityData}
                activityLogs={activityLogs}
                loginRoleFilter={secLoginRole}
                setLoginRoleFilter={setSecLoginRole}
                loginStatusFilter={secLoginStatus}
                setLoginStatusFilter={setSecLoginStatus}
                auditRoleFilter={secAuditRole}
                setAuditRoleFilter={setSecAuditRole}
                auditSearch={secAuditSearch}
                setAuditSearch={setSecAuditSearch}
                busy={busy}
                setBusy={setBusy}
                onFeedback={showFeedback}
                onRefresh={() => loadTab('security')}
                requestConfirm={setConfirmState}
              />
            ) : (
              <ModuleLoading label="Loading Security & Audit Center..." />
            )
          )}
        </main>
      </div>

      {/* Global Sensitive Action Confirmation Modal */}
      <SensitiveConfirmModal
        confirmState={confirmState}
        busy={busy}
        onClose={() => setConfirmState(null)}
      />
    </div>
  );
}

function ModuleLoading({ label }: { label: string }) {
  return (
    <div className="bg-[#0F172A] border border-white/[0.08] rounded-xl p-12 text-center text-xs text-slate-400">
      {label}
    </div>
  );
}
