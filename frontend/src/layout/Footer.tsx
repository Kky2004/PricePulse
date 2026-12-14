import { Link } from 'react-router';
import { Github } from 'lucide-react';
import { Logo } from './Logo';

export function Footer() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-[1200px] gap-8 px-4 py-10 md:grid-cols-[2fr_1fr_1fr] md:px-6">
        <div className="space-y-3">
          <Logo tone="dark" />
          <p className="max-w-sm text-sm text-muted">
            PricePulse is an independent project. It is not affiliated with, endorsed by or paid by any of the
            stores whose prices it shows.
          </p>
        </div>
        <nav aria-label="Footer" className="space-y-2 text-sm">
          <h2 className="font-bold text-ink">Explore</h2>
          <ul className="space-y-2">
            <li><Link className="text-muted hover:text-brand hover:underline" to="/compare">Compare prices</Link></li>
            <li><Link className="text-muted hover:text-brand hover:underline" to="/trends">Price trends</Link></li>
            <li><Link className="text-muted hover:text-brand hover:underline" to="/#how-it-works">How it works</Link></li>
            <li><Link className="text-muted hover:text-brand hover:underline" to="/#faq">FAQ</Link></li>
          </ul>
        </nav>
        <div className="space-y-2 text-sm">
          <h2 className="font-bold text-ink">Project</h2>
          <ul className="space-y-2">
            <li><Link className="text-muted hover:text-brand hover:underline" to="/#about">About</Link></li>
            <li>
              <a
                className="inline-flex items-center gap-1.5 text-muted hover:text-brand hover:underline"
                href="https://github.com/Kky2004/PricePulse"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Github size={16} aria-hidden />
                Source on GitHub
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-[1200px] px-4 py-4 text-xs text-muted md:px-6">
          Prices shown are sample data for this project. Always check the price on the store's website before buying.
        </p>
      </div>
    </footer>
  );
}
