import { useMemo, useState, type FormEvent } from 'react';
import { Check, CreditCard, Printer, RefreshCw, X } from 'lucide-react';
import { formatDateTime, formatINR } from '../../lib/api';
import { PLAN_DURATION_OPTIONS, type MembershipPlan, type PaymentMethodConfig } from '../../types/gym';

interface PaymentRecord {
  id: number;
  plan_name: string;
  amount: number;
  payment_method: string;
  payment_status: string;
  transaction_ref: string;
  payment_date: string;
  is_renewal: number;
  receipt_number: string | null;
  receipt_details_json: string | null;
}

interface MemberPaymentsTabProps {
  clientId: string | null;
  memberCode: string;
  memberName: string;
  currentMembership: {
    plan_name: string;
    start_date: string;
    expiry_date: string;
    status: string;
    price?: number;
  } | null;
  renewalDue: boolean;
  payments: PaymentRecord[];
  plans: MembershipPlan[];
  paymentMethods: PaymentMethodConfig[];
  busy: boolean;
  onPaymentSubmit: (payload: {
    planId: number;
    paymentMethodId: number;
    transactionRef: string;
    providerConfirmed: boolean;
    isRenewal: boolean;
  }) => Promise<boolean>;
}

export function MemberPaymentsTab({
  clientId,
  memberCode,
  memberName,
  currentMembership,
  renewalDue,
  payments,
  plans,
  paymentMethods,
  busy,
  onPaymentSubmit,
}: MemberPaymentsTabProps) {
  const isNewActivation = !currentMembership || currentMembership.status === 'PENDING_PAYMENT';
  const showRenewButton = Boolean(currentMembership && (currentMembership.status === 'EXPIRED' || (currentMembership.status === 'ACTIVE' && renewalDue)));
  const [showCheckout, setShowCheckout] = useState(!currentMembership);
  const [renewPlanId, setRenewPlanId] = useState<number>(plans[0]?.id ?? 0);
  const [renewMethodId, setRenewMethodId] = useState<number>(paymentMethods[0]?.id ?? 0);
  const [renewTxRef, setRenewTxRef] = useState('');
  const [renewConfirmed, setRenewConfirmed] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<Record<string, unknown> | null>(null);

  const summary = useMemo(() => {
    let totalPaid = 0;
    let pendingAmount = 0;
    let lastPaidDate: string | null = null;
    for (const p of payments) {
      if (p.payment_status === 'PAID') {
        totalPaid += p.amount;
        if (!lastPaidDate) lastPaidDate = p.payment_date;
      } else if (p.payment_status === 'PENDING_VERIFICATION') {
        pendingAmount += p.amount;
      }
    }
    const latestStatus = payments[0]?.payment_status || 'NONE';
    const currentPlanPrice =
      currentMembership?.price ??
      plans.find((pl) => pl.name === currentMembership?.plan_name)?.price ??
      payments[0]?.amount ??
      0;
    const nextDueDate =
      currentMembership && (currentMembership.status === 'ACTIVE' || currentMembership.status === 'FROZEN')
        ? currentMembership.expiry_date
        : currentMembership?.status === 'EXPIRED'
        ? 'Overdue'
        : null;
    return {
      totalPaid,
      pendingAmount,
      lastPaidDate,
      latestStatus,
      currentPlanPrice,
      nextDueDate,
    };
  }, [payments, currentMembership, plans]);

  const activePlan = plans.find((p) => p.id === (renewPlanId || plans[0]?.id));
  const activeMethod = paymentMethods.find((m) => m.id === (renewMethodId || paymentMethods[0]?.id));

  async function handleRenew(e: FormEvent) {
    e.preventDefault();
    const pid = renewPlanId || plans[0]?.id;
    const mid = renewMethodId || paymentMethods[0]?.id;
    if (!pid || !mid) return;
    const ok = await onPaymentSubmit({
      planId: pid,
      paymentMethodId: mid,
      transactionRef: renewTxRef,
      providerConfirmed: renewConfirmed,
      isRenewal: !isNewActivation,
    });
    if (ok) {
      setShowCheckout(false);
      setRenewTxRef('');
      setRenewConfirmed(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Financial Header Card */}
      <div className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#FF8A00]">Billing &amp; Membership Fees</div>
            <h2 className="text-xl font-bold text-white mt-0.5">Payment Summary</h2>
          </div>
          {!currentMembership ? (
            <button
              type="button"
              onClick={() => setShowCheckout((s) => !s)}
              className="min-h-[44px] px-4 rounded-xl bg-[#FF8A00] hover:bg-[#FF9E2C] text-[#0B0D10] text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <CreditCard className="w-4 h-4" />
              {showCheckout ? 'Hide Plans' : 'Select Plan & Pay'}
            </button>
          ) : showRenewButton ? (
            <button
              type="button"
              onClick={() => setShowCheckout((s) => !s)}
              className="min-h-[44px] px-4 rounded-xl bg-[#FF8A00] hover:bg-[#FF9E2C] text-[#0B0D10] text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-4 h-4" />
              {showCheckout ? 'Close Renewal' : 'Renew Membership'}
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-[#202630] border border-white/[0.06]">
            <div className="text-xs text-[#A1A8B3]">Current Package</div>
            <div className="mt-1 text-sm font-bold text-white truncate">{currentMembership?.plan_name || 'No Active Plan'}</div>
            <div className="mt-0.5 font-mono text-xs text-[#FF8A00] tabular-nums">{formatINR(summary.currentPlanPrice)}</div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#202630] border border-white/[0.06]">
            <div className="text-xs text-[#A1A8B3]">Total Paid</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#22C55E] tabular-nums">{formatINR(summary.totalPaid)}</div>
            <div className="text-[11px] text-[#A1A8B3]">{payments.filter((p) => p.payment_status === 'PAID').length} verified receipts</div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#202630] border border-white/[0.06]">
            <div className="text-xs text-[#A1A8B3]">Pending Amount</div>
            <div className={`mt-1 font-mono text-lg font-bold tabular-nums ${summary.pendingAmount > 0 ? 'text-[#F59E0B]' : 'text-white'}`}>
              {formatINR(summary.pendingAmount)}
            </div>
            <div className="text-[11px] text-[#A1A8B3]">{summary.pendingAmount > 0 ? 'Awaiting verification' : 'No pending dues'}</div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#202630] border border-white/[0.06]">
            <div className="text-xs text-[#A1A8B3]">Last Payment Date</div>
            <div className="mt-1 font-mono text-xs font-semibold text-white tabular-nums">
              {summary.lastPaidDate ? formatDateTime(summary.lastPaidDate) : '—'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#202630] border border-white/[0.06]">
            <div className="text-xs text-[#A1A8B3]">Next Due Date</div>
            <div className="mt-1 font-mono text-xs font-semibold text-white tabular-nums">
              {summary.nextDueDate || 'Not scheduled'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#202630] border border-white/[0.06]">
            <div className="text-xs text-[#A1A8B3]">Latest Status</div>
            <div
              className={`mt-1 font-mono text-xs font-bold ${
                summary.latestStatus === 'PAID'
                  ? 'text-[#22C55E]'
                  : summary.latestStatus === 'PENDING_VERIFICATION'
                  ? 'text-[#F59E0B]'
                  : summary.latestStatus === 'FAILED'
                  ? 'text-[#EF4444]'
                  : 'text-[#A1A8B3]'
              }`}
            >
              {summary.latestStatus}
            </div>
          </div>
        </div>
      </div>

      {/* Membership Checkout / Renewal Form */}
      {showCheckout && (
        <form onSubmit={handleRenew} className="rounded-2xl bg-[#171B22] border border-[#FF8A00]/40 p-5 space-y-5">
          <div>
            <h3 className="text-base font-bold text-white">
              {isNewActivation ? 'Select Membership Plan' : 'Select Renewal Package'}
            </h3>
            <p className="text-xs text-[#A1A8B3] mt-0.5">
              {clientId ? (
                <>
                  Member ID <span className="font-mono text-[#FF8A00]">{clientId}</span> · Active plans automatically extend after your current expiry date.
                </>
              ) : (
                'Permanent Member ID and gym access activate immediately after payment verification.'
              )}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {plans.map((pl) => {
              const selected = (renewPlanId || plans[0]?.id) === pl.id;
              const durLabel = PLAN_DURATION_OPTIONS.find((o) => o.type === pl.duration_type)?.label ?? `${pl.duration_days} Days`;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => setRenewPlanId(pl.id)}
                  className={`p-4 rounded-2xl border-2 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#FF8A00] bg-[#FF8A00]/10'
                      : 'border-white/[0.08] bg-[#202630] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#FF8A00]">{durLabel}</span>
                    <span className="font-mono text-xs text-[#A1A8B3] tabular-nums">{pl.duration_days}d</span>
                  </div>
                  <div className="mt-1 font-semibold text-white">{pl.name}</div>
                  <div className="mt-1.5 font-mono text-xl font-bold text-white tabular-nums">{formatINR(pl.price)}</div>
                  {pl.description && <p className="mt-1 text-xs text-[#A1A8B3] line-clamp-2">{pl.description}</p>}
                </button>
              );
            })}
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {paymentMethods.map((pm) => {
              const selected = (renewMethodId || paymentMethods[0]?.id) === pm.id;
              return (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => {
                    setRenewMethodId(pm.id);
                    setRenewConfirmed(false);
                  }}
                  className={`min-h-[44px] p-3.5 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                    selected ? 'border-[#FF8A00] bg-[#FF8A00]/10' : 'border-white/[0.08] bg-[#202630]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">{pm.name}</span>
                    {selected && <Check className="w-4 h-4 text-[#FF8A00]" />}
                  </div>
                  <div className="text-xs text-[#A1A8B3] mt-1">{pm.instructions}</div>
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#A1A8B3] mb-1.5">Transaction Reference / UTR *</label>
            <input
              type="text"
              required
              minLength={4}
              value={renewTxRef}
              onChange={(e) => setRenewTxRef(e.target.value)}
              placeholder="e.g. TXN-9920144"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0D10] border border-white/[0.12] text-white font-mono text-sm focus:outline-none focus:border-[#FF8A00]"
            />
          </div>

          {activeMethod?.requires_verification === 0 && (
            <button
              type="button"
              onClick={() => setRenewConfirmed((v) => !v)}
              className={`w-full min-h-[44px] p-3.5 rounded-xl border-2 text-left flex items-center gap-3 cursor-pointer ${
                renewConfirmed ? 'border-[#22C55E] bg-[#22C55E]/10 text-white' : 'border-white/[0.12] bg-[#202630] text-[#A1A8B3]'
              }`}
            >
              <span
                className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                  renewConfirmed ? 'bg-[#22C55E] border-[#22C55E] text-[#0B0D10]' : 'border-white/30'
                }`}
              >
                {renewConfirmed && <Check className="w-3.5 h-3.5" />}
              </span>
              <span className="text-xs font-semibold">
                Confirm Payment Authorization ({formatINR(activePlan?.price ?? 0)})
              </span>
            </button>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#FF8A00] hover:bg-[#FF9E2C] disabled:opacity-50 text-[#0B0D10] text-sm font-bold cursor-pointer transition-colors"
          >
            {busy
              ? 'Processing Payment...'
              : activeMethod?.requires_verification === 1
              ? `Submit ${formatINR(activePlan?.price ?? 0)} for Verification`
              : isNewActivation
              ? `Pay ${formatINR(activePlan?.price ?? 0)} & Activate Membership`
              : `Pay ${formatINR(activePlan?.price ?? 0)} & Renew`}
          </button>
        </form>
      )}

      {/* Payment History & Receipts */}
      <div className="rounded-2xl bg-[#171B22] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#FF8A00]" />
            <h3 className="text-base font-bold text-white">Payment History</h3>
          </div>
          <span className="text-xs font-mono text-[#A1A8B3] tabular-nums">{payments.length} records</span>
        </div>

        {payments.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#A1A8B3]">No payment transactions found.</div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {payments.map((p) => {
              const statusColor =
                p.payment_status === 'PAID'
                  ? 'text-[#22C55E]'
                  : p.payment_status === 'PENDING_VERIFICATION'
                  ? 'text-[#F59E0B]'
                  : 'text-[#EF4444]';
              return (
                <div key={p.id} className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-white">{p.plan_name}</span>
                      <span className="text-[#A1A8B3]">·</span>
                      <span className={`font-mono text-xs font-bold ${statusColor}`}>{p.payment_status}</span>
                    </div>
                    <div className="text-xs text-[#A1A8B3] flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono">
                      <span>{formatDateTime(p.payment_date)}</span>
                      <span>·</span>
                      <span>{p.payment_method}</span>
                      <span>·</span>
                      <span>Ref: {p.transaction_ref}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="font-mono text-base font-bold text-white tabular-nums">{formatINR(p.amount)}</div>
                    {p.receipt_number && (
                      <button
                        type="button"
                        onClick={() => {
                          if (p.receipt_details_json) {
                            setSelectedReceipt(JSON.parse(p.receipt_details_json));
                          } else {
                            setSelectedReceipt({
                              receiptNumber: p.receipt_number,
                              clientId: clientId || 'Assigned on activation',
                              memberCode,
                              memberName,
                              planName: p.plan_name,
                              amount: p.amount,
                              paymentMethod: p.payment_method,
                              transactionRef: p.transaction_ref,
                              paymentDate: p.payment_date,
                            });
                          }
                        }}
                        className="min-h-[40px] px-3 rounded-xl bg-[#202630] border border-white/[0.1] text-xs font-semibold text-[#FF8A00] hover:bg-black/40 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Receipt
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Receipt Modal */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#171B22] border border-white/[0.12] rounded-2xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div>
                <div className="text-xs font-semibold tracking-wider text-[#FF8A00]">HIVE FITNESS RECEIPT</div>
                <div className="font-mono text-lg font-bold text-white mt-0.5">{String(selectedReceipt.receiptNumber)}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                aria-label="Close receipt"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#A1A8B3] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-[#A1A8B3]">Member</span>
                <span className="font-semibold text-white text-right">
                  {String(selectedReceipt.memberName)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#A1A8B3]">Member ID</span>
                <span className="font-mono font-semibold text-[#FF8A00] tabular-nums">
                  {String(selectedReceipt.clientId || clientId || 'Assigned on activation')}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#A1A8B3]">Package</span>
                <span className="font-semibold text-white">{String(selectedReceipt.planName)}</span>
              </div>
              {Boolean(selectedReceipt.startDate) && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#A1A8B3]">Validity</span>
                  <span className="font-mono text-xs text-white tabular-nums">
                    {String(selectedReceipt.startDate)} → {String(selectedReceipt.expiryDate)}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-[#A1A8B3]">Method</span>
                <span className="text-white">{String(selectedReceipt.paymentMethod)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#A1A8B3]">Transaction Ref</span>
                <span className="font-mono text-xs text-white">{String(selectedReceipt.transactionRef)}</span>
              </div>
              <div className="flex justify-between gap-2 border-t border-white/[0.08] pt-3 text-base font-bold">
                <span className="text-white">Amount Paid</span>
                <span className="font-mono text-[#22C55E] tabular-nums">{formatINR(Number(selectedReceipt.amount))}</span>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 min-h-[44px] bg-[#FF8A00] hover:bg-[#FF9E2C] text-[#0B0D10] text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="min-h-[44px] px-4 bg-[#202630] text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
