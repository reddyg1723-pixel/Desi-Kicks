import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart, type CartItem } from '../context/CartContext';
import { useOrders } from '../context/OrderContext';
import { useProductCatalog } from '../context/ProductContext';
import { useAuth } from '../context/AuthContext';
import { useWishlist } from '../context/WishlistContext';
import { useDelivery } from '../context/DeliveryContext';
import { calculateDeliveryCharge, formatDeliveryHeadline } from '../types/delivery';
import {
  calculateEligibleEarnCoins,
  readLocalSoleCoinRatePercent,
  SOLECOIN_RATE_EVENT,
} from '../types/rewards';
import { isInStock, sortProducts } from '../lib/collectionFilters';
import { Icon } from '../components/ui/Icon';
import { SeoHead } from '../components/SeoHead';
import {
  validateCouponInSupabase,
  getActiveCouponsFromSupabase,
  getCustomerRewardsFromSupabase,
  getSoleCoinRateFromSupabase,
  isSupabaseConfigured,
} from '../lib/supabase';
import {
  createNimbusPostOrder,
  checkPincodeServiceability,
  type PincodeServiceabilityResult,
} from '../services/nimbuspost';
import {
  initiateCashfreeCheckout,
  isCashfreeConfigured,
  verifyCashfreeOrder,
} from '../services/cashfree';
import type { Product } from '../types/product';
import type { Order, PaymentMethod } from '../types/order';

interface CartPageProps {
  onContinueShopping?: () => void;
  onViewOrders?: () => void;
}

interface ShippingAddressForm {
  fullName: string;
  phone: string;
  email: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
}

type Step = 'bag' | 'details';

const SAVED_ADDRESS_KEY = 'craftyoursole_saved_address';
const PENDING_CF_ORDER_KEY = 'craftyoursole_pending_cf_order';

interface PendingCashfreeSnapshot {
  orderNumber: string;
  addressForm: ShippingAddressForm;
  items: CartItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  coinsRedeemed: number;
  coinsDiscount: number;
  totalAmount: number;
}

const INDIAN_STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar',
  'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa',
  'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka',
  'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const formatINR = (value: number) => `₹${value.toLocaleString('en-IN')}`;

function readSavedAddress(): Partial<ShippingAddressForm> {
  try {
    const saved = localStorage.getItem(SAVED_ADDRESS_KEY);
    return saved ? JSON.parse(saved) || {} : {};
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------------------
// Small building blocks
// ---------------------------------------------------------------------------

function StepIndicator({ step }: { step: Step | 'done' }) {
  const steps: { id: Step | 'done'; label: string }[] = [
    { id: 'bag', label: 'Bag' },
    { id: 'details', label: 'Delivery' },
    { id: 'done', label: 'Done' },
  ];
  const activeIndex = steps.findIndex((s) => s.id === step);
  return (
    <ol className="flex items-center gap-2 text-xs font-medium" aria-label="Checkout progress">
      {steps.map((s, i) => (
        <li key={s.id} className="flex items-center gap-2">
          <span
            aria-current={i === activeIndex ? 'step' : undefined}
            className={i <= activeIndex ? 'text-gray-900' : 'text-gray-400'}
          >
            {s.label}
          </span>
          {i < steps.length - 1 && <span className="h-px w-6 bg-gray-300" aria-hidden="true" />}
        </li>
      ))}
    </ol>
  );
}

interface FieldProps {
  label: string;
  name: keyof ShippingAddressForm;
  value: string;
  error?: string;
  onChange: (name: keyof ShippingAddressForm, value: string) => void;
  autoComplete: string;
  type?: string;
  inputMode?: 'text' | 'numeric' | 'tel' | 'email';
  maxLength?: number;
  placeholder?: string;
  prefix?: string;
  className?: string;
}

function Field({
  label, name, value, error, onChange, autoComplete, type = 'text', inputMode, maxLength, placeholder, prefix, className = '',
}: FieldProps) {
  const id = `checkout-${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-gray-700">
        {label}
      </label>
      <div className="relative">
        {prefix && (
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-500">
            {prefix}
          </span>
        )}
        <input
          id={id}
          name={name}
          type={type}
          inputMode={inputMode}
          autoComplete={autoComplete}
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => onChange(name, e.target.value)}
          className={`h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900 ${
            prefix ? 'pl-12' : ''
          } ${error ? 'border-red-400' : 'border-gray-300'}`}
        />
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bag line item
// ---------------------------------------------------------------------------

interface CartLineProps {
  item: CartItem;
  product?: Product;
  onQuantity: (delta: number) => void;
  onSize: (size: string) => void;
  onRemove: () => void;
}

function CartLine({ item, product, onQuantity, onSize, onRemove }: CartLineProps) {
  const sizes = product?.sizes?.length ? product.sizes : product?.variants?.map((v) => v.size) ?? [];
  const stockFor = (size: string) => product?.variants?.find((v) => v.size === size)?.stock;
  const stock = stockFor(item.size);
  const atMax = stock !== undefined && item.quantity >= stock;
  const overStock = stock !== undefined && item.quantity > stock;
  const hasDiscount = item.originalPrice > item.price;
  const href = product ? `/products/${product.slug}` : undefined;

  const image = (
    <img
      src={item.img}
      alt={item.name}
      loading="lazy"
      width={300}
      height={300}
      className="h-full w-full object-contain"
    />
  );

  return (
    <li className="flex gap-4 py-5 first:pt-0 sm:gap-5">
      <div className="group aspect-square w-24 shrink-0 overflow-hidden rounded-2xl bg-neutral-100 sm:w-32">
        {href ? <Link to={href} tabIndex={-1} aria-hidden="true">{image}</Link> : image}
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium uppercase tracking-wider text-gray-500">
              {item.category}
            </p>
            <h3 className="mt-0.5 text-sm font-semibold leading-snug text-gray-900 sm:text-base">
              {href ? (
                <Link to={href} className="hover:underline">
                  {item.name}
                </Link>
              ) : (
                item.name
              )}
            </h3>
            {item.color && <p className="mt-0.5 text-xs text-gray-500">{item.color}</p>}
          </div>
          <div className="shrink-0 text-right">
            <p className="text-sm font-semibold text-gray-900 sm:text-base">
              {formatINR(item.price * item.quantity)}
            </p>
            {hasDiscount && (
              <p className="text-xs text-gray-400 line-through">
                {formatINR(item.originalPrice * item.quantity)}
              </p>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          {sizes.length > 0 ? (
            <label className="flex items-center gap-2 text-xs text-gray-600">
              <span>Size</span>
              <select
                value={item.size}
                onChange={(e) => onSize(e.target.value)}
                className="h-9 cursor-pointer rounded-lg border border-gray-300 bg-white px-2.5 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900"
              >
                {!sizes.includes(item.size) && <option value={item.size}>{item.size}</option>}
                {sizes.map((size) => {
                  const s = stockFor(size);
                  const soldOut = s !== undefined && s <= 0 && size !== item.size;
                  return (
                    <option key={size} value={size} disabled={soldOut}>
                      {size}{soldOut ? ' — sold out' : ''}
                    </option>
                  );
                })}
              </select>
            </label>
          ) : (
            <span className="text-xs text-gray-600">Size {item.size}</span>
          )}

          <div className="flex h-9 items-center rounded-lg border border-gray-300">
            <button
              type="button"
              onClick={() => onQuantity(-1)}
              aria-label={item.quantity === 1 ? `Remove ${item.name}` : 'Decrease quantity'}
              className="flex h-full w-9 cursor-pointer items-center justify-center text-gray-700 hover:bg-gray-50"
            >
              {item.quantity === 1 ? <Icon name="trash" className="h-3.5 w-3.5" /> : <Icon name="minus" className="h-3.5 w-3.5" />}
            </button>
            <span className="w-8 text-center text-sm font-medium text-gray-900" aria-live="polite">
              {item.quantity}
            </span>
            <button
              type="button"
              onClick={() => onQuantity(1)}
              disabled={atMax}
              aria-label="Increase quantity"
              className="flex h-full w-9 cursor-pointer items-center justify-center text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-300"
            >
              <Icon name="plus" className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onRemove}
            className="ml-auto cursor-pointer text-xs font-medium text-gray-500 underline-offset-2 hover:text-gray-900 hover:underline"
          >
            Remove
          </button>
        </div>

        {overStock ? (
          <p className="mt-2 text-xs font-medium text-red-600">
            Only {stock} left in {item.size} — please reduce the quantity.
          </p>
        ) : stock !== undefined && stock > 0 && stock <= 3 ? (
          <p className="mt-2 text-xs font-medium text-amber-700">Only {stock} left in {item.size}</p>
        ) : null}
      </div>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Empty bag — a light, visual nudge toward the first pair
// ---------------------------------------------------------------------------

function EmptyBag({ onShop }: { onShop: () => void }) {
  const { activeProducts } = useProductCatalog();
  const { wishlistCount } = useWishlist();
  // Someone who has checked out before has a saved delivery address.
  const isFirstTimer = !readSavedAddress().fullName;

  // Three real, in-stock best sellers — no placeholder products.
  const picks = useMemo(
    () => sortProducts(activeProducts.filter((p) => isInStock(p) && p.img), 'featured').slice(0, 3),
    [activeProducts]
  );
  const fan = ['-rotate-6 translate-x-5 translate-y-2', 'z-10 -translate-y-1', 'rotate-6 -translate-x-5 translate-y-2'];

  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-white px-4 py-16">
      <div className="w-full max-w-sm text-center">
        {picks.length === 3 ? (
          <div className="flex items-end justify-center" aria-hidden="true">
            {picks.map((p, i) => (
              <Link
                key={p.id}
                to={`/products/${p.slug}`}
                tabIndex={-1}
                className={`group block shrink-0 overflow-hidden rounded-2xl bg-neutral-100 shadow-lg ring-4 ring-white transition-transform duration-300 hover:z-20 hover:-translate-y-2 hover:rotate-0 ${
                  i === 1 ? 'h-36 w-36' : 'h-28 w-28'
                } ${fan[i]}`}
              >
                <img
                  src={p.img}
                  alt=""
                  className="h-full w-full object-contain"
                />
              </Link>
            ))}
          </div>
        ) : (
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-neutral-100 text-gray-700">
            <Icon name="shopping_bag" className="h-8 w-8" />
          </div>
        )}

        <h1 className="mt-10 text-2xl font-bold tracking-tight text-gray-900">
          {isFirstTimer ? 'Your first pair is waiting' : 'Ready for a new pair?'}
        </h1>
        <p className="mt-2 text-sm text-gray-500">Free delivery · Easy size exchange · Pay on delivery</p>

        <button
          type="button"
          onClick={onShop}
          className="mt-7 inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-8 text-sm font-semibold text-white transition-colors hover:bg-[#5E0018]"
        >
          Find your pair
          <Icon name="chevron_right" className="h-4 w-4" />
        </button>

        {wishlistCount > 0 && (
          <Link
            to="/profile?tab=wishlist"
            className="mt-4 block text-sm font-medium text-gray-600 underline-offset-4 hover:text-gray-900 hover:underline"
          >
            Your wishlist has {wishlistCount} {wishlistCount === 1 ? 'pair' : 'pairs'}
          </Link>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export function CartPage({ onContinueShopping, onViewOrders }: CartPageProps = {}) {
  const navigate = useNavigate();
  const handleContinueShopping = onContinueShopping || (() => navigate('/collections'));
  const handleViewOrders = onViewOrders || (() => navigate('/profile'));

  const { currentUser, signInWithGoogle } = useAuth();
  const { deliverySettings } = useDelivery();
  const { products, checkStockAvailability, deductVariantStock } = useProductCatalog();
  const { createOrder } = useOrders();
  const {
    cartItems, updateQuantity, updateSize, removeFromCart, clearCart,
    totalItemsCount, subtotal, totalMrp, totalSavings,
  } = useCart();

  const [step, setStep] = useState<Step>('bag');
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [trackingUrl, setTrackingUrl] = useState<string | null>(null);

  // ---- Coupons (validated only by the backend — no client-side codes) ----
  const couponsEnabled = isSupabaseConfigured;
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponError, setCouponError] = useState('');
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
  const [availableCoupons, setAvailableCoupons] = useState<{ code: string; label: string }[]>([]);

  useEffect(() => {
    if (!couponsEnabled) return;
    let mounted = true;
    getActiveCouponsFromSupabase()
      .then((coupons) => mounted && setAvailableCoupons(coupons))
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [couponsEnabled]);

  // Re-check the coupon whenever the bag total changes (percent coupons and minimum order values).
  const appliedCode = appliedCoupon?.code;
  useEffect(() => {
    if (!appliedCode) return;
    let mounted = true;
    validateCouponInSupabase(appliedCode, subtotal)
      .then((result) => {
        if (!mounted) return;
        if (result.valid) {
          setAppliedCoupon({ code: appliedCode, discount: result.discountAmount });
        } else {
          setAppliedCoupon(null);
          setCouponError(`${appliedCode} was removed: ${result.message}`);
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [appliedCode, subtotal]);

  const handleApplyCoupon = async (codeToApply?: string) => {
    const code = (codeToApply || couponCode).trim().toUpperCase();
    if (!code) return;
    setIsValidatingCoupon(true);
    setCouponError('');
    try {
      const result = await validateCouponInSupabase(code, subtotal);
      if (result.valid) {
        setAppliedCoupon({ code, discount: result.discountAmount });
        setCouponCode('');
      } else {
        setCouponError(result.message || 'This coupon is not valid.');
      }
    } catch {
      setCouponError('Could not verify the coupon. Please try again.');
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  const [paymentOption, setPaymentOption] = useState<'online' | 'cod'>('online');
  const couponDiscount = appliedCoupon?.discount ?? 0;

  // ---- SoleCoins Wallet Redemption ----
  const [availableCoins, setAvailableCoins] = useState(0);
  const [useSoleCoins, setUseSoleCoins] = useState(false);
  const [soleCoinRatePercent, setSoleCoinRatePercent] = useState<number>(() =>
    readLocalSoleCoinRatePercent()
  );

  useEffect(() => {
    const syncRate = () => setSoleCoinRatePercent(readLocalSoleCoinRatePercent());
    window.addEventListener(SOLECOIN_RATE_EVENT, syncRate);
    if (isSupabaseConfigured) {
      getSoleCoinRateFromSupabase()
        .then((pct) => {
          if (pct !== null) setSoleCoinRatePercent(pct);
        })
        .catch(() => undefined);
    }
    return () => window.removeEventListener(SOLECOIN_RATE_EVENT, syncRate);
  }, []);

  // ---- Address ----
  const [addressForm, setAddressForm] = useState<ShippingAddressForm>(() => {
    const saved = readSavedAddress();
    return {
      fullName: saved.fullName || currentUser?.displayName || '',
      phone: saved.phone || currentUser?.phoneNumber?.replace(/\D/g, '').slice(-10) || '',
      email: saved.email || currentUser?.email || '',
      street: saved.street || '',
      city: saved.city || '',
      state: saved.state || '',
      pincode: saved.pincode || '',
    };
  });

  const rewardLookupEmail = currentUser?.email || addressForm.email;
  const rewardLookupPhone = currentUser?.phoneNumber || addressForm.phone;

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const cleanEmail = rewardLookupEmail?.trim() || '';
    const cleanPhone = rewardLookupPhone?.replace(/\D/g, '').slice(-10) || '';
    if (!cleanEmail && cleanPhone.length < 10) return;

    let mounted = true;
    const timer = window.setTimeout(() => {
      getCustomerRewardsFromSupabase({
        email: cleanEmail || null,
        phone: cleanPhone || null,
      })
        .then((res) => {
          if (mounted) {
            setAvailableCoins(res.balance);
            if (res.balance === 0) setUseSoleCoins(false);
          }
        })
        .catch(() => undefined);
    }, 250);

    return () => {
      mounted = false;
      window.clearTimeout(timer);
    };
  }, [rewardLookupEmail, rewardLookupPhone]);

  const maxRedeemableCoins = Math.min(
    availableCoins,
    Math.max(0, Math.floor(subtotal - couponDiscount))
  );
  const coinsRedeemed = useSoleCoins ? maxRedeemableCoins : 0;
  const coinsDiscount = coinsRedeemed;

  const deliveryBreakdown = calculateDeliveryCharge(deliverySettings, subtotal, paymentOption);
  const shippingFee = deliveryBreakdown.totalFee;
  const finalTotal = Math.max(0, subtotal - couponDiscount - coinsDiscount + shippingFee);
  const totalSaved = totalSavings + couponDiscount + coinsDiscount;
  const estimatedEarnCoins = calculateEligibleEarnCoins(finalTotal, shippingFee, soleCoinRatePercent);
  const [addressErrors, setAddressErrors] = useState<Partial<Record<keyof ShippingAddressForm, string>>>({});
  const [pincodeResult, setPincodeResult] = useState<PincodeServiceabilityResult | null>(null);
  const [checkingPincode, setCheckingPincode] = useState(false);
  const [stockError, setStockError] = useState('');
  const [orderError, setOrderError] = useState('');
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const cashfreeReady = isCashfreeConfigured();

  const updateField = (name: keyof ShippingAddressForm, raw: string) => {
    const value = name === 'phone' || name === 'pincode' ? raw.replace(/\D/g, '') : raw;
    setAddressForm((prev) => ({ ...prev, [name]: value }));
    if (name === 'pincode') {
      setPincodeResult(null);
    }
    if (addressErrors[name]) setAddressErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  useEffect(() => {
    const cleanPin = addressForm.pincode.trim();
    if (!/^[1-9]\d{5}$/.test(cleanPin)) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setCheckingPincode(true);
      checkPincodeServiceability(cleanPin)
        .then((res) => {
          if (cancelled) return;
          setPincodeResult(res);
          if (!res.valid || !res.serviceable) {
            setAddressErrors((prev) => ({ ...prev, pincode: res.message }));
          } else {
            setAddressErrors((prev) => ({ ...prev, pincode: undefined }));
            setAddressForm((prev) => {
              const matchedState = res.state
                ? INDIAN_STATES.find((s) => s.toLowerCase() === res.state!.toLowerCase()) || res.state
                : '';
              return {
                ...prev,
                city: prev.city.trim() ? prev.city : res.city || prev.city,
                state: prev.state.trim() ? prev.state : matchedState || prev.state,
              };
            });
          }
        })
        .finally(() => {
          if (!cancelled) setCheckingPincode(false);
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [addressForm.pincode]);

  const handleGoogleSignIn = async () => {
    try {
      setIsSigningIn(true);
      setAuthError(null);
      await signInWithGoogle();
      setAddressForm((prev) => ({ ...prev, ...readSavedAddress() }));
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in could not be completed.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const findProduct = (item: CartItem) =>
    products.find((p) => p.id === item.productId || p.slug === item.productId);

  const goToStep = (next: Step) => {
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const validateAddress = () => {
    const errors: Partial<Record<keyof ShippingAddressForm, string>> = {};
    if (addressForm.fullName.trim().length < 2) errors.fullName = 'Enter your full name';
    if (!/^[6-9]\d{9}$/.test(addressForm.phone)) errors.phone = 'Enter a valid 10-digit mobile number';
    if (!/^\S+@\S+\.\S+$/.test(addressForm.email.trim())) errors.email = 'Enter a valid email address';
    if (addressForm.street.trim().length < 5) errors.street = 'Enter your house number, building and street';
    if (!addressForm.city.trim()) errors.city = 'Enter your city';
    if (!addressForm.state) errors.state = 'Select your state';
    if (!/^[1-9]\d{5}$/.test(addressForm.pincode)) {
      errors.pincode = 'Enter a valid 6-digit Indian PIN code';
    } else if (pincodeResult && (!pincodeResult.valid || !pincodeResult.serviceable)) {
      errors.pincode = pincodeResult.message;
    }
    setAddressErrors(errors);
    const first = Object.keys(errors)[0];
    if (first) document.getElementById(`checkout-${first}`)?.focus();
    return !first;
  };

  const finalizeOrder = useCallback(
    async ({
      orderNumber,
      addr,
      items,
      orderSubtotal,
      orderDiscount,
      orderShippingFee,
      orderCoinsRedeemed = 0,
      orderCoinsDiscount = 0,
      orderTotal,
      paymentMethod,
    }: {
      orderNumber: string;
      addr: ShippingAddressForm;
      items: CartItem[];
      orderSubtotal: number;
      orderDiscount: number;
      orderShippingFee: number;
      orderCoinsRedeemed?: number;
      orderCoinsDiscount?: number;
      orderTotal: number;
      paymentMethod: PaymentMethod;
    }) => {
      const customer = {
        name: addr.fullName.trim(),
        email: addr.email.trim(),
        phone: addr.phone,
        street: addr.street.trim(),
        city: addr.city.trim(),
        state: addr.state,
        pincode: addr.pincode,
        country: 'India',
      };

      const stockItems = items.map((item) => ({
        productId: item.productId || item.id,
        size: item.size,
        quantity: item.quantity,
      }));

      const courier = await createNimbusPostOrder({
        orderNumber,
        items: items.map((i) => ({
          name: i.name,
          sku: i.id,
          units: i.quantity,
          selling_price: i.price,
        })),
        customer,
        paymentMethod,
        totalAmount: orderTotal,
      }).catch(() => null);

      // Only trust courier details from a real (non-simulated) booking.
      const realCourier = courier && courier.success && !courier.isMock ? courier : null;

      deductVariantStock(stockItems);
      const order = createOrder({
        orderNumber,
        customerName: customer.name,
        customerEmail: customer.email,
        customerPhone: `+91 ${customer.phone}`,
        shippingAddress: {
          street: customer.street,
          city: customer.city,
          state: customer.state,
          pincode: customer.pincode,
        },
        items: items.map((item) => ({
          id: item.id,
          productId: item.productId || item.id,
          productName: item.name,
          size: item.size,
          price: item.price,
          quantity: item.quantity,
          img: item.img,
        })),
        subtotal: orderSubtotal,
        discount: orderDiscount,
        shippingFee: orderShippingFee,
        coinsRedeemed: orderCoinsRedeemed,
        coinsDiscount: orderCoinsDiscount,
        totalAmount: orderTotal,
        paymentMethod,
        estimatedDelivery: deliverySettings.estimatedDelivery,
        awbCode: realCourier?.awbCode,
        courierName: realCourier?.courierName,
        trackingUrl: realCourier?.trackingUrl,
      });

      try {
        localStorage.setItem(SAVED_ADDRESS_KEY, JSON.stringify(addr));
        sessionStorage.removeItem(PENDING_CF_ORDER_KEY);
      } catch {
        // ignore
      }

      setTrackingUrl(
        realCourier?.trackingUrl ||
          (realCourier?.awbCode ? `https://app.nimbuspost.com/track/${realCourier.awbCode}` : null)
      );
      setPlacedOrder(order);
      clearCart();
      window.scrollTo({ top: 0 });
    },
    [clearCart, createOrder, deductVariantStock, deliverySettings.estimatedDelivery]
  );

  // Handle Cashfree 3DS / bank redirect return (?cf_order_id=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cfOrderId = params.get('cf_order_id');
    if (!cfOrderId) return;

    window.history.replaceState({}, '', '/cart');

    let snapshot: PendingCashfreeSnapshot;
    try {
      const rawSnapshot = sessionStorage.getItem(PENDING_CF_ORDER_KEY);
      if (!rawSnapshot) return;
      snapshot = JSON.parse(rawSnapshot) as PendingCashfreeSnapshot;
    } catch {
      return;
    }

    if (snapshot.orderNumber !== cfOrderId) return;

    let cancelled = false;
    Promise.resolve()
      .then(async () => {
        if (cancelled) return;
        setStep('details');
        setIsPlacingOrder(true);
        const verification = await verifyCashfreeOrder(cfOrderId);
        if (cancelled) return;
        if (verification.isPaid) {
          await finalizeOrder({
            orderNumber: snapshot.orderNumber,
            addr: snapshot.addressForm,
            items: snapshot.items,
            orderSubtotal: snapshot.subtotal,
            orderDiscount: snapshot.discount,
            orderShippingFee: snapshot.shippingFee ?? 0,
            orderCoinsRedeemed: snapshot.coinsRedeemed ?? 0,
            orderCoinsDiscount: snapshot.coinsDiscount ?? 0,
            orderTotal: snapshot.totalAmount,
            paymentMethod: verification.paymentMethod,
          });
        } else {
          setOrderError(verification.message || 'Payment could not be confirmed. Please try again.');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOrderError('Could not verify your Cashfree payment. Please try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsPlacingOrder(false);
      });

    return () => {
      cancelled = true;
    };
  }, [finalizeOrder]);

  const handlePlaceOrder = async () => {
    if (isPlacingOrder) return;
    setStockError('');
    setOrderError('');
    if (!validateAddress()) return;

    const stockItems = cartItems.map((item) => ({
      productId: item.productId || item.id,
      size: item.size,
      quantity: item.quantity,
    }));
    const stockCheck = checkStockAvailability(stockItems);
    if (!stockCheck.available) {
      setStockError(stockCheck.errorItem || 'Some items in your bag are no longer in stock.');
      return;
    }

    setIsPlacingOrder(true);
    try {
      const verifiedPin = await checkPincodeServiceability(addressForm.pincode);
      setPincodeResult(verifiedPin);
      if (!verifiedPin.valid || !verifiedPin.serviceable) {
        setAddressErrors((prev) => ({ ...prev, pincode: verifiedPin.message }));
        document.getElementById('checkout-pincode')?.focus();
        return;
      }
      if (paymentOption === 'cod' && !(finalTotal === 0 && coinsDiscount > 0) && !verifiedPin.codAvailable) {
        setOrderError(
          `Cash on Delivery is not available for PIN code ${verifiedPin.pincode}. Please select Pay Online.`
        );
        return;
      }

      if (coinsRedeemed > 0 && isSupabaseConfigured) {
        const latestRewards = await getCustomerRewardsFromSupabase({
          email: addressForm.email.trim(),
          phone: addressForm.phone,
        });
        if (latestRewards.tableReady && latestRewards.balance < coinsRedeemed) {
          setAvailableCoins(latestRewards.balance);
          if (latestRewards.balance === 0) setUseSoleCoins(false);
          setOrderError(
            `Your SoleCoins balance updated to ${latestRewards.balance}. Please review your order total and try again.`
          );
          return;
        }
      }

      const orderNumber = `CYS-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

      // Fully covered by SoleCoins (₹0 payable): place immediately without external gateway
      if (finalTotal === 0 && coinsDiscount > 0) {
        await finalizeOrder({
          orderNumber,
          addr: addressForm,
          items: cartItems,
          orderSubtotal: subtotal,
          orderDiscount: couponDiscount,
          orderShippingFee: shippingFee,
          orderCoinsRedeemed: coinsRedeemed,
          orderCoinsDiscount: coinsDiscount,
          orderTotal: 0,
          paymentMethod: 'UPI',
        });
        return;
      }

      if (paymentOption === 'online') {
        const snapshot: PendingCashfreeSnapshot = {
          orderNumber,
          addressForm,
          items: cartItems,
          subtotal,
          discount: couponDiscount,
          shippingFee,
          coinsRedeemed,
          coinsDiscount,
          totalAmount: finalTotal,
        };
        try {
          sessionStorage.setItem(PENDING_CF_ORDER_KEY, JSON.stringify(snapshot));
        } catch {
          // ignore
        }

        const cfResult = await initiateCashfreeCheckout({
          orderNumber,
          amount: finalTotal,
          customer: {
            name: addressForm.fullName.trim(),
            email: addressForm.email.trim(),
            phone: addressForm.phone,
          },
        });

        if (!cfResult.paid) {
          setOrderError(
            cfResult.message || 'Online payment was not completed. Please try again or select Cash on Delivery.'
          );
          return;
        }

        await finalizeOrder({
          orderNumber,
          addr: addressForm,
          items: cartItems,
          orderSubtotal: subtotal,
          orderDiscount: couponDiscount,
          orderShippingFee: shippingFee,
          orderCoinsRedeemed: coinsRedeemed,
          orderCoinsDiscount: coinsDiscount,
          orderTotal: finalTotal,
          paymentMethod: cfResult.paymentMethod || 'UPI',
        });
        return;
      }

      await finalizeOrder({
        orderNumber,
        addr: addressForm,
        items: cartItems,
        orderSubtotal: subtotal,
        orderDiscount: couponDiscount,
        orderShippingFee: shippingFee,
        orderCoinsRedeemed: coinsRedeemed,
        orderCoinsDiscount: coinsDiscount,
        orderTotal: finalTotal,
        paymentMethod: 'COD',
      });
    } catch {
      setOrderError('Something went wrong while placing your order. Please try again.');
    } finally {
      setIsPlacingOrder(false);
    }
  };

  const seo = (
    <SeoHead
      title="Your Bag | CraftYourSole"
      description="Review your CraftYourSole bag and check out."
      canonicalPath="/cart"
      noindex
    />
  );

  // ---------------------------------------------------------------------------
  // Confirmation
  // ---------------------------------------------------------------------------
  if (placedOrder) {
    return (
      <div className="bg-white px-4 pb-24 pt-10 sm:pt-16">
        {seo}
        <div className="mx-auto max-w-xl">
          <div className="text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Icon name="check" className="h-8 w-8" />
            </div>
            <h1 className="mt-5 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
              Thank you, {placedOrder.customerName.split(' ')[0]}!
            </h1>
            <p className="mt-2 text-sm text-gray-600">
              Your order <span className="font-semibold text-gray-900">#{placedOrder.orderNumber}</span> is
              confirmed. We’ll email updates to{' '}
              <span className="font-medium text-gray-900">{placedOrder.customerEmail}</span>.
            </p>
          </div>

          <div className="mt-8 divide-y divide-gray-100 rounded-2xl border border-gray-200">
            <ul className="space-y-4 p-5">
              {placedOrder.items.map((item) => (
                <li key={item.id} className="flex items-center gap-4">
                  <img src={item.img} alt="" className="h-16 w-16 rounded-xl bg-neutral-100 object-contain" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-900">{item.productName}</p>
                    <p className="text-xs text-gray-500">
                      Size {item.size} · Qty {item.quantity}
                    </p>
                  </div>
                  <p className="text-sm font-medium text-gray-900">{formatINR(item.price * item.quantity)}</p>
                </li>
              ))}
            </ul>
            <dl className="space-y-3 p-5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500">Deliver to</dt>
                <dd className="text-right text-gray-900">
                  {placedOrder.shippingAddress.street}, {placedOrder.shippingAddress.city},{' '}
                  {placedOrder.shippingAddress.state} {placedOrder.shippingAddress.pincode}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500">Delivery</dt>
                <dd className="text-right text-gray-900">
                  {placedOrder.shippingFee > 0 ? formatINR(placedOrder.shippingFee) : 'Free'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500">Payment</dt>
                <dd className="text-right text-gray-900">
                  {placedOrder.totalAmount === 0 && (placedOrder.coinsDiscount ?? 0) > 0
                    ? `Paid in full with ${placedOrder.coinsRedeemed} SoleCoins`
                    : placedOrder.paymentMethod === 'COD'
                    ? `Cash on delivery — pay ${formatINR(placedOrder.totalAmount)} when it arrives`
                    : `Paid online via ${placedOrder.paymentMethod} (Cashfree Verified)`}
                </dd>
              </div>
              {(placedOrder.coinsDiscount ?? 0) > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">SoleCoins redeemed</dt>
                  <dd className="text-right font-medium text-emerald-700">
                    −{formatINR(placedOrder.coinsDiscount ?? 0)} ({placedOrder.coinsRedeemed} coins)
                  </dd>
                </div>
              )}
              {(() => {
                const pendingOrEarned = calculateEligibleEarnCoins(
                  placedOrder.totalAmount,
                  placedOrder.shippingFee,
                  soleCoinRatePercent
                );
                if (pendingOrEarned <= 0) return null;
                return (
                  <div className="flex justify-between gap-4">
                    <dt className="text-gray-500">SoleCoins reward</dt>
                    <dd className="text-right font-semibold text-primary">
                      {placedOrder.paymentStatus === 'PAID'
                        ? `+${placedOrder.coinsEarned || pendingOrEarned} SoleCoins credited`
                        : `+${pendingOrEarned} SoleCoins on delivery`}
                    </dd>
                  </div>
                );
              })()}
              {placedOrder.awbCode && (
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">Tracking no.</dt>
                  <dd className="font-mono text-gray-900">{placedOrder.awbCode}</dd>
                </div>
              )}
            </dl>
          </div>

          {!placedOrder.awbCode && (
            <p className="mt-4 text-center text-xs text-gray-500">
              You’ll get a tracking link by email as soon as your order ships.
            </p>
          )}

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            {trackingUrl && (
              <a
                href={trackingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-gray-900 text-sm font-semibold text-white hover:bg-black"
              >
                <Icon name="truck" className="h-4 w-4" />
                Track shipment
              </a>
            )}
            <button
              type="button"
              onClick={handleViewOrders}
              className="h-12 flex-1 cursor-pointer rounded-xl bg-primary text-sm font-semibold text-white hover:bg-[#5E0018]"
            >
              View my orders
            </button>
            <button
              type="button"
              onClick={handleContinueShopping}
              className="h-12 flex-1 cursor-pointer rounded-xl border border-gray-300 text-sm font-semibold text-gray-900 hover:bg-gray-50"
            >
              Continue shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Empty bag
  // ---------------------------------------------------------------------------
  if (cartItems.length === 0) {
    return (
      <>
        {seo}
        <EmptyBag onShop={handleContinueShopping} />
      </>
    );
  }

  // ---------------------------------------------------------------------------
  // Summary (shared by both steps)
  // ---------------------------------------------------------------------------
  const summary = (
    <div className="rounded-2xl bg-neutral-50 p-5 sm:p-6">
      <h2 className="text-base font-semibold text-gray-900">Order summary</h2>

      {step === 'details' && (
        <ul className="mt-4 space-y-3 border-b border-gray-200 pb-4">
          {cartItems.map((item) => (
            <li key={item.id} className="flex items-center gap-3">
              <div className="relative">
                <img src={item.img} alt="" className="h-14 w-14 rounded-xl bg-white object-contain" />
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gray-900 px-1 text-[10px] font-semibold text-white">
                  {item.quantity}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-gray-900">{item.name}</p>
                <p className="text-xs text-gray-500">{item.size}</p>
              </div>
              <p className="text-sm text-gray-900">{formatINR(item.price * item.quantity)}</p>
            </li>
          ))}
        </ul>
      )}

      {/* Coupon */}
      {couponsEnabled && (
        <div className="mt-4 border-b border-gray-200 pb-4">
          {appliedCoupon ? (
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-sm">
                <Icon name="tag" className="h-4 w-4 text-emerald-700" />
                <span className="font-mono font-semibold text-emerald-800">{appliedCoupon.code}</span>
                <span className="text-emerald-700">−{formatINR(appliedCoupon.discount)}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAppliedCoupon(null);
                  setCouponError('');
                }}
                className="cursor-pointer text-xs font-medium text-gray-600 underline-offset-2 hover:underline"
              >
                Remove
              </button>
            </div>
          ) : (
            <>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleApplyCoupon();
                }}
              >
                <label htmlFor="coupon" className="sr-only">Coupon code</label>
                <input
                  id="coupon"
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="Coupon code"
                  autoComplete="off"
                  className="h-11 min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-3.5 text-sm uppercase placeholder:normal-case placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900"
                />
                <button
                  type="submit"
                  disabled={isValidatingCoupon || !couponCode.trim()}
                  className="h-11 cursor-pointer rounded-xl border border-gray-900 px-4 text-sm font-semibold text-gray-900 hover:bg-gray-900 hover:text-white disabled:cursor-not-allowed disabled:border-gray-300 disabled:text-gray-400 disabled:hover:bg-transparent"
                >
                  {isValidatingCoupon ? 'Checking…' : 'Apply'}
                </button>
              </form>
              {couponError && <p className="mt-2 text-xs text-red-600">{couponError}</p>}
              {availableCoupons.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {availableCoupons.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => handleApplyCoupon(c.code)}
                      className="cursor-pointer rounded-lg border border-dashed border-gray-400 bg-white px-2.5 py-1 text-left text-[11px] text-gray-700 hover:border-gray-900"
                    >
                      <span className="font-mono font-semibold text-gray-900">{c.code}</span> · {c.label}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SoleCoins Wallet Redemption */}
      {availableCoins > 0 && (
        <div className="mt-4 border-b border-gray-200 pb-4">
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <input
                type="checkbox"
                checked={useSoleCoins}
                onChange={(e) => setUseSoleCoins(e.target.checked)}
                disabled={maxRedeemableCoins === 0}
                className="h-4 w-4 rounded accent-primary cursor-pointer"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                  <Icon name="loyalty" className="h-3.5 w-3.5 text-amber-700" />
                  Use SoleCoins ({availableCoins.toLocaleString('en-IN')} available)
                </p>
                <p className="text-[11px] text-gray-600">
                  {useSoleCoins
                    ? `Redeeming ${coinsRedeemed.toLocaleString('en-IN')} coins (−${formatINR(coinsDiscount)})`
                    : `Save up to ${formatINR(maxRedeemableCoins)} on this order (1 coin = ₹1)`}
                </p>
              </div>
            </div>
          </label>
        </div>
      )}

      <dl className="mt-4 space-y-2.5 text-sm">
        <div className="flex justify-between">
          <dt className="text-gray-600">Subtotal ({totalItemsCount} {totalItemsCount === 1 ? 'item' : 'items'})</dt>
          <dd className="text-gray-900">{formatINR(totalMrp)}</dd>
        </div>
        {totalSavings > 0 && (
          <div className="flex justify-between">
            <dt className="text-gray-600">Discount</dt>
            <dd className="text-emerald-700">−{formatINR(totalSavings)}</dd>
          </div>
        )}
        {appliedCoupon && (
          <div className="flex justify-between">
            <dt className="text-gray-600">Coupon ({appliedCoupon.code})</dt>
            <dd className="text-emerald-700">−{formatINR(couponDiscount)}</dd>
          </div>
        )}
        {coinsDiscount > 0 && (
          <div className="flex justify-between">
            <dt className="text-gray-600">SoleCoins ({coinsRedeemed.toLocaleString('en-IN')})</dt>
            <dd className="text-emerald-700">−{formatINR(coinsDiscount)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="text-gray-600">
            Delivery
            {deliveryBreakdown.codSurcharge > 0 && (
              <span className="ml-1 text-[11px] text-gray-400">(incl. COD fee)</span>
            )}
          </dt>
          <dd className={`font-medium ${shippingFee === 0 ? 'text-emerald-700' : 'text-gray-900'}`}>
            {shippingFee === 0 ? 'Free' : formatINR(shippingFee)}
          </dd>
        </div>
        {deliveryBreakdown.amountForFreeDelivery > 0 && (
          <p className="text-[11px] text-primary font-medium">
            Add {formatINR(deliveryBreakdown.amountForFreeDelivery)} more for free delivery
          </p>
        )}
        <div className="flex items-baseline justify-between border-t border-gray-200 pt-3">
          <dt className="font-semibold text-gray-900">Total</dt>
          <dd className="text-xl font-bold text-gray-900">{formatINR(finalTotal)}</dd>
        </div>
      </dl>

      {totalSaved > 0 && (
        <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-center text-xs font-medium text-emerald-800">
          You’re saving {formatINR(totalSaved)} on this order
        </p>
      )}
      {estimatedEarnCoins > 0 && (
        <p className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-amber-50/80 px-3 py-2 text-center text-xs font-medium text-amber-900">
          <Icon name="loyalty" className="h-3.5 w-3.5 text-amber-700 shrink-0" />
          <span>
            Earn <strong>+{estimatedEarnCoins.toLocaleString('en-IN')} SoleCoins</strong>{' '}
            {paymentOption === 'online' ? 'instantly on payment' : 'when delivered'}
          </span>
        </p>
      )}

      {/* Desktop CTA (mobile uses the sticky bar) */}
      <div className="hidden lg:block">
        {step === 'bag' ? (
          <button
            type="button"
            onClick={() => goToStep('details')}
            className="mt-5 h-12 w-full cursor-pointer rounded-xl bg-primary text-sm font-semibold text-white transition-colors hover:bg-[#5E0018]"
          >
            Checkout
          </button>
        ) : (
          <button
            type="button"
            onClick={handlePlaceOrder}
            disabled={isPlacingOrder}
            className="mt-5 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-white transition-colors hover:bg-[#5E0018] disabled:opacity-70"
          >
            {isPlacingOrder && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
            {isPlacingOrder
              ? paymentOption === 'online'
                ? 'Opening Cashfree…'
                : 'Placing order…'
              : paymentOption === 'online'
              ? `Pay securely · ${formatINR(finalTotal)}`
              : `Place order · ${formatINR(finalTotal)}`}
          </button>
        )}
      </div>

      <ul className="mt-5 space-y-2 text-xs text-gray-600">
        <li className="flex items-center gap-2">
          <Icon name="truck" className="h-4 w-4 text-gray-500" />
          {formatDeliveryHeadline(deliverySettings)}
        </li>
        <li className="flex items-center gap-2">
          <Icon name="refresh" className="h-4 w-4 text-gray-500" />
          Free size exchange within 36 hours of delivery
        </li>
        <li className="flex items-center gap-2">
          <Icon name="card" className="h-4 w-4 text-gray-500" />
          UPI, cards, net banking &amp; cash on delivery
        </li>
      </ul>
    </div>
  );

  // ---------------------------------------------------------------------------
  // Bag + Details steps
  // ---------------------------------------------------------------------------
  return (
    <div className="bg-white pb-44 lg:pb-16">
      {seo}

      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          {step === 'bag' ? (
            <button
              type="button"
              onClick={handleContinueShopping}
              className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
            >
              <Icon name="arrow_left" className="h-4 w-4" />
              Continue shopping
            </button>
          ) : (
            <button
              type="button"
              onClick={() => goToStep('bag')}
              className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
            >
              <Icon name="arrow_left" className="h-4 w-4" />
              Back to bag
            </button>
          )}
          <StepIndicator step={step} />
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
          {step === 'bag' ? (
            <>
              Your bag <span className="font-normal text-gray-400">({totalItemsCount})</span>
            </>
          ) : (
            'Delivery details'
          )}
        </h1>

        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px] lg:gap-12">
          {/* ---------------- Left column ---------------- */}
          <div>
            {step === 'bag' ? (
              <ul className="divide-y divide-gray-100">
                {cartItems.map((item) => (
                  <CartLine
                    key={item.id}
                    item={item}
                    product={findProduct(item)}
                    onQuantity={(delta) => updateQuantity(item.id, delta)}
                    onSize={(size) => updateSize(item.id, size)}
                    onRemove={() => removeFromCart(item.id)}
                  />
                ))}
              </ul>
            ) : (
              <div className="space-y-8">
                {/* Sign-in shortcut */}
                {!currentUser ? (
                  <div className="flex flex-col gap-3 rounded-2xl border border-gray-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-900">Have an account?</p>
                      <p className="text-xs text-gray-500">Sign in to fill in your saved address and track this order.</p>
                      {authError && <p className="mt-1 text-xs text-red-600">{authError}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={isSigningIn}
                      className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-gray-300 px-4 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:opacity-60"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                      </svg>
                      {isSigningIn ? 'Connecting…' : 'Sign in with Google'}
                    </button>
                  </div>
                ) : (
                  <p className="flex items-center gap-2 text-sm text-gray-600">
                    <Icon name="check" className="h-4 w-4 text-emerald-600" />
                    Signed in as <span className="font-medium text-gray-900">{currentUser.displayName || currentUser.email || currentUser.phoneNumber}</span>
                  </p>
                )}

                <form
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    handlePlaceOrder();
                  }}
                  className="space-y-8"
                >
                  <fieldset>
                    <legend className="mb-4 text-base font-semibold text-gray-900">Contact</legend>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Full name" name="fullName" autoComplete="name" value={addressForm.fullName} error={addressErrors.fullName} onChange={updateField} className="sm:col-span-2" />
                      <Field label="Mobile number" name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} prefix="+91" value={addressForm.phone} error={addressErrors.phone} onChange={updateField} />
                      <Field label="Email" name="email" type="email" inputMode="email" autoComplete="email" value={addressForm.email} error={addressErrors.email} onChange={updateField} />
                    </div>
                  </fieldset>

                  <fieldset>
                    <legend className="mb-4 text-base font-semibold text-gray-900">Delivery address</legend>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="House no., building, street, area" name="street" autoComplete="street-address" value={addressForm.street} error={addressErrors.street} onChange={updateField} className="sm:col-span-2" />
                      <div>
                        <Field label="PIN code" name="pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={addressForm.pincode} error={addressErrors.pincode} onChange={updateField} />
                        {checkingPincode && (
                          <p className="mt-1 text-[11px] text-gray-500">Verifying PIN code serviceability…</p>
                        )}
                        {!checkingPincode && pincodeResult?.valid && pincodeResult.serviceable && !addressErrors.pincode && (
                          <p className="mt-1 text-[11px] font-medium text-emerald-700">
                            ✓ Delivers{pincodeResult.city ? ` to ${pincodeResult.city}` : ''} (~{pincodeResult.etaDays || 4} days
                            {pincodeResult.codAvailable ? ' · COD available' : ' · Prepaid only'})
                          </p>
                        )}
                      </div>
                      <Field label="City" name="city" autoComplete="address-level2" value={addressForm.city} error={addressErrors.city} onChange={updateField} />
                      <div className="sm:col-span-2">
                        <label htmlFor="checkout-state" className="mb-1.5 block text-xs font-medium text-gray-700">State</label>
                        <select
                          id="checkout-state"
                          autoComplete="address-level1"
                          value={addressForm.state}
                          aria-invalid={Boolean(addressErrors.state)}
                          onChange={(e) => updateField('state', e.target.value)}
                          className={`h-11 w-full cursor-pointer rounded-xl border bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900 ${
                            addressErrors.state ? 'border-red-400' : 'border-gray-300'
                          }`}
                        >
                          <option value="">Select state</option>
                          {!INDIAN_STATES.includes(addressForm.state) && addressForm.state && (
                            <option value={addressForm.state}>{addressForm.state}</option>
                          )}
                          {INDIAN_STATES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                        {addressErrors.state && <p className="mt-1 text-xs text-red-600">{addressErrors.state}</p>}
                      </div>
                    </div>
                  </fieldset>

                  <fieldset>
                    <legend className="mb-4 text-base font-semibold text-gray-900">Payment</legend>
                    <div className="space-y-3">
                      <label
                        className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 transition-colors ${
                          paymentOption === 'online'
                            ? 'border-gray-900 bg-neutral-50/60'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="payment"
                          checked={paymentOption === 'online'}
                          onChange={() => {
                            setPaymentOption('online');
                            setOrderError('');
                          }}
                          className="mt-0.5 h-4 w-4 accent-gray-900"
                        />
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-gray-900">
                              Pay Online (UPI, Cards, NetBanking)
                            </span>
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                              Cashfree Secure
                            </span>
                          </div>
                          <span className="mt-1 block text-xs text-gray-600">
                            Pay {formatINR(finalTotal)} instantly via GPay, PhonePe, Paytm, Visa, Mastercard, RuPay, or NetBanking.
                          </span>
                          {!cashfreeReady && (
                            <span className="mt-1.5 block text-[11px] text-amber-700">
                              Add <code className="font-mono">VITE_CASHFREE_APP_ID</code> &amp;{' '}
                              <code className="font-mono">VITE_CASHFREE_SECRET_KEY</code> in{' '}
                              <code className="font-mono">.env</code> to enable live gateway checkout.
                            </span>
                          )}
                        </div>
                      </label>

                      <label
                        className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 transition-colors ${
                          paymentOption === 'cod'
                            ? 'border-gray-900 bg-neutral-50/60'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="payment"
                          checked={paymentOption === 'cod'}
                          onChange={() => {
                            setPaymentOption('cod');
                            setOrderError('');
                          }}
                          className="mt-0.5 h-4 w-4 accent-gray-900"
                        />
                        <span>
                          <span className="block text-sm font-semibold text-gray-900">Cash on delivery</span>
                          <span className="mt-0.5 block text-xs text-gray-600">
                            Pay {formatINR(finalTotal)} in cash or by UPI to the delivery partner when your order arrives.
                          </span>
                        </span>
                      </label>
                    </div>
                  </fieldset>

                  {(stockError || orderError) && (
                    <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                      {stockError || orderError}
                    </p>
                  )}
                  {/* Lets Enter submit the form */}
                  <button type="submit" className="sr-only" tabIndex={-1}>Place order</button>
                </form>
              </div>
            )}
          </div>

          {/* ---------------- Right column ---------------- */}
          <aside className="lg:sticky lg:top-24 lg:self-start">{summary}</aside>
        </div>
      </div>

      {/* Mobile sticky checkout bar (sits above the bottom nav) */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur-md md:bottom-0 lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-4">
          <div className="shrink-0">
            <p className="text-[11px] text-gray-500">Total</p>
            <p className="text-lg font-bold leading-tight text-gray-900">{formatINR(finalTotal)}</p>
          </div>
          {step === 'bag' ? (
            <button
              type="button"
              onClick={() => goToStep('details')}
              className="h-12 flex-1 cursor-pointer rounded-xl bg-primary text-sm font-semibold text-white"
            >
              Checkout
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePlaceOrder}
              disabled={isPlacingOrder}
              className="flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-white disabled:opacity-70"
            >
              {isPlacingOrder && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
              {isPlacingOrder
                ? paymentOption === 'online'
                  ? 'Opening Cashfree…'
                  : 'Placing order…'
                : paymentOption === 'online'
                ? 'Pay securely'
                : 'Place order'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
