import { useState, type FormEvent } from 'react';
import { Calendar, CheckCircle2, Clock, Edit3, KeyRound, Plus, Shield, UserCheck, UserX, X } from 'lucide-react';
import { apiFetch, formatDateTime, formatDurationMinutes, formatTimeOnly } from '../../lib/api';
import { STAFF_PERMISSION_MODULES } from '../../types/gym';
import {
  CMD_BTN_DANGER,
  CMD_BTN_GOLD,
  CMD_BTN_PRIMARY,
  CMD_BTN_SECONDARY,
  CMD_CARD,
  CMD_INPUT,
  CMD_LABEL,
  CMD_SUBCARD,
  statusColorText,
  type AdminStaffPayload,
  type AdminStaffRow,
  type SensitiveConfirmState,
} from './adminTypes';

interface AdminStaffTabProps {
  staffData: AdminStaffPayload;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onFeedback: (type: 'ok' | 'err', text: string) => void;
  onRefresh: () => Promise<void>;
  requestConfirm: (state: SensitiveConfirmState) => void;
}

export function AdminStaffTab({
  staffData,
  busy,
  setBusy,
  onFeedback,
  onRefresh,
  requestConfirm,
}: AdminStaffTabProps) {
  const [subTab, setSubTab] = useState<'directory' | 'attendance' | 'batches' | 'activity'>('directory');

  // New Staff state
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [roleTitle, setRoleTitle] = useState('Trainer & Floor Coach');
  const [responsibilities, setResponsibilities] = useState('');
  const [canTrainerDuties, setCanTrainerDuties] = useState(true);
  const [permissions, setPermissions] = useState<string[]>([
    'attendance_self',
    'leave_requests',
    'permission_requests',
    'batches',
    'client_weights',
  ]);
  const [password, setPassword] = useState('');

  // Edit Staff & Permissions modal
  const [editStaff, setEditStaff] = useState<AdminStaffRow | null>(null);
  const [eName, setEName] = useState('');
  const [eEmail, setEEmail] = useState('');
  const [eRoleTitle, setERoleTitle] = useState('');
  const [eResp, setEResp] = useState('');
  const [eTrainer, setETrainer] = useState(false);
  const [ePerms, setEPerms] = useState<string[]>([]);

  // Reset Password modal
  const [pwTarget, setPwTarget] = useState<AdminStaffRow | null>(null);
  const [newPassword, setNewPassword] = useState('');

  // Audited attendance correction modal
  const [correctAttId, setCorrectAttId] = useState<number | null>(null);
  const [correctInTime, setCorrectInTime] = useState('');
  const [correctOutTime, setCorrectOutTime] = useState('');
  const [correctReason, setCorrectReason] = useState('');

  // New Batch modal
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [bTitle, setBTitle] = useState('');
  const [bDate, setBDate] = useState('');
  const [bTime, setBTime] = useState('06:30 - 07:30');
  const [bCapacity, setBCapacity] = useState('20');
  const [bFocus, setBFocus] = useState('Strength & Conditioning');
  const [bCoachId, setBCoachId] = useState('');

  function togglePerm(list: string[], key: string, setter: (next: string[]) => void) {
    setter(list.includes(key) ? list.filter((p) => p !== key) : [...list, key]);
  }

  async function handleCreateStaff(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<{ staffCode: string }>('/api/admin/staff', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          roleTitle,
          responsibilities,
          canTrainerDuties,
          permissions,
          password,
        }),
      });
      onFeedback('ok', `Staff account created: ${res.staffCode}`);
      setShowAdd(false);
      setName('');
      setEmail('');
      setResponsibilities('');
      setPassword('');
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to create staff');
    } finally {
      setBusy(false);
    }
  }

  function startEditStaff(s: AdminStaffRow) {
    setEditStaff(s);
    setEName(s.name);
    setEEmail(s.email);
    setERoleTitle(s.role_title);
    setEResp(s.responsibilities);
    setETrainer(Boolean(s.can_trainer_duties));
    setEPerms(s.permissions || []);
  }

  async function handleUpdateStaff(e: FormEvent) {
    e.preventDefault();
    if (!editStaff) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/staff/${editStaff.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: eName,
          email: eEmail,
          roleTitle: eRoleTitle,
          responsibilities: eResp,
          canTrainerDuties: eTrainer,
          permissions: ePerms,
        }),
      });
      onFeedback('ok', `Updated staff profile & permissions for ${eName}.`);
      setEditStaff(null);
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to update staff');
    } finally {
      setBusy(false);
    }
  }

  function confirmToggleActive(s: AdminStaffRow) {
    const nextActive = !s.is_active;
    requestConfirm({
      title: `${nextActive ? 'Activate' : 'Deactivate'} Staff Account`,
      message: `${
        nextActive
          ? `Reactivate ${s.name} (${s.staff_code}) so they can log in and auto-check in.`
          : `Deactivate ${s.name} (${s.staff_code})? They will immediately lose portal and trainer access.`
      }`,
      confirmLabel: nextActive ? 'Activate Staff' : 'Deactivate Staff',
      tone: nextActive ? 'warning' : 'danger',
      onConfirm: async () => {
        setBusy(true);
        try {
          await apiFetch(`/api/admin/staff/${s.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ isActive: nextActive }),
          });
          onFeedback('ok', `${s.name} marked ${nextActive ? 'Active' : 'Inactive'}.`);
          await onRefresh();
        } catch (err) {
          onFeedback('err', err instanceof Error ? err.message : 'Status update failed');
        } finally {
          setBusy(false);
        }
      },
    });
  }

  function handleResetStaffPass(e: FormEvent) {
    e.preventDefault();
    if (!pwTarget) return;
    requestConfirm({
      title: 'Confirm Staff Password Reset',
      message: `This updates the password for ${pwTarget.name} (${pwTarget.staff_code}) immediately.`,
      confirmLabel: 'Reset Password',
      tone: 'warning',
      onConfirm: async () => {
        setBusy(true);
        try {
          await apiFetch(`/api/admin/staff/${pwTarget.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ newPassword }),
          });
          onFeedback('ok', `Password reset for ${pwTarget.name}.`);
          setPwTarget(null);
          setNewPassword('');
        } catch (err) {
          onFeedback('err', err instanceof Error ? err.message : 'Reset failed');
        } finally {
          setBusy(false);
        }
      },
    });
  }

  async function handleCorrectAttendance(e: FormEvent) {
    e.preventDefault();
    if (!correctAttId) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/staff-attendance/${correctAttId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          inTime: correctInTime,
          outTime: correctOutTime || null,
          reason: correctReason,
        }),
      });
      onFeedback('ok', 'Audited staff attendance correction saved.');
      setCorrectAttId(null);
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Correction failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateBatch(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/admin/batches', {
        method: 'POST',
        body: JSON.stringify({
          title: bTitle,
          sessionDate: bDate,
          sessionTime: bTime,
          capacity: Number(bCapacity),
          workoutFocus: bFocus,
          coachStaffId: bCoachId ? Number(bCoachId) : null,
        }),
      });
      onFeedback('ok', `Scheduled batch "${bTitle}".`);
      setShowBatchModal(false);
      setBTitle('');
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to create batch');
    } finally {
      setBusy(false);
    }
  }

  async function handleCompleteBatch(batchId: number) {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/batches/${batchId}/complete`, { method: 'POST' });
      onFeedback('ok', 'Batch marked completed.');
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to complete batch');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Sub-Navigation */}
      <div className={`${CMD_CARD} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'directory', label: `Staff & Trainers (${staffData.staff.length})` },
              { key: 'attendance', label: `Attendance & Audits (${staffData.attendance.length})` },
              { key: 'batches', label: `Batches (${staffData.batches.length})` },
              { key: 'activity', label: 'Staff Activity' },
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
          <button type="button" onClick={() => setShowBatchModal(true)} className={CMD_BTN_GOLD}>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" /> Schedule Batch
            </span>
          </button>
          <button type="button" onClick={() => setShowAdd(true)} className={CMD_BTN_PRIMARY}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Add Staff / Trainer
            </span>
          </button>
        </div>
      </div>

      {/* Staff Directory */}
      {subTab === 'directory' && (
        <div className={`${CMD_CARD} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#070B14] text-slate-400 border-b border-white/[0.08]">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Staff ID &amp; Name</th>
                  <th className="text-left px-4 py-3 font-semibold">Role &amp; Trainer Duties</th>
                  <th className="text-left px-4 py-3 font-semibold">Assigned Permissions</th>
                  <th className="text-left px-4 py-3 font-semibold">Status</th>
                  <th className="text-right px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {staffData.staff.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      No staff members added yet. Add a Staff / Trainer account above.
                    </td>
                  </tr>
                ) : (
                  staffData.staff.map((s) => (
                    <tr key={s.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-white">{s.name}</div>
                        <div className="font-mono text-[11px] text-amber-300">
                          {s.staff_code} · {s.email}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-200 font-medium">{s.role_title}</div>
                        <div className="text-[11px] text-slate-400">
                          {s.can_trainer_duties ? 'Trainer-Authorized Staff' : 'Gym Operations Staff'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        <div className="font-mono text-[11px] text-slate-400 max-w-xs">
                          {(s.permissions || []).join(', ') || 'Default'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`font-mono font-semibold ${s.is_active ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {s.is_active ? 'ACTIVE' : 'INACTIVE'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditStaff(s)}
                            className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-slate-200 cursor-pointer"
                            title="Edit Staff & Permissions"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPwTarget(s);
                              setNewPassword('');
                            }}
                            className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-amber-300 cursor-pointer"
                            title="Reset Password"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => confirmToggleActive(s)}
                            className={`p-1.5 rounded-lg cursor-pointer ${
                              s.is_active
                                ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300'
                                : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300'
                            }`}
                            title={s.is_active ? 'Deactivate Staff' : 'Activate Staff'}
                          >
                            {s.is_active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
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
      )}

      {/* Attendance & Audits */}
      {subTab === 'attendance' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className={`lg:col-span-8 ${CMD_CARD} overflow-hidden`}>
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Staff Attendance Log</h3>
              <span className="text-[11px] text-slate-400">Every correction is audited</span>
            </div>
            <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#070B14] text-slate-400 border-b border-white/[0.08] sticky top-0">
                  <tr>
                    <th className="text-left px-4 py-2.5">Staff</th>
                    <th className="text-left px-4 py-2.5">Date</th>
                    <th className="text-left px-4 py-2.5">In / Out</th>
                    <th className="text-left px-4 py-2.5">Duration</th>
                    <th className="text-right px-4 py-2.5">Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {staffData.attendance.map((a) => (
                    <tr key={a.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-white">{a.staff_name}</div>
                        <div className="font-mono text-[11px] text-slate-400">{a.staff_code}</div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-300 tabular-nums">{a.attendance_date}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-300 tabular-nums">
                        {formatTimeOnly(a.in_time)} → {a.out_time ? formatTimeOnly(a.out_time) : 'Active'}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-200 tabular-nums">
                        {formatDurationMinutes(a.total_minutes)}{' '}
                        <span className={statusColorText(a.status)}>({a.status})</span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setCorrectAttId(a.id);
                            setCorrectInTime(a.in_time);
                            setCorrectOutTime(a.out_time || '');
                            setCorrectReason('');
                          }}
                          className="text-xs font-medium text-[#FF8A00] hover:text-amber-300 cursor-pointer"
                        >
                          Correct
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className={`lg:col-span-4 ${CMD_CARD} p-4 space-y-3`}>
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Clock className="w-4 h-4 text-[#FF8A00]" /> Attendance Audit Trail
            </div>
            {staffData.audits.length === 0 ? (
              <p className="text-xs text-slate-400">No attendance corrections logged.</p>
            ) : (
              <div className="space-y-2.5 max-h-[400px] overflow-y-auto">
                {staffData.audits.map((au) => (
                  <div key={au.id} className={`${CMD_SUBCARD} p-3 text-xs space-y-1`}>
                    <div className="font-semibold text-amber-300">Session #SA-{au.staff_attendance_id}</div>
                    <div className="text-slate-300">{au.reason}</div>
                    <div className="text-[11px] text-slate-500">
                      By {au.admin_name} · {formatDateTime(au.created_at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Batches */}
      {subTab === 'batches' && (
        <div className={`${CMD_CARD} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#070B14] text-slate-400 border-b border-white/[0.08]">
                <tr>
                  <th className="text-left px-4 py-3">Batch Session</th>
                  <th className="text-left px-4 py-3">Schedule</th>
                  <th className="text-left px-4 py-3">Coach</th>
                  <th className="text-left px-4 py-3">Participants</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {staffData.batches.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No scheduled batches yet.
                    </td>
                  </tr>
                ) : (
                  staffData.batches.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-white">{b.title}</div>
                        <div className="text-slate-400">{b.workout_focus}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-300 tabular-nums">
                        {b.session_date} · {b.session_time}
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {b.coach_name ? `${b.coach_name} (${b.coach_code})` : 'Open Floor'}
                      </td>
                      <td className="px-4 py-3 font-mono text-amber-300 tabular-nums">
                        {b.participant_count} / {b.capacity}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`font-mono font-semibold ${statusColorText(b.status === 'COMPLETED' ? 'APPROVED' : 'PENDING')}`}>
                          {b.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {b.status !== 'COMPLETED' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleCompleteBatch(b.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Complete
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
      )}

      {/* Staff Activity */}
      {subTab === 'activity' && (
        <div className={`${CMD_CARD} p-4 divide-y divide-white/[0.06] max-h-[500px] overflow-y-auto`}>
          {staffData.staffActivities.length === 0 ? (
            <div className="p-4 text-xs text-slate-400">No staff activity recorded yet.</div>
          ) : (
            staffData.staffActivities.map((act) => (
              <div key={act.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-medium text-white">{act.action_performed}</div>
                  <div className="text-slate-400">
                    {act.user_name} ({act.user_id_code}) {act.updated_value ? `· ${act.updated_value}` : ''}
                  </div>
                </div>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">{formatDateTime(act.created_at)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Create Staff Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleCreateStaff} className={`${CMD_CARD} max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto`}>
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Add Staff / Trainer Account</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className={CMD_LABEL}>Full Name *</label>
                <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Email Address *</label>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Role Title *</label>
                <input type="text" required value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Password (min 8 chars) *</label>
                <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={CMD_INPUT} />
              </div>
              <div className="sm:col-span-2">
                <label className={CMD_LABEL}>Responsibilities</label>
                <input type="text" value={responsibilities} onChange={(e) => setResponsibilities(e.target.value)} className={CMD_INPUT} placeholder="Floor coaching, morning shifts, client assessments..." />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={canTrainerDuties}
                onChange={(e) => setCanTrainerDuties(e.target.checked)}
                className="accent-[#FF8A00]"
              />
              Authorize Trainer Duties (batches &amp; read-only client weight progress)
            </label>

            <div className={`${CMD_SUBCARD} p-3 space-y-2`}>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Shield className="w-3.5 h-3.5 text-[#FF8A00]" /> Assign Module Permissions
              </div>
              <div className="grid sm:grid-cols-2 gap-2">
                {STAFF_PERMISSION_MODULES.map((pm) => (
                  <label key={pm.key} className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={permissions.includes(pm.key)}
                      onChange={() => togglePerm(permissions, pm.key, setPermissions)}
                      className="mt-0.5 accent-[#FF8A00]"
                    />
                    <span>
                      <span className="font-medium text-white block">{pm.label}</span>
                      <span className="text-[11px] text-slate-400">{pm.description}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className={CMD_BTN_SECONDARY}>Cancel</button>
              <button type="submit" disabled={busy} className={CMD_BTN_PRIMARY}>Create Staff Account</button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Staff & Permissions Modal */}
      {editStaff && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleUpdateStaff} className={`${CMD_CARD} max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto`}>
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div>
                <div className="font-mono text-xs text-amber-300">{editStaff.staff_code}</div>
                <h3 className="text-base font-bold text-white">Edit Staff &amp; Permissions</h3>
              </div>
              <button type="button" onClick={() => setEditStaff(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className={CMD_LABEL}>Name *</label>
                <input type="text" required value={eName} onChange={(e) => setEName(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Email *</label>
                <input type="email" required value={eEmail} onChange={(e) => setEEmail(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Role Title *</label>
                <input type="text" required value={eRoleTitle} onChange={(e) => setERoleTitle(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Responsibilities</label>
                <input type="text" value={eResp} onChange={(e) => setEResp(e.target.value)} className={CMD_INPUT} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input type="checkbox" checked={eTrainer} onChange={(e) => setETrainer(e.target.checked)} className="accent-[#FF8A00]" />
              Authorize Trainer Duties
            </label>
            <div className={`${CMD_SUBCARD} p-3 space-y-2`}>
              <div className="text-xs font-semibold text-white">Module Permissions</div>
              <div className="grid sm:grid-cols-2 gap-2">
                {STAFF_PERMISSION_MODULES.map((pm) => (
                  <label key={pm.key} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ePerms.includes(pm.key)}
                      onChange={() => togglePerm(ePerms, pm.key, setEPerms)}
                      className="accent-[#FF8A00]"
                    />
                    {pm.label}
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditStaff(null)} className={CMD_BTN_SECONDARY}>Cancel</button>
              <button type="submit" disabled={busy} className={CMD_BTN_PRIMARY}>Save Staff Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* Password Reset Modal */}
      {pwTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleResetStaffPass} className={`${CMD_CARD} max-w-md w-full p-6 space-y-4`}>
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Reset Password — {pwTarget.name}</h3>
              <button type="button" onClick={() => setPwTarget(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className={CMD_LABEL}>New Password (min 8 chars)</label>
              <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={CMD_INPUT} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPwTarget(null)} className={CMD_BTN_SECONDARY}>Cancel</button>
              <button type="submit" disabled={busy} className={CMD_BTN_DANGER}>Continue to Confirm</button>
            </div>
          </form>
        </div>
      )}

      {/* Audited Attendance Correction Modal */}
      {correctAttId && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleCorrectAttendance} className={`${CMD_CARD} max-w-md w-full p-6 space-y-4`}>
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Audited Attendance Correction</h3>
              <button type="button" onClick={() => setCorrectAttId(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className={CMD_LABEL}>In Time (ISO) *</label>
              <input type="text" required value={correctInTime} onChange={(e) => setCorrectInTime(e.target.value)} className={`${CMD_INPUT} font-mono text-xs`} />
            </div>
            <div>
              <label className={CMD_LABEL}>Out Time (ISO, blank if open)</label>
              <input type="text" value={correctOutTime} onChange={(e) => setCorrectOutTime(e.target.value)} className={`${CMD_INPUT} font-mono text-xs`} />
            </div>
            <div>
              <label className={CMD_LABEL}>Mandatory Audit Reason *</label>
              <input type="text" required minLength={4} value={correctReason} onChange={(e) => setCorrectReason(e.target.value)} className={CMD_INPUT} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCorrectAttId(null)} className={CMD_BTN_SECONDARY}>Cancel</button>
              <button type="submit" disabled={busy} className={CMD_BTN_PRIMARY}>Save Correction</button>
            </div>
          </form>
        </div>
      )}

      {/* Schedule Batch Modal */}
      {showBatchModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleCreateBatch} className={`${CMD_CARD} max-w-md w-full p-6 space-y-4`}>
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Schedule Workout Batch</h3>
              <button type="button" onClick={() => setShowBatchModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className={CMD_LABEL}>Batch Title *</label>
              <input type="text" required value={bTitle} onChange={(e) => setBTitle(e.target.value)} className={CMD_INPUT} placeholder="Morning Strength Mobility" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={CMD_LABEL}>Date *</label>
                <input type="date" required value={bDate} onChange={(e) => setBDate(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Timing *</label>
                <input type="text" required value={bTime} onChange={(e) => setBTime(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Capacity *</label>
                <input type="number" min={2} max={200} required value={bCapacity} onChange={(e) => setBCapacity(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Coach (Staff)</label>
                <select value={bCoachId} onChange={(e) => setBCoachId(e.target.value)} className={CMD_INPUT}>
                  <option value="">Open Floor</option>
                  {staffData.staff.filter((s) => s.is_active).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.staff_code})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className={CMD_LABEL}>Workout Focus *</label>
              <input type="text" required value={bFocus} onChange={(e) => setBFocus(e.target.value)} className={CMD_INPUT} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowBatchModal(false)} className={CMD_BTN_SECONDARY}>Cancel</button>
              <button type="submit" disabled={busy} className={CMD_BTN_PRIMARY}>Create Batch</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
