import { getCompareData } from '../services/compareService';
import { searchProducts } from '../services/searchService';
import { Product, ProductListing, SearchResult } from '../types';

/**
 * The search page loads the catalogue once (products + every listing, page by
 * page) and filters and sorts it in the browser: fine for a catalogue of tens
 * to a few hundred products, and filters never need new server endpoints.
 *
 * The text query still goes to GET /search, which matches title, brand, slug
 * and category on the server and saves the search to a logged-in user's
 * history. Each query is sent once per session: changing filters, going back,
 * or React's development double-render reuses the same answer, so one search
 * is saved once.
 */
const queryCache = new Map<string, Promise<SearchResult[]>>();

export function searchOnce(q: string): Promise<SearchResult[]> {
  const key = q.trim().toLowerCase();
  let hit = queryCache.get(key);
  if (!hit) {
    hit = searchProducts(q.trim());
    queryCache.set(key, hit);
    hit.catch(() => queryCache.delete(key)); // a failed search can be retried
  }
  return hit;
}

/** On login/logout (history belongs to a user) and after catalogue changes. */
export function resetSearchCache() {
  queryCache.clear();
}

export type Catalogue = { products: Product[]; listings: ProductListing[] };

export async function loadCatalogue(): Promise<Catalogue> {
  const { products, listings } = await getCompareData();
  return { products, listings };
}
