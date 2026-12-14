// services/compareService.ts

import { Product, ProductListing, BestPrice } from '../types';
import { cachedFetchJson, invalidateCache } from './Apicache';

const API_BASE = import.meta.env.VITE_API_BASE_URL ;

async function fetchJson<T>(path: string, options?: RequestInit): Promise<T> {
  return cachedFetchJson<T>(`${API_BASE}${path}`, options);
}

export function getProducts(): Promise<Product[]> {
  return fetchJson<Product[]>('/products');
}

const LISTINGS_PAGE_SIZE = 100;
const MAX_LISTING_PAGES = 200; // safety stop: 20,000 listings

/**
 * Every listing, fetched page by page (GET /listings?skip=&limit=, ordered by
 * id) until a page comes back short. The server caps one page, so no single
 * request has to return everything.
 */
export async function getAllListings(): Promise<ProductListing[]> {
  const byId = new Map<number, ProductListing>();
  for (let page = 0; page < MAX_LISTING_PAGES; page++) {
    const skip = page * LISTINGS_PAGE_SIZE;
    const batch = await fetchJson<ProductListing[]>(`/listings?skip=${skip}&limit=${LISTINGS_PAGE_SIZE}`);
    // Keyed by id: if a listing is deleted between pages, the next page shifts
    // by one and could repeat a row.
    for (const listing of batch) byId.set(listing.id, listing);
    if (batch.length < LISTINGS_PAGE_SIZE) break;
  }
  return [...byId.values()];
}

function invalidateListingPages() {
  for (let page = 0; page < MAX_LISTING_PAGES; page++) {
    invalidateCache(`${API_BASE}/listings?skip=${page * LISTINGS_PAGE_SIZE}&limit=${LISTINGS_PAGE_SIZE}`);
  }
}

/**
 * Derives one BestPrice entry per product from a flat listings array --
 * avoids making one /best-price network call per product.
 */
export function deriveBestPrices(products: Product[], listings: ProductListing[]): BestPrice[] {
  const byProduct = new Map<number, ProductListing[]>();
  for (const listing of listings) {
    const arr = byProduct.get(listing.product_id) ?? [];
    arr.push(listing);
    byProduct.set(listing.product_id, arr);
  }

  const titleById = new Map(products.map((p) => [p.id, p.title]));

  const result: BestPrice[] = [];
  for (const [productId, productListings] of byProduct.entries()) {
    const cheapest = productListings.reduce((min, l) => (l.price < min.price ? l : min));
    result.push({
      product_id: productId,
      title: titleById.get(productId) ?? '',
      platform: cheapest.platform,
      price: cheapest.price,
      product_url: cheapest.product_url,
      seller_name: cheapest.seller_name,
      stock_status: cheapest.stock_status,
    });
  }
  return result;
}

/** Products, every listing (paged) and the best price per product, in one call. */
export async function getCompareData(): Promise<{
  products: Product[];
  listings: ProductListing[];
  bestPrices: BestPrice[];
}> {
  const [products, listings] = await Promise.all([getProducts(), getAllListings()]);
  const bestPrices = deriveBestPrices(products, listings);
  return { products, listings, bestPrices };
}

/**
 * Admin only (the server returns 403 otherwise). Creates a new product to track. Maps the modal's simple form fields
 * (name, currentPrice, category, store) onto:
 *   POST /products        -> creates the Product record
 *   POST /listings        -> creates its first platform listing/price
 *
 * Two calls because the schema separates "what the product is" from
 * "what it costs on a given platform" -- see app/models.py.
 */
export async function createCustomTrack(data: {
  name: string;
  brand: string;
  currentPrice: number;
  category: string;
  store: string;
  productUrl?: string;
}): Promise<{ product: Product; listing: ProductListing }> {
  const product = await fetchJson<Product>('/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: data.name,
      brand: data.brand,
      category: data.category,
    }),
  });

  const listing = await fetchJson<ProductListing>('/listings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      product_id: product.id,
      platform: data.store,
      price: data.currentPrice,
      product_url: data.productUrl || null,
    }),
  });

  invalidateCache(`${API_BASE}/products`);
  invalidateCache(`${API_BASE}/products/with-best-prices`);
  invalidateListingPages();

  return { product, listing };
}