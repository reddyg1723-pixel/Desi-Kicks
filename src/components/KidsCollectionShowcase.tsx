import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from './ui/Icon';
import { PageHeroCarousel } from './PageHeroCarousel';

export interface KidsCollectionShowcaseProps {
  selectedSubcategory?: string;
  selectedGroup?: string | null;
  onSelectSubcategory?: (subcategory: string) => void;
  onSelectGroup?: (group: string | null) => void;
  subcategoryCounts?: Map<string, number>;
}

interface CuratedKidsCategory {
  id: string;
  title: string;
  subtitle: string;
  img: string;
  groupName: string;
  alt: string;
}

const CURATED_KIDS_CATEGORIES: CuratedKidsCategory[] = [
  {
    id: 'kids-shoes',
    title: 'Shoes',
    subtitle: 'Casual, Sports, School & Light-Shoes',
    img: '/products/kids-playful-sneaker.jpg',
    groupName: 'Shoes',
    alt: "Kids' Casual, Sports, School & Light-Shoes",
  },
  {
    id: 'kids-slippers-sandals',
    title: 'Slippers & Sandals',
    subtitle: 'Daily Wear, Casual, House & Sandals',
    img: 'https://images.unsplash.com/photo-1606107557195-0e29a4b5b4aa?q=80&w=800&auto=format&fit=crop',
    groupName: 'Slippers & Sandals',
    alt: "Kids' Daily Wear Slippers, House Slippers & Sandals",
  },
  {
    id: 'kids-ethnic',
    title: 'Ethnic Footwear',
    subtitle: 'Traditional Chappals & Festive Footwear',
    img: 'https://images.unsplash.com/photo-1535043934128-cf0b28d52f95?q=80&w=800&auto=format&fit=crop',
    groupName: 'Ethnic Footwear',
    alt: "Kids' Traditional Chappals & Festive Footwear",
  },
  {
    id: 'kids-flipflops-clogs',
    title: 'Flip-Flops & Clogs',
    subtitle: 'Flip-Flops & Playful Clogs',
    img: '/hero/category-kids.webp',
    groupName: 'Flip-Flops & Clogs',
    alt: "Kids' Flip-Flops & Clogs",
  },
];

export function KidsCollectionShowcase({
  selectedGroup,
  onSelectSubcategory,
  onSelectGroup,
}: KidsCollectionShowcaseProps) {
  const navigate = useNavigate();

  const categoriesScrollRef = useRef<HTMLDivElement>(null);

  const scrollCategories = (direction: 'left' | 'right') => {
    if (categoriesScrollRef.current) {
      const scrollAmount = direction === 'left' ? -320 : 320;
      categoriesScrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleGroupClick = (groupName: string) => {
    if (onSelectGroup) {
      onSelectGroup(selectedGroup?.toLowerCase() === groupName.toLowerCase() ? null : groupName);
      const gridElem = document.getElementById('kids-products-grid');
      if (gridElem) {
        gridElem.scrollIntoView({ behavior: 'smooth' });
      }
    } else if (onSelectSubcategory) {
      onSelectSubcategory('All');
    } else {
      navigate(`/collections/kids?group=${encodeURIComponent(groupName)}`);
    }
  };

  return (
    <div className="w-full space-y-8 sm:space-y-12">
      {/* 1. Hero banner carousel (editable per page in Admin → Hero Banners) */}
      <PageHeroCarousel page="kids" ariaLabel="Kids' Footwear Featured Showcase" />

      {/* 2. "Footwear for Kids" Curated Categories Shelf */}
      <section aria-label="Footwear for Kids" className="space-y-4 sm:space-y-6">
        {/* Header with Title, Description, and Circular Nav Buttons */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 tracking-tight">
              Footwear for Kids
            </h1>
            <p className="text-gray-600 text-xs sm:text-sm mt-1.5 leading-relaxed">
              Slippers &amp; sandals, school &amp; light-up shoes, ethnic chappals, and flip-flops for kids. Looking for closed styles?{' '}
              <button
                onClick={() => handleGroupClick('Shoes')}
                className="text-gray-900 font-semibold underline underline-offset-2 hover:text-primary transition-colors cursor-pointer"
              >
                Shop Shoes for Kids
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
          {CURATED_KIDS_CATEGORIES.map((cat) => {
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
    </div>
  );
}
