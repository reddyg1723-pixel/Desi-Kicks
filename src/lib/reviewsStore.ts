import type { ProductReview } from '../types/product';
import { SAMPLE_PRODUCT_REVIEWS } from '../constants/productReviews';

export const PRODUCT_REVIEWS_STORE_KEY = 'cys_product_reviews_store';
export const LEGACY_REVIEW_PREFIX = 'desikicks_reviews_';
export const PRODUCT_REVIEWS_EVENT = 'cys-product-reviews-updated';

export interface ProductReviewsStore {
  reviewsBySlug: Record<string, ProductReview[]>;
  deletedIds: string[];
}

export const EMPTY_REVIEWS_STORE: ProductReviewsStore = {
  reviewsBySlug: {},
  deletedIds: [],
};

function normalizeReview(raw: unknown): ProductReview | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!r.id || !r.author || !r.comment) return null;
  const fit =
    r.fitFeedback === 'Runs Small' || r.fitFeedback === 'Runs Large'
      ? r.fitFeedback
      : 'True to Size';
  return {
    id: String(r.id),
    author: String(r.author),
    city: String(r.city ?? ''),
    rating: Math.min(5, Math.max(1, Number(r.rating) || 5)),
    date: String(r.date ?? ''),
    title: String(r.title ?? ''),
    comment: String(r.comment),
    fitFeedback: fit,
    verifiedBuyer: Boolean(r.verifiedBuyer),
    sizePurchased: String(r.sizePurchased ?? ''),
    helpfulCount: Math.max(0, Number(r.helpfulCount) || 0),
    userImages: Array.isArray(r.userImages) ? r.userImages.map(String) : undefined,
  };
}

export function sanitizeReviewsStore(raw: unknown): ProductReviewsStore {
  if (!raw || typeof raw !== 'object') return { reviewsBySlug: {}, deletedIds: [] };
  const obj = raw as Record<string, unknown>;
  const reviewsBySlug: Record<string, ProductReview[]> = {};
  if (obj.reviewsBySlug && typeof obj.reviewsBySlug === 'object') {
    for (const [slug, list] of Object.entries(obj.reviewsBySlug as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue;
      const cleaned = list.map(normalizeReview).filter((x): x is ProductReview => x !== null);
      if (cleaned.length > 0) reviewsBySlug[slug] = cleaned;
    }
  }
  const deletedIds = Array.isArray(obj.deletedIds)
    ? Array.from(new Set(obj.deletedIds.map((x) => String(x)).filter(Boolean)))
    : [];
  return { reviewsBySlug, deletedIds };
}

export function mergeReviewsStores(
  primary: ProductReviewsStore | null | undefined,
  secondary: ProductReviewsStore | null | undefined
): ProductReviewsStore {
  const a = sanitizeReviewsStore(primary);
  const b = sanitizeReviewsStore(secondary);
  const deletedSet = new Set<string>([...a.deletedIds, ...b.deletedIds]);
  const allSlugs = new Set<string>([
    ...Object.keys(a.reviewsBySlug),
    ...Object.keys(b.reviewsBySlug),
  ]);

  const reviewsBySlug: Record<string, ProductReview[]> = {};
  for (const slug of allSlugs) {
    const byId = new Map<string, ProductReview>();
    // Primary wins on helpfulCount / edits, secondary fills gaps
    for (const rev of [...(b.reviewsBySlug[slug] || []), ...(a.reviewsBySlug[slug] || [])]) {
      if (deletedSet.has(rev.id)) continue;
      const existing = byId.get(rev.id);
      if (!existing) {
        byId.set(rev.id, rev);
      } else {
        byId.set(rev.id, {
          ...rev,
          helpfulCount: Math.max(existing.helpfulCount || 0, rev.helpfulCount || 0),
        });
      }
    }
    const list = Array.from(byId.values());
    if (list.length > 0) reviewsBySlug[slug] = list;
  }

  return {
    reviewsBySlug,
    deletedIds: Array.from(deletedSet),
  };
}

export function readLocalReviewsStore(): ProductReviewsStore {
  if (typeof window === 'undefined') return { reviewsBySlug: {}, deletedIds: [] };
  let base: ProductReviewsStore = { reviewsBySlug: {}, deletedIds: [] };
  try {
    const raw = localStorage.getItem(PRODUCT_REVIEWS_STORE_KEY);
    if (raw) base = sanitizeReviewsStore(JSON.parse(raw));
  } catch {
    // ignore corrupt JSON
  }

  const deletedSet = new Set(base.deletedIds);
  const legacyBySlug: Record<string, ProductReview[]> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(LEGACY_REVIEW_PREFIX)) continue;
      const slug = key.slice(LEGACY_REVIEW_PREFIX.length);
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const cleaned = parsed
          .map(normalizeReview)
          .filter((r): r is ProductReview => r !== null && !deletedSet.has(r.id));
        if (cleaned.length > 0) legacyBySlug[slug] = cleaned;
      }
    }
  } catch {
    // ignore
  }

  return mergeReviewsStores(base, { reviewsBySlug: legacyBySlug, deletedIds: base.deletedIds });
}

export function writeLocalReviewsStore(store: ProductReviewsStore): ProductReviewsStore {
  const clean = sanitizeReviewsStore(store);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PRODUCT_REVIEWS_STORE_KEY, JSON.stringify(clean));
      // Sync or prune legacy per-product keys so older reads stay consistent
      const deletedSet = new Set(clean.deletedIds);
      const keysToCheck: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(LEGACY_REVIEW_PREFIX)) keysToCheck.push(key);
      }
      for (const key of keysToCheck) {
        const slug = key.slice(LEGACY_REVIEW_PREFIX.length);
        const explicit = clean.reviewsBySlug[slug];
        if (explicit) {
          localStorage.setItem(key, JSON.stringify(explicit.filter((r) => !deletedSet.has(r.id))));
        } else {
          try {
            const raw = JSON.parse(localStorage.getItem(key) || '[]');
            if (Array.isArray(raw)) {
              const filtered = raw.filter(
                (item: { id?: unknown }) => item?.id && !deletedSet.has(String(item.id))
              );
              localStorage.setItem(key, JSON.stringify(filtered));
            }
          } catch {
            // ignore
          }
        }
      }
      window.dispatchEvent(new CustomEvent(PRODUCT_REVIEWS_EVENT, { detail: clean }));
    } catch {
      // ignore storage errors
    }
  }
  return clean;
}

/**
 * Returns the reviews rendered on ProductDetailPage for a given slug, honoring any deletedIds.
 */
export function getProductReviewsForSlug(
  slug: string,
  store?: ProductReviewsStore | null
): ProductReview[] {
  const merged = mergeReviewsStores(store, readLocalReviewsStore());
  const deletedSet = new Set(merged.deletedIds);

  const stored = (merged.reviewsBySlug[slug] || []).filter((r) => !deletedSet.has(r.id));
  const defaults = (
    SAMPLE_PRODUCT_REVIEWS[slug] ||
    SAMPLE_PRODUCT_REVIEWS['royal-velvet-embroidered-mojari'] ||
    []
  ).filter((r) => !deletedSet.has(r.id));

  if (stored.length === 0) return defaults;

  const byId = new Map<string, ProductReview>();
  for (const r of stored) byId.set(r.id, r);
  for (const r of defaults) {
    if (!byId.has(r.id)) byId.set(r.id, r);
  }
  return Array.from(byId.values());
}

/**
 * Lists all moderated/active reviews across catalog products for the Admin Reviews panel.
 */
export interface AdminReviewRecord {
  productSlug: string;
  review: ProductReview;
  source: 'customer' | 'sample';
}

export function getAllReviewsForAdmin(
  productSlugs: string[],
  store?: ProductReviewsStore | null
): AdminReviewRecord[] {
  const merged = mergeReviewsStores(store, readLocalReviewsStore());
  const deletedSet = new Set(merged.deletedIds);

  const slugSet = new Set<string>([
    ...Object.keys(SAMPLE_PRODUCT_REVIEWS),
    ...Object.keys(merged.reviewsBySlug),
    ...productSlugs,
  ]);

  const records: AdminReviewRecord[] = [];
  for (const slug of slugSet) {
    const sampleIds = new Set((SAMPLE_PRODUCT_REVIEWS[slug] || []).map((r) => r.id));
    const storedForSlug = (merged.reviewsBySlug[slug] || []).filter((r) => !deletedSet.has(r.id));
    const samplesForSlug = (SAMPLE_PRODUCT_REVIEWS[slug] || []).filter((r) => !deletedSet.has(r.id));

    const seenIds = new Set<string>();
    for (const rev of storedForSlug) {
      seenIds.add(rev.id);
      records.push({
        productSlug: slug,
        review: rev,
        source: sampleIds.has(rev.id) ? 'sample' : 'customer',
      });
    }
    for (const rev of samplesForSlug) {
      if (seenIds.has(rev.id)) continue;
      records.push({
        productSlug: slug,
        review: rev,
        source: 'sample',
      });
    }
  }

  return records;
}
