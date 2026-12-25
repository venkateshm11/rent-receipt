import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  maxWidthClass?: string;
}

/**
 * Accessible native HTML <dialog> modal wrapper with keyboard Escape handling
 * and clean backdrop click dismissal.
 */
export function ModalDialog({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = 'max-w-lg',
}: ModalDialogProps) {
  const ref = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      className="app-dialog"
      aria-labelledby="modal-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          onClose();
        }
      }}
    >
      <div
        className={`mx-auto w-full ${maxWidthClass} rounded-2xl border border-[#E3E7E3] bg-white shadow-xl flex flex-col max-h-[calc(100dvh-2.5rem)] overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E3E7E3] px-5 py-4 shrink-0">
          <div className="min-w-0">
            <h2 id="modal-dialog-title" className="text-base font-semibold text-[#17211C] leading-snug">
              {title}
            </h2>
            {description ? (
              <p className="mt-1 text-xs text-[#6C7871] leading-relaxed">{description}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-[#6C7871] hover:bg-[#F0F2EF] hover:text-[#17211C] transition-colors shrink-0"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </dialog>
  );
}
