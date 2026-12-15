

import { SearchHistoryItem } from '../types';
import { cachedFetchJson, invalidateCache } from './Apicache';

const API_BASE = import.meta.env.VITE_API_BASE_URL  ;

async function fetchJson<T>(path: string, options?: RequestInit): Promise<T> {
  return cachedFetchJson<T>(`${API_BASE}${path}`, options);
}

/** Raw search log -- matches GET /history/ exactly. */
export function getSearchHistory(): Promise<SearchHistoryItem[]> {
  // Always fresh: searches are saved by the server (GET /search), not through this module.
  invalidateCache(`${API_BASE}/history/`);
  return fetchJson<SearchHistoryItem[]>('/history/');
}


/** Deletes one entry from the search log -- matches DELETE /history/{id}. */
export async function deleteSearchHistoryItem(id: number): Promise<void> {
  await fetchJson(`/history/${id}`, { method: 'DELETE' });
  invalidateCache(`${API_BASE}/history/`);
}