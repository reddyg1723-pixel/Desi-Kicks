import { useEffect, useRef } from 'react';
import { Icon } from './ui/Icon';
import type { CollectionFilterState, PriceBucket } from '../lib/collectionFilters';

export interface FilterFacets {
  subcategories: { value: string; count: number }[];
  sizes: { value: string; count: number }[];
  prices: { bucket: PriceBucket; count: number }[];
  inStockCount: number;
}

interface CollectionFiltersProps {
  state: CollectionFilterState;
  facets: FilterFacets;
  onChange: (patch: Partial<CollectionFilterState>) => void;
}

function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-b border-gray-100 py-5 first:pt-0 last:border-b-0">
      <legend className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-900">{title}</legend>
      {children}
    </fieldset>
  );
}

const optionRow =
  'flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors';

export function CollectionFilters({ state, facets, onChange }: CollectionFiltersProps) {
  const toggleSize = (size: string) =>
    onChange({
      sizes: state.sizes.includes(size)
        ? state.sizes.filter((s) => s !== size)
        : [...state.sizes, size],
    });

  return (
    <div>
      {facets.subcategories.length > 1 && (
        <FilterSection title="Category">
          <div className="-mx-2 space-y-0.5">
            {[{ value: 'All', count: undefined as number | undefined }, ...facets.subcategories].map(
              ({ value, count }) => {
                const active = state.subcategory.toLowerCase() === value.toLowerCase();
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => onChange({ subcategory: value })}
                    aria-pressed={active}
                    className={`${optionRow} ${
                      active ? 'bg-gray-900 font-semibold text-white' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <span className="truncate">{value === 'All' ? 'All styles' : value}</span>
                    {count !== undefined && (
                      <span className={active ? 'text-white/70' : 'text-gray-400'}>{count}</span>
                    )}
                  </button>
                );
              }
            )}
          </div>
        </FilterSection>
      )}

      {facets.sizes.length > 0 && (
        <FilterSection title="Size (UK)">
          <div className="grid grid-cols-5 gap-1.5">
            {facets.sizes.map(({ value, count }) => {
              const active = state.sizes.includes(value);
              const disabled = count === 0 && !active;
              return (
                <button
                  key={value}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleSize(value)}
                  aria-pressed={active}
                  aria-label={`Size ${value}${disabled ? ', none in stock' : ''}`}
                  className={`h-10 rounded-lg border text-sm font-medium transition-colors ${
                    active
                      ? 'cursor-pointer border-gray-900 bg-gray-900 text-white'
                      : disabled
                      ? 'cursor-not-allowed border-gray-100 text-gray-300 line-through'
                      : 'cursor-pointer border-gray-200 text-gray-900 hover:border-gray-900'
                  }`}
                >
                  {value.replace(/^UK\s*/i, '')}
                </button>
              );
            })}
          </div>
        </FilterSection>
      )}

      <FilterSection title="Price">
        <div className="-mx-2 space-y-0.5">
          {facets.prices.map(({ bucket, count }) => {
            const active = state.price === bucket.id;
            const disabled = count === 0 && !active;
            return (
              <button
                key={bucket.id}
                type="button"
                disabled={disabled}
                onClick={() => onChange({ price: active ? null : bucket.id })}
                aria-pressed={active}
                className={`${optionRow} ${
                  active
                    ? 'bg-gray-900 font-semibold text-white'
                    : disabled
                    ? 'cursor-not-allowed text-gray-300'
                    : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                <span>{bucket.label}</span>
                <span className={active ? 'text-white/70' : 'text-gray-400'}>{count}</span>
              </button>
            );
          })}
        </div>
      </FilterSection>

      <FilterSection title="Availability">
        <label className="flex cursor-pointer items-center justify-between gap-3 text-sm text-gray-700">
          <span className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={state.inStockOnly}
              onChange={(e) => onChange({ inStockOnly: e.target.checked })}
              className="h-4 w-4 cursor-pointer accent-gray-900"
            />
            In stock only
          </span>
          <span className="text-gray-400">{facets.inStockCount}</span>
        </label>
      </FilterSection>
    </div>
  );
}

interface FilterSheetProps extends CollectionFiltersProps {
  open: boolean;
  onClose: () => void;
  resultCount: number;
  onClearAll: () => void;
}

/** Mobile bottom sheet wrapper around the same filter panel. */
export function CollectionFilterSheet({ open, onClose, resultCount, onClearAll, ...panel }: FilterSheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
      <button
        type="button"
        aria-label="Close filters"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-black/40"
      />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col rounded-t-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h2 className="text-base font-semibold text-gray-900">Filters</h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="cursor-pointer rounded-full p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
          >
            <Icon name="close" className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">
          <CollectionFilters {...panel} />
        </div>
        <div className="flex gap-3 border-t border-gray-100 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onClearAll}
            className="flex-1 cursor-pointer rounded-xl border border-gray-300 py-3 text-sm font-semibold text-gray-900"
          >
            Clear all
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-[2] cursor-pointer rounded-xl bg-gray-900 py-3 text-sm font-semibold text-white"
          >
            Show {resultCount} {resultCount === 1 ? 'style' : 'styles'}
          </button>
        </div>
      </div>
    </div>
  );
}
