import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeftRight, ArrowRight, ExternalLink, Search, ShoppingBag } from 'lucide-react';
import { SearchBox } from '../ui/SearchBox';
import { ProductImage } from '../ui/ProductImage';
import { PriceHistoryChart } from '../ui/PriceHistoryChart';
import { Skeleton } from '../ui/Skeleton';
import { buttonClass } from '../ui/Button';
import { getBiggestGaps, getCategories, getPricedProducts } from '../services/landingService';
import { getProductDetailData } from '../services/productDetailService';
import type { DashboardDeal } from '../services/dashboardService';
import { PriceTrend, Product, ProductListing, ProductWithBestPrice } from '../types';
import { formatPrice, joinMeta } from '../utils/format';
import { categoryImageSrc, productImageSrc } from '../images/siteImages';

/** Loads once; `data` is undefined while loading, null on failure. */
function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []): T | null | undefined {
  const [data, setData] = useState<T | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    setData(undefined);
    load()
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setData(null));
    return () => {
      cancelled = true;
    };
  }, deps);
  return data;
}

const categoryLink = (c: string) => `/search?category=${encodeURIComponent(c)}`;
const Container = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`mx-auto max-w-[1200px] px-4 md:px-6 ${className}`}>{children}</div>
);
const LoadError = ({ what }: { what: string }) => (
  <p className="rounded-control bg-error-bg px-4 py-3 text-sm text-error-fg">Could not load {what}. Please refresh the page.</p>
);

export function LandingPage() {
  const gaps = useLoad(() => getBiggestGaps(6));
  const categories = useLoad(getCategories);
  const priced = useLoad(getPricedProducts);

  // Showcase product: the biggest price gap, else any product with a price.
  const heroId = gaps === undefined || priced === undefined ? undefined : gaps?.[0]?.product_id ?? priced?.[0]?.id ?? null;
  const hero = useLoad(
    () => (heroId ? getProductDetailData(heroId) : Promise.reject(new Error('no product'))),
    [heroId]
  );

  const realCategories = (categories ?? []).filter(
    (c): c is { category: string; product_count: number } => !!c.category && c.product_count > 0
  );

  return (
    <>
      <Hero heroLoading={heroId === undefined || (heroId !== null && hero === undefined)} hero={hero ?? null} popular={[...realCategories].sort((a, b) => b.product_count - a.product_count).slice(0, 4)} />
      <Categories categories={categories === undefined ? undefined : categories === null ? null : realCategories} />
      <PriceGaps gaps={gaps} />
      <PriceHistorySection hero={hero} heroMissing={heroId === null} />
      <HowItWorks />
      <RecentlyAdded products={priced} />
      <About />
      <Faq />
    </>
  );
}

/* 2. Hero ------------------------------------------------------------------ */

type HeroData = { product: Product; listings: ProductListing[]; priceTrends: PriceTrend[] };

function Hero({ hero, heroLoading, popular }: { hero: HeroData | null; heroLoading: boolean; popular: { category: string }[] }) {
  return (
    <section className="border-b border-line bg-surface">
      <Container className="grid items-center gap-10 py-10 md:py-16 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
        <div className="space-y-6">
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight md:text-5xl">Check the price before you buy</h1>
          <p className="max-w-xl text-lg text-muted">
            See what the same product costs at different online stores, and how its price has moved, before you
            decide where to buy it.
          </p>
          <SearchBox />
          {popular.length > 0 && (
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
              <span>Popular:</span>
              {popular.map((c) => (
                <Link key={c.category} to={categoryLink(c.category)} className="rounded-control border border-line px-2.5 py-1 font-medium text-ink hover:border-brand hover:text-brand">
                  {c.category}
                </Link>
              ))}
            </p>
          )}
        </div>
        {heroLoading ? <HeroSkeleton /> : hero ? <HeroProduct {...hero} /> : null}
      </Container>
    </section>
  );
}

function HeroSkeleton() {
  return (
    <div className="space-y-4 rounded-card border border-line p-5">
      <div className="flex gap-4">
        <Skeleton className="h-24 w-24" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
      <Skeleton className="h-11" />
      <Skeleton className="h-11" />
      <Skeleton className="h-11" />
    </div>
  );
}

function HeroProduct({ product, listings }: HeroData) {
  const cheapest = listings[0]; // the API sorts listings cheapest first
  const recorded = listings.map((l) => l.recorded_at).filter(Boolean).sort().at(-1);
  return (
    <article aria-labelledby="hero-product" className="rounded-card border border-line bg-surface">
      <div className="flex gap-4 border-b border-line p-5">
        <ProductImage src={productImageSrc(product)} alt={product.title} width={96} height={96} priority className="h-24 w-24 shrink-0 rounded-control" />
        <div className="min-w-0 space-y-1">
          <p className="text-sm text-muted">Example from our data</p>
          <h2 id="hero-product" className="text-lg font-bold leading-snug">
            <Link to={`/product/${product.id}`} className="hover:text-brand hover:underline">{product.title}</Link>
          </h2>
          {joinMeta(product.brand, product.category) && <p className="text-sm text-muted">{joinMeta(product.brand, product.category)}</p>}
        </div>
      </div>
      <table className="w-full text-sm">
        <caption className="sr-only">Price of {product.title} at each store</caption>
        <thead className="sr-only">
          <tr><th scope="col">Store</th><th scope="col">Price</th></tr>
        </thead>
        <tbody>
          {listings.map((l) => (
            <tr key={l.id} className="border-b border-line last:border-b-0">
              <th scope="row" className="px-5 py-3 text-left font-semibold">
                {l.platform}
                {l.id === cheapest?.id && listings.length > 1 && (
                  <span className="ml-2 rounded-control bg-success-bg px-2 py-0.5 text-xs font-semibold text-success-fg">Lowest</span>
                )}
              </th>
              <td className="px-5 py-3 text-right text-base font-bold tabular-nums">{formatPrice(l.price)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center gap-3 border-t border-line p-5">
        {cheapest?.product_url && (
          <a href={cheapest.product_url} target="_blank" rel="noopener noreferrer" className={buttonClass('store', 'md')}>
            Go to store
            <ExternalLink size={16} aria-hidden />
            <span className="sr-only">({cheapest.platform}, opens in a new tab)</span>
          </a>
        )}
        <Link to={`/product/${product.id}`} className={buttonClass('link', 'md')}>
          See price history
        </Link>
        {recorded && (
          <p className="w-full text-xs text-muted">
            Prices recorded {new Date(recorded).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
          </p>
        )}
      </div>
    </article>
  );
}

/* 3. Shop by category ----------------------------------------------------- */

function Categories({ categories }: { categories: { category: string; product_count: number }[] | null | undefined }) {
  if (categories && categories.length === 0) return null; // nothing to show, so no empty section
  return (
    <section aria-labelledby="categories" className="py-12 md:py-16">
      <Container className="space-y-6">
        <h2 id="categories" className="text-2xl font-bold">Shop by category</h2>
        {categories === null && <LoadError what="categories" />}
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]">
          {categories === undefined
            ? Array.from({ length: 6 }, (_, i) => (
                <li key={i} className="space-y-2">
                  <Skeleton className="aspect-[4/3]" />
                  <Skeleton className="h-4 w-2/3" />
                </li>
              ))
            : categories?.map((c) => (
                <li key={c.category}>
                  <Link to={categoryLink(c.category)} className="group block space-y-2 rounded-card">
                    <ProductImage
                      src={categoryImageSrc(c.category)}
                      alt={c.category}
                      width={600}
                      height={450}
                      className="w-full rounded-card border border-line"
                    />
                    <span className="block font-semibold group-hover:text-brand group-hover:underline">{c.category}</span>
                    <span className="block text-sm text-muted">
                      {c.product_count} {c.product_count === 1 ? 'product' : 'products'}
                    </span>
                  </Link>
                </li>
              ))}
        </ul>
      </Container>
    </section>
  );
}

/* 4. Biggest price gaps --------------------------------------------------- */

function PriceGaps({ gaps }: { gaps: DashboardDeal[] | null | undefined }) {
  if (gaps && gaps.length === 0) return null;
  return (
    <section aria-labelledby="gaps" className="border-y border-line bg-surface py-12 md:py-16">
      <Container className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="space-y-1">
            <h2 id="gaps" className="text-2xl font-bold">Biggest price gaps</h2>
            <p className="text-muted">The same product, priced very differently from one store to the next.</p>
          </div>
          <Link to="/search" className={buttonClass('link', 'md')}>
            Compare all products <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
        {gaps === null && <LoadError what="price gaps" />}
        <ol className="divide-y divide-line border-y border-line">
          {gaps === undefined
            ? Array.from({ length: 4 }, (_, i) => (
                <li key={i} className="py-4">
                  <Skeleton className="h-6" />
                </li>
              ))
            : gaps?.map((g) => (
                <li key={g.product_id} className="grid gap-x-6 gap-y-1 py-4 md:grid-cols-[minmax(0,1fr)_11rem_11rem_9rem] md:items-center">
                  <Link to={`/product/${g.product_id}`} className="font-semibold hover:text-brand hover:underline">
                    {g.title}
                  </Link>
                  <p className="text-sm">
                    <span className="font-bold tabular-nums">{formatPrice(g.lowest_price)}</span>{' '}
                    <span className="text-muted">at {g.lowest_platform}</span>
                  </p>
                  <p className="text-sm">
                    <span className="tabular-nums">{formatPrice(g.highest_price)}</span>{' '}
                    <span className="text-muted">at {g.highest_platform}</span>
                  </p>
                  <p className="text-sm font-semibold md:text-right">
                    <span className="tabular-nums">{formatPrice(g.savings_amount)}</span> less{' '}
                    <span className="font-normal text-muted tabular-nums">({Math.round(g.savings_percent)}%)</span>
                  </p>
                </li>
              ))}
        </ol>
      </Container>
    </section>
  );
}

/* 5. Price history --------------------------------------------------------- */

function PriceHistorySection({ hero, heroMissing }: { hero: HeroData | null | undefined; heroMissing: boolean }) {
  if (heroMissing || hero === null) return null;
  const prices = hero?.priceTrends.flatMap((t) => t.points.map((p) => p.price)) ?? [];
  return (
    <section aria-labelledby="history" className="py-12 md:py-16">
      <Container className="grid gap-8 lg:grid-cols-[1fr_2fr] lg:gap-12">
        <div className="space-y-4">
          <h2 id="history" className="text-2xl font-bold">Today's price is only part of the story</h2>
          <p className="text-muted">
            A "sale" price can be the same as last month's normal price. PricePulse keeps every price it records,
            so you can see whether a price is actually low before you buy.
          </p>
          <p className="text-muted">Each line is one store. The chart shows every price recorded for this product.</p>
          {prices.length > 0 && (
            <dl className="grid grid-cols-2 gap-4 border-t border-line pt-4">
              <div>
                <dt className="text-sm text-muted">Lowest recorded</dt>
                <dd className="text-lg font-bold tabular-nums">{formatPrice(Math.min(...prices))}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">Highest recorded</dt>
                <dd className="text-lg font-bold tabular-nums">{formatPrice(Math.max(...prices))}</dd>
              </div>
            </dl>
          )}
        </div>
        <div className="rounded-card border border-line bg-surface p-4 md:p-6">
          {hero === undefined ? (
            <Skeleton className="aspect-[800/280]" />
          ) : (
            <div className="space-y-4">
              <h3 className="font-semibold">
                <Link to={`/product/${hero.product.id}`} className="hover:text-brand hover:underline">{hero.product.title}</Link>
              </h3>
              <PriceHistoryChart trends={hero.priceTrends} title={hero.product.title} />
            </div>
          )}
        </div>
      </Container>
    </section>
  );
}

/* 6. How it works ------------------------------------------------------------ */

function HowItWorks() {
  const steps = [
    { Icon: Search, title: 'Search', text: 'Type a product, brand or category, or pick one from the suggestions.' },
    { Icon: ArrowLeftRight, title: 'Compare', text: 'See its price at each store side by side, and how that price has changed over time.' },
    { Icon: ShoppingBag, title: 'Buy at the store', text: "Go to the store's own website to buy. PricePulse doesn't sell anything." },
  ];
  return (
    <section id="how-it-works" aria-labelledby="how" className="scroll-mt-4 border-y border-line bg-surface py-12 md:py-16">
      <Container className="space-y-8">
        <h2 id="how" className="text-2xl font-bold">How it works</h2>
        <ol className="grid gap-8 md:grid-cols-3">
          {steps.map(({ Icon, title, text }, i) => (
            <li key={title} className="flex gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                <Icon size={22} aria-hidden />
              </span>
              <div className="space-y-1">
                <h3 className="font-bold">
                  <span className="text-muted">{i + 1}.</span> {title}
                </h3>
                <p className="text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}

/* 7. Recently added ---------------------------------------------------------- */

function RecentlyAdded({ products }: { products: ProductWithBestPrice[] | null | undefined }) {
  if (products && products.length === 0) return null;
  // Newest first: created_at (a date), then id for products added the same day.
  const recent = [...(products ?? [])]
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id - a.id)
    .slice(0, 8);
  return (
    <section aria-labelledby="recent" className="py-12 md:py-16">
      <Container className="space-y-6">
        <h2 id="recent" className="text-2xl font-bold">Recently added</h2>
        {products === null && <LoadError what="recent products" />}
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
          {products === undefined
            ? Array.from({ length: 8 }, (_, i) => (
                <li key={i} className="space-y-2">
                  <Skeleton className="aspect-square" />
                  <Skeleton className="h-4" />
                  <Skeleton className="h-4 w-1/2" />
                </li>
              ))
            : recent.map((p) => (
                <li key={p.id}>
                  <Link to={`/product/${p.id}`} className="group block space-y-2 rounded-card">
                    <ProductImage src={productImageSrc(p)} alt={p.title} width={400} height={400} className="w-full rounded-card border border-line" />
                    <span className="line-clamp-2 block font-semibold leading-snug group-hover:text-brand group-hover:underline">{p.title}</span>
                    <span className="block text-sm text-muted">
                      from <span className="font-bold text-ink tabular-nums">{formatPrice(p.bestPrice.price)}</span> at {p.bestPrice.platform}
                    </span>
                  </Link>
                </li>
              ))}
        </ul>
      </Container>
    </section>
  );
}

/* 8. About -------------------------------------------------------------------- */

function About() {
  return (
    <section id="about" aria-labelledby="about-title" className="scroll-mt-4 border-t border-line bg-surface py-12 md:py-16">
      <Container className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:gap-12">
        <h2 id="about-title" className="text-2xl font-bold">Why I built PricePulse</h2>
        {/* PLACEHOLDER: replace this paragraph with your own words. */}
        <p className="rounded-card border border-dashed border-line-strong p-5 text-muted">
          Placeholder: a few sentences, in your own words, about why you built PricePulse.
        </p>
      </Container>
    </section>
  );
}

/* 9. FAQ ---------------------------------------------------------------------- */

function Faq() {
  const faqs = [
    {
      q: 'Where do the prices come from?',
      a: "The prices on PricePulse are sample data loaded into its database for this project. They are not read live from the stores, so check the price on the store's website before you buy.",
    },
    {
      q: 'How often do prices update?',
      a: "They don't update automatically yet. Each price shows the date it was recorded, so you can see how old it is.",
    },
    {
      q: 'Does PricePulse sell anything?',
      a: "No. PricePulse doesn't sell products or take payments. \"Go to store\" opens the product on the store's own website, and you buy it there.",
    },
    {
      q: 'Is PricePulse connected to the stores?',
      a: 'No. It is an independent project and is not affiliated with any of the stores it lists.',
    },
    {
      q: 'Why do I need an account?',
      a: "You don't, to search and compare. An account saves your searches so you can see them again in your history.",
    },
  ];
  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-4 py-12 md:py-16">
      <Container className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:gap-12">
        <h2 id="faq-title" className="text-2xl font-bold">Questions</h2>
        <div className="divide-y divide-line border-y border-line">
          {faqs.map((f) => (
            <details key={f.q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-control font-semibold">
                {f.q}
                <span aria-hidden className="text-xl text-muted transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}
