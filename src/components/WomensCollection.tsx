import React, { useRef, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from './ui/Icon';
import { PageHeroCarousel } from './PageHeroCarousel';
import { useWishlist } from '../context/WishlistContext';
import { useProductModal } from '../context/ProductModalContext';
import { useProductCatalog } from '../context/ProductContext';
import { FALLBACK_BEST_SELLERS } from '../lib/bestSellerAlgorithm';
import { matchesGender, sortProducts } from '../lib/collectionFilters';
import type { Product } from '../types/product';

export interface WomensCollectionProps {
  selectedSubcategory?: string;
  selectedGroup?: string | null;
  onSelectSubcategory?: (subcategory: string) => void;
  onSelectGroup?: (group: string | null) => void;
  showProductsShelf?: boolean;
  /** Optional product counts per subcategory. */
  subcategoryCounts?: Map<string, number>;
}

interface CuratedWomenCategory {
  id: string;
  title: string;
  subtitle: string;
  img: string;
  groupName: string;
  alt: string;
}

const CURATED_WOMEN_CATEGORIES: CuratedWomenCategory[] = [
  {
    id: 'womens-slippers-sandals',
    title: 'Slippers & Sandals',
    subtitle: 'Daily Wear, Flat & Heel Sandals',
    img: '/products/floral-botanical-slide.jpg',
    groupName: 'Slippers & Sandals',
    alt: "Women's Daily Wear Slippers, Flat & Heel Sandals",
  },
  {
    id: 'womens-fancy',
    title: 'Fancy Heels & Wedding',
    subtitle: 'Fancy Heels, Point Heels & Fancy Flats',
    img: 'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?q=80&w=800&auto=format&fit=crop',
    groupName: 'Fancy',
    alt: "Women's Fancy Heels, Pencil Heels & Wedding Footwear",
  },
  {
    id: 'womens-shoes',
    title: 'Sneakers & Shoes',
    subtitle: 'Sneakers, Loafers, Sports & Ballet Flats',
    img: '/products/womens-in-bloom-sneaker.jpg',
    groupName: 'Shoes',
    alt: "Women's Sneakers, Loafers, Casual, Sports & Formal Shoes",
  },
  {
    id: 'womens-ethnic-ortho',
    title: 'Ethnic Footwear & Ortho',
    subtitle: 'Traditional Chappals & Ortho Support',
    img: 'https://images.unsplash.com/photo-1535043934128-cf0b28d52f95?q=80&w=800&auto=format&fit=crop',
    groupName: 'Ethnic Footwear & Ortho',
    alt: "Women's Traditional Chappals & Orthopaedic Slippers and Sandals",
  },
  {
    id: 'womens-flipflops-clogs',
    title: 'Flip-Flops & Clogs',
    subtitle: 'Flip-Flops, Casual Flip-Flops & Clogs',
    img: '/products/meadow-cork-slide.jpg',
    groupName: 'Flip-Flops & Clogs',
    alt: "Women's Flip-Flops, Casual Flip-Flops & Clogs",
  },
];

export function WomensCollection({
  selectedGroup,
  onSelectSubcategory,
  onSelectGroup,
  showProductsShelf = true,
}: WomensCollectionProps) {
  const navigate = useNavigate();

  // Category Carousel Ref
  const categoriesScrollRef = useRef<HTMLDivElement>(null);

  // Product Shelf State
  const productShelfRef = useRef<HTMLDivElement>(null);
  const { toggleWishlist, isInWishlist } = useWishlist();
  const { openProductModal } = useProductModal();
  const { activeProducts } = useProductCatalog();

  const womenProducts = useMemo(() => {
    const catalog = activeProducts.length > 0 ? activeProducts : FALLBACK_BEST_SELLERS;
    return catalog.filter((p) => matchesGender(p, 'women'));
  }, [activeProducts]);
  const shelfProducts = useMemo(() => sortProducts(womenProducts, 'featured').slice(0, 8), [womenProducts]);

  // Category horizontal scroll buttons
  const scrollCategories = (direction: 'left' | 'right') => {
    if (categoriesScrollRef.current) {
      const scrollAmount = direction === 'left' ? -320 : 320;
      categoriesScrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleGroupClick = (groupName: string) => {
    if (onSelectGroup) {
      onSelectGroup(selectedGroup?.toLowerCase() === groupName.toLowerCase() ? null : groupName);
      const gridElem = document.getElementById('women-products-grid');
      if (gridElem) {
        gridElem.scrollIntoView({ behavior: 'smooth' });
      }
    } else if (onSelectSubcategory) {
      onSelectSubcategory('All');
    } else {
      navigate(`/collections/women?group=${encodeURIComponent(groupName)}`);
    }
  };

  // Product Shelf horizontal scroll
  const scrollProducts = (direction: 'left' | 'right') => {
    if (productShelfRef.current) {
      const scrollAmount = direction === 'left' ? -400 : 400;
      productShelfRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleQuickView = (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    openProductModal({ ...product });
  };

  const handleWishlistToggle = (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    toggleWishlist({
      id: product.id,
      name: product.name,
      price: product.price,
      originalPrice: product.originalPrice,
      category: product.category,
      img: product.img || '/hero/women-nature-landscape.webp',
      slug: product.slug,
      stock: product.variants?.reduce((sum, v) => sum + v.stock, 0),
    });
  };

  const Heading = showProductsShelf ? 'h2' : 'h1';

  return (
    <div className="w-full space-y-8 sm:space-y-12">
      {/* 1. Hero banner carousel (editable per page in Admin → Hero Banners) */}
      <PageHeroCarousel page="women" ariaLabel="Women's Footwear Featured Showcase" />

      {/* 2. "Footwear for Women" Curated Categories Shelf (Matching Men's Showcase UI) */}
      <section aria-label="Footwear for Women" className="space-y-4 sm:space-y-6">
        {/* Header with Title, Description, and Circular Nav Buttons */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <Heading className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 tracking-tight">
              Footwear for Women
            </Heading>
            <p className="text-gray-600 text-xs sm:text-sm mt-1.5 leading-relaxed">
              Slippers &amp; sandals, fancy wedding heels, everyday shoes, ethnic chappals &amp; ortho support. Looking for closed styles?{' '}
              <button
                onClick={() => handleGroupClick('Shoes')}
                className="text-gray-900 font-semibold underline underline-offset-2 hover:text-primary transition-colors cursor-pointer"
              >
                Shop Shoes for Women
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
            const isSelected = selectedGroup?.toLowerCase() === cat.groupName.toLowerCase();
            return (
              <div
                key={cat.id}
                onClick={() => handleGroupClick(cat.groupName)}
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
                <div className="mt-3 flex items-start justify-between gap-2 px-1">
                  <div className="min-w-0">
                    <span
                      className={`block text-sm sm:text-base font-bold transition-colors truncate ${
                        isSelected ? 'text-primary' : 'text-gray-900 group-hover:text-primary'
                      }`}
                    >
                      {cat.title}
                    </span>
                    <span className="block text-[11px] text-gray-500 truncate">{cat.subtitle}</span>
                  </div>
                  <span
                    className={`text-base font-bold transition-transform duration-300 group-hover:translate-x-1 shrink-0 ${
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
      {showProductsShelf && shelfProducts.length > 0 && (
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
            {shelfProducts.map((product) => {
              const isWishlisted = isInWishlist(product.id || product.slug);

              return (
                <div
                  key={product.id}
                  onClick={() => navigate(`/products/${product.slug}`)}
                  className="group w-[220px] sm:w-[250px] md:w-[280px] lg:w-[300px] shrink-0 snap-start flex flex-col bg-white rounded-2xl md:rounded-3xl overflow-hidden border border-gray-100 hover:border-gray-200 shadow-xs hover:shadow-xl transition-all duration-300 hover:-translate-y-1.5 cursor-pointer relative select-none"
                >
                  {/* 1:1 Visual Canvas */}
                  <div className="relative aspect-square w-full overflow-hidden bg-neutral-100">
                    <img
                      src={product.img}
                      alt={product.name}
                      width={300}
                      height={300}
                      decoding="async"
                      className="w-full h-full object-contain object-center transition-opacity duration-300"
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
                        onClick={(e) => handleQuickView(e, product)}
                        title="Choose a size and add to bag"
                        className="flex-1 py-2 px-3 rounded-xl text-[11px] font-bold uppercase tracking-wider shadow-md transition-all cursor-pointer bg-primary hover:bg-[#5E0018] text-white"
                      >
                        + Add to Bag
                      </button>
                    </div>
                  </div>

                  {/* Information Bar */}
                  <div className="p-4 sm:p-5 flex flex-col flex-1 bg-white">
                    <span className="text-[10px] sm:text-[11px] font-bold text-gray-400 tracking-[0.18em] uppercase truncate block mb-1">
                      {product.category}{product.subcategory ? ` • ${product.subcategory}` : ''}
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
