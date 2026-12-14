import { Link } from 'react-router';
import { buttonClass } from '../ui/Button';

/** Simple for now; step 4 finishes the 404 page. */
export function NotFoundPage({ what = 'page' }: { what?: 'page' | 'product' }) {
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-20 text-center space-y-4 md:px-6">
      <p className="text-sm font-semibold text-muted">404</p>
      <h1 className="text-2xl font-bold">{what === 'product' ? 'We could not find that product' : 'We could not find that page'}</h1>
      <p className="text-muted">It may have been removed, or the link may be wrong.</p>
      <div className="flex justify-center gap-3">
        <Link to="/" className={buttonClass('primary')}>Go to the home page</Link>
        <Link to="/compare" className={buttonClass('secondary')}>Search products</Link>
      </div>
    </div>
  );
}
