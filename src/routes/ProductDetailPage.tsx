import React, { useState, useMemo, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Icon } from '../components/ui/Icon';
import { SeoHead } from '../components/SeoHead';
import { Footwear3DViewer } from '../components/Footwear3DViewer';
import { ProductCard } from '../components/ProductCard';
import { useProductCatalog } from '../context/ProductContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useDelivery } from '../context/DeliveryContext';
import { useSizeGuide } from '../context/SizeGuideContext';
import { formatDeliveryHeadline } from '../types/delivery';
import {
  getProductReviewsForSlug,
  PRODUCT_REVIEWS_EVENT,
  type ProductReviewsStore,
} from '../lib/reviewsStore';
import {
  getProductReviewsStoreFromSupabase,
  isSupabaseConfigured,
  submitProductReviewToStore,
  updateProductReviewHelpfulInStore,
} from '../lib/supabase';
import { SizeGuidePanel } from '../components/SizeGuidePanel';
import { inferSizeGuideCategory } from '../constants/sizeGuide';
import { SITE_NAME, SITE_URL } from '../constants/site';
import { checkPincodeServiceability } from '../services/nimbuspost';
import type { Product, ProductReview } from '../types/product';

type TabType = 'story' | 'specs' | 'styling' | 'care';
type FitType = 'Runs Small' | 'True to Size' | 'Runs Large';

const TABS: { id: TabType; label: string }[] = [
  { id: 'story', label: 'Artisan Story & Craft' },
  { id: 'specs', label: 'Materials & Shoe Anatomy' },
  { id: 'styling', label: 'Occasions & Styling' },
  { id: 'care', label: 'Care Instructions' },
];

function ProductDetailContent({ product }: { product: Product }) {
  const navigate = useNavigate();
  const { activeProducts } = useProductCatalog();
  const { addToCart } = useCart();
  const { deliverySettings } = useDelivery();

  // Scroll to top when this product mounts
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Gallery state
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  // Size & Quantity state
  const [selectedSize, setSelectedSize] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const sizeParam = params.get('size');
      if (sizeParam) {
        const num = sizeParam.match(/\d+/);
        if (num) return `UK ${num[0]}`;
      }
    }
    return product.sizes?.[2] || product.sizes?.[0] || 'UK 8';
  });
  const [quantity, setQuantity] = useState<number>(1);
  const { isInWishlist, toggleWishlist } = useWishlist();
  const productKey = product.id || product.slug || product.name;
  const isWishlisted = isInWishlist(productKey);
  const [showSizeGuide, setShowSizeGuide] = useState(false);
  const { categories: sizeGuideCategories } = useSizeGuide();
  const [is3DViewerOpen, setIs3DViewerOpen] = useState(false);
  const [shareToast, setShareToast] = useState(false);
  const [addedToast, setAddedToast] = useState(false);

  // Active Tab
  const [activeTab, setActiveTab] = useState<TabType>('story');

  // Pincode checker state
  const [pincode, setPincode] = useState('');
  const [checkingPincode, setCheckingPincode] = useState(false);
  const [pincodeStatus, setPincodeStatus] = useState<null | { valid: boolean; message: string }>(null);

  // Reviews state synced with Admin moderation store + localStorage + Supabase
  const [reviews, setReviews] = useState<ProductReview[]>(() =>
    getProductReviewsForSlug(product.slug)
  );

  useEffect(() => {
    let mounted = true;
    const handleSync = (evt: Event) => {
      const detail = (evt as CustomEvent<ProductReviewsStore | undefined>).detail;
      if (mounted) {
        setReviews(getProductReviewsForSlug(product.slug, detail));
      }
    };
    window.addEventListener(PRODUCT_REVIEWS_EVENT, handleSync);
    void Promise.resolve().then(() => {
      if (mounted) {
        setReviews(getProductReviewsForSlug(product.slug));
      }
    });
    if (isSupabaseConfigured) {
      getProductReviewsStoreFromSupabase()
        .then((remoteStore) => {
          if (mounted && remoteStore) {
            setReviews(getProductReviewsForSlug(product.slug, remoteStore));
          }
        })
        .catch(() => undefined);
    }
    return () => {
      mounted = false;
      window.removeEventListener(PRODUCT_REVIEWS_EVENT, handleSync);
    };
  }, [product.slug]);

  // Write Review Modal
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewAuthor, setNewReviewAuthor] = useState('');
  const [newReviewCity, setNewReviewCity] = useState('');
  const [newReviewTitle, setNewReviewTitle] = useState('');
  const [newReviewComment, setNewReviewComment] = useState('');
  const [newReviewFit, setNewReviewFit] = useState<FitType>('True to Size');
  const [newReviewSize, setNewReviewSize] = useState('UK 9');

  const images = useMemo(() => {
    const list = [product.img, ...(product.additionalImages || [])];
    return list.filter((url, idx, self) => Boolean(url) && self.indexOf(url) === idx);
  }, [product]);

  const activeImg = images[activeImageIndex] || product.img;

  const originalPrice = product.originalPrice || Math.round(product.price * 1.45);
  const discountPercent = Math.round(((originalPrice - product.price) / originalPrice) * 100);

  // Variant stock
  const currentVariant = product.variants?.find((v) => v.size === selectedSize);
  const currentStock = currentVariant ? currentVariant.stock : 0;

  // Handle Add To Cart
  const handleAddToCart = () => {
    if (currentStock === 0) return;
    const productId = product.id || product.slug || product.name;
    for (let i = 0; i < quantity; i++) {
      addToCart({
        id: `${productId}-${selectedSize}`,
        productId,
        name: product.name,
        category: product.category,
        price: product.price,
        originalPrice,
        size: selectedSize,
        img: product.img,
      });
    }
    setAddedToast(true);
    setTimeout(() => setAddedToast(false), 2400);
  };

  const handleBuyNow = () => {
    handleAddToCart();
    navigate('/cart');
  };

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setShareToast(true);
      setTimeout(() => setShareToast(false), 2500);
    }
  };

  const handlePincodeCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pincode.trim();
    if (!/^[1-9]\d{5}$/.test(cleanPin)) {
      setPincodeStatus({
        valid: false,
        message: 'Please enter a valid 6-digit Indian PIN code (cannot start with 0).',
      });
      return;
    }

    setCheckingPincode(true);
    setPincodeStatus(null);
    const result = await checkPincodeServiceability(cleanPin);
    setCheckingPincode(false);

    if (!result.valid || !result.serviceable) {
      setPincodeStatus({
        valid: false,
        message: result.message,
      });
      return;
    }

    const etaDays = result.etaDays ?? 4;
    const date = new Date();
    date.setDate(date.getDate() + etaDays);
    const dateStr = date.toLocaleDateString('en-IN', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    const locationPart = result.city
      ? ` to ${result.city}${result.state ? `, ${result.state}` : ''}`
      : '';
    const deliveryPrefix =
      deliverySettings.standardFee > 0
        ? `Delivery ₹${deliverySettings.standardFee.toLocaleString('en-IN')}${
            deliverySettings.freeDeliveryThreshold > 0
              ? ` (Free above ₹${deliverySettings.freeDeliveryThreshold.toLocaleString('en-IN')})`
              : ''
          }${locationPart} by ${dateStr}`
        : `FREE Delivery${locationPart} by ${dateStr}`;
    const codPart = result.codAvailable
      ? 'Cash on Delivery available'
      : 'Prepaid only (COD unavailable at this PIN)';

    setPincodeStatus({
      valid: true,
      message: `${deliveryPrefix} • ${codPart} & 36-Hr Doorstep Size Exchange`,
    });
  };

  const handleAddReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReviewAuthor.trim() || !newReviewComment.trim()) return;

    const newRev: ProductReview = {
      id: `rev-${Date.now()}`,
      author: newReviewAuthor.trim(),
      city: newReviewCity.trim() || 'India',
      rating: newReviewRating,
      date: 'Just now',
      title: newReviewTitle.trim() || 'Great Footwear!',
      comment: newReviewComment.trim(),
      fitFeedback: newReviewFit,
      verifiedBuyer: true,
      sizePurchased: newReviewSize,
      helpfulCount: 1,
    };

    const updated = [newRev, ...reviews];
    setReviews(updated);
    void submitProductReviewToStore(product.slug, newRev);

    // Reset Form & Close
    setNewReviewAuthor('');
    setNewReviewCity('');
    setNewReviewTitle('');
    setNewReviewComment('');
    setIsReviewModalOpen(false);
  };

  const handleHelpfulVote = (reviewId: string) => {
    const updated = reviews.map((r) =>
      r.id === reviewId ? { ...r, helpfulCount: (r.helpfulCount || 0) + 1 } : r
    );
    setReviews(updated);
    void updateProductReviewHelpfulInStore(product.slug, updated, reviewId);
  };

  // Related products
  const relatedProducts = activeProducts
    .filter((p) => p.id !== product.id)
    .slice(0, 4);

  const totalStock = (product.variants || []).reduce((sum, v) => sum + v.stock, 0);
  const productUrl = `${SITE_URL}/products/${product.slug}`;
  const productJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Product',
        name: product.name,
        image: images,
        description: product.description,
        sku: product.id,
        brand: {
          '@type': 'Brand',
          name: SITE_NAME,
        },
        category: product.category,
        offers: {
          '@type': 'Offer',
          url: productUrl,
          priceCurrency: 'INR',
          price: product.price,
          availability:
            totalStock > 0 || product.isActive
              ? 'https://schema.org/InStock'
              : 'https://schema.org/OutOfStock',
          itemCondition: 'https://schema.org/NewCondition',
        },
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: product.rating || 4.8,
          reviewCount: product.reviewsCount || reviews.length || 1,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Collections', item: `${SITE_URL}/collections` },
          { '@type': 'ListItem', position: 3, name: product.name, item: productUrl },
        ],
      },
    ],
  };

  const sizeList = product.sizes || ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'];
  const sizeNum = (s: string) => s.replace(/^UK\s*/i, '');
  const reviewCount = reviews.length || product.reviewsCount || 0;
  const wishlistPayload = {
    id: productKey,
    name: product.name,
    price: product.price,
    originalPrice,
    category: product.category,
    img: product.img,
    slug: product.slug,
    stock: currentStock,
  };
  const specs = [
    { label: 'Upper', value: product.upperMaterial },
    { label: 'Sole', value: product.soleMaterial },
    { label: 'Insole', value: product.insoleType },
    {
      label: 'Protection',
      value:
        typeof product.isWaterproof === 'boolean'
          ? product.isWaterproof
            ? 'Waterproof'
            : 'Non-Waterproof'
          : undefined,
    },
    { label: 'Best for', value: product.idealFor },
    { label: 'Crafted in', value: product.artisanRegion || 'Jaipur, Rajasthan' },
  ].filter((s) => s.value);

  return (
    <div className="bg-white text-gray-900 pb-44 md:pb-28 lg:pb-20">
      <SeoHead
        title={`${product.name} | ${SITE_NAME}`}
        description={product.story || product.description}
        canonicalPath={`/products/${product.slug}`}
        ogType="product"
        image={product.img}
        jsonLd={productJsonLd}
      />

      {/* Toasts */}
      {(shareToast || addedToast) && (
        <div className="qv-backdrop fixed bottom-40 md:bottom-24 lg:bottom-8 left-1/2 z-50 -translate-x-1/2 flex items-center gap-3 rounded-full bg-gray-900 px-5 py-3 text-[13px] font-semibold text-white shadow-xl">
          <Icon name="check" className="h-4 w-4 text-emerald-400" />
          {addedToast ? (
            <>
              <span>
                Added {quantity > 1 ? `${quantity} pairs` : 'to bag'} · {selectedSize}
              </span>
              <Link to="/cart" className="underline underline-offset-2 text-white/90 hover:text-white">
                View bag
              </Link>
            </>
          ) : (
            <span>Link copied</span>
          )}
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-1.5 py-4 text-xs text-gray-500 overflow-x-auto whitespace-nowrap">
          <Link to="/" className="hover:text-gray-900">Home</Link>
          <span className="text-gray-300">/</span>
          <span>{product.category}</span>
          {product.subcategory && (
            <>
              <span className="text-gray-300">/</span>
              <span>{product.subcategory}</span>
            </>
          )}
          <span className="text-gray-300">/</span>
          <span className="text-gray-900 truncate">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14">
          {/* ───────── Gallery ───────── */}
          <div className="lg:col-span-7 flex flex-col-reverse md:flex-row gap-3">
            {images.length > 1 && (
              <div className="flex md:flex-col gap-2 overflow-x-auto md:overflow-visible scrollbar-none">
                {images.map((imgUrl, idx) => (
                  <button
                    key={imgUrl + idx}
                    onClick={() => setActiveImageIndex(idx)}
                    aria-label={`View image ${idx + 1}`}
                    className={`h-16 w-16 sm:h-[72px] sm:w-[72px] shrink-0 overflow-hidden rounded-xl bg-[#F7F6F4] transition cursor-pointer ${
                      activeImageIndex === idx
                        ? 'ring-2 ring-gray-900'
                        : 'ring-1 ring-gray-200 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={imgUrl} alt="" className="h-full w-full object-contain mix-blend-multiply" />
                  </button>
                ))}
              </div>
            )}

            <div className="relative flex-1 aspect-square overflow-hidden rounded-3xl bg-[#F7F6F4]">
              {product.tag && (
                <span className="absolute left-5 top-5 z-10 rounded-full bg-gray-900 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white">
                  {product.tag}
                </span>
              )}

              <div className="absolute right-4 top-4 z-10 flex gap-2">
                <button
                  onClick={handleShare}
                  aria-label="Copy link"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-gray-700 shadow-sm ring-1 ring-gray-200 transition hover:text-gray-900 cursor-pointer"
                >
                  <Icon name="share" className="h-4 w-4" />
                </button>
                <button
                  onClick={() => toggleWishlist(wishlistPayload)}
                  aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                  aria-pressed={isWishlisted}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-gray-200 transition cursor-pointer"
                >
                  <Icon
                    name="favorite"
                    filled={isWishlisted}
                    className={`h-[18px] w-[18px] ${isWishlisted ? 'text-primary' : 'text-gray-700'}`}
                  />
                </button>
              </div>

              <img
                key={activeImg}
                src={activeImg}
                alt={product.name}
                className="qv-backdrop h-full w-full object-contain p-8 sm:p-12 mix-blend-multiply"
              />

              <button
                type="button"
                onClick={() => setIs3DViewerOpen(true)}
                className="absolute bottom-4 right-4 z-10 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-gray-900 shadow-sm ring-1 ring-gray-200 transition hover:ring-gray-900 cursor-pointer"
              >
                <Icon name="view_ar" className="h-4 w-4" />
                View in 3D
              </button>
            </div>
          </div>

          {/* ───────── Buy box ───────── */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 self-start">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
              <span>{product.category}</span>
              {product.subcategory && (
                <>
                  <span className="h-1 w-1 rounded-full bg-gray-300" />
                  <span className="text-gray-500">{product.subcategory}</span>
                </>
              )}
            </div>

            <h1 className="mt-2 text-[28px] sm:text-[36px] font-bold leading-tight tracking-tight text-gray-900">
              {product.name}
            </h1>

            <div className="mt-3 flex items-center gap-1.5 text-sm text-gray-600">
              <Icon name="star" filled className="h-4 w-4 text-amber-500" />
              <span className="font-semibold text-gray-900">{product.rating || 4.9}</span>
              <span className="text-gray-300">·</span>
              <a href="#customer-reviews" className="underline-offset-2 hover:underline">
                {reviewCount} reviews
              </a>
            </div>

            <div className="mt-6 flex items-baseline gap-3">
              <span className="text-3xl font-bold tracking-tight text-gray-900">
                ₹{product.price.toLocaleString('en-IN')}
              </span>
              {originalPrice > product.price && (
                <>
                  <span className="text-lg text-gray-400 line-through">
                    ₹{originalPrice.toLocaleString('en-IN')}
                  </span>
                  <span className="text-sm font-bold text-green-700">{discountPercent}% off</span>
                </>
              )}
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Inclusive of all taxes · {formatDeliveryHeadline(deliverySettings)}
            </p>

            {/* Size */}
            <div className="mt-8">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-900">
                  Size <span className="font-normal text-gray-500">· {selectedSize} (UK / India)</span>
                </span>
                <button
                  onClick={() => setShowSizeGuide(true)}
                  className="text-xs font-semibold text-gray-600 underline underline-offset-2 hover:text-gray-900 cursor-pointer"
                >
                  Size guide
                </button>
              </div>

              <div
                className={`grid gap-2 ${
                  sizeList.some((s) => sizeNum(s).length > 5)
                    ? 'grid-cols-3 sm:grid-cols-4'
                    : 'grid-cols-6'
                }`}
              >
                {sizeList.map((s) => {
                  const isSelected = selectedSize === s;
                  const variantForSize = product.variants?.find((v) => v.size === s);
                  const isOut = variantForSize ? variantForSize.stock <= 0 : false;
                  return (
                    <button
                      key={s}
                      onClick={() => setSelectedSize(s)}
                      aria-pressed={isSelected}
                      aria-label={`Size ${sizeNum(s)}${isOut ? ', sold out' : ''}`}
                      className={`relative min-h-12 px-2 py-2 overflow-hidden rounded-lg border text-sm font-semibold leading-tight transition cursor-pointer ${
                        isSelected
                          ? 'border-gray-900 bg-gray-900 text-white'
                          : isOut
                          ? 'border-gray-200 bg-gray-50 text-gray-400'
                          : 'border-gray-200 bg-white text-gray-800 hover:border-gray-900'
                      }`}
                    >
                      {sizeNum(s)}
                      {isOut && (
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute left-1/2 top-1/2 h-px w-[140%] -translate-x-1/2 -translate-y-1/2 -rotate-[24deg] ${
                            isSelected ? 'bg-white/50' : 'bg-gray-300'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <p
                className={`mt-3 flex items-center gap-2 text-xs font-medium ${
                  currentStock > 5 ? 'text-green-700' : currentStock > 0 ? 'text-amber-700' : 'text-red-700'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    currentStock > 5 ? 'bg-green-600' : currentStock > 0 ? 'bg-amber-500' : 'bg-red-600'
                  }`}
                />
                {currentStock > 5
                  ? 'In stock, ready to ship'
                  : currentStock > 0
                  ? `Only ${currentStock} left in ${selectedSize}`
                  : `Sold out in ${selectedSize} — try another size`}
              </p>
            </div>

            {/* Actions */}
            <div className="mt-6 flex gap-2.5">
              <div className="flex h-12 items-center rounded-full border border-gray-200">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  disabled={quantity <= 1 || currentStock === 0}
                  aria-label="Decrease quantity"
                  className="flex h-12 w-10 items-center justify-center text-gray-600 hover:text-gray-900 disabled:opacity-30 cursor-pointer"
                >
                  <Icon name="minus" className="h-3.5 w-3.5" />
                </button>
                <span className="w-6 text-center text-sm font-semibold">{currentStock === 0 ? 0 : quantity}</span>
                <button
                  onClick={() => setQuantity(Math.min(currentStock || 1, quantity + 1))}
                  disabled={quantity >= currentStock || currentStock === 0}
                  aria-label="Increase quantity"
                  className="flex h-12 w-10 items-center justify-center text-gray-600 hover:text-gray-900 disabled:opacity-30 cursor-pointer"
                >
                  <Icon name="plus" className="h-3.5 w-3.5" />
                </button>
              </div>
              <button
                onClick={handleBuyNow}
                disabled={currentStock === 0}
                className="flex h-12 flex-1 items-center justify-center rounded-full bg-primary text-[13px] font-bold uppercase tracking-wider text-white transition hover:bg-primary-dark active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-gray-300 cursor-pointer"
              >
                {currentStock === 0 ? 'Sold out' : 'Buy now'}
              </button>
            </div>
            <button
              onClick={handleAddToCart}
              disabled={currentStock === 0}
              className="mt-2.5 flex h-12 w-full items-center justify-center gap-2 rounded-full border border-gray-900 text-[13px] font-bold uppercase tracking-wider text-gray-900 transition hover:bg-gray-900 hover:text-white disabled:cursor-not-allowed disabled:border-gray-200 disabled:text-gray-400 disabled:hover:bg-transparent cursor-pointer"
            >
              <Icon name="shopping_bag" className="h-4 w-4" />
              Add to bag
            </button>

            {/* Delivery check */}
            <div className="mt-8 rounded-2xl border border-gray-200 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                <Icon name="map_pin" className="h-4 w-4 text-gray-500" />
                Check delivery
              </p>
              <form onSubmit={handlePincodeCheck} className="mt-3 flex items-center border-b border-gray-300 focus-within:border-gray-900">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => {
                    setPincode(e.target.value.replace(/\D/g, ''));
                    if (pincodeStatus) setPincodeStatus(null);
                  }}
                  placeholder="Enter PIN code"
                  aria-label="PIN code"
                  className="flex-1 bg-transparent py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={checkingPincode}
                  className="py-2 pl-3 text-sm font-semibold text-primary hover:text-primary-dark cursor-pointer disabled:opacity-50"
                >
                  {checkingPincode ? 'Checking…' : 'Check'}
                </button>
              </form>
              {pincodeStatus && (
                <p className={`mt-2 text-xs font-medium ${pincodeStatus.valid ? 'text-green-700' : 'text-red-700'}`}>
                  {pincodeStatus.message}
                </p>
              )}
            </div>

            {/* Perks */}
            <ul className="mt-6 space-y-3 text-[13px] text-gray-700">
              <li className="flex items-center gap-3">
                <Icon name="truck" className="h-4 w-4 shrink-0 text-gray-500" />
                {formatDeliveryHeadline(deliverySettings)}
              </li>
              <li className="flex items-center gap-3">
                <Icon name="refresh" className="h-4 w-4 shrink-0 text-gray-500" />
                Size exchange within 36 hours · no returns
              </li>
              <li className="flex items-center gap-3">
                <Icon name="shield" className="h-4 w-4 shrink-0 text-gray-500" />
                100% genuine, artisan handcrafted
              </li>
              {product.artisanRegion && (
                <li className="flex items-center gap-3">
                  <Icon name="map_pin" className="h-4 w-4 shrink-0 text-gray-500" />
                  Handcrafted in {product.artisanRegion}
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* ───────── Details ───────── */}
        <section className="mt-20 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14">
          <div className="lg:col-span-4">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-gray-900">The details</h2>
            <p className="mt-2 text-sm text-gray-500">Everything about how this pair is made and how to look after it.</p>
          </div>
          <div className="lg:col-span-8">
            <div className="flex gap-6 border-b border-gray-200 overflow-x-auto scrollbar-none">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold transition cursor-pointer ${
                    activeTab === tab.id
                      ? 'border-gray-900 text-gray-900'
                      : 'border-transparent text-gray-500 hover:text-gray-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="py-6 text-[15px] leading-relaxed text-gray-600">
              {activeTab === 'story' && (
                <div className="space-y-4">
                  <p className="text-lg leading-relaxed text-gray-900">{product.story}</p>
                  <p>{product.description}</p>
                  <p className="border-l-2 border-primary pl-4 text-sm text-gray-600">
                    {product.craftNote?.trim() ||
                      `Every ${SITE_NAME} pair is stitched by generational artisans in India’s traditional leather-craft hubs. Choosing us supports fair artisan wages and keeps the craft alive.`}
                  </p>
                </div>
              )}

              {activeTab === 'specs' && (
                <div className="space-y-4">
                  {product.materialsNote?.trim() && (
                    <p className="text-sm text-gray-600">{product.materialsNote}</p>
                  )}
                  <dl className="divide-y divide-gray-100">
                    {specs.map((s) => (
                      <div key={s.label} className="grid grid-cols-[120px_1fr] gap-4 py-3 text-sm">
                        <dt className="text-gray-500">{s.label}</dt>
                        <dd className="font-medium text-gray-900">{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {activeTab === 'styling' && (
                <div className="space-y-5">
                  {product.idealFor && (
                    <p>
                      <span className="font-semibold text-gray-900">Best for:</span> {product.idealFor}
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm">
                    {(product.stylingTips && product.stylingTips.length > 0
                      ? product.stylingTips
                      : [
                          { title: 'Traditional attire', description: 'Raw-silk sherwanis, kurtas and pathanis.' },
                          { title: 'Indo-western', description: 'Linen trousers, tapered chinos and Nehru jackets.' },
                          { title: 'All-day wear', description: 'Cushioned footbed for long events on your feet.' },
                        ]
                    ).map((tip, idx) => (
                      <div key={tip.title + idx}>
                        <p className="font-semibold text-gray-900">{tip.title}</p>
                        <p className="mt-1 text-gray-500">{tip.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'care' && (
                <ul className="list-disc space-y-2 pl-5 text-sm">
                  {(product.careInstructions && product.careInstructions.length > 0
                    ? product.careInstructions
                    : [
                        'Brush off surface dust with a soft brush or dry microfibre cloth.',
                        'Don’t submerge in water or machine-wash.',
                        'If wet, air-dry naturally away from direct sun or heat.',
                        'Store in a breathable cotton bag with shoe trees to keep the shape.',
                      ]
                  ).map((line, idx) => (
                    <li key={idx}>{line}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* ───────── Reviews ───────── */}
        <section id="customer-reviews" className="mt-20 scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14">
          <div className="lg:col-span-4 lg:sticky lg:top-24 self-start">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-gray-900">Reviews</h2>
            <div className="mt-4 flex items-end gap-3">
              <span className="text-5xl font-bold tracking-tight text-gray-900">{product.rating || 4.9}</span>
              <div className="pb-1.5">
                <div className="flex gap-0.5 text-amber-500">
                  {[1, 2, 3, 4, 5].map((st) => (
                    <Icon key={st} name="star" filled className="h-4 w-4" />
                  ))}
                </div>
                <p className="mt-0.5 text-xs text-gray-500">{reviews.length} reviews</p>
              </div>
            </div>

            <div className="mt-5 space-y-1.5">
              {[
                { star: 5, pct: 86 },
                { star: 4, pct: 11 },
                { star: 3, pct: 3 },
                { star: 2, pct: 0 },
                { star: 1, pct: 0 },
              ].map((row) => (
                <div key={row.star} className="flex items-center gap-3 text-xs text-gray-500">
                  <span className="w-3">{row.star}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100">
                    <div className="h-full rounded-full bg-gray-900" style={{ width: `${row.pct}%` }} />
                  </div>
                  <span className="w-8 text-right">{row.pct}%</span>
                </div>
              ))}
            </div>

            <button
              onClick={() => setIsReviewModalOpen(true)}
              className="mt-6 h-11 w-full rounded-full border border-gray-900 text-[13px] font-bold uppercase tracking-wider text-gray-900 transition hover:bg-gray-900 hover:text-white cursor-pointer"
            >
              Write a review
            </button>
          </div>

          <div className="lg:col-span-8 divide-y divide-gray-100 border-t border-gray-100 lg:border-t-0">
            {reviews.length === 0 && (
              <p className="py-8 text-sm text-gray-500">No reviews yet. Be the first to share how they fit.</p>
            )}
            {reviews.map((rev) => (
              <article key={rev.id} className="py-6 first:pt-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex gap-0.5 text-amber-500">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Icon
                        key={i}
                        name="star"
                        filled={i < rev.rating}
                        className={`h-3.5 w-3.5 ${i < rev.rating ? '' : 'text-gray-200'}`}
                      />
                    ))}
                  </div>
                  <span className="text-xs text-gray-400">{rev.date}</span>
                </div>
                <h3 className="mt-2 text-[15px] font-semibold text-gray-900">{rev.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{rev.comment}</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                  <span className="font-medium text-gray-900">{rev.author}</span>
                  <span>{rev.city}</span>
                  {rev.verifiedBuyer && (
                    <span className="flex items-center gap-1 text-green-700">
                      <Icon name="check" className="h-3 w-3" />
                      Verified buyer
                    </span>
                  )}
                  <span>Size {sizeNum(rev.sizePurchased || '')}</span>
                  <span>{rev.fitFeedback}</span>
                  <button
                    onClick={() => handleHelpfulVote(rev.id)}
                    className="ml-auto flex items-center gap-1.5 hover:text-gray-900 cursor-pointer"
                  >
                    <Icon name="thumbs_up" className="h-3.5 w-3.5" />
                    Helpful ({rev.helpfulCount || 0})
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ───────── Related ───────── */}
        {relatedProducts.length > 0 && (
          <section className="mt-20">
            <div className="mb-6 flex items-end justify-between">
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-gray-900">You may also like</h2>
              <Link to="/collections" className="text-[13px] font-semibold text-gray-900 underline underline-offset-4 hover:text-primary">
                View all
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-8 md:gap-x-5">
              {relatedProducts.map((rel) => (
                <ProductCard key={rel.id} product={rel} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Mobile sticky buy bar */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-0 z-30 flex items-center gap-3 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur-md lg:hidden">
        <div className="min-w-0">
          <p className="text-base font-bold text-gray-900">₹{product.price.toLocaleString('en-IN')}</p>
          <p className="truncate text-[11px] text-gray-500">Size {selectedSize}</p>
        </div>
        <button
          onClick={handleAddToCart}
          disabled={currentStock === 0}
          className="ml-auto flex h-11 flex-1 max-w-[220px] items-center justify-center gap-2 rounded-full bg-primary text-[13px] font-bold uppercase tracking-wider text-white disabled:bg-gray-300 cursor-pointer"
        >
          <Icon name="shopping_bag" className="h-4 w-4" />
          {currentStock === 0 ? 'Sold out' : 'Add to bag'}
        </button>
      </div>

      {/* SIZE GUIDE MODAL */}
      {showSizeGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setShowSizeGuide(false)}
            className="qv-backdrop fixed inset-0 bg-gray-950/55 backdrop-blur-[2px]"
          />
          <div className="relative w-full max-w-2xl qv-panel bg-white rounded-3xl p-6 sm:p-8 z-10 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100 mb-6">
              <div>
                <h3 className="text-lg font-black text-gray-900">Footwear Size Conversion & Guide</h3>
                <p className="text-xs text-gray-500">Indian standards matched with international shoe metrics</p>
              </div>
              <button
                onClick={() => setShowSizeGuide(false)}
                className="p-2 text-gray-400 hover:text-gray-900 rounded-full hover:bg-gray-100 cursor-pointer"
              >
                <Icon name="close" className="w-5 h-5" />
              </button>
            </div>

            <div className="mb-6">
              <SizeGuidePanel
                initialCategory={inferSizeGuideCategory(product, sizeGuideCategories.map((c) => c.id))}
                selectedSize={selectedSize}
                compact
                onSelectSize={(sizeLabel) => {
                  const normalized = sizeLabel.replace(/\s*\(.*?\)\s*/g, '').trim();
                  if (sizeList.includes(normalized)) {
                    setSelectedSize(normalized);
                  } else if (sizeList.includes(sizeLabel)) {
                    setSelectedSize(sizeLabel);
                  }
                  setShowSizeGuide(false);
                }}
              />
            </div>

            <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100 text-xs text-gray-600 space-y-2">
              <h4 className="font-black text-gray-900 uppercase tracking-wider text-[11px]">
                How to Measure Your Foot Length
              </h4>
              <p>1. Place a sheet of paper on the floor with one edge against a straight wall.</p>
              <p>2. Stand on the sheet with your heel firmly touching the wall.</p>
              <p>3. Mark the longest point of your toes on the paper with a pencil.</p>
              <p>4. Measure the distance in centimeters from the wall edge to your pencil mark.</p>
              <p className="font-bold text-gray-800 pt-1">
                Tip: Add +0.5 cm for adult footwear and +1.0 cm for kids’ growing room before matching against the chart (our Size Finder above applies this automatically).
              </p>
            </div>
          </div>
        </div>
      )}

      {/* WRITE A REVIEW MODAL */}
      {isReviewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setIsReviewModalOpen(false)}
            className="qv-backdrop fixed inset-0 bg-gray-950/55 backdrop-blur-[2px]"
          />
          <div className="relative w-full max-w-lg qv-panel bg-white rounded-3xl p-6 sm:p-8 z-10 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-5">
              <div>
                <h3 className="text-lg font-black text-gray-900">Write a Review</h3>
                <p className="text-xs text-gray-500">Share your fitting and comfort experience</p>
              </div>
              <button
                onClick={() => setIsReviewModalOpen(false)}
                className="p-2 text-gray-400 hover:text-gray-900 rounded-full hover:bg-gray-100 cursor-pointer"
              >
                <Icon name="close" className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddReview} className="space-y-4">
              {/* Star Rating Picker */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Overall Rating</label>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setNewReviewRating(st)}
                      className="p-1 hover:scale-110 transition-transform cursor-pointer"
                    >
                      <Icon
                        name="star"
                        filled={st <= newReviewRating}
                        className={`w-6 h-6 ${st <= newReviewRating ? 'text-amber-500 fill-amber-500' : 'text-gray-300'}`}
                      />
                    </button>
                  ))}
                  <span className="text-xs font-bold text-gray-600 ml-2">{newReviewRating} out of 5 Stars</span>
                </div>
              </div>

              {/* Author & City */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Your Name *</label>
                  <input
                    type="text"
                    required
                    value={newReviewAuthor}
                    onChange={(e) => setNewReviewAuthor(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">City</label>
                  <input
                    type="text"
                    value={newReviewCity}
                    onChange={(e) => setNewReviewCity(e.target.value)}
                    placeholder="e.g. Mumbai, MH"
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              {/* Size Bought & Fit Feedback */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Size Purchased</label>
                  <select
                    value={newReviewSize}
                    onChange={(e) => setNewReviewSize(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-primary"
                  >
                    {['UK 5', 'UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'].map((sz) => (
                      <option key={sz} value={sz}>{sz}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Fit Feedback</label>
                  <select
                    value={newReviewFit}
                    onChange={(e) => setNewReviewFit(e.target.value as FitType)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-primary"
                  >
                    <option value="True to Size">True to Size</option>
                    <option value="Runs Small">Runs Small</option>
                    <option value="Runs Large">Runs Large</option>
                  </select>
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Review Headline</label>
                <input
                  type="text"
                  value={newReviewTitle}
                  onChange={(e) => setNewReviewTitle(e.target.value)}
                  placeholder="e.g. Incredibly soft leather and no blisters!"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-primary"
                />
              </div>

              {/* Comment */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Your Review *</label>
                <textarea
                  required
                  rows={4}
                  value={newReviewComment}
                  onChange={(e) => setNewReviewComment(e.target.value)}
                  placeholder="How was the comfort, arch support, and craftsmanship?"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-primary"
                />
              </div>

              {/* Submit */}
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsReviewModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-primary text-white text-xs font-bold rounded-xl shadow-md shadow-primary/20 hover:bg-primary/95 cursor-pointer"
                >
                  Submit Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* INTERACTIVE 3D FOOTWEAR VIEWER MODAL */}
      <Footwear3DViewer
        isOpen={is3DViewerOpen}
        onClose={() => setIs3DViewerOpen(false)}
        productName={product.name}
        category={product.category}
        subcategory={product.subcategory}
        gender={product.gender}
        availableSizes={product.sizes}
        posterImage={activeImg}
        modelGlb={product.arModelGlb}
        singleModelGlb={product.arModelSingleGlb}
        selectedSize={selectedSize}
        onSizeChange={setSelectedSize}
      />
    </div>
  );
}

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { products } = useProductCatalog();

  const product = useMemo(() => {
    if (!slug) return undefined;
    const cleanSlug = slug.toLowerCase();
    return products.find(
      (p) =>
        p.slug.toLowerCase() === cleanSlug ||
        p.id.toLowerCase() === cleanSlug ||
        p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') === cleanSlug
    );
  }, [slug, products]);

  if (!product) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center">
        <SeoHead
          title={`Product Not Found | ${SITE_NAME}`}
          description="The footwear model you requested is no longer available or has moved."
          canonicalPath={`/products/${slug || 'not-found'}`}
          noindex
        />
        <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center text-gray-400 mb-4">
          <Icon name="search" className="w-10 h-10" />
        </div>
        <h1 className="text-2xl font-black text-gray-900 mb-2">Product Not Found</h1>
        <p className="text-gray-500 max-w-md text-sm mb-6">
          The footwear model you are looking for may have sold out or been updated in our catalog.
        </p>
        <button
          onClick={() => navigate('/')}
          className="px-6 py-3 bg-primary text-white rounded-xl font-bold text-sm shadow-md shadow-primary/20 hover:bg-primary/90 transition-all cursor-pointer"
        >
          Explore All Footwear
        </button>
      </div>
    );
  }

  return <ProductDetailContent key={product.slug} product={product} />;
}
