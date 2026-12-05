import type { Product } from '../types/product';
import type { CollectionMeta } from '../constants/site';

export type GenderSlug = 'men' | 'women' | 'kids';
export type SortKey = 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'rating';

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'featured', label: 'Popular' },
  { value: 'newest', label: 'Newest' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
  { value: 'rating', label: 'Top Rated' },
];

export interface PriceBucket {
  id: string;
  label: string;
  min: number;
  max: number;
}

export const PRICE_BUCKETS: PriceBucket[] = [
  { id: 'under-1500', label: 'Under ₹1,500', min: 0, max: 1499 },
  { id: '1500-2500', label: '₹1,500 – ₹2,500', min: 1500, max: 2500 },
  { id: '2500-4000', label: '₹2,500 – ₹4,000', min: 2501, max: 4000 },
  { id: 'over-4000', label: 'Over ₹4,000', min: 4001, max: Infinity },
];

export const DISCOUNT_THRESHOLDS = [10, 25, 35, 50, 60, 70] as const;

export function getProductDiscountPercent(p: Product): number {
  if (!p.originalPrice || p.originalPrice <= p.price || p.price <= 0) return 0;
  return Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100);
}

export function isProductWaterproof(p: Product): boolean {
  if (typeof p.isWaterproof === 'boolean') return p.isWaterproof;
  const text = `${p.name} ${p.tag || ''} ${p.upperMaterial || ''} ${p.description || ''}`.toLowerCase();
  return /\b(waterproof|water[- ]?resistant)\b/i.test(text);
}

export const isGenderSlug = (slug?: string): slug is GenderSlug =>
  slug === 'men' || slug === 'women' || slug === 'kids';

const isAccessory = (p: Product) => p.category.toLowerCase() === 'accessories';
const isKidsProduct = (p: Product) =>
  p.gender === 'Kids' || /\bkids?\b/i.test(p.category);

/**
 * Gender pages use the product's explicit gender, never loose keywords.
 * (Keyword matching leaked e.g. "women" → "men" and every sneaker into every page.)
 * Unisex adult footwear appears on both the Men and Women pages.
 */
export function matchesGender(p: Product, slug: GenderSlug): boolean {
  if (isAccessory(p)) return false;
  if (slug === 'kids') return isKidsProduct(p);
  if (isKidsProduct(p)) return false;

  const target = slug === 'men' ? 'Men' : 'Women';
  if (p.gender) return p.gender === target || p.gender === 'Unisex';
  // No gender set: fall back to a whole-word category match ("Men" never matches "Women").
  return new RegExp(`\\b${slug}('?s)?\\b`, 'i').test(p.category);
}

export function matchesCollection(p: Product, collection: CollectionMeta): boolean {
  if (isGenderSlug(collection.slug)) return matchesGender(p, collection.slug);
  const haystack = `${p.name} ${p.category} ${p.subcategory || ''} ${p.tag || ''}`.toLowerCase();
  return collection.categoryKeywords.some((kw) => haystack.includes(kw));
}

// ---- Stock helpers --------------------------------------------------------

export const totalStock = (p: Product) => p.variants?.reduce((sum, v) => sum + v.stock, 0);

export const isInStock = (p: Product) => {
  const stock = totalStock(p);
  return stock === undefined || stock > 0;
};

export const hasSizeInStock = (p: Product, size: string) => {
  if (p.variants?.length) return p.variants.some((v) => v.size === size && v.stock > 0);
  return p.sizes?.includes(size) ?? false;
};

const sizeNumber = (size: string) => parseFloat(size.replace(/[^0-9.]/g, '')) || 0;

export const sortSizes = (sizes: Iterable<string>) =>
  [...new Set(sizes)].sort((a, b) => sizeNumber(a) - sizeNumber(b) || a.localeCompare(b));

export const allSizes = (products: Product[]) =>
  sortSizes(products.flatMap((p) => p.sizes ?? p.variants?.map((v) => v.size) ?? []));

// ---- Filtering & sorting --------------------------------------------------

export type WaterproofFilter = 'waterproof' | 'non-waterproof';

export interface CollectionFilterState {
  genders: string[];
  groups: string[];
  subcategories: string[];
  sizes: string[];
  waterproof: WaterproofFilter[];
  minDiscount: number | null;
  priceRange: [number, number] | null;
  inStockOnly: boolean;
  sort: SortKey;
}

export function applyFilters(
  products: Product[],
  f: CollectionFilterState,
  groupToSubcategories?: Map<string, Set<string>>,
  skip?: keyof CollectionFilterState
): Product[] {
  return products.filter((p) => {
    if (skip !== 'genders' && f.genders.length > 0) {
      const matchesAnyGender = f.genders.some((g) => {
        const lower = g.toLowerCase();
        if (lower === 'men' || lower === 'women' || lower === 'kids') {
          return matchesGender(p, lower);
        }
        return p.gender?.toLowerCase() === lower;
      });
      if (!matchesAnyGender) return false;
    }

    if (skip !== 'groups' && f.groups.length > 0) {
      const sub = p.subcategory?.toLowerCase() || '';
      const cat = p.category?.toLowerCase() || '';
      const matchesAnyGroup = f.groups.some((grp) => {
        const grpLower = grp.toLowerCase();
        if (sub === grpLower || cat === grpLower) return true;
        const set = groupToSubcategories?.get(grpLower);
        return set ? set.has(sub) : false;
      });
      if (!matchesAnyGroup) return false;
    }

    if (skip !== 'subcategories' && f.subcategories.length > 0) {
      const sub = p.subcategory?.toLowerCase() || '';
      const matchesAnySub = f.subcategories.some((s) => s.toLowerCase() === sub);
      if (!matchesAnySub) return false;
    }

    if (skip !== 'sizes' && f.sizes.length > 0 && !f.sizes.some((s) => hasSizeInStock(p, s))) {
      return false;
    }

    if (skip !== 'waterproof' && f.waterproof.length > 0) {
      const wp = isProductWaterproof(p);
      const matchesWp = f.waterproof.some((w) => (w === 'waterproof' ? wp : !wp));
      if (!matchesWp) return false;
    }

    if (
      skip !== 'minDiscount' &&
      f.minDiscount !== null &&
      getProductDiscountPercent(p) < f.minDiscount
    ) {
      return false;
    }

    if (skip !== 'priceRange' && f.priceRange) {
      const [minP, maxP] = f.priceRange;
      if (p.price < minP || p.price > maxP) return false;
    }

    if (skip !== 'inStockOnly' && f.inStockOnly && !isInStock(p)) {
      return false;
    }

    return true;
  });
}

export function sortProducts(products: Product[], sort: SortKey): Product[] {
  const compare: Record<SortKey, (a: Product, b: Product) => number> = {
    featured: (a, b) => (b.totalSold || 0) - (a.totalSold || 0) || (b.rating || 0) - (a.rating || 0),
    newest: (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '') || 0,
    'price-asc': (a, b) => a.price - b.price,
    'price-desc': (a, b) => b.price - a.price,
    rating: (a, b) => (b.rating || 0) - (a.rating || 0) || (b.reviewsCount || 0) - (a.reviewsCount || 0),
  };
  // Sold-out items always sink to the bottom so the first screen is buyable.
  return [...products].sort(
    (a, b) => Number(!isInStock(a)) - Number(!isInStock(b)) || compare[sort](a, b)
  );
}

export function countBy<T extends string>(products: Product[], key: (p: Product) => T | undefined) {
  const counts = new Map<T, number>();
  for (const p of products) {
    const k = key(p);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts;
}
