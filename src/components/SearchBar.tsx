import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Icon } from './ui/Icon';
import { useTypingEffect } from '../hooks/useTypingEffect';
import { SEARCH_KEYWORDS } from '../constants/search';
import { useProductCatalog } from '../context/ProductContext';
import { useProductModal } from '../context/ProductModalContext';
import type { Product } from '../types/product';

const MAX_RESULTS = 8;

interface SearchBarProps {
  /**
   * `mobile`: full-width bar shown under the navbar on small screens.
   * `desktop`: compact pill that lives inside the navbar on md+ screens.
   */
  variant: 'mobile' | 'desktop';
  /** Navbar turns maroon while the mega-menu is open; the desktop field adapts. */
  onDarkBackground?: boolean;
}

/** Every word in the query must appear somewhere in the product's searchable text. */
function matchesQuery(p: Product, q: string): boolean {
  const haystack = [p.name, p.category, p.subcategory, p.tag, p.gender]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return q
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word) || (word.endsWith('s') && haystack.includes(word.slice(0, -1))));
}

export function SearchBar({ variant, onDarkBackground = false }: SearchBarProps) {
  const typedText = useTypingEffect(SEARCH_KEYWORDS);
  const { activeProducts } = useProductCatalog();
  const { openProductModal } = useProductModal();
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const trimmed = query.trim().toLowerCase();
  const allMatches = useMemo(
    () => (trimmed ? activeProducts.filter((p) => matchesQuery(p, trimmed)) : []),
    [trimmed, activeProducts]
  );
  const results = allMatches.slice(0, MAX_RESULTS);

  const selectProduct = (item: Product) => {
    openProductModal({ ...item });
    setIsOpen(false);
    setQuery('');
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIsOpen(true);
      setHighlighted((i) => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlighted((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = results[highlighted] ?? results[0];
      if (target) selectProduct(target);
    }
  };

  const isDesktop = variant === 'desktop';
  const showDropdown = isOpen;

  const inputClass = isDesktop
    ? `h-10 w-full rounded-full pl-10 pr-9 text-sm transition-colors focus:outline-none ${
        onDarkBackground
          ? 'bg-white/15 text-white placeholder:text-white/70 focus:bg-white focus:text-gray-900 focus:placeholder:text-gray-400'
          : 'bg-gray-100 text-gray-900 placeholder:text-gray-500 hover:bg-gray-200/70 focus:bg-white focus:ring-2 focus:ring-primary/30'
      }`
    : 'h-11 w-full rounded-full border border-neutral-200/80 bg-neutral-50 pl-11 pr-11 text-sm text-gray-900 shadow-2xs placeholder:text-gray-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/30';

  return (
    <div
      ref={containerRef}
      className={
        isDesktop
          ? 'relative hidden md:block w-40 lg:w-56 xl:w-72'
          : 'relative z-30 border-b border-neutral-200/80 bg-white px-4 py-3 md:hidden'
      }
    >
      <div className="relative flex items-center">
        <Icon
          name="search"
          className={`pointer-events-none absolute z-10 h-[18px] w-[18px] ${isDesktop ? 'left-3.5' : 'left-4'} ${
            isDesktop && onDarkBackground && !isOpen ? 'text-white/80' : 'text-gray-400'
          }`}
        />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-label="Search footwear"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={results.length && showDropdown ? `${listboxId}-${highlighted}` : undefined}
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlighted(0);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={isDesktop ? 'Search footwear' : `Search for ${typedText}|`}
          className={`${inputClass} [&::-webkit-search-cancel-button]:hidden`}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className={`absolute ${isDesktop ? 'right-2.5' : 'right-3'} flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-200 hover:text-gray-700`}
          >
            <Icon name="close" className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {showDropdown && (
        <div
          className={`qv-panel absolute z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-neutral-200/80 bg-white text-gray-900 shadow-2xl ${
            isDesktop ? 'right-0 w-[min(400px,90vw)]' : 'inset-x-4 top-full'
          }`}
        >
          {trimmed ? (
            results.length > 0 ? (
              <div className="p-2">
                <div className="px-3 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  {allMatches.length > MAX_RESULTS
                    ? `Top ${MAX_RESULTS} of ${allMatches.length} matches`
                    : `${allMatches.length} ${allMatches.length === 1 ? 'match' : 'matches'}`}
                </div>
                <ul id={listboxId} role="listbox" aria-label="Search results" className="space-y-0.5">
                  {results.map((item, idx) => (
                    <li
                      key={item.id}
                      id={`${listboxId}-${idx}`}
                      role="option"
                      aria-selected={idx === highlighted}
                      onMouseEnter={() => setHighlighted(idx)}
                      onClick={() => selectProduct(item)}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl p-2 transition-colors ${
                        idx === highlighted ? 'bg-neutral-100' : 'hover:bg-neutral-50'
                      }`}
                    >
                      <img
                        src={item.img}
                        alt=""
                        className="h-12 w-12 shrink-0 rounded-xl bg-neutral-100 object-contain"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-gray-900">{item.name}</p>
                        <p className="truncate text-[11px] text-gray-500">
                          {item.subcategory || item.category}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-gray-900">₹{item.price.toLocaleString('en-IN')}</p>
                        {item.rating ? (
                          <p className="flex items-center justify-end gap-0.5 text-[10px] font-bold text-amber-500">
                            <Icon name="star" filled className="h-3 w-3" />
                            {item.rating}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="p-6 text-center">
                <p className="text-sm font-semibold text-gray-900">No footwear found for “{query.trim()}”</p>
                <p className="mt-1 text-xs text-gray-500">Try “mojari”, “loafer” or “heels”.</p>
              </div>
            )
          ) : (
            <div className="p-4">
              <p className="mb-2.5 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Popular searches
              </p>
              <div className="flex flex-wrap gap-2">
                {SEARCH_KEYWORDS.slice(0, 6).map((kw) => (
                  <button
                    key={kw}
                    type="button"
                    onClick={() => {
                      setQuery(kw);
                      setHighlighted(0);
                      inputRef.current?.focus();
                    }}
                    className="cursor-pointer rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 transition-colors hover:border-primary hover:text-primary"
                  >
                    {kw}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
