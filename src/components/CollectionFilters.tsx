import { useEffect, useRef, useState } from 'react';
import { Icon } from './ui/Icon';
import {
  DISCOUNT_THRESHOLDS,
  type CollectionFilterState,
  type SortKey,
  type WaterproofFilter,
} from '../lib/collectionFilters';

export interface FilterFacets {
  genders: { value: string; count: number }[];
  groups: { value: string; count: number }[];
  subcategories: { value: string; group?: string; count: number }[];
  sizes: { value: string; count: number }[];
  waterproof: { value: WaterproofFilter; label: string; count: number }[];
  discounts: { value: number; count: number }[];
  priceBounds: [number, number];
  inStockCount: number;
}

interface CollectionFiltersProps {
  state: CollectionFilterState;
  facets: FilterFacets;
  onChange: (patch: Partial<CollectionFilterState>) => void;
  showSort?: boolean;
}

const REFERENCE_SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'newest', label: "What's New" },
  { value: 'featured', label: 'Popularity' },
  { value: 'price-desc', label: 'Price - high to low' },
  { value: 'price-asc', label: 'Price - low to high' },
];

function AccordionSection({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-neutral-200/80 py-5 first:pt-2 last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between text-left"
      >
        <span className="text-sm font-bold text-gray-900">{title}</span>
        <Icon
          name="chevron_right"
          className={`h-4 w-4 text-gray-500 transition-transform duration-200 ${
            open ? '-rotate-90' : 'rotate-90'
          }`}
        />
      </button>
      {open && <div className="mt-4">{children}</div>}
    </section>
  );
}

function SquareCheckbox({
  checked,
  label,
  count,
  onChange,
}: {
  checked: boolean;
  label: string;
  count?: number;
  onChange: () => void;
}) {
  return (
    <label className="group flex cursor-pointer items-start gap-2.5 text-sm leading-snug select-none">
      <span
        className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border transition-colors ${
          checked
            ? 'border-primary bg-primary text-white'
            : 'border-gray-300 bg-white group-hover:border-gray-900'
        }`}
      >
        {checked && (
          <svg viewBox="0 0 12 10" className="h-2.5 w-2.5 fill-none stroke-current" strokeWidth="2">
            <path d="M1 5l3 3 7-7" />
          </svg>
        )}
      </span>
      <input type="checkbox" checked={checked} onChange={onChange} className="sr-only" />
      <span className={checked ? 'font-semibold text-gray-900' : 'text-gray-600 group-hover:text-gray-900'}>
        {label}
        {count !== undefined && <span className="ml-1 text-gray-400">({count})</span>}
      </span>
    </label>
  );
}

function DualPriceSlider({
  bounds,
  value,
  onChange,
}: {
  bounds: [number, number];
  value: [number, number] | null;
  onChange: (next: [number, number] | null) => void;
}) {
  const [minBound, maxBound] = bounds;
  const span = Math.max(1, maxBound - minBound);
  const currentMin = value ? Math.max(minBound, Math.min(value[0], maxBound)) : minBound;
  const currentMax = value ? Math.min(maxBound, Math.max(value[1], currentMin)) : maxBound;

  const leftPct = ((currentMin - minBound) / span) * 100;
  const rightPct = ((currentMax - minBound) / span) * 100;

  const commit = (nextMin: number, nextMax: number) => {
    if (nextMin <= minBound && nextMax >= maxBound) {
      onChange(null);
    } else {
      onChange([nextMin, nextMax]);
    }
  };

  return (
    <div className="pt-1 pb-2">
      <div className="mb-4 flex items-center justify-between gap-2 text-xs font-semibold text-gray-900">
        <span className="rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1">₹{currentMin.toLocaleString('en-IN')}</span>
        <span className="h-px flex-1 bg-neutral-200" aria-hidden="true" />
        <span className="rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1">₹{currentMax.toLocaleString('en-IN')}</span>
      </div>

      <div className="relative flex h-5 items-center">
        {/* Track background */}
        <div className="h-1 w-full rounded-full bg-gray-200" />
        {/* Active range track */}
        <div
          className="absolute h-1 rounded-full bg-primary"
          style={{ left: `${leftPct}%`, width: `${Math.max(0, rightPct - leftPct)}%` }}
        />
        {/* Round thumbs */}
        <div
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 rounded-full border-2 border-primary bg-white shadow-sm"
          style={{ left: `${leftPct}%` }}
        />
        <div
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 rounded-full border-2 border-primary bg-white shadow-sm"
          style={{ left: `${rightPct}%` }}
        />

        <input
          type="range"
          min={minBound}
          max={maxBound}
          step={50}
          value={currentMin}
          aria-label="Minimum price"
          onChange={(e) => {
            const v = Math.min(Number(e.target.value), currentMax);
            commit(v, currentMax);
          }}
          className="pointer-events-auto absolute inset-0 h-full w-full cursor-pointer opacity-0"
          style={{ zIndex: currentMin > maxBound - span * 0.1 ? 3 : 1 }}
        />
        <input
          type="range"
          min={minBound}
          max={maxBound}
          step={50}
          value={currentMax}
          aria-label="Maximum price"
          onChange={(e) => {
            const v = Math.max(Number(e.target.value), currentMin);
            commit(currentMin, v);
          }}
          className="pointer-events-auto absolute inset-0 h-full w-full cursor-pointer opacity-0"
          style={{ zIndex: 2 }}
        />
      </div>
    </div>
  );
}

function toggleArrayItem(arr: string[], item: string): string[] {
  const exists = arr.some((x) => x.toLowerCase() === item.toLowerCase());
  return exists ? arr.filter((x) => x.toLowerCase() !== item.toLowerCase()) : [...arr, item];
}

export function CollectionFilters({
  state,
  facets,
  onChange,
  showSort = true,
}: CollectionFiltersProps) {
  const [minBound, maxBound] = facets.priceBounds;
  const hasPriceSpan = maxBound > minBound;

  // When category groups are checked, filter subcategories down to those groups (or show all if none checked)
  const visibleSubcategories =
    state.groups.length > 0
      ? facets.subcategories.filter(
          (s) => !s.group || state.groups.some((g) => g.toLowerCase() === s.group!.toLowerCase())
        )
      : facets.subcategories;

  return (
    <div>
      {showSort && (
        <AccordionSection title="Sort By">
          <div className="space-y-3">
            {REFERENCE_SORT_OPTIONS.map((opt) => {
              const active = state.sort === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ sort: opt.value })}
                  aria-pressed={active}
                  className={`flex w-full cursor-pointer items-center gap-2.5 text-left text-sm transition-colors ${
                    active
                      ? 'font-semibold text-gray-900'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors ${
                      active ? 'border-primary' : 'border-gray-300'
                    }`}
                  >
                    {active && <span className="h-2 w-2 rounded-full bg-primary" />}
                  </span>
                  {opt.label}
                </button>
              );
            })}
          </div>
        </AccordionSection>
      )}

      {hasPriceSpan && (
        <AccordionSection title="Price">
          <DualPriceSlider
            bounds={facets.priceBounds}
            value={state.priceRange}
            onChange={(priceRange) => onChange({ priceRange })}
          />
        </AccordionSection>
      )}

      <AccordionSection title="Discount" defaultOpen={state.minDiscount !== null || true}>
        <div className="flex flex-col items-start gap-2">
          {DISCOUNT_THRESHOLDS.map((pct) => {
            const active = state.minDiscount === pct;
            const match = facets.discounts.find((d) => d.value === pct);
            const count = match?.count ?? 0;
            return (
              <button
                key={pct}
                type="button"
                onClick={() => onChange({ minDiscount: active ? null : pct })}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'border-primary bg-primary text-white shadow-2xs'
                    : 'border-gray-300 bg-white text-gray-800 hover:border-gray-900'
                }`}
              >
                <span>{pct}% Off or more</span>
                <span className={active ? 'text-white/80' : 'text-gray-400'}>({count})</span>
              </button>
            );
          })}
        </div>
      </AccordionSection>

      <AccordionSection title="Water Resistance" defaultOpen>
        <div className="space-y-3">
          {facets.waterproof.map(({ value, label, count }) => (
            <SquareCheckbox
              key={value}
              label={label}
              count={count}
              checked={state.waterproof.includes(value)}
              onChange={() =>
                onChange({
                  waterproof: state.waterproof.includes(value)
                    ? state.waterproof.filter((w) => w !== value)
                    : [...state.waterproof, value],
                })
              }
            />
          ))}
        </div>
      </AccordionSection>

      {facets.genders.length > 0 && (
        <AccordionSection title="Gender">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            {facets.genders.map(({ value, count }) => (
              <SquareCheckbox
                key={value}
                label={value}
                count={count}
                checked={state.genders.some((g) => g.toLowerCase() === value.toLowerCase())}
                onChange={() => onChange({ genders: toggleArrayItem(state.genders, value) })}
              />
            ))}
          </div>
        </AccordionSection>
      )}

      {facets.groups.length > 0 && (
        <AccordionSection title="Categories">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            {facets.groups.map(({ value, count }) => (
              <SquareCheckbox
                key={value}
                label={value}
                count={count}
                checked={state.groups.some((g) => g.toLowerCase() === value.toLowerCase())}
                onChange={() => {
                  const nextGroups = toggleArrayItem(state.groups, value);
                  // Keep subcategories that still belong to the selected groups
                  const nextSubs =
                    nextGroups.length === 0
                      ? state.subcategories
                      : state.subcategories.filter((sub) => {
                          const meta = facets.subcategories.find(
                            (s) => s.value.toLowerCase() === sub.toLowerCase()
                          );
                          return (
                            !meta?.group ||
                            nextGroups.some((g) => g.toLowerCase() === meta.group!.toLowerCase())
                          );
                        });
                  onChange({ groups: nextGroups, subcategories: nextSubs });
                }}
              />
            ))}
          </div>
        </AccordionSection>
      )}

      {visibleSubcategories.length > 0 && (
        <AccordionSection title="Styles" defaultOpen={state.subcategories.length > 0 || facets.groups.length === 0 || state.groups.length > 0}>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            {visibleSubcategories.map(({ value, count }) => (
              <SquareCheckbox
                key={value}
                label={value}
                count={count}
                checked={state.subcategories.some((s) => s.toLowerCase() === value.toLowerCase())}
                onChange={() =>
                  onChange({ subcategories: toggleArrayItem(state.subcategories, value) })
                }
              />
            ))}
          </div>
        </AccordionSection>
      )}

      {facets.sizes.length > 0 && (
        <AccordionSection title="Size">
          <div className="grid grid-cols-5 gap-2">
            {facets.sizes.map(({ value, count }) => {
              const active = state.sizes.includes(value);
              const disabled = count === 0 && !active;
              return (
                <button
                  key={value}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    onChange({
                      sizes: state.sizes.includes(value)
                        ? state.sizes.filter((s) => s !== value)
                        : [...state.sizes, value],
                    })
                  }
                  aria-pressed={active}
                  aria-label={`Size ${value}${disabled ? ', none in stock' : ''}`}
                  className={`h-10 rounded-lg border text-xs font-semibold transition-colors ${
                    active
                      ? 'cursor-pointer border-gray-900 bg-gray-900 text-white'
                      : disabled
                      ? 'cursor-not-allowed border-gray-200 bg-gray-50 text-gray-300 line-through'
                      : 'cursor-pointer border-gray-200 bg-white text-gray-800 hover:border-gray-900'
                  }`}
                >
                  {value.replace(/^UK\s*/i, '')}
                </button>
              );
            })}
          </div>
        </AccordionSection>
      )}

      <AccordionSection title="Availability" defaultOpen={state.inStockOnly}>
        <SquareCheckbox
          label="In stock only"
          count={facets.inStockCount}
          checked={state.inStockOnly}
          onChange={() => onChange({ inStockOnly: !state.inStockOnly })}
        />
      </AccordionSection>
    </div>
  );
}

interface FilterSheetProps extends CollectionFiltersProps {
  open: boolean;
  onClose: () => void;
  resultCount: number;
  hasActiveFilters: boolean;
  onClearAll: () => void;
}

/** Minimalist full-height Filter Drawer matching the reference apparel filter layout. */
export function CollectionFilterSheet({
  open,
  onClose,
  resultCount,
  hasActiveFilters,
  onClearAll,
  ...panel
}: FilterSheetProps) {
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
    <div className="fixed inset-0 z-[60] flex justify-start sm:justify-end" role="dialog" aria-modal="true" aria-label="Filters">
      <button
        type="button"
        aria-label="Close filters"
        tabIndex={-1}
        onClick={onClose}
        className="qv-backdrop absolute inset-0 bg-gray-950/55 backdrop-blur-[2px]"
      />
      <div className="relative flex h-full w-full max-w-[420px] flex-col bg-white shadow-2xl sm:rounded-l-3xl overflow-hidden">
        {/* Top Bar: centered Filters title, Clear on left if active, X on right */}
        <div className="relative flex items-center justify-between border-b border-neutral-200/80 px-6 py-4">
          <div className="w-16">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onClearAll}
                className="cursor-pointer text-xs font-semibold text-primary hover:underline underline-offset-4"
              >
                Clear all
              </button>
            )}
          </div>
          <h2 className="text-lg font-bold tracking-tight text-gray-900">Filters</h2>
          <div className="flex w-16 justify-end">
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close filters"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-gray-300 bg-white text-gray-600 transition-colors hover:border-gray-900 hover:text-gray-900 active:scale-95"
            >
              <Icon name="close" className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Accordion Filter Body */}
        <div className="flex-1 overflow-y-auto px-6 py-2">
          <CollectionFilters {...panel} showSort />
        </div>

        {/* Sticky bottom action bar */}
        <div className="border-t border-neutral-200/80 bg-white px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onClose}
            className="h-12 w-full cursor-pointer rounded-full bg-primary text-center text-xs font-bold uppercase tracking-wider text-white shadow-sm transition-colors hover:bg-primary-dark active:scale-[0.98]"
          >
            {hasActiveFilters
              ? `Show ${resultCount} ${resultCount === 1 ? 'Product' : 'Products'}`
              : `View All ${resultCount} ${resultCount === 1 ? 'Product' : 'Products'}`}
          </button>
        </div>
      </div>
    </div>
  );
}
