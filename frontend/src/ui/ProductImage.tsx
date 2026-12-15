import { useState } from 'react';
import { ImageOff } from 'lucide-react';

interface ProductImageProps {
  /** products.image_url (or a category photo path). */
  src: string | null | undefined;
  alt: string;
  width: number;
  height: number;
  /** Above the fold: load eagerly. Everything else lazy-loads. */
  priority?: boolean;
  className?: string;
}

/**
 * Only images we host ourselves (public/images/...) are shown. A remote URL,
 * for example one copied from a store's website, shows the placeholder:
 * we don't hotlink or reuse store photos without permission.
 */
export function localImage(src: string | null | undefined): string | null {
  return src && src.startsWith('/images/') ? src : null;
}

export function ProductImage({ src, alt, width, height, priority = false, className = '' }: ProductImageProps) {
  const [failed, setFailed] = useState(false);
  const usable = localImage(src);

  if (!usable || failed) {
    return (
      <div
        // alt="" means decorative (the title is next to it): hide the placeholder too.
        {...(alt ? { role: 'img', 'aria-label': `${alt} (no photo yet)` } : { 'aria-hidden': true })}
        style={{ aspectRatio: `${width} / ${height}` }}
        className={`flex items-center justify-center bg-page text-line-strong ${className}`}
      >
        <ImageOff size={Math.max(20, Math.min(40, Math.round(Math.min(width, height) / 4)))} aria-hidden strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <img
      src={usable}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(true)}
      className={`object-contain bg-surface ${className}`}
    />
  );
}
