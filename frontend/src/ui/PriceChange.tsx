import { ArrowDown, ArrowUp, Minus } from 'lucide-react';
import { formatPrice } from '../utils/format';

/**
 * A price change, shown with an arrow and words as well as colour, so a red
 * "went up" is never read by colour alone (or confused with the burgundy brand).
 */
export function PriceChange({ from, to, since }: { from: number; to: number; since?: string }) {
  const diff = Math.round((to - from) * 100) / 100;
  const suffix = since ? ` since ${since}` : '';
  if (diff === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-muted">
        <Minus size={14} aria-hidden />
        No change{suffix}
      </span>
    );
  }
  const down = diff < 0;
  const Icon = down ? ArrowDown : ArrowUp;
  const pct = from > 0 ? Math.round((Math.abs(diff) / from) * 100) : null;
  return (
    <span className={`inline-flex items-center gap-1 font-semibold ${down ? 'text-drop' : 'text-rise'}`}>
      <Icon size={14} strokeWidth={2.5} aria-hidden />
      <span className="tabular-nums">
        {down ? 'Down' : 'Up'} {formatPrice(Math.abs(diff))}
        {pct !== null && ` (${pct}%)`}
        {suffix}
      </span>
    </span>
  );
}
