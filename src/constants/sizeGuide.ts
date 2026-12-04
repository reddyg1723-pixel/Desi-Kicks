export type SizeGuideCategoryId = 'men' | 'women' | 'youth' | 'kids' | 'eu';

export interface SizeGuideRow {
  category: SizeGuideCategoryId;
  sizeLabel: string;
  minCm: number;
  maxCm: number;
  notes?: string;
}

export interface SizeGuideCategoryMeta {
  id: SizeGuideCategoryId;
  label: string;
  shortLabel: string;
  subtitle: string;
  /** Default growing/comfort buffer added to raw foot length in cm (Rule 1). */
  defaultBufferCm: number;
  bufferLabel: string;
  isKids: boolean;
}

export const ADULT_BUFFER_CM = 0.5;
export const KIDS_BUFFER_CM = 1.0;

export const SIZE_GUIDE_CATEGORIES: SizeGuideCategoryMeta[] = [
  {
    id: 'men',
    label: 'Men / India (UK 6–18)',
    shortLabel: 'Men / India',
    subtitle: 'Standard Indian & UK men’s sizing from UK 6 up to extended UK 18.',
    defaultBufferCm: ADULT_BUFFER_CM,
    bufferLabel: '+0.5 cm adult comfort buffer applied automatically',
    isKids: false,
  },
  {
    id: 'women',
    label: 'Women (UK 6–12)',
    shortLabel: 'Women (6–12)',
    subtitle: 'Women’s sizing from UK 6 to UK 12 (Extended). For UK 1–5, see Youth / Petite Women.',
    defaultBufferCm: ADULT_BUFFER_CM,
    bufferLabel: '+0.5 cm adult comfort buffer applied automatically',
    isKids: false,
  },
  {
    id: 'youth',
    label: 'Youth / Petite Women (UK 1–5)',
    shortLabel: 'Youth / Petite (1–5)',
    subtitle: 'Older girls, youth & petite women UK 1–5 (+1.0 cm growing room for kids, +0.5 cm for adults).',
    defaultBufferCm: KIDS_BUFFER_CM,
    bufferLabel: '+1.0 cm growing room buffer (switchable to +0.5 cm for petite adults)',
    isKids: true,
  },
  {
    id: 'kids',
    label: 'Small / Kids (UK 5–13)',
    shortLabel: 'Small / Kids',
    subtitle: 'Younger kids & older kids small sizing (UK 5 Small – UK 13 Small).',
    defaultBufferCm: KIDS_BUFFER_CM,
    bufferLabel: '+1.0 cm kids growing room buffer applied automatically',
    isKids: true,
  },
  {
    id: 'eu',
    label: 'EU Footwear (EU 15–20)',
    shortLabel: 'EU (15–20)',
    subtitle: 'Infant & toddler European sizing (8.0 cm – 12.0 cm).',
    defaultBufferCm: KIDS_BUFFER_CM,
    bufferLabel: '+1.0 cm kids growing room buffer applied automatically',
    isKids: true,
  },
];

export const SIZE_GUIDE_ROWS: Record<SizeGuideCategoryId, SizeGuideRow[]> = {
  eu: [
    { category: 'eu', sizeLabel: 'EU 15', minCm: 8.0, maxCm: 8.0, notes: 'Single value (8.0 cm)' },
    { category: 'eu', sizeLabel: 'EU 16', minCm: 8.5, maxCm: 9.0 },
    { category: 'eu', sizeLabel: 'EU 17', minCm: 9.5, maxCm: 10.0 },
    { category: 'eu', sizeLabel: 'EU 18', minCm: 10.0, maxCm: 10.7 },
    { category: 'eu', sizeLabel: 'EU 19', minCm: 10.5, maxCm: 11.4 },
    { category: 'eu', sizeLabel: 'EU 20', minCm: 11.0, maxCm: 12.0 },
  ],
  kids: [
    { category: 'kids', sizeLabel: 'UK 5 (Small)', minCm: 12.6, maxCm: 13.0 },
    { category: 'kids', sizeLabel: 'UK 6 (Small)', minCm: 13.4, maxCm: 14.0 },
    { category: 'kids', sizeLabel: 'UK 7 (Small)', minCm: 14.0, maxCm: 14.7 },
    { category: 'kids', sizeLabel: 'UK 8 (Small)', minCm: 15.0, maxCm: 15.6 },
    { category: 'kids', sizeLabel: 'UK 9 (Small)', minCm: 15.5, maxCm: 16.7 },
    { category: 'kids', sizeLabel: 'UK 10 (Small)', minCm: 16.5, maxCm: 17.3 },
    { category: 'kids', sizeLabel: 'UK 11 (Small)', minCm: 17.2, maxCm: 18.0, notes: 'Older Kids Small (UK 11–13)' },
    { category: 'kids', sizeLabel: 'UK 12 (Small)', minCm: 18.0, maxCm: 18.7 },
    { category: 'kids', sizeLabel: 'UK 13 (Small)', minCm: 19.0, maxCm: 19.3 },
  ],
  youth: [
    { category: 'youth', sizeLabel: 'UK 1', minCm: 19.5, maxCm: 20.0 },
    { category: 'youth', sizeLabel: 'UK 2', minCm: 20.8, maxCm: 21.2, notes: 'Some silhouettes fit 20.5–21.0 cm' },
    { category: 'youth', sizeLabel: 'UK 3', minCm: 21.6, maxCm: 22.0, notes: 'Some silhouettes fit 21.5–22.0 cm' },
    { category: 'youth', sizeLabel: 'UK 4', minCm: 22.5, maxCm: 23.0 },
    { category: 'youth', sizeLabel: 'UK 5', minCm: 23.5, maxCm: 24.0 },
  ],
  women: [
    { category: 'women', sizeLabel: 'UK 6', minCm: 24.1, maxCm: 24.6 },
    { category: 'women', sizeLabel: 'UK 7', minCm: 25.1, maxCm: 25.4 },
    { category: 'women', sizeLabel: 'UK 8', minCm: 25.9, maxCm: 26.2 },
    { category: 'women', sizeLabel: 'UK 9', minCm: 26.7, maxCm: 27.1 },
    { category: 'women', sizeLabel: 'UK 10', minCm: 27.6, maxCm: 27.9 },
    { category: 'women', sizeLabel: 'UK 11 (Extended)', minCm: 28.3, maxCm: 28.8, notes: 'Extended women’s sizing' },
    { category: 'women', sizeLabel: 'UK 12 (Extended)', minCm: 29.0, maxCm: 29.6, notes: 'Extended women’s sizing' },
  ],
  men: [
    { category: 'men', sizeLabel: 'UK 6', minCm: 24.1, maxCm: 25.0 },
    { category: 'men', sizeLabel: 'UK 7', minCm: 25.0, maxCm: 25.7 },
    { category: 'men', sizeLabel: 'UK 8', minCm: 26.0, maxCm: 26.4 },
    { category: 'men', sizeLabel: 'UK 9', minCm: 26.7, maxCm: 27.0 },
    { category: 'men', sizeLabel: 'UK 10', minCm: 27.3, maxCm: 27.9 },
    { category: 'men', sizeLabel: 'UK 11', minCm: 28.3, maxCm: 28.8 },
    { category: 'men', sizeLabel: 'UK 12', minCm: 29.0, maxCm: 29.6 },
    { category: 'men', sizeLabel: 'UK 13', minCm: 29.7, maxCm: 30.5 },
    { category: 'men', sizeLabel: 'UK 14', minCm: 30.3, maxCm: 31.0 },
    { category: 'men', sizeLabel: 'UK 15', minCm: 31.0, maxCm: 31.8 },
    { category: 'men', sizeLabel: 'UK 16', minCm: 31.7, maxCm: 32.0 },
    { category: 'men', sizeLabel: 'UK 17', minCm: 32.3, maxCm: 32.7 },
    { category: 'men', sizeLabel: 'UK 18', minCm: 33.0, maxCm: 33.3 },
  ],
};

export interface SizeRecommendationResult {
  category: SizeGuideCategoryId;
  rawFootLengthCm: number;
  bufferCm: number;
  targetLengthCm: number;
  recommendedRow: SizeGuideRow;
  isBelowRange: boolean;
  isAboveRange: boolean;
}

export function getCategoryMeta(category: SizeGuideCategoryId): SizeGuideCategoryMeta {
  return SIZE_GUIDE_CATEGORIES.find((c) => c.id === category) ?? SIZE_GUIDE_CATEGORIES[0];
}

export function formatCmRange(row: SizeGuideRow): string {
  if (row.minCm === row.maxCm) {
    return `${row.minCm.toFixed(1)} cm`;
  }
  return `${row.minCm.toFixed(1)} – ${row.maxCm.toFixed(1)} cm`;
}

export function formatInchRange(row: SizeGuideRow): string {
  const minIn = (row.minCm / 2.54).toFixed(1);
  const maxIn = (row.maxCm / 2.54).toFixed(1);
  if (minIn === maxIn) {
    return `${minIn} in`;
  }
  return `${minIn} – ${maxIn} in`;
}

/**
 * Matches a raw foot length in cm against the selected sizing category.
 * Applies +0.5 cm for adult footwear and +1.0 cm for kids' / growing-room footwear
 * before finding the best-fitting size row.
 */
export function recommendSizeFromFootLength(
  rawFootLengthCm: number,
  category: SizeGuideCategoryId,
  bufferOverrideCm?: number,
): SizeRecommendationResult | null {
  if (!Number.isFinite(rawFootLengthCm) || rawFootLengthCm <= 0) return null;

  const meta = getCategoryMeta(category);
  const bufferCm = bufferOverrideCm ?? meta.defaultBufferCm;
  const targetLengthCm = Math.round((rawFootLengthCm + bufferCm) * 10) / 10;

  const rows = SIZE_GUIDE_ROWS[category];
  const first = rows[0];
  const last = rows[rows.length - 1];

  const isBelowRange = targetLengthCm < first.minCm;
  const isAboveRange = targetLengthCm > last.maxCm;

  const exactOrNextFit = rows.find((row) => row.maxCm >= targetLengthCm);
  const recommendedRow = exactOrNextFit ?? last;

  return {
    category,
    rawFootLengthCm,
    bufferCm,
    targetLengthCm,
    recommendedRow,
    isBelowRange,
    isAboveRange,
  };
}

/**
 * Normalizes labels like "UK 11 (Extended)" -> "UK 11" so product variant sizes
 * (e.g. "UK 11") match table rows cleanly.
 */
export function sizeLabelsMatch(a?: string, b?: string): boolean {
  if (!a || !b) return false;
  const norm = (val: string) => val.replace(/\s*\(.*?\)\s*/g, '').trim().toLowerCase();
  return norm(a) === norm(b);
}

/** Infers the best default size guide tab for a given product. */
export function inferSizeGuideCategory(product?: {
  gender?: string;
  category?: string;
  name?: string;
  sizes?: string[];
}): SizeGuideCategoryId {
  if (!product) return 'men';
  const haystack = `${product.gender ?? ''} ${product.category ?? ''} ${product.name ?? ''}`.toLowerCase();

  if (haystack.includes('kid') || haystack.includes('toddler') || haystack.includes('infant')) {
    if (product.sizes?.some((s) => /^EU/i.test(s))) return 'eu';
    if (product.sizes?.some((s) => /small/i.test(s))) return 'kids';
    if (product.sizes?.some((s) => /^UK\s*[1-5]\b/i.test(s))) return 'youth';
    return 'kids';
  }
  if (haystack.includes('women')) {
    const hasPetiteOnly =
      product.sizes?.length &&
      product.sizes.every((s) => /^UK\s*[1-5]\b/i.test(s));
    return hasPetiteOnly ? 'youth' : 'women';
  }
  return 'men';
}

/**
 * Looks up matching cm rows for a product's listed sizes (used in Quick View).
 */
export function getSizeRowsForProduct(product?: {
  gender?: string;
  category?: string;
  name?: string;
  sizes?: string[];
}): { category: SizeGuideCategoryMeta; rows: SizeGuideRow[] } {
  const categoryId = inferSizeGuideCategory(product);
  const meta = getCategoryMeta(categoryId);
  const allRows =
    categoryId === 'women'
      ? [...SIZE_GUIDE_ROWS.youth, ...SIZE_GUIDE_ROWS.women]
      : SIZE_GUIDE_ROWS[categoryId];

  if (!product?.sizes?.length) {
    return { category: meta, rows: SIZE_GUIDE_ROWS[categoryId] };
  }

  const matched = allRows.filter((row) =>
    product.sizes!.some((sz) => sizeLabelsMatch(sz, row.sizeLabel)),
  );
  return {
    category: meta,
    rows: matched.length > 0 ? matched : SIZE_GUIDE_ROWS[categoryId],
  };
}
