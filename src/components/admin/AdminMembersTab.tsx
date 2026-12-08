import { useState, type FormEvent } from 'react';
import { Download, Edit3, Eye, KeyRound, Plus, Search, ShieldOff, UserCheck, X } from 'lucide-react';
import { apiFetch, downloadCsv, formatDateTime, formatINR } from '../../lib/api';
import { WeightProgressChart } from '../Charts';
import { formatWeightSessionLabel, MEDICAL_QUESTIONS } from '../../types/gym';
import {
  CMD_BTN_DANGER,
  CMD_BTN_PRIMARY,
  CMD_BTN_SECONDARY,
  CMD_CARD,
  CMD_INPUT,
  CMD_LABEL,
  CMD_SUBCARD,
  statusColorText,
  type AdminMemberDetail,
  type AdminMemberRow,
  type SensitiveConfirmState,
} from './adminTypes';

interface AdminMembersTabProps {
  members: AdminMemberRow[];
  busy: boolean;
  setBusy: (b: boolean) => void;
  onFeedback: (type: 'ok' | 'err', text: string) => void;
  onRefresh: () => Promise<void>;
  requestConfirm: (state: SensitiveConfirmState) => void;
}

export function AdminMembersTab({
  members,
  busy,
  setBusy,
  onFeedback,
  onRefresh,
  requestConfirm,
}: AdminMembersTabProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');
  const [planFilter, setPlanFilter] = useState<'ALL' | 'ACTIVE' | 'EXPIRED' | 'UNPAID'>('ALL');
  const [memberDetail, setMemberDetail] = useState<AdminMemberDetail | null>(null);

  // Create Member modal state
  const [showCreate, setShowCreate] = useState(false);
  const [cFullName, setCFullName] = useState('');
  const [cDob, setCDob] = useState('');
  const [cGender, setCGender] = useState('Male');
  const [cMobile, setCMobile] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cPassword, setCPassword] = useState('');

  // Edit Member modal state
  const [editTarget, setEditTarget] = useState<AdminMemberRow | null>(null);
  const [eFullName, setEFullName] = useState('');
  const [eDob, setEDob] = useState('');
  const [eGender, setEGender] = useState('Male');
  const [eMobile, setEMobile] = useState('');
  const [eEmail, setEEmail] = useState('');
  const [eAddress, setEAddress] = useState('');
  const [eStatus, setEStatus] = useState<'ACTIVE' | 'SUSPENDED'>('ACTIVE');

  // Password Reset modal state
  const [pwTarget, setPwTarget] = useState<AdminMemberRow | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const filtered = members.filter((m) => {
    if (statusFilter !== 'ALL' && m.account_status !== statusFilter) return false;
    if (planFilter === 'ACTIVE' && m.membership_status !== 'ACTIVE') return false;
    if (planFilter === 'EXPIRED' && m.membership_status !== 'EXPIRED') return false;
    if (planFilter === 'UNPAID' && m.membership_status) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      m.full_name.toLowerCase().includes(q) ||
      m.member_code.toLowerCase().includes(q) ||
      (m.client_id || '').toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.mobile.toLowerCase().includes(q)
    );
  });

  async function openDetail(id: number) {
    setBusy(true);
    try {
      const d = await apiFetch<AdminMemberDetail>(`/api/admin/members/${id}`);
      setMemberDetail(d);
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to load member details');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateMember(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<{ memberCode: string }>('/api/admin/members', {
        method: 'POST',
        body: JSON.stringify({
          fullName: cFullName,
          dob: cDob,
          gender: cGender,
          mobile: cMobile,
          email: cEmail,
          address: cAddress,
          password: cPassword,
        }),
      });
      onFeedback('ok', `Created member ${res.memberCode} (awaiting onboarding & payment).`);
      setShowCreate(false);
      setCFullName('');
      setCDob('');
      setCMobile('');
      setCEmail('');
      setCAddress('');
      setCPassword('');
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to create member');
    } finally {
      setBusy(false);
    }
  }

  function startEdit(m: AdminMemberRow) {
    setEditTarget(m);
    setEFullName(m.full_name);
    setEDob(m.dob);
    setEGender(m.gender);
    setEMobile(m.mobile);
    setEEmail(m.email);
    setEAddress(m.address || '');
    setEStatus(m.account_status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE');
  }

  async function handleEditMember(e: FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/members/${editTarget.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          fullName: eFullName,
          dob: eDob,
          gender: eGender,
          mobile: eMobile,
          email: eEmail,
          address: eAddress,
          accountStatus: eStatus,
        }),
      });
      onFeedback('ok', `Updated profile for ${eFullName}.`);
      setEditTarget(null);
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to update member');
    } finally {
      setBusy(false);
    }
  }

  function confirmStatusToggle(m: AdminMemberRow) {
    const nextStatus = m.account_status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    requestConfirm({
      title: `${nextStatus === 'SUSPENDED' ? 'Deactivate / Suspend' : 'Reactivate'} Member`,
      message: `${
        nextStatus === 'SUSPENDED'
          ? `Suspending ${m.full_name} (${m.client_id || m.member_code}) immediately blocks portal sign-in and gym check-in access.`
          : `Reactivating ${m.full_name} (${m.client_id || m.member_code}) restores their login access.`
      }`,
      confirmLabel: nextStatus === 'SUSPENDED' ? 'Suspend Member' : 'Activate Member',
      tone: nextStatus === 'SUSPENDED' ? 'danger' : 'warning',
      onConfirm: async () => {
        setBusy(true);
        try {
          await apiFetch(`/api/admin/members/${m.id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ accountStatus: nextStatus }),
          });
          onFeedback('ok', `${m.full_name} marked ${nextStatus}.`);
          await onRefresh();
        } catch (err) {
          onFeedback('err', err instanceof Error ? err.message : 'Status update failed');
        } finally {
          setBusy(false);
        }
      },
    });
  }

  function submitPasswordReset(e: FormEvent) {
    e.preventDefault();
    if (!pwTarget) return;
    requestConfirm({
      title: 'Confirm Member Password Reset',
      message: `This will replace the login password for ${pwTarget.full_name} (${pwTarget.client_id || pwTarget.member_code}) and write an audit log entry.`,
      confirmLabel: 'Reset Password',
      tone: 'warning',
      onConfirm: async () => {
        setBusy(true);
        try {
          await apiFetch(`/api/admin/members/${pwTarget.id}/reset-password`, {
            method: 'POST',
            body: JSON.stringify({ newPassword }),
          });
          onFeedback('ok', `Password reset for ${pwTarget.full_name}.`);
          setPwTarget(null);
          setNewPassword('');
        } catch (err) {
          onFeedback('err', err instanceof Error ? err.message : 'Password reset failed');
        } finally {
          setBusy(false);
        }
      },
    });
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className={`${CMD_CARD} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, HIVE ID, email, mobile..."
              className={`${CMD_INPUT} pl-9`}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'SUSPENDED')}
            className="px-3 py-2 text-xs bg-[#070B14] border border-white/15 rounded-lg text-slate-200 focus:outline-none focus:border-[#FF8A00]"
          >
            <option value="ALL">Account: All</option>
            <option value="ACTIVE">Account: Active</option>
            <option value="SUSPENDED">Account: Suspended</option>
          </select>
          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value as 'ALL' | 'ACTIVE' | 'EXPIRED' | 'UNPAID')}
            className="px-3 py-2 text-xs bg-[#070B14] border border-white/15 rounded-lg text-slate-200 focus:outline-none focus:border-[#FF8A00]"
          >
            <option value="ALL">Plan: All</option>
            <option value="ACTIVE">Plan: Active</option>
            <option value="EXPIRED">Plan: Expired</option>
            <option value="UNPAID">No Active Plan</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'hive-members-directory.csv',
                filtered.map((m) => ({
                  member_code: m.member_code,
                  client_id: m.client_id || 'Pending Payment',
                  full_name: m.full_name,
                  email: m.email,
                  mobile: m.mobile,
                  account_status: m.account_status,
                  plan_name: m.plan_name || 'No Active Plan',
                  membership_status: m.membership_status || 'UNPAID',
                  expiry_date: m.expiry_date || '',
                }))
              )
            }
            className={CMD_BTN_SECONDARY}
          >
            <span className="inline-flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> Export CSV ({filtered.length})
            </span>
          </button>
          <button type="button" onClick={() => setShowCreate(true)} className={CMD_BTN_PRIMARY}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Add Member
            </span>
          </button>
        </div>
      </div>

      {/* Directory Table */}
      <div className={`${CMD_CARD} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#070B14] text-slate-400 border-b border-white/[0.08]">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Member / HIVE ID</th>
                <th className="text-left px-4 py-3 font-semibold">Contact</th>
                <th className="text-left px-4 py-3 font-semibold">Membership &amp; Expiry</th>
                <th className="text-left px-4 py-3 font-semibold">Current Weight</th>
                <th className="text-left px-4 py-3 font-semibold">Status</th>
                <th className="text-right px-4 py-3 font-semibold">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No matching members found.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white">{m.full_name}</div>
                      <div className="font-mono text-[11px] text-amber-300">
                        {m.client_id ? `${m.client_id} · ${m.member_code}` : `${m.member_code} · ID Pending Payment`}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      <div>{m.email}</div>
                      <div className="font-mono text-slate-400">{m.mobile}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-200">{m.plan_name || 'No Active Plan'}</div>
                      <div className={`font-mono text-[11px] ${statusColorText(m.membership_status)} tabular-nums`}>
                        {m.membership_status || m.onboarding_step}
                        {m.expiry_date ? ` · exp ${m.expiry_date}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-200 tabular-nums">
                      {m.current_weight_kg !== null ? `${m.current_weight_kg.toFixed(3)} kg` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-mono font-semibold ${statusColorText(m.account_status)}`}>
                        {m.account_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetail(m.id)}
                          className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-slate-200 cursor-pointer"
                          title="Inspect Full Member Profile"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(m)}
                          className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-slate-200 cursor-pointer"
                          title="Edit Profile"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPwTarget(m);
                            setNewPassword('');
                          }}
                          className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-amber-300 cursor-pointer"
                          title="Reset Password"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => confirmStatusToggle(m)}
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            m.account_status === 'ACTIVE'
                              ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300'
                              : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300'
                          }`}
                          title={m.account_status === 'ACTIVE' ? 'Suspend Member' : 'Activate Member'}
                        >
                          {m.account_status === 'ACTIVE' ? (
                            <ShieldOff className="w-3.5 h-3.5" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Member Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleCreateMember} className={`${CMD_CARD} max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto`}>
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Create New Member Account</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className={CMD_LABEL}>Full Name *</label>
                <input type="text" required value={cFullName} onChange={(e) => setCFullName(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Date of Birth *</label>
                <input type="date" required value={cDob} onChange={(e) => setCDob(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Gender *</label>
                <select value={cGender} onChange={(e) => setCGender(e.target.value)} className={CMD_INPUT}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>
              <div>
                <label className={CMD_LABEL}>Mobile Number *</label>
                <input type="text" required value={cMobile} onChange={(e) => setCMobile(e.target.value)} className={CMD_INPUT} />
              </div>
              <div className="sm:col-span-2">
                <label className={CMD_LABEL}>Email Address *</label>
                <input type="email" required value={cEmail} onChange={(e) => setCEmail(e.target.value)} className={CMD_INPUT} />
              </div>
              <div className="sm:col-span-2">
                <label className={CMD_LABEL}>Address *</label>
                <input type="text" required value={cAddress} onChange={(e) => setCAddress(e.target.value)} className={CMD_INPUT} />
              </div>
              <div className="sm:col-span-2">
                <label className={CMD_LABEL}>Initial Password (min 8 chars) *</label>
                <input type="password" required minLength={8} value={cPassword} onChange={(e) => setCPassword(e.target.value)} className={CMD_INPUT} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className={CMD_BTN_SECONDARY}>Cancel</button>
              <button type="submit" disabled={busy} className={CMD_BTN_PRIMARY}>Create Member</button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Member Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleEditMember} className={`${CMD_CARD} max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto`}>
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div>
                <div className="font-mono text-xs text-amber-300">{editTarget.client_id || editTarget.member_code}</div>
                <h3 className="text-base font-bold text-white">Edit Member Profile</h3>
              </div>
              <button type="button" onClick={() => setEditTarget(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className={CMD_LABEL}>Full Name *</label>
                <input type="text" required value={eFullName} onChange={(e) => setEFullName(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Date of Birth *</label>
                <input type="date" required value={eDob} onChange={(e) => setEDob(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Gender *</label>
                <select value={eGender} onChange={(e) => setEGender(e.target.value)} className={CMD_INPUT}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>
              <div>
                <label className={CMD_LABEL}>Account Status</label>
                <select value={eStatus} onChange={(e) => setEStatus(e.target.value as 'ACTIVE' | 'SUSPENDED')} className={CMD_INPUT}>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                </select>
              </div>
              <div>
                <label className={CMD_LABEL}>Mobile *</label>
                <input type="text" required value={eMobile} onChange={(e) => setEMobile(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Email *</label>
                <input type="email" required value={eEmail} onChange={(e) => setEEmail(e.target.value)} className={CMD_INPUT} />
              </div>
              <div className="sm:col-span-2">
                <label className={CMD_LABEL}>Address *</label>
                <input type="text" required value={eAddress} onChange={(e) => setEAddress(e.target.value)} className={CMD_INPUT} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditTarget(null)} className={CMD_BTN_SECONDARY}>Cancel</button>
              <button type="submit" disabled={busy} className={CMD_BTN_PRIMARY}>Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* Reset Password Modal */}
      {pwTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={submitPasswordReset} className={`${CMD_CARD} max-w-md w-full p-6 space-y-4`}>
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Reset Password — {pwTarget.full_name}</h3>
              <button type="button" onClick={() => setPwTarget(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className={CMD_LABEL}>New Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={CMD_INPUT}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPwTarget(null)} className={CMD_BTN_SECONDARY}>Cancel</button>
              <button type="submit" disabled={busy} className={CMD_BTN_DANGER}>Continue to Confirm</button>
            </div>
          </form>
        </div>
      )}

      {/* Full Authorized Member Detail Modal */}
      {memberDetail && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className={`${CMD_CARD} max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6`}>
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
              <div>
                <div className="font-mono text-xs font-semibold text-[#FF8A00]">
                  {memberDetail.member.client_id || `${memberDetail.member.member_code} · ID Pending Payment`}
                </div>
                <h3 className="text-xl font-bold text-white">{memberDetail.member.full_name}</h3>
                <div className="text-xs text-slate-400">
                  {memberDetail.member.email} · {memberDetail.member.mobile} · DOB {memberDetail.member.dob}
                </div>
              </div>
              <button type="button" onClick={() => setMemberDetail(null)} className="p-2 hover:bg-white/10 rounded-lg text-slate-300 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className={`${CMD_SUBCARD} p-4 space-y-1 text-slate-300`}>
                <div className="font-semibold text-white">Personal &amp; Governance Record</div>
                <div>Address: {memberDetail.member.address}</div>
                <div>Gender: {memberDetail.member.gender}</div>
                <div>Account Status: {memberDetail.member.account_status}</div>
                <div>
                  Terms:{' '}
                  {memberDetail.termsAcceptance
                    ? `${formatDateTime(memberDetail.termsAcceptance.accepted_at)} (v${memberDetail.termsAcceptance.terms_version})`
                    : 'Pending'}
                </div>
              </div>
              <div className={`${CMD_SUBCARD} p-4 space-y-1 text-slate-300`}>
                <div className="font-semibold text-white">Biometrics (Starting &amp; Current Weight)</div>
                <div>Height: {memberDetail.medicalDetails?.height_cm ?? '—'} cm</div>
                <div className="font-mono">
                  Starting Weight: {memberDetail.medicalDetails ? `${memberDetail.medicalDetails.starting_weight_kg.toFixed(3)} kg` : '—'}
                </div>
                <div className="font-mono">
                  Current Weight: {memberDetail.medicalDetails ? `${memberDetail.medicalDetails.current_weight_kg.toFixed(3)} kg` : '—'}
                </div>
              </div>
            </div>

            {/* Medical */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-white">Authorized Medical Disclosure</h4>
              {!memberDetail.questionnaire ? (
                <div className="text-xs text-slate-400">Medical questionnaire not yet submitted.</div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                  {MEDICAL_QUESTIONS.map((q) => {
                    const ans = memberDetail.questionnaire![`${q.key}_ans`];
                    const det = memberDetail.questionnaire![`${q.key}_details`];
                    return (
                      <div key={q.key} className={`${CMD_SUBCARD} p-3`}>
                        <div className="font-medium text-slate-200">
                          {q.number}. {q.question}
                        </div>
                        <div className="mt-1 font-mono font-semibold text-[#FF8A00]">{ans}</div>
                        {det && <div className="mt-1 text-slate-400">{det}</div>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Payments & Attendance history */}
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className={`${CMD_SUBCARD} p-4 space-y-2`}>
                <div className="font-semibold text-white">Payment History ({memberDetail.payments.length})</div>
                {memberDetail.payments.length === 0 ? (
                  <div className="text-slate-400">No payments yet.</div>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {memberDetail.payments.map((p, idx) => (
                      <div key={idx} className="flex justify-between gap-2 text-slate-300 border-b border-white/[0.05] pb-1">
                        <span>{String(p.plan_name)} · {String(p.payment_status)}</span>
                        <span className="font-mono">{formatINR(Number(p.amount))}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className={`${CMD_SUBCARD} p-4 space-y-2`}>
                <div className="font-semibold text-white">Recent Attendance ({memberDetail.attendance.length})</div>
                {memberDetail.attendance.length === 0 ? (
                  <div className="text-slate-400">No attendance check-ins yet.</div>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {memberDetail.attendance.slice(0, 12).map((a, idx) => (
                      <div key={idx} className="flex justify-between gap-2 text-slate-300 border-b border-white/[0.05] pb-1 font-mono">
                        <span>{a.attendance_date}</span>
                        <span>{a.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Read-only Daily Weight Progress */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-white">Daily Weight Progress (Read-Only)</h4>
                <span className="text-xs text-slate-400">Member-only submission</span>
              </div>
              <WeightProgressChart
                history={memberDetail.weightHistory}
                startingWeight={memberDetail.medicalDetails?.starting_weight_kg}
                theme="dark"
              />
              {memberDetail.weightHistory.length > 0 && (
                <div className="border border-white/[0.08] rounded-lg overflow-hidden max-h-48 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#070B14] text-slate-400 border-b border-white/[0.08] sticky top-0">
                      <tr>
                        <th className="text-left px-3 py-2">Day</th>
                        <th className="text-left px-3 py-2">Date</th>
                        <th className="text-left px-3 py-2">Entry Type</th>
                        <th className="text-right px-3 py-2">Weight</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {[...memberDetail.weightHistory].reverse().map((wh) => (
                        <tr key={wh.id}>
                          <td className="px-3 py-2 font-mono text-white">Day {wh.day_number}</td>
                          <td className="px-3 py-2 font-mono text-slate-400">{wh.entry_date}</td>
                          <td className="px-3 py-2 text-slate-300">{formatWeightSessionLabel(wh.session_type)}</td>
                          <td className="px-3 py-2 font-mono text-right text-amber-300 tabular-nums">
                            {wh.weight_kg.toFixed(3)} kg
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Member Reviews */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-white">Member Reviews ({memberDetail.reviews?.length || 0})</h4>
              {!memberDetail.reviews || memberDetail.reviews.length === 0 ? (
                <div className="text-xs text-slate-400">No reviews submitted by this member.</div>
              ) : (
                <div className="space-y-2">
                  {memberDetail.reviews.map((rev) => (
                    <div key={rev.id} className={`${CMD_SUBCARD} p-3 text-xs space-y-1`}>
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="font-mono text-white">{rev.review_date}</span>
                        <span className="font-mono text-amber-300">
                          Overall {rev.overall_rating}/5 · Clean {rev.cleanliness_rating}/5 · Trainer {rev.trainer_rating}/5 · Equip {rev.equipment_rating}/5
                        </span>
                      </div>
                      <p className="text-slate-300">{rev.written_review || rev.overall_feedback || 'No written comment'}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
