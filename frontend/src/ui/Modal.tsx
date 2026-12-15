import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  /** Buttons row; put the primary button first and a "Cancel" link after it. */
  footer?: React.ReactNode;
  /** "sheet" slides up from the bottom edge (mobile filters). */
  variant?: 'dialog' | 'sheet';
}

/**
 * Built on the native <dialog> element opened with showModal(): the browser
 * makes the rest of the page inert (so focus can't leave the modal), closes it
 * on Esc, and draws the backdrop. We add returning focus to whatever opened it.
 */
export function Modal({ open, onClose, title, description, children, footer, variant = 'dialog' }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      opener.current = document.activeElement as HTMLElement | null;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Return focus when the dialog closes, whichever way it closed.
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const handleClose = () => {
      opener.current?.focus?.();
      opener.current = null;
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      // Esc fires "cancel"; let the parent decide by updating `open`.
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // A click on the backdrop lands on the <dialog> element itself.
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={
        variant === 'sheet'
          ? 'mx-0 mb-0 mt-auto w-full max-w-none max-h-[85vh] rounded-t-card bg-surface p-0 text-ink backdrop:bg-overlay'
          : 'm-auto w-[calc(100%-2rem)] max-w-md max-h-[calc(100vh-2rem)] rounded-card bg-surface p-0 text-ink backdrop:bg-overlay'
      }
    >
      {open && (
        <div className="p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <h2 id={titleId} className="text-xl font-bold">
                {title}
              </h2>
              {description && (
                <p id={descId} className="text-sm text-muted">
                  {description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-2 -mt-1 flex h-9 w-9 items-center justify-center rounded-control text-muted hover:text-ink"
            >
              <X size={20} aria-hidden />
            </button>
          </div>
          {children}
          {footer && <div className="flex items-center gap-4">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
