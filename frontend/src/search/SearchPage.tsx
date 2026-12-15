import React, { useEffect, useId, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Plus, SlidersHorizontal, X } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Button, buttonClass } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { ProductCard } from '../ui/ProductCard';
import { productImageSrc } from '../images/siteImages';
import { SearchBox } from '../ui/SearchBox';
import { Skeleton } from '../ui/Skeleton';
import { Product, ProductListing, SearchResult } from '../types';
import { formatPrice } from '../utils/format';
import { Catalogue, loadCatalogue, searchOnce } from './searchData';
import { AddProductModal } from './AddProductModal';

type Sort = 'relevance' | 'price-asc' | 'price-desc' | 'gap' | 'newest';
const SORT_LABELS: Record<Sort, string> = {
  relevance: 'Best match',
  'price-asc': 'Price: low to high',
  'price-desc': 'Price: high to low',
  gap: 'Biggest gap between stores',
  newest: 'Newest first',
};

interface Row {
  product: Product;
  /** Listings in the chosen stores, cheapest first. */
  offers: ProductListing[];
  best: ProductListing | null;
  gap: number; // highest minus lowest price across the offers
}

const toNumber = (v: string | null) => (v && /^\d+(\.\d+)?$/.test(v) ? Number(v) : null);

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const q = (params.get('q') ?? '').trim();
  const categories = params.getAll('category');
  const stores = params.getAll('store');
  const min = toNumber(params.get('min'));
  const max = toNumber(params.get('max'));
  const sort: Sort = (Object.keys(SORT_LABELS) as Sort[]).includes(params.get('sort') as Sort)
    ? (params.get('sort') as Sort)
    : q
      ? 'relevance'
      : 'newest';

  const [catalogue, setCatalogue] = useState<Catalogue | null | undefined>(undefined);
  const [reloadKey, setReloadKey] = useState(0);
  const [matches, setMatches] = useState<{ q: string; results: SearchResult[] } | null | undefined>(undefined);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setCatalogue(undefined);
    loadCatalogue()
      .then((c) => !cancelled && setCatalogue(c))
      .catch(() => !cancelled && setCatalogue(null));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (!q) {
      setMatches(undefined);
      return;
    }
    let cancelled = false;
    setMatches(undefined);
    searchOnce(q)
      .then((results) => !cancelled && setMatches({ q, results }))
      .catch(() => !cancelled && setMatches(null));
    return () => {
      cancelled = true;
    };
  }, [q, reloadKey]);

  /** Change some URL parameters; filter changes replace the history entry. */
  const update = (changes: Record<string, string | string[] | null>, replace = true) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      next.delete(key);
      if (Array.isArray(value)) value.forEach((v) => next.append(key, v));
      else if (value) next.set(key, value);
    }
    setParams(next, { replace });
  };
  const toggle = (key: 'category' | 'store', value: string) => {
    const current = params.getAll(key);
    update({ [key]: current.includes(value) ? current.filter((v) => v !== value) : [...current, value] });
  };

  const loading = catalogue === undefined || (q !== '' && matches === undefined);
  const failed = catalogue === null || matches === null;

  // Products matching the text query (or all), in relevance order.
  const base = useMemo<Product[]>(() => {
    if (!catalogue) return [];
    if (!q) return catalogue.products;
    if (!matches) return [];
    const byId = new Map(catalogue.products.map((p) => [p.id, p]));
    return matches.results.map((r) => byId.get(r.product_id)).filter((p): p is Product => !!p);
  }, [catalogue, matches, q]);

  const listingsByProduct = useMemo(() => {
    const map = new Map<number, ProductListing[]>();
    for (const l of catalogue?.listings ?? []) map.set(l.product_id, [...(map.get(l.product_id) ?? []), l]);
    return map;
  }, [catalogue]);

  // Filter options, counted over the text-matched products.
  const categoryOptions = useMemo(() => countBy(base.map((p) => p.category)), [base]);
  const storeOptions = useMemo(
    () => countBy(base.flatMap((p) => [...new Set((listingsByProduct.get(p.id) ?? []).map((l) => l.platform))])),
    [base, listingsByProduct]
  );

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    for (const product of base) {
      if (categories.length && !categories.includes(product.category ?? '')) continue;
      const offers = (listingsByProduct.get(product.id) ?? [])
        .filter((l) => !stores.length || stores.includes(l.platform))
        .sort((a, b) => a.price - b.price);
      const best = offers[0] ?? null;
      // A store or price filter only keeps products that have a matching price.
      if ((stores.length || min !== null || max !== null) && !best) continue;
      if (best && min !== null && best.price < min) continue;
      if (best && max !== null && best.price > max) continue;
      out.push({ product, offers, best, gap: offers.length > 1 ? offers[offers.length - 1].price - offers[0].price : 0 });
    }
    const price = (r: Row) => r.best?.price ?? null;
    const byPrice = (dir: 1 | -1) => (a: Row, b: Row) => {
      const pa = price(a), pb = price(b);
      if (pa === null) return pb === null ? 0 : 1; // no price: always last
      if (pb === null) return -1;
      return (pa - pb) * dir;
    };
    if (sort === 'price-asc') out.sort(byPrice(1));
    if (sort === 'price-desc') out.sort(byPrice(-1));
    if (sort === 'gap') out.sort((a, b) => b.gap - a.gap);
    if (sort === 'newest') out.sort((a, b) => (b.product.created_at ?? '').localeCompare(a.product.created_at ?? '') || b.product.id - a.product.id);
    return out; // 'relevance' keeps the server's order
  }, [base, listingsByProduct, categories.join('|'), stores.join('|'), min, max, sort]);

  const activeCount = categories.length + stores.length + (min !== null || max !== null ? 1 : 0);
  const heading = q ? `Results for “${q}”` : categories.length === 1 ? categories[0] : 'All products';

  const filters = (
    <Filters
      categoryOptions={categoryOptions}
      storeOptions={storeOptions}
      categories={categories}
      stores={stores}
      min={min}
      max={max}
      onToggle={toggle}
      onPrice={(lo, hi) => update({ min: lo, max: hi })}
    />
  );

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 md:px-6 md:py-10">
      <div className="mb-6 max-w-2xl">
        <SearchBox size="md" key={q} initialText={q} />
      </div>

      <div className="grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside aria-label="Filters" className="hidden lg:block">
          {filters}
        </aside>

        <section aria-labelledby="results-heading" className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 id="results-heading" className="text-2xl font-bold">{heading}</h1>
              {!loading && !failed && (
                <p className="text-sm text-muted" aria-live="polite">
                  {rows.length} {rows.length === 1 ? 'product' : 'products'}
                </p>
              )}
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {user?.is_admin && (
                <Button variant="secondary" size="md" onClick={() => setAdding(true)}>
                  <Plus size={16} aria-hidden />
                  Add product
                </Button>
              )}
              <Button variant="secondary" className="lg:hidden" onClick={() => setSheetOpen(true)}>
                <SlidersHorizontal size={16} aria-hidden />
                Filters{activeCount > 0 && ` (${activeCount})`}
              </Button>
              <label className="flex min-w-0 flex-1 items-center gap-2 text-sm sm:flex-none">
                <span aria-hidden className="hidden text-muted sm:inline">Sort by</span>
                <select
                  aria-label="Sort by"
                  value={sort}
                  onChange={(e) => update({ sort: e.target.value })}
                  className="h-10 w-full min-w-0 rounded-control border border-line-strong bg-surface px-2 text-sm text-ink sm:w-auto"
                >
                  {(Object.keys(SORT_LABELS) as Sort[])
                    .filter((s) => s !== 'relevance' || q)
                    .map((s) => (
                      <option key={s} value={s}>
                        {SORT_LABELS[s]}
                      </option>
                    ))}
                </select>
              </label>
            </div>
          </div>

          {(q || activeCount > 0) && (
            <ul aria-label="Active filters" className="flex flex-wrap gap-2">
              {q && <Chip label={`“${q}”`} onRemove={() => update({ q: null, sort: null }, false)} />}
              {categories.map((c) => <Chip key={c} label={c} onRemove={() => toggle('category', c)} />)}
              {stores.map((s) => <Chip key={s} label={s} onRemove={() => toggle('store', s)} />)}
              {(min !== null || max !== null) && (
                <Chip
                  label={min !== null && max !== null ? `${formatPrice(min)} to ${formatPrice(max)}` : min !== null ? `From ${formatPrice(min)}` : `Up to ${formatPrice(max!)}`}
                  onRemove={() => update({ min: null, max: null })}
                />
              )}
              {activeCount > 1 && (
                <li>
                  <Button variant="link" size="sm" onClick={() => update({ category: null, store: null, min: null, max: null })}>
                    Clear filters
                  </Button>
                </li>
              )}
            </ul>
          )}

          {failed ? (
            <div className="space-y-3 rounded-card border border-line bg-surface p-6">
              <p className="font-semibold">Could not load products.</p>
              <p className="text-sm text-muted">Check your connection, then try again.</p>
              <Button variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>Try again</Button>
            </div>
          ) : loading ? (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4" aria-label="Loading products">
              {Array.from({ length: 8 }, (_, i) => (
                <li key={i} className="space-y-2">
                  <Skeleton className="aspect-square" />
                  <Skeleton className="h-4" />
                  <Skeleton className="h-4 w-1/2" />
                </li>
              ))}
            </ul>
          ) : rows.length === 0 ? (
            <EmptyState q={q} hasFilters={activeCount > 0} onClear={() => update({ category: null, store: null, min: null, max: null })} />
          ) : (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
              {rows.map(({ product, offers, best }) => (
                <li key={product.id}>
                  <ProductCard
                    id={product.id}
                    title={product.title}
                    brand={product.brand}
                    category={product.category}
                    imageUrl={productImageSrc(product)}
                    price={best?.price ?? null}
                    platform={best?.platform ?? null}
                    storeCount={new Set(offers.map((o) => o.platform)).size}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <Modal open={sheetOpen} onClose={() => setSheetOpen(false)} title="Filters" variant="sheet">
        {filters}
        <Button className="w-full" onClick={() => setSheetOpen(false)}>
          Show {rows.length} {rows.length === 1 ? 'product' : 'products'}
        </Button>
      </Modal>

      {user?.is_admin && (
        <AddProductModal
          open={adding}
          onClose={() => setAdding(false)}
          categories={categoryOptions.map(([c]) => c)}
          stores={storeOptions.map(([s]) => s)}
          onAdded={() => setReloadKey((k) => k + 1)}
        />
      )}
    </div>
  );
}

/** [value, count] pairs, most common first; nulls dropped. */
function countBy(values: (string | null)[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onRemove}
        className="inline-flex h-8 items-center gap-1.5 rounded-control border border-line-strong bg-surface px-3 text-sm hover:border-ink"
      >
        {label}
        <X size={14} aria-hidden />
        <span className="sr-only">(remove filter)</span>
      </button>
    </li>
  );
}

interface FiltersProps {
  categoryOptions: [string, number][];
  storeOptions: [string, number][];
  categories: string[];
  stores: string[];
  min: number | null;
  max: number | null;
  onToggle: (key: 'category' | 'store', value: string) => void;
  onPrice: (min: string | null, max: string | null) => void;
}

function Filters({ categoryOptions, storeOptions, categories, stores, min, max, onToggle, onPrice }: FiltersProps) {
  // The filters render twice (desktop sidebar and mobile sheet), so ids must be unique.
  const uid = useId();
  const [lo, setLo] = useState(min?.toString() ?? '');
  const [hi, setHi] = useState(max?.toString() ?? '');
  useEffect(() => {
    setLo(min?.toString() ?? '');
    setHi(max?.toString() ?? '');
  }, [min, max]);

  return (
    <div className="space-y-6">
      <CheckGroup legend="Category" options={categoryOptions} selected={categories} onToggle={(v) => onToggle('category', v)} />
      <CheckGroup legend="Store" options={storeOptions} selected={stores} onToggle={(v) => onToggle('store', v)} />
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          onPrice(lo.trim() || null, hi.trim() || null);
        }}
      >
        <fieldset className="space-y-2">
          <legend className="text-sm font-bold">Price (₹)</legend>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor={`${uid}-min`}>Minimum price</label>
            <input id={`${uid}-min`} inputMode="numeric" pattern="[0-9]*" placeholder="Min" value={lo} onChange={(e) => setLo(e.target.value.replace(/\D/g, ''))}
              className="h-10 w-full min-w-0 rounded-control border border-line-strong bg-surface px-2 text-sm" />
            <span aria-hidden className="text-muted">to</span>
            <label className="sr-only" htmlFor={`${uid}-max`}>Maximum price</label>
            <input id={`${uid}-max`} inputMode="numeric" pattern="[0-9]*" placeholder="Max" value={hi} onChange={(e) => setHi(e.target.value.replace(/\D/g, ''))}
              className="h-10 w-full min-w-0 rounded-control border border-line-strong bg-surface px-2 text-sm" />
          </div>
        </fieldset>
        <Button type="submit" variant="secondary" size="sm">Apply price</Button>
      </form>
    </div>
  );
}

function CheckGroup({ legend, options, selected, onToggle }: { legend: string; options: [string, number][]; selected: string[]; onToggle: (v: string) => void }) {
  if (options.length === 0) return null;
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-bold">{legend}</legend>
      <ul className="space-y-1">
        {options.map(([value, count]) => (
          <li key={value}>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-control py-1 text-sm">
              <input type="checkbox" checked={selected.includes(value)} onChange={() => onToggle(value)} className="h-4 w-4 accent-brand" />
              <span className="flex-1">{value}</span>
              <span className="text-muted tabular-nums">{count}</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

function EmptyState({ q, hasFilters, onClear }: { q: string; hasFilters: boolean; onClear: () => void }) {
  return (
    <div className="space-y-3 rounded-card border border-line bg-surface p-6">
      <p className="font-semibold">{q ? `No products match “${q}”${hasFilters ? ' with these filters' : ''}.` : 'No products match these filters.'}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
        {hasFilters && <li>Remove a filter, or clear them all.</li>}
        {q && <li>Check the spelling, or search for a brand or category instead.</li>}
      </ul>
      <div className="flex flex-wrap gap-3">
        {hasFilters && <Button variant="secondary" onClick={onClear}>Clear filters</Button>}
        <Link to="/search" className={buttonClass('link')}>Browse all products</Link>
      </div>
    </div>
  );
}
