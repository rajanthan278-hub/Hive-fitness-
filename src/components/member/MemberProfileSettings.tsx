import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Check, Lock, LogOut, ShieldCheck, Trash2 } from 'lucide-react';
import { formatDateTime } from '../../lib/api';
import {
  MEDICAL_QUESTIONS,
  MEMBER_DECLARATION_TEXT,
  MEMBERSHIP_RULES,
  type MedicalAnswer,
} from '../../types/gym';
import { getInitials } from './MemberHeaderAndDrawer';

interface MemberProfileProps {
  member: {
    client_id: string | null;
    member_code: string;
    full_name: string;
    dob: string;
    gender: string;
    mobile: string;
    email: string;
    address: string;
    profile_photo: string;
    created_at: string;
  };
  medicalDetails: {
    height_cm: number;
    starting_weight_kg: number;
    current_weight_kg: number;
  } | null;
  currentMembership: {
    plan_name: string;
    start_date: string;
    expiry_date: string;
    status: string;
  } | null;
  busy: boolean;
  onSaveProfile: (payload: { mobile: string; address: string; profilePhoto?: string }) => Promise<boolean>;
  onOpenMedical: () => void;
}

async function compressPhotoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        const maxSide = 256;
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
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function MemberProfilePage({
  member,
  medicalDetails,
  currentMembership,
  busy,
  onSaveProfile,
  onOpenMedical,
}: MemberProfileProps) {
  const [mobile, setMobile] = useState(member.mobile);
  const [address, setAddress] = useState(member.address);
  const [photo, setPhoto] = useState(member.profile_photo || '');
  const [photoErr, setPhotoErr] = useState('');

  const clientId = member.client_id || 'Pending Payment Verification';

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setPhotoErr('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setPhotoErr('Please choose a PNG, JPEG, or WebP photo.');
      return;
    }
    try {
      const dataUrl = await compressPhotoToDataUrl(file);
      setPhoto(dataUrl);
    } catch (err) {
      setPhotoErr(err instanceof Error ? err.message : 'Failed to process photo');
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onSaveProfile({ mobile, address, profilePhoto: photo });
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {photo ? (
              <img src={photo} alt={member.full_name} className="w-16 h-16 rounded-full object-cover border-2 border-[#FF8A00]" />
            ) : (
              <div className="w-16 h-16 rounded-full bg-[#FF8A00] text-[#0B0D10] font-bold text-xl flex items-center justify-center shrink-0">
                {getInitials(member.full_name)}
              </div>
            )}
            <div>
              <h2 className="text-xl font-bold text-white">{member.full_name}</h2>
              <div className="text-xs font-mono text-[#FF8A00] font-semibold mt-0.5 tabular-nums">
                Member ID: {clientId}
              </div>
              <div className="text-xs text-[#A1A8B3] mt-0.5">
                {member.email} · Joined {member.created_at.slice(0, 10)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="min-h-[44px] px-3.5 rounded-xl bg-[#202630] border border-white/[0.1] text-xs font-semibold text-white hover:bg-black/40 inline-flex items-center gap-1.5 cursor-pointer">
              <Camera className="w-4 h-4 text-[#FF8A00]" />
              <span>Upload Photo</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFileChange} className="hidden" />
            </label>
            {photo && (
              <button
                type="button"
                onClick={() => setPhoto('')}
                aria-label="Remove profile photo"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#202630] border border-white/[0.1] text-[#EF4444] flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {photoErr && <div className="text-xs text-[#EF4444]">{photoErr}</div>}

        {/* Read-only System & Membership Facts */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/[0.08]">
          <div className="p-3 rounded-xl bg-[#202630]">
            <div className="text-[11px] text-[#A1A8B3] flex items-center gap-1">
              <Lock className="w-3 h-3" /> Member ID
            </div>
            <div className="font-mono text-sm font-bold text-[#FF8A00] mt-1 tabular-nums">{clientId}</div>
          </div>
          <div className="p-3 rounded-xl bg-[#202630]">
            <div className="text-[11px] text-[#A1A8B3]">Starting Weight</div>
            <div className="font-mono text-sm font-bold text-white mt-1 tabular-nums">
              {medicalDetails ? `${medicalDetails.starting_weight_kg.toFixed(3)} kg` : '—'}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#202630]">
            <div className="text-[11px] text-[#A1A8B3]">Height</div>
            <div className="font-mono text-sm font-bold text-white mt-1 tabular-nums">
              {medicalDetails ? `${medicalDetails.height_cm} cm` : '—'}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#202630]">
            <div className="text-[11px] text-[#A1A8B3]">Package Expiry</div>
            <div className="font-mono text-sm font-bold text-white mt-1 tabular-nums">
              {currentMembership?.expiry_date || '—'}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2 border-t border-white/[0.08]">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#A1A8B3]">
            Editable Contact Details
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#A1A8B3] mb-1.5">Mobile Number</label>
              <input
                type="tel"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D10] border border-white/[0.12] text-sm text-white focus:outline-none focus:border-[#FF8A00]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#A1A8B3] mb-1.5">Date of Birth &amp; Gender (Locked)</label>
              <div className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#202630]/60 border border-white/[0.06] text-sm font-mono text-[#A1A8B3] tabular-nums">
                {member.dob} · {member.gender}
              </div>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#A1A8B3] mb-1.5">Residential Address</label>
            <textarea
              rows={2}
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0D10] border border-white/[0.12] text-sm text-white focus:outline-none focus:border-[#FF8A00]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-5 rounded-xl bg-[#FF8A00] hover:bg-[#FF9E2C] disabled:opacity-50 text-[#0B0D10] text-xs font-bold cursor-pointer"
            >
              {busy ? 'Saving...' : 'Save Profile Changes'}
            </button>
            <button
              type="button"
              onClick={onOpenMedical}
              className="min-h-[44px] px-4 rounded-xl bg-[#202630] border border-white/[0.1] text-xs font-semibold text-white hover:bg-black/40 cursor-pointer"
            >
              Medical Screening &amp; Rules
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function MemberSettingsPage({
  clientId,
  email,
  accountStatus,
  preferences,
  busy,
  onSavePreferences,
  onLogout,
}: {
  clientId: string | null;
  email: string;
  accountStatus: string;
  preferences: Record<string, boolean>;
  busy: boolean;
  onSavePreferences: (next: Record<string, boolean>) => Promise<void>;
  onLogout: () => void;
}) {
  const prefItems: Array<{ key: string; title: string; desc: string }> = [
    { key: 'morningWeightReminder', title: 'Morning Weight Reminders', desc: 'Alert during morning weigh-in window' },
    { key: 'eveningWeightReminder', title: 'Evening Weight Reminders', desc: 'Alert during evening weigh-in window' },
    { key: 'pushReminders', title: 'Membership & Expiry Alerts', desc: 'Receive renewal countdown notices' },
    { key: 'emailAlerts', title: 'Payment & Receipt Alerts', desc: 'Updates when receipts or verifications complete' },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-5 space-y-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#FF8A00]">Account &amp; Preferences</div>
          <h2 className="text-xl font-bold text-white mt-0.5">Settings</h2>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-[#202630]">
            <div className="text-[#A1A8B3]">Member ID</div>
            <div className="font-mono font-bold text-[#FF8A00] mt-1 tabular-nums">{clientId || 'Pending Payment Verification'}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#202630]">
            <div className="text-[#A1A8B3]">Registered Email</div>
            <div className="font-semibold text-white mt-1 truncate">{email}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#202630]">
            <div className="text-[#A1A8B3]">Account Status</div>
            <div className="font-mono font-bold text-[#22C55E] mt-1">{accountStatus}</div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-5 space-y-3">
        <h3 className="text-base font-bold text-white">Notification Preferences</h3>
        <div className="divide-y divide-white/[0.06]">
          {prefItems.map((item) => {
            const on = Boolean(preferences[item.key]);
            return (
              <div key={item.key} className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-white">{item.title}</div>
                  <div className="text-xs text-[#A1A8B3]">{item.desc}</div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  role="switch"
                  aria-checked={on}
                  onClick={() => onSavePreferences({ ...preferences, [item.key]: !on })}
                  className={`min-h-[36px] w-14 rounded-full p-1 transition-colors cursor-pointer shrink-0 flex items-center ${
                    on ? 'bg-[#FF8A00] justify-end' : 'bg-[#202630] border border-white/[0.12] justify-start'
                  }`}
                >
                  <span className={`w-6 h-6 rounded-full ${on ? 'bg-[#0B0D10]' : 'bg-[#A1A8B3]'}`} />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <ShieldCheck className="w-4 h-4 text-[#FF8A00]" />
          Data Privacy &amp; Immutability
        </div>
        <p className="text-xs text-[#A1A8B3] leading-relaxed">
          Your medical screening, contact information, payment receipts, and gym reviews are strictly restricted to you and authorized Gym Administrators. Daily weight records are append-only and never edited or deleted by Staff or Admin.
        </p>
      </div>

      <button
        type="button"
        onClick={onLogout}
        className="w-full min-h-[48px] px-4 rounded-2xl bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#EF4444] text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#EF4444]/25 cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
        Log Out of HIVE FITNESS
      </button>
    </div>
  );
}

export function MemberMedicalPage({
  answers,
  heightCm,
  startingWeightKg,
  termsAcceptance,
  busy,
  onSaveMedical,
}: {
  answers: Record<string, { answer: MedicalAnswer; details: string }>;
  heightCm: number;
  startingWeightKg: number;
  termsAcceptance: { accepted_at: string; terms_version: string } | null;
  busy: boolean;
  onSaveMedical: (nextAnswers: Record<string, { answer: MedicalAnswer; details: string }>, nextHeight: number) => Promise<void>;
}) {
  const [localAnswers, setLocalAnswers] = useState(answers);
  const [localHeight, setLocalHeight] = useState(String(heightCm || '170'));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onSaveMedical(localAnswers, Number(localHeight));
  }

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-5 space-y-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#FF8A00]">Health Screening</div>
          <h2 className="text-xl font-bold text-white mt-0.5">Medical Questionnaire</h2>
          <p className="text-xs text-[#A1A8B3] mt-1">
            Private to you and authorized Admin. Starting Weight ({startingWeightKg.toFixed(3)} kg) remains permanently locked.
          </p>
        </div>

        <div className="max-w-xs">
          <label className="block text-xs font-semibold text-[#A1A8B3] mb-1.5">Height (cm)</label>
          <input
            type="number"
            step="0.1"
            min={80}
            max={260}
            required
            value={localHeight}
            onChange={(e) => setLocalHeight(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D10] border border-white/[0.12] font-mono text-sm text-white focus:outline-none focus:border-[#FF8A00]"
          />
        </div>

        <div className="space-y-3">
          {MEDICAL_QUESTIONS.map((q) => {
            const cur = localAnswers[q.key] || { answer: 'NO' as MedicalAnswer, details: '' };
            const opts: MedicalAnswer[] = q.allowNA ? ['YES', 'NO', 'NA'] : ['YES', 'NO'];
            return (
              <div key={q.key} className="p-4 rounded-xl bg-[#202630] border border-white/[0.06] space-y-2.5">
                <div className="text-sm font-medium text-white">
                  <span className="font-mono text-[#FF8A00] mr-1.5">{q.number}.</span>
                  {q.question}
                </div>
                <div className="flex flex-wrap gap-2">
                  {opts.map((opt) => {
                    const active = cur.answer === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setLocalAnswers((prev) => ({
                            ...prev,
                            [q.key]: { answer: opt, details: prev[q.key]?.details || '' },
                          }))
                        }
                        className={`min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                          active ? 'bg-[#FF8A00] text-[#0B0D10]' : 'bg-[#0B0D10] text-[#A1A8B3] border border-white/[0.1]'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" />}
                        {opt === 'NA' ? 'Not Applicable' : opt}
                      </button>
                    );
                  })}
                </div>
                {cur.answer === 'YES' && (
                  <textarea
                    rows={2}
                    required
                    value={cur.details}
                    onChange={(e) =>
                      setLocalAnswers((prev) => ({
                        ...prev,
                        [q.key]: { answer: cur.answer, details: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0B0D10] border border-[#FF8A00]/40 text-xs text-white"
                  />
                )}
              </div>
            );
          })}
        </div>

        <button
          type="submit"
          disabled={busy}
          className="min-h-[48px] px-6 rounded-xl bg-[#FF8A00] hover:bg-[#FF9E2C] text-[#0B0D10] text-sm font-bold cursor-pointer"
        >
          {busy ? 'Saving...' : 'Update Medical Information'}
        </button>
      </form>

      <div className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-white">Accepted Membership Rules</h3>
          {termsAcceptance && (
            <span className="font-mono text-xs text-[#22C55E]">
              Accepted {formatDateTime(termsAcceptance.accepted_at)}
            </span>
          )}
        </div>
        <ol className="space-y-1.5 text-xs text-[#A1A8B3]">
          {MEMBERSHIP_RULES.map((r, i) => (
            <li key={i}>
              <span className="font-mono text-[#FF8A00] mr-1.5">{i + 1}.</span>
              {r}
            </li>
          ))}
        </ol>
        <div className="p-3.5 rounded-xl bg-[#202630] text-xs text-white/90 leading-relaxed">
          {MEMBER_DECLARATION_TEXT}
        </div>
      </div>
    </div>
  );
}
