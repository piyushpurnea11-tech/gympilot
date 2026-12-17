import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, X } from 'lucide-react';
import type { UrgencyInfo } from '../types/platform.ts';

export function UrgencyLabel({ urgency }: { urgency: UrgencyInfo | null | undefined }) {
  if (!urgency) {
    return <span className="text-xs text-[#A1A1AA]">No active plan</span>;
  }

  const styles: Record<UrgencyInfo['statusKey'], string> = {
    green: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
    yellow: 'text-amber-300 border-amber-400/30 bg-amber-400/10',
    orange: 'text-orange-400 border-orange-500/30 bg-orange-500/10',
    red: 'text-red-400 border-red-500/30 bg-red-500/10',
    grey: 'text-zinc-400 border-zinc-600/40 bg-zinc-700/20',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border whitespace-nowrap ${styles[urgency.statusKey]}`}
    >
      {urgency.label}
    </span>
  );
}

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      className="fixed bottom-20 md:bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 no-print"
      role="region"
      aria-label="Notifications"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-start gap-3 p-3.5 rounded-xl bg-[#1C1C25] border border-white/10 shadow-xl text-sm text-white"
        >
          {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#B7FF3C] shrink-0 mt-0.5" />}
          {t.type === 'error' && <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />}
          {t.type === 'info' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}
          <span className="flex-1 leading-snug">{t.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss notification"
            className="text-[#A1A1AA] hover:text-white p-0.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
