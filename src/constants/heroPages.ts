import { COLLECTIONS_CONFIG } from './site';
import type { HeroSlide } from '../context/HeroContext';

/**
 * The major storefront pages whose hero banner is editable in the admin panel.
 * Each keeps its own list of slides (stored in `hero_slides.page`). Themed
 * collection pages (festive, gym, ...) are not editable: they always show their
 * built-in banner from COLLECTIONS_CONFIG.
 */
export interface HeroPageMeta {
  id: string;
  label: string;
  path: string;
  /** How the banner is laid out on this page, shown to the admin as a sizing hint. */
  layout: 'home' | 'wide' | 'login';
}

const SECTION_SLUGS = new Set(['men', 'women', 'kids']);

export const HERO_PAGES: HeroPageMeta[] = [
  { id: 'home', label: 'Homepage', path: '/', layout: 'home' },
  { id: 'all', label: 'All collections', path: '/collections', layout: 'wide' },
  { id: 'men', label: 'Men', path: '/collections/men', layout: 'wide' },
  { id: 'women', label: 'Women', path: '/collections/women', layout: 'wide' },
  { id: 'kids', label: 'Kids', path: '/collections/kids', layout: 'wide' },
  { id: 'login', label: 'Login page', path: '/login', layout: 'login' },
];

export const HERO_PAGE_IDS = new Set(HERO_PAGES.map((p) => p.id));

export function getHeroPageMeta(page: string): HeroPageMeta {
  return HERO_PAGES.find((p) => p.id === page) ?? HERO_PAGES[0];
}

/** Banner image sizing advice for the admin form, per page layout. */
export const HERO_LAYOUT_HINTS: Record<HeroPageMeta['layout'], { desktop: string; mobile: string }> = {
  home: {
    desktop: 'Landscape 16:9, e.g. 1920 × 1080px.',
    mobile: 'Portrait 9:16, e.g. 1080 × 1920px. If left empty, the desktop image is used.',
  },
  wide: {
    desktop: 'Wide banner about 2.4:1, e.g. 1920 × 800px. Keep key content in the centre.',
    mobile: 'Phones show this banner at about 16:7, e.g. 1200 × 525px. If left empty, the desktop image is used.',
  },
  login: {
    desktop: 'Tall portrait image for the left panel on laptops, e.g. 1080 × 1440px.',
    mobile: 'Phones show a short wide strip, e.g. 1200 × 450px. If left empty, the desktop image is used.',
  },
};

// ─── Factory defaults (what each page showed before it was made editable) ────

const HOME_DEFAULTS: HeroSlide[] = [
  {
    id: 'timeless-style',
    page: 'home',
    isFullBanner: true,
    scriptText: 'A Classic Redefined',
    title: 'STEP INTO TIMELESS STYLE',
    subtitle: 'RETRO SNEAKERS. EVERYDAY CHARACTER.',
    ctaText: 'EXPLORE THE COLLECTION',
    to: '/collections/men',
    img: '/hero/retro-timeless-landscape.jpg',
    imgWebp: '/hero/retro-timeless-landscape.webp',
    mobileImg: '/hero/retro-timeless-portrait.jpg',
    mobileImgWebp: '/hero/retro-timeless-portrait.webp',
    alt: 'Step Into Timeless Style - Retro Sneakers Everyday Character',
    isActive: true,
  },
  {
    id: 'nature-step',
    page: 'home',
    isFullBanner: true,
    scriptText: "The Women's Collection",
    title: 'NATURE IN EVERY STEP',
    subtitle: 'HANDCRAFTED FLORALS & ORTHOPEDIC COMFORT.',
    ctaText: "SHOP WOMEN'S",
    to: '/collections/women',
    img: '/hero/women-nature-landscape.jpg',
    imgWebp: '/hero/women-nature-landscape.webp',
    mobileImg: '/hero/women-nature-portrait.jpg',
    mobileImgWebp: '/hero/women-nature-portrait.webp',
    alt: "Nature in Every Step - Handcrafted Women's Footwear",
    isActive: true,
  },
  {
    id: 'heritage-street',
    page: 'home',
    isFullBanner: true,
    scriptText: 'Artisan Made in India',
    title: 'HERITAGE STREET SNEAKERS',
    subtitle: 'VINTAGE SILHOUETTES. MODERN MEMORY FOAM.',
    ctaText: 'EXPLORE ALL DROPS',
    to: '/collections',
    img: '/hero/retro-timeless-sports.jpg',
    mobileImg: '/products/retro-porsche-sneaker.jpg',
    alt: 'Heritage Street Sneakers - Vintage Silhouettes Modern Memory Foam',
    isActive: true,
  },
];

const imageOnly = (page: string, id: string, img: string, alt: string): HeroSlide => ({
  id: `${page}-${id}`,
  page,
  isFullBanner: true,
  to: '',
  img,
  alt,
  isActive: true,
});

const SECTION_DEFAULTS: HeroSlide[] = [
  {
    id: 'all-men-retro',
    page: 'all',
    isFullBanner: true,
    scriptText: "Men's Signature",
    title: "Men's Handcrafted Collection",
    subtitle: 'Retro low-tops, vintage gum soles & genuine Agra burnished leather',
    ctaText: 'Explore Collection',
    to: '/collections/men',
    img: '/hero/walkaroo-men-premium-banner.jpg',
    alt: "Premium Picks for Every Step - Men's Handcrafted Footwear Collection",
    isActive: true,
  },
  {
    id: 'all-women-nature',
    page: 'all',
    isFullBanner: true,
    scriptText: "Women's Exclusive",
    title: "Women's Collection in Bloom",
    subtitle: 'Contoured floral cork slides, pastel sneakers & all-day comfort block heels',
    ctaText: 'Explore Collection',
    to: '/collections/women',
    img: '/hero/women-nature-landscape.webp',
    alt: "Women's Collection in Bloom - Botanical Cork Slides & Pastel Sneakers",
    isActive: true,
  },
  {
    id: 'all-kids-playful',
    page: 'all',
    isFullBanner: true,
    scriptText: 'Kids & Junior',
    title: "Playful Kids' Sneakers",
    subtitle: 'Shock-absorbing easy-strap sneakers built for non-stop playground adventures',
    ctaText: 'Explore Collection',
    to: '/collections/kids',
    img: '/hero/category-kids.webp',
    alt: "Playful Steps for Little Feet - Kids' Handcrafted Sneakers & Sandals",
    isActive: true,
  },
  {
    id: 'all-comfort-daily',
    page: 'all',
    isFullBanner: true,
    scriptText: 'All-Day Comfort',
    title: 'Daily Comfort & Orthopedic Chappals',
    subtitle: '12+ hour commute comfort with double-density cloud cushioning',
    ctaText: 'Explore Collection',
    to: '/collections/daily-comfort',
    img: '/hero/walkaroo-men-comfort-banner.jpg',
    alt: 'Comfort Crafted for Every Step - Doctor-Recommended Arch Support Footwear',
    isActive: true,
  },
  imageOnly('men', 'premium-picks', '/hero/walkaroo-men-premium-banner.jpg', "Premium Picks for Every Step - Men's Handcrafted Footwear Collection"),
  imageOnly('men', 'comfort-crafted', '/hero/walkaroo-men-comfort-banner.jpg', "Comfort Crafted for Every Step - Men's Sandal & Slide Collection"),
  imageOnly('women', 'nature-steps', '/hero/women-nature-landscape.webp', "Nature In Every Step - Handcrafted Women's Floral Sandals & Cushion Slides"),
  imageOnly('women', 'walk-in-bloom', '/hero/category-women.webp', 'Walk in Bloom - Handcrafted Juttis, Heels & Festive Footwear'),
  imageOnly('kids', 'playful-steps', '/hero/category-kids.webp', "Playful Steps for Little Feet - Kids' Handcrafted Sneakers & Sandals"),
  imageOnly('kids', 'playground-runners', '/products/kids-playful-sneaker.jpg', "Built for Playground Adventures - Easy-Strap Kids' Footwear"),
];

const THEMATIC_DEFAULTS: HeroSlide[] = COLLECTIONS_CONFIG.filter((c) => !SECTION_SLUGS.has(c.slug)).map(
  (c) => ({
    id: `${c.slug}-default`,
    page: c.slug,
    isFullBanner: true,
    scriptText: c.countLabel,
    title: c.headline,
    subtitle: c.description,
    to: '',
    img: c.img,
    alt: c.name,
    isActive: true,
  })
);

const LOGIN_DEFAULTS: HeroSlide[] = [
  {
    id: 'login-default',
    page: 'login',
    isFullBanner: true,
    title: 'Handcrafted for every step.',
    to: '',
    img: '/hero/women-nature-portrait.webp',
    alt: '',
    isActive: true,
  },
];

export const DEFAULT_HERO_SLIDES: HeroSlide[] = [
  ...HOME_DEFAULTS,
  ...SECTION_DEFAULTS,
  ...LOGIN_DEFAULTS,
];

export function getDefaultSlidesForPage(page: string): HeroSlide[] {
  return [...DEFAULT_HERO_SLIDES, ...THEMATIC_DEFAULTS].filter((s) => s.page === page);
}
