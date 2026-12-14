/**
 * The compare, product, trends and history screens from before the redesign,
 * wired into the router. Steps 3 and 4 replace them; until then they keep
 * their old layout, recoloured to the new palette.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams, useLocation } from 'react-router';
import CompareView from '../components/CompareView';
import ProductDetailView from '../components/ProductDetailView';
import TrendsView from '../components/TrendsView';
import HistoryView from '../components/HistoryView';
import { getProductDetailData } from '../services/productDetailService';
import { BestPrice, PriceTrend, Product, ProductListing } from '../types';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../ui/Button';
import { NotFoundPage } from './NotFoundPage';

function LegacyFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-page text-ink">
      <div className="mx-auto max-w-[700px] px-4 py-6">{children}</div>
    </div>
  );
}

/** A stable number per history entry, so going "back" to a search doesn't run it again. */
function hashKey(key: string): number {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h) + 1;
}

export function ComparePage() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const q = params.get('q') ?? '';
  const nonce = useMemo(() => (q ? hashKey(location.key) : 0), [location.key, q]);
  return (
    <LegacyFrame>
      <CompareView
        onSelectProduct={(id) => navigate(`/product/${id}`)}
        initialQuery={q}
        queryNonce={nonce}
        isAdmin={user?.is_admin === true}
        isLoggedIn={user !== null}
      />
    </LegacyFrame>
  );
}

export function ProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const productId = /^\d+$/.test(id ?? '') ? Number(id) : null;
  const [state, setState] = useState<
    | { status: 'loading' }
    | { status: 'missing' }
    | { status: 'error' }
    | { status: 'ready'; product: Product; listings: ProductListing[]; bestPrice?: BestPrice; priceTrends: PriceTrend[] }
  >({ status: 'loading' });

  useEffect(() => {
    if (productId === null) {
      setState({ status: 'missing' });
      return;
    }
    let cancelled = false;
    setState({ status: 'loading' });
    getProductDetailData(productId)
      .then((data) => !cancelled && setState({ status: 'ready', ...data }))
      .catch((err: { status?: number }) => !cancelled && setState({ status: err?.status === 404 ? 'missing' : 'error' }));
    return () => {
      cancelled = true;
    };
  }, [productId]);

  if (state.status === 'missing') return <NotFoundPage what="product" />;
  return (
    <LegacyFrame>
      {state.status === 'loading' && <p className="py-20 text-center text-sm">Loading product…</p>}
      {state.status === 'error' && (
        <div className="py-20 text-center space-y-4">
          <p className="text-sm">Could not load this product. Please try again.</p>
          <Button variant="secondary" onClick={() => navigate(0)}>Try again</Button>
        </div>
      )}
      {state.status === 'ready' && (
        <ProductDetailView
          key={state.product.id}
          product={state.product}
          listings={state.listings}
          bestPrice={state.bestPrice}
          priceTrends={state.priceTrends}
          onBack={() => (window.history.length > 1 ? navigate(-1) : navigate('/compare'))}
        />
      )}
    </LegacyFrame>
  );
}

export function TrendsPage() {
  const navigate = useNavigate();
  return (
    <LegacyFrame>
      <TrendsView onSelectProduct={(id) => navigate(`/product/${id}`)} />
    </LegacyFrame>
  );
}

export function HistoryPage() {
  const navigate = useNavigate();
  const { user, openAuth } = useAuth();
  if (!user) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-20 text-center space-y-4 md:px-6">
        <h1 className="text-2xl font-bold">Your search history</h1>
        <p className="text-muted">Log in to see the searches you have made.</p>
        <Button onClick={() => openAuth('login')}>Log in</Button>
      </div>
    );
  }
  return (
    <LegacyFrame>
      <HistoryView onSearch={(term) => navigate(`/compare?q=${encodeURIComponent(term)}`)} />
    </LegacyFrame>
  );
}
