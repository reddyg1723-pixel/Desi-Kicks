import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProductModal } from '../context/ProductModalContext';
import type { ProductDetails } from '../context/ProductModalContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useDelivery } from '../context/DeliveryContext';
import { useSizeGuide } from '../context/SizeGuideContext';
import { formatDeliveryHeadline } from '../types/delivery';
import { Icon } from './ui/Icon';
import { getEnrichedProductDetails } from '../constants/productCatalog';
import { formatCmRange, getSizeRowsForProduct, sizeLabelsMatch } from '../constants/sizeGuide';

function ProductDetailModalInner({
  productDetails,
  onClose,
}: {
  productDetails: ProductDetails;
  onClose: () => void;
}) {
  const { addToCart } = useCart();
  const { deliverySettings } = useDelivery();
  const { categories: sizeGuideCategories, rowsByCategory: sizeGuideRows } = useSizeGuide();
  const navigate = useNavigate();

  const product = useMemo(() => getEnrichedProductDetails(productDetails), [productDetails]);
  const productSlug = product.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState<string>(
    () => product.sizes?.[2] || product.sizes?.[0] || 'UK 9'
  );
  const { isInWishlist, toggleWishlist } = useWishlist();
  const wishKey = productDetails.id || productSlug;
  const isWishlisted = isInWishlist(wishKey);
  const [addedToast, setAddedToast] = useState(false);
  const [showSizeGuide, setShowSizeGuide] = useState(false);

  // Handle ESC key to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const priceNum = typeof product.price === 'number' ? product.price : 2995;
  const originalPriceNum =
    typeof product.originalPrice === 'number' ? product.originalPrice : Math.round(priceNum * 1.45);
  const discountPercent = Math.round(((originalPriceNum - priceNum) / originalPriceNum) * 100);
  const images = product.additionalImages && product.additionalImages.length > 0
    ? product.additionalImages
    : [product.img];
  const activeImg = images[activeImageIndex] || product.img;
  const productId = product.id || product.slug || product.name;

  const handleAddToCart = () => {
    addToCart({
      id: `${productId}-${selectedSize}`,
      productId,
      name: product.name,
      category: product.category,
      price: priceNum,
      originalPrice: originalPriceNum,
      size: selectedSize,
      img: product.img,
    });
    setAddedToast(true);
    setTimeout(() => setAddedToast(false), 2200);
  };

  const handleBuyNow = () => {
    addToCart({
      id: `${productId}-${selectedSize}`,
      productId,
      name: product.name,
      category: product.category,
      price: priceNum,
      originalPrice: originalPriceNum,
      size: selectedSize,
      img: product.img,
    });
    onClose();
    navigate('/cart');
  };

  const openFullPage = () => {
    onClose();
    navigate(`/products/${productSlug}`);
  };

  const specs = [
    { label: 'Upper', value: product.upperMaterial },
    { label: 'Insole', value: product.insoleType },
    { label: 'Outsole', value: product.soleMaterial },
    { label: 'Best for', value: product.idealFor },
  ].filter((s) => s.value);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6">
      {/* Backdrop */}
      <div onClick={onClose} className="qv-backdrop fixed inset-0 bg-gray-950/55 backdrop-blur-[2px]" />

      {/* Dialog */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={product.name}
        className="qv-panel relative z-10 flex w-full max-w-5xl flex-col md:flex-row overflow-hidden bg-white shadow-2xl rounded-t-3xl sm:rounded-3xl max-h-[94vh] sm:max-h-[86vh]"
      >
        {/* Close */}
        <button
          onClick={onClose}
          aria-label="Close product view"
          className="absolute right-4 top-4 z-30 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-gray-600 shadow-sm ring-1 ring-gray-200 backdrop-blur transition hover:bg-white hover:text-gray-900 cursor-pointer"
        >
          <Icon name="close" className="h-4 w-4" />
        </button>

        {/* ───────── Left: gallery ───────── */}
        <div className="relative flex shrink-0 flex-col bg-[#F7F6F4] md:w-[52%]">
          {product.tag && (
            <span className="absolute left-5 top-5 z-10 rounded-full bg-gray-900 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white">
              {product.tag}
            </span>
          )}

          <div className="flex h-[38vh] items-center justify-center p-8 sm:h-[44vh] md:h-auto md:flex-1 md:p-12">
            <img
              key={activeImg}
              src={activeImg}
              alt={product.name}
              className="max-h-full w-full object-contain mix-blend-multiply"
            />
          </div>

          {images.length > 1 && (
            <div className="flex justify-center gap-2 px-5 pb-5">
              {images.map((imgUrl, index) => (
                <button
                  key={index}
                  onClick={() => setActiveImageIndex(index)}
                  aria-label={`View image ${index + 1}`}
                  className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white transition cursor-pointer ${
                    activeImageIndex === index
                      ? 'ring-2 ring-gray-900'
                      : 'ring-1 ring-gray-200 opacity-60 hover:opacity-100'
                  }`}
                >
                  <img src={imgUrl} alt="" className="h-full w-full object-contain" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ───────── Right: details ───────── */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto px-6 pb-6 pt-6 sm:px-8 md:pt-9">
            {/* Eyebrow */}
            <div className="flex items-center gap-2 pr-10 text-[11px] font-bold uppercase tracking-[0.16em]">
              <span className="text-primary">{product.category}</span>
              <span className="h-1 w-1 rounded-full bg-gray-300" />
              <span className="flex items-center gap-1 text-green-700">
                <span className="h-1.5 w-1.5 rounded-full bg-green-600" />
                In stock
              </span>
            </div>

            <h2 className="mt-2 font-anton text-[28px] uppercase leading-[1.1] tracking-wide text-gray-900 sm:text-[34px]">
              {product.name}
            </h2>

            {/* Rating */}
            <div className="mt-2 flex items-center gap-1.5 text-sm text-gray-600">
              <Icon name="star" filled className="h-4 w-4 text-amber-500" />
              <span className="font-semibold text-gray-900">{product.rating}</span>
              <span className="text-gray-300">·</span>
              <button onClick={openFullPage} className="underline-offset-2 hover:underline cursor-pointer">
                {product.reviewsCount} reviews
              </button>
            </div>

            {/* Price */}
            <div className="mt-5 flex items-baseline gap-3">
              <span className="text-[28px] font-bold tracking-tight text-gray-900">
                ₹{priceNum.toLocaleString('en-IN')}
              </span>
              {originalPriceNum > priceNum && (
                <>
                  <span className="text-base text-gray-400 line-through">
                    ₹{originalPriceNum.toLocaleString('en-IN')}
                  </span>
                  <span className="text-sm font-bold text-green-700">{discountPercent}% off</span>
                </>
              )}
            </div>
            <p className="mt-0.5 text-xs text-gray-500">
              Inclusive of all taxes · {formatDeliveryHeadline(deliverySettings)}
            </p>

            {/* Size */}
            <div className="mt-7">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-900">
                  Size <span className="font-normal text-gray-500">· {selectedSize}</span>
                </span>
                <button
                  onClick={() => setShowSizeGuide(!showSizeGuide)}
                  className="text-xs font-semibold text-gray-600 underline underline-offset-2 hover:text-gray-900 cursor-pointer"
                >
                  {showSizeGuide ? 'Hide size guide' : 'Size guide'}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {product.sizes?.map((size) => (
                  <button
                    key={size}
                    onClick={() => setSelectedSize(size)}
                    aria-pressed={selectedSize === size}
                    className={`h-11 rounded-lg border text-[13px] font-semibold transition cursor-pointer ${
                      selectedSize === size
                        ? 'border-gray-900 bg-gray-900 text-white'
                        : 'border-gray-200 bg-white text-gray-800 hover:border-gray-900'
                    }`}
                  >
                    {size.replace(/^UK\s*/i, '')}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-gray-500">UK / India sizes · Fits true to size; between sizes, go up.</p>

              {showSizeGuide && (() => {
                const { category: sizeMeta, rows: guideRows } = getSizeRowsForProduct(
                  product,
                  sizeGuideCategories,
                  sizeGuideRows,
                );
                return (
                  <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50/70 p-3 text-[11px]">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="font-bold text-gray-900">{sizeMeta.label}</span>
                      <span className="text-[10px] font-medium text-primary">
                        +{sizeMeta.defaultBufferCm.toFixed(1)} cm buffer recommended
                      </span>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 text-center">
                      {guideRows.map((row) => {
                        const isSelected = sizeLabelsMatch(selectedSize, row.sizeLabel);
                        return (
                          <div
                            key={`${row.category}-${row.sizeLabel}`}
                            className={`rounded-lg border px-2 py-1.5 ${
                              isSelected
                                ? 'border-primary bg-primary/10 text-primary'
                                : 'border-gray-200 bg-white text-gray-700'
                            }`}
                          >
                            <div className="font-bold">{row.sizeLabel.replace(/\s*\(.*?\)\s*/g, '')}</div>
                            <div className="text-[10px] opacity-85">{formatCmRange(row)}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Perks */}
            <ul className="mt-7 space-y-2.5 text-[13px] text-gray-700">
              <li className="flex items-center gap-3">
                <Icon name="truck" className="h-4 w-4 shrink-0 text-gray-500" />
                {formatDeliveryHeadline(deliverySettings)}
              </li>
              <li className="flex items-center gap-3">
                <Icon name="refresh" className="h-4 w-4 shrink-0 text-gray-500" />
                Size exchange within 36 hours of delivery
              </li>
              <li className="flex items-center gap-3">
                <Icon name="shield" className="h-4 w-4 shrink-0 text-gray-500" />
                6-month craftsmanship guarantee
              </li>
              <li className="flex items-center gap-3">
                <Icon name="loyalty" className="h-4 w-4 shrink-0 text-gray-500" />
                Handcrafted in India by master artisans
              </li>
            </ul>

            {/* Details accordions */}
            <div className="mt-7 divide-y divide-gray-100 border-y border-gray-100">
              <details className="qv-details group py-4">
                <summary className="flex items-center justify-between text-sm font-semibold text-gray-900 cursor-pointer">
                  Product story
                  <Icon name="chevron_right" className="qv-chevron h-4 w-4 text-gray-400 transition-transform" />
                </summary>
                <div className="mt-3 space-y-3 text-[13px] leading-relaxed text-gray-600">
                  <p>{product.story}</p>
                  <p>{product.description}</p>
                </div>
              </details>
              {specs.length > 0 && (
                <details className="qv-details group py-4">
                  <summary className="flex items-center justify-between text-sm font-semibold text-gray-900 cursor-pointer">
                    Specifications
                    <Icon name="chevron_right" className="qv-chevron h-4 w-4 text-gray-400 transition-transform" />
                  </summary>
                  <dl className="mt-3 space-y-2 text-[13px]">
                    {specs.map((s) => (
                      <div key={s.label} className="grid grid-cols-[90px_1fr] gap-3">
                        <dt className="text-gray-500">{s.label}</dt>
                        <dd className="font-medium text-gray-900">{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
            </div>

            <button
              onClick={openFullPage}
              className="mt-5 inline-flex items-center gap-1 text-[13px] font-semibold text-gray-900 underline underline-offset-4 hover:text-primary cursor-pointer"
            >
              View full details & reviews
              <Icon name="chevron_right" className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Sticky action bar */}
          <div className="border-t border-gray-100 bg-white px-6 py-4 sm:px-8">
            {addedToast && (
              <div className="mb-3 flex items-center justify-between rounded-lg bg-green-50 px-3 py-2 text-xs font-semibold text-green-800">
                <span className="flex items-center gap-2">
                  <Icon name="check" className="h-4 w-4" />
                  Added to bag · {selectedSize}
                </span>
                <button
                  onClick={() => {
                    onClose();
                    navigate('/cart');
                  }}
                  className="underline underline-offset-2 hover:text-green-950 cursor-pointer"
                >
                  View bag
                </button>
              </div>
            )}
            <div className="flex gap-2.5">
              <button
                onClick={handleAddToCart}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-gray-900 bg-white text-[13px] font-bold uppercase tracking-wider text-gray-900 transition hover:bg-gray-50 active:scale-[0.98] cursor-pointer"
              >
                <Icon name="shopping_bag" className="h-4 w-4" />
                Add to bag
              </button>
              <button
                onClick={handleBuyNow}
                className="flex h-12 flex-1 items-center justify-center rounded-full bg-primary text-[13px] font-bold uppercase tracking-wider text-white transition hover:bg-primary-dark active:scale-[0.98] cursor-pointer"
              >
                Buy now
              </button>
              <button
                onClick={() =>
                  toggleWishlist({
                    id: wishKey,
                    name: product.name,
                    price: priceNum,
                    originalPrice: originalPriceNum,
                    category: product.category,
                    img: product.img,
                    slug: productSlug,
                  })
                }
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                aria-pressed={isWishlisted}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-gray-200 transition hover:border-gray-900 cursor-pointer"
              >
                <Icon
                  name="favorite"
                  filled={isWishlisted}
                  className={`h-5 w-5 ${isWishlisted ? 'text-primary' : 'text-gray-700'}`}
                />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProductDetailModal() {
  const { selectedProduct, isOpen, closeProductModal } = useProductModal();
  if (!isOpen || !selectedProduct) return null;

  return (
    <ProductDetailModalInner
      key={selectedProduct.name}
      productDetails={selectedProduct}
      onClose={closeProductModal}
    />
  );
}

