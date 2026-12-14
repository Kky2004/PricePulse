import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'store' | 'link';
export type ButtonSize = 'sm' | 'md' | 'lg';

const base =
  'inline-flex items-center justify-center gap-2 font-semibold rounded-control transition-colors ' +
  'disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap';

const variants: Record<ButtonVariant, string> = {
  // Burgundy with white text: the main action on a screen.
  primary: 'bg-brand text-surface hover:bg-brand-hover',
  // Bordered: second choices (Cancel-like actions that need a button shape).
  secondary: 'bg-surface text-ink border border-line-strong hover:border-ink',
  // Tangerine with ink text: reserved for "Go to store".
  store: 'bg-accent text-ink hover:bg-accent-hover',
  // Looks like a link: "Cancel" in modals, "See all" in sections.
  link: 'text-brand underline-offset-4 hover:underline px-0',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-sm',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
};

/** Class names for anything that should look like a button (e.g. a router Link). */
export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', extra = '') {
  const sizing = variant === 'link' ? sizes[size].replace(/px-\d+/, '') : sizes[size];
  return `${base} ${variants[variant]} ${sizing} ${extra}`.trim();
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', className = '', type = 'button', ...props },
  ref
) {
  return <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...props} />;
});
