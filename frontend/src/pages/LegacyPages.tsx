/**
 * The trends and history screens from before the redesign,
 * wired into the router. Step 4 replaces them; until then they keep
 * their old layout, recoloured to the new palette.
 */
import React from 'react';
import { useNavigate } from 'react-router';
import TrendsView from '../components/TrendsView';
import HistoryView from '../components/HistoryView';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../ui/Button';

function LegacyFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-page text-ink">
      <div className="mx-auto max-w-[700px] px-4 py-6">{children}</div>
    </div>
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
      <HistoryView onSearch={(term) => navigate(`/search?q=${encodeURIComponent(term)}`)} />
    </LegacyFrame>
  );
}
