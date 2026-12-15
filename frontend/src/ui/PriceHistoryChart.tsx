import { useEffect, useMemo, useRef, useState } from 'react';
import { PriceTrend } from '../types';
import { formatPrice } from '../utils/format';
import { PriceChange } from './PriceChange';

// One stroke colour per store line, from the tokens.
const LINE_CLASSES = ['stroke-brand', 'stroke-accent', 'stroke-ink', 'stroke-muted'];
const DOT_CLASSES = ['bg-brand', 'bg-accent', 'bg-ink', 'bg-muted'];

const PAD = { top: 16, right: 16, bottom: 32, left: 72 };

/** Width of an element in CSS pixels, kept up to date as it resizes. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

const shortDate = (t: number) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** Price over time, one line per store. Drawn as plain SVG: no chart library. */
export function PriceHistoryChart({ trends, title }: { trends: PriceTrend[]; title: string }) {
  // Drawn at the real on-screen width (not scaled), so labels stay readable on phones.
  const [boxRef, measured] = useWidth<HTMLDivElement>();
  const W = measured || 800;
  const H = W < 500 ? 220 : 280;
  const lines = useMemo(
    () =>
      trends
        .map((t) => ({
          platform: t.platform,
          points: t.points
            .filter((p) => p.recorded_at)
            .map((p) => ({ t: new Date(p.recorded_at as string).getTime(), price: p.price }))
            .sort((a, b) => a.t - b.t),
        }))
        .filter((l) => l.points.length > 0),
    [trends]
  );

  const all = lines.flatMap((l) => l.points);
  if (all.length < 2) return <p className="text-sm text-muted">Not enough recorded prices to draw a chart yet.</p>;

  const minT = Math.min(...all.map((p) => p.t));
  const maxT = Math.max(...all.map((p) => p.t));
  const lo = Math.min(...all.map((p) => p.price));
  const hi = Math.max(...all.map((p) => p.price));
  const span = hi - lo || hi * 0.1 || 1;
  const yMin = lo - span * 0.1;
  const yMax = hi + span * 0.1;
  const x = (t: number) => PAD.left + ((t - minT) / (maxT - minT || 1)) * (W - PAD.left - PAD.right);
  const y = (p: number) => PAD.top + (1 - (p - yMin) / (yMax - yMin)) * (H - PAD.top - PAD.bottom);
  const ticks = [yMin + (yMax - yMin) * 0.1, (yMin + yMax) / 2, yMax - (yMax - yMin) * 0.1];

  const summary = `${title}: prices recorded from ${shortDate(minT)} to ${shortDate(maxT)}, lowest ${formatPrice(lo)}, highest ${formatPrice(hi)}.`;

  return (
    <figure className="space-y-3">
      <div ref={boxRef}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block h-auto w-full" role="img" aria-label={summary}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="stroke-line" strokeWidth={1} />
            <text x={PAD.left - 10} y={y(v)} dy="0.35em" textAnchor="end" className="fill-muted text-[13px] tabular-nums">
              {formatPrice(Math.round(v))}
            </text>
          </g>
        ))}
        <text x={PAD.left} y={H - 8} className="fill-muted text-[13px]">{shortDate(minT)}</text>
        <text x={W - PAD.right} y={H - 8} textAnchor="end" className="fill-muted text-[13px]">{shortDate(maxT)}</text>
        {lines.map((l, i) => (
          <polyline
            key={l.platform}
            fill="none"
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            className={LINE_CLASSES[i % LINE_CLASSES.length]}
            points={l.points.map((p) => `${x(p.t)},${y(p.price)}`).join(' ')}
          />
        ))}
      </svg>
      </div>
      <figcaption>
        <ul className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {lines.map((l, i) => {
            const first = l.points[0];
            const last = l.points[l.points.length - 1];
            return (
              <li key={l.platform} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span aria-hidden className={`h-2.5 w-5 rounded-full ${DOT_CLASSES[i % DOT_CLASSES.length]}`} />
                <span className="font-semibold">{l.platform}</span>
                <span className="tabular-nums">{formatPrice(last.price)}</span>
                {l.points.length > 1 && <PriceChange from={first.price} to={last.price} since={shortDate(first.t)} />}
              </li>
            );
          })}
        </ul>
      </figcaption>
    </figure>
  );
}
