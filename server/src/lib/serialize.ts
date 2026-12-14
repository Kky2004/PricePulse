// Turn database rows into API JSON. Keys and nesting match what the FastAPI
// backend returned (snake_case), so the frontend doesn't change.
import type { Product, ProductListing } from "../generated/prisma/client.js";

/** timestamp columns hold UTC wall-clock time; returned as ISO 8601 with Z. */
export const isoDateTime = (d: Date | null) => (d ? d.toISOString() : null);

/** DATE columns come back as UTC midnight; return just YYYY-MM-DD, like FastAPI did. */
export const isoDate = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function productOut(p: Product) {
  return {
    id: p.id,
    title: p.title,
    brand: p.brand,
    category: p.category,
    description: p.description,
    image_url: p.image_url,
    created_at: isoDate(p.created_at),
    slug: p.slug,
  };
}

export function listingOut(l: ProductListing) {
  return {
    id: l.id,
    product_id: l.product_id,
    platform: l.platform,
    price: l.price,
    rating: l.rating,
    reviews_count: l.reviews_count,
    stock_status: l.stock_status,
    product_url: l.product_url,
    seller_name: l.seller_name,
    recorded_at: isoDateTime(l.recorded_at),
  };
}

export function bestPriceOut(product: Pick<Product, "id" | "title">, cheapest: ProductListing) {
  return {
    product_id: product.id,
    title: product.title,
    platform: cheapest.platform,
    price: cheapest.price,
    product_url: cheapest.product_url,
    seller_name: cheapest.seller_name,
    stock_status: cheapest.stock_status,
  };
}

export function listingWithProductOut(l: ProductListing & { product: Product }) {
  return { ...listingOut(l), product: productOut(l.product) };
}

export function pricePointOut(h: { price: number; recorded_at: Date | null }) {
  return { price: h.price, recorded_at: isoDateTime(h.recorded_at) };
}

export function priceHistoryOut(h: { id: number; product_listing_id: number; price: number; recorded_at: Date | null }) {
  return { id: h.id, product_listing_id: h.product_listing_id, price: h.price, recorded_at: isoDateTime(h.recorded_at) };
}

export function searchHistoryOut(s: { id: number; product_name: string; searched_at: Date | null }) {
  return { id: s.id, product_name: s.product_name, searched_at: isoDateTime(s.searched_at) };
}
