import { AlertTriangle, X } from 'lucide-react';
import { CMD_BTN_PRIMARY, CMD_BTN_SECONDARY, type SensitiveConfirmState } from './adminTypes';

export function SensitiveConfirmModal({
  confirmState,
  busy,
  onClose,
}: {
  confirmState: SensitiveConfirmState | null;
  busy: boolean;
  onClose: () => void;
}) {
  if (!confirmState) return null;
  const isDanger = confirmState.tone !== 'warning';
  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#0F172A] border border-white/15 rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                isDanger ? 'bg-rose-500/15 text-rose-400' : 'bg-amber-500/15 text-amber-400'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                Sensitive Action Confirmation
              </div>
              <h3 className="text-base font-bold text-white">{confirmState.title}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">{confirmState.message}</p>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
          <button type="button" onClick={onClose} disabled={busy} className={CMD_BTN_SECONDARY}>
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              await confirmState.onConfirm();
              onClose();
            }}
            className={
              isDanger
                ? 'px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50'
                : CMD_BTN_PRIMARY
            }
          >
            {busy ? 'Processing...' : confirmState.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
