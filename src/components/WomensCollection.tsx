import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from './ui/Icon';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useProductModal } from '../context/ProductModalContext';

export interface WomensCollectionProps {
  selectedSubcategory?: string;
  onSelectSubcategory?: (subcategory: string) => void;
  showProductsShelf?: boolean;
}

interface BannerSlide {
  id: string;
  img: string;
  alt: string;
  headline?: string;
  subheading?: string;
  targetSubcategory?: string;
}

const WOMEN_HERO_SLIDES: BannerSlide[] = [
  {
    id: 'nature-steps',
    img: '/hero/women-nature-landscape.webp',
    alt: "Nature In Every Step - Handcrafted Women's Floral Sandals & Cushion Slides",
    targetSubcategory: 'All',
  },
  {
    id: 'walk-in-bloom',
    img: '/hero/category-women.webp',
    alt: "Walk in Bloom - Handcrafted Juttis, Heels & Festive Footwear",
    targetSubcategory: 'Embroidered Juttis',
  },
];

interface CuratedWomenCategory {
  id: string;
  title: string;
  img: string;
  subcategory: string;
  alt: string;
}

const CURATED_WOMEN_CATEGORIES: CuratedWomenCategory[] = [
  {
    id: 'floral-slides',
    title: "Women's Floral Slides",
    img: '/products/floral-botanical-slide.jpg',
    subcategory: 'Comfort Slides',
    alt: "Women's Handcrafted Floral Botanical Cushion Slides",
  },
  {
    id: 'casual-sneakers',
    title: 'Pastel Sneakers',
    img: '/products/womens-in-bloom-sneaker.jpg',
    subcategory: 'Casual Sneakers',
    alt: 'In Bloom Pastel Retro Sneakers for Women',
  },
  {
    id: 'block-heels',
    title: 'Block Heels & Wedges',
    img: 'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?q=80&w=800&auto=format&fit=crop',
    subcategory: 'Block Heels & Wedges',
    alt: "Women's Cushioned Rose Gold Metallic Block Heels",
  },
  {
    id: 'embroidered-juttis',
    title: 'Festive Juttis & Flats',
    img: 'https://images.unsplash.com/photo-1535043934128-cf0b28d52f95?q=80&w=800&auto=format&fit=crop',
    subcategory: 'Embroidered Juttis',
    alt: 'Zari Embroidered Royal Velvet Juttis & Flats',
  },
  {
    id: 'comfort-slides',
    title: 'Comfort Cork Slides',
    img: '/products/meadow-cork-slide.jpg',
    subcategory: 'Flats & Mules',
    alt: 'Everyday Meadow Cork Arch Support Slides',
  },
  {
    id: 'heritage-women',
    title: 'Heritage & Festive',
    img: '/hero/category-women.webp',
    subcategory: 'All',
    alt: "Women's Heritage Festive Footwear Collection",
  },
];

interface WomenProductPlaceholder {
  id: string;
  slug: string;
  name: string;
  category: string;
  subcategory: string;
  tag?: string;
  price: number;
  originalPrice: number;
  rating: number;
  reviewsCount: number;
  img: string;
  sizes: string[];
}

const WOMEN_PLACEHOLDER_PRODUCTS: WomenProductPlaceholder[] = [
  {
    id: 'w-1',
    slug: 'flora-botanical-cushion-slide',
    name: 'Flora Botanical Cushion Slide',
    category: 'Women',
    subcategory: 'Floral Slides',
    price: 1899,
    originalPrice: 2999,
    rating: 4.9,
    reviewsCount: 382,
    img: '/products/floral-botanical-slide.jpg',
    sizes: ['UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8'],
  },
  {
    id: 'w-2',
    slug: 'in-bloom-pastel-retro-sneaker',
    name: 'In Bloom Pastel Retro Sneaker',
    category: 'Women',
    subcategory: 'Casual Sneakers',
    price: 2299,
    originalPrice: 3499,
    rating: 4.9,
    reviewsCount: 415,
    img: '/products/womens-in-bloom-sneaker.jpg',
    sizes: ['UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8'],
  },
  {
    id: 'w-3',
    slug: 'aura-metallic-rose-gold-block-heel',
    name: 'Aura Rose Gold Block Heel',
    category: 'Women',
    subcategory: 'Block Heels',
    price: 2499,
    originalPrice: 3799,
    rating: 4.8,
    reviewsCount: 289,
    img: 'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?q=80&w=800&auto=format&fit=crop',
    sizes: ['UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8'],
  },
  {
    id: 'w-4',
    slug: 'zari-embroidered-royal-velvet-flat',
    name: 'Zari Embroidered Velvet Flat',
    category: 'Women',
    subcategory: 'Embroidered Juttis',
    price: 2199,
    originalPrice: 3299,
    rating: 4.9,
    reviewsCount: 340,
    img: 'https://images.unsplash.com/photo-1535043934128-cf0b28d52f95?q=80&w=800&auto=format&fit=crop',
    sizes: ['UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8'],
  },
  {
    id: 'w-5',
    slug: 'cloudwalk-everyday-comfort-mule',
    name: 'CloudWalk Everyday Comfort Mule',
    category: 'Women',
    subcategory: 'Comfort Mules',
    price: 1799,
    originalPrice: 2699,
    rating: 4.8,
    reviewsCount: 275,
    img: '/products/meadow-cork-slide.jpg',
    sizes: ['UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8'],
  },
  {
    id: 'w-6',
    slug: 'riviera-cushioned-low-wedge',
    name: 'Riviera Cushioned Low Wedge',
    category: 'Women',
    subcategory: 'Wedges & Sandals',
    price: 2399,
    originalPrice: 3599,
    rating: 4.8,
    reviewsCount: 210,
    img: 'https://images.unsplash.com/photo-1515347619252-60a4bf4fff4f?q=80&w=800&auto=format&fit=crop',
    sizes: ['UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8'],
  },
];

export function WomensCollection({
  selectedSubcategory = 'All',
  onSelectSubcategory,
  showProductsShelf = true,
}: WomensCollectionProps) {
  const navigate = useNavigate();

  // Hero Banner Slide State
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  // Category Carousel Ref
  const categoriesScrollRef = useRef<HTMLDivElement>(null);

  // Product Shelf State
  const productShelfRef = useRef<HTMLDivElement>(null);
  const { addToCart } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const { openProductModal } = useProductModal();
  const [addedId, setAddedId] = useState<string | null>(null);

  // Auto-advance banner slides
  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % WOMEN_HERO_SLIDES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [isPaused]);

  const handleNextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % WOMEN_HERO_SLIDES.length);
  };

  const handlePrevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + WOMEN_HERO_SLIDES.length) % WOMEN_HERO_SLIDES.length);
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
      const gridElem = document.getElementById('women-products-grid');
      if (gridElem) {
        gridElem.scrollIntoView({ behavior: 'smooth' });
      }
    } else {
      navigate(
        subcategory === 'All'
          ? '/collections/women'
          : `/collections/women?subcategory=${encodeURIComponent(subcategory)}`
      );
    }
  };

  // Product Shelf horizontal scroll
  const scrollProducts = (direction: 'left' | 'right') => {
    if (productShelfRef.current) {
      const scrollAmount = direction === 'left' ? -400 : 400;
      productShelfRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleQuickAdd = (e: React.MouseEvent, product: WomenProductPlaceholder) => {
    e.stopPropagation();
    const primarySize = product.sizes[0] || 'UK 6';
    addToCart({
      id: `${product.id}-${primarySize}`,
      productId: product.id,
      name: product.name,
      category: product.category,
      price: product.price,
      originalPrice: product.originalPrice,
      size: primarySize,
      img: product.img || '/hero/women-nature-landscape.webp',
    });
    setAddedId(product.id);
    setTimeout(() => setAddedId(null), 1600);
  };

  const handleQuickView = (e: React.MouseEvent, product: WomenProductPlaceholder) => {
    e.stopPropagation();
    openProductModal({
      id: product.id,
      name: product.name,
      rating: product.rating,
      price: `₹${product.price.toLocaleString('en-IN')}`,
      originalPrice: `₹${product.originalPrice.toLocaleString('en-IN')}`,
      tag: product.tag || 'Women',
      img: product.img || '/hero/women-nature-landscape.webp',
      category: product.category,
      slug: product.slug,
    });
  };

  const handleWishlistToggle = (e: React.MouseEvent, product: WomenProductPlaceholder) => {
    e.stopPropagation();
    toggleWishlist({
      id: product.id,
      name: product.name,
      price: product.price,
      originalPrice: product.originalPrice,
      category: product.category,
      img: product.img || '/hero/women-nature-landscape.webp',
      slug: product.slug,
    });
  };

  return (
    <div className="w-full space-y-8 sm:space-y-12">
      {/* 1. Curated Women's Hero Banner Carousel (Matching Men's Showcase UI) */}
      <section
        aria-label="Women's Footwear Featured Showcase"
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
          {WOMEN_HERO_SLIDES.map((slide, idx) => (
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
          {WOMEN_HERO_SLIDES.length > 1 && (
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
                {WOMEN_HERO_SLIDES.map((slide, idx) => (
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

      {/* 2. "Footwear for Women" Curated Categories Shelf (Matching Men's Showcase UI) */}
      <section aria-label="Footwear for Women" className="space-y-4 sm:space-y-6">
        {/* Header with Title, Description, and Circular Nav Buttons */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 tracking-tight">
              Footwear for Women
            </h2>
            <p className="text-gray-600 text-xs sm:text-sm mt-1.5 leading-relaxed">
              Comfortable footwear for women: floral slides, festive juttis, cushioned block heels and daily flats. Looking for sporty styles?{' '}
              <button
                onClick={() => handleCategoryClick('Casual Sneakers')}
                className="text-gray-900 font-semibold underline underline-offset-2 hover:text-primary transition-colors cursor-pointer"
              >
                Shop Sneakers for Women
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
          {CURATED_WOMEN_CATEGORIES.map((cat) => {
            const isSelected = selectedSubcategory?.toLowerCase() === cat.subcategory.toLowerCase();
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

      {/* 3. Women's Curated Product Shelf (Walk in Bloom) */}
      {showProductsShelf && (
        <section aria-label="Walk in Bloom Curated Shelf" className="space-y-4 sm:space-y-6 pt-2">
          {/* Header with Title & Scroll Controls */}
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <h3 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 tracking-tight">
                Walk in Bloom
              </h3>
            </div>

            {/* Action Controls */}
            <div className="flex items-center gap-3">
              <Link
                to="/collections/women"
                className="text-primary text-xs md:text-sm font-bold cursor-pointer hover:underline tracking-wider uppercase mr-1"
              >
                SEE ALL
              </Link>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => scrollProducts('left')}
                  aria-label="Previous Women's Footwear"
                  className="w-10 h-10 rounded-full border border-gray-200 text-gray-400 hover:text-gray-800 hover:border-gray-400 flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-95"
                >
                  <Icon name="chevron_left" className="w-5 h-5" />
                </button>
                <button
                  onClick={() => scrollProducts('right')}
                  aria-label="Next Women's Footwear"
                  className="w-10 h-10 rounded-full border-2 border-primary text-primary hover:bg-primary hover:text-white flex items-center justify-center transition-all duration-200 cursor-pointer shadow-xs active:scale-95"
                >
                  <Icon name="chevron_right" className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {/* Horizontal Product Cards Carousel */}
          <div
            ref={productShelfRef}
            className="flex gap-4 sm:gap-6 overflow-x-auto pb-5 pt-1 snap-x snap-mandatory scrollbar-none"
          >
            {WOMEN_PLACEHOLDER_PRODUCTS.map((product) => {
              const isWishlisted = isInWishlist(product.id || product.slug);
              const isAdded = addedId === product.id;

              return (
                <div
                  key={product.id}
                  onClick={() => navigate(`/products/${product.slug}`)}
                  className="group w-[280px] sm:w-[320px] md:w-[340px] shrink-0 snap-start flex flex-col bg-white rounded-2xl md:rounded-3xl overflow-hidden border border-gray-100 hover:border-gray-200 shadow-xs hover:shadow-xl transition-all duration-300 hover:-translate-y-1.5 cursor-pointer relative select-none"
                >
                  {/* Visual Canvas */}
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-neutral-100">
                    <img
                      src={product.img}
                      alt={product.name}
                      className="w-full h-full object-cover object-center group-hover:scale-106 transition-transform duration-700 ease-out"
                      loading="lazy"
                    />

                    {/* Wishlist Button */}
                    <button
                      onClick={(e) => handleWishlistToggle(e, product)}
                      aria-label="Add to Wishlist"
                      className={`absolute top-3.5 left-3.5 z-20 w-8 h-8 rounded-full bg-white/90 hover:bg-white backdrop-blur-md text-gray-700 flex items-center justify-center shadow-xs transition-all hover:scale-110 active:scale-90 ${
                        isWishlisted ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <Icon
                        name="favorite"
                        filled={isWishlisted}
                        className={`w-4 h-4 transition-colors ${
                          isWishlisted ? 'text-primary fill-primary' : 'text-gray-600'
                        }`}
                      />
                    </button>

                    {/* Star Rating Pill */}
                    <div className="absolute top-3.5 right-3.5 z-20 flex items-center gap-1 bg-white/90 backdrop-blur-md px-2.5 py-0.5 rounded-full shadow-xs text-xs font-semibold text-gray-800">
                      <span className="text-amber-500 text-xs">★</span>
                      <span>{product.rating.toFixed(1)}</span>
                    </div>

                    {/* Hover Quick Action Buttons */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />

                    <div className="absolute bottom-3 inset-x-3 z-20 flex gap-2 opacity-0 group-hover:opacity-100 transition-all duration-300 translate-y-2 group-hover:translate-y-0">
                      <button
                        onClick={(e) => handleQuickView(e, product)}
                        title="Quick View"
                        className="flex-1 py-2 px-3 bg-white/95 hover:bg-gray-900 hover:text-white text-gray-900 rounded-xl text-[11px] font-bold uppercase tracking-wider shadow-md transition-colors cursor-pointer"
                      >
                        Quick View
                      </button>
                      <button
                        onClick={(e) => handleQuickAdd(e, product)}
                        title="Add to Bag"
                        className={`flex-1 py-2 px-3 rounded-xl text-[11px] font-bold uppercase tracking-wider shadow-md transition-all cursor-pointer ${
                          isAdded
                            ? 'bg-emerald-600 text-white'
                            : 'bg-primary hover:bg-[#8A2600] text-white'
                        }`}
                      >
                        {isAdded ? '✓ Added' : '+ Add to Bag'}
                      </button>
                    </div>
                  </div>

                  {/* Information Bar */}
                  <div className="p-4 sm:p-5 flex flex-col flex-1 bg-white">
                    <span className="text-[10px] sm:text-[11px] font-bold text-gray-400 tracking-[0.18em] uppercase truncate block mb-1">
                      {product.category} • {product.subcategory}
                    </span>

                    <div className="flex items-baseline justify-between gap-3 mt-auto">
                      <h4
                        className="text-sm sm:text-base font-semibold text-gray-900 group-hover:text-primary transition-colors truncate"
                        title={product.name}
                      >
                        {product.name}
                      </h4>
                      <div className="flex items-baseline gap-1.5 shrink-0">
                        <span className="text-sm sm:text-base font-bold text-gray-900">
                          ₹{product.price.toLocaleString('en-IN')}
                        </span>
                        {product.originalPrice && (
                          <span className="text-xs text-gray-400 line-through">
                            ₹{product.originalPrice.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

// Named alias for consistency with MenCollectionShowcase
export { WomensCollection as WomenCollectionShowcase };
