import { useEffect, useState, type FormEvent } from 'react';
import { Building2, Clock, CreditCard, FileText, Globe, HelpCircle, Plus, Save, Scale, Shield, Trash2 } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { PaymentMethodConfig } from '../../types/gym';
import {
  CMD_BTN_DANGER,
  CMD_BTN_PRIMARY,
  CMD_BTN_SECONDARY,
  CMD_CARD,
  CMD_INPUT,
  CMD_LABEL,
  CMD_SUBCARD,
  type SensitiveConfirmState,
} from './adminTypes';

export interface AdminSettingsPayload {
  settings: Record<string, string>;
  paymentMethods: PaymentMethodConfig[];
}

interface AdminSettingsTabProps {
  data: AdminSettingsPayload;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onFeedback: (type: 'ok' | 'err', text: string) => void;
  onRefresh: () => Promise<void>;
  onGlobalSettingsUpdated?: () => Promise<void>;
  requestConfirm: (state: SensitiveConfirmState) => void;
}

const SETTING_FIELDS = [
  'gym_name',
  'gym_tagline',
  'gym_slogan',
  'gym_phone',
  'gym_whatsapp',
  'gym_instagram',
  'gym_email',
  'gym_address',
  'site_show_about',
  'site_show_programs',
  'site_show_health_wellness',
  'site_show_why_choose',
  'site_show_faqs',
  'site_show_contact',
  'site_show_policies',
  'site_show_trainers',
  'site_show_reviews',
  'site_hero_heading',
  'site_hero_body',
  'site_about_title',
  'site_about_body',
  'site_faqs_json',
  'gym_open_time',
  'gym_close_time',
  'gym_timezone_offset_minutes',
  'renewal_reminder_days',
  'auto_activate_verified_payment',
  'expiry_reminder_enabled',
  'auto_review_publish',
  'morning_in_weight_start',
  'morning_in_weight_end',
  'morning_out_weight_start',
  'morning_out_weight_end',
  'evening_in_weight_start',
  'evening_in_weight_end',
  'evening_out_weight_start',
  'evening_out_weight_end',
  'terms_and_conditions_text',
  'privacy_policy_text',
] as const;

interface FaqItem {
  q: string;
  a: string;
}

export function AdminSettingsTab({
  data,
  busy,
  setBusy,
  onFeedback,
  onRefresh,
  onGlobalSettingsUpdated,
  requestConfirm,
}: AdminSettingsTabProps) {
  const [form, setForm] = useState<Record<string, string>>({});
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [newMethodName, setNewMethodName] = useState('');
  const [newMethodInstructions, setNewMethodInstructions] = useState('');
  const [newMethodVerify, setNewMethodVerify] = useState(true);

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const k of SETTING_FIELDS) {
      next[k] = data.settings[k] ?? '';
    }
    setForm(next);
    try {
      const parsed = JSON.parse(data.settings.site_faqs_json || '[]');
      setFaqs(
        Array.isArray(parsed)
          ? parsed.filter((x) => x && typeof x.q === 'string' && typeof x.a === 'string')
          : []
      );
    } catch {
      setFaqs([]);
    }
  }, [data.settings]);

  const setVal = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  function updateFaq(idx: number, field: 'q' | 'a', val: string) {
    setFaqs((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item)));
  }

  function addFaqRow() {
    setFaqs((prev) => [...prev, { q: '', a: '' }]);
  }

  function removeFaqRow(idx: number) {
    setFaqs((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    const cleanedFaqs = faqs
      .map((f) => ({ q: f.q.trim(), a: f.a.trim() }))
      .filter((f) => f.q.length > 0 && f.a.length > 0);
    const payload = {
      ...form,
      site_faqs_json: JSON.stringify(cleanedFaqs),
    };

    requestConfirm({
      title: 'Apply Global Gym & Website Settings',
      message:
        'Updating brand details, public website visibility, gym hours, weight entry windows, or legal policies will take effect immediately across the public website and Member/Staff portals.',
      confirmLabel: 'Save Global Settings',
      tone: 'warning',
      onConfirm: async () => {
        setBusy(true);
        try {
          await apiFetch('/api/admin/settings', {
            method: 'PATCH',
            body: JSON.stringify(payload),
          });
          onFeedback('ok', 'Global gym settings, website sections, and policies saved.');
          await onRefresh();
          if (onGlobalSettingsUpdated) await onGlobalSettingsUpdated();
        } catch (err) {
          onFeedback('err', err instanceof Error ? err.message : 'Failed to save settings');
        } finally {
          setBusy(false);
        }
      },
    });
  }

  async function togglePaymentMethod(
    pm: PaymentMethodConfig,
    patch: Partial<{ isActive: boolean; requiresVerification: boolean }>
  ) {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/payment-methods/${pm.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onFeedback('ok', `Updated payment method "${pm.name}".`);
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to update payment method');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddPaymentMethod(e: FormEvent) {
    e.preventDefault();
    if (newMethodName.trim().length < 2) return;
    setBusy(true);
    try {
      await apiFetch('/api/admin/payment-methods', {
        method: 'POST',
        body: JSON.stringify({
          name: newMethodName.trim(),
          instructions: newMethodInstructions.trim(),
          requiresVerification: newMethodVerify,
        }),
      });
      setNewMethodName('');
      setNewMethodInstructions('');
      onFeedback('ok', 'Payment method added.');
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to add payment method');
    } finally {
      setBusy(false);
    }
  }

  const websiteToggles = [
    { key: 'site_show_about', label: 'About HIVE FITNESS', desc: 'Show The HIVE Movement section' },
    { key: 'site_show_programs', label: 'Transformation Programs', desc: 'Show 01–06 goal-based programs' },
    { key: 'site_show_health_wellness', label: 'Health & Wellness Support', desc: 'Show lifestyle management guide' },
    { key: 'site_show_why_choose', label: 'Why Choose & Community', desc: 'Show community benefits & pillars' },
    { key: 'site_show_faqs', label: 'FAQs Section', desc: 'Show expandable club FAQs' },
    { key: 'site_show_contact', label: 'Contact & Opening Hours', desc: 'Show phone, WhatsApp, Instagram & email' },
    { key: 'site_show_policies', label: 'Terms & Privacy Links', desc: 'Show Terms & Privacy footer modals' },
    {
      key: 'site_show_trainers',
      label: 'Public Trainer Directory',
      desc: 'Off until verified trainer staff exist',
    },
    {
      key: 'site_show_reviews',
      label: 'Public Client Reviews',
      desc: 'Off until genuine member reviews are published',
    },
  ];

  return (
    <div className="space-y-6">
      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Branding & Official Contact Channels */}
        <div className={`${CMD_CARD} p-6 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
            <div className="flex items-center gap-2.5">
              <Building2 className="w-4 h-4 text-[#FF8A00]" />
              <div>
                <h3 className="text-sm font-semibold text-white">Gym Brand Identity &amp; Contact Channels</h3>
                <p className="text-xs text-slate-400">Synced live to the public website, login portal, and receipts</p>
              </div>
            </div>
            <button type="submit" disabled={busy} className={CMD_BTN_PRIMARY}>
              <span className="inline-flex items-center gap-1.5">
                <Save className="w-3.5 h-3.5" /> Save All Settings
              </span>
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={CMD_LABEL}>Gym Brand Name</label>
              <input
                type="text"
                value={form.gym_name || ''}
                onChange={(e) => setVal('gym_name', e.target.value)}
                placeholder="HIVE FITNESS"
                className={CMD_INPUT}
              />
            </div>
            <div>
              <label className={CMD_LABEL}>Main Tagline</label>
              <input
                type="text"
                value={form.gym_tagline || ''}
                onChange={(e) => setVal('gym_tagline', e.target.value)}
                placeholder="DON'T JUST GET FIT. BECOME UNSTOPPABLE."
                className={CMD_INPUT}
              />
            </div>
            <div>
              <label className={CMD_LABEL}>Brand Slogan</label>
              <input
                type="text"
                value={form.gym_slogan || ''}
                onChange={(e) => setVal('gym_slogan', e.target.value)}
                placeholder="BUILT BY DISCIPLINE. UNITED BY FITNESS."
                className={CMD_INPUT}
              />
            </div>
            <div>
              <label className={CMD_LABEL}>Club Location / Address</label>
              <input
                type="text"
                value={form.gym_address || ''}
                onChange={(e) => setVal('gym_address', e.target.value)}
                placeholder="HIVE FITNESS Training Floor"
                className={CMD_INPUT}
              />
            </div>
            <div>
              <label className={CMD_LABEL}>Phone Number</label>
              <input
                type="text"
                value={form.gym_phone || ''}
                onChange={(e) => setVal('gym_phone', e.target.value)}
                placeholder="9361370780"
                className={CMD_INPUT}
              />
            </div>
            <div>
              <label className={CMD_LABEL}>WhatsApp Number</label>
              <input
                type="text"
                value={form.gym_whatsapp || ''}
                onChange={(e) => setVal('gym_whatsapp', e.target.value)}
                placeholder="9361370780"
                className={CMD_INPUT}
              />
            </div>
            <div>
              <label className={CMD_LABEL}>Instagram Handle</label>
              <input
                type="text"
                value={form.gym_instagram || ''}
                onChange={(e) => setVal('gym_instagram', e.target.value)}
                placeholder="@_hivefit"
                className={CMD_INPUT}
              />
            </div>
            <div>
              <label className={CMD_LABEL}>Contact Email</label>
              <input
                type="email"
                value={form.gym_email || ''}
                onChange={(e) => setVal('gym_email', e.target.value)}
                placeholder="hivefitnesscenter@gmail.com"
                className={CMD_INPUT}
              />
            </div>
          </div>
        </div>

        {/* Public Website Section Visibility & Content */}
        <div className={`${CMD_CARD} p-6 space-y-5`}>
          <div className="flex items-center gap-2.5 pb-3 border-b border-white/[0.08]">
            <Globe className="w-4 h-4 text-[#FF8A00]" />
            <div>
              <h3 className="text-sm font-semibold text-white">Public Website Sections &amp; Verification Controls</h3>
              <p className="text-xs text-slate-400">
                Enable or hide website sections anytime. Trainers and Client Reviews stay hidden until enabled with verified database entries.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {websiteToggles.map((tog) => {
              const checked = (form[tog.key] ?? 'false') === 'true';
              return (
                <label
                  key={tog.key}
                  className={`${CMD_SUBCARD} p-3.5 flex items-start justify-between gap-3 cursor-pointer`}
                >
                  <div>
                    <div className="text-xs font-semibold text-white">{tog.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{tog.desc}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setVal(tog.key, e.target.checked ? 'true' : 'false')}
                    className="mt-0.5 w-4 h-4 accent-[#FF8A00] cursor-pointer"
                  />
                </label>
              );
            })}
          </div>

          <div className="grid lg:grid-cols-2 gap-4 pt-2 border-t border-white/[0.06]">
            <div className="space-y-3">
              <div>
                <label className={CMD_LABEL}>Hero Section Headline</label>
                <input
                  type="text"
                  value={form.site_hero_heading || ''}
                  onChange={(e) => setVal('site_hero_heading', e.target.value)}
                  className={CMD_INPUT}
                />
              </div>
              <div>
                <label className={CMD_LABEL}>Hero Section Description</label>
                <textarea
                  rows={3}
                  value={form.site_hero_body || ''}
                  onChange={(e) => setVal('site_hero_body', e.target.value)}
                  className={CMD_INPUT}
                />
              </div>
            </div>
            <div className="space-y-3">
              <div>
                <label className={CMD_LABEL}>About Section Heading</label>
                <input
                  type="text"
                  value={form.site_about_title || ''}
                  onChange={(e) => setVal('site_about_title', e.target.value)}
                  className={CMD_INPUT}
                />
              </div>
              <div>
                <label className={CMD_LABEL}>About Section Story</label>
                <textarea
                  rows={3}
                  value={form.site_about_body || ''}
                  onChange={(e) => setVal('site_about_body', e.target.value)}
                  className={CMD_INPUT}
                />
              </div>
            </div>
          </div>

          {/* Manageable Public FAQs */}
          <div className="pt-3 border-t border-white/[0.06] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#FF8A00]" />
                <span className="text-xs font-semibold text-white">Public Website FAQs ({faqs.length})</span>
              </div>
              <button type="button" onClick={addFaqRow} className={CMD_BTN_SECONDARY}>
                <span className="inline-flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> Add FAQ
                </span>
              </button>
            </div>
            <div className="space-y-2.5">
              {faqs.map((faq, idx) => (
                <div key={idx} className={`${CMD_SUBCARD} p-3 grid md:grid-cols-12 gap-2.5 items-start`}>
                  <div className="md:col-span-5">
                    <input
                      type="text"
                      value={faq.q}
                      onChange={(e) => updateFaq(idx, 'q', e.target.value)}
                      placeholder="Question..."
                      className={CMD_INPUT}
                    />
                  </div>
                  <div className="md:col-span-6">
                    <input
                      type="text"
                      value={faq.a}
                      onChange={(e) => updateFaq(idx, 'a', e.target.value)}
                      placeholder="Answer..."
                      className={CMD_INPUT}
                    />
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeFaqRow(idx)}
                      className={CMD_BTN_DANGER}
                      title="Delete FAQ"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Operating Hours & Automation Rules */}
        <div className={`${CMD_CARD} p-6 space-y-4`}>
          <div className="flex items-center gap-2.5 pb-3 border-b border-white/[0.08]">
            <Clock className="w-4 h-4 text-[#FF8A00]" />
            <div>
              <h3 className="text-sm font-semibold text-white">Operating Hours, Timezone &amp; Automation</h3>
              <p className="text-xs text-slate-400">Server clock enforcement and renewal notification lead days</p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={CMD_LABEL}>Opening Time (HH:MM)</label>
              <input
                type="time"
                value={form.gym_open_time || '05:30'}
                onChange={(e) => setVal('gym_open_time', e.target.value)}
                className={CMD_INPUT}
              />
            </div>
            <div>
              <label className={CMD_LABEL}>Closing Time (HH:MM)</label>
              <input
                type="time"
                value={form.gym_close_time || '22:30'}
                onChange={(e) => setVal('gym_close_time', e.target.value)}
                className={CMD_INPUT}
              />
            </div>
            <div>
              <label className={CMD_LABEL}>Timezone Offset (Minutes)</label>
              <input
                type="number"
                min={-720}
                max={840}
                value={form.gym_timezone_offset_minutes || '330'}
                onChange={(e) => setVal('gym_timezone_offset_minutes', e.target.value)}
                className={CMD_INPUT}
              />
            </div>
            <div>
              <label className={CMD_LABEL}>Expiry Reminder Window (Days)</label>
              <input
                type="number"
                min={1}
                max={90}
                value={form.renewal_reminder_days || '7'}
                onChange={(e) => setVal('renewal_reminder_days', e.target.value)}
                className={CMD_INPUT}
              />
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-3 pt-2">
            {[
              {
                key: 'auto_activate_verified_payment',
                label: 'Auto-Activate Verified Payments',
                desc: 'Immediately activate plans paid via instant methods',
              },
              {
                key: 'expiry_reminder_enabled',
                label: 'Membership Expiry Reminders',
                desc: 'Allow automated & one-click expiry alert reminders',
              },
              {
                key: 'auto_review_publish',
                label: 'Auto-Approve Verified Reviews',
                desc: 'Mark member submissions published in Admin Reviews',
              },
            ].map((tog) => {
              const checked = (form[tog.key] || 'true') === 'true';
              return (
                <label
                  key={tog.key}
                  className={`${CMD_SUBCARD} p-3.5 flex items-start justify-between gap-3 cursor-pointer`}
                >
                  <div>
                    <div className="text-xs font-semibold text-white">{tog.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{tog.desc}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setVal(tog.key, e.target.checked ? 'true' : 'false')}
                    className="mt-0.5 w-4 h-4 accent-[#FF8A00] cursor-pointer"
                  />
                </label>
              );
            })}
          </div>
        </div>

        {/* Four Daily Weight Submission Windows */}
        <div className={`${CMD_CARD} p-6 space-y-4`}>
          <div className="flex items-center gap-2.5 pb-3 border-b border-white/[0.08]">
            <Scale className="w-4 h-4 text-[#FF8A00]" />
            <div>
              <h3 className="text-sm font-semibold text-white">Four Daily Weight Entry Windows</h3>
              <p className="text-xs text-slate-400">
                Server-enforced active submission hours for Morning IN/OUT and Evening IN/OUT entries
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: '1. Morning IN (Pre-Workout)', startKey: 'morning_in_weight_start', endKey: 'morning_in_weight_end' },
              { label: '2. Morning OUT (Post-Workout)', startKey: 'morning_out_weight_start', endKey: 'morning_out_weight_end' },
              { label: '3. Evening IN (Pre-Workout)', startKey: 'evening_in_weight_start', endKey: 'evening_in_weight_end' },
              { label: '4. Evening OUT (Post-Workout)', startKey: 'evening_out_weight_start', endKey: 'evening_out_weight_end' },
            ].map((win) => (
              <div key={win.startKey} className={`${CMD_SUBCARD} p-4 space-y-3`}>
                <div className="text-xs font-semibold text-amber-300">{win.label}</div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Opens</label>
                  <input
                    type="time"
                    value={form[win.startKey] || '05:00'}
                    onChange={(e) => setVal(win.startKey, e.target.value)}
                    className={CMD_INPUT}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Closes</label>
                  <input
                    type="time"
                    value={form[win.endKey] || '12:00'}
                    onChange={(e) => setVal(win.endKey, e.target.value)}
                    className={CMD_INPUT}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Terms & Privacy Policy */}
        <div className={`${CMD_CARD} p-6 space-y-4`}>
          <div className="flex items-center gap-2.5 pb-3 border-b border-white/[0.08]">
            <FileText className="w-4 h-4 text-[#FF8A00]" />
            <div>
              <h3 className="text-sm font-semibold text-white">Terms &amp; Conditions and Privacy Policy</h3>
              <p className="text-xs text-slate-400">Club policies displayed on the public website and client onboarding</p>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div>
              <label className={CMD_LABEL}>Terms &amp; Conditions Summary</label>
              <textarea
                rows={4}
                value={form.terms_and_conditions_text || ''}
                onChange={(e) => setVal('terms_and_conditions_text', e.target.value)}
                className={CMD_INPUT}
              />
            </div>
            <div>
              <label className={CMD_LABEL}>Privacy Policy Summary</label>
              <textarea
                rows={4}
                value={form.privacy_policy_text || ''}
                onChange={(e) => setVal('privacy_policy_text', e.target.value)}
                className={CMD_INPUT}
              />
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-white/[0.06]">
            <button type="submit" disabled={busy} className={CMD_BTN_PRIMARY}>
              <span className="inline-flex items-center gap-1.5">
                <Save className="w-3.5 h-3.5" /> Save Global Configuration
              </span>
            </button>
          </div>
        </div>
      </form>

      {/* Payment Methods Configuration */}
      <div className={`${CMD_CARD} p-6 space-y-4`}>
        <div className="flex items-center gap-2.5 pb-3 border-b border-white/[0.08]">
          <CreditCard className="w-4 h-4 text-[#FF8A00]" />
          <div>
            <h3 className="text-sm font-semibold text-white">Accepted Payment Methods &amp; Verification Rules</h3>
            <p className="text-xs text-slate-400">Control which payment options members can choose and whether Admin sign-off is required</p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.paymentMethods.map((pm) => (
            <div key={pm.id} className={`${CMD_SUBCARD} p-4 space-y-3`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-white">{pm.name}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{pm.instructions || 'Standard payment channel'}</div>
                </div>
                <span className={`font-mono text-[11px] font-semibold ${pm.is_active ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {pm.is_active ? 'ACTIVE' : 'DISABLED'}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-[11px]">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => togglePaymentMethod(pm, { isActive: !pm.is_active })}
                  className={CMD_BTN_SECONDARY}
                >
                  {pm.is_active ? 'Disable' : 'Enable'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => togglePaymentMethod(pm, { requiresVerification: !pm.requires_verification })}
                  className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 font-medium cursor-pointer"
                >
                  <Shield className="w-3 h-3" />
                  {pm.requires_verification ? 'Requires Verification' : 'Instant Activation'}
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddPaymentMethod} className="grid sm:grid-cols-12 gap-3 pt-3 border-t border-white/[0.06] items-end">
          <div className="sm:col-span-3">
            <label className={CMD_LABEL}>New Method Name</label>
            <input
              type="text"
              value={newMethodName}
              onChange={(e) => setNewMethodName(e.target.value)}
              placeholder="e.g. Razorpay QR"
              className={CMD_INPUT}
            />
          </div>
          <div className="sm:col-span-5">
            <label className={CMD_LABEL}>Member Instructions</label>
            <input
              type="text"
              value={newMethodInstructions}
              onChange={(e) => setNewMethodInstructions(e.target.value)}
              placeholder="Enter UTR / receipt note..."
              className={CMD_INPUT}
            />
          </div>
          <div className="sm:col-span-2 flex items-center gap-2 pb-2">
            <input
              id="pm-verify-chk"
              type="checkbox"
              checked={newMethodVerify}
              onChange={(e) => setNewMethodVerify(e.target.checked)}
              className="w-4 h-4 accent-[#FF8A00]"
            />
            <label htmlFor="pm-verify-chk" className="text-xs text-slate-300">
              Admin Verify
            </label>
          </div>
          <div className="sm:col-span-2">
            <button type="submit" disabled={busy || newMethodName.trim().length < 2} className={`${CMD_BTN_PRIMARY} w-full`}>
              <span className="inline-flex items-center justify-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Add Method
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
