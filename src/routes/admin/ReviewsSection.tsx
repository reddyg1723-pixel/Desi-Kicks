import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/ui/Icon';
import { useProductCatalog } from '../../context/ProductContext';
import {
  deleteProductReviewAsAdmin,
  getProductReviewsStoreFromSupabase,
  isSupabaseConfigured,
} from '../../lib/supabase';
import {
  getAllReviewsForAdmin,
  mergeReviewsStores,
  readLocalReviewsStore,
  type AdminReviewRecord,
  type ProductReviewsStore,
} from '../../lib/reviewsStore';
import { logAdminActivity } from '../../lib/securityService';
import { useAdminAccess } from './AdminAccessContext';
import { inputCls } from './adminTypes';

interface ReviewsSectionProps {
  showToast: (msg: string) => void;
}

export function ReviewsSection({ showToast }: ReviewsSectionProps) {
  const access = useAdminAccess();
  const { products } = useProductCatalog();
  const [store, setStore] = useState<ProductReviewsStore>(() => readLocalReviewsStore());
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [search, setSearch] = useState('');
  const [productFilter, setProductFilter] = useState<string>('ALL');
  const [ratingFilter, setRatingFilter] = useState<string>('ALL');
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setStore(readLocalReviewsStore());
      setLoading(false);
      return;
    }
    setLoading(true);
    const remote = await getProductReviewsStoreFromSupabase();
    setStore(mergeReviewsStores(remote, readLocalReviewsStore()));
    setLoading(false);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadReviews);
  }, [loadReviews]);

  const productBySlug = useMemo(() => {
    const map = new Map<string, (typeof products)[number]>();
    for (const p of products) {
      map.set(p.slug, p);
    }
    return map;
  }, [products]);

  const allRecords: AdminReviewRecord[] = useMemo(
    () => getAllReviewsForAdmin(products.map((p) => p.slug), store),
    [products, store]
  );

  const productOptions = useMemo(() => {
    const slugSet = new Set(allRecords.map((r) => r.productSlug));
    return Array.from(slugSet).map((slug) => ({
      slug,
      name: productBySlug.get(slug)?.name || slug.replace(/-/g, ' '),
    }));
  }, [allRecords, productBySlug]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRecords.filter(({ productSlug, review }) => {
      if (productFilter !== 'ALL' && productSlug !== productFilter) return false;
      if (ratingFilter !== 'ALL' && review.rating !== Number(ratingFilter)) return false;
      if (!q) return true;
      const productName = productBySlug.get(productSlug)?.name || productSlug;
      return (
        productName.toLowerCase().includes(q) ||
        productSlug.toLowerCase().includes(q) ||
        review.author.toLowerCase().includes(q) ||
        review.city.toLowerCase().includes(q) ||
        review.title.toLowerCase().includes(q) ||
        review.comment.toLowerCase().includes(q) ||
        review.sizePurchased.toLowerCase().includes(q)
      );
    });
  }, [allRecords, productFilter, ratingFilter, search, productBySlug]);

  const averageRating = useMemo(() => {
    if (allRecords.length === 0) return '0.0';
    const sum = allRecords.reduce((acc, rec) => acc + rec.review.rating, 0);
    return (sum / allRecords.length).toFixed(1);
  }, [allRecords]);

  const handleDelete = async (record: AdminReviewRecord) => {
    const rowKey = `${record.productSlug}::${record.review.id}`;
    setDeletingKey(rowKey);
    const res = await deleteProductReviewAsAdmin(record.productSlug, record.review.id);
    setDeletingKey(null);
    setConfirmKey(null);
    setStore(res.store);

    const prodName = productBySlug.get(record.productSlug)?.name || record.productSlug;
    logAdminActivity({
      actorEmail: access.member.email,
      actionType: 'CATALOG_MUTATION',
      entityType: 'product',
      entityId: record.productSlug,
      actionSummary: `Deleted review by "${record.review.author}" on "${prodName}"`,
    });

    if (res.synced || !isSupabaseConfigured) {
      showToast(`Review by ${record.review.author} deleted.`);
    } else {
      showToast(`Removed locally; Supabase sync warning: ${res.error || 'run latest SQL migration'}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Stats Header */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Active Reviews</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{allRecords.length}</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Products Reviewed</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{productOptions.length}</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Average Rating</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{averageRating} ★</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Deleted by Admin</p>
          <p className="text-2xl font-bold text-red-600 mt-1">{store.deletedIds.length}</p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1">
          <Icon
            name="search"
            className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, customer, city, title, or review text..."
            className={`${inputCls} pl-9`}
          />
        </div>
        <div className="flex flex-wrap gap-3 items-center">
          <select
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            className={`${inputCls} md:w-56`}
          >
            <option value="ALL">All Products ({allRecords.length})</option>
            {productOptions.map((opt) => (
              <option key={opt.slug} value={opt.slug}>
                {opt.name}
              </option>
            ))}
          </select>

          <select
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
            className={`${inputCls} md:w-40`}
          >
            <option value="ALL">All Ratings</option>
            <option value="5">5 Stars</option>
            <option value="4">4 Stars</option>
            <option value="3">3 Stars</option>
            <option value="2">2 Stars</option>
            <option value="1">1 Star</option>
          </select>

          <button
            type="button"
            onClick={() => void loadReviews()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            <Icon name="refresh" className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Reviews List */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-sm text-gray-400">
          Loading product reviews...
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-2">
          <Icon name="star" className="w-8 h-8 text-gray-300 mx-auto" />
          <p className="text-sm font-bold text-gray-700">No Matching Reviews Found</p>
          <p className="text-xs text-gray-400">
            Try clearing your search or filters, or wait for new customer reviews.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRecords.map((record) => {
            const { productSlug, review, source } = record;
            const product = productBySlug.get(productSlug);
            const rowKey = `${productSlug}::${review.id}`;
            const isConfirming = confirmKey === rowKey;
            const isDeleting = deletingKey === rowKey;

            return (
              <div
                key={rowKey}
                className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
              >
                <div className="flex gap-4 min-w-0 flex-1">
                  {product?.img ? (
                    <img
                      src={product.img}
                      alt={product.name}
                      className="w-16 h-16 rounded-xl object-cover border border-gray-100 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-gray-100 flex items-center justify-center shrink-0">
                      <Icon name="star" className="w-5 h-5 text-gray-400" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1.5">
                    {/* Product + Source Badges */}
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/products/${productSlug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-bold text-primary hover:underline truncate max-w-sm"
                      >
                        {product?.name || productSlug}
                      </Link>
                      {product?.category && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                          {product.category}
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          source === 'customer'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}
                      >
                        {source === 'customer' ? 'Customer Review' : 'Featured Review'}
                      </span>
                    </div>

                    {/* Stars + Title */}
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-0.5 text-amber-500">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Icon
                            key={star}
                            name="star"
                            filled={star <= review.rating}
                            className={`w-3.5 h-3.5 ${
                              star <= review.rating ? 'text-amber-500' : 'text-gray-200'
                            }`}
                          />
                        ))}
                      </div>
                      <h4 className="text-sm font-bold text-gray-900">
                        {review.title || 'Verified Product Review'}
                      </h4>
                    </div>

                    {/* Comment */}
                    <p className="text-sm text-gray-600 leading-relaxed">{review.comment}</p>

                    {/* Meta */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-gray-500">
                      <span>
                        <strong className="text-gray-800">{review.author}</strong>
                        {review.city ? ` · ${review.city}` : ''}
                      </span>
                      {review.date && <span>{review.date}</span>}
                      {review.sizePurchased && <span>Size: {review.sizePurchased}</span>}
                      <span>Fit: {review.fitFeedback}</span>
                      <span>Helpful: {review.helpfulCount}</span>
                    </div>
                  </div>
                </div>

                {/* Delete Controls */}
                <div className="flex items-center gap-2 shrink-0 self-end lg:self-start">
                  {isConfirming ? (
                    <>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => void handleDelete(record)}
                        className="inline-flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-3 py-2 rounded-xl transition cursor-pointer disabled:opacity-60"
                      >
                        <Icon name="trash" className="w-3.5 h-3.5" />
                        {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmKey(null)}
                        className="text-xs font-semibold text-gray-600 hover:text-gray-900 px-2.5 py-2 rounded-xl border border-gray-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmKey(rowKey)}
                      className="inline-flex items-center gap-1.5 text-red-600 hover:text-white hover:bg-red-600 border border-red-200 text-xs font-bold px-3 py-2 rounded-xl transition cursor-pointer"
                    >
                      <Icon name="trash" className="w-3.5 h-3.5" />
                      Delete Review
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
