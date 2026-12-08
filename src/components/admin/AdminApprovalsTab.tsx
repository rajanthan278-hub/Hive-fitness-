import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { apiFetch, formatDateTime, formatINR } from '../../lib/api';
import { formatWeightSessionLabel } from '../../types/gym';
import { CMD_CARD, CMD_INPUT, statusColorText } from './adminTypes';

export interface AdminApprovalsPayload {
  leaves: Array<Record<string, unknown>>;
  permissions: Array<Record<string, unknown>>;
  freezes: Array<Record<string, unknown>>;
  extensions: Array<Record<string, unknown>>;
  weightCorrections: Array<Record<string, unknown>>;
  pendingPayments: Array<Record<string, unknown>>;
}

interface AdminApprovalsTabProps {
  data: AdminApprovalsPayload;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onFeedback: (type: 'ok' | 'err', text: string) => void;
  onRefresh: () => Promise<void>;
}

type QueueType = 'pendingPayments' | 'freezes' | 'extensions' | 'leaves' | 'permissions' | 'weightCorrections';

export function AdminApprovalsTab({
  data,
  busy,
  setBusy,
  onFeedback,
  onRefresh,
}: AdminApprovalsTabProps) {
  const [sub, setSub] = useState<QueueType>('pendingPayments');
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});

  async function reviewItem(
    endpoint: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    setBusy(true);
    try {
      await apiFetch(endpoint, { method: 'POST', body: JSON.stringify(payload) });
      onFeedback('ok', successMsg);
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Review failed');
    } finally {
      setBusy(false);
    }
  }

  const pendingCount = (rows: Array<Record<string, unknown>>, statusField = 'status') =>
    rows.filter((r) => r[statusField] === 'PENDING' || r[statusField] === 'PENDING_VERIFICATION').length;

  const queues: Array<{ key: QueueType; label: string; count: number }> = [
    { key: 'pendingPayments', label: 'Payments', count: data.pendingPayments.length },
    { key: 'freezes', label: 'Freezes', count: pendingCount(data.freezes) },
    { key: 'extensions', label: 'Extensions', count: pendingCount(data.extensions) },
    { key: 'leaves', label: 'Staff Leaves', count: pendingCount(data.leaves) },
    { key: 'permissions', label: 'Staff Permissions', count: pendingCount(data.permissions) },
    { key: 'weightCorrections', label: 'Weight Corrections', count: pendingCount(data.weightCorrections) },
  ];

  const rows = data[sub];

  return (
    <div className="space-y-5">
      <div className={`${CMD_CARD} p-4 flex flex-wrap items-center gap-2`}>
        {queues.map((q) => (
          <button
            key={q.key}
            type="button"
            onClick={() => setSub(q.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              sub === q.key
                ? 'bg-[#FF8A00] text-[#070B14]'
                : 'bg-[#070B14] text-slate-300 border border-white/[0.08] hover:text-white'
            }`}
          >
            {q.label} ({q.count} pending)
          </button>
        ))}
      </div>

      <div className={`${CMD_CARD} divide-y divide-white/[0.06]`}>
        {rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">No records in this approval queue.</div>
        ) : (
          rows.map((r) => {
            const id = Number(r.id);
            const noteKey = `${sub}-${id}`;
            const status = String(r.status || r.payment_status || 'PENDING');
            const isPending = status === 'PENDING' || status === 'PENDING_VERIFICATION';

            return (
              <div key={noteKey} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">
                      {String(r.full_name || r.staff_name || 'User')}
                    </span>
                    <span className="font-mono text-amber-300">
                      {String(r.client_id || r.member_code || r.staff_code || '')}
                    </span>
                    <span className={`font-mono font-semibold ${statusColorText(status)}`}>{status}</span>
                  </div>

                  {sub === 'pendingPayments' && (
                    <div className="text-slate-300">
                      {String(r.plan_name)} · {formatINR(Number(r.amount))} via {String(r.payment_method)} · Ref{' '}
                      <span className="font-mono">{String(r.transaction_ref)}</span>
                    </div>
                  )}
                  {sub === 'freezes' && (
                    <div className="text-slate-300">
                      {String(r.plan_name)} · Freeze {String(r.start_date)} → {String(r.end_date)} · Reason: {String(r.reason)}
                    </div>
                  )}
                  {sub === 'extensions' && (
                    <div className="text-slate-300">
                      {String(r.plan_name)} · +{String(r.requested_days)} days (Requested expiry {String(r.new_requested_expiry)}) · Reason: {String(r.reason)}
                    </div>
                  )}
                  {sub === 'leaves' && (
                    <div className="text-slate-300">
                      {String(r.start_date)} → {String(r.end_date)} ({String(r.total_days)}d) · Reason: {String(r.reason)}
                    </div>
                  )}
                  {sub === 'permissions' && (
                    <div className="text-slate-300">
                      {String(r.request_date)} ({String(r.from_time)} – {String(r.to_time)}) · Reason: {String(r.reason)}
                    </div>
                  )}
                  {sub === 'weightCorrections' && (
                    <div className="text-slate-300">
                      {String(r.entry_date)} ({formatWeightSessionLabel(String(r.session_type))}) · Recorded{' '}
                      <span className="font-mono">{Number(r.current_weight_kg).toFixed(3)} kg</span> → Requested{' '}
                      <span className="font-mono text-amber-300">{Number(r.requested_weight_kg).toFixed(3)} kg</span> · Reason: {String(r.reason)}
                    </div>
                  )}

                  <div className="text-[11px] text-slate-500">
                    Submitted {formatDateTime(String(r.created_at || r.payment_date || ''))}
                    {r.admin_note ? ` · Admin Note: ${String(r.admin_note)}` : ''}
                  </div>
                </div>

                {isPending && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <input
                      type="text"
                      value={noteMap[noteKey] || ''}
                      onChange={(e) => setNoteMap((prev) => ({ ...prev, [noteKey]: e.target.value }))}
                      placeholder={sub === 'weightCorrections' ? 'Mandatory audit note...' : 'Optional note...'}
                      className={`${CMD_INPUT} w-48 py-1.5 text-xs`}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const adminNote = noteMap[noteKey] || '';
                        if (sub === 'pendingPayments') {
                          reviewItem(`/api/admin/payments/${id}/verify`, { action: 'APPROVE', notes: adminNote }, 'Payment verified and activated.');
                        } else if (sub === 'freezes') {
                          reviewItem(`/api/admin/freeze-requests/${id}/review`, { decision: 'APPROVED', adminNote }, 'Freeze request approved.');
                        } else if (sub === 'extensions') {
                          reviewItem(`/api/admin/extension-requests/${id}/review`, { decision: 'APPROVED', adminNote }, 'Extension request approved.');
                        } else if (sub === 'leaves') {
                          reviewItem(`/api/admin/leave-requests/${id}/review`, { decision: 'APPROVED', adminNote }, 'Leave request approved.');
                        } else if (sub === 'permissions') {
                          reviewItem(`/api/admin/permission-requests/${id}/review`, { decision: 'APPROVED', adminNote }, 'Permission request approved.');
                        } else {
                          reviewItem(`/api/admin/weight-correction-requests/${id}/review`, { decision: 'APPROVED', adminNote }, 'Weight correction request logged as audited approval.');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 rounded-lg font-semibold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const adminNote = noteMap[noteKey] || '';
                        if (sub === 'pendingPayments') {
                          reviewItem(`/api/admin/payments/${id}/verify`, { action: 'REJECT', notes: adminNote }, 'Payment rejected.');
                        } else if (sub === 'freezes') {
                          reviewItem(`/api/admin/freeze-requests/${id}/review`, { decision: 'REJECTED', adminNote }, 'Freeze request rejected.');
                        } else if (sub === 'extensions') {
                          reviewItem(`/api/admin/extension-requests/${id}/review`, { decision: 'REJECTED', adminNote }, 'Extension request rejected.');
                        } else if (sub === 'leaves') {
                          reviewItem(`/api/admin/leave-requests/${id}/review`, { decision: 'REJECTED', adminNote }, 'Leave request rejected.');
                        } else if (sub === 'permissions') {
                          reviewItem(`/api/admin/permission-requests/${id}/review`, { decision: 'REJECTED', adminNote }, 'Permission request rejected.');
                        } else {
                          reviewItem(`/api/admin/weight-correction-requests/${id}/review`, { decision: 'REJECTED', adminNote }, 'Weight correction request rejected.');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 rounded-lg font-semibold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
