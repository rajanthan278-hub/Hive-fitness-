import { useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  CreditCard,
  HeartPulse,
  Home,
  LogOut,
  Menu,
  Settings,
  Star,
  User,
  X,
} from 'lucide-react';
import { formatDateTime } from '../../lib/api';
import type { NotificationCategory } from '../../types/gym';
import { HIVE_LOGO_SRC } from '../HiveLogo';

export type MemberScreen = 'home' | 'payment' | 'review' | 'profile' | 'settings' | 'medical';

export interface MemberNotificationItem {
  id: number;
  title: string;
  message: string;
  category?: NotificationCategory | string;
  created_at: string;
  is_read: number;
  isSystem?: boolean;
}

interface HeaderDrawerProps {
  activeScreen: MemberScreen;
  onNavigate: (screen: MemberScreen) => void;
  memberName: string;
  clientId: string | null;
  profilePhoto: string;
  planName: string;
  expiryDate: string | null;
  remainingDays: number | null;
  notifications: MemberNotificationItem[];
  onMarkRead: (id: number) => void;
  onLogout: () => void;
}

const CATEGORY_LABELS: Array<{ key: 'ALL' | NotificationCategory; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'MEMBERSHIP', label: 'Membership' },
  { key: 'PAYMENTS', label: 'Payments' },
  { key: 'ATTENDANCE', label: 'Attendance' },
  { key: 'MORNING_WEIGHT', label: 'Morning Wt' },
  { key: 'EVENING_WEIGHT', label: 'Evening Wt' },
  { key: 'GENERAL', label: 'General' },
];

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function MemberHeaderAndDrawer({
  activeScreen,
  onNavigate,
  memberName,
  clientId,
  profilePhoto,
  planName,
  expiryDate,
  remainingDays,
  notifications,
  onMarkRead,
  onLogout,
}: HeaderDrawerProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifCategory, setNotifCategory] = useState<'ALL' | NotificationCategory>('ALL');

  const unreadCount = useMemo(() => notifications.filter((n) => !n.is_read).length, [notifications]);

  const filteredNotifications = useMemo(() => {
    if (notifCategory === 'ALL') return notifications;
    return notifications.filter((n) => (n.category || 'GENERAL') === notifCategory);
  }, [notifications, notifCategory]);

  function openScreen(screen: MemberScreen) {
    setDrawerOpen(false);
    setNotifOpen(false);
    onNavigate(screen);
  }

  return (
    <>
      {/* Sticky Mobile-First Dark Top Header (48px height to preserve >=85% scroll viewport) */}
      <header className="sticky top-0 z-30 h-12 sm:h-14 bg-[#0B0D10]/95 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="min-h-[44px] min-w-[44px] px-1.5 flex items-center gap-2 rounded-xl text-white hover:bg-[#171B22] transition-colors cursor-pointer shrink-0"
          >
            {profilePhoto ? (
              <img
                src={profilePhoto}
                alt={memberName}
                className="w-8 h-8 rounded-full object-cover border border-[#FF8A00]/60 shrink-0"
              />
            ) : (
              <span className="w-8 h-8 rounded-full bg-[#202630] border border-[#FF8A00]/50 text-[#FF8A00] text-xs font-bold flex items-center justify-center shrink-0">
                {getInitials(memberName)}
              </span>
            )}
            <Menu className="w-4 h-4 text-[#A1A8B3]" />
          </button>

          <div className="min-w-0 flex-1 flex items-center justify-center gap-2">
            <img
              src={HIVE_LOGO_SRC}
              alt="HIVE FITNESS"
              className="h-7 w-10 rounded-md object-cover border border-[#FF8A00]/40 shrink-0"
            />
            <div className="min-w-0 text-left">
              <div className="font-display text-lg sm:text-xl font-bold tracking-wide text-white leading-none truncate">
                HIVE <span className="text-[#FF8A00]">FITNESS</span>
              </div>
              <div className="text-[11px] font-mono text-[#A1A8B3] tabular-nums truncate mt-0.5">
                {clientId || 'ID Pending Payment'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label="Open notifications"
            className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-white hover:bg-[#171B22] transition-colors cursor-pointer shrink-0"
          >
            <Bell className="w-5 h-5 text-white" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF8A00] text-[#0B0D10] text-[10px] font-bold font-mono tabular-nums flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Fixed Bottom Navigation (Exactly 3 tabs: Home, Payment, Review) */}
      <nav
        aria-label="Primary member navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-[#171B22]/95 backdrop-blur-md border-t border-white/[0.08] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="max-w-3xl mx-auto grid grid-cols-3 h-14 sm:h-16">
          {(
            [
              { key: 'home', label: 'Home', icon: Home },
              { key: 'payment', label: 'Payment', icon: CreditCard },
              { key: 'review', label: 'Review', icon: Star },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeScreen === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => openScreen(item.key)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'text-[#FF8A00]' : 'text-[#A1A8B3] hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                <span className="text-[11px] font-semibold tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Left Slide-Out Navigation Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-80 max-w-[85vw] bg-[#171B22] border-r border-white/[0.08] h-full flex flex-col justify-between p-5 overflow-y-auto z-10">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-bold tracking-wide text-white">
                  HIVE <span className="text-[#FF8A00]">MEMBER</span>
                </span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#A1A8B3] hover:text-white hover:bg-[#202630] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Member Identity Summary */}
              <div className="p-4 rounded-2xl bg-[#202630] border border-white/[0.08] space-y-3">
                <div className="flex items-center gap-3">
                  {profilePhoto ? (
                    <img
                      src={profilePhoto}
                      alt={memberName}
                      className="w-12 h-12 rounded-full object-cover border border-[#FF8A00]"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-[#FF8A00] text-[#0B0D10] font-bold text-base flex items-center justify-center shrink-0">
                      {getInitials(memberName)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{memberName}</div>
                    <div className="font-mono text-xs text-[#FF8A00] font-semibold tabular-nums">
                      {clientId || 'ID Pending Payment'}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-white/[0.08] space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#A1A8B3]">Package</span>
                    <span className="text-white font-semibold truncate">{planName || 'No Active Plan'}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#A1A8B3]">Expiry Date</span>
                    <span className="font-mono text-white tabular-nums">{expiryDate || '—'}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#A1A8B3]">Remaining</span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        remainingDays !== null && remainingDays <= 5 ? 'text-[#F59E0B]' : 'text-[#22C55E]'
                      }`}
                    >
                      {remainingDays !== null ? `${Math.max(0, remainingDays)} days` : '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Drawer Routes */}
              <div className="space-y-1.5">
                {(
                  [
                    { key: 'home', label: 'Home Dashboard', icon: Home },
                    { key: 'profile', label: 'Profile', icon: User },
                    { key: 'settings', label: 'Settings', icon: Settings },
                    { key: 'medical', label: 'Medical & Rules', icon: HeartPulse },
                    { key: 'payment', label: 'Payments & Plans', icon: CreditCard },
                    { key: 'review', label: 'Reviews & Feedback', icon: Star },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = activeScreen === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => openScreen(item.key)}
                      className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#FF8A00] text-[#0B0D10] font-semibold'
                          : 'text-[#A1A8B3] hover:text-white hover:bg-[#202630]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={onLogout}
                className="w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Log Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Notification Center Sheet / Drawer */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setNotifOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-full max-w-md bg-[#171B22] border-l border-white/[0.08] h-full flex flex-col z-10">
            <div className="p-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">Notification Center</h2>
                <p className="text-xs text-[#A1A8B3]">{unreadCount} unread alert{unreadCount === 1 ? '' : 's'}</p>
              </div>
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                aria-label="Close notifications"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#A1A8B3] hover:text-white hover:bg-[#202630] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 py-2.5 border-b border-white/[0.08] flex gap-1.5 overflow-x-auto">
              {CATEGORY_LABELS.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setNotifCategory(cat.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    notifCategory === cat.key
                      ? 'bg-[#FF8A00] text-[#0B0D10]'
                      : 'bg-[#202630] text-[#A1A8B3] hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {filteredNotifications.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#A1A8B3]">
                  No notifications in this category.
                </div>
              ) : (
                filteredNotifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 rounded-2xl border space-y-2 ${
                      n.is_read
                        ? 'bg-[#202630]/60 border-white/[0.06]'
                        : 'bg-[#202630] border-[#FF8A00]/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-[#FF8A00]">
                          {(n.category || 'GENERAL').replace('_', ' ')}
                        </div>
                        <div className="text-sm font-semibold text-white">{n.title}</div>
                      </div>
                      {!n.is_read && !n.isSystem && (
                        <button
                          type="button"
                          onClick={() => onMarkRead(n.id)}
                          className="min-h-[36px] px-2.5 rounded-lg bg-[#171B22] border border-white/[0.1] text-xs font-semibold text-[#FF8A00] hover:bg-black/40 inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Read
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-[#A1A8B3] leading-relaxed">{n.message}</p>
                    <div className="text-[11px] font-mono text-[#A1A8B3]/70 flex items-center gap-1.5">
                      <Calendar className="w-3 h-3" />
                      {formatDateTime(n.created_at)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
