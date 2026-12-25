import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  message: string;
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-20 left-4 right-4 z-50 flex flex-col items-center gap-2 pointer-events-none lg:bottom-6 lg:left-auto lg:right-6 lg:items-end"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => {
        const toneStyles =
          toast.tone === 'success'
            ? 'border-[#B8DAC7] bg-[#F0F8F3] text-[#143527]'
            : toast.tone === 'error'
              ? 'border-[#F2C3C3] bg-[#FEF2F2] text-[#8B2020]'
              : 'border-[#CBD2CC] bg-white text-[#17211C]';

        return (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl border px-3.5 py-3 shadow-lg ${toneStyles}`}
          >
            {toast.tone === 'success' ? (
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#2D6A4F] mt-0.5" />
            ) : toast.tone === 'error' ? (
              <AlertCircle className="h-4.5 w-4.5 shrink-0 text-[#B42318] mt-0.5" />
            ) : (
              <Info className="h-4.5 w-4.5 shrink-0 text-[#1B4332] mt-0.5" />
            )}
            <p className="flex-1 text-xs font-medium leading-relaxed">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="shrink-0 rounded p-0.5 opacity-60 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
