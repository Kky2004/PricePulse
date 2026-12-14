/**
 * Category photos that exist in public/images/categories/. Add a line when you
 * add a photo (WebP, 600x450), and credit it in CREDITS.md. Categories without
 * a photo show the neutral placeholder.
 */
const CATEGORY_IMAGES: Record<string, string> = {
  // phones: '/images/categories/phones.webp',
};

export const categoryImage = (category: string) => CATEGORY_IMAGES[category.trim().toLowerCase()] ?? null;
