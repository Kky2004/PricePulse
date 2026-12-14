import { NavLink } from 'react-router';
import { LogOut } from 'lucide-react';
import { Logo } from './Logo';
import { useAuth } from '../auth/AuthContext';

const navClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-control px-3 py-2 text-sm font-semibold transition-colors ${
    isActive ? 'bg-surface/15 text-surface' : 'text-surface/85 hover:text-surface hover:bg-surface/10'
  }`;

export function Header() {
  const { user, openAuth, logout } = useAuth();

  return (
    <header className="bg-brand text-surface">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 md:px-6">
        <Logo />

        {/* Desktop navigation; on mobile the bottom tabs take over. */}
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          <NavLink to="/compare" className={navClass}>Compare</NavLink>
          <NavLink to="/trends" className={navClass}>Trends</NavLink>
          {user && <NavLink to="/history" className={navClass}>History</NavLink>}
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <span className="hidden text-sm text-surface/85 lg:inline">{user.full_name}</span>
              <button
                type="button"
                onClick={logout}
                className="inline-flex h-9 items-center gap-2 rounded-control border border-surface/40 px-3 text-sm font-semibold text-surface hover:bg-surface/10"
              >
                <LogOut size={16} aria-hidden />
                Log out
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => openAuth('login')}
              className="inline-flex h-9 items-center rounded-control bg-surface px-4 text-sm font-semibold text-brand hover:bg-brand-soft"
            >
              Log in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
