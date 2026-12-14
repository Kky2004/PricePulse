import { Link } from 'react-router';
import { TrendingDown } from 'lucide-react';

export function Logo({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  return (
    <Link to="/" className={`inline-flex items-center gap-2 rounded-control font-extrabold text-lg tracking-tight ${tone === 'light' ? 'text-surface' : 'text-ink'}`}>
      <span className={`flex h-8 w-8 items-center justify-center rounded-control ${tone === 'light' ? 'bg-surface text-brand' : 'bg-brand text-surface'}`}>
        <TrendingDown size={18} strokeWidth={2.5} aria-hidden />
      </span>
      PricePulse
    </Link>
  );
}
