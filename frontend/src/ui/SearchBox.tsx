import React, { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Search } from 'lucide-react';
import { getSearchSuggestions } from '../services/searchService';

type Suggestion = { id: number; title: string };

/**
 * Search with suggestions (ARIA combobox). Typing shows matching products;
 * arrow keys move through them, Enter opens the highlighted product, and
 * Enter without a highlight (or the button) searches for the text.
 */
export function SearchBox({ size = 'lg', autoFocus = false, initialText = '' }: { size?: 'md' | 'lg'; autoFocus?: boolean; initialText?: string }) {
  const navigate = useNavigate();
  const [text, setText] = useState(initialText);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const wrapRef = useRef<HTMLFormElement>(null);

  // Ask for suggestions 200ms after typing stops; ignore late answers.
  useEffect(() => {
    const q = text.trim();
    // Don't pop suggestions open for text the page filled in (e.g. "earbuds" on a results page).
    if (q.length < 2 || q === initialText.trim()) {
      setItems([]);
      return;
    }
    let stale = false;
    const timer = setTimeout(() => {
      getSearchSuggestions(q)
        .then((res) => !stale && setItems(res.slice(0, 6)))
        .catch(() => !stale && setItems([]));
    }, 200);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [text]);

  useEffect(() => setActive(-1), [items]);

  // Close the list when focus or a click leaves the search box.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const showList = open && items.length > 0;

  const go = (item?: Suggestion) => {
    setOpen(false);
    if (item) navigate(`/product/${item.id}`);
    else if (text.trim()) navigate(`/search?q=${encodeURIComponent(text.trim())}`);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && items.length) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % items.length);
    } else if (e.key === 'ArrowUp' && items.length) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i <= 0 ? items.length - 1 : i - 1));
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const height = size === 'lg' ? 'h-14 text-base' : 'h-11 text-sm';

  return (
    <form
      ref={wrapRef}
      role="search"
      className="relative"
      onSubmit={(e) => {
        e.preventDefault();
        go(showList && active >= 0 ? items[active] : undefined);
      }}
    >
      <label htmlFor={`${listId}-input`} className="sr-only">
        Search for a product
      </label>
      <div className="flex">
        <div className="relative flex-1">
          <Search size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input
            id={`${listId}-input`}
            type="text"
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
            autoComplete="off"
            autoFocus={autoFocus}
            maxLength={200}
            placeholder="Search a product, brand or category"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            className={`${height} w-full rounded-l-control border border-r-0 border-line-strong bg-surface pl-12 pr-3 text-ink placeholder:text-muted focus:outline-none focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-0`}
          />
        </div>
        <button type="submit" className={`${height} rounded-r-control bg-brand px-5 font-semibold text-surface hover:bg-brand-hover md:px-7`}>
          Search
        </button>
      </div>
      {showList && (
        <ul id={listId} role="listbox" aria-label="Suggested products" className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-card border border-line bg-surface py-1">
          {items.map((item, i) => (
            <li
              key={item.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()} // keep focus in the input
              onClick={() => go(item)}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer px-4 py-2.5 text-sm ${i === active ? 'bg-brand-soft text-ink' : 'text-ink'}`}
            >
              {item.title}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
