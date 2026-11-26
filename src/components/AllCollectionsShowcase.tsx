import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from './ui/Icon';

export interface AllCollectionsShowcaseProps {
  selectedSubcategory?: string;
  onSelectSubcategory?: (subcategory: string) => void;
}

interface BannerSlide {
  id: string;
  img: string;
  alt: string;
  link: string;
  headline?: string;
  subheading?: string;
  badge?: string;
}

const ALL_HERO_SLIDES: BannerSlide[] = [
  {
    id: 'men-retro',
    img: '/hero/walkaroo-men-premium-banner.jpg',
    alt: "Premium Picks for Every Step - Men's Handcrafted Footwear Collection",
    link: '/collections/men',
    headline: "Men's Handcrafted Collection",
    subheading: 'Retro low-tops, vintage gum soles & genuine Agra burnished leather',
    badge: "Men's Signature",
  },
  {
    id: 'women-nature',
    img: '/hero/women-nature-landscape.webp',
    alt: "Women's Collection in Bloom - Botanical Cork Slides & Pastel Sneakers",
    link: '/collections/women',
    headline: "Women's Collection in Bloom",
    subheading: 'Contoured floral cork slides, pastel sneakers & all-day comfort block heels',
    badge: "Women's Exclusive",
  },
  {
    id: 'kids-playful',
    img: '/hero/category-kids.webp',
    alt: "Playful Steps for Little Feet - Kids' Handcrafted Sneakers & Sandals",
    link: '/collections/kids',
    headline: "Playful Kids' Sneakers",
    subheading: 'Shock-absorbing easy-strap sneakers built for non-stop playground adventures',
    badge: 'Kids & Junior',
  },
  {
    id: 'comfort-daily',
    img: '/hero/walkaroo-men-comfort-banner.jpg',
    alt: "Comfort Crafted for Every Step - Doctor-Recommended Arch Support Footwear",
    link: '/collections/daily-comfort',
    headline: 'Daily Comfort & Orthopedic Chappals',
    subheading: '12+ hour commute comfort with double-density cloud cushioning',
    badge: 'All-Day Comfort',
  },
];

interface CuratedCollectionCategory {
  id: string;
  title: string;
  subtitle: string;
  count: string;
  img: string;
  link: string;
  alt: string;
}

const CURATED_COLLECTIONS: CuratedCollectionCategory[] = [
  {
    id: 'men',
    title: "Men's Footwear",
    subtitle: 'Sneakers, Loafers & Slides',
    count: '210+ Styles',
    img: '/hero/category-men.webp',
    link: '/collections/men',
    alt: "Men's Handcrafted Footwear Collection",
  },
  {
    id: 'women',
    title: "Women's Footwear",
    subtitle: 'Pastels, Cork Slides & Heels',
    count: '185+ Styles',
    img: '/hero/category-women.webp',
    link: '/collections/women',
    alt: "Women's Botanical Slides & Footwear Collection",
  },
  {
    id: 'kids',
    title: "Kids' Footwear",
    subtitle: 'Easy-Strap & Playful Shoes',
    count: '60+ Styles',
    img: '/hero/category-kids.webp',
    link: '/collections/kids',
    alt: "Kids' Durable Playground Sneakers & Sandals",
  },
  {
    id: 'festive-ethnic',
    title: 'Festive & Ethnic',
    subtitle: 'Zari Mojaris & Velvet Juttis',
    count: '120+ Styles',
    img: 'https://images.unsplash.com/photo-1535043934128-cf0b28d52f95?q=80&w=800&auto=format&fit=crop',
    link: '/collections/festive-ethnic',
    alt: 'Handcrafted Festive Mojaris & Royal Embroidered Juttis',
  },
  {
    id: 'daily-comfort',
    title: 'Daily Comfort',
    subtitle: 'AirKnit Loafers & Ortho Slides',
    count: '95+ Styles',
    img: 'https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?q=80&w=800&auto=format&fit=crop',
    link: '/collections/daily-comfort',
    alt: 'Ultra-Light Daily Slip-Ons & Orthopedic Arch Chappals',
  },
  {
    id: 'work-formal',
    title: 'Work & Formal',
    subtitle: 'Full-Grain Leather Loafers',
    count: '70+ Styles',
    img: 'https://images.unsplash.com/photo-1533867617858-e7b97e060509?q=80&w=800&auto=format&fit=crop',
    link: '/collections/work-formal',
    alt: 'Agra-Handcrafted Leather Formal Shoes & Penny Loafers',
  },
  {
    id: 'gym-sports',
    title: 'Gym & Sports',
    subtitle: 'High-Rebound Athletic Trainers',
    count: '80+ Styles',
    img: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?q=80&w=800&auto=format&fit=crop',
    link: '/collections/gym-sports',
    alt: 'High-Impact Road Running Trainers & Gym Shoes',
  },
  {
    id: 'accessories',
    title: 'Shoe Care & Accessories',
    subtitle: 'Beeswax Polish, Brushes & Sprays',
    count: 'Care Essentials',
    img: 'https://images.unsplash.com/photo-1582845512747-e42001c95638?q=80&w=800&auto=format&fit=crop',
    link: '/collections/accessories',
    alt: 'Handcrafted Shoe Care, Polishes, Brushes & Accessories',
  },
];

export function AllCollectionsShowcase() {
  const navigate = useNavigate();

  // Hero Banner Slide State
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  // Category Carousel Ref
  const categoriesScrollRef = useRef<HTMLDivElement>(null);

  // Auto-advance banner slides
  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % ALL_HERO_SLIDES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [isPaused]);

  const handleNextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % ALL_HERO_SLIDES.length);
  };

  const handlePrevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + ALL_HERO_SLIDES.length) % ALL_HERO_SLIDES.length);
  };

  // Touch swipe support for banner
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (!touchStartX.current || !touchEndX.current) return;
    const diff = touchStartX.current - touchEndX.current;
    if (diff > 50) {
      handleNextSlide();
    } else if (diff < -50) {
      handlePrevSlide();
    }
    touchStartX.current = null;
    touchEndX.current = null;
  };

  // Category Carousel Scroll
  const scrollCategories = (direction: 'left' | 'right') => {
    if (categoriesScrollRef.current) {
      const scrollAmount = 300;
      categoriesScrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  return (
    <div className="w-full space-y-6 md:space-y-8">
      {/* 1. Hero Banner Carousel */}
      <div
        className="relative w-full rounded-2xl md:rounded-3xl overflow-hidden shadow-xs border border-gray-100 bg-neutral-900 aspect-[16/7] sm:aspect-[21/9] md:aspect-[2.4/1]"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {ALL_HERO_SLIDES.map((slide, index) => {
          const isActive = index === currentSlide;
          return (
            <div
              key={slide.id}
              className={`absolute inset-0 transition-opacity duration-700 ease-in-out cursor-pointer ${
                isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
              }`}
              onClick={() => {
                navigate(slide.link);
              }}
            >
              <img
                src={slide.img}
                alt={slide.alt}
                className="w-full h-full object-cover object-center"
                loading={index === 0 ? 'eager' : 'lazy'}
              />
              {/* Cinematic text overlay */}
              <div className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-black/80 via-black/40 to-transparent flex items-end md:items-center p-5 sm:p-8 md:p-12">
                <div className="max-w-xl text-white space-y-2 sm:space-y-3">
                  {slide.badge && (
                    <span className="inline-flex items-center gap-1.5 bg-primary/90 text-white text-[10px] sm:text-xs font-bold uppercase tracking-wider px-2.5 sm:px-3 py-1 rounded-full shadow-xs">
                      {slide.badge}
                    </span>
                  )}
                  {slide.headline && (
                    <h2 className="font-anton text-xl sm:text-3xl md:text-5xl uppercase tracking-wide text-white drop-shadow-sm">
                      {slide.headline}
                    </h2>
                  )}
                  {slide.subheading && (
                    <p className="text-white/80 text-xs sm:text-sm md:text-base leading-relaxed line-clamp-2 sm:line-clamp-none">
                      {slide.subheading}
                    </p>
                  )}
                  <div className="pt-1">
                    <span className="inline-flex items-center gap-1.5 bg-white text-gray-900 text-xs font-bold px-4 py-2 rounded-xl shadow-xs hover:bg-gray-100 transition-colors">
                      <span>Explore Collection</span>
                      <Icon name="chevron_right" className="w-3.5 h-3.5 text-primary" />
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {/* Navigation Arrows */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            handlePrevSlide();
          }}
          className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white/70 hover:bg-white text-gray-900 flex items-center justify-center backdrop-blur-xs transition-all shadow-md cursor-pointer"
          aria-label="Previous Slide"
        >
          <Icon name="chevron_left" className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        <button
          onClick={(e) => {
            e.stopPropagation();
            handleNextSlide();
          }}
          className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white/70 hover:bg-white text-gray-900 flex items-center justify-center backdrop-blur-xs transition-all shadow-md cursor-pointer"
          aria-label="Next Slide"
        >
          <Icon name="chevron_right" className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        {/* Carousel Indicators */}
        <div className="absolute bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 sm:gap-2">
          {ALL_HERO_SLIDES.map((slide, idx) => (
            <button
              key={slide.id}
              onClick={(e) => {
                e.stopPropagation();
                setCurrentSlide(idx);
              }}
              className={`h-1.5 sm:h-2 rounded-full transition-all cursor-pointer ${
                idx === currentSlide
                  ? 'w-6 sm:w-8 bg-white'
                  : 'w-1.5 sm:w-2 bg-white/40 hover:bg-white/60'
              }`}
              aria-label={`Go to slide ${idx + 1}`}
            />
          ))}
        </div>
      </div>

      {/* 2. Curated Collections Horizontal Shelf */}
      <div className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-anton text-xl sm:text-2xl text-gray-900 tracking-wide uppercase">
              Explore Footwear Collections
            </h2>
            <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
              Handcrafted Men's, Women's, Kids' &amp; Artisanal Heritage Lines
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => scrollCategories('left')}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-gray-200 bg-white hover:bg-gray-50 flex items-center justify-center text-gray-700 transition-colors shadow-2xs cursor-pointer"
              aria-label="Scroll Categories Left"
            >
              <Icon name="chevron_left" className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => scrollCategories('right')}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-gray-200 bg-white hover:bg-gray-50 flex items-center justify-center text-gray-700 transition-colors shadow-2xs cursor-pointer"
              aria-label="Scroll Categories Right"
            >
              <Icon name="chevron_right" className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Horizontal Category Cards Carousel */}
        <div
          ref={categoriesScrollRef}
          className="flex items-center gap-3 sm:gap-4 overflow-x-auto pb-2 scrollbar-none snap-x snap-mandatory scroll-smooth"
        >
          {CURATED_COLLECTIONS.map((cat) => {
            return (
              <Link
                key={cat.id}
                to={cat.link}
                className="group shrink-0 w-[150px] sm:w-[185px] md:w-[210px] snap-start text-left cursor-pointer transition-all duration-300 block"
              >
                <div className="relative w-full aspect-[4/5] rounded-2xl md:rounded-3xl overflow-hidden bg-neutral-100 shadow-xs group-hover:shadow-lg transition-all duration-300 group-hover:-translate-y-1 border border-neutral-200/70">
                  <img
                    src={cat.img}
                    alt={cat.alt}
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700 ease-out"
                    loading="lazy"
                  />
                  {/* Subtle Gradient & Badge */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent flex flex-col justify-end p-3 sm:p-4">
                    <span className="text-[10px] sm:text-[11px] font-bold text-orange-200 uppercase tracking-wider mb-0.5">
                      {cat.count}
                    </span>
                    <h3 className="text-white font-bold text-xs sm:text-sm md:text-base leading-tight drop-shadow-xs">
                      {cat.title}
                    </h3>
                    <p className="text-white/70 text-[10px] sm:text-xs mt-0.5 line-clamp-1">
                      {cat.subtitle}
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
