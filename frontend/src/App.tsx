import { BrowserRouter, Route, Routes } from 'react-router';
import { ToastProvider } from './ui/Toast';
import { AuthProvider } from './auth/AuthContext';
import { AppLayout } from './layout/AppLayout';
import { LandingPage } from './landing/LandingPage';
import { ComparePage, HistoryPage, ProductPage, TrendsPage } from './pages/LegacyPages';
import { NotFoundPage } from './pages/NotFoundPage';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route element={<AppLayout />}>
              <Route index element={<LandingPage />} />
              <Route path="compare" element={<ComparePage />} />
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
