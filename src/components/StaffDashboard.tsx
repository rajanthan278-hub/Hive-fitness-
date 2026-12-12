import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  Plus,
  Scale,
  UserPlus,
} from 'lucide-react';
import { apiFetch, formatDateTime, formatDurationMinutes, formatTimeOnly } from '../lib/api';
import { WeightProgressChart, type WeightPoint } from './Charts';
import { formatWeightSessionLabel, type AuthUser } from '../types/gym';
import { HIVE_LOGO_SRC } from './HiveLogo';

interface StaffDashboardData {
  serverDate: string;
  serverTime: string;
  staff: {
    id: number;
    staff_code: string;
    name: string;
    email: string;
    role_title: string;
    responsibilities: string;
    can_trainer_duties: number;
    is_active: number;
  };
  activeSession: {
    id: number;
    attendance_date: string;
    in_time: string;
  } | null;
  attendanceHistory: Array<{
    id: number;
    attendance_date: string;
    in_time: string;
    out_time: string | null;
    total_minutes: number;
    status: string;
    correction_note: string;
  }>;
  leaveRequests: Array<{
    id: number;
    start_date: string;
    end_date: string;
    total_days: number;
    reason: string;
    status: string;
    admin_note: string;
    created_at: string;
  }>;
  permissionRequests: Array<{
    id: number;
    request_date: string;
    from_time: string;
    to_time: string;
    reason: string;
    status: string;
    admin_note: string;
    created_at: string;
  }>;
  batches: Array<{
    id: number;
    title: string;
    session_date: string;
    session_time: string;
    capacity: number;
    workout_focus: string;
    description: string;
    coach_name: string | null;
    status: string;
    participant_count: number;
    completed_at: string | null;
  }>;
  batchSessions: Array<{
    id: number;
    batch_id: number;
    member_id: number;
    member_code: string;
    client_id?: string | null;
    full_name: string;
    attended_date: string;
    notes: string;
  }>;
  memberDirectoryForSessions: Array<{
    id: number;
    member_code: string;
    client_id?: string | null;
    full_name: string;
  }>;
  notifications: Array<{
    id: number;
    title: string;
    message: string;
    target_audience: string;
    created_at: string;
    is_read: number;
  }>;
}

interface MemberWeightItem {
  id: number;
  memberCode: string;
  clientId?: string | null;
  memberName: string;
  startingWeightKg: number | null;
  currentWeightKg: number | null;
  history: WeightPoint[];
}

type StaffTab = 'attendance' | 'requests' | 'batches' | 'weights' | 'notifications';

export function StaffDashboard({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const [tab, setTab] = useState<StaffTab>('attendance');
  const [data, setData] = useState<StaffDashboardData | null>(null);
  const [weightList, setWeightList] = useState<MemberWeightItem[]>([]);
  const [selectedMemberWeightId, setSelectedMemberWeightId] = useState<number | null>(null);
  const [attFilter, setAttFilter] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Leave form
  const [leaveStart, setLeaveStart] = useState('');
  const [leaveEnd, setLeaveEnd] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  // Permission form
  const [permDate, setPermDate] = useState('');
  const [permFrom, setPermFrom] = useState('10:00');
  const [permTo, setPermTo] = useState('12:00');
  const [permReason, setPermReason] = useState('');

  // Batch creation
  const [batchTitle, setBatchTitle] = useState('');
  const [batchDate, setBatchDate] = useState('');
  const [batchTime, setBatchTime] = useState('07:00 AM');
  const [batchCap, setBatchCap] = useState('20');
  const [batchFocus, setBatchFocus] = useState('');
  const [batchDesc, setBatchDesc] = useState('');

  // Drop-in participant logging
  const [activeBatchForAdd, setActiveBatchForAdd] = useState<number | null>(null);
  const [dropInMemberId, setDropInMemberId] = useState<number>(0);
  const [dropInNotes, setDropInNotes] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch<StaffDashboardData>('/api/staff/dashboard');
      setData(res);
      if (!batchDate) setBatchDate(res.serverDate);
      if (!permDate) setPermDate(res.serverDate);
      if (res.memberDirectoryForSessions.length > 0 && dropInMemberId === 0) {
        setDropInMemberId(res.memberDirectoryForSessions[0].id);
      }
      if (res.staff.can_trainer_duties) {
        const wRes = await apiFetch<{ members: MemberWeightItem[] }>('/api/staff/members-weight');
        setWeightList(wRes.members);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load staff dashboard' });
    } finally {
      setLoading(false);
    }
  }, [batchDate, permDate, dropInMemberId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const calculatedLeaveDays = useMemo(() => {
    if (!leaveStart || !leaveEnd || leaveEnd < leaveStart) return 0;
    return Math.round((new Date(leaveEnd + 'T00:00:00Z').getTime() - new Date(leaveStart + 'T00:00:00Z').getTime()) / 86400000) + 1;
  }, [leaveStart, leaveEnd]);

  const filteredAttendance = useMemo(() => {
    if (!data) return [];
    const today = data.serverDate;
    if (attFilter === 'daily') {
      return data.attendanceHistory.filter((a) => a.attendance_date === today);
    }
    if (attFilter === 'weekly') {
      const wkAgo = new Date(today + 'T00:00:00Z');
      wkAgo.setUTCDate(wkAgo.getUTCDate() - 7);
      const cut = wkAgo.toISOString().slice(0, 10);
      return data.attendanceHistory.filter((a) => a.attendance_date >= cut);
    }
    const monthPrefix = today.slice(0, 7);
    return data.attendanceHistory.filter((a) => a.attendance_date.startsWith(monthPrefix));
  }, [data, attFilter]);

  async function handleStaffCheckIn() {
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/staff/attendance/check-in', { method: 'POST' });
      setFeedback({ type: 'ok', text: 'Staff In-Time recorded from server clock.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Check-in failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleStaffCheckOut() {
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/staff/attendance/check-out', { method: 'POST' });
      setFeedback({ type: 'ok', text: 'Staff Out-Time recorded and working hours calculated.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Check-out failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleLeaveSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/staff/leave-request', {
        method: 'POST',
        body: JSON.stringify({ startDate: leaveStart, endDate: leaveEnd, reason: leaveReason }),
      });
      setLeaveStart('');
      setLeaveEnd('');
      setLeaveReason('');
      setFeedback({ type: 'ok', text: 'Leave request submitted for Admin approval.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Leave request failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handlePermissionSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/staff/permission-request', {
        method: 'POST',
        body: JSON.stringify({ requestDate: permDate, fromTime: permFrom, toTime: permTo, reason: permReason }),
      });
      setPermReason('');
      setFeedback({ type: 'ok', text: 'Permission request submitted for Admin approval.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Permission request failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateBatch(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/staff/batches', {
        method: 'POST',
        body: JSON.stringify({
          title: batchTitle,
          sessionDate: batchDate,
          sessionTime: batchTime,
          capacity: Number(batchCap),
          workoutFocus: batchFocus,
          description: batchDesc,
        }),
      });
      setBatchTitle('');
      setBatchFocus('');
      setBatchDesc('');
      setFeedback({ type: 'ok', text: 'Flexible batch session created.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Batch creation failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddParticipant(e: FormEvent) {
    e.preventDefault();
    if (!activeBatchForAdd || !dropInMemberId) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/staff/batches/${activeBatchForAdd}/participant`, {
        method: 'POST',
        body: JSON.stringify({ memberId: dropInMemberId, notes: dropInNotes }),
      });
      setDropInNotes('');
      setActiveBatchForAdd(null);
      setFeedback({ type: 'ok', text: 'Drop-in participant logged to batch session.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to log participant' });
    } finally {
      setBusy(false);
    }
  }

  async function handleCompleteBatch(batchId: number) {
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/staff/batches/${batchId}/complete`, { method: 'POST' });
      setFeedback({ type: 'ok', text: 'Batch workout session marked Completed.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to complete batch' });
    } finally {
      setBusy(false);
    }
  }

  async function markNotificationRead(id: number) {
    await apiFetch(`/api/staff/notifications/${id}/read`, { method: 'POST' });
    await loadDashboard();
  }

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Loading Staff Workspace...
      </div>
    );
  }

  const isTrainerAuthorized = Boolean(data.staff.can_trainer_duties);
  const unreadCount = data.notifications.filter((n) => !n.is_read).length;
  const selectedWeightMember = weightList.find((m) => m.id === selectedMemberWeightId) ?? null;

  const navItems: Array<{ key: StaffTab; label: string; icon: typeof LayoutDashboard }> = [
    { key: 'attendance', label: 'Attendance & Shift', icon: Clock },
    { key: 'requests', label: 'Leave & Permissions', icon: Calendar },
    { key: 'batches', label: 'Flexible Batches', icon: Dumbbell },
    { key: 'weights', label: 'Member Weight Progress', icon: Scale },
    { key: 'notifications', label: `Notifications${unreadCount > 0 ? ` (${unreadCount})` : ''}`, icon: Bell },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col shrink-0">
        <div className="p-5 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <img
              src={HIVE_LOGO_SRC}
              alt="HIVE FITNESS logo"
              className="h-9 w-12 rounded-lg object-cover border border-amber-500/40 shrink-0"
            />
            <div className="font-display text-2xl font-bold text-slate-900">HIVE FITNESS</div>
          </div>
          <div className="mt-1 text-xs text-slate-500 flex items-center gap-2">
            <span className="font-mono font-semibold text-amber-700">{data.staff.staff_code}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{data.staff.name}</span>
          </div>
          <div className="mt-1 text-xs text-slate-600">
            {data.staff.role_title} {isTrainerAuthorized ? '· Trainer Authorized' : ''}
          </div>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto p-4 border-t border-slate-200 hidden lg:block">
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2 px-3 border border-slate-200 hover:border-slate-300 rounded-lg text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="text-sm font-semibold text-slate-900 truncate">
            Staff Dashboard / {navItems.find((n) => n.key === tab)?.label}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-mono text-slate-500 hidden sm:inline">Server Date: {data.serverDate}</span>
            <button
              type="button"
              onClick={onLogout}
              className="lg:hidden text-xs font-semibold text-slate-700 border border-slate-200 px-2.5 py-1.5 rounded-md cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 max-w-6xl w-full mx-auto space-y-6">
          {feedback && (
            <div
              className={`p-3.5 rounded-lg border text-sm flex items-center justify-between gap-3 ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              <span>{feedback.text}</span>
              <button type="button" onClick={() => setFeedback(null)} className="text-xs font-semibold underline cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {tab === 'attendance' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs text-slate-500">Server-Controlled Shift Clock</div>
                  <div className="text-lg font-bold text-slate-900">
                    {data.activeSession ? 'Active Shift Running' : 'Currently Checked Out'}
                  </div>
                  <p className="text-xs text-slate-600">
                    {data.activeSession
                      ? `In-Time recorded automatically on login: ${formatDateTime(data.activeSession.in_time)}. Timestamps cannot be manually edited.`
                      : 'No active shift open. Start a shift using the server clock.'}
                  </p>
                </div>
                {data.activeSession ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleStaffCheckOut}
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Check Out (Record Out-Time)
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleStaffCheckIn}
                    className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Check In
                  </button>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-slate-900">Staff Attendance History</h2>
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                    {(['daily', 'weekly', 'monthly'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setAttFilter(f)}
                        className={`px-3 py-1 text-xs font-semibold rounded-md capitalize cursor-pointer ${
                          attFilter === f ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-6 py-3 font-semibold">Staff ID</th>
                        <th className="text-left px-6 py-3 font-semibold">Name</th>
                        <th className="text-left px-6 py-3 font-semibold">Date</th>
                        <th className="text-left px-6 py-3 font-semibold">In Time</th>
                        <th className="text-left px-6 py-3 font-semibold">Out Time</th>
                        <th className="text-right px-6 py-3 font-semibold">Total Hours</th>
                        <th className="text-left px-6 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAttendance.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-6 py-8 text-center text-slate-500">
                            No attendance records in this period.
                          </td>
                        </tr>
                      ) : (
                        filteredAttendance.map((a) => (
                          <tr key={a.id}>
                            <td className="px-6 py-3 font-mono text-xs">{data.staff.staff_code}</td>
                            <td className="px-6 py-3 font-medium">{data.staff.name}</td>
                            <td className="px-6 py-3 font-mono text-xs tabular-nums">{a.attendance_date}</td>
                            <td className="px-6 py-3 font-mono text-xs tabular-nums">{formatTimeOnly(a.in_time)}</td>
                            <td className="px-6 py-3 font-mono text-xs tabular-nums">{formatTimeOnly(a.out_time)}</td>
                            <td className="px-6 py-3 font-mono text-xs text-right tabular-nums">
                              {formatDurationMinutes(a.total_minutes)}
                            </td>
                            <td className="px-6 py-3 text-xs font-semibold">
                              {a.status}
                              {a.correction_note && (
                                <span className="block text-[11px] font-normal text-slate-500">{a.correction_note}</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'requests' && (
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Leave Management */}
              <div className="space-y-6">
                <form onSubmit={handleLeaveSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h2 className="text-base font-semibold text-slate-900">Submit Leave Request</h2>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date *</label>
                      <input
                        type="date"
                        required
                        value={leaveStart}
                        onChange={(e) => setLeaveStart(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">End Date *</label>
                      <input
                        type="date"
                        required
                        value={leaveEnd}
                        onChange={(e) => setLeaveEnd(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs flex justify-between">
                    <span className="text-slate-600">Calculated Leave Days</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">{calculatedLeaveDays} days</span>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Reason *</label>
                    <textarea
                      rows={2}
                      required
                      minLength={4}
                      value={leaveReason}
                      onChange={(e) => setLeaveReason(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    Submit Leave Request
                  </button>
                </form>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-900">
                    Leave History
                  </div>
                  <div className="divide-y divide-slate-100">
                    {data.leaveRequests.length === 0 ? (
                      <div className="p-5 text-xs text-slate-500 text-center">No leave requests submitted.</div>
                    ) : (
                      data.leaveRequests.map((l) => (
                        <div key={l.id} className="p-4 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-semibold text-slate-900">
                              {l.start_date} → {l.end_date} ({l.total_days}d)
                            </span>
                            <span
                              className={`font-bold ${
                                l.status === 'APPROVED'
                                  ? 'text-emerald-700'
                                  : l.status === 'REJECTED'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {l.status}
                            </span>
                          </div>
                          <div className="text-slate-600">{l.reason}</div>
                          {l.admin_note && <div className="text-slate-500">Admin Note: {l.admin_note}</div>}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Permission Management */}
              <div className="space-y-6">
                <form onSubmit={handlePermissionSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h2 className="text-base font-semibold text-slate-900">Submit Permission Request</h2>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
                    <input
                      type="date"
                      required
                      value={permDate}
                      onChange={(e) => setPermDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">From Time *</label>
                      <input
                        type="time"
                        required
                        value={permFrom}
                        onChange={(e) => setPermFrom(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">To Time *</label>
                      <input
                        type="time"
                        required
                        value={permTo}
                        onChange={(e) => setPermTo(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Reason *</label>
                    <textarea
                      rows={2}
                      required
                      minLength={4}
                      value={permReason}
                      onChange={(e) => setPermReason(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    Submit Permission Request
                  </button>
                </form>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-900">
                    Permission History
                  </div>
                  <div className="divide-y divide-slate-100">
                    {data.permissionRequests.length === 0 ? (
                      <div className="p-5 text-xs text-slate-500 text-center">No permission requests submitted.</div>
                    ) : (
                      data.permissionRequests.map((p) => (
                        <div key={p.id} className="p-4 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-semibold text-slate-900">
                              {p.request_date} · {p.from_time}–{p.to_time}
                            </span>
                            <span
                              className={`font-bold ${
                                p.status === 'APPROVED'
                                  ? 'text-emerald-700'
                                  : p.status === 'REJECTED'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {p.status}
                            </span>
                          </div>
                          <div className="text-slate-600">{p.reason}</div>
                          {p.admin_note && <div className="text-slate-500">Admin Note: {p.admin_note}</div>}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'batches' && (
            <div className="space-y-6">
              {!isTrainerAuthorized ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
                  <h2 className="text-base font-semibold text-slate-900">Trainer Authorization Required</h2>
                  <p className="text-sm text-slate-600">
                    Your Staff account does not currently have Trainer permissions enabled. Ask Admin to enable Trainer duties to create or manage batches.
                  </p>
                </div>
              ) : (
                <>
                  <form onSubmit={handleCreateBatch} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-semibold text-slate-900">Create Flexible Batch / Session</h2>
                      <span className="text-xs text-slate-500">Open drop-in capacity (no permanent Member locking)</span>
                    </div>
                    <div className="grid sm:grid-cols-4 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Batch Title *</label>
                        <input
                          type="text"
                          required
                          value={batchTitle}
                          onChange={(e) => setBatchTitle(e.target.value)}
                          placeholder="e.g. Morning Strength & Conditioning"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
                        <input
                          type="date"
                          required
                          value={batchDate}
                          onChange={(e) => setBatchDate(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Timing *</label>
                        <input
                          type="text"
                          required
                          value={batchTime}
                          onChange={(e) => setBatchTime(e.target.value)}
                          placeholder="07:00 AM"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div className="grid sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Capacity (2 - 200) *</label>
                        <input
                          type="number"
                          min={2}
                          max={200}
                          required
                          value={batchCap}
                          onChange={(e) => setBatchCap(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Workout Focus *</label>
                        <input
                          type="text"
                          required
                          value={batchFocus}
                          onChange={(e) => setBatchFocus(e.target.value)}
                          placeholder="Barbell compounds, metabolic conditioning"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Session Notes</label>
                      <input
                        type="text"
                        value={batchDesc}
                        onChange={(e) => setBatchDesc(e.target.value)}
                        placeholder="Optional warm-up or equipment setup notes"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Create Flexible Session
                    </button>
                  </form>

                  <div className="space-y-4">
                    {data.batches.map((b) => {
                      const participants = data.batchSessions.filter((s) => s.batch_id === b.id);
                      return (
                        <div key={b.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <div className="flex items-center gap-3">
                                <h3 className="text-base font-bold text-slate-900">{b.title}</h3>
                                <span
                                  className={`text-xs font-semibold ${
                                    b.status === 'COMPLETED' ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  {b.status}
                                </span>
                              </div>
                              <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
                                {b.session_date} · {b.session_time} · Participants: {b.participant_count}/{b.capacity}
                              </div>
                              <div className="mt-1 text-xs text-slate-600">Focus: {b.workout_focus}</div>
                            </div>

                            {b.status !== 'COMPLETED' && (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setActiveBatchForAdd(activeBatchForAdd === b.id ? null : b.id)}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 hover:border-slate-400 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer"
                                >
                                  <UserPlus className="w-3.5 h-3.5" />
                                  Log Drop-In Member
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleCompleteBatch(b.id)}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  Mark Completed
                                </button>
                              </div>
                            )}
                          </div>

                          {activeBatchForAdd === b.id && (
                            <form onSubmit={handleAddParticipant} className="p-4 rounded-lg bg-slate-50 border border-slate-200 grid sm:grid-cols-3 gap-3 items-end">
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Active Member</label>
                                <select
                                  value={dropInMemberId}
                                  onChange={(e) => setDropInMemberId(Number(e.target.value))}
                                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                                >
                                  {data.memberDirectoryForSessions.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.client_id || 'Pending Payment'} — {m.full_name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Session Note</label>
                                <input
                                  type="text"
                                  value={dropInNotes}
                                  onChange={(e) => setDropInNotes(e.target.value)}
                                  placeholder="Optional"
                                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                                />
                              </div>
                              <button
                                type="submit"
                                disabled={busy || data.memberDirectoryForSessions.length === 0}
                                className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                Confirm Drop-In
                              </button>
                            </form>
                          )}

                          {participants.length > 0 && (
                            <div className="border-t border-slate-100 pt-3">
                              <div className="text-xs font-semibold text-slate-500 mb-2">Session Participants</div>
                              <div className="flex flex-wrap gap-2">
                                {participants.map((p) => (
                                  <span key={p.id} className="text-xs font-mono bg-slate-100 px-2.5 py-1 rounded text-slate-800">
                                    {p.client_id || 'Pending Payment'} · {p.full_name}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'weights' && (
            <div className="space-y-6">
              {!isTrainerAuthorized ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
                  <h2 className="text-base font-semibold text-slate-900">Trainer Authorization Required</h2>
                  <p className="text-sm text-slate-600">
                    Only Trainer-authorized Staff can view member weight progress trends.
                  </p>
                </div>
              ) : (
                <div className="grid lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200">
                      <h2 className="text-base font-semibold text-slate-900">Member Weight Directory</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Privacy-scoped view: ID, Name &amp; Weights only. No medical or contact info exposed.
                      </p>
                    </div>
                    <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                      {weightList.length === 0 ? (
                        <div className="p-6 text-center text-sm text-slate-500">No members registered yet.</div>
                      ) : (
                        weightList.map((m) => {
                          const selected = selectedMemberWeightId === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setSelectedMemberWeightId(m.id)}
                              className={`w-full px-5 py-3.5 text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                                selected ? 'bg-amber-50' : 'hover:bg-slate-50'
                              }`}
                            >
                              <div>
                                <div className="font-mono text-xs font-semibold text-amber-700">{m.clientId || 'Pending Payment'}</div>
                                <div className="text-sm font-semibold text-slate-900">{m.memberName}</div>
                              </div>
                              <div className="text-right font-mono text-xs tabular-nums">
                                <div className="text-slate-900 font-semibold">
                                  {m.currentWeightKg !== null ? `${m.currentWeightKg.toFixed(3)} kg` : '—'}
                                </div>
                                <div className="text-slate-500">
                                  Start: {m.startingWeightKg !== null ? `${m.startingWeightKg.toFixed(3)} kg` : '—'}
                                </div>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                    {!selectedWeightMember ? (
                      <div className="py-16 text-center text-sm text-slate-500">
                        Select a Member from the list to inspect their daily weight history and progress graph.
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                          <div>
                            <div className="font-mono text-xs font-semibold text-amber-700">
                              {selectedWeightMember.clientId || 'Pending Payment'}
                            </div>
                            <h3 className="text-lg font-bold text-slate-900">{selectedWeightMember.memberName}</h3>
                          </div>
                          <div className="text-right font-mono text-xs tabular-nums">
                            <div>
                              Starting:{' '}
                              <span className="font-semibold">
                                {selectedWeightMember.startingWeightKg?.toFixed(3) ?? '—'} kg
                              </span>
                            </div>
                            <div>
                              Current:{' '}
                              <span className="font-semibold text-amber-700">
                                {selectedWeightMember.currentWeightKg?.toFixed(3) ?? '—'} kg
                              </span>
                            </div>
                          </div>
                        </div>

                        <WeightProgressChart
                          history={selectedWeightMember.history}
                          startingWeight={selectedWeightMember.startingWeightKg}
                        />

                        <div className="border border-slate-200 rounded-lg overflow-hidden">
                          <table className="w-full text-sm">
                            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                              <tr>
                                <th className="text-left px-4 py-2.5 font-semibold">Day</th>
                                <th className="text-left px-4 py-2.5 font-semibold">Date</th>
                                <th className="text-left px-4 py-2.5 font-semibold">Session</th>
                                <th className="text-right px-4 py-2.5 font-semibold">Weight</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {selectedWeightMember.history.map((h) => (
                                <tr key={h.id}>
                                  <td className="px-4 py-2 font-mono font-semibold">Day {h.day_number}</td>
                                  <td className="px-4 py-2 font-mono text-xs text-slate-500 tabular-nums">{h.entry_date}</td>
                                  <td className="px-4 py-2 text-xs font-medium text-slate-700">{formatWeightSessionLabel(h.session_type)}</td>
                                  <td className="px-4 py-2 font-mono text-right font-semibold tabular-nums">
                                    {h.weight_kg.toFixed(3)} kg
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Staff Notifications</h2>
              {data.notifications.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No notifications for Staff yet.</div>
              ) : (
                <div className="space-y-3">
                  {data.notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`p-4 rounded-lg border space-y-2 ${
                        n.is_read ? 'border-slate-200 bg-white' : 'border-amber-300 bg-amber-50/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-sm text-slate-900">{n.title}</div>
                        <span className="text-xs font-mono text-slate-500">{n.is_read ? 'Read' : 'Unread'}</span>
                      </div>
                      <p className="text-sm text-slate-700">{n.message}</p>
                      <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                        <span>{formatDateTime(n.created_at)}</span>
                        {!n.is_read && (
                          <button
                            type="button"
                            onClick={() => markNotificationRead(n.id)}
                            className="inline-flex items-center gap-1 font-semibold text-amber-700 hover:underline cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark as Read
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
