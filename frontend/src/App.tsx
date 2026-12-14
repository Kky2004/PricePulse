import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { ToastProvider } from './ui/Toast';
import { AuthProvider } from './auth/AuthContext';
import { AppLayout } from './layout/AppLayout';
import { LandingPage } from './landing/LandingPage';
import { HistoryPage } from './history/HistoryPage';
import { TrendsPage } from './trends/TrendsPage';
import { SearchPage } from './search/SearchPage';
import { ProductPage } from './product/ProductPage';
import { NotFoundPage } from './pages/NotFoundPage';

/** Old /compare links (bookmarks, history) go to the search page with the same query. */
function CompareRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/search${search}`} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route element={<AppLayout />}>
              <Route index element={<LandingPage />} />
              <Route path="search" element={<SearchPage />} />
              <Route path="compare" element={<CompareRedirect />} />
              <Route path="product/:id" element={<ProductPage />} />
              <Route path="trends" element={<TrendsPage />} />
              <Route path="history" element={<HistoryPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
