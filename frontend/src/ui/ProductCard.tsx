import { Link } from 'react-router';
import { ProductImage } from './ProductImage';
import { formatPrice, joinMeta } from '../utils/format';

interface ProductCardProps {
  id: number;
  title: string;
  brand: string | null;
  category: string | null;
  imageUrl: string | null | undefined;
  /** Cheapest price and where; null when there is no price yet. */
  price: number | null;
  platform: string | null;
  storeCount: number;
}

/** Image-led product tile for grids (search results, similar products). */
export function ProductCard({ id, title, brand, category, imageUrl, price, platform, storeCount }: ProductCardProps) {
  const meta = joinMeta(brand, category);
  return (
    <Link to={`/product/${id}`} className="group block h-full space-y-2 rounded-card">
      <ProductImage src={imageUrl} alt={title} width={400} height={400} className="w-full rounded-card border border-line" />
      <span className="line-clamp-2 block font-semibold leading-snug group-hover:text-brand group-hover:underline">{title}</span>
      {meta && <span className="block text-sm text-muted">{meta}</span>}
      {price !== null && platform ? (
        <span className="block">
          <span className="text-lg font-bold tabular-nums">{formatPrice(price)}</span>{' '}
          <span className="text-sm text-muted">at {platform}</span>
        </span>
      ) : (
        <span className="block text-sm text-muted">No prices yet</span>
      )}
      {storeCount > 1 && <span className="block text-sm text-muted">Compare {storeCount} stores</span>}
    </Link>
  );
}
