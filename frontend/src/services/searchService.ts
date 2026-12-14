import api from "../api/api";
import { SearchResult } from "../types";
import { invalidateCache } from "./Apicache";

const API_BASE = import.meta.env.VITE_API_BASE_URL;

/**
 * GET /search. When logged in, the server also saves the term to the user's
 * history, so the cached history and dashboard stats are dropped here.
 */
export const searchProducts = async (query: string): Promise<SearchResult[]> => {
  const response = await api.get<SearchResult[]>("/search", { params: { query, limit: 50 } });
  invalidateCache(`${API_BASE}/history/`);
  invalidateCache(`${API_BASE}/dashboard/stats`);
  return response.data;
};

export const getSearchSuggestions = async (
  query: string
): Promise<{ id: number; title: string; slug: string | null }[]> => {
  const response = await api.get("/search/suggestions", { params: { query } });
  return response.data;
};
