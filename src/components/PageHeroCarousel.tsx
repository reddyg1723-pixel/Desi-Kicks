import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './ui/Icon';
import { usePageHeroSlides, type HeroSlide } from '../context/HeroContext';

interface PageHeroCarouselProps {
  /** Hero page id from HERO_PAGES (e.g. 'men', 'all', 'festive-ethnic'). */
  page: string;
  ariaLabel: string;
  /** Render the first slide's headline as the page <h1>. */
  headlineAsH1?: boolean;
}

const AUTOPLAY_MS = 4500;

function SlideContent({ slide, eager, asH1 }: { slide: HeroSlide; eager: boolean; asH1: boolean }) {
  const hasText = Boolean(slide.title || slide.subtitle || slide.scriptText);
  const Heading = asH1 ? 'h1' : 'h2';

  const body = (
    <>
      <picture className="block h-full w-full">
        {slide.mobileImgWebp && <source media="(max-width: 639px)" srcSet={slide.mobileImgWebp} type="image/webp" />}
        {slide.mobileImg && <source media="(max-width: 639px)" srcSet={slide.mobileImg} />}
        {slide.imgWebp && <source srcSet={slide.imgWebp} type="image/webp" />}
        <img
          src={slide.img}
          alt={hasText ? '' : slide.alt}
          className="h-full w-full object-cover object-center"
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={eager ? 'high' : 'auto'}
        />
      </picture>
      {hasText && (
        <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/80 via-black/40 to-transparent p-5 sm:p-8 md:items-center md:bg-gradient-to-r md:p-12">
          <div className="max-w-xl space-y-2 text-white sm:space-y-3">
            {slide.scriptText && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-xs sm:px-3 sm:text-xs">
                {slide.scriptText}
              </span>
            )}
            {slide.title && (
              <Heading className="font-anton text-xl uppercase tracking-wide text-white drop-shadow-sm sm:text-3xl md:text-5xl">
                {slide.title}
              </Heading>
            )}
            {slide.subtitle && (
              <p className="line-clamp-2 text-xs leading-relaxed text-white/80 sm:line-clamp-none sm:text-sm md:text-base">
                {slide.subtitle}
              </p>
            )}
            {slide.to && (
              <div className="pt-1">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-gray-900 shadow-xs transition-colors hover:bg-gray-100">
                  <span>{slide.ctaText || 'Explore Collection'}</span>
                  <Icon name="chevron_right" className="h-3.5 w-3.5 text-primary" />
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );

  const label = slide.alt || [slide.scriptText, slide.title, slide.subtitle].filter(Boolean).join(' - ') || undefined;
  if (!slide.to) return <div className="relative h-full w-full">{body}</div>;
  if (/^https?:\/\//i.test(slide.to)) {
    return (
      <a href={slide.to} className="relative block h-full w-full" aria-label={label} target="_blank" rel="noopener noreferrer">
        {body}
      </a>
    );
  }
  return (
    <Link to={slide.to} className="relative block h-full w-full" aria-label={label}>
      {body}
    </Link>
  );
}

/**
 * Hero banner carousel for collection pages. Slides come from the admin panel
 * (Hero Banners → page tab) and fall back to the page's built-in defaults.
 */
export function PageHeroCarousel({ page, ariaLabel, headlineAsH1 = false }: PageHeroCarouselProps) {
  const slides = usePageHeroSlides(page);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  const count = slides.length;
  const activeIdx = currentSlide < count ? currentSlide : 0;

  useEffect(() => {
    if (isPaused || count <= 1) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % count);
    }, AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [isPaused, count]);

  if (count === 0) return null;

  const next = () => setCurrentSlide((activeIdx + 1) % count);
  const prev = () => setCurrentSlide((activeIdx - 1 + count) % count);

  const handleTouchEnd = () => {
    if (touchStartX.current !== null && touchEndX.current !== null) {
      const diff = touchStartX.current - touchEndX.current;
      if (diff > 50) next();
      else if (diff < -50) prev();
    }
    touchStartX.current = null;
    touchEndX.current = null;
  };

  return (
    <section
      aria-label={ariaLabel}
      className="relative w-full"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div
        className="relative aspect-[16/7] w-full select-none overflow-hidden rounded-2xl border border-neutral-200/80 bg-neutral-100 shadow-xs sm:aspect-[21/9] sm:rounded-3xl md:aspect-[2.4/1] md:rounded-[32px]"
        onTouchStart={(e: React.TouchEvent) => {
          touchStartX.current = e.touches[0].clientX;
        }}
        onTouchMove={(e: React.TouchEvent) => {
          touchEndX.current = e.touches[0].clientX;
        }}
        onTouchEnd={handleTouchEnd}
      >
        {slides.map((slide, idx) => (
          <div
            key={slide.id}
            aria-hidden={idx !== activeIdx}
            className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
              idx === activeIdx ? 'z-10 opacity-100' : 'pointer-events-none z-0 opacity-0'
            }`}
          >
            <SlideContent slide={slide} eager={idx === 0} asH1={headlineAsH1 && idx === 0} />
          </div>
        ))}

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label="Previous slide"
              className="absolute left-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/60 bg-white/80 text-gray-800 shadow-md backdrop-blur-xs transition-all duration-200 hover:bg-white active:scale-95 sm:left-5 sm:h-11 sm:w-11"
            >
              <Icon name="chevron_left" className="h-5 w-5 sm:h-6 sm:w-6" />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Next slide"
              className="absolute right-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/60 bg-white/80 text-gray-800 shadow-md backdrop-blur-xs transition-all duration-200 hover:bg-white active:scale-95 sm:right-5 sm:h-11 sm:w-11"
            >
              <Icon name="chevron_right" className="h-5 w-5 sm:h-6 sm:w-6" />
            </button>
            <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/20 bg-black/20 px-3 py-1.5 backdrop-blur-md sm:bottom-5">
              {slides.map((slide, idx) => (
                <button
                  type="button"
                  key={slide.id}
                  onClick={() => setCurrentSlide(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`h-2 cursor-pointer rounded-full transition-all duration-300 ${
                    idx === activeIdx ? 'w-6 bg-white' : 'w-2 bg-white/50 hover:bg-white/80'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
