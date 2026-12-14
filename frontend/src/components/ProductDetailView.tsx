import React, { useMemo, useState } from 'react';
import { Product, ProductListing, BestPrice, PriceTrend } from '../types';
import { formatDateOnly, formatDateTime, formatPrice, joinMeta } from '../utils/format';

interface ProductDetailViewProps {
  product: Product;
  listings?: ProductListing[];
  bestPrice?: BestPrice;
  priceTrends?: PriceTrend[];
  onBack: () => void;
}

/**
 * One product: its current price on each platform and its price history.
 * Shows only what the API returned. Anything unknown (brand, category,
 * rating, seller, image...) is left out rather than filled with a guess.
 */
export default function ProductDetailView({
  product,
  listings = [],
  bestPrice,
  priceTrends = [],
  onBack,
}: ProductDetailViewProps) {
  const [imageFailed, setImageFailed] = useState(false);

  const allPoints = useMemo(() => priceTrends.flatMap((t) => t.points), [priceTrends]);

  // History stats only exist when there is history.
  const stats = useMemo(() => {
    if (!allPoints.length) return null;
    const prices = allPoints.map((p) => p.price);
    return {
      lowest: Math.min(...prices),
      highest: Math.max(...prices),
      average: prices.reduce((a, b) => a + b, 0) / prices.length,
      count: prices.length,
    };
  }, [allPoints]);

  // listings come sorted cheapest first; the first one is the best price row.
  const cheapest = listings[0];
  const primaryListing = cheapest;
  const savingsPct =
    bestPrice && stats && stats.average > 0 ? Math.round(((stats.average - bestPrice.price) / stats.average) * 100) : 0;
  const trackedSince = formatDateOnly(product.created_at);
  const showImage = !!product.image_url && !imageFailed;

  return (
    <div className="space-y-6 pb-16">
      <div className="flex items-center justify-between py-2 border-b border-outline-variant/10">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-bold text-primary bg-primary/10 hover:bg-primary/20 px-3 py-1.5 rounded-lg transition-all"
        >
          <span className="material-symbols-outlined text-sm font-black">arrow_back</span>
          Back to list
        </button>
        {product.brand && (
          <span className="text-[10px] font-extrabold text-on-surface-variant uppercase tracking-widest bg-custom-bg px-2.5 py-1 rounded-md">
            {product.brand}
          </span>
        )}
      </div>

      <section className="bg-white rounded-xl p-5 shadow-sm border border-outline-variant/10 flex flex-col md:flex-row gap-6 items-center">
        <div className="w-full md:w-1/2">
          <div className="aspect-video md:aspect-[4/3] rounded-xl bg-custom-bg p-4 flex items-center justify-center border border-outline-variant/10 overflow-hidden">
            {showImage ? (
              <img
                alt={product.title}
                className="max-h-full max-w-full object-contain mix-blend-multiply"
                src={product.image_url!}
                onError={() => setImageFailed(true)}
              />
            ) : (
              <span className="material-symbols-outlined text-5xl text-outline select-none" aria-label="No image">
                image_not_supported
              </span>
            )}
          </div>
        </div>

        <div className="flex-1 w-full space-y-4">
          {(product.category || trackedSince) && (
            <div className="flex items-center gap-2 flex-wrap">
              {product.category && (
                <span className="bg-primary/10 text-primary text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  {product.category}
                </span>
              )}
              {trackedSince && <span className="text-xs text-on-surface-variant font-medium">Tracked since {trackedSince}</span>}
            </div>
          )}

          <h2 className="text-xl md:text-2xl font-black text-on-surface leading-tight">{product.title}</h2>

          {primaryListing?.rating != null && (
            <div className="flex items-center gap-3">
              <div className="flex text-amber-500 items-center">
                <span className="material-symbols-outlined text-base font-black">star</span>
                <span className="text-xs font-black text-on-surface ml-1">{primaryListing.rating}</span>
              </div>
              {primaryListing.reviews_count != null && (
                <span className="text-xs text-outline font-semibold">
                  ({primaryListing.reviews_count.toLocaleString('en-IN')} reviews on {primaryListing.platform})
                </span>
              )}
            </div>
          )}

          {product.description && <p className="text-xs text-on-surface-variant leading-relaxed">{product.description}</p>}

          <div className="pt-2 flex justify-between items-end border-t border-outline-variant/10">
            {bestPrice ? (
              <div>
                <p className="text-[10px] text-outline font-extrabold uppercase">Lowest price now</p>
                <h3 className="text-2xl font-black text-primary">{formatPrice(bestPrice.price)}</h3>
                <p className="text-[11px] text-on-surface-variant">on {bestPrice.platform}</p>
              </div>
            ) : (
              <p className="text-xs text-on-surface-variant">No prices tracked for this product yet.</p>
            )}
            {savingsPct > 0 && (
              <div className="bg-[#6FCF97]/15 text-[#006b56] px-3 py-1.5 rounded-full font-bold text-xs flex items-center gap-0.5">
                <span className="material-symbols-outlined text-sm">arrow_downward</span>
                {savingsPct}% below its average
              </div>
            )}
          </div>
        </div>
      </section>

      {stats && (
        <section className="grid grid-cols-3 gap-3">
          {[
            ['Lowest recorded', stats.lowest],
            ['Average', stats.average],
            ['Highest recorded', stats.highest],
          ].map(([label, value]) => (
            <div key={label as string} className="bg-white p-4 rounded-xl shadow-sm border border-outline-variant/10 space-y-1">
              <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block">{label}</span>
              <span className="text-base font-black text-on-surface">{formatPrice(Math.round((value as number) * 100) / 100)}</span>
            </div>
          ))}
          <p className="col-span-3 text-[11px] text-gray-400 px-1">
            From {stats.count} recorded price{stats.count === 1 ? '' : 's'} across all platforms.
          </p>
        </section>
      )}

      <section className="space-y-3">
        <h3 className="text-sm font-bold text-white px-1">Marketplace Comparison</h3>
        {listings.length === 0 ? (
          <p className="text-xs text-gray-400 px-1">No marketplace listings yet.</p>
        ) : (
          <div className="bg-white rounded-xl shadow-sm overflow-hidden border border-outline-variant/10 divide-y divide-custom-bg">
            {listings.map((listing) => {
              const isLowest = listing.id === cheapest?.id;
              const meta = joinMeta(
                listing.seller_name,
                listing.stock_status,
                listing.rating != null ? `⭐ ${listing.rating}` : null
              );
              const updated = formatDateTime(listing.recorded_at);
              return (
                <div
                  key={listing.id}
                  className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isLowest ? 'bg-[#6FCF97]/5 border-l-4 border-secondary' : ''}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-custom-bg flex items-center justify-center font-bold text-xs text-primary border border-outline-variant/10 shrink-0">
                      {listing.platform[0]}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-on-surface">{listing.platform}</span>
                        {isLowest && listings.length > 1 && (
                          <span className="bg-secondary text-white text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">Best Price</span>
                        )}
                      </div>
                      {meta && <div className="text-[10px] text-outline mt-0.5 truncate">{meta}</div>}
                      {updated && <div className="text-[10px] text-outline">Updated {updated}</div>}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <p className={`text-base font-black ${isLowest ? 'text-secondary' : 'text-primary'}`}>{formatPrice(listing.price)}</p>
                    {listing.product_url && (
                      <a
                        href={listing.product_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`px-4 py-2 rounded-lg font-bold text-xs transition-all ${isLowest ? 'bg-primary text-white hover:bg-primary-hover' : 'border border-primary text-primary hover:bg-primary/5'}`}
                      >
                        View on {listing.platform}
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
