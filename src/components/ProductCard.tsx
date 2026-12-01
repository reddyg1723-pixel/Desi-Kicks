import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './ui/Icon';
import { useCart } from '../context/CartContext';
import { useProductModal } from '../context/ProductModalContext';
import { useWishlist } from '../context/WishlistContext';
import type { Product } from '../types/product';

export interface ProductCardProps {
  product: Product;
  /** Width / layout classes from the parent (e.g. carousel item sizing). */
  className?: string;
}

const LOW_STOCK_THRESHOLD = 5;
const ADDED_FEEDBACK_MS = 1600;

const formatINR = (value: number) => `₹${value.toLocaleString('en-IN')}`;

export function ProductCard({ product, className = '' }: ProductCardProps) {
  const {
    id,
    slug,
    name,
    category,
    tag,
    price,
    originalPrice,
    rating,
    reviewsCount,
    img,
    additionalImages,
    sizes,
    variants,
  } = product;

  const { addToCart } = useCart();
  const { openProductModal } = useProductModal();
  const { isInWishlist, toggleWishlist } = useWishlist();

  const [sizePanelOpen, setSizePanelOpen] = useState(false);
  const [addedSize, setAddedSize] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const href = `/products/${slug}`;
  const isWishlisted = isInWishlist(id);

  // ---- Stock ---------------------------------------------------------------
  // `variants` is the source of truth when present; otherwise stock is unknown.
  const stockBySize = new Map(variants?.map((v) => [v.size, v.stock]));
  const sizeOptions = sizes?.length ? sizes : (variants?.map((v) => v.size) ?? []);
  const isSizeAvailable = (size: string) => !variants || (stockBySize.get(size) ?? 0) > 0;
  const totalStock = variants?.reduce((sum, v) => sum + v.stock, 0);
  const isOutOfStock = totalStock !== undefined && totalStock <= 0;
  const isLowStock =
    totalStock !== undefined && totalStock > 0 && totalStock <= LOW_STOCK_THRESHOLD;

  // ---- Pricing -------------------------------------------------------------
  const hasDiscount = originalPrice > price;
  const discountPct = hasDiscount ? Math.round((1 - price / originalPrice) * 100) : 0;

  // ---- Imagery -------------------------------------------------------------
  const hoverImg = additionalImages?.find((src) => src && src !== img);

  // ---- Handlers ------------------------------------------------------------
  const handleAdd = (size: string) => {
    if (!isSizeAvailable(size)) return;
    addToCart({
      id: `${id}-${size}`,
      productId: id,
      name,
      category,
      price,
      originalPrice,
      size,
      img,
    });
    setAddedSize(size);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setAddedSize(null);
      setSizePanelOpen(false);
    }, ADDED_FEEDBACK_MS);
  };

  const handleQuickView = () => {
    openProductModal({ ...product });
  };

  const handleWishlistToggle = () => {
    toggleWishlist({
      id,
      name,
      price,
      originalPrice,
      category,
      img,
      slug,
      stock: totalStock,
    });
  };

  const closeSizePanel = () => {
    if (!addedSize) setSizePanelOpen(false);
  };

  // Only one badge on the image keeps it clean; availability wins over marketing.
  const badge = isOutOfStock ? 'Sold Out' : tag;

  return (
    <article
      onMouseLeave={closeSizePanel}
      className={`group relative flex flex-col rounded-2xl bg-white transition-shadow duration-300 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-primary has-[a:focus-visible]:ring-offset-2 ${className}`}
    >
      {/* ---------------- Image (the hero of the card) ---------------- */}
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-neutral-100">
        {imgFailed ? (
          <div className="flex h-full w-full items-center justify-center text-sm font-medium text-gray-400">
            Image unavailable
          </div>
        ) : (
          <>
            <img
              src={img}
              alt={name}
              loading="lazy"
              decoding="async"
              width={600}
              height={600}
              onError={() => setImgFailed(true)}
              className={`h-full w-full object-cover transition-all duration-700 ease-out group-hover:scale-[1.04] ${
                hoverImg ? 'group-hover:opacity-0' : ''
              } ${isOutOfStock ? 'opacity-60 grayscale-[40%]' : ''}`}
            />
            {hoverImg && (
              <img
                src={hoverImg}
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                width={600}
                height={600}
                className="absolute inset-0 h-full w-full object-cover opacity-0 transition-all duration-700 ease-out group-hover:scale-[1.04] group-hover:opacity-100"
              />
            )}
          </>
        )}

        {badge && (
          <span
            className={`absolute left-3 top-3 z-20 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider shadow-sm ${
              isOutOfStock ? 'bg-gray-900 text-white' : 'bg-white/95 text-gray-900'
            }`}
          >
            {badge}
          </span>
        )}

        <button
          type="button"
          onClick={handleWishlistToggle}
          aria-label={isWishlisted ? `Remove ${name} from wishlist` : `Add ${name} to wishlist`}
          aria-pressed={isWishlisted}
          className="absolute right-3 top-3 z-20 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/95 shadow-sm transition-transform hover:scale-110 active:scale-90 focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Icon
            name="favorite"
            filled={isWishlisted}
            className={`h-[18px] w-[18px] transition-colors ${
              isWishlisted ? 'fill-primary text-primary' : 'text-gray-700'
            }`}
          />
        </button>

        {/* Desktop: action bar revealed on hover / keyboard focus */}
        {!isOutOfStock && !sizePanelOpen && (
          <div className="absolute inset-x-3 bottom-3 z-20 hidden translate-y-2 gap-2 opacity-0 transition-all duration-300 group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 [@media(hover:hover)]:flex">
            <button
              type="button"
              onClick={() => setSizePanelOpen(true)}
              className="flex-1 cursor-pointer rounded-xl bg-gray-900 py-2.5 text-xs font-semibold text-white shadow-md transition-colors hover:bg-primary"
            >
              Quick Add
            </button>
            <button
              type="button"
              onClick={handleQuickView}
              className="cursor-pointer rounded-xl bg-white/95 px-4 py-2.5 text-xs font-semibold text-gray-900 shadow-md transition-colors hover:bg-white"
            >
              View
            </button>
          </div>
        )}

        {/* Touch: always-visible bag button (no hover on phones) */}
        {!isOutOfStock && !sizePanelOpen && (
          <button
            type="button"
            onClick={() => setSizePanelOpen(true)}
            aria-label={`Quick add ${name} to bag`}
            className="absolute bottom-3 right-3 z-20 hidden h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/95 text-gray-900 shadow-md active:scale-90 [@media(hover:none)]:flex"
          >
            <Icon name="shopping_bag" className="h-[18px] w-[18px]" />
          </button>
        )}

        {/* Size picker — no more silently adding a default size */}
        {sizePanelOpen && (
          <div
            role="dialog"
            aria-label={`Choose a size for ${name}`}
            onKeyDown={(e) => e.key === 'Escape' && closeSizePanel()}
            className="absolute inset-x-2 bottom-2 z-30 rounded-xl bg-white/95 p-3 shadow-lg backdrop-blur-md"
          >
            {addedSize ? (
              <p className="flex items-center justify-center gap-1.5 py-3 text-sm font-semibold text-emerald-700">
                <Icon name="check" className="h-4 w-4" />
                Added {addedSize} to bag
              </p>
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-900">Select size</span>
                  <button
                    type="button"
                    onClick={closeSizePanel}
                    aria-label="Close size picker"
                    className="cursor-pointer rounded-full p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                  >
                    <Icon name="close" className="h-3.5 w-3.5" />
                  </button>
                </div>
                {sizeOptions.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {sizeOptions.map((size, i) => {
                      const available = isSizeAvailable(size);
                      return (
                        <button
                          key={size}
                          type="button"
                          autoFocus={i === 0}
                          disabled={!available}
                          onClick={() => handleAdd(size)}
                          aria-label={available ? `Add size ${size}` : `Size ${size}, sold out`}
                          className={`min-w-[44px] rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                            available
                              ? 'cursor-pointer border-gray-300 text-gray-900 hover:border-gray-900 hover:bg-gray-900 hover:text-white'
                              : 'cursor-not-allowed border-gray-200 text-gray-300 line-through'
                          }`}
                        >
                          {size.replace(/^UK\s*/i, '')}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleQuickView}
                    className="w-full cursor-pointer rounded-lg bg-gray-900 py-2 text-xs font-semibold text-white"
                  >
                    View sizes
                  </button>
                )}
                {sizeOptions.some((s) => /^UK/i.test(s)) && (
                  <p className="mt-1.5 text-[10px] text-gray-500">UK sizes</p>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* ---------------- Info ---------------- */}
      <div className="flex flex-1 flex-col px-1 pt-3">
        <p className="mb-0.5 truncate text-[11px] font-medium uppercase tracking-wider text-gray-500">
          {category}
        </p>

        <h3 className="mb-1 truncate text-sm font-semibold text-gray-900 md:text-[15px]" title={name}>
          {/* Stretched link: the whole card is clickable, keyboard-focusable, and middle-clickable */}
          <Link
            to={href}
            className="outline-none after:absolute after:inset-0 after:z-10 after:rounded-2xl after:content-['']"
          >
            {name}
          </Link>
        </h3>

        {rating > 0 && (
          <div
            className="mb-1.5 flex items-center gap-1 text-xs text-gray-600"
            aria-label={`Rated ${rating.toFixed(1)} out of 5${
              reviewsCount ? ` from ${reviewsCount} reviews` : ''
            }`}
          >
            <Icon name="star" filled className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
            <span className="font-semibold text-gray-900" aria-hidden="true">
              {rating.toFixed(1)}
            </span>
            {reviewsCount > 0 && (
              <span aria-hidden="true">({reviewsCount.toLocaleString('en-IN')})</span>
            )}
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-baseline gap-x-2">
          <span className="text-base font-bold text-gray-900">{formatINR(price)}</span>
          {hasDiscount && (
            <>
              <span className="text-xs text-gray-400 line-through">
                <span className="sr-only">Original price </span>
                {formatINR(originalPrice)}
              </span>
              <span className="text-xs font-semibold text-emerald-700">{discountPct}% off</span>
            </>
          )}
        </div>

        {isOutOfStock ? (
          <p className="mt-1 text-xs font-medium text-gray-500">Currently sold out</p>
        ) : (
          isLowStock && (
            <p className="mt-1 text-xs font-medium text-amber-700">Only {totalStock} left</p>
          )
        )}
      </div>

      {/* Announce bag updates to screen readers */}
      <span className="sr-only" aria-live="polite">
        {addedSize ? `${name}, size ${addedSize}, added to bag` : ''}
      </span>
    </article>
  );
}
