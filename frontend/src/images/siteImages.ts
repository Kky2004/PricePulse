import { CATEGORY_IMAGES, PRODUCT_IMAGES } from './manifest';
import { localImage } from '../ui/ProductImage';

// Only files that exist are requested (the manifest lists them), so a product
// without a photo shows the placeholder straight away instead of logging a 404.
const products = new Set(PRODUCT_IMAGES);
const categories = new Set(CATEGORY_IMAGES);

/** "Smart Home" -> "smart-home": the same rule the image script uses. */
export const imageSlug = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/**
 * A product's photo: its own image_url if that's one of our files, otherwise
 * /images/products/<slug>.webp if that file exists, otherwise null (placeholder).
 */
export function productImageSrc(p: { image_url?: string | null; slug?: string | null }): string | null {
  const own = localImage(p.image_url);
  if (own) return own;
  return p.slug && products.has(p.slug) ? `/images/products/${p.slug}.webp` : null;
}

/** /images/categories/<category-slug>.webp if that file exists, otherwise null. */
export function categoryImageSrc(category: string): string | null {
  const slug = imageSlug(category);
  return categories.has(slug) ? `/images/categories/${slug}.webp` : null;
}
