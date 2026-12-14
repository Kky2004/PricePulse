

import { authHeaders } from '../api/authToken';

const cache = new Map<string, Promise<any>>();

/** A failed request: the HTTP status and the server's {detail} message, if any. */
export class ApiError extends Error {
  constructor(public status: number, public detail: string | null, url: string) {
    super(detail ?? `Request failed: ${url} (${status})`);
  }
}


export async function cachedFetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  // Only cache simple GETs. Anything with a body (POST/PUT/DELETE) always
  // goes to the network, since caching writes would be actively wrong.
  const isGet = !options || !options.method || options.method.toUpperCase() === 'GET';

  if (isGet && cache.has(url)) {
    return cache.get(url) as Promise<T>;
  }

  const headers = { ...authHeaders(), ...(options?.headers as Record<string, string> | undefined) };
  const promise = fetch(url, { ...options, headers }).then(async (res) => {
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new ApiError(res.status, typeof body?.detail === 'string' ? body.detail : null, url);
    }
    return res.status === 204 ? undefined : res.json();
  });

  if (isGet) {
    cache.set(url, promise);
    // If the request fails, remove it from cache so a later retry
    // doesn't just replay the same rejected promise forever.
    promise.catch(() => cache.delete(url));
  }

  return promise;
}

/** Manually clear one cached URL (e.g. after creating/editing something). */
export function invalidateCache(url: string) {
  cache.delete(url);
}

/** Clear the entire cache -- e.g. wire to a manual "Refresh" button. */
export function clearAllCache() {
  cache.clear();
}