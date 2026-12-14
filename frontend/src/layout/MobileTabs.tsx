import { NavLink } from 'react-router';
import { ArrowLeftRight, History, Home, LineChart, UserRound } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-semibold ${isActive ? 'text-brand' : 'text-muted'}`;

/** Bottom tab bar, phones only. */
export function MobileTabs() {
  const { user, openAuth } = useAuth();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface md:hidden">
      <NavLink to="/" end className={tabClass}>
        <Home size={22} aria-hidden />
        Home
      </NavLink>
      <NavLink to="/compare" className={tabClass}>
        <ArrowLeftRight size={22} aria-hidden />
        Compare
      </NavLink>
      <NavLink to="/trends" className={tabClass}>
        <LineChart size={22} aria-hidden />
        Trends
      </NavLink>
      {user ? (
        <NavLink to="/history" className={tabClass}>
          <History size={22} aria-hidden />
          History
        </NavLink>
      ) : (
        <button type="button" onClick={() => openAuth('login')} className={tabClass({ isActive: false })}>
          <UserRound size={22} aria-hidden />
          Log in
        </button>
      )}
    </nav>
  );
}
