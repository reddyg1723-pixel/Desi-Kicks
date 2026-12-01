import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from './ui/Icon';

export interface ShowcaseSlide {
  id: string;
  img: string;
  alt: string;
  /** Subcategory the slide filters to when tapped ('All' clears the filter). */
  targetSubcategory: string;
}

export interface ShowcaseTile {
  id: string;
  title: string;
  img: string;
  /** Must match a real `product.subcategory`, or 'All' for a "shop everything" tile. */
  subcategory: string;
  alt: string;
}

export interface CollectionShowcaseProps {
  /** Collection route slug, used to navigate when rendered outside the collection page. */
  collectionSlug: string;
  title: string;
  intro: string;
  cta?: { label: string; subcategory: string };
  slides: ShowcaseSlide[];
  tiles: ShowcaseTile[];
  /** Use 'h1' on the collection page and 'h2' when embedded in another page. */
  headingLevel?: 'h1' | 'h2';
  selectedSubcategory?: string;
  /** When provided, tiles filter in place; otherwise they navigate to the collection page. */
  onSelectSubcategory?: (subcategory: string) => void;
  /** Product counts per subcategory; tiles with 0 products are hidden. */
  subcategoryCounts?: Map<string, number>;
}

const AUTOPLAY_MS = 5000;
export const CATALOG_ANCHOR_ID = 'collections-catalog-grid';

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

export function CollectionShowcase({
  collectionSlug,
  title,
  intro,
  cta,
  slides,
  tiles,
  headingLevel = 'h1',
  selectedSubcategory = 'All',
  onSelectSubcategory,
  subcategoryCounts,
}: CollectionShowcaseProps) {
  const navigate = useNavigate();
  const reducedMotion = usePrefersReducedMotion();

  const [currentSlide, setCurrentSlide] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const tilesRef = useRef<HTMLDivElement>(null);

  const isPaused = reducedMotion || isHovered || isTabHidden;

  useEffect(() => {
    const onVisibility = () => setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (isPaused || slides.length < 2) return;
    const timer = setInterval(() => setCurrentSlide((i) => (i + 1) % slides.length), AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [isPaused, slides.length]);

  const goTo = (delta: number) =>
    setCurrentSlide((i) => (i + delta + slides.length) % slides.length);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 50) goTo(diff > 0 ? 1 : -1);
    touchStartX.current = null;
  };

  const selectSubcategory = (subcategory: string, toggle = true) => {
    const isAll = subcategory === 'All';
    const next =
      toggle && !isAll && selectedSubcategory.toLowerCase() === subcategory.toLowerCase()
        ? 'All'
        : subcategory;

    if (!onSelectSubcategory) {
      navigate(
        next === 'All'
          ? `/collections/${collectionSlug}`
          : `/collections/${collectionSlug}?subcategory=${encodeURIComponent(next)}`
      );
      return;
    }
    onSelectSubcategory(next);
    // This anchor always exists (even for an empty result), so the scroll always lands.
    document.getElementById(CATALOG_ANCHOR_ID)?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  const visibleTiles = subcategoryCounts
    ? tiles.filter((t) => t.subcategory === 'All' || (subcategoryCounts.get(t.subcategory) ?? 0) > 0)
    : tiles;
  const realTileCount = visibleTiles.filter((t) => t.subcategory !== 'All').length;
  const showTiles = !subcategoryCounts || realTileCount >= 2;
  const showCta =
    cta && (!subcategoryCounts || (subcategoryCounts.get(cta.subcategory) ?? 0) > 0);

  const Heading = headingLevel;

  return (
    <div className="w-full space-y-6 sm:space-y-10">
      {/* ---------- Hero banner ---------- */}
      {slides.length > 0 && (
        <section
          aria-label={`${title} featured`}
          aria-roledescription="carousel"
          className="relative w-full"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onFocus={() => setIsHovered(true)}
          onBlur={() => setIsHovered(false)}
        >
          <div
            className="relative aspect-[2/1] w-full select-none overflow-hidden rounded-2xl bg-neutral-100 sm:aspect-[21/9] sm:rounded-3xl md:aspect-[2.6/1]"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {slides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                tabIndex={idx === currentSlide ? 0 : -1}
                aria-hidden={idx !== currentSlide}
                aria-label={`${slide.alt}. Shop now`}
                onClick={() => selectSubcategory(slide.targetSubcategory, false)}
                className={`absolute inset-0 cursor-pointer transition-opacity duration-700 ease-in-out ${
                  idx === currentSlide ? 'z-10 opacity-100' : 'pointer-events-none z-0 opacity-0'
                }`}
              >
                <img
                  src={slide.img}
                  alt=""
                  className="h-full w-full object-cover object-center"
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  fetchPriority={idx === 0 ? 'high' : 'auto'}
                />
              </button>
            ))}

            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => goTo(-1)}
                  aria-label="Previous slide"
                  className="absolute left-3 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/85 text-gray-800 shadow-md transition hover:bg-white active:scale-95 sm:flex"
                >
                  <Icon name="chevron_left" className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => goTo(1)}
                  aria-label="Next slide"
                  className="absolute right-3 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/85 text-gray-800 shadow-md transition hover:bg-white active:scale-95 sm:flex"
                >
                  <Icon name="chevron_right" className="h-5 w-5" />
                </button>
                <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/25 px-2.5 py-1.5 backdrop-blur-md">
                  {slides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setCurrentSlide(idx)}
                      aria-label={`Go to slide ${idx + 1} of ${slides.length}`}
                      aria-current={idx === currentSlide}
                      className={`h-1.5 cursor-pointer rounded-full transition-all duration-300 ${
                        idx === currentSlide ? 'w-5 bg-white' : 'w-1.5 bg-white/60 hover:bg-white/90'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* ---------- Title + category tiles ---------- */}
      <section aria-label={title} className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <Heading className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl md:text-4xl">
              {title}
            </Heading>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-gray-600 sm:text-sm">
              {intro}
              {showCta && cta && (
                <>
                  {' '}
                  <button
                    type="button"
                    onClick={() => selectSubcategory(cta.subcategory, false)}
                    className="cursor-pointer font-semibold text-gray-900 underline underline-offset-2 transition-colors hover:text-primary"
                  >
                    {cta.label}
                  </button>
                </>
              )}
            </p>
          </div>

          {showTiles && visibleTiles.length > 3 && (
            <div className="hidden shrink-0 items-center gap-2 md:flex">
              {(['left', 'right'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => tilesRef.current?.scrollBy({ left: dir === 'left' ? -320 : 320, behavior: 'smooth' })}
                  aria-label={dir === 'left' ? 'Previous categories' : 'Next categories'}
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-gray-300 bg-white text-gray-600 transition hover:border-gray-900 hover:text-gray-900 active:scale-95"
                >
                  <Icon name={dir === 'left' ? 'chevron_left' : 'chevron_right'} className="h-5 w-5" />
                </button>
              ))}
            </div>
          )}
        </div>

        {showTiles && (
          <div
            ref={tilesRef}
            className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:gap-5 sm:scroll-px-0 sm:px-0"
          >
            {visibleTiles.map((tile) => {
              const isAllTile = tile.subcategory === 'All';
              const isSelected =
                !isAllTile && selectedSubcategory.toLowerCase() === tile.subcategory.toLowerCase();
              const count = isAllTile ? undefined : subcategoryCounts?.get(tile.subcategory);
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => selectSubcategory(tile.subcategory)}
                  aria-pressed={isAllTile ? undefined : isSelected}
                  className="group w-[128px] shrink-0 cursor-pointer snap-start text-left sm:w-[200px] md:w-[240px]"
                >
                  <div
                    className={`aspect-[4/5] w-full overflow-hidden rounded-2xl bg-neutral-100 transition-all duration-300 ${
                      isSelected ? 'ring-2 ring-primary ring-offset-2' : 'group-hover:shadow-lg'
                    }`}
                  >
                    <img
                      src={tile.img}
                      alt={tile.alt}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                  </div>
                  <div className="mt-2 px-0.5">
                    <span
                      className={`block truncate text-xs font-semibold sm:text-sm ${
                        isSelected ? 'text-primary' : 'text-gray-900 group-hover:text-primary'
                      }`}
                    >
                      {tile.title}
                    </span>
                    {count !== undefined && (
                      <span className="text-[11px] text-gray-500">
                        {count} {count === 1 ? 'style' : 'styles'}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
