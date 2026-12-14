import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

const styles: Record<ToastKind, { box: string; Icon: typeof Info; label: string }> = {
  success: { box: 'bg-success-bg text-success-fg', Icon: CheckCircle2, label: 'Success' },
  error: { box: 'bg-error-bg text-error-fg', Icon: XCircle, label: 'Error' },
  warning: { box: 'bg-warning-bg text-warning-fg', Icon: AlertTriangle, label: 'Warning' },
  info: { box: 'bg-info-bg text-info-fg', Icon: Info, label: 'Note' },
};

const AUTO_CLOSE_MS = 5000;

type Notify = (kind: ToastKind, message: string) => void;
const ToastContext = createContext<Notify>(() => {});

/** toast('success', 'Saved') from any component under <ToastProvider>. */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((all) => all.filter((t) => t.id !== id)), []);

  const notify = useCallback<Notify>(
    (kind, message) => {
      const id = nextId.current++;
      // Keep at most three on screen.
      setItems((all) => [...all.slice(-2), { id, kind, message }]);
      // Errors stay until closed, so they can't vanish before being read.
      if (kind !== 'error') setTimeout(() => dismiss(id), AUTO_CLOSE_MS);
    },
    [dismiss]
  );

  const value = useMemo(() => notify, [notify]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Bottom-right on desktop; on mobile, above the bottom tab bar. */}
      <div
        className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex flex-col items-stretch gap-2 md:inset-x-auto md:right-6 md:bottom-6 md:w-96"
        aria-live="polite"
        aria-relevant="additions"
      >
        {items.map((t) => {
          const { box, Icon, label } = styles[t.kind];
          return (
            <div
              key={t.id}
              role={t.kind === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-start gap-3 rounded-card border border-line p-3.5 ${box}`}
            >
              <Icon size={20} className="mt-0.5 shrink-0" aria-hidden />
              <p className="flex-1 text-sm font-medium">
                <span className="sr-only">{label}: </span>
                {t.message}
              </p>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="-m-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-control opacity-80 hover:opacity-100"
              >
                <X size={16} aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
