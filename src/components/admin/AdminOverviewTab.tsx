import { ArrowRight, Bell, CheckSquare, Clock, CreditCard, Star, TrendingUp, Users } from 'lucide-react';
import { formatDateTime, formatINR } from '../../lib/api';
import { DarkAttendanceBarChart, MonthlyRevenueChart } from './AdminExecutiveCharts';
import {
  CMD_CARD,
  CMD_SUBCARD,
  statusColorText,
  type AdminOverviewData,
  type AdminTab,
} from './adminTypes';

interface AdminOverviewTabProps {
  overview: AdminOverviewData;
  onNavigate: (tab: AdminTab) => void;
  canAccessTab: (tab: AdminTab) => boolean;
}

export function AdminOverviewTab({ overview, onNavigate, canAccessTab }: AdminOverviewTabProps) {
  const { kpis } = overview;

  const totalMemPool = Math.max(1, kpis.activeMemberships + kpis.expiredMemberships + kpis.frozenMemberships);
  const activePct = Math.round((kpis.activeMemberships / totalMemPool) * 100);
  const expiredPct = Math.round((kpis.expiredMemberships / totalMemPool) * 100);
  const frozenPct = Math.max(0, 100 - activePct - expiredPct);

  const statCards: Array<{
    label: string;
    value: string;
    sub: string;
    icon: typeof Users;
    accent: string;
    targetTab?: AdminTab;
  }> = [
    {
      label: 'Total Members',
      value: String(kpis.totalMembers),
      sub: `${kpis.activeMembers} active · ${kpis.inactiveMembers} suspended · +${kpis.newRegistrations} (7d)`,
      icon: Users,
      accent: 'text-[#FF8A00]',
      targetTab: 'members',
    },
    {
      label: 'Active Memberships',
      value: String(kpis.activeMemberships),
      sub: `${kpis.expiringSoonCount} expiring (${overview.reminderDays}d) · ${kpis.expiredMemberships} expired`,
      icon: TrendingUp,
      accent: 'text-emerald-400',
      targetTab: 'plans',
    },
    {
      label: 'Total Verified Revenue',
      value: formatINR(kpis.totalRevenue),
      sub: `This month ${formatINR(kpis.monthRevenue)} · ${kpis.pendingPayments} pending verification`,
      icon: CreditCard,
      accent: 'text-amber-300',
      targetTab: 'payments',
    },
    {
      label: 'Daily Attendance',
      value: String(kpis.dailyAttendance),
      sub: `${kpis.currentlyInside} inside now · ${kpis.monthlyAttendance} check-ins this month`,
      icon: Clock,
      accent: 'text-sky-400',
      targetTab: 'attendance',
    },
    {
      label: 'Member Reviews',
      value: kpis.totalReviews > 0 ? `${kpis.avgRating.toFixed(1)} / 5.0` : '—',
      sub: `${kpis.totalReviews} client review(s) submitted`,
      icon: Star,
      accent: 'text-amber-400',
      targetTab: 'reviews',
    },
    {
      label: 'Pending Approvals',
      value: String(kpis.totalPendingApprovals),
      sub: `${kpis.pendingPayments} pay · ${kpis.pendingLeaves + kpis.pendingPermissions} staff · ${kpis.pendingFreezes + kpis.pendingExtensions + kpis.pendingWeightCorrections} member`,
      icon: CheckSquare,
      accent: kpis.totalPendingApprovals > 0 ? 'text-rose-400' : 'text-emerald-400',
      targetTab: 'approvals',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {statCards.map((c) => {
          const Icon = c.icon;
          const clickable = c.targetTab && canAccessTab(c.targetTab);
          return (
            <button
              key={c.label}
              type="button"
              disabled={!clickable}
              onClick={() => c.targetTab && clickable && onNavigate(c.targetTab)}
              className={`${CMD_CARD} p-5 text-left transition-colors ${
                clickable ? 'hover:border-[#FF8A00]/40 cursor-pointer' : 'cursor-default'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-400">{c.label}</span>
                <Icon className={`w-4 h-4 ${c.accent} shrink-0`} />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">{c.value}</div>
              <div className="mt-1.5 text-[11px] text-slate-400 leading-snug">{c.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Membership Lifecycle Distribution Bar */}
      <div className={`${CMD_CARD} p-5 space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">Membership Lifecycle Distribution</h3>
            <p className="text-xs text-slate-400">
              {kpis.totalStaff} staff/trainers active across floor operations · Server Date {overview.serverDate}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
            <span className="text-emerald-400">Active {kpis.activeMemberships}</span>
            <span className="text-amber-400">Expiring {kpis.expiringSoonCount}</span>
            <span className="text-sky-400">Frozen {kpis.frozenMemberships}</span>
            <span className="text-rose-400">Expired {kpis.expiredMemberships}</span>
          </div>
        </div>
        <div className="h-2.5 w-full rounded-full overflow-hidden bg-[#070B14] flex">
          <div className="bg-emerald-500 h-full transition-all" style={{ width: `${activePct}%` }} />
          <div className="bg-sky-500 h-full transition-all" style={{ width: `${frozenPct}%` }} />
          <div className="bg-rose-500 h-full transition-all" style={{ width: `${expiredPct}%` }} />
        </div>
      </div>

      {/* Analytics Charts Grid */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className={`lg:col-span-6 ${CMD_CARD} p-5`}>
          <DarkAttendanceBarChart series={overview.attendanceSeries} />
        </div>
        <div className={`lg:col-span-6 ${CMD_CARD} p-5`}>
          <MonthlyRevenueChart series={overview.monthlyRevenueSeries} />
        </div>
      </div>

      {/* Revenue by Plan & Membership Expiry Alerts */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className={`lg:col-span-5 ${CMD_CARD} p-5 space-y-4`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Revenue by Membership Plan</h3>
            {canAccessTab('payments') && (
              <button
                type="button"
                onClick={() => onNavigate('payments')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#FF8A00] hover:text-amber-300 cursor-pointer"
              >
                Payments <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="space-y-3">
            {overview.revenueByPlan.length === 0 ? (
              <p className="text-xs text-slate-400">No plans configured.</p>
            ) : (
              overview.revenueByPlan.map((rp) => {
                const pct =
                  kpis.totalRevenue > 0 ? Math.min(100, Math.round((rp.revenue / kpis.totalRevenue) * 100)) : 0;
                return (
                  <div key={rp.plan_name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-slate-200 truncate">
                        {rp.plan_name}{' '}
                        <span className="text-slate-500 font-mono">({rp.payment_count})</span>
                      </span>
                      <span className="font-mono font-semibold text-white tabular-nums shrink-0">
                        {formatINR(rp.revenue)}
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#070B14] rounded-full overflow-hidden">
                      <div className="h-full bg-[#FF8A00]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className={`lg:col-span-7 ${CMD_CARD} p-5 space-y-4`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Membership Expiry Alerts</h3>
              <p className="text-xs text-slate-400">
                Expiring within {overview.reminderDays} days or already expired
              </p>
            </div>
            {canAccessTab('plans') && (
              <button
                type="button"
                onClick={() => onNavigate('plans')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#FF8A00] hover:text-amber-300 cursor-pointer"
              >
                Manage Renewals <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {overview.expiringAlerts.length === 0 ? (
            <div className={`${CMD_SUBCARD} p-4 text-xs text-slate-400`}>
              No memberships expiring soon or expired right now.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06] max-h-60 overflow-y-auto">
              {overview.expiringAlerts.map((al) => (
                <div key={al.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-white truncate">
                      {al.full_name}{' '}
                      <span className="font-mono text-slate-400">
                        ({al.client_id || al.member_code})
                      </span>
                    </div>
                    <div className="text-slate-400 truncate">
                      {al.plan_name} · {al.mobile}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`font-mono font-semibold ${statusColorText(al.status)}`}>{al.status}</div>
                    <div className="font-mono text-[11px] text-slate-400 tabular-nums">{al.expiry_date}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Reviews, Today Check-Ins & Activity Logs */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className={`lg:col-span-6 ${CMD_CARD} p-5 space-y-4`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Recent Client Reviews</h3>
            {canAccessTab('reviews') && (
              <button
                type="button"
                onClick={() => onNavigate('reviews')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#FF8A00] hover:text-amber-300 cursor-pointer"
              >
                All Reviews <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {overview.recentReviews.length === 0 ? (
            <div className={`${CMD_SUBCARD} p-4 text-xs text-slate-400`}>No client reviews submitted yet.</div>
          ) : (
            <div className="space-y-2.5">
              {overview.recentReviews.map((rev) => (
                <div key={rev.id} className={`${CMD_SUBCARD} p-3.5 space-y-1`}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white">
                      {rev.full_name}{' '}
                      <span className="font-mono text-slate-400">
                        ({rev.client_id || rev.member_code})
                      </span>
                    </span>
                    <span className="font-mono text-amber-300 tabular-nums">
                      ★ {rev.overall_rating}/5 · {rev.review_date}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 line-clamp-2">
                    {rev.written_review || rev.overall_feedback || 'Rated gym experience'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={`lg:col-span-6 ${CMD_CARD} p-5 space-y-4`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Recent Audit Activity</h3>
            {canAccessTab('security') && (
              <button
                type="button"
                onClick={() => onNavigate('security')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#FF8A00] hover:text-amber-300 cursor-pointer"
              >
                Security &amp; Audit <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="divide-y divide-white/[0.06] max-h-72 overflow-y-auto">
            {overview.recentActivities.slice(0, 8).map((act) => (
              <div key={act.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-white truncate">{act.action_performed}</div>
                  <div className="text-slate-400 truncate">
                    {act.user_name} ({act.user_role}) {act.updated_value ? `· ${act.updated_value}` : ''}
                  </div>
                </div>
                <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                  {formatDateTime(act.created_at)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Notifications Strip */}
      {overview.recentNotifications.length > 0 && (
        <div className={`${CMD_CARD} p-4 flex flex-wrap items-center justify-between gap-3`}>
          <div className="flex items-center gap-2.5 text-xs text-slate-300 min-w-0">
            <Bell className="w-4 h-4 text-[#FF8A00] shrink-0" />
            <span className="font-semibold text-white shrink-0">Latest Broadcast:</span>
            <span className="truncate">
              {overview.recentNotifications[0].title} → {overview.recentNotifications[0].recipient_label}
            </span>
          </div>
          {canAccessTab('notifications') && (
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-medium text-[#FF8A00] hover:text-amber-300 shrink-0 cursor-pointer"
            >
              Manage Notifications
            </button>
          )}
        </div>
      )}
    </div>
  );
}
