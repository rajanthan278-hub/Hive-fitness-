import { useState, type FormEvent } from 'react';
import { Edit3, Plus, Power, RefreshCw, X } from 'lucide-react';
import { apiFetch, formatDateTime, formatINR } from '../../lib/api';
import { PLAN_DURATION_OPTIONS, type MembershipPlan, type PlanDurationType } from '../../types/gym';
import {
  CMD_BTN_GOLD,
  CMD_BTN_PRIMARY,
  CMD_BTN_SECONDARY,
  CMD_CARD,
  CMD_INPUT,
  CMD_LABEL,
  CMD_SUBCARD,
  statusColorText,
  type SensitiveConfirmState,
} from './adminTypes';

export interface MembershipsExpiryPayload {
  serverDate: string;
  horizonDays: number;
  plans: MembershipPlan[];
  expiringSoon: Array<Record<string, unknown>>;
  expired: Array<Record<string, unknown>>;
  frozen: Array<Record<string, unknown>>;
  unpaidMembers: Array<Record<string, unknown>>;
  recentRenewals: Array<Record<string, unknown>>;
  allMembers: Array<{ id: number; member_code: string; client_id: string | null; full_name: string; mobile: string; email: string }>;
}

interface AdminPlansTabProps {
  data: MembershipsExpiryPayload;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onFeedback: (type: 'ok' | 'err', text: string) => void;
  onRefresh: () => Promise<void>;
  requestConfirm: (state: SensitiveConfirmState) => void;
}

export function AdminPlansTab({
  data,
  busy,
  setBusy,
  onFeedback,
  onRefresh,
  requestConfirm,
}: AdminPlansTabProps) {
  const [subTab, setSubTab] = useState<'plans' | 'expiry' | 'renewals'>('plans');
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [durationType, setDurationType] = useState<PlanDurationType>('MONTHLY');
  const [durationMonths, setDurationMonths] = useState('1');
  const [durationDays, setDurationDays] = useState('30');
  const [price, setPrice] = useState('1000');
  const [desc, setDesc] = useState('');
  const [benefits, setBenefits] = useState('Full Gym Floor Access\nDaily Weight & Attendance Tracking');
  const [startDate, setStartDate] = useState(data.serverDate);
  const [expiryRule, setExpiryRule] = useState('1 Month (30 Days) from Start Date');
  const [freezeAllowed, setFreezeAllowed] = useState(true);
  const [maxFreezeDays, setMaxFreezeDays] = useState('7');
  const [isActive, setIsActive] = useState(true);

  // Admin-assisted activation / renewal modal
  const [renewMemberId, setRenewMemberId] = useState('');
  const [renewPlanId, setRenewPlanId] = useState(data.plans[0]?.id ? String(data.plans[0].id) : '');
  const [renewMethod, setRenewMethod] = useState('Front Desk Cash');
  const [renewAmount, setRenewAmount] = useState('');
  const [renewRef, setRenewRef] = useState('');
  const [showRenewModal, setShowRenewModal] = useState(false);

  function openNewPlan() {
    setEditingPlanId(null);
    setName('');
    setDurationType('MONTHLY');
    setDurationMonths('1');
    setDurationDays('30');
    setPrice('1000');
    setDesc('');
    setBenefits('Full Gym Floor Access\nDaily Weight & Attendance Tracking');
    setStartDate(data.serverDate);
    setExpiryRule('1 Month (30 Days) from Start Date');
    setFreezeAllowed(false);
    setMaxFreezeDays('0');
    setIsActive(true);
    setShowPlanForm(true);
  }

  function startEditPlan(p: MembershipPlan) {
    setEditingPlanId(p.id);
    setName(p.name);
    setDurationType(p.duration_type);
    setDurationMonths(String(p.duration_months));
    setDurationDays(String(p.duration_days));
    setPrice(String(p.price));
    setDesc(p.description || '');
    setBenefits(p.benefits || '');
    setStartDate(p.effective_start_date || data.serverDate);
    setExpiryRule(p.expiry_rule || '');
    setFreezeAllowed(Boolean(p.freeze_allowed));
    setMaxFreezeDays(String(p.max_freeze_days || 0));
    setIsActive(Boolean(p.is_active));
    setShowPlanForm(true);
  }

  function onDurationSelect(dt: PlanDurationType) {
    setDurationType(dt);
    const meta = PLAN_DURATION_OPTIONS.find((o) => o.type === dt);
    if (meta) {
      setDurationMonths(String(meta.months));
      setDurationDays(String(meta.defaultDays));
      setExpiryRule(meta.expiryRule);
    }
  }

  async function savePlan(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name,
        durationType,
        durationMonths: Number(durationMonths),
        durationDays: Number(durationDays),
        price: Number(price),
        description: desc,
        benefits,
        effectiveStartDate: startDate,
        expiryRule,
        freezeAllowed,
        maxFreezeDays: Number(maxFreezeDays) || 0,
        isActive,
      };
      if (editingPlanId) {
        await apiFetch(`/api/admin/plans/${editingPlanId}`, { method: 'PUT', body: JSON.stringify(payload) });
        onFeedback('ok', `Updated membership plan "${name}".`);
      } else {
        await apiFetch('/api/admin/plans', { method: 'POST', body: JSON.stringify(payload) });
        onFeedback('ok', `Created membership plan "${name}".`);
      }
      setShowPlanForm(false);
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to save plan');
    } finally {
      setBusy(false);
    }
  }

  async function togglePlanStatus(p: MembershipPlan) {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/plans/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !p.is_active }),
      });
      onFeedback('ok', `${p.name} is now ${!p.is_active ? 'Active' : 'Inactive'}.`);
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to update plan status');
    } finally {
      setBusy(false);
    }
  }

  function openRenewForMember(memberId: number) {
    setRenewMemberId(String(memberId));
    const firstActive = data.plans.find((p) => p.is_active) || data.plans[0];
    if (firstActive) {
      setRenewPlanId(String(firstActive.id));
      setRenewAmount(String(firstActive.price));
    }
    setRenewRef('');
    setShowRenewModal(true);
  }

  function submitRenew(e: FormEvent) {
    e.preventDefault();
    if (!renewMemberId || !renewPlanId) return;
    const targetMember = data.allMembers.find((m) => String(m.id) === renewMemberId);
    const targetPlan = data.plans.find((p) => String(p.id) === renewPlanId);
    requestConfirm({
      title: 'Confirm Admin Membership Activation / Renewal',
      message: `Record a PAID transaction (${formatINR(Number(renewAmount) || targetPlan?.price || 0)}) and activate ${targetPlan?.name || 'Plan'} for ${targetMember?.full_name || 'Member'}? If they have no permanent Member ID yet, HIVE ID will be generated immediately.`,
      confirmLabel: 'Record Payment & Activate',
      tone: 'warning',
      onConfirm: async () => {
        setBusy(true);
        try {
          const res = await apiFetch<{ clientId: string; receiptNumber: string; expiryDate: string }>(
            `/api/admin/memberships/${renewMemberId}/renew`,
            {
              method: 'POST',
              body: JSON.stringify({
                planId: Number(renewPlanId),
                paymentMethod: renewMethod,
                customAmount: Number(renewAmount) || undefined,
                transactionRef: renewRef || undefined,
              }),
            }
          );
          onFeedback('ok', `Activated ${res.clientId} until ${res.expiryDate} (${res.receiptNumber}).`);
          setShowRenewModal(false);
          await onRefresh();
        } catch (err) {
          onFeedback('err', err instanceof Error ? err.message : 'Activation failed');
        } finally {
          setBusy(false);
        }
      },
    });
  }

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className={`${CMD_CARD} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'plans', label: `Membership Plans (${data.plans.length})` },
              { key: 'expiry', label: `Expiry & Unpaid (${data.expiringSoon.length + data.expired.length + data.unpaidMembers.length})` },
              { key: 'renewals', label: `Renewal Ledger (${data.recentRenewals.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setSubTab(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === t.key
                  ? 'bg-[#FF8A00] text-[#070B14]'
                  : 'bg-[#070B14] text-slate-300 border border-white/[0.08] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (data.allMembers[0]) openRenewForMember(data.allMembers[0].id);
              else setShowRenewModal(true);
            }}
            className={CMD_BTN_GOLD}
          >
            <span className="inline-flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5" /> Activate / Renew Member
            </span>
          </button>
          <button type="button" onClick={openNewPlan} className={CMD_BTN_PRIMARY}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Create Plan
            </span>
          </button>
        </div>
      </div>

      {/* Plans Grid */}
      {subTab === 'plans' && (
        <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
          {data.plans.map((p) => (
            <div key={p.id} className={`${CMD_CARD} p-5 flex flex-col justify-between space-y-4`}>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-amber-300 uppercase">{p.duration_type}</span>
                  <span className={`font-mono text-[11px] font-semibold ${p.is_active ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {p.is_active ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white">{p.name}</h3>
                <div className="font-mono text-2xl font-bold text-[#FF8A00] tabular-nums">
                  {formatINR(p.price)}{' '}
                  <span className="text-xs font-normal text-slate-400">/ {p.duration_days}d</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{p.description}</p>
                <div className={`${CMD_SUBCARD} p-3 text-[11px] text-slate-400 space-y-1`}>
                  {(p.benefits || '')
                    .split('\n')
                    .filter(Boolean)
                    .map((line, i) => (
                      <div key={i}>• {line}</div>
                    ))}
                </div>
              </div>
              <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => startEditPlan(p)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-200 hover:text-white cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => togglePlanStatus(p)}
                  className={`inline-flex items-center gap-1 text-xs font-semibold cursor-pointer ${
                    p.is_active ? 'text-rose-400 hover:text-rose-300' : 'text-emerald-400 hover:text-emerald-300'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" /> {p.is_active ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Expiry & Unpaid Tracking */}
      {subTab === 'expiry' && (
        <div className="grid lg:grid-cols-2 gap-5">
          <div className={`${CMD_CARD} p-5 space-y-3`}>
            <h3 className="text-sm font-semibold text-white">
              Expiring Soon (Next {data.horizonDays} Days) · {data.expiringSoon.length}
            </h3>
            {data.expiringSoon.length === 0 ? (
              <p className="text-xs text-slate-400">No active memberships expiring in this window.</p>
            ) : (
              <div className="divide-y divide-white/[0.06] max-h-80 overflow-y-auto">
                {data.expiringSoon.map((m) => (
                  <div key={String(m.id)} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-white">
                        {String(m.full_name)}{' '}
                        <span className="font-mono text-slate-400">({String(m.client_id || m.member_code)})</span>
                      </div>
                      <div className="text-slate-400">
                        {String(m.plan_name)} · Expires <span className="font-mono text-amber-300">{String(m.expiry_date)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openRenewForMember(Number(m.member_id))}
                      className={CMD_BTN_GOLD}
                    >
                      Renew
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={`${CMD_CARD} p-5 space-y-3`}>
            <h3 className="text-sm font-semibold text-white">
              Expired &amp; Unpaid Members ({data.expired.length + data.unpaidMembers.length})
            </h3>
            {data.expired.length + data.unpaidMembers.length === 0 ? (
              <p className="text-xs text-slate-400">No expired or unpaid members right now.</p>
            ) : (
              <div className="divide-y divide-white/[0.06] max-h-80 overflow-y-auto">
                {data.expired.map((m) => (
                  <div key={`exp-${m.id}`} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-white">
                        {String(m.full_name)}{' '}
                        <span className="font-mono text-slate-400">({String(m.client_id || m.member_code)})</span>
                      </div>
                      <div className="text-rose-400 font-mono">
                        EXPIRED ({String(m.plan_name)} · {String(m.expiry_date)})
                      </div>
                    </div>
                    <button type="button" onClick={() => openRenewForMember(Number(m.member_id))} className={CMD_BTN_PRIMARY}>
                      Renew Now
                    </button>
                  </div>
                ))}
                {data.unpaidMembers.map((u) => (
                  <div key={`unp-${u.id}`} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-white">
                        {String(u.full_name)}{' '}
                        <span className="font-mono text-slate-400">({String(u.member_code)})</span>
                      </div>
                      <div className="text-amber-300 font-mono">NO ACTIVE PLAN ({String(u.onboarding_step)})</div>
                    </div>
                    <button type="button" onClick={() => openRenewForMember(Number(u.id))} className={CMD_BTN_GOLD}>
                      Activate Plan
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Renewals Ledger */}
      {subTab === 'renewals' && (
        <div className={`${CMD_CARD} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#070B14] text-slate-400 border-b border-white/[0.08]">
                <tr>
                  <th className="text-left px-4 py-3">Member</th>
                  <th className="text-left px-4 py-3">Plan</th>
                  <th className="text-left px-4 py-3">Previous Expiry → New Expiry</th>
                  <th className="text-left px-4 py-3">Amount</th>
                  <th className="text-left px-4 py-3">Renewed On</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {data.recentRenewals.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      No membership renewals recorded yet.
                    </td>
                  </tr>
                ) : (
                  data.recentRenewals.map((r) => (
                    <tr key={String(r.id)}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-white">{String(r.full_name)}</div>
                        <div className="font-mono text-slate-400">{String(r.client_id || r.member_code)}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-200">{String(r.plan_name)}</td>
                      <td className="px-4 py-3 font-mono text-slate-300 tabular-nums">
                        {String(r.previous_expiry || '—')} → <span className="text-emerald-400">{String(r.new_expiry)}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-amber-300 tabular-nums">{formatINR(Number(r.amount))}</td>
                      <td className="px-4 py-3 font-mono text-slate-400">{formatDateTime(String(r.renewed_at))}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create/Edit Plan Modal */}
      {showPlanForm && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={savePlan} className={`${CMD_CARD} max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto`}>
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">
                {editingPlanId ? 'Edit Membership Plan' : 'Create Membership Plan'}
              </h3>
              <button type="button" onClick={() => setShowPlanForm(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className={CMD_LABEL}>Plan Name *</label>
                <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Duration Type *</label>
                <select value={durationType} onChange={(e) => onDurationSelect(e.target.value as PlanDurationType)} className={CMD_INPUT}>
                  {PLAN_DURATION_OPTIONS.map((o) => (
                    <option key={o.type} value={o.type}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={CMD_LABEL}>Price (₹) *</label>
                <input type="number" min={1} step="0.01" required value={price} onChange={(e) => setPrice(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Validity Days *</label>
                <input type="number" min={1} required value={durationDays} onChange={(e) => setDurationDays(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Effective Start Date</label>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Max Freeze Days</label>
                <input type="number" min={0} max={90} value={maxFreezeDays} onChange={(e) => setMaxFreezeDays(e.target.value)} className={CMD_INPUT} />
              </div>
              <div className="sm:col-span-2">
                <label className={CMD_LABEL}>Expiry Calculation Rule</label>
                <input type="text" value={expiryRule} onChange={(e) => setExpiryRule(e.target.value)} className={CMD_INPUT} />
              </div>
              <div className="sm:col-span-2">
                <label className={CMD_LABEL}>Description</label>
                <input type="text" value={desc} onChange={(e) => setDesc(e.target.value)} className={CMD_INPUT} />
              </div>
              <div className="sm:col-span-2">
                <label className={CMD_LABEL}>Plan Benefits (one per line)</label>
                <textarea rows={3} value={benefits} onChange={(e) => setBenefits(e.target.value)} className={CMD_INPUT} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-6 text-xs text-slate-200">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={freezeAllowed} onChange={(e) => setFreezeAllowed(e.target.checked)} className="accent-[#FF8A00]" />
                Freeze Allowed
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="accent-[#FF8A00]" />
                Plan Active (Visible to Members)
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowPlanForm(false)} className={CMD_BTN_SECONDARY}>Cancel</button>
              <button type="submit" disabled={busy} className={CMD_BTN_PRIMARY}>Save Plan</button>
            </div>
          </form>
        </div>
      )}

      {/* Admin-Assisted Activate / Renew Modal */}
      {showRenewModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={submitRenew} className={`${CMD_CARD} max-w-md w-full p-6 space-y-4`}>
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Activate / Renew Membership</h3>
              <button type="button" onClick={() => setShowRenewModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className={CMD_LABEL}>Select Member *</label>
              <select required value={renewMemberId} onChange={(e) => setRenewMemberId(e.target.value)} className={CMD_INPUT}>
                <option value="">Choose member...</option>
                {data.allMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.client_id || m.member_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={CMD_LABEL}>Membership Plan *</label>
              <select
                required
                value={renewPlanId}
                onChange={(e) => {
                  setRenewPlanId(e.target.value);
                  const found = data.plans.find((p) => String(p.id) === e.target.value);
                  if (found) setRenewAmount(String(found.price));
                }}
                className={CMD_INPUT}
              >
                {data.plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatINR(p.price)} · {p.duration_days}d)
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={CMD_LABEL}>Payment Method</label>
                <input type="text" required value={renewMethod} onChange={(e) => setRenewMethod(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Amount (₹)</label>
                <input type="number" step="0.01" min={1} value={renewAmount} onChange={(e) => setRenewAmount(e.target.value)} className={CMD_INPUT} />
              </div>
            </div>
            <div>
              <label className={CMD_LABEL}>Transaction Reference (optional)</label>
              <input type="text" value={renewRef} onChange={(e) => setRenewRef(e.target.value)} className={CMD_INPUT} placeholder="Auto-generated if left blank" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowRenewModal(false)} className={CMD_BTN_SECONDARY}>Cancel</button>
              <button type="submit" disabled={busy} className={CMD_BTN_PRIMARY}>Continue to Confirm</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
