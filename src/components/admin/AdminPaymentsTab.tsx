import { useState, type FormEvent } from 'react';
import { Check, Download, Plus, Printer, Receipt, RotateCcw, X } from 'lucide-react';
import { apiFetch, downloadCsv, formatDateTime, formatINR } from '../../lib/api';
import { PLAN_DURATION_OPTIONS, type PlanDurationType } from '../../types/gym';
import {
  CMD_BTN_DANGER,
  CMD_BTN_PRIMARY,
  CMD_BTN_SECONDARY,
  CMD_CARD,
  CMD_INPUT,
  CMD_LABEL,
  CMD_SUBCARD,
  statusColorText,
  type AdminPaymentRow,
  type AdminPaymentsPayload,
  type SensitiveConfirmState,
} from './adminTypes';

interface AdminPaymentsTabProps {
  payData: AdminPaymentsPayload;
  payPeriod: string;
  setPayPeriod: (p: string) => void;
  payFrom: string;
  setPayFrom: (f: string) => void;
  payTo: string;
  setPayTo: (t: string) => void;
  payDurationFilter: string;
  setPayDurationFilter: (d: string) => void;
  payStatusFilter: string;
  setPayStatusFilter: (s: string) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onFeedback: (type: 'ok' | 'err', text: string) => void;
  onRefresh: () => Promise<void>;
  requestConfirm: (state: SensitiveConfirmState) => void;
}

export function AdminPaymentsTab({
  payData,
  payPeriod,
  setPayPeriod,
  payFrom,
  setPayFrom,
  payTo,
  setPayTo,
  payDurationFilter,
  setPayDurationFilter,
  payStatusFilter,
  setPayStatusFilter,
  busy,
  setBusy,
  onFeedback,
  onRefresh,
  requestConfirm,
}: AdminPaymentsTabProps) {
  const [selectedDetail, setSelectedDetail] = useState<AdminPaymentRow | null>(null);
  const [refundTarget, setRefundTarget] = useState<AdminPaymentRow | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');

  // Add payment method state
  const [showAddMethod, setShowAddMethod] = useState(false);
  const [pmName, setPmName] = useState('');
  const [pmInstructions, setPmInstructions] = useState('');
  const [pmRequiresVerify, setPmRequiresVerify] = useState(true);

  async function verifyPayment(paymentId: number, action: 'APPROVE' | 'REJECT') {
    setBusy(true);
    try {
      const res = await apiFetch<{ clientId?: string }>(`/api/admin/payments/${paymentId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      onFeedback(
        'ok',
        action === 'APPROVE'
          ? `Payment verified${res.clientId ? ` · Member ID ${res.clientId} active` : ''}.`
          : 'Payment marked FAILED.'
      );
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setBusy(false);
    }
  }

  function submitRefund(e: FormEvent) {
    e.preventDefault();
    if (!refundTarget) return;
    requestConfirm({
      title: 'Confirm Payment Refund & Membership Expiry',
      message: `Issue refund of ${formatINR(Number(refundAmount) || refundTarget.amount)} for ${refundTarget.full_name} (${refundTarget.client_id || refundTarget.member_code})? This will mark the payment REFUNDED and expire the associated membership.`,
      confirmLabel: 'Confirm Refund',
      tone: 'danger',
      onConfirm: async () => {
        setBusy(true);
        try {
          await apiFetch(`/api/admin/payments/${refundTarget.id}/refund`, {
            method: 'POST',
            body: JSON.stringify({
              refundAmount: Number(refundAmount),
              reason: refundReason,
            }),
          });
          onFeedback('ok', 'Refund recorded and membership updated.');
          setRefundTarget(null);
          setSelectedDetail(null);
          await onRefresh();
        } catch (err) {
          onFeedback('err', err instanceof Error ? err.message : 'Refund failed');
        } finally {
          setBusy(false);
        }
      },
    });
  }

  async function togglePaymentMethod(id: number, patch: { isActive?: boolean; requiresVerification?: boolean }) {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/payment-methods/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onFeedback('ok', 'Payment method configuration updated.');
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddPaymentMethod(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/admin/payment-methods', {
        method: 'POST',
        body: JSON.stringify({
          name: pmName,
          instructions: pmInstructions,
          requiresVerification: pmRequiresVerify,
        }),
      });
      onFeedback('ok', `Added payment method "${pmName}".`);
      setShowAddMethod(false);
      setPmName('');
      setPmInstructions('');
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to add method');
    } finally {
      setBusy(false);
    }
  }

  const s = payData.summary;

  return (
    <div className="space-y-5">
      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Verified Revenue ({payData.periodLabel})</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums">{formatINR(s.totalRevenue)}</div>
          <div className="text-[11px] text-slate-400 mt-1">{s.successfulCount} PAID transactions</div>
        </div>
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Pending Verification</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-300 tabular-nums">{formatINR(s.pendingAmount)}</div>
          <div className="text-[11px] text-slate-400 mt-1">{s.pendingCount} awaiting approval</div>
        </div>
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Failed Transactions</div>
          <div className="mt-1 font-mono text-2xl font-bold text-rose-400 tabular-nums">{formatINR(s.failedAmount)}</div>
          <div className="text-[11px] text-slate-400 mt-1">{s.failedCount} failed / rejected</div>
        </div>
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Refunds Issued</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-200 tabular-nums">{formatINR(s.refundAmount)}</div>
          <div className="text-[11px] text-slate-400 mt-1">{s.refundCount} refunded payments</div>
        </div>
      </div>

      {/* Plan Duration Breakdown Strip */}
      <div className={`${CMD_CARD} p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs`}>
        <div className={`${CMD_SUBCARD} p-3`}>
          <div className="text-slate-400">Monthly Plans</div>
          <div className="font-mono text-base font-bold text-white tabular-nums mt-0.5">{formatINR(s.monthlyCollections)}</div>
        </div>
        <div className={`${CMD_SUBCARD} p-3`}>
          <div className="text-slate-400">Quarterly Plans</div>
          <div className="font-mono text-base font-bold text-white tabular-nums mt-0.5">{formatINR(s.quarterlyCollections)}</div>
        </div>
        <div className={`${CMD_SUBCARD} p-3`}>
          <div className="text-slate-400">Half-Yearly Plans</div>
          <div className="font-mono text-base font-bold text-white tabular-nums mt-0.5">{formatINR(s.halfYearlyCollections)}</div>
        </div>
        <div className={`${CMD_SUBCARD} p-3`}>
          <div className="text-slate-400">Yearly Plans</div>
          <div className="font-mono text-base font-bold text-white tabular-nums mt-0.5">{formatINR(s.yearlyCollections)}</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className={`${CMD_CARD} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={payPeriod}
            onChange={(e) => setPayPeriod(e.target.value)}
            className="px-3 py-2 text-xs bg-[#070B14] border border-white/15 rounded-lg text-slate-200"
          >
            <option value="all">Period: All Time</option>
            <option value="today">Today</option>
            <option value="this_month">This Month</option>
            <option value="this_quarter">This Quarter</option>
            <option value="this_half_year">This Half-Year</option>
            <option value="this_year">This Year</option>
            <option value="custom">Custom Range</option>
          </select>
          {payPeriod === 'custom' && (
            <>
              <input type="date" value={payFrom} onChange={(e) => setPayFrom(e.target.value)} className="px-2.5 py-1.5 text-xs bg-[#070B14] border border-white/15 rounded-lg text-white" />
              <input type="date" value={payTo} onChange={(e) => setPayTo(e.target.value)} className="px-2.5 py-1.5 text-xs bg-[#070B14] border border-white/15 rounded-lg text-white" />
            </>
          )}
          <select
            value={payDurationFilter}
            onChange={(e) => setPayDurationFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-[#070B14] border border-white/15 rounded-lg text-slate-200"
          >
            <option value="">All Plan Durations</option>
            {PLAN_DURATION_OPTIONS.map((o) => (
              <option key={o.type} value={o.type}>
                {o.type}
              </option>
            ))}
          </select>
          <select
            value={payStatusFilter}
            onChange={(e) => setPayStatusFilter(e.target.value as '' | 'PAID' | 'PENDING_VERIFICATION' | 'FAILED' | 'REFUNDED')}
            className="px-3 py-2 text-xs bg-[#070B14] border border-white/15 rounded-lg text-slate-200"
          >
            <option value="">All Statuses</option>
            <option value="PAID">PAID</option>
            <option value="PENDING_VERIFICATION">PENDING_VERIFICATION</option>
            <option value="FAILED">FAILED</option>
            <option value="REFUNDED">REFUNDED</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() =>
            downloadCsv(
              'hive-payments-report.csv',
              payData.payments.map((p) => ({
                receipt: p.receipt_number || 'Pending',
                client_id: p.client_id || p.member_code,
                member_name: p.full_name,
                plan_name: p.plan_name,
                duration_type: p.duration_type,
                amount: p.amount,
                method: p.payment_method,
                status: p.payment_status,
                transaction_ref: p.transaction_ref,
                payment_date: p.payment_date,
              }))
            )
          }
          className={CMD_BTN_SECONDARY}
        >
          <span className="inline-flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> Export Payments CSV
          </span>
        </button>
      </div>

      {/* Transactions Table */}
      <div className={`${CMD_CARD} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#070B14] text-slate-400 border-b border-white/[0.08]">
              <tr>
                <th className="text-left px-4 py-3">Member</th>
                <th className="text-left px-4 py-3">Plan &amp; Ref</th>
                <th className="text-left px-4 py-3">Method &amp; Date</th>
                <th className="text-right px-4 py-3">Amount</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-right px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {payData.payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No payments match the selected filters.
                  </td>
                </tr>
              ) : (
                payData.payments.map((p) => (
                  <tr key={p.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white">{p.full_name}</div>
                      <div className="font-mono text-[11px] text-amber-300">{p.client_id || p.member_code}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-200">{p.plan_name}</div>
                      <div className="font-mono text-[11px] text-slate-400">{p.transaction_ref}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-300">{p.payment_method}</div>
                      <div className="font-mono text-[11px] text-slate-400">{formatDateTime(p.payment_date)}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-right font-semibold text-white tabular-nums">
                      {formatINR(p.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-mono font-semibold ${statusColorText(p.payment_status)}`}>
                        {p.payment_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {p.payment_status === 'PENDING_VERIFICATION' && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => verifyPayment(p.id, 'APPROVE')}
                              className="p-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 cursor-pointer"
                              title="Verify & Activate"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => verifyPayment(p.id, 'REJECT')}
                              className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                              title="Reject Payment"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedDetail(p)}
                          className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-slate-200 cursor-pointer"
                          title="View Receipt & Details"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                        </button>
                        {p.payment_status === 'PAID' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundTarget(p);
                              setRefundAmount(String(p.amount));
                              setRefundReason('');
                            }}
                            className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                            title="Record Refund"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment Methods Catalog */}
      <div className={`${CMD_CARD} p-5 space-y-4`}>
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">Configured Payment Methods</h3>
            <p className="text-xs text-slate-400">Control checkout availability and manual Admin verification gates</p>
          </div>
          <button type="button" onClick={() => setShowAddMethod(true)} className={CMD_BTN_PRIMARY}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Add Method
            </span>
          </button>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          {payData.paymentMethods.map((pm) => (
            <div key={pm.id} className={`${CMD_SUBCARD} p-3.5 flex items-center justify-between gap-3`}>
              <div className="min-w-0">
                <div className="font-semibold text-white">{pm.name}</div>
                <div className="text-slate-400 text-[11px] truncate">{pm.instructions}</div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(pm.requires_verification)}
                    onChange={() => togglePaymentMethod(pm.id, { requiresVerification: !pm.requires_verification })}
                    className="accent-[#FF8A00]"
                  />
                  Manual Verify
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => togglePaymentMethod(pm.id, { isActive: !pm.is_active })}
                  className={`font-mono text-[11px] font-semibold cursor-pointer ${
                    pm.is_active ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {pm.is_active ? 'ENABLED' : 'DISABLED'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Receipt & Payment Detail Modal */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className={`${CMD_CARD} max-w-lg w-full p-6 space-y-4`}>
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div>
                <div className="font-mono text-xs text-[#FF8A00]">
                  {selectedDetail.receipt_number || 'Receipt Pending Verification'}
                </div>
                <h3 className="text-lg font-bold text-white">{selectedDetail.full_name}</h3>
              </div>
              <button type="button" onClick={() => setSelectedDetail(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Member ID</span>
                <span className="font-mono text-white">{selectedDetail.client_id || selectedDetail.member_code}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Plan &amp; Duration</span>
                <span>{selectedDetail.plan_name} ({selectedDetail.duration_days}d)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Validity</span>
                <span className="font-mono">{selectedDetail.membership_start_date} → {selectedDetail.membership_expiry_date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Payment Method</span>
                <span>{selectedDetail.payment_method}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Transaction Ref</span>
                <span className="font-mono">{selectedDetail.transaction_ref}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Status</span>
                <span className={`font-mono font-semibold ${statusColorText(selectedDetail.payment_status)}`}>
                  {selectedDetail.payment_status}
                </span>
              </div>
              <div className="flex justify-between border-t border-white/[0.08] pt-2 text-sm font-bold text-white">
                <span>Amount</span>
                <span className="font-mono text-amber-300">{formatINR(selectedDetail.amount)}</span>
              </div>
              {selectedDetail.payment_status === 'REFUNDED' && (
                <div className={`${CMD_SUBCARD} p-3 text-rose-300`}>
                  Refunded {formatINR(selectedDetail.refund_amount)} · Reason: {selectedDetail.refund_reason}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2 no-print">
              <button type="button" onClick={() => window.print()} className={CMD_BTN_SECONDARY}>
                <span className="inline-flex items-center gap-1.5">
                  <Printer className="w-3.5 h-3.5" /> Print Receipt
                </span>
              </button>
              <button type="button" onClick={() => setSelectedDetail(null)} className={CMD_BTN_PRIMARY}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Refund Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form onSubmit={submitRefund} className={`${CMD_CARD} max-w-md w-full p-6 space-y-4`}>
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Record Refund — {refundTarget.client_id || refundTarget.member_code}</h3>
              <button type="button" onClick={() => setRefundTarget(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className={CMD_LABEL}>Refund Amount (₹, max {formatINR(refundTarget.amount)})</label>
              <input type="number" step="0.01" min={1} max={refundTarget.amount} required value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} className={CMD_INPUT} />
            </div>
            <div>
              <label className={CMD_LABEL}>Mandatory Audit Reason *</label>
              <input type="text" required minLength={4} value={refundReason} onChange={(e) => setRefundReason(e.target.value)} className={CMD_INPUT} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRefundTarget(null)} className={CMD_BTN_SECONDARY}>Cancel</button>
              <button type="submit" disabled={busy} className={CMD_BTN_DANGER}>Continue to Confirm</button>
            </div>
          </form>
        </div>
      )}

      {/* Add Payment Method Modal */}
      {showAddMethod && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form onSubmit={handleAddPaymentMethod} className={`${CMD_CARD} max-w-md w-full p-6 space-y-4`}>
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Add Payment Method</h3>
              <button type="button" onClick={() => setShowAddMethod(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className={CMD_LABEL}>Method Name *</label>
              <input type="text" required value={pmName} onChange={(e) => setPmName(e.target.value)} className={CMD_INPUT} placeholder="e.g., QR UPI Terminal" />
            </div>
            <div>
              <label className={CMD_LABEL}>Checkout Instructions</label>
              <input type="text" value={pmInstructions} onChange={(e) => setPmInstructions(e.target.value)} className={CMD_INPUT} />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={pmRequiresVerify} onChange={(e) => setPmRequiresVerify(e.target.checked)} className="accent-[#FF8A00]" />
              Requires Admin Verification before Activating Membership
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddMethod(false)} className={CMD_BTN_SECONDARY}>Cancel</button>
              <button type="submit" disabled={busy} className={CMD_BTN_PRIMARY}>Add Method</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
