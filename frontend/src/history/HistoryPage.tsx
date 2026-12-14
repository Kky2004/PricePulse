import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { History, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { deleteSearchHistoryItem, getSearchHistory } from '../services/historyServices';
import { ApiError } from '../services/Apicache';
import { SearchHistoryItem } from '../types';
import { Button, buttonClass } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';
import { TextField } from '../ui/TextField';
import { useToast } from '../ui/Toast';

const searchLink = (term: string) => `/search?q=${encodeURIComponent(term)}`;
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** "Today", "Yesterday" or "12 Dec 2026", in the viewer's time zone. */
function dayLabel(iso: string | null): string {
  if (!iso) return 'Date not recorded';
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (dayKey(d) === dayKey(today)) return 'Today';
  if (dayKey(d) === dayKey(yesterday)) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

const timeOf = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : null;

export function HistoryPage() {
  const { user, openAuth } = useAuth();
  if (!user) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-4 px-4 py-20 text-center md:px-6">
        <History size={32} aria-hidden className="mx-auto text-muted" />
        <h1 className="text-2xl font-bold">Your search history</h1>
        <p className="text-muted">Log in to see the searches you have made. Searches are only saved while you are logged in.</p>
        <Button onClick={() => openAuth('login')}>Log in</Button>
      </div>
    );
  }
  return <HistoryList key={user.user_id} />;
}

function HistoryList() {
  const { openAuth } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState<SearchHistoryItem[] | null>(null);
  const [error, setError] = useState<'expired' | 'failed' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    let cancelled = false;
    setError(null);
    getSearchHistory()
      .then((data) => !cancelled && setItems(data))
      .catch((err) => !cancelled && setError(err instanceof ApiError && err.status === 401 ? 'expired' : 'failed'));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (items ?? []).filter((i) => !q || i.product_name.toLowerCase().includes(q));
  }, [items, filter]);

  // Newest first (the API order), grouped by day.
  const groups = useMemo(() => {
    const out: { label: string; items: SearchHistoryItem[] }[] = [];
    for (const item of visible) {
      const label = dayLabel(item.searched_at);
      if (out.at(-1)?.label === label) out.at(-1)!.items.push(item);
      else out.push({ label, items: [item] });
    }
    return out;
  }, [visible]);

  const mostSearched = useMemo(() => {
    const counts = new Map<string, { term: string; n: number }>();
    for (const i of items ?? []) {
      const key = i.product_name.toLowerCase();
      counts.set(key, { term: counts.get(key)?.term ?? i.product_name, n: (counts.get(key)?.n ?? 0) + 1 });
    }
    const top = [...counts.values()].sort((a, b) => b.n - a.n)[0];
    return top && top.n > 1 ? top : null; // "most searched" means nothing if everything was searched once
  }, [items]);

  const remove = async (item: SearchHistoryItem) => {
    // Remove at once; put it back if the server refuses.
    setItems((cur) => cur?.filter((i) => i.id !== item.id) ?? cur);
    try {
      await deleteSearchHistoryItem(item.id);
      toast('success', `Removed “${item.product_name}” from your history.`);
    } catch {
      setItems((cur) => (cur ? [...cur, item].sort((a, b) => (b.searched_at ?? '').localeCompare(a.searched_at ?? '')) : cur));
      toast('error', `Could not remove “${item.product_name}”. Try again.`);
    }
  };

  return (
    <div className="mx-auto max-w-[800px] space-y-8 px-4 py-8 md:px-6 md:py-12">
      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold tracking-tight">Search history</h1>
        <p className="text-muted">Searches you made while logged in. Only you can see them.</p>
      </header>

      {error === 'expired' ? (
        <div className="space-y-4 rounded-card border border-line bg-surface p-6">
          <p>Your session has ended. Log in again to see your history.</p>
          <Button onClick={() => openAuth('login')}>Log in</Button>
        </div>
      ) : error ? (
        <div className="space-y-4 rounded-card border border-line bg-surface p-6">
          <p role="alert">Could not load your search history. Check your connection, then try again.</p>
          <Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>Try again</Button>
        </div>
      ) : items === null ? (
        <div aria-busy="true" aria-label="Loading your history" className="space-y-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="space-y-4 rounded-card border border-line bg-surface p-8 text-center">
          <Search size={28} aria-hidden className="mx-auto text-muted" />
          <h2 className="text-xl font-bold">No searches yet</h2>
          <p className="text-muted">Search for a product and it will appear here, so you can run it again later.</p>
          <Link to="/search" className={buttonClass('primary')}>Browse products</Link>
        </div>
      ) : (
        <>
          <dl className="flex flex-wrap gap-x-8 gap-y-3 border-y border-line py-4 text-sm">
            <div>
              <dt className="text-muted">Searches</dt>
              <dd className="text-lg font-bold tabular-nums">{items.length}</dd>
            </div>
            {mostSearched && (
              <div className="min-w-0">
                <dt className="text-muted">Most searched</dt>
                <dd className="truncate text-lg font-bold">
                  {mostSearched.term} <span className="text-sm font-normal text-muted">({mostSearched.n} times)</span>
                </dd>
              </div>
            )}
            {items[0].searched_at && (
              <div>
                <dt className="text-muted">Last search</dt>
                <dd className="text-lg font-bold">{dayLabel(items[0].searched_at)}, {timeOf(items[0].searched_at)}</dd>
              </div>
            )}
          </dl>

          {items.length > 5 && (
            <TextField label="Filter your history" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} />
          )}

          {visible.length === 0 ? (
            <p className="text-muted">
              No searches match “{filter.trim()}”.{' '}
              <button type="button" className="font-semibold text-brand hover:underline" onClick={() => setFilter('')}>Clear filter</button>
            </p>
          ) : (
            <div className="space-y-6">
              {groups.map((g) => (
                <section key={g.label} aria-label={g.label} className="space-y-2">
                  <h2 className="text-sm font-semibold text-muted">{g.label}</h2>
                  <ul className="divide-y divide-line rounded-card border border-line bg-surface">
                    {g.items.map((item) => (
                      <li key={item.id} className="flex items-center gap-3 px-4 py-3">
                        <Link to={searchLink(item.product_name)} className="group flex min-w-0 flex-1 items-center gap-3 rounded-control">
                          <Search size={16} aria-hidden className="shrink-0 text-muted" />
                          <span className="min-w-0 flex-1 truncate font-semibold group-hover:text-brand group-hover:underline">{item.product_name}</span>
                          <span className="shrink-0 text-sm text-muted tabular-nums">{timeOf(item.searched_at)}</span>
                          <span className="sr-only">Search again</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => remove(item)}
                          aria-label={`Remove “${item.product_name}” from history`}
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-control text-muted hover:bg-page hover:text-rise"
                        >
                          <Trash2 size={16} aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
