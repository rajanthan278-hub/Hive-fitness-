import { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, RefreshCw } from 'lucide-react';
import { apiFetch, downloadCsv } from '../../lib/api';
import { CMD_BTN_GOLD, CMD_BTN_PRIMARY, CMD_BTN_SECONDARY, CMD_CARD, CMD_INPUT, CMD_LABEL } from './adminTypes';

export const ADMIN_REPORT_TYPES: Array<{ key: string; label: string; category: string }> = [
  { key: 'member_registrations', label: 'Member Registrations', category: 'Members' },
  { key: 'revenue', label: 'Revenue & Payments', category: 'Finance' },
  { key: 'membership_renewals', label: 'Membership Renewals', category: 'Memberships' },
  { key: 'expired_memberships', label: 'Expired Memberships', category: 'Memberships' },
  { key: 'member_attendance', label: 'Member Attendance', category: 'Operations' },
  { key: 'staff_attendance', label: 'Staff Attendance', category: 'Staff' },
  { key: 'staff_directory', label: 'Staff & Trainer Directory', category: 'Staff' },
  { key: 'reviews', label: 'Member Reviews & Ratings', category: 'Feedback' },
  { key: 'daily_weight_progress', label: 'Daily Weight Entries', category: 'Progress' },
  { key: 'freeze_requests', label: 'Membership Freeze Requests', category: 'Approvals' },
  { key: 'extension_requests', label: 'Membership Extension Requests', category: 'Approvals' },
  { key: 'leave_requests', label: 'Staff Leave Requests', category: 'Approvals' },
  { key: 'permission_requests', label: 'Staff Permission Requests', category: 'Approvals' },
  { key: 'login_history', label: 'System Login History', category: 'Security' },
  { key: 'activity_logs', label: 'Immutable Audit Logs', category: 'Security' },
];

interface AdminReportsTabProps {
  onFeedback: (type: 'ok' | 'err', text: string) => void;
}

export function AdminReportsTab({ onFeedback }: AdminReportsTabProps) {
  const [reportType, setReportType] = useState<string>('member_registrations');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ type: reportType });
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      const res = await apiFetch<{ type: string; from: string; to: string; rows: Array<Record<string, unknown>> }>(
        `/api/admin/reports?${qs.toString()}`
      );
      setRows(res.rows || []);
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to generate report');
    } finally {
      setLoading(false);
    }
  }, [reportType, fromDate, toDate, onFeedback]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  const activeMeta = ADMIN_REPORT_TYPES.find((r) => r.key === reportType);

  return (
    <div className="space-y-5">
      {/* Report Configuration Controls */}
      <div className={`${CMD_CARD} p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">Reports &amp; Analytics Generator</h3>
            <p className="text-xs text-slate-400">
              Select any operational dataset, narrow by date range, preview live records, and export CSV
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={fetchReport} disabled={loading} className={CMD_BTN_SECONDARY}>
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </span>
            </button>
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={() => downloadCsv(`hive_fitness_${reportType}_${new Date().toISOString().slice(0, 10)}.csv`, rows)}
              className={CMD_BTN_PRIMARY}
            >
              <span className="inline-flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" />
                Export CSV ({rows.length})
              </span>
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-white/[0.06]">
          <div className="lg:col-span-2">
            <label className={CMD_LABEL}>Report Dataset</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className={CMD_INPUT}
            >
              {ADMIN_REPORT_TYPES.map((rt) => (
                <option key={rt.key} value={rt.key}>
                  [{rt.category}] {rt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={CMD_LABEL}>From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className={CMD_INPUT}
            />
          </div>
          <div>
            <label className={CMD_LABEL}>To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className={CMD_INPUT}
            />
          </div>
        </div>

        {/* Quick Dataset Selector Grid */}
        <div className="flex flex-wrap gap-2 pt-1">
          {ADMIN_REPORT_TYPES.map((rt) => (
            <button
              key={rt.key}
              type="button"
              onClick={() => setReportType(rt.key)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                reportType === rt.key
                  ? 'bg-[#FF8A00] text-[#070B14] font-semibold'
                  : 'bg-[#070B14] border border-white/[0.08] text-slate-300 hover:text-white hover:border-white/20'
              }`}
            >
              {rt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Preview Table */}
      <div className={`${CMD_CARD} overflow-hidden`}>
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#FF8A00]" />
            <span className="text-sm font-semibold text-white">{activeMeta?.label || reportType}</span>
            <span className="font-mono text-xs text-slate-400 tabular-nums">({rows.length} rows)</span>
          </div>
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
              className={CMD_BTN_GOLD}
            >
              Clear Date Range
            </button>
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading report records...</div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No records matched the selected report type and date range.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[520px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#0B1120] border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  {columns.map((col) => (
                    <th key={col} className="px-4 py-3 font-medium whitespace-nowrap">
                      {col.replace(/_/g, ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.02]">
                    {columns.map((col) => {
                      const raw = row[col];
                      const display =
                        raw === null || raw === undefined || raw === ''
                          ? '—'
                          : typeof raw === 'number'
                          ? String(raw)
                          : String(raw);
                      return (
                        <td
                          key={col}
                          className="px-4 py-2.5 text-slate-200 max-w-[260px] truncate font-mono text-[11px] tabular-nums"
                          title={display}
                        >
                          {display}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
