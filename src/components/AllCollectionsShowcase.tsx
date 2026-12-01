import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './ui/Icon';
import { PageHeroCarousel } from './PageHeroCarousel';

export interface AllCollectionsShowcaseProps {
  selectedSubcategory?: string;
  onSelectSubcategory?: (subcategory: string) => void;
}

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

  // Category Carousel Ref
  const categoriesScrollRef = useRef<HTMLDivElement>(null);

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
      {/* 1. Hero banner carousel (editable per page in Admin → Hero Banners) */}
      <PageHeroCarousel page="all" ariaLabel="Featured collections" />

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
