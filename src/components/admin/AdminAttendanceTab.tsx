import { useState, type FormEvent } from 'react';
import { Download, LogIn, LogOut, Search, ShieldAlert } from 'lucide-react';
import { apiFetch, downloadCsv, formatTimeOnly } from '../../lib/api';
import {
  CMD_BTN_PRIMARY,
  CMD_BTN_SECONDARY,
  CMD_CARD,
  CMD_INPUT,
  CMD_SUBCARD,
  statusColorText,
} from './adminTypes';

export interface AdminAttendancePayload {
  serverDate: string;
  summary: {
    todayCount: number;
    currentlyInside: number;
    completedToday: number;
    blockedMembersCount: number;
  };
  records: Array<{
    id: number;
    member_id: number;
    member_code: string;
    client_id: string | null;
    full_name: string;
    mobile: string;
    account_status: string;
    plan_name: string | null;
    membership_status: string | null;
    expiry_date: string | null;
    attendance_date: string;
    in_time: string;
    out_time: string | null;
    status: string;
  }>;
  blockedOrInactiveMembers: Array<{
    id: number;
    member_code: string;
    client_id: string | null;
    full_name: string;
    mobile: string;
    account_status: string;
    plan_name: string | null;
    membership_status: string;
    expiry_date: string | null;
  }>;
  activeEligibleMembers: Array<{
    id: number;
    member_code: string;
    client_id: string | null;
    full_name: string;
    plan_name: string;
    expiry_date: string;
  }>;
}

interface AdminAttendanceTabProps {
  data: AdminAttendancePayload;
  dateFilter: string;
  setDateFilter: (d: string) => void;
  statusFilter: string;
  setStatusFilter: (s: string) => void;
  search: string;
  setSearch: (q: string) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onFeedback: (type: 'ok' | 'err', text: string) => void;
  onRefresh: () => Promise<void>;
}

export function AdminAttendanceTab({
  data,
  dateFilter,
  setDateFilter,
  statusFilter,
  setStatusFilter,
  search,
  setSearch,
  busy,
  setBusy,
  onFeedback,
  onRefresh,
}: AdminAttendanceTabProps) {
  const [selectedMemberId, setSelectedMemberId] = useState('');

  async function handleDeskCheckIn(e: FormEvent) {
    e.preventDefault();
    if (!selectedMemberId) return;
    setBusy(true);
    try {
      await apiFetch('/api/admin/attendance/check-in', {
        method: 'POST',
        body: JSON.stringify({ memberId: Number(selectedMemberId) }),
      });
      onFeedback('ok', 'Member checked in cleanly.');
      setSelectedMemberId('');
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Check-in blocked');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeskCheckOut(attId: number) {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/attendance/check-out/${attId}`, { method: 'POST' });
      onFeedback('ok', 'Member checked out.');
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Check-out failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Live KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Today Check-Ins ({data.serverDate})</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#FF8A00] tabular-nums">{data.summary.todayCount}</div>
        </div>
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Currently Checked In</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums">{data.summary.currentlyInside}</div>
        </div>
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Completed Today</div>
          <div className="mt-1 font-mono text-2xl font-bold text-sky-400 tabular-nums">{data.summary.completedToday}</div>
        </div>
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Access-Blocked Accounts</div>
          <div className="mt-1 font-mono text-2xl font-bold text-rose-400 tabular-nums">{data.summary.blockedMembersCount}</div>
        </div>
      </div>

      {/* Desk Check-In & Filters */}
      <div className="grid lg:grid-cols-12 gap-4">
        <form onSubmit={handleDeskCheckIn} className={`lg:col-span-5 ${CMD_CARD} p-4 flex flex-wrap items-center gap-2.5`}>
          <select
            value={selectedMemberId}
            onChange={(e) => setSelectedMemberId(e.target.value)}
            className="flex-1 min-w-[200px] px-3 py-2 text-xs bg-[#070B14] border border-white/15 rounded-lg text-white"
          >
            <option value="">Front-Desk Check-In (Active Members Only)...</option>
            {data.activeEligibleMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name} ({m.client_id || m.member_code})
              </option>
            ))}
          </select>
          <button type="submit" disabled={busy || !selectedMemberId} className={CMD_BTN_PRIMARY}>
            <span className="inline-flex items-center gap-1.5">
              <LogIn className="w-3.5 h-3.5" /> Check In
            </span>
          </button>
        </form>

        <div className={`lg:col-span-7 ${CMD_CARD} p-4 flex flex-wrap items-center justify-between gap-2.5`}>
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search member..."
                className={`${CMD_INPUT} pl-8 py-1.5 text-xs`}
              />
            </div>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-[#070B14] border border-white/15 rounded-lg text-white"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-[#070B14] border border-white/15 rounded-lg text-slate-200"
            >
              <option value="">All Statuses</option>
              <option value="CHECKED_IN">CHECKED_IN</option>
              <option value="CHECKED_OUT">CHECKED_OUT</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'hive-member-attendance.csv',
                data.records.map((r) => ({
                  client_id: r.client_id || r.member_code,
                  full_name: r.full_name,
                  date: r.attendance_date,
                  in_time: r.in_time,
                  out_time: r.out_time || '',
                  status: r.status,
                }))
              )
            }
            className={CMD_BTN_SECONDARY}
          >
            <span className="inline-flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> Export
            </span>
          </button>
        </div>
      </div>

      {/* Main Attendance & Access Control Split */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className={`lg:col-span-8 ${CMD_CARD} overflow-hidden`}>
          <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Member Attendance Log</h3>
            <span className="text-[11px] font-mono text-slate-400">{data.records.length} record(s)</span>
          </div>
          <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#070B14] text-slate-400 border-b border-white/[0.08] sticky top-0">
                <tr>
                  <th className="text-left px-4 py-2.5">Member</th>
                  <th className="text-left px-4 py-2.5">Date</th>
                  <th className="text-left px-4 py-2.5">In → Out</th>
                  <th className="text-left px-4 py-2.5">Status</th>
                  <th className="text-right px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {data.records.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      No attendance check-ins match your filters.
                    </td>
                  </tr>
                ) : (
                  data.records.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-white">{r.full_name}</div>
                        <div className="font-mono text-[11px] text-amber-300">{r.client_id || r.member_code}</div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-300 tabular-nums">{r.attendance_date}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-300 tabular-nums">
                        {formatTimeOnly(r.in_time)} → {r.out_time ? formatTimeOnly(r.out_time) : 'Active'}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`font-mono font-semibold ${statusColorText(r.status)}`}>{r.status}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {r.status === 'CHECKED_IN' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeskCheckOut(r.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF8A00] hover:text-amber-300 cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" /> Check Out
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Access Blocked Directory */}
        <div className={`lg:col-span-4 ${CMD_CARD} p-4 space-y-3`}>
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <ShieldAlert className="w-4 h-4 text-rose-400" /> Access Blocked Members
          </div>
          <p className="text-xs text-slate-400">
            Attendance check-in is automatically blocked for unpaid, expired, frozen, or suspended accounts.
          </p>
          <div className="space-y-2 max-h-[400px] overflow-y-auto">
            {data.blockedOrInactiveMembers.length === 0 ? (
              <div className={`${CMD_SUBCARD} p-3 text-xs text-slate-400`}>All registered members have active gym access.</div>
            ) : (
              data.blockedOrInactiveMembers.map((b) => (
                <div key={b.id} className={`${CMD_SUBCARD} p-3 text-xs flex items-center justify-between gap-2`}>
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{b.full_name}</div>
                    <div className="font-mono text-[11px] text-slate-400 truncate">
                      {b.client_id || b.member_code} · {b.mobile}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono text-[11px] font-semibold text-rose-400">
                    {b.account_status !== 'ACTIVE' ? b.account_status : b.membership_status}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
