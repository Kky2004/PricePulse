import type React from 'react';

/**
 * A product image that fails to load is hidden, not swapped for a stock photo
 * of some other product.
 */
export function handleImageError(e: React.SyntheticEvent<HTMLImageElement, Event>) {
  e.currentTarget.onerror = null; // never loop
  e.currentTarget.style.visibility = 'hidden';
}
