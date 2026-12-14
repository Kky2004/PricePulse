import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ChevronRight, ExternalLink, Star } from 'lucide-react';
import { getProductDetailData } from '../services/productDetailService';
import { getPricedProducts } from '../services/landingService';
import { PriceTrend, Product, ProductListing, ProductWithBestPrice } from '../types';
import { formatDateOnly, formatDateTime, formatPrice, joinMeta } from '../utils/format';
import { ProductImage } from '../ui/ProductImage';
import { productImageSrc } from '../images/siteImages';
import { PriceHistoryChart } from '../ui/PriceHistoryChart';
import { PriceChange } from '../ui/PriceChange';
import { ProductCard } from '../ui/ProductCard';
import { Skeleton } from '../ui/Skeleton';
import { Button, buttonClass } from '../ui/Button';
import { NotFoundPage } from '../pages/NotFoundPage';

type Detail = { product: Product; listings: ProductListing[]; priceTrends: PriceTrend[] };

const fullDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null;

export function ProductPage() {
  const { id } = useParams();
  const productId = /^\d{1,10}$/.test(id ?? '') ? Number(id) : null;
  const [state, setState] = useState<{ status: 'loading' } | { status: 'missing' } | { status: 'error' } | ({ status: 'ready' } & Detail)>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [catalogue, setCatalogue] = useState<ProductWithBestPrice[] | null>(null);

  useEffect(() => {
    if (productId === null) return setState({ status: 'missing' });
    let cancelled = false;
    setState({ status: 'loading' });
    getProductDetailData(productId)
      .then((d) => !cancelled && setState({ status: 'ready', ...d }))
      .catch((err: { status?: number }) => !cancelled && setState({ status: err?.status === 404 ? 'missing' : 'error' }));
    return () => {
      cancelled = true;
    };
  }, [productId, attempt]);

  // For "similar products". Not essential, so a failure just hides that section.
  useEffect(() => {
    getPricedProducts().then(setCatalogue).catch(() => setCatalogue([]));
  }, []);

  if (state.status === 'missing') return <NotFoundPage what="product" />;
  if (state.status === 'error')
    return (
      <div className="mx-auto max-w-[1200px] space-y-4 px-4 py-16 md:px-6">
        <h1 className="text-2xl font-bold">Could not load this product</h1>
        <p className="text-muted">Check your connection, then try again.</p>
        <Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>Try again</Button>
      </div>
    );
  if (state.status === 'loading') return <ProductSkeleton />;

  return <ProductDetail {...state} catalogue={catalogue} />;
}

function ProductDetail({ product, listings, priceTrends, catalogue }: Detail & { catalogue: ProductWithBestPrice[] | null }) {
  const cheapest = listings[0]; // API order: cheapest first
  const trackedSince = formatDateOnly(product.created_at);
  const lastRecorded = listings.map((l) => l.recorded_at).filter(Boolean).sort().at(-1);

  // The cheapest store's own history: how its price moved since the first record.
  const cheapestTrend = priceTrends.find((t) => t.platform === cheapest?.platform);
  const firstPoint = cheapestTrend?.points.find((p) => p.recorded_at);

  const prices = priceTrends.flatMap((t) => t.points.map((p) => p.price));
  const stats = prices.length
    ? { lowest: Math.min(...prices), highest: Math.max(...prices), average: prices.reduce((a, b) => a + b, 0) / prices.length, count: prices.length }
    : null;

  const similar = useMemo(() => {
    if (!catalogue) return [];
    const others = catalogue.filter((p) => p.id !== product.id);
    const sameCategory = product.category ? others.filter((p) => p.category === product.category) : [];
    const sameBrand = product.brand ? others.filter((p) => p.brand === product.brand && !sameCategory.includes(p)) : [];
    return [...sameCategory, ...sameBrand].slice(0, 4);
  }, [catalogue, product]);

  return (
    <div className="mx-auto max-w-[1200px] space-y-12 px-4 py-6 md:px-6 md:py-10">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1 text-sm text-muted">
          <li><Link to="/" className="hover:text-brand hover:underline">Home</Link></li>
          <li aria-hidden><ChevronRight size={14} /></li>
          <li><Link to="/search" className="hover:text-brand hover:underline">All products</Link></li>
          {product.category && (
            <>
              <li aria-hidden><ChevronRight size={14} /></li>
              <li><Link to={`/search?category=${encodeURIComponent(product.category)}`} className="hover:text-brand hover:underline">{product.category}</Link></li>
            </>
          )}
        </ol>
      </nav>

      {/* Image left; price, store and buy button right */}
      <section className="grid gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-12">
        <ProductImage src={productImageSrc(product)} alt={product.title} width={600} height={600} priority className="w-full rounded-card border border-line" />
        <div className="space-y-6">
          <div className="space-y-2">
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight">{product.title}</h1>
            {joinMeta(product.brand, product.category) && <p className="text-muted">{joinMeta(product.brand, product.category)}</p>}
            {cheapest?.rating != null && (
              <p className="flex items-center gap-1.5 text-sm">
                <Star size={16} aria-hidden className="fill-accent stroke-accent" />
                <span className="font-semibold">{cheapest.rating}</span>
                <span className="text-muted">
                  on {cheapest.platform}
                  {cheapest.reviews_count != null && ` (${cheapest.reviews_count.toLocaleString('en-IN')} reviews)`}
                </span>
              </p>
            )}
          </div>

          {cheapest ? (
            <div className="space-y-4 rounded-card border border-line bg-surface p-5">
              <div className="space-y-1">
                <p className="text-sm text-muted">{listings.length > 1 ? `Lowest of ${listings.length} stores` : 'Price'}</p>
                <p className="text-4xl font-extrabold tabular-nums">{formatPrice(cheapest.price)}</p>
                <p className="font-semibold">at {cheapest.platform}</p>
                {firstPoint && cheapestTrend!.points.length > 1 && (
                  <p className="text-sm">
                    <PriceChange from={firstPoint.price} to={cheapest.price} since={fullDate(firstPoint.recorded_at) ?? undefined} />
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {cheapest.product_url ? (
                  <a href={cheapest.product_url} target="_blank" rel="noopener noreferrer" className={buttonClass('store', 'lg')}>
                    Go to store
                    <ExternalLink size={18} aria-hidden />
                    <span className="sr-only">({cheapest.platform}, opens in a new tab)</span>
                  </a>
                ) : (
                  <p className="text-sm text-muted">No store link for this price.</p>
                )}
                {listings.length > 1 && <a href="#stores" className={buttonClass('link')}>Compare all stores</a>}
              </div>
              <p className="text-xs text-muted">
                {lastRecorded && `Prices recorded ${fullDate(lastRecorded)}. `}You buy on the store's website, where the price may have changed.
              </p>
            </div>
          ) : (
            <p className="rounded-card border border-line bg-surface p-5 text-muted">No store prices have been recorded for this product yet.</p>
          )}

          {product.description && <p className="leading-relaxed text-muted">{product.description}</p>}
          {trackedSince && <p className="text-sm text-muted">On PricePulse since {trackedSince}</p>}
        </div>
      </section>

      {listings.length > 0 && <StoreTable listings={listings} />}

      {stats && (
        <section aria-labelledby="history-heading" className="space-y-4">
          <h2 id="history-heading" className="text-2xl font-bold">Price history</h2>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
            <div className="rounded-card border border-line bg-surface p-4 md:p-6">
              <PriceHistoryChart trends={priceTrends} title={product.title} />
            </div>
            <div className="space-y-4 self-start">
            <dl className="grid grid-cols-3 gap-4 lg:grid-cols-1">
              {[
                ['Lowest recorded', stats.lowest],
                ['Average', stats.average],
                ['Highest recorded', stats.highest],
              ].map(([label, value]) => (
                <div key={label as string} className="border-l-2 border-line pl-3">
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="text-lg font-bold tabular-nums">{formatPrice(Math.round((value as number) * 100) / 100)}</dd>
                </div>
              ))}
            </dl>
            <p className="text-sm text-muted">From {stats.count} recorded {stats.count === 1 ? 'price' : 'prices'}.</p>
            </div>
          </div>
        </section>
      )}

      {similar.length > 0 && (
        <section aria-labelledby="similar-heading" className="space-y-5">
          <h2 id="similar-heading" className="text-2xl font-bold">Similar products</h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
            {similar.map((p) => (
              <li key={p.id}>
                <ProductCard
                  id={p.id}
                  title={p.title}
                  brand={p.brand}
                  category={p.category}
                  imageUrl={productImageSrc(p)}
                  price={p.bestPrice.price}
                  platform={p.bestPrice.platform}
                  storeCount={0}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Every store's price, cheapest first, with how much more each costs. */
function StoreTable({ listings }: { listings: ProductListing[] }) {
  const lowest = listings[0].price;
  return (
    <section id="stores" aria-labelledby="stores-heading" className="scroll-mt-4 space-y-4">
      <h2 id="stores-heading" className="text-2xl font-bold">Prices at each store</h2>
      <div className="overflow-hidden rounded-card border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Price at each store, cheapest first</caption>
          <thead className="hidden border-b border-line bg-page md:table-header-group">
            <tr>
              <th scope="col" className="px-5 py-3 font-semibold">Store</th>
              <th scope="col" className="px-5 py-3 text-right font-semibold">Price</th>
              <th scope="col" className="px-5 py-3 font-semibold">Compared with lowest</th>
              <th scope="col" className="px-5 py-3 font-semibold">Details</th>
              <th scope="col" className="px-5 py-3"><span className="sr-only">Link</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {listings.map((l, i) => {
              const extra = Math.round((l.price - lowest) * 100) / 100;
              const details = joinMeta(l.stock_status, l.seller_name, formatDateTime(l.recorded_at) && `Updated ${formatDateTime(l.recorded_at)}`);
              return (
                // On phones each row stacks into a small block; on wider screens it's a table row.
                <tr key={l.id} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-5 py-4 md:table-row md:p-0">
                  <th scope="row" className="font-semibold md:px-5 md:py-4">
                    {l.platform}
                    {i === 0 && listings.length > 1 && (
                      <span className="ml-2 rounded-control bg-success-bg px-2 py-0.5 text-xs font-semibold text-success-fg">Lowest</span>
                    )}
                  </th>
                  <td className="text-right text-base font-bold tabular-nums md:px-5 md:py-4">{formatPrice(l.price)}</td>
                  <td className="text-muted md:px-5 md:py-4">
                    {i === 0 ? (listings.length > 1 ? 'Lowest price' : '') : <span className="tabular-nums">{formatPrice(extra)} more</span>}
                  </td>
                  <td className="col-span-2 text-muted md:px-5 md:py-4">{details}</td>
                  <td className="col-span-2 pt-2 md:px-5 md:py-4 md:text-right">
                    {l.product_url && (
                      <a href={l.product_url} target="_blank" rel="noopener noreferrer" className={buttonClass(i === 0 ? 'store' : 'secondary', 'sm')}>
                        Go to store
                        <ExternalLink size={14} aria-hidden />
                        <span className="sr-only">({l.platform}, opens in a new tab)</span>
                      </a>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ProductSkeleton() {
  return (
    <div className="mx-auto max-w-[1200px] space-y-8 px-4 py-6 md:px-6 md:py-10" aria-busy="true" aria-label="Loading product">
      <Skeleton className="h-4 w-48" />
      <div className="grid gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-12">
        <Skeleton className="aspect-square" />
        <div className="space-y-4">
          <Skeleton className="h-9 w-3/4" />
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-48" />
        </div>
      </div>
      <Skeleton className="h-40" />
    </div>
  );
}
