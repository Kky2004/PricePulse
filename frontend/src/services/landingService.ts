import { cachedFetchJson } from './Apicache';
import { ProductWithBestPrice } from '../types';
import type { DashboardDeal } from './dashboardService';

const API_BASE = import.meta.env.VITE_API_BASE_URL;
const get = <T,>(path: string) => cachedFetchJson<T>(`${API_BASE}${path}`);

/** Products whose price differs most between stores (GET /dashboard/best-deals). */
export const getBiggestGaps = (limit = 6) => get<DashboardDeal[]>(`/dashboard/best-deals?limit=${limit}`);

/** Categories with product counts (GET /dashboard/category-summary). */
export const getCategories = () =>
  get<{ category: string | null; product_count: number }[]>('/dashboard/category-summary');

/** Products that have at least one price, with their cheapest one. */
export const getPricedProducts = () => get<ProductWithBestPrice[]>('/products/with-best-prices');
