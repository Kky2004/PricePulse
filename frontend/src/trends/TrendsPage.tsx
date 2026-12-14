import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { getAllPriceTrends } from '../services/priceService';
import { getPricedProducts } from '../services/landingService';
import { PriceTrend, ProductWithBestPrice } from '../types';
import { formatPrice } from '../utils/format';
import { Button, buttonClass } from '../ui/Button';
import { PriceChange } from '../ui/PriceChange';
import { PriceHistoryChart } from '../ui/PriceHistoryChart';
import { ProductImage } from '../ui/ProductImage';
import { productImageSrc } from '../images/siteImages';
import { Skeleton } from '../ui/Skeleton';

const RANGES = [
  { id: '7d', label: '7 days', days: 7 },
  { id: '30d', label: '30 days', days: 30 },
  { id: '1y', label: '1 year', days: 365 },
] as const;
type RangeId = (typeof RANGES)[number]['id'];

const DAY = 24 * 60 * 60 * 1000;
const shortDate = (t: number) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** Keeps only the points recorded inside the range (points without a date are dropped). */
function inRange(trends: PriceTrend[], cutoff: number): PriceTrend[] {
  return trends.map((t) => ({
    ...t,
    points: t.points.filter((p) => p.recorded_at && new Date(p.recorded_at).getTime() >= cutoff),
  }));
}

/**
 * How a product's lowest price (at any store) moved over the range:
 * the lowest price on the first recorded day against the lowest on the last.
 */
function lowestPriceMove(lines: PriceTrend[]) {
  const byDay = new Map<number, number>();
  for (const line of lines)
    for (const p of line.points) {
      const t = new Date(p.recorded_at!).getTime();
      const day = t - (t % DAY);
      byDay.set(day, Math.min(byDay.get(day) ?? Infinity, p.price));
    }
  const days = [...byDay.keys()].sort((a, b) => a - b);
  if (days.length < 2) return null;
  const from = byDay.get(days[0])!;
  const to = byDay.get(days.at(-1)!)!;
  return { from, to, since: days[0], pct: from > 0 ? (to - from) / from : 0 };
}

export function TrendsPage() {
  const [params, setParams] = useSearchParams();
  const range: RangeId = RANGES.some((r) => r.id === params.get('range')) ? (params.get('range') as RangeId) : '30d';
  const [data, setData] = useState<{ trends: PriceTrend[]; products: ProductWithBestPrice[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    Promise.all([getAllPriceTrends(), getPricedProducts()])
      .then(([trends, products]) => !cancelled && setData({ trends, products }))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const set = (key: string, value: string) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      next.set(key, value);
      return next;
    }, { replace: true });

  const ranged = useMemo(() => {
    if (!data) return null;
    // "Now" is the newest recorded price, not the clock: if prices haven't been
    // updated for a while, "last 7 days" still means the last 7 days of data.
    const times = data.trends.flatMap((t) => t.points.map((p) => (p.recorded_at ? new Date(p.recorded_at).getTime() : 0)));
    const newest = Math.max(0, ...times);
    const days = RANGES.find((r) => r.id === range)!.days;
    return inRange(data.trends, newest - days * DAY);
  }, [data, range]);

  const moves = useMemo(() => {
    if (!data || !ranged) return [];
    return data.products
      .map((product) => ({ product, move: lowestPriceMove(ranged.filter((t) => t.product_id === product.id)) }))
      .filter((m): m is { product: ProductWithBestPrice; move: NonNullable<typeof m.move> } => !!m.move && m.move.to !== m.move.from);
  }, [data, ranged]);

  const drops = moves.filter((m) => m.move.pct < 0).sort((a, b) => a.move.pct - b.move.pct).slice(0, 5);
  const rises = moves.filter((m) => m.move.pct > 0).sort((a, b) => b.move.pct - a.move.pct).slice(0, 5);

  // The product whose chart is shown: from the URL, else the biggest drop, else the first.
  const chartable = data?.products.filter((p) => data.trends.some((t) => t.product_id === p.id)) ?? [];
  const pickedId = Number(params.get('product'));
  const picked = chartable.find((p) => p.id === pickedId) ?? drops[0]?.product ?? chartable[0];
  const pickedTrends = ranged?.filter((t) => t.product_id === picked?.id) ?? [];
  const pickedPrices = pickedTrends.flatMap((t) => t.points.map((p) => p.price));

  const byCategory = useMemo(() => {
    const groups = new Map<string, ProductWithBestPrice[]>();
    for (const p of [...chartable].sort((a, b) => a.title.localeCompare(b.title))) {
      const key = p.category ?? 'Other';
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
    return [...groups.entries()].sort(([a], [b]) => (a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b)));
  }, [chartable]);

  const rangeLabel = RANGES.find((r) => r.id === range)!.label;

  return (
    <div className="mx-auto max-w-[1200px] space-y-10 px-4 py-8 md:px-6 md:py-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight">Price trends</h1>
          <p className="max-w-prose text-muted">Which prices have gone down or up, and how one product's price has moved at each store.</p>
        </div>
        <div role="group" aria-label="Time range" className="inline-flex rounded-control border border-line-strong bg-surface p-1">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={range === r.id}
              onClick={() => set('range', r.id)}
              className={`h-9 rounded-[4px] px-3 text-sm font-semibold ${range === r.id ? 'bg-brand text-white' : 'text-ink hover:bg-page'}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </header>

      {failed ? (
        <div className="space-y-4 rounded-card border border-line bg-surface p-6">
          <p role="alert">Could not load price trends. Check your connection, then try again.</p>
          <Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>Try again</Button>
        </div>
      ) : !data ? (
        <div aria-busy="true" aria-label="Loading price trends" className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Skeleton className="h-72" />
            <Skeleton className="h-72" />
          </div>
          <Skeleton className="h-80" />
        </div>
      ) : chartable.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-6 text-muted">No prices have been recorded yet, so there are no trends to show.</p>
      ) : (
        <>
          <div className="grid gap-x-10 gap-y-10 md:grid-cols-2">
            <MoverList id="drops" title="Biggest price drops" movers={drops} empty={`No prices went down in the last ${rangeLabel}.`} />
            <MoverList id="rises" title="Biggest price rises" movers={rises} empty={`No prices went up in the last ${rangeLabel}.`} />
          </div>
          <p className="-mt-6 text-sm text-muted">Change in the lowest price at any store, from the first to the last recorded day in the last {rangeLabel}.</p>

          {picked && (
            <section aria-labelledby="explore-heading" className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <h2 id="explore-heading" className="text-2xl font-bold">Price history by product</h2>
                <label className="flex w-full flex-col gap-1 text-sm sm:w-80">
                  <span className="font-semibold">Product</span>
                  <select
                    value={picked.id}
                    onChange={(e) => set('product', e.target.value)}
                    className="h-10 w-full rounded-control border border-line-strong bg-surface px-2 text-ink"
                  >
                    {byCategory.map(([category, products]) => (
                      <optgroup key={category} label={category}>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>{p.title}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
                <div className="rounded-card border border-line bg-surface p-4 md:p-6">
                  <PriceHistoryChart trends={pickedTrends} title={picked.title} />
                </div>
                <div className="space-y-4 self-start">
                  {pickedPrices.length > 0 && (
                    <dl className="grid grid-cols-3 gap-4 lg:grid-cols-1">
                      {([
                        ['Lowest', Math.min(...pickedPrices)],
                        ['Average', pickedPrices.reduce((a, b) => a + b, 0) / pickedPrices.length],
                        ['Highest', Math.max(...pickedPrices)],
                      ] as const).map(([label, value]) => (
                        <div key={label} className="border-l-2 border-line pl-3">
                          <dt className="text-sm text-muted">{label}</dt>
                          <dd className="text-lg font-bold tabular-nums">{formatPrice(Math.round(value * 100) / 100)}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <p className="text-sm text-muted">
                    {pickedPrices.length > 0
                      ? `From ${pickedPrices.length} prices recorded in the last ${rangeLabel}.`
                      : `No prices recorded in the last ${rangeLabel}.`}
                  </p>
                  <Link to={`/product/${picked.id}`} className={buttonClass('secondary')}>See all stores</Link>
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function MoverList({
  id,
  title,
  movers,
  empty,
}: {
  id: string;
  title: string;
  movers: { product: ProductWithBestPrice; move: { from: number; to: number; since: number } }[];
  empty: string;
}) {
  return (
    <section aria-labelledby={`${id}-heading`} className="min-w-0 space-y-4">
      <h2 id={`${id}-heading`} className="text-2xl font-bold">{title}</h2>
      {movers.length === 0 ? (
        <p className="text-muted">{empty}</p>
      ) : (
        <ol className="divide-y divide-line rounded-card border border-line bg-surface">
          {movers.map(({ product, move }) => (
            <li key={product.id}>
              <Link to={`/product/${product.id}`} className="group flex items-center gap-3 rounded-card p-3">
                <ProductImage src={productImageSrc(product)} alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-control border border-line" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="line-clamp-2 font-semibold group-hover:text-brand group-hover:underline">{product.title}</p>
                  <p className="text-sm">
                    <PriceChange from={move.from} to={move.to} since={shortDate(move.since)} />
                  </p>
                </div>
                <p className="shrink-0 text-right">
                  <span className="block font-bold tabular-nums">{formatPrice(move.to)}</span>
                  <span className="block text-xs text-muted">lowest now</span>
                </p>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
