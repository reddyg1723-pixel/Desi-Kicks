import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from './ui/Icon';

export interface KidsCollectionShowcaseProps {
  selectedSubcategory?: string;
  onSelectSubcategory?: (subcategory: string) => void;
  /** Product counts per subcategory; tiles with 0 products are hidden. */
  subcategoryCounts?: Map<string, number>;
}

interface BannerSlide {
  id: string;
  img: string;
  alt: string;
  headline?: string;
  subheading?: string;
  targetSubcategory?: string;
}

const KIDS_HERO_SLIDES: BannerSlide[] = [
  {
    id: 'playful-steps',
    img: '/hero/category-kids.webp',
    alt: "Playful Steps for Little Feet - Kids' Handcrafted Sneakers & Sandals",
    targetSubcategory: 'All',
  },
  {
    id: 'playground-runners',
    img: '/products/kids-playful-sneaker.jpg',
    alt: "Built for Playground Adventures - Easy-Strap Kids' Footwear",
    targetSubcategory: 'Casual Sneakers',
  },
];

interface CuratedKidsCategory {
  id: string;
  title: string;
  img: string;
  subcategory: string;
  alt: string;
}

const CURATED_KIDS_CATEGORIES: CuratedKidsCategory[] = [
  {
    id: 'kids-sneakers',
    title: "Easy-Strap Sneakers",
    img: '/products/kids-playful-sneaker.jpg',
    subcategory: 'Casual Sneakers',
    alt: "Kids' Easy-Strap Playground Sneakers",
  },
  {
    id: 'school-sports',
    title: 'School & Sports Shoes',
    img: 'https://images.unsplash.com/photo-1514989940723-e8e51635b782?q=80&w=800&auto=format&fit=crop',
    subcategory: 'School & Sports Shoes',
    alt: "Kids' Lightweight Shock-Absorbing School & Sports Shoes",
  },
  {
    id: 'comfort-sandals',
    title: 'Comfort Sandals & Chappals',
    img: 'https://images.unsplash.com/photo-1606107557195-0e29a4b5b4aa?q=80&w=800&auto=format&fit=crop',
    subcategory: 'Comfort Sandals & Chappals',
    alt: "Water-Resistant All-Weather Kids' Comfort Sandals",
  },
  {
    id: 'ethnic-festive',
    title: 'Festive Shoes & Juttis',
    img: 'https://images.unsplash.com/photo-1535043934128-cf0b28d52f95?q=80&w=800&auto=format&fit=crop',
    subcategory: 'Ethnic & Festive Shoes',
    alt: "Kids' Soft-Padded Royal Velvet Festive Shoes & Mojaris",
  },
  {
    id: 'all-playground',
    title: 'Playground Favorites',
    img: '/hero/category-kids.webp',
    subcategory: 'All',
    alt: "Durable All-Occasion Kids' Footwear Collection",
  },
];

export function KidsCollectionShowcase({
  selectedSubcategory = 'All',
  onSelectSubcategory,
  subcategoryCounts,
}: KidsCollectionShowcaseProps) {
  const navigate = useNavigate();

  // Hero Banner Slide State
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  // Hide tiles that would lead to an empty result
  const visibleCategories = subcategoryCounts
    ? CURATED_KIDS_CATEGORIES.filter(
        (cat) => cat.subcategory === 'All' || (subcategoryCounts.get(cat.subcategory) ?? 0) > 0
      )
    : CURATED_KIDS_CATEGORIES;

  // Category Carousel Ref
  const categoriesScrollRef = useRef<HTMLDivElement>(null);

  // Auto-advance banner slides
  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % KIDS_HERO_SLIDES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [isPaused]);

  const handleNextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % KIDS_HERO_SLIDES.length);
  };

  const handlePrevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + KIDS_HERO_SLIDES.length) % KIDS_HERO_SLIDES.length);
  };

  // Touch swipe support for banner
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (touchStartX.current !== null && touchEndX.current !== null) {
      const diff = touchStartX.current - touchEndX.current;
      if (diff > 50) {
        handleNextSlide();
      } else if (diff < -50) {
        handlePrevSlide();
      }
    }
    touchStartX.current = null;
    touchEndX.current = null;
  };

  // Category horizontal scroll buttons
  const scrollCategories = (direction: 'left' | 'right') => {
    if (categoriesScrollRef.current) {
      const scrollAmount = direction === 'left' ? -320 : 320;
      categoriesScrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleCategoryClick = (subcategory: string) => {
    if (onSelectSubcategory) {
      if (selectedSubcategory.toLowerCase() === subcategory.toLowerCase()) {
        onSelectSubcategory('All');
      } else {
        onSelectSubcategory(subcategory);
      }
      const gridElem = document.getElementById('kids-products-grid');
      if (gridElem) {
        gridElem.scrollIntoView({ behavior: 'smooth' });
      }
    } else {
      navigate(
        subcategory === 'All'
          ? '/collections/kids'
          : `/collections/kids?subcategory=${encodeURIComponent(subcategory)}`
      );
    }
  };

  return (
    <div className="w-full space-y-8 sm:space-y-12">
      {/* 1. Curated Kids' Hero Banner Carousel */}
      <section
        aria-label="Kids' Footwear Featured Showcase"
        className="w-full relative"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        <div
          className="w-full aspect-[16/7] sm:aspect-[21/9] md:aspect-[2.4/1] rounded-2xl sm:rounded-3xl md:rounded-[32px] overflow-hidden shadow-xs border border-neutral-200/80 relative bg-neutral-100 select-none"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {KIDS_HERO_SLIDES.map((slide, idx) => (
            <div
              key={slide.id}
              className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
                idx === currentSlide ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
              }`}
            >
              <img
                src={slide.img}
                alt={slide.alt}
                className="w-full h-full object-cover object-center"
                loading={idx === 0 ? 'eager' : 'lazy'}
              />
            </div>
          ))}

          {/* Left / Right Carousel Controls */}
          {KIDS_HERO_SLIDES.length > 1 && (
            <>
              <button
                onClick={handlePrevSlide}
                aria-label="Previous Slide"
                className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white/80 hover:bg-white text-gray-800 shadow-md backdrop-blur-xs flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-95 border border-white/60"
              >
                <Icon name="chevron_left" className="w-5 h-5 sm:w-6 sm:h-6" />
              </button>
              <button
                onClick={handleNextSlide}
                aria-label="Next Slide"
                className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white/80 hover:bg-white text-gray-800 shadow-md backdrop-blur-xs flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-95 border border-white/60"
              >
                <Icon name="chevron_right" className="w-5 h-5 sm:w-6 sm:h-6" />
              </button>

              {/* Indicator Dots */}
              <div className="absolute bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-black/20 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/20">
                {KIDS_HERO_SLIDES.map((slide, idx) => (
                  <button
                    key={slide.id}
                    onClick={() => setCurrentSlide(idx)}
                    aria-label={`Jump to slide ${idx + 1}`}
                    className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                      idx === currentSlide ? 'w-6 bg-white' : 'w-2 bg-white/50 hover:bg-white/80'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {/* 2. "Footwear for Kids" Curated Categories Shelf */}
      <section aria-label="Footwear for Kids" className="space-y-4 sm:space-y-6">
        {/* Header with Title, Description, and Circular Nav Buttons */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 tracking-tight">
              Footwear for Kids
            </h1>
            <p className="text-gray-600 text-xs sm:text-sm mt-1.5 leading-relaxed">
              Durable, lightweight footwear for boys and girls: easy-strap sneakers, school & sports runners, and festive shoes. Looking for play-ready styles?{' '}
              <button
                onClick={() => handleCategoryClick('Casual Sneakers')}
                className="text-gray-900 font-semibold underline underline-offset-2 hover:text-primary transition-colors cursor-pointer"
              >
                Shop Sneakers for Kids
              </button>
              .
            </p>
          </div>

          {/* Carousel Scroll Controls */}
          <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
            <button
              onClick={() => scrollCategories('left')}
              aria-label="Previous Category"
              className="w-10 h-10 rounded-full border border-gray-300 hover:border-gray-900 text-gray-600 hover:text-gray-900 flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-95 bg-white shadow-2xs"
            >
              <Icon name="chevron_left" className="w-5 h-5" />
            </button>
            <button
              onClick={() => scrollCategories('right')}
              aria-label="Next Category"
              className="w-10 h-10 rounded-full border border-gray-300 hover:border-gray-900 text-gray-600 hover:text-gray-900 flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-95 bg-white shadow-2xs"
            >
              <Icon name="chevron_right" className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Horizontal Category Cards Snap Carousel */}
        <div
          ref={categoriesScrollRef}
          className="flex items-center gap-4 sm:gap-6 overflow-x-auto pb-4 scroll-smooth scrollbar-none snap-x snap-mandatory"
        >
          {visibleCategories.map((cat) => {
            const isSelected =
              cat.subcategory !== 'All' &&
              selectedSubcategory?.toLowerCase() === cat.subcategory.toLowerCase();
            return (
              <div
                key={cat.id}
                onClick={() => handleCategoryClick(cat.subcategory)}
                className="snap-start shrink-0 w-[220px] sm:w-[260px] md:w-[280px] group cursor-pointer"
              >
                {/* Poster Card Container */}
                <div
                  className={`w-full aspect-[4/5] rounded-2xl md:rounded-3xl overflow-hidden shadow-xs group-hover:shadow-xl transition-all duration-500 group-hover:-translate-y-1 bg-neutral-100 border ${
                    isSelected
                      ? 'border-primary ring-2 ring-primary/40 shadow-md'
                      : 'border-neutral-200/80 group-hover:border-neutral-400'
                  }`}
                >
                  <img
                    src={cat.img}
                    alt={cat.alt}
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700 ease-out"
                    loading="lazy"
                  />
                </div>

                {/* Card Title & Arrow at Bottom */}
                <div className="mt-3 flex items-center justify-between px-1">
                  <span
                    className={`text-sm sm:text-base font-bold transition-colors ${
                      isSelected ? 'text-primary' : 'text-gray-900 group-hover:text-primary'
                    }`}
                  >
                    {cat.title}
                  </span>
                  <span
                    className={`text-base font-bold transition-transform duration-300 group-hover:translate-x-1 ${
                      isSelected ? 'text-primary' : 'text-gray-900 group-hover:text-primary'
                    }`}
                  >
                    →
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
