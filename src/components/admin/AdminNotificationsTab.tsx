import { useState, type FormEvent } from 'react';
import { BellRing, Send } from 'lucide-react';
import { apiFetch, formatDateTime } from '../../lib/api';
import { CMD_BTN_GOLD, CMD_BTN_PRIMARY, CMD_CARD, CMD_INPUT, CMD_LABEL } from './adminTypes';

export interface AdminNotificationsPayload {
  notifications: Array<{
    id: number;
    title: string;
    message: string;
    category?: string;
    target_audience: string;
    recipient_label: string;
    delivery_status: string;
    read_count: number;
    created_at: string;
  }>;
  members: Array<{ id: number; code: string; name: string }>;
  staff: Array<{ id: number; code: string; name: string }>;
}

interface AdminNotificationsTabProps {
  data: AdminNotificationsPayload;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onFeedback: (type: 'ok' | 'err', text: string) => void;
  onRefresh: () => Promise<void>;
}

export function AdminNotificationsTab({
  data,
  busy,
  setBusy,
  onFeedback,
  onRefresh,
}: AdminNotificationsTabProps) {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState('GENERAL');
  const [audience, setAudience] = useState<'MEMBERS' | 'STAFF' | 'EVERYONE' | 'INDIVIDUAL'>('MEMBERS');
  const [recRole, setRecRole] = useState<'MEMBER' | 'STAFF'>('MEMBER');
  const [recId, setRecId] = useState('');

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/admin/notifications', {
        method: 'POST',
        body: JSON.stringify({
          title,
          message,
          category,
          targetAudience: audience,
          recipientRole: audience === 'INDIVIDUAL' ? recRole : undefined,
          recipientId: audience === 'INDIVIDUAL' ? Number(recId) : undefined,
        }),
      });
      onFeedback('ok', 'Notification dispatched and logged.');
      setTitle('');
      setMessage('');
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to send notification');
    } finally {
      setBusy(false);
    }
  }

  async function triggerExpiryReminders() {
    setBusy(true);
    try {
      const res = await apiFetch<{ sentCount: number; evaluatedCount?: number }>(
        '/api/admin/notifications/expiry-reminders',
        { method: 'POST' }
      );
      onFeedback(
        'ok',
        res.sentCount > 0
          ? `Sent ${res.sentCount} membership expiry reminder(s).`
          : 'No un-notified expiring or expired memberships require reminders today.'
      );
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to send expiry reminders');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid lg:grid-cols-12 gap-5">
      {/* Compose + Expiry Reminders */}
      <div className="lg:col-span-5 space-y-5">
        <div className={`${CMD_CARD} p-5 space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Membership Expiry Reminders</h3>
              <p className="text-xs text-slate-400">
                Notify all active expiring and expired members inside their portal.
              </p>
            </div>
            <button type="button" disabled={busy} onClick={triggerExpiryReminders} className={CMD_BTN_GOLD}>
              <span className="inline-flex items-center gap-1.5">
                <BellRing className="w-3.5 h-3.5" /> Send Reminders
              </span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSend} className={`${CMD_CARD} p-5 space-y-4`}>
          <h3 className="text-sm font-semibold text-white">Broadcast / Direct Notification</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className={CMD_LABEL}>Audience *</label>
              <select value={audience} onChange={(e) => setAudience(e.target.value as typeof audience)} className={CMD_INPUT}>
                <option value="MEMBERS">All Members</option>
                <option value="STAFF">All Staff</option>
                <option value="EVERYONE">Everyone (Members + Staff)</option>
                <option value="INDIVIDUAL">Individual Recipient</option>
              </select>
            </div>
            <div>
              <label className={CMD_LABEL}>Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={CMD_INPUT}>
                <option value="GENERAL">General Announcement</option>
                <option value="MEMBERSHIP">Membership</option>
                <option value="PAYMENTS">Payments</option>
                <option value="ATTENDANCE">Attendance</option>
                <option value="MORNING_WEIGHT">Morning Weight</option>
                <option value="EVENING_WEIGHT">Evening Weight</option>
              </select>
            </div>
          </div>

          {audience === 'INDIVIDUAL' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={CMD_LABEL}>Recipient Role</label>
                <select
                  value={recRole}
                  onChange={(e) => {
                    setRecRole(e.target.value as 'MEMBER' | 'STAFF');
                    setRecId('');
                  }}
                  className={CMD_INPUT}
                >
                  <option value="MEMBER">Member</option>
                  <option value="STAFF">Staff</option>
                </select>
              </div>
              <div>
                <label className={CMD_LABEL}>Recipient *</label>
                <select required value={recId} onChange={(e) => setRecId(e.target.value)} className={CMD_INPUT}>
                  <option value="">Choose...</option>
                  {(recRole === 'MEMBER' ? data.members : data.staff).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className={CMD_LABEL}>Title *</label>
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className={CMD_INPUT} />
          </div>
          <div>
            <label className={CMD_LABEL}>Message *</label>
            <textarea rows={3} required value={message} onChange={(e) => setMessage(e.target.value)} className={CMD_INPUT} />
          </div>
          <button type="submit" disabled={busy} className={`${CMD_BTN_PRIMARY} w-full flex items-center justify-center gap-2`}>
            <Send className="w-3.5 h-3.5" /> Dispatch Notification
          </button>
        </form>
      </div>

      {/* Sent Ledger */}
      <div className={`lg:col-span-7 ${CMD_CARD} overflow-hidden`}>
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Notification Delivery Log</h3>
          <span className="text-xs font-mono text-slate-400">{data.notifications.length} sent</span>
        </div>
        <div className="divide-y divide-white/[0.06] max-h-[560px] overflow-y-auto">
          {data.notifications.length === 0 ? (
            <div className="p-6 text-xs text-slate-400">No notifications dispatched yet.</div>
          ) : (
            data.notifications.map((n) => (
              <div key={n.id} className="p-4 space-y-1 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-white">{n.title}</div>
                  <div className="font-mono text-[11px] text-amber-300">
                    {n.category || 'GENERAL'} · {n.read_count} read
                  </div>
                </div>
                <p className="text-slate-300">{n.message}</p>
                <div className="flex flex-wrap justify-between text-[11px] text-slate-500 pt-1">
                  <span>To: {n.recipient_label}</span>
                  <span className="font-mono">{formatDateTime(n.created_at)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
