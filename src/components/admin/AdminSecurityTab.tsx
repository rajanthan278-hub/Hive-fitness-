import { useState, type FormEvent } from 'react';
import { Download, Edit3, History, KeyRound, Plus, Shield, ShieldCheck, X } from 'lucide-react';
import { apiFetch, downloadCsv, formatDateTime } from '../../lib/api';
import { ADMIN_PERMISSION_MODULES, type AdminModuleKey, type AdminTier } from '../../types/gym';
import {
  CMD_BTN_DANGER,
  CMD_BTN_PRIMARY,
  CMD_BTN_SECONDARY,
  CMD_CARD,
  CMD_INPUT,
  CMD_LABEL,
  CMD_SUBCARD,
  statusColorText,
  type AdminAccountRow,
  type LoginHistoryRow,
  type SensitiveConfirmState,
} from './adminTypes';

export interface AdminSecurityPayload {
  admins: AdminAccountRow[];
  staff: Array<{
    id: number;
    staff_code: string;
    name: string;
    email: string;
    role_title: string;
    can_trainer_duties: number;
    permissions_json: string;
    is_active: number;
  }>;
  loginHistory: LoginHistoryRow[];
  stats: {
    adminCount: number;
    superAdminCount: number;
    managerCount: number;
    failedLast24h: number;
  };
}

export interface ActivityLogRow {
  id: number;
  user_name: string;
  user_id_code: string;
  user_role: string;
  action_performed: string;
  previous_value: string;
  updated_value: string;
  related_record_id: string;
  created_at: string;
}

interface AdminSecurityTabProps {
  currentAdminId: number;
  isSuperAdmin: boolean;
  securityData: AdminSecurityPayload;
  activityLogs: ActivityLogRow[];
  loginRoleFilter: string;
  setLoginRoleFilter: (r: string) => void;
  loginStatusFilter: string;
  setLoginStatusFilter: (s: string) => void;
  auditRoleFilter: string;
  setAuditRoleFilter: (r: string) => void;
  auditSearch: string;
  setAuditSearch: (q: string) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onFeedback: (type: 'ok' | 'err', text: string) => void;
  onRefresh: () => Promise<void>;
  requestConfirm: (state: SensitiveConfirmState) => void;
}

export function AdminSecurityTab({
  currentAdminId,
  isSuperAdmin,
  securityData,
  activityLogs,
  loginRoleFilter,
  setLoginRoleFilter,
  loginStatusFilter,
  setLoginStatusFilter,
  auditRoleFilter,
  setAuditRoleFilter,
  auditSearch,
  setAuditSearch,
  busy,
  setBusy,
  onFeedback,
  onRefresh,
  requestConfirm,
}: AdminSecurityTabProps) {
  const [sub, setSub] = useState<'admins' | 'logins' | 'audit'>('admins');

  // Create Admin / Manager modal
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [newTier, setNewTier] = useState<AdminTier>('MANAGER');
  const [newPassword, setNewPassword] = useState('');
  const [newPermissions, setNewPermissions] = useState<AdminModuleKey[]>(['overview', 'attendance', 'reviews']);

  // Edit Admin / Manager modal
  const [editing, setEditing] = useState<AdminAccountRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editTier, setEditTier] = useState<AdminTier>('MANAGER');
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState('');
  const [editPermissions, setEditPermissions] = useState<AdminModuleKey[]>([]);

  function toggleModule(list: AdminModuleKey[], setList: (next: AdminModuleKey[]) => void, key: AdminModuleKey) {
    if (list.includes(key)) {
      setList(list.filter((k) => k !== key));
    } else {
      setList([...list, key]);
    }
  }

  async function handleCreateAdmin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/admin/admins', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim(),
          mobile: newMobile.trim(),
          roleTier: newTier,
          password: newPassword,
          permissions: newTier === 'SUPER_ADMIN' ? ADMIN_PERMISSION_MODULES.map((m) => m.key) : newPermissions,
        }),
      });
      setShowCreate(false);
      setNewName('');
      setNewEmail('');
      setNewMobile('');
      setNewPassword('');
      onFeedback('ok', `${newTier === 'SUPER_ADMIN' ? 'Super Admin' : 'Manager'} account created.`);
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to create admin account');
    } finally {
      setBusy(false);
    }
  }

  function openEditAdmin(a: AdminAccountRow) {
    setEditing(a);
    setEditName(a.name);
    setEditMobile(a.mobile || '');
    setEditTier(a.role_tier);
    setEditActive(a.is_active === 1);
    setEditPassword('');
    setEditPermissions(
      (a.permissions || []).filter((p): p is AdminModuleKey =>
        ADMIN_PERMISSION_MODULES.some((m) => m.key === p)
      )
    );
  }

  function submitEditAdmin(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    requestConfirm({
      title: `Update Access for ${editing.admin_code}`,
      message: `Confirm permission, role tier (${editTier}), and status (${editActive ? 'Active' : 'Suspended'}) changes for ${editing.name}.`,
      confirmLabel: 'Apply Access Update',
      tone: editActive ? 'warning' : 'danger',
      onConfirm: async () => {
        setBusy(true);
        try {
          await apiFetch(`/api/admin/admins/${editing.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              name: editName.trim(),
              mobile: editMobile.trim(),
              roleTier: editTier,
              isActive: editActive,
              permissions: editTier === 'SUPER_ADMIN' ? ADMIN_PERMISSION_MODULES.map((m) => m.key) : editPermissions,
              ...(editPassword.trim() ? { newPassword: editPassword } : {}),
            }),
          });
          setEditing(null);
          onFeedback('ok', `Updated RBAC access for ${editing.name}.`);
          await onRefresh();
        } catch (err) {
          onFeedback('err', err instanceof Error ? err.message : 'Failed to update admin access');
        } finally {
          setBusy(false);
        }
      },
    });
  }

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Super Admins Active</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#FF8A00] tabular-nums">
            {securityData.stats.superAdminCount}
          </div>
        </div>
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Managers Active</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-300 tabular-nums">
            {securityData.stats.managerCount}
          </div>
        </div>
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Total Admin Accounts</div>
          <div className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
            {securityData.stats.adminCount}
          </div>
        </div>
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Failed/Blocked Logins (24h)</div>
          <div
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              securityData.stats.failedLast24h > 0 ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {securityData.stats.failedLast24h}
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className={`${CMD_CARD} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'admins' as const, label: 'Role Access & Accounts' },
            { key: 'logins' as const, label: `Login History (${securityData.loginHistory.length})` },
            { key: 'audit' as const, label: `Immutable Audit Logs (${activityLogs.length})` },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setSub(item.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sub === item.key
                  ? 'bg-[#FF8A00] text-[#070B14]'
                  : 'bg-[#070B14] border border-white/[0.08] text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {sub === 'admins' && isSuperAdmin && (
          <button type="button" onClick={() => setShowCreate(true)} className={CMD_BTN_PRIMARY}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Add Manager / Admin
            </span>
          </button>
        )}
        {sub === 'audit' && (
          <button
            type="button"
            disabled={activityLogs.length === 0}
            onClick={() =>
              downloadCsv(
                `hive_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`,
                activityLogs.map((l) => ({ ...l }))
              )
            }
            className={CMD_BTN_SECONDARY}
          >
            <span className="inline-flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> Export Audit CSV
            </span>
          </button>
        )}
      </div>

      {/* RBAC & Admin Accounts */}
      {sub === 'admins' && (
        <div className="space-y-5">
          <div className={`${CMD_CARD} overflow-hidden`}>
            <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#FF8A00]" />
                <span className="text-sm font-semibold text-white">Super Admin &amp; Manager Accounts</span>
              </div>
              {!isSuperAdmin && (
                <span className="text-[11px] text-slate-400">Read-only · Super Admin privileges required to modify</span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#0B1120] border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Account</th>
                    <th className="px-4 py-3 font-medium">Tier</th>
                    <th className="px-4 py-3 font-medium">Module Access</th>
                    <th className="px-4 py-3 font-medium">Last Login</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    {isSuperAdmin && <th className="px-4 py-3 font-medium text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {securityData.admins.map((a) => (
                    <tr key={a.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-white">
                          {a.name} {a.id === currentAdminId && <span className="text-amber-300">(You)</span>}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {a.admin_code} · {a.email}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-amber-300 whitespace-nowrap">
                        {a.role_tier}
                      </td>
                      <td className="px-4 py-3 text-slate-300 max-w-xs">
                        {a.role_tier === 'SUPER_ADMIN'
                          ? 'Full A-to-Z Access (All 13 Modules)'
                          : `${a.permissions.length} modules: ${a.permissions.join(', ')}`}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-400 tabular-nums whitespace-nowrap">
                        {a.last_login_at ? formatDateTime(a.last_login_at) : 'Never'}
                      </td>
                      <td className={`px-4 py-3 font-mono font-semibold ${a.is_active ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {a.is_active ? 'ACTIVE' : 'DISABLED'}
                      </td>
                      {isSuperAdmin && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEditAdmin(a)}
                            className={CMD_BTN_SECONDARY}
                          >
                            <span className="inline-flex items-center gap-1">
                              <Edit3 className="w-3.5 h-3.5" /> Configure
                            </span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Staff RBAC Summary */}
          <div className={`${CMD_CARD} p-5 space-y-3`}>
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#FF8A00]" />
              <h3 className="text-sm font-semibold text-white">Staff &amp; Trainer RBAC Summary</h3>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {securityData.staff.map((st) => {
                let perms: string[] = [];
                try {
                  perms = JSON.parse(st.permissions_json || '[]');
                } catch {
                  perms = [];
                }
                return (
                  <div key={st.id} className={`${CMD_SUBCARD} p-3.5 space-y-1.5 text-xs`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white truncate">{st.name}</span>
                      <span className={`font-mono text-[11px] ${st.is_active ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {st.staff_code}
                      </span>
                    </div>
                    <div className="text-slate-400">{st.role_title}</div>
                    <div className="text-[11px] text-amber-300 font-mono truncate">
                      {perms.length > 0 ? perms.join(' · ') : st.can_trainer_duties ? 'Trainer duties enabled' : 'Standard shift access'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Login History Table */}
      {sub === 'logins' && (
        <div className={`${CMD_CARD} overflow-hidden`}>
          <div className="p-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#FF8A00]" />
              <span className="text-sm font-semibold text-white">Authentication &amp; Login History</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={loginRoleFilter}
                onChange={(e) => setLoginRoleFilter(e.target.value)}
                className={`${CMD_INPUT} w-36 py-1.5 text-xs`}
              >
                <option value="">All Roles</option>
                <option value="ADMIN">ADMIN</option>
                <option value="STAFF">STAFF</option>
                <option value="MEMBER">MEMBER</option>
              </select>
              <select
                value={loginStatusFilter}
                onChange={(e) => setLoginStatusFilter(e.target.value)}
                className={`${CMD_INPUT} w-36 py-1.5 text-xs`}
              >
                <option value="">All Statuses</option>
                <option value="SUCCESS">SUCCESS</option>
                <option value="FAILED">FAILED</option>
                <option value="BLOCKED">BLOCKED</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[520px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#0B1120] border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Timestamp</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">User / Code</th>
                  <th className="px-4 py-3 font-medium">Identifier</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">IP / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {securityData.loginHistory.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No login events match the selected filter.
                    </td>
                  </tr>
                ) : (
                  securityData.loginHistory.map((lh) => (
                    <tr key={lh.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-2.5 font-mono text-slate-300 tabular-nums whitespace-nowrap">
                        {formatDateTime(lh.created_at)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-amber-300">{lh.user_role}</td>
                      <td className="px-4 py-2.5 text-white">
                        {lh.user_name || 'Unknown'}{' '}
                        {lh.user_code && <span className="font-mono text-slate-400">({lh.user_code})</span>}
                      </td>
                      <td className="px-4 py-2.5 text-slate-300">{lh.identifier_used || '—'}</td>
                      <td className={`px-4 py-2.5 font-mono font-semibold ${statusColorText(lh.status)}`}>
                        {lh.status}
                      </td>
                      <td className="px-4 py-2.5 text-slate-400 max-w-xs truncate">
                        {lh.failure_reason || lh.ip_address || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Immutable Audit Logs */}
      {sub === 'audit' && (
        <div className={`${CMD_CARD} overflow-hidden`}>
          <div className="p-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#FF8A00]" />
              <span className="text-sm font-semibold text-white">Immutable System Activity Audit Logs</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search action, user, record..."
                className={`${CMD_INPUT} w-56 py-1.5 text-xs`}
              />
              <select
                value={auditRoleFilter}
                onChange={(e) => setAuditRoleFilter(e.target.value)}
                className={`${CMD_INPUT} w-36 py-1.5 text-xs`}
              >
                <option value="">All Roles</option>
                <option value="ADMIN">ADMIN</option>
                <option value="STAFF">STAFF</option>
                <option value="MEMBER">MEMBER</option>
                <option value="SYSTEM">SYSTEM</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[520px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#0B1120] border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Timestamp</th>
                  <th className="px-4 py-3 font-medium">Actor</th>
                  <th className="px-4 py-3 font-medium">Action Performed</th>
                  <th className="px-4 py-3 font-medium">Updated Value</th>
                  <th className="px-4 py-3 font-medium">Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {activityLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      No audit logs matched your search.
                    </td>
                  </tr>
                ) : (
                  activityLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-2.5 font-mono text-slate-400 tabular-nums whitespace-nowrap">
                        {formatDateTime(log.created_at)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="font-semibold text-white">{log.user_name}</span>{' '}
                        <span className="font-mono text-amber-300">({log.user_role})</span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-200">{log.action_performed}</td>
                      <td className="px-4 py-2.5 text-slate-400 max-w-sm truncate" title={log.updated_value}>
                        {log.updated_value || log.previous_value || '—'}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {log.related_record_id || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Manager / Super Admin Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateAdmin}
            className="bg-[#0F172A] border border-white/15 rounded-xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <h3 className="text-base font-bold text-white">Create Manager or Super Admin Account</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className={CMD_LABEL}>Full Name *</label>
                <input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Email *</label>
                <input type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Mobile</label>
                <input type="text" value={newMobile} onChange={(e) => setNewMobile(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Access Tier</label>
                <select value={newTier} onChange={(e) => setNewTier(e.target.value as AdminTier)} className={CMD_INPUT}>
                  <option value="MANAGER">MANAGER (Granular Module RBAC)</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN (Full A-to-Z Access)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={CMD_LABEL}>Initial Password (min 8 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={CMD_INPUT}
                />
              </div>
            </div>

            {newTier === 'MANAGER' && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-300">Assign Allowed Command Modules</div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {ADMIN_PERMISSION_MODULES.map((mod) => (
                    <label
                      key={mod.key}
                      className={`${CMD_SUBCARD} p-2.5 flex items-start gap-2.5 cursor-pointer text-xs`}
                    >
                      <input
                        type="checkbox"
                        checked={newPermissions.includes(mod.key)}
                        onChange={() => toggleModule(newPermissions, setNewPermissions, mod.key)}
                        className="mt-0.5 accent-[#FF8A00]"
                      />
                      <div>
                        <div className="font-semibold text-white">{mod.label}</div>
                        <div className="text-[11px] text-slate-400">{mod.description}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.08]">
              <button type="button" onClick={() => setShowCreate(false)} className={CMD_BTN_SECONDARY}>
                Cancel
              </button>
              <button type="submit" disabled={busy} className={CMD_BTN_PRIMARY}>
                Create Account
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Admin / Manager Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={submitEditAdmin}
            className="bg-[#0F172A] border border-white/15 rounded-xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div>
                <div className="font-mono text-xs text-amber-300">{editing.admin_code}</div>
                <h3 className="text-base font-bold text-white">Configure Access: {editing.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className={CMD_LABEL}>Name</label>
                <input type="text" required value={editName} onChange={(e) => setEditName(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Mobile</label>
                <input type="text" value={editMobile} onChange={(e) => setEditMobile(e.target.value)} className={CMD_INPUT} />
              </div>
              <div>
                <label className={CMD_LABEL}>Access Tier</label>
                <select value={editTier} onChange={(e) => setEditTier(e.target.value as AdminTier)} className={CMD_INPUT}>
                  <option value="MANAGER">MANAGER</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                </select>
              </div>
              <div>
                <label className={CMD_LABEL}>Reset Password (optional)</label>
                <input
                  type="password"
                  minLength={8}
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Leave blank to keep existing"
                  className={CMD_INPUT}
                />
              </div>
            </div>

            <label className={`${CMD_SUBCARD} p-3 flex items-center justify-between cursor-pointer text-xs`}>
              <span className="font-medium text-white">Account Active Status</span>
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
                className="w-4 h-4 accent-[#FF8A00]"
              />
            </label>

            {editTier === 'MANAGER' && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-300">Module Permissions</div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {ADMIN_PERMISSION_MODULES.map((mod) => (
                    <label
                      key={mod.key}
                      className={`${CMD_SUBCARD} p-2.5 flex items-start gap-2.5 cursor-pointer text-xs`}
                    >
                      <input
                        type="checkbox"
                        checked={editPermissions.includes(mod.key)}
                        onChange={() => toggleModule(editPermissions, setEditPermissions, mod.key)}
                        className="mt-0.5 accent-[#FF8A00]"
                      />
                      <div>
                        <div className="font-semibold text-white">{mod.label}</div>
                        <div className="text-[11px] text-slate-400">{mod.description}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.08]">
              <button type="button" onClick={() => setEditing(null)} className={CMD_BTN_SECONDARY}>
                Cancel
              </button>
              <button type="submit" disabled={busy} className={editActive ? CMD_BTN_PRIMARY : CMD_BTN_DANGER}>
                Save Access Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
