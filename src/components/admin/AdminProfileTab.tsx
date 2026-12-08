import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, KeyRound, ShieldCheck, Trash2, User } from 'lucide-react';
import { apiFetch, formatDateTime } from '../../lib/api';
import { ADMIN_PERMISSION_MODULES, type AdminTier } from '../../types/gym';
import {
  CMD_BTN_DANGER,
  CMD_BTN_PRIMARY,
  CMD_BTN_SECONDARY,
  CMD_CARD,
  CMD_INPUT,
  CMD_LABEL,
  CMD_SUBCARD,
  statusColorText,
  type LoginHistoryRow,
} from './adminTypes';

export interface AdminProfilePayload {
  profile: {
    id: number;
    admin_code: string;
    name: string;
    email: string;
    role_tier: AdminTier;
    mobile: string;
    profile_photo: string;
    permissions: string[];
    is_active: number;
    last_login_at: string | null;
    created_at: string;
  };
  loginHistory: LoginHistoryRow[];
}

interface AdminProfileTabProps {
  data: AdminProfilePayload;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onFeedback: (type: 'ok' | 'err', text: string) => void;
  onRefresh: () => Promise<void>;
  onProfileUpdated?: () => Promise<void>;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        const maxSide = 320;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function AdminProfileTab({
  data,
  busy,
  setBusy,
  onFeedback,
  onRefresh,
  onProfileUpdated,
}: AdminProfileTabProps) {
  const { profile, loginHistory } = data;
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [mobile, setMobile] = useState(profile.mobile || '');
  const [photo, setPhoto] = useState(profile.profile_photo || '');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onFeedback('err', 'Please upload a valid PNG, JPG, or WebP image.');
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file);
      if (compressed.length > 350000) {
        onFeedback('err', 'Image is too large even after compression. Choose a smaller photo.');
        return;
      }
      setPhoto(compressed);
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to process image');
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/admin/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          mobile: mobile.trim(),
          profilePhoto: photo,
        }),
      });
      onFeedback('ok', 'Admin profile details updated.');
      await onRefresh();
      if (onProfileUpdated) await onProfileUpdated();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      onFeedback('err', 'New password and confirmation do not match.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/admin/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onFeedback('ok', 'Admin account password updated successfully.');
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Password change failed');
    } finally {
      setBusy(false);
    }
  }

  const initials = (profile.name || 'AD')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Profile Identity & Details */}
        <form onSubmit={handleSaveProfile} className={`lg:col-span-7 ${CMD_CARD} p-6 space-y-5`}>
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
            <div className="flex items-center gap-4">
              {photo ? (
                <img
                  src={photo}
                  alt={profile.name}
                  className="w-16 h-16 rounded-xl object-cover border border-[#FF8A00]/40"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-[#FF8A00]/15 border border-[#FF8A00]/30 flex items-center justify-center font-display text-xl font-bold text-[#FF8A00]">
                  {initials}
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-amber-300">{profile.admin_code}</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-xs font-semibold text-emerald-400">
                    {profile.role_tier === 'SUPER_ADMIN' ? 'Super Admin' : 'Operations Manager'}
                  </span>
                </div>
                <h3 className="text-base font-bold text-white mt-0.5">{profile.name}</h3>
                <p className="text-xs text-slate-400">
                  Last login: {profile.last_login_at ? formatDateTime(profile.last_login_at) : 'Current session'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className={`${CMD_BTN_SECONDARY} inline-flex items-center gap-1.5 cursor-pointer`}>
                <Camera className="w-3.5 h-3.5 text-[#FF8A00]" />
                <span>Upload Photo</span>
                <input type="file" accept="image/*" onChange={handlePhotoChange} className="sr-only" />
              </label>
              {photo && (
                <button
                  type="button"
                  onClick={() => setPhoto('')}
                  className={CMD_BTN_DANGER}
                  title="Remove profile photo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={CMD_LABEL}>Full Name</label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={CMD_INPUT}
              />
            </div>
            <div>
              <label className={CMD_LABEL}>Admin Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={CMD_INPUT}
              />
            </div>
            <div>
              <label className={CMD_LABEL}>Mobile Number</label>
              <input
                type="text"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+91 9876543210"
                className={CMD_INPUT}
              />
            </div>
            <div>
              <label className={CMD_LABEL}>Access Tier</label>
              <div className={`${CMD_SUBCARD} px-3 py-2 text-sm text-amber-300 font-semibold flex items-center gap-2`}>
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{profile.role_tier === 'SUPER_ADMIN' ? 'SUPER_ADMIN (Full A-to-Z Control)' : 'MANAGER (Scoped RBAC)'}</span>
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-300 mb-2">Granted Command Modules</div>
            <div className="flex flex-wrap gap-1.5">
              {ADMIN_PERMISSION_MODULES.filter(
                (m) => profile.role_tier === 'SUPER_ADMIN' || profile.permissions.includes(m.key)
              ).map((m) => (
                <span
                  key={m.key}
                  className="px-2 py-1 rounded bg-[#070B14] border border-white/[0.08] text-[11px] text-slate-300"
                >
                  {m.label}
                </span>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-white/[0.06]">
            <button type="submit" disabled={busy} className={CMD_BTN_PRIMARY}>
              <span className="inline-flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" />
                Save Profile Changes
              </span>
            </button>
          </div>
        </form>

        {/* Change Password */}
        <form onSubmit={handleChangePassword} className={`lg:col-span-5 ${CMD_CARD} p-6 space-y-4 flex flex-col justify-between`}>
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-white/[0.08]">
              <KeyRound className="w-4 h-4 text-[#FF8A00]" />
              <div>
                <h3 className="text-sm font-semibold text-white">Change Account Password</h3>
                <p className="text-xs text-slate-400">Requires verification of your current password</p>
              </div>
            </div>

            <div>
              <label className={CMD_LABEL}>Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className={CMD_INPUT}
              />
            </div>

            <div>
              <label className={CMD_LABEL}>New Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className={CMD_INPUT}
              />
            </div>

            <div>
              <label className={CMD_LABEL}>Confirm New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat new password"
                className={CMD_INPUT}
              />
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.06] flex justify-end">
            <button type="submit" disabled={busy} className={CMD_BTN_PRIMARY}>
              Update Password
            </button>
          </div>
        </form>
      </div>

      {/* Personal Login History */}
      <div className={`${CMD_CARD} overflow-hidden`}>
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">Personal Admin Login History</h3>
            <p className="text-xs text-slate-400">Recent authentication attempts for {profile.admin_code}</p>
          </div>
          <span className="font-mono text-xs text-slate-400 tabular-nums">{loginHistory.length} events</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#0B1120] border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Identifier</th>
                <th className="px-4 py-3 font-medium">IP Address</th>
                <th className="px-4 py-3 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {loginHistory.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    No login history recorded yet.
                  </td>
                </tr>
              ) : (
                loginHistory.map((lh) => (
                  <tr key={lh.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-2.5 font-mono text-slate-300 tabular-nums whitespace-nowrap">
                      {formatDateTime(lh.created_at)}
                    </td>
                    <td className={`px-4 py-2.5 font-mono font-semibold ${statusColorText(lh.status)}`}>
                      {lh.status}
                    </td>
                    <td className="px-4 py-2.5 text-slate-300">{lh.identifier_used || '—'}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-400">{lh.ip_address || '—'}</td>
                    <td className="px-4 py-2.5 text-slate-400 truncate max-w-[260px]">
                      {lh.failure_reason || lh.user_agent || 'Authenticated'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
