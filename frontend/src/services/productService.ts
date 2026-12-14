import api from "../api/api";
import { Product } from "../types";

const makeSafeProduct = (raw: any): Product => {
  return {
    id:          Number(raw.id),
    title:       raw.title || raw.name || 'Unknown Product',
    // Unknown values stay null; the UI hides them instead of inventing one.
    brand:       raw.brand ?? null,
    category:    raw.category ?? null,
    description: raw.description ?? null,
    image_url:   raw.image_url ?? raw.image ?? null,
    created_at:  raw.created_at ?? null,
    slug:        raw.slug ?? null,
  };
};

export const getAllProducts = async (): Promise<Product[]> => {
  try {
    const response = await api.get('/products');
    const data = response.data;
    if (!data || !Array.isArray(data) || data.length === 0) return [];
    return data.map(makeSafeProduct);
  } catch (err) {
    console.error('❌ Failed to fetch products:', err);
    return [];
  }
};

export const getProductById = async (productId: number): Promise<Product | null> => {
  try {
    const response = await api.get(`/products/${productId}`);
    return makeSafeProduct(response.data);
  } catch (err) {
    console.error(`❌ Failed to fetch product ${productId}:`, err);
    return null;
  }
};

export const createProduct = async (product: {
  title: string;
  category: string;
  image_url: string;
  brand: string;
  description?: string;
}): Promise<Product | null> => {
  try {
    const response = await api.post('/products', product);
    return makeSafeProduct(response.data);
  } catch (err) {
    console.error('❌ Failed to create product:', err);
    return null;
  }
};