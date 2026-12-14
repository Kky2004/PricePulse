import React, { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface TextFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label: string;
  /** Shown under the field in red, and announced to screen readers. */
  error?: string | null;
  hint?: string;
  /** For type="password": adds a show/hide button. */
  revealable?: boolean;
}

export const TextField = React.forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, error, hint, revealable, type = 'text', className = '', id, ...props },
  ref
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const [revealed, setRevealed] = useState(false);
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`space-y-1.5 ${className}`}>
      <label htmlFor={inputId} className="block text-sm font-semibold text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          type={revealable && revealed ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={
            'w-full h-11 rounded-control border bg-surface px-3 text-base text-ink placeholder:text-muted ' +
            'focus:outline-none focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-0 ' +
            (error ? 'border-rise ' : 'border-line-strong ') +
            (revealable ? 'pr-11' : '')
          }
          {...props}
        />
        {revealable && (
          <button
            type="button"
            onClick={() => setRevealed((r) => !r)}
            aria-label={revealed ? 'Hide password' : 'Show password'}
            aria-pressed={revealed}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted hover:text-ink rounded-control"
          >
            {revealed ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        )}
      </div>
      {hint && !error && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-error-fg">
          {error}
        </p>
      )}
    </div>
  );
});
