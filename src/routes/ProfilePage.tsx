import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/ui/Icon';
import type { IconName } from '../components/ui/Icon';
import { SeoHead } from '../components/SeoHead';
import { SUPPORT_EMAIL } from '../constants/site';
import { useCart } from '../context/CartContext';
import { useOrders } from '../context/OrderContext';
import { useAuth } from '../context/AuthContext';
import { useWishlist, type WishlistItem } from '../context/WishlistContext';
import { useSizeGuide } from '../context/SizeGuideContext';
import {
  createReturnExchangeInSupabase,
  getCustomerRewardsFromSupabase,
  getSoleCoinRateFromSupabase,
  isSupabaseConfigured,
} from '../lib/supabase';
import { OrderTrackingModal } from '../components/OrderTrackingModal';
import { SizeGuidePanel } from '../components/SizeGuidePanel';
import {
  recommendSizeFromFootLength,
  type SizeGuideCategoryId,
  type SizeGuideCategoryMeta,
  type SizeGuideRow,
} from '../constants/sizeGuide';
import type { Order, OrderStatus } from '../types/order';
import {
  calculateEligibleEarnCoins,
  formatSoleCoinPercent,
  readLocalSoleCoinRatePercent,
  SOLECOIN_RATE_EVENT,
  type CustomerRewardsSummary,
} from '../types/rewards';

interface ProfilePageProps {
  onBackToHome?: () => void;
  onNavigateToCart?: () => void;
}

const TAB_IDS = ['orders', 'wishlist', 'addresses', 'sizes', 'wallet', 'settings'] as const;
type TabType = (typeof TAB_IDS)[number];
const isTabType = (value: string | null): value is TabType =>
  value !== null && (TAB_IDS as readonly string[]).includes(value);

interface SavedAddress {
  id: string;
  tag: 'Home' | 'Work' | 'Other';
  fullName: string;
  phone: string;
  email: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

interface FitProfile {
  size: string;
  footWidth: string;
  footLengthCm: string;
}

interface NotificationSettings {
  whatsapp: boolean;
  sms: boolean;
  email: boolean;
  dropAlerts: boolean;
}

interface ProfileSettings {
  fullName: string;
  phone: string;
  email: string;
}

interface ExchangeRequest {
  id: string;
  orderNumber: string;
  productName: string;
  oldSize: string;
  requestedSize: string;
  reason: string;
  createdAt: string;
  status: string;
}

const SAVED_ADDRESSES_KEY = 'craftyoursole_saved_addresses';
// Single-address key read by CartPage to prefill checkout.
const LEGACY_ADDRESS_KEY = 'craftyoursole_saved_address';
const SAVED_SIZES_KEY = 'craftyoursole_user_sizes';
const SAVED_PROFILE_KEY = 'craftyoursole_user_profile';
const SAVED_NOTIF_KEY = 'craftyoursole_notifications';
const SAVED_EXCHANGES_KEY = 'craftyoursole_exchange_requests';

const AVAILABLE_SIZES = [
  'UK 3', 'UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11', 'UK 12',
];
const WIDTH_OPTIONS = ['Standard Indian Wide', 'Slim Fit', 'Extra Broad / High Arch'];

const MIN_FOOT_LENGTH_CM = 7;
const MAX_FOOT_LENGTH_CM = 33.5;

const DEFAULT_FIT_PROFILE: FitProfile = {
  size: 'UK 8',
  footWidth: 'Standard Indian Wide',
  footLengthCm: '25.8',
};

const DEFAULT_NOTIFICATIONS: NotificationSettings = {
  whatsapp: true,
  sms: true,
  email: false,
  dropAlerts: true,
};

const EXCHANGE_REASONS = [
  'Size runs too tight / narrow',
  'Size runs too loose / long',
  'Arch comfort or width preference',
  'Quality check or minor stitch defect',
];


const ORDER_STEP: Record<OrderStatus, number> = {
  PENDING: 1,
  PACKING: 2,
  SHIPPED: 3,
  DELIVERED: 4,
  CANCELLED: 0,
};

const STATUS_BADGE_CLASS: Record<OrderStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-700 border border-amber-200',
  PACKING: 'bg-amber-50 text-amber-700 border border-amber-200',
  SHIPPED: 'bg-blue-50 text-blue-700 border border-blue-200',
  DELIVERED: 'bg-green-50 text-green-700 border border-green-200',
  CANCELLED: 'bg-red-50 text-red-700 border border-red-200',
};

const ORDER_STEPS = [
  { label: 'Placed', step: 1 },
  { label: 'Artisan QC', step: 2 },
  { label: 'In Transit', step: 3 },
  { label: 'Delivered', step: 4 },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Reads a JSON object from localStorage, filling any missing keys from `fallback`. */
function readStoredObject<T extends object>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ...fallback, ...(parsed as Partial<T>) };
    }
  } catch {
    // corrupt or unavailable storage
  }
  return fallback;
}

function readStoredArray<T>(key: string): T[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

/** localStorage writes throw in private mode / when quota is full; never let that crash a handler. */
function writeStored(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function removeStored(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

const last10Digits = (value?: string | null) => (value ?? '').replace(/\D/g, '').slice(-10);

const formatPhone = (value?: string | null) => {
  const digits = last10Digits(value);
  return digits ? `+91 ${digits}` : '—';
};

const isValidIndianMobile = (value: string) => /^[6-9]\d{9}$/.test(value);
const isValidPincode = (value: string) => /^[1-9]\d{5}$/.test(value);

const formatINR = (value: number) => `₹${value.toLocaleString('en-IN')}`;

const formatDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN');
};

/** Guarantees exactly one default address (the first flagged one, else the first entry). */
function normalizeDefaultAddress(list: SavedAddress[]): SavedAddress[] {
  if (list.length === 0) return list;
  const defaultIndex = Math.max(0, list.findIndex((a) => a.isDefault));
  return list.map((a, i) => (a.isDefault === (i === defaultIndex) ? a : { ...a, isDefault: i === defaultIndex }));
}

function persistAddresses(list: SavedAddress[]) {
  writeStored(SAVED_ADDRESSES_KEY, list);
  // Keep CartPage's single-address prefill in sync, in the shape it expects.
  const defaultAddr = list.find((a) => a.isDefault) || list[0];
  if (defaultAddr) {
    const { fullName, phone, email, street, city, state, pincode } = defaultAddr;
    writeStored(LEGACY_ADDRESS_KEY, { fullName, phone, email, street, city, state, pincode });
  } else {
    removeStored(LEGACY_ADDRESS_KEY);
  }
}

function loadInitialAddresses(): SavedAddress[] {
  const stored = readStoredArray<SavedAddress>(SAVED_ADDRESSES_KEY);
  if (stored.length > 0) return normalizeDefaultAddress(stored);

  // Migrate the legacy single address (also written by CartPage at checkout).
  const legacy = readStoredObject<Partial<SavedAddress>>(LEGACY_ADDRESS_KEY, {});
  if (legacy.fullName) {
    return [
      {
        id: 'addr-1',
        tag: 'Home',
        fullName: legacy.fullName,
        phone: legacy.phone ?? '',
        email: legacy.email ?? '',
        street: legacy.street ?? '',
        city: legacy.city ?? '',
        state: legacy.state ?? '',
        pincode: legacy.pincode ?? '',
        isDefault: true,
      },
    ];
  }
  return [];
}

/** Suggest the next size up (or down at the top of the range) for an exchange. */
function suggestExchangeSize(currentSize: string, fallback: string): string {
  const index = AVAILABLE_SIZES.indexOf(currentSize);
  if (index === -1) return fallback;
  return AVAILABLE_SIZES[index + 1] ?? AVAILABLE_SIZES[index - 1] ?? fallback;
}

function suggestSizeFromLength(
  lengthCm: number,
  category: SizeGuideCategoryId = 'men',
  rowsByCategory?: Record<string, SizeGuideRow[]>,
  categories?: SizeGuideCategoryMeta[],
): { size: string; targetCm: number; bufferCm: number } | null {
  const rec = recommendSizeFromFootLength(lengthCm, category, undefined, rowsByCategory, categories);
  if (!rec) return null;
  return {
    size: rec.recommendedRow.sizeLabel.replace(/\s*\(.*?\)\s*/g, '').trim(),
    targetCm: rec.targetLengthCm,
    bufferCm: rec.bufferCm,
  };
}

function getAuthErrorMessage(err: unknown): string | null {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
  if (code === 'auth/popup-blocked') return 'Your browser blocked the sign-in popup. Allow popups and try again.';
  if (code === 'auth/network-request-failed') return 'Network error. Check your connection and try again.';
  return 'Sign-in failed. Please try again.';
}

/** A value that clears itself after `durationMs`; re-flashing restarts the timer. */
function useFlash<T>(durationMs: number) {
  const [value, setValue] = useState<T | null>(null);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const flash = useCallback(
    (next: T) => {
      window.clearTimeout(timerRef.current);
      setValue(next);
      timerRef.current = window.setTimeout(() => setValue(null), durationMs);
    },
    [durationMs]
  );

  const clear = useCallback(() => {
    window.clearTimeout(timerRef.current);
    setValue(null);
  }, []);

  return [value, flash, clear] as const;
}

/** Escape-to-close and background scroll lock for a modal dialog. */
function useDialog(isOpen: boolean, onClose: () => void) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);
}

export function ProfilePage({ onBackToHome, onNavigateToCart }: ProfilePageProps = {}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const handleHome = onBackToHome || (() => navigate('/'));
  const handleCart = onNavigateToCart || (() => navigate('/cart'));

  const tabParam = searchParams.get('tab');
  const activeTab: TabType = isTabType(tabParam) ? tabParam : 'orders';

  const setActiveTab = (tab: TabType) => {
    // Preserve any other query params (utm, etc.) instead of wiping them.
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', tab);
      return next;
    });
  };

  const [savedFeedback, flashSavedFeedback] = useFlash<true>(2500);
  const [bagFeedback, flashBagFeedback] = useFlash<string>(3000);
  const [fitSavedToast, flashFitSaved] = useFlash<true>(2000);
  const [exchangeToast, flashExchangeToast, clearExchangeToast] = useFlash<string>(6000);

  const { addToCart } = useCart();
  const { orders, syncCustomerOrders } = useOrders();
  const { currentUser, loading: authLoading, signInWithGoogle, logOut } = useAuth();
  const { wishlist, removeFromWishlist } = useWishlist();

  // Sync customer's past orders across devices from Supabase
  useEffect(() => {
    if (currentUser?.email || currentUser?.phoneNumber) {
      syncCustomerOrders({ email: currentUser.email, phone: currentUser.phoneNumber });
    }
  }, [currentUser?.email, currentUser?.phoneNumber, syncCustomerOrders]);

  // The order store is device-wide: on a shared browser it can hold other
  // people's orders. Only show the ones that belong to this shopper.
  const myOrders = useMemo(() => {
    const email = currentUser?.email?.trim().toLowerCase();
    const phone = last10Digits(currentUser?.phoneNumber);
    const visible = orders.filter((o) => {
      if (!currentUser) return true; // guest: orders placed on this device
      return (
        (!!email && o.customerEmail?.trim().toLowerCase() === email) ||
        (!!phone && last10Digits(o.customerPhone) === phone)
      );
    });
    const time = (o: Order) => Date.parse(o.createdAt) || 0;
    return [...visible].sort((a, b) => time(b) - time(a));
  }, [orders, currentUser]);

  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Modal states for interactive orders
  const [trackingOrder, setTrackingOrder] = useState<Order | null>(null);
  const [exchangeOrder, setExchangeOrder] = useState<Order | null>(null);
  const [exchangeItemIndex, setExchangeItemIndex] = useState(0);
  const [exchangeSize, setExchangeSize] = useState(DEFAULT_FIT_PROFILE.size);
  const [exchangeReason, setExchangeReason] = useState(EXCHANGE_REASONS[0]);
  const [exchangeError, setExchangeError] = useState<string | null>(null);
  const [isSubmittingExchange, setIsSubmittingExchange] = useState(false);
  const [exchangeRequests, setExchangeRequests] = useState<ExchangeRequest[]>(() =>
    readStoredArray<ExchangeRequest>(SAVED_EXCHANGES_KEY)
  );

  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  // Address State: Multi-address support
  const [addresses, setAddresses] = useState<SavedAddress[]>(loadInitialAddresses);
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [pendingDeleteAddressId, setPendingDeleteAddressId] = useState<string | null>(null);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [addressForm, setAddressForm] = useState<Omit<SavedAddress, 'id'>>({
    tag: 'Home',
    fullName: '',
    phone: '',
    email: '',
    street: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '',
    isDefault: true,
  });

  // Fit Profile State
  const [fitProfile, setFitProfile] = useState<FitProfile>(() =>
    readStoredObject(SAVED_SIZES_KEY, DEFAULT_FIT_PROFILE)
  );
  const [footLengthDraft, setFootLengthDraft] = useState(fitProfile.footLengthCm);
  const [footLengthError, setFootLengthError] = useState<string | null>(null);

  // Notification Preferences State
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(() =>
    readStoredObject(SAVED_NOTIF_KEY, DEFAULT_NOTIFICATIONS)
  );

  // Settings form state
  const [settingsForm, setSettingsForm] = useState<ProfileSettings>(() =>
    readStoredObject<ProfileSettings>(SAVED_PROFILE_KEY, { fullName: '', phone: '', email: '' })
  );
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Auth resolves asynchronously, so `currentUser` is usually null on first render.
  // Fill blank profile fields once it arrives without overwriting anything the user saved.
  // (Adjusting state during render, once per signed-in user, rather than in an effect.)
  const [prefilledForUid, setPrefilledForUid] = useState<string | null>(null);
  if (currentUser && prefilledForUid !== currentUser.uid) {
    setPrefilledForUid(currentUser.uid);
    setSettingsForm((prev) => ({
      fullName: prev.fullName || currentUser.displayName || '',
      email: prev.email || currentUser.email || '',
      phone: prev.phone || last10Digits(currentUser.phoneNumber),
    }));
  }

  const [rewards, setRewards] = useState<CustomerRewardsSummary>({
    balance: 0,
    pendingCoins: 0,
    lifetimeEarned: 0,
    lifetimeRedeemed: 0,
    transactions: [],
    tableReady: false,
  });
  const [rewardsLoading, setRewardsLoading] = useState(false);

  const rewardEmail = currentUser?.email || settingsForm.email || myOrders[0]?.customerEmail || null;
  const rewardPhone =
    currentUser?.phoneNumber || settingsForm.phone || myOrders[0]?.customerPhone || null;

  useEffect(() => {
    if (!isSupabaseConfigured || (!rewardEmail && !rewardPhone)) return;
    let mounted = true;
    Promise.resolve().then(() => {
      if (mounted) setRewardsLoading(true);
    });
    getCustomerRewardsFromSupabase({ email: rewardEmail, phone: rewardPhone })
      .then((res) => {
        if (mounted) setRewards(res);
      })
      .finally(() => {
        if (mounted) setRewardsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [rewardEmail, rewardPhone, myOrders.length]);

  const totalSoleCoins = rewards.balance;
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

  const handleGoogleSignIn = async () => {
    try {
      setIsSigningIn(true);
      setAuthError(null);
      await signInWithGoogle();
    } catch (err: unknown) {
      setAuthError(getAuthErrorMessage(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      setAuthError(null);
      await logOut();
    } catch {
      setAuthError('Sign out failed. Please try again.');
    }
  };

  const handleMoveToBag = (item: WishlistItem) => {
    const itemSize = item.size || fitProfile.size;
    const productId = String(item.id);

    addToCart({
      id: `${productId}-${itemSize}`,
      productId,
      name: item.name,
      category: item.category,
      price: item.price,
      // Don't invent an MRP: without one, show no discount rather than a fake ₹1000 off.
      originalPrice: item.originalPrice ?? item.price,
      size: itemSize,
      img: item.img,
    });

    removeFromWishlist(item.id);
    flashBagFeedback(`✓ ${item.name} (${itemSize}) moved to your Shopping Bag!`);
  };

  // Address CRUD
  const closeAddressModal = useCallback(() => setIsAddressModalOpen(false), []);

  const handleOpenAddAddress = () => {
    setEditingAddressId(null);
    setAddressError(null);
    setAddressForm({
      tag: 'Home',
      fullName: settingsForm.fullName || currentUser?.displayName || '',
      phone: last10Digits(settingsForm.phone || currentUser?.phoneNumber),
      email: settingsForm.email || currentUser?.email || '',
      street: '',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '',
      isDefault: addresses.length === 0,
    });
    setIsAddressModalOpen(true);
  };

  const handleOpenEditAddress = (addr: SavedAddress) => {
    const { id, ...rest } = addr;
    setEditingAddressId(id);
    setAddressError(null);
    setAddressForm(rest);
    setIsAddressModalOpen(true);
  };

  const handleSaveAddress = (e: React.FormEvent) => {
    e.preventDefault();
    const form = {
      ...addressForm,
      fullName: addressForm.fullName.trim(),
      street: addressForm.street.trim(),
      city: addressForm.city.trim(),
      state: addressForm.state.trim(),
      email: addressForm.email.trim(),
    };

    if (!form.fullName || !form.street || !form.city || !form.state) {
      setAddressError('Please fill in all required fields.');
      return;
    }
    if (!isValidIndianMobile(form.phone)) {
      setAddressError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!isValidPincode(form.pincode)) {
      setAddressError('Enter a valid 6-digit PIN code.');
      return;
    }

    let updatedList: SavedAddress[];
    if (editingAddressId) {
      updatedList = addresses.map((addr) => {
        if (addr.id === editingAddressId) return { ...form, id: editingAddressId };
        return form.isDefault ? { ...addr, isDefault: false } : addr;
      });
    } else {
      const newAddress: SavedAddress = { ...form, id: `addr-${Date.now()}` };
      updatedList = form.isDefault
        ? [newAddress, ...addresses.map((a) => ({ ...a, isDefault: false }))]
        : [...addresses, newAddress];
    }

    // Unticking "default" on the only default address must not leave none.
    updatedList = normalizeDefaultAddress(updatedList);
    setAddresses(updatedList);
    persistAddresses(updatedList);
    setIsAddressModalOpen(false);
  };

  const handleDeleteAddress = (id: string) => {
    const updated = normalizeDefaultAddress(addresses.filter((a) => a.id !== id));
    setAddresses(updated);
    persistAddresses(updated);
    setPendingDeleteAddressId(null);
  };

  const handleSetDefaultAddress = (id: string) => {
    const updated = addresses.map((a) => ({ ...a, isDefault: a.id === id }));
    setAddresses(updated);
    persistAddresses(updated);
  };

  const handleUpdateFitProfile = (updates: Partial<FitProfile>) => {
    const next = { ...fitProfile, ...updates };
    setFitProfile(next);
    writeStored(SAVED_SIZES_KEY, next);
    flashFitSaved(true);
  };

  // Saved on blur, not per keystroke, so the toast doesn't fire on every character.
  const handleCommitFootLength = () => {
    const trimmed = footLengthDraft.trim();
    if (trimmed === fitProfile.footLengthCm) return;
    const value = Number(trimmed);
    if (!trimmed || !Number.isFinite(value) || value < MIN_FOOT_LENGTH_CM || value > MAX_FOOT_LENGTH_CM) {
      setFootLengthError(`Enter a length between ${MIN_FOOT_LENGTH_CM} and ${MAX_FOOT_LENGTH_CM} cm.`);
      return;
    }
    setFootLengthError(null);
    const normalized = String(Math.round(value * 10) / 10);
    setFootLengthDraft(normalized);
    handleUpdateFitProfile({ footLengthCm: normalized });
  };

  const { categories: sizeGuideCategories, rowsByCategory: sizeGuideRows } = useSizeGuide();
  const [fitCategory, setFitCategory] = useState<SizeGuideCategoryId>('men');
  const activeFitCategory = sizeGuideCategories.some((c) => c.id === fitCategory)
    ? fitCategory
    : (sizeGuideCategories[0]?.id ?? 'men');
  const fitSuggestion = suggestSizeFromLength(
    Number(fitProfile.footLengthCm),
    activeFitCategory,
    sizeGuideRows,
    sizeGuideCategories,
  );
  const suggestedSize = fitSuggestion?.size ?? null;

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const phone = last10Digits(settingsForm.phone);
    if (settingsForm.phone.trim() && !isValidIndianMobile(phone)) {
      setSettingsError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setSettingsError(null);
    const next = { ...settingsForm, fullName: settingsForm.fullName.trim(), phone };
    setSettingsForm(next);
    const ok = writeStored(SAVED_PROFILE_KEY, next) && writeStored(SAVED_NOTIF_KEY, notificationSettings);
    if (!ok) {
      setSettingsError("Couldn't save on this device. Check that browser storage is enabled.");
      return;
    }
    flashSavedFeedback(true);
  };

  // Size exchange
  const closeExchangeModal = useCallback(() => setExchangeOrder(null), []);
  const closeInvoiceModal = useCallback(() => setInvoiceOrder(null), []);

  useDialog(!!exchangeOrder, closeExchangeModal);
  useDialog(!!invoiceOrder, closeInvoiceModal);
  useDialog(isAddressModalOpen, closeAddressModal);

  const findExchangeRequest = (orderNumber: string, productName: string) =>
    exchangeRequests.find((r) => r.orderNumber === orderNumber && r.productName === productName);

  const handleSelectExchangeItem = (order: Order, index: number) => {
    setExchangeItemIndex(index);
    setExchangeSize(suggestExchangeSize(order.items[index]?.size ?? '', fitProfile.size));
    setExchangeError(null);
  };

  const handleOpenExchange = (order: Order) => {
    setExchangeOrder(order);
    setExchangeReason(EXCHANGE_REASONS[0]);
    const firstOpenIndex = order.items.findIndex(
      (it) => !findExchangeRequest(order.orderNumber, it.productName)
    );
    handleSelectExchangeItem(order, Math.max(0, firstOpenIndex));
  };

  const handleSubmitExchange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exchangeOrder || isSubmittingExchange) return;
    const targetItem = exchangeOrder.items[exchangeItemIndex] ?? exchangeOrder.items[0];
    if (!targetItem) return;

    if (exchangeSize === targetItem.size) {
      setExchangeError('Choose a size different from the one you received.');
      return;
    }
    if (findExchangeRequest(exchangeOrder.orderNumber, targetItem.productName)) {
      setExchangeError('An exchange has already been requested for this item.');
      return;
    }

    setIsSubmittingExchange(true);
    setExchangeError(null);

    let requestId: string | null;
    if (isSupabaseConfigured) {
      // Wait for the server so we only confirm requests that actually exist, and
      // show the same request number the support team sees.
      requestId = await createReturnExchangeInSupabase({
        orderNumber: exchangeOrder.orderNumber,
        productName: targetItem.productName,
        oldSize: targetItem.size,
        requestedSize: exchangeSize,
        reason: exchangeReason,
        customerEmail: exchangeOrder.customerEmail || currentUser?.email || undefined,
      }).catch(() => null);
    } else {
      requestId = `EX-${Math.floor(100000 + Math.random() * 900000)}`;
    }

    setIsSubmittingExchange(false);

    if (!requestId) {
      setExchangeError(`We couldn't submit your request. Please try again or email ${SUPPORT_EMAIL}.`);
      return;
    }

    const newRequest: ExchangeRequest = {
      id: requestId,
      orderNumber: exchangeOrder.orderNumber,
      productName: targetItem.productName,
      oldSize: targetItem.size,
      requestedSize: exchangeSize,
      reason: exchangeReason,
      createdAt: new Date().toISOString(),
      status: 'SCHEDULED_PICKUP',
    };
    const updatedRequests = [newRequest, ...exchangeRequests];
    setExchangeRequests(updatedRequests);
    writeStored(SAVED_EXCHANGES_KEY, updatedRequests);

    flashExchangeToast(
      `✓ Size Exchange Request #${requestId} Confirmed! A courier executive will bring ${exchangeSize} to your doorstep for free replacement.`
    );
    setExchangeOrder(null);
  };

  const tabs: { id: TabType; label: string; icon: IconName; count?: number }[] = [
    { id: 'orders', label: 'My Orders', icon: 'package', count: myOrders.length },
    { id: 'wishlist', label: 'Wishlist', icon: 'favorite', count: wishlist.length },
    { id: 'addresses', label: 'Saved Addresses', icon: 'map_pin', count: addresses.length },
    { id: 'sizes', label: 'My Shoe Sizes', icon: 'category' },
    { id: 'wallet', label: 'Wallet & Rewards', icon: 'card' },
    { id: 'settings', label: 'Account Settings', icon: 'person' },
  ];

  const exchangeItem = exchangeOrder ? exchangeOrder.items[exchangeItemIndex] ?? exchangeOrder.items[0] : null;
  const invoiceTotalLabel =
    invoiceOrder?.paymentStatus === 'PAID'
      ? 'Total Paid'
      : invoiceOrder?.paymentStatus === 'REFUNDED'
      ? 'Total (Refunded)'
      : 'Amount Payable';

  return (
    <>
    <div className={`min-h-screen bg-white pb-20 md:pb-12 ${invoiceOrder ? 'print:hidden' : ''}`}>
      <SeoHead
        title="My Account & Orders | CraftYourSole"
        description="Manage your CraftYourSole footwear orders, persistent wishlist, saved delivery addresses, and footwear size profile."
        canonicalPath="/profile"
        noindex
      />

      {/* Top Breadcrumb Navigation */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <button
            onClick={handleHome}
            className="flex items-center gap-2 text-xs md:text-sm font-semibold text-gray-700 hover:text-primary transition-colors cursor-pointer"
          >
            <Icon name="arrow_left" className="w-4 h-4" />
            <span>Back to Store</span>
          </button>
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-gray-500">
            <button onClick={handleHome} className="hover:text-primary cursor-pointer">
              Home
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-gray-900 font-semibold" aria-current="page">My Account</span>
          </nav>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8">
        {/* User Profile Header Card */}
        <div className="bg-white rounded-3xl p-6 md:p-8 border border-gray-200/80 shadow-xs mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            {authLoading ? (
              // Avoid flashing "Guest Shopper" while Firebase restores the session.
              <div className="flex items-center gap-4 md:gap-5 animate-pulse" aria-busy="true">
                <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-gray-200 shrink-0" />
                <div className="space-y-2">
                  <div className="h-6 w-48 rounded bg-gray-200" />
                  <div className="h-3 w-32 rounded bg-gray-100" />
                </div>
              </div>
            ) : (
            <div className="flex items-center gap-4 md:gap-5">
              {currentUser ? (
                currentUser.photoURL ? (
                  <img
                    src={currentUser.photoURL}
                    alt={currentUser.displayName || 'User Avatar'}
                    className="w-16 h-16 md:w-20 md:h-20 rounded-2xl object-cover shadow-md shrink-0 border-2 border-primary"
                  />
                ) : (
                  <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-gradient-to-tr from-primary to-orange-500 text-white font-bold text-2xl md:text-3xl tracking-tight flex items-center justify-center shadow-md shrink-0">
                    {currentUser.displayName?.trim()
                      ? currentUser.displayName
                          .trim()
                          .split(/\s+/)
                          .map((n) => n[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()
                      : 'CYS'}
                  </div>
                )
              ) : (
                <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-gray-100 text-gray-400 flex items-center justify-center shrink-0 border border-gray-200">
                  <Icon name="person" className="w-8 h-8" />
                </div>
              )}

              <div>
                {currentUser ? (
                  <>
                    <div className="flex items-center gap-2.5">
                      <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
                        {currentUser.displayName || 'Footwear Connoisseur'}
                      </h1>
                    </div>
                    <p className="text-xs md:text-sm text-gray-500 mt-1">
                      {currentUser.email || currentUser.phoneNumber}
                    </p>
                    <div className="flex items-center gap-3 mt-2">
                      <span className="text-[11px] text-gray-400">
                        CraftYourSole Member
                      </span>
                      <button
                        onClick={handleSignOut}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 hover:text-red-700 underline cursor-pointer"
                      >
                        <Icon name="log_out" className="w-3 h-3" />
                        Sign Out
                      </button>
                    </div>
                    {authError && (
                      <p className="text-xs text-red-600 mt-1.5 font-medium" role="alert">{authError}</p>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5">
                      <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
                        Guest Shopper
                      </h1>
                      <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 text-[10px] md:text-xs font-bold px-2.5 py-0.5 rounded-full border border-amber-300">
                        <Icon name="loyalty" className="w-3.5 h-3.5 text-amber-700" />
                        Preview Mode
                      </span>
                    </div>
                    <p className="text-xs md:text-sm text-gray-500 mt-1">
                      Sign in with Google to sync your footwear orders, addresses, and wishlist across devices.
                    </p>
                    <div className="mt-3">
                      <button
                        onClick={handleGoogleSignIn}
                        disabled={isSigningIn}
                        className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl text-xs md:text-sm font-semibold text-gray-800 bg-white hover:bg-gray-50 border border-gray-300 shadow-xs transition-all cursor-pointer hover:border-gray-400 active:scale-95 disabled:opacity-60"
                      >
                        <svg className="w-4 h-4" viewBox="0 0 24 24">
                          <path
                            fill="#4285F4"
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                          />
                        </svg>
                        <span>{isSigningIn ? 'Connecting to Google Cloud...' : 'Sign in with Google'}</span>
                      </button>
                      {authError && (
                        <p className="text-xs text-red-600 mt-1.5 font-medium" role="alert">{authError}</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
            )}

            {/* Quick Stat Tiles */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 border-t sm:border-t-0 sm:border-l border-gray-100 pt-4 sm:pt-0 sm:pl-6">
              <div className="text-center sm:text-left">
                <span className="text-[11px] text-gray-500 block uppercase font-medium">Orders</span>
                <span className="text-xl md:text-2xl font-bold tracking-tight text-gray-900">{myOrders.length}</span>
              </div>
              <div className="text-center sm:text-left">
                <span className="text-[11px] text-gray-500 block uppercase font-medium">SoleCoins</span>
                <span className="text-xl md:text-2xl font-bold tracking-tight text-primary">{totalSoleCoins.toLocaleString('en-IN')}</span>
              </div>
              <div className="text-center sm:text-left">
                <span className="text-[11px] text-gray-500 block uppercase font-medium">Fit Size</span>
                <span className="text-xl md:text-2xl font-bold tracking-tight text-gray-900">{fitProfile.size}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Global Feedback Banner */}
        {exchangeToast && (
          <div
            role="status"
            className="mb-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs font-bold flex items-center justify-between animate-fade-in shadow-xs"
          >
            <span>{exchangeToast}</span>
            <button
              onClick={clearExchangeToast}
              aria-label="Dismiss"
              className="text-emerald-700 hover:text-emerald-900 text-sm font-bold ml-3 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Layout: Sidebar Tabs + Content Area */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Tabs Sidebar */}
          <div className="lg:col-span-1">
            <div
              role="tablist"
              aria-label="Account sections"
              className="bg-white rounded-2xl border border-gray-200/80 p-2 shadow-xs flex lg:flex-col overflow-x-auto gap-1"
            >
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-xs md:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer text-left ${
                    activeTab === tab.id
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon name={tab.icon} className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </div>
                  {tab.count !== undefined && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        activeTab === tab.id
                          ? 'bg-white/20 text-white'
                          : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Help & Support Card */}
            <div className="mt-4 bg-orange-50 border border-orange-200/80 rounded-2xl p-4 text-xs">
              <h5 className="font-bold text-gray-900 mb-1">Need Footwear Assistance?</h5>
              <p className="text-gray-600 mb-3 leading-relaxed">
                Have questions regarding size exchanges or urgent festive deliveries?
              </p>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="text-primary font-bold hover:underline inline-flex items-center gap-1"
              >
                Contact Footwear Support →
              </a>
            </div>
          </div>

          {/* Tab Content Display Area */}
          <div className="lg:col-span-3">
            {/* TAB 1: ORDERS */}
            {activeTab === 'orders' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between mb-1">
                  <h2 className="text-xl md:text-2xl font-bold text-gray-900 tracking-tight">
                    Recent Footwear Orders
                  </h2>
                  <span className="text-xs text-gray-500">
                    Showing {myOrders.length} order{myOrders.length === 1 ? '' : 's'}
                  </span>
                </div>

                {myOrders.length === 0 ? (
                  <div className="bg-white rounded-2xl p-12 text-center border border-gray-200">
                    <Icon name="package" className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <h3 className="font-bold text-gray-900 text-base">No Footwear Orders Placed Yet</h3>
                    <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
                      Explore our handcrafted festive juttis, leather loafers, and daily comfort footwear to place your first order.
                    </p>
                    <button
                      onClick={handleHome}
                      className="mt-4 bg-primary text-white text-xs font-bold px-5 py-2.5 rounded-full hover:bg-[#5E0018] transition-colors cursor-pointer shadow-xs"
                    >
                      Explore Footwear
                    </button>
                  </div>
                ) : (
                  myOrders.map((ord) => {
                    const statusStep = ORDER_STEP[ord.orderStatus] ?? 1;
                    const isCancelled = ord.orderStatus === 'CANCELLED';
                    const isDelivered = ord.orderStatus === 'DELIVERED';
                    // Every item already has an exchange in flight → nothing left to request.
                    const allItemsExchanged =
                      ord.items.length > 0 &&
                      ord.items.every((it) => findExchangeRequest(ord.orderNumber, it.productName));

                    return (
                      <div
                        key={ord.id}
                        className="bg-white rounded-2xl border border-gray-200/80 p-5 md:p-6 shadow-xs hover:border-primary/40 transition-colors"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4 mb-4">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-gray-900 text-sm">Order #{ord.orderNumber}</span>
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  STATUS_BADGE_CLASS[ord.orderStatus] ?? STATUS_BADGE_CLASS.PENDING
                                }`}
                              >
                                {ord.orderStatus === 'SHIPPED' && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />
                                )}
                                {ord.orderStatus === 'DELIVERED' && (
                                  <Icon name="check" className="w-3 h-3 text-green-600" />
                                )}
                                {ord.orderStatus}
                              </span>
                            </div>
                            <span className="text-xs text-gray-500 mt-0.5 block">
                              Placed {formatDate(ord.createdAt)} • {ord.paymentMethod} • {ord.paymentStatus} ({formatINR(ord.totalAmount)})
                            </span>
                          </div>
                          {!isCancelled && (
                            <span className="text-xs font-semibold text-gray-700">
                              {isDelivered
                                ? 'Delivered'
                                : ord.estimatedDelivery
                                ? `Est. Delivery: ${ord.estimatedDelivery}`
                                : 'Standard Delivery (3-5 Days)'}
                            </span>
                          )}
                        </div>

                        {isCancelled ? (
                          <div className="mb-5 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                            <span className="font-bold">This order was cancelled.</span>
                            {ord.cancellationReason && <span> Reason: {ord.cancellationReason}</span>}
                          </div>
                        ) : (
                          <>
                            {/* Order Fulfillment Stepper Bar */}
                            <div className="mb-5 px-2 py-3 bg-gray-50/70 rounded-xl border border-gray-100">
                              <ol className="grid grid-cols-4 gap-2 text-center">
                                {ORDER_STEPS.map(({ label, step }) => (
                                  <li key={label} aria-current={statusStep === step ? 'step' : undefined}>
                                    <div
                                      className={`h-1.5 rounded-full mb-1.5 ${
                                        statusStep >= step
                                          ? step === 4
                                            ? 'bg-emerald-600'
                                            : 'bg-primary'
                                          : 'bg-gray-200'
                                      }`}
                                    />
                                    <span className="text-[10px] font-bold text-gray-700 block">{label}</span>
                                  </li>
                                ))}
                              </ol>
                            </div>

                            {/* Courier status banner */}
                            <div className="bg-orange-50/70 border border-orange-200/60 rounded-xl p-2.5 my-3 flex items-center justify-between text-xs">
                              <span className="text-gray-600 flex items-center gap-1.5 font-medium">
                                <Icon name="truck" className="w-3.5 h-3.5 text-primary" />
                                <span>{ord.courierName || 'NimbusPost Logistics'}:</span>
                              </span>
                              {ord.awbCode ? (
                                <span className="font-mono font-bold text-primary">AWB #{ord.awbCode}</span>
                              ) : (
                                <span className="text-gray-600 font-semibold bg-white px-2 py-0.5 rounded border border-gray-200 text-[11px]">
                                  AWB assigned at dispatch
                                </span>
                              )}
                            </div>
                          </>
                        )}

                        {(() => {
                          const earnedOrPending =
                            ord.coinsEarned && ord.coinsEarned > 0
                              ? ord.coinsEarned
                              : calculateEligibleEarnCoins(ord.totalAmount, ord.shippingFee);
                          const hasCoinActivity =
                            (ord.coinsDiscount ?? 0) > 0 || (!isCancelled && earnedOrPending > 0);
                          if (!hasCoinActivity) return null;
                          return (
                            <div className="flex flex-wrap items-center gap-2 mb-3 text-[11px]">
                              {!isCancelled && earnedOrPending > 0 && (
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold border ${
                                    ord.paymentStatus === 'PAID'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                  }`}
                                >
                                  <Icon name="loyalty" className="w-3 h-3" />
                                  {ord.paymentStatus === 'PAID'
                                    ? `+${earnedOrPending} SoleCoins earned`
                                    : `+${earnedOrPending} SoleCoins pending delivery`}
                                </span>
                              )}
                              {(ord.coinsDiscount ?? 0) > 0 && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold bg-gray-100 text-gray-700 border border-gray-200">
                                  Used −{ord.coinsRedeemed} SoleCoins ({formatINR(ord.coinsDiscount ?? 0)} off)
                                </span>
                              )}
                            </div>
                          );
                        })()}

                        {/* Order Items */}
                        <div className="space-y-3">
                          {ord.items.map((item, idx) => (
                            <div key={item.id || idx} className="flex gap-4 items-center">
                              <img
                                src={item.img}
                                alt={item.productName}
                                className="w-16 h-16 sm:w-20 sm:h-20 object-contain bg-neutral-100 rounded-xl border border-gray-100 shrink-0"
                              />
                              <div className="flex-1 min-w-0">
                                <h4 className="font-bold text-gray-900 text-sm md:text-base truncate">
                                  {item.productName}
                                </h4>
                                <p className="text-xs text-gray-500 mt-0.5">
                                  Size: {item.size} • Qty: {item.quantity}
                                </p>
                                <span className="font-bold text-gray-900 text-sm mt-1 block">
                                  {formatINR(item.price)}
                                </span>
                                {(() => {
                                  const request = findExchangeRequest(ord.orderNumber, item.productName);
                                  return request ? (
                                    <span className="mt-1 inline-block text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded px-2 py-0.5">
                                      Exchange #{request.id}: {request.oldSize} → {request.requestedSize}
                                    </span>
                                  ) : null;
                                })()}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-wrap items-center gap-2.5 mt-5 pt-4 border-t border-gray-100">
                          {!isCancelled && !isDelivered && (
                            <button
                              onClick={() => setTrackingOrder(ord)}
                              className="bg-primary text-white text-xs font-bold px-4 py-2 rounded-xl hover:bg-[#5E0018] transition-colors cursor-pointer shadow-xs"
                            >
                              Track Live Delivery
                            </button>
                          )}
                          {/* Exchanges only make sense once the pair has actually arrived. */}
                          {isDelivered && !allItemsExchanged && (
                            <button
                              onClick={() => handleOpenExchange(ord)}
                              className="bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold px-4 py-2 rounded-xl transition-colors cursor-pointer"
                            >
                              Request Size Exchange (36h)
                            </button>
                          )}
                          <button
                            onClick={() => setInvoiceOrder(ord)}
                            className="bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold px-4 py-2 rounded-xl transition-colors cursor-pointer"
                          >
                            Print Invoice
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* TAB 2: WISHLIST */}
            {activeTab === 'wishlist' && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-xl md:text-2xl font-bold text-gray-900 tracking-tight">
                      My Wishlist
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {wishlist.length} footwear pair{wishlist.length === 1 ? '' : 's'} saved for later
                    </p>
                  </div>
                  <button
                    onClick={handleCart}
                    className="text-xs font-bold text-primary hover:underline cursor-pointer"
                  >
                    View Shopping Bag →
                  </button>
                </div>

                {bagFeedback && (
                  <div
                    role="status"
                    className="mb-4 p-3 rounded-xl bg-green-50 border border-green-200 text-green-800 text-xs font-bold flex items-center justify-between animate-fade-in shadow-xs"
                  >
                    <span>{bagFeedback}</span>
                    <button
                      onClick={handleCart}
                      className="bg-green-700 text-white text-[11px] px-2.5 py-1 rounded-lg hover:bg-green-800 cursor-pointer"
                    >
                      Go to Cart
                    </button>
                  </div>
                )}

                {wishlist.length === 0 ? (
                  <div className="bg-white rounded-2xl p-12 text-center border border-gray-200">
                    <Icon name="favorite" className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <h3 className="font-bold text-gray-900 text-base">Your Wishlist is Empty</h3>
                    <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
                      Explore festive, daily, and athletic footwear to add your favorite silhouettes here.
                    </p>
                    <button
                      onClick={handleHome}
                      className="mt-4 bg-primary text-white text-xs font-bold px-5 py-2.5 rounded-full hover:bg-[#5E0018] transition-colors cursor-pointer shadow-xs"
                    >
                      Browse Footwear
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {wishlist.map((item) => (
                      <div
                        key={item.id}
                        className="bg-white rounded-2xl border border-gray-200/80 p-4 flex gap-4 shadow-xs hover:shadow-md transition-shadow relative"
                      >
                        <img
                          src={item.img}
                          alt={item.name}
                          className="w-24 h-24 object-contain bg-neutral-100 rounded-xl border border-gray-100 shrink-0"
                        />
                        <div className="flex-1 min-w-0 flex flex-col justify-between">
                          <div>
                            <span className="text-[10px] font-bold text-primary uppercase">
                              {item.category}
                            </span>
                            <h4 className="font-bold text-gray-900 text-sm truncate mt-0.5">
                              {item.name}
                            </h4>
                            {item.size && (
                              <span className="text-xs text-gray-500">Saved Size: {item.size}</span>
                            )}
                            <div className="flex items-baseline gap-2 mt-1">
                              <span className="font-bold text-gray-900 text-sm">{formatINR(item.price)}</span>
                              {/* `&&` on a number would render a stray "0"; only strike through a real discount. */}
                              {item.originalPrice != null && item.originalPrice > item.price && (
                                <span className="text-xs text-gray-400 line-through">
                                  {formatINR(item.originalPrice)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 mt-3">
                            <button
                              onClick={() => handleMoveToBag(item)}
                              className="flex-1 bg-primary hover:bg-[#5E0018] text-white text-xs font-bold py-1.5 px-3 rounded-lg transition-colors cursor-pointer shadow-xs"
                            >
                              Move to Bag
                            </button>
                            <button
                              onClick={() => removeFromWishlist(item.id)}
                              className="text-gray-400 hover:text-red-500 p-1.5 transition-colors text-xs font-semibold cursor-pointer"
                              title="Remove"
                              aria-label={`Remove ${item.name} from wishlist`}
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: ADDRESSES */}
            {activeTab === 'addresses' && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-xl md:text-2xl font-bold text-gray-900 tracking-tight">
                      Saved Delivery Addresses
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Fast 1-click checkout destinations for your home, office, and family
                    </p>
                  </div>
                  <button
                    onClick={handleOpenAddAddress}
                    className="bg-primary text-white text-xs font-bold px-4 py-2 rounded-xl hover:bg-[#5E0018] transition-colors cursor-pointer shadow-xs"
                  >
                    + Add New Address
                  </button>
                </div>

                {addresses.length === 0 ? (
                  <div className="bg-white rounded-2xl p-12 text-center border border-gray-200">
                    <Icon name="map_pin" className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <h3 className="font-bold text-gray-900 text-base">No Saved Delivery Addresses Yet</h3>
                    <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
                      Save your primary shipping destination for lightning-fast 1-click checkout.
                    </p>
                    <button
                      onClick={handleOpenAddAddress}
                      className="mt-4 bg-primary text-white text-xs font-bold px-5 py-2.5 rounded-full hover:bg-[#5E0018] transition-colors cursor-pointer shadow-xs"
                    >
                      + Add Your First Address
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {addresses.map((addr) => (
                      <div
                        key={addr.id}
                        className={`bg-white rounded-2xl p-5 shadow-xs relative transition-all border-2 ${
                          addr.isDefault ? 'border-primary/60 shadow-sm' : 'border-gray-200/90'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                                addr.isDefault
                                  ? 'bg-primary text-white'
                                  : 'bg-gray-100 text-gray-700'
                              }`}
                            >
                              {addr.tag} {addr.isDefault && '• Default'}
                            </span>
                          </div>
                          {pendingDeleteAddressId === addr.id ? (
                            <div className="flex items-center gap-2 text-xs">
                              <span className="text-gray-600 font-semibold">Remove this address?</span>
                              <button
                                onClick={() => handleDeleteAddress(addr.id)}
                                className="text-red-600 hover:text-red-800 font-bold cursor-pointer"
                              >
                                Yes
                              </button>
                              <button
                                onClick={() => setPendingDeleteAddressId(null)}
                                className="text-gray-500 hover:text-gray-700 font-semibold cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 text-xs">
                              <button
                                onClick={() => handleOpenEditAddress(addr)}
                                className="text-gray-500 hover:text-primary font-semibold cursor-pointer"
                              >
                                Edit
                              </button>
                              <span className="text-gray-300" aria-hidden="true">•</span>
                              <button
                                onClick={() => setPendingDeleteAddressId(addr.id)}
                                className="text-red-500 hover:text-red-700 font-semibold cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>

                        <h4 className="font-bold text-gray-900 text-sm">{addr.fullName}</h4>
                        <p className="text-xs text-gray-600 mt-1 leading-relaxed">{addr.street}</p>
                        <p className="text-xs text-gray-600 font-medium mt-0.5">
                          {addr.city}, {addr.state} - {addr.pincode}
                        </p>
                        <p className="text-xs text-gray-500 mt-2 font-medium">
                          Phone: {formatPhone(addr.phone)}
                        </p>

                        {!addr.isDefault && (
                          <div className="mt-4 pt-3 border-t border-gray-100 flex justify-end">
                            <button
                              onClick={() => handleSetDefaultAddress(addr.id)}
                              className="text-xs text-primary font-bold hover:underline cursor-pointer"
                            >
                              Set as Default Address
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: SIZES & FIT */}
            {activeTab === 'sizes' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl md:text-2xl font-bold text-gray-900 tracking-tight">
                    My Footwear Size & Fit Profile
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Save your personal sizing preferences to get tailored fit recommendations across Indian ethnic and modern styles.
                  </p>
                </div>

                {fitSavedToast && (
                  <div
                    role="status"
                    className="p-3 rounded-xl bg-green-50 border border-green-200 text-green-800 text-xs font-bold flex items-center gap-2 animate-fade-in shadow-xs"
                  >
                    <Icon name="check" className="w-4 h-4 text-green-600" />
                    <span>Fit profile saved on this device!</span>
                  </div>
                )}

                {/* Fit Preferences Selector */}
                <div className="bg-white rounded-2xl border border-gray-200/90 p-6 shadow-xs space-y-6">
                  {/* Preferred Size */}
                  <div>
                    <h3 id="fit-size-label" className="text-xs font-bold text-gray-900 block mb-2 uppercase tracking-wider">
                      Preferred Footwear Size (Indian / UK Standard)
                    </h3>
                    <div className="flex flex-wrap gap-2.5" role="group" aria-labelledby="fit-size-label">
                      {AVAILABLE_SIZES.map((size) => (
                        <button
                          key={size}
                          aria-pressed={fitProfile.size === size}
                          onClick={() => handleUpdateFitProfile({ size })}
                          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                            fitProfile.size === size
                              ? 'bg-primary text-white shadow-sm ring-2 ring-primary/30'
                              : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                          }`}
                        >
                          {size}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Foot Width */}
                  <div>
                    <h3 id="fit-width-label" className="text-xs font-bold text-gray-900 block mb-2 uppercase tracking-wider">
                      Foot Width & Arch Profile
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="group" aria-labelledby="fit-width-label">
                      {WIDTH_OPTIONS.map((w) => (
                        <button
                          key={w}
                          aria-pressed={fitProfile.footWidth === w}
                          onClick={() => handleUpdateFitProfile({ footWidth: w })}
                          className={`p-3.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                            fitProfile.footWidth === w
                              ? 'border-primary bg-primary/5 text-primary font-bold ring-1 ring-primary/40'
                              : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                          }`}
                        >
                          <div className="font-bold">{w}</div>
                          <span className="text-[10px] text-gray-500 block mt-0.5 leading-relaxed">
                            {w === 'Standard Indian Wide'
                              ? 'Widened forefoot for typical Indian foot anatomy'
                              : w === 'Slim Fit'
                              ? 'Narrow toe box & tighter arch grip'
                              : 'Accommodates broader feet & high insteps'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Foot Length */}
                  <div>
                    <label
                      htmlFor="foot-length"
                      className="text-xs font-bold text-gray-900 block mb-2 uppercase tracking-wider"
                    >
                      Approximate Foot Length (cm)
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        id="foot-length"
                        type="text"
                        inputMode="decimal"
                        value={footLengthDraft}
                        onChange={(e) => {
                          setFootLengthDraft(e.target.value.replace(/[^0-9.]/g, '').slice(0, 5));
                          setFootLengthError(null);
                        }}
                        onBlur={handleCommitFootLength}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur();
                        }}
                        placeholder="e.g. 26.5"
                        aria-invalid={!!footLengthError}
                        aria-describedby="foot-length-hint"
                        className="w-32 h-10 px-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-900 font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                      <span id="foot-length-hint" className="text-xs text-gray-500">
                        Raw heel-to-toe length in cm (+0.5 cm adult / +1.0 cm kids added automatically)
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-gray-500 mr-1">Match against:</span>
                      {sizeGuideCategories.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setFitCategory(cat.id)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                            activeFitCategory === cat.id
                              ? 'bg-gray-900 text-white'
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                          }`}
                        >
                          {cat.shortLabel}
                        </button>
                      ))}
                    </div>
                    {footLengthError ? (
                      <p className="text-xs text-red-600 font-medium mt-2" role="alert">{footLengthError}</p>
                    ) : (
                      fitSuggestion &&
                      suggestedSize &&
                      suggestedSize !== fitProfile.size && (
                        <p className="text-xs text-gray-600 mt-2">
                          {fitProfile.footLengthCm} cm + {fitSuggestion.bufferCm.toFixed(1)} cm buffer ={' '}
                          <span className="font-semibold text-gray-900">{fitSuggestion.targetCm.toFixed(1)} cm</span>{' '}
                          → fits <strong className="text-gray-900">{suggestedSize}</strong>.{' '}
                          <button
                            type="button"
                            onClick={() => handleUpdateFitProfile({ size: suggestedSize })}
                            className="text-primary font-bold hover:underline cursor-pointer"
                          >
                            Use {suggestedSize}
                          </button>
                        </p>
                      )
                    )}
                  </div>
                </div>

                {/* International Footwear Size Conversion Chart */}
                <div className="bg-white rounded-2xl border border-gray-200/90 p-5 shadow-xs">
                  <h4 className="font-bold text-gray-900 text-sm mb-1">
                    📐 CraftYourSole Footwear Size Guide & Finder
                  </h4>
                  <p className="text-xs text-gray-500 mb-4">
                    Browse Men, Women, Youth/Petite, Kids, and EU charts below. Raw foot length automatically includes +0.5 cm for adults and +1.0 cm growing room for kids.
                  </p>
                  <SizeGuidePanel
                    initialCategory={activeFitCategory}
                    selectedSize={fitProfile.size}
                    compact
                    onSelectSize={(sizeLabel) => {
                      const clean = sizeLabel.replace(/\s*\(.*?\)\s*/g, '').trim();
                      handleUpdateFitProfile({ size: clean });
                    }}
                  />
                </div>

                {/* 100% Fit Guarantee */}
                <div className="bg-orange-50/80 border border-orange-200 rounded-2xl p-5">
                  <h4 className="font-bold text-gray-900 text-sm mb-1">
                    🛡️ CraftYourSole 100% Doorstep Fit Guarantee
                  </h4>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Worried about ethnic Jutti or formal shoe sizing? If your pair doesn't fit like a glove, request an exchange within 36 hours of delivery and our delivery executive will bring you the adjacent size right to your doorstep for free.
                  </p>
                </div>
              </div>
            )}

            {/* TAB 5: WALLET */}
            {activeTab === 'wallet' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl md:text-2xl font-bold text-gray-900 tracking-tight">
                    CraftYourSole Club Wallet
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Earn {formatSoleCoinPercent(soleCoinRatePercent)}% back in SoleCoins on every footwear order and redeem them directly at checkout.
                  </p>
                </div>

                <div>
                  {/* Balance Card */}
                  <div className="bg-gradient-to-br from-gray-900 via-gray-950 to-primary text-white rounded-3xl p-6 shadow-md relative overflow-hidden flex flex-col justify-between">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div>
                        <span className="text-xs text-white/70 uppercase tracking-wider font-semibold">
                          Available Store Credits
                        </span>
                        <div className="text-4xl font-bold tracking-tight text-white mt-1">
                          {formatINR(totalSoleCoins)}.00
                        </div>
                        <p className="text-xs text-white/80 mt-2">
                          Equivalent to {totalSoleCoins.toLocaleString('en-IN')} SoleCoins (1 coin = ₹1).
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-3 sm:text-right">
                        <div className="rounded-2xl bg-white/10 px-3 py-2 backdrop-blur-xs">
                          <span className="text-[10px] uppercase tracking-wider text-white/70 block">Pending</span>
                          <span className="text-sm font-bold text-amber-300">
                            +{rewards.pendingCoins.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="rounded-2xl bg-white/10 px-3 py-2 backdrop-blur-xs">
                          <span className="text-[10px] uppercase tracking-wider text-white/70 block">Earned</span>
                          <span className="text-sm font-bold text-emerald-300">
                            {rewards.lifetimeEarned.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="rounded-2xl bg-white/10 px-3 py-2 backdrop-blur-xs">
                          <span className="text-[10px] uppercase tracking-wider text-white/70 block">Redeemed</span>
                          <span className="text-sm font-bold text-white">
                            {rewards.lifetimeRedeemed.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      <button
                        onClick={totalSoleCoins > 0 ? handleCart : handleHome}
                        className="bg-white text-gray-900 text-xs font-bold px-4 py-2.5 rounded-xl hover:bg-gray-100 transition-colors cursor-pointer w-fit"
                      >
                        {totalSoleCoins > 0 ? 'Redeem Coins at Checkout →' : 'Shop Footwear to Earn Coins →'}
                      </button>
                      {rewards.pendingCoins > 0 && (
                        <span className="text-xs text-amber-200">
                          +{rewards.pendingCoins} coins from active COD orders unlock upon delivery.
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Coin History */}
                <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-xs">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="font-bold text-gray-900 text-sm">Rewards Activity History</h4>
                    {rewards.transactions.length > 0 && (
                      <span className="text-xs text-gray-400">
                        {rewards.transactions.length} {rewards.transactions.length === 1 ? 'entry' : 'entries'}
                      </span>
                    )}
                  </div>

                  {rewardsLoading ? (
                    <div className="space-y-2.5">
                      {[1, 2, 3].map((n) => (
                        <div key={n} className="h-12 rounded-xl bg-gray-100 animate-pulse" />
                      ))}
                    </div>
                  ) : rewards.transactions.length === 0 ? (
                    <div className="py-8 text-center text-xs text-gray-400">
                      <Icon name="card" className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                      <p className="font-bold text-gray-700">No Reward Transactions Yet</p>
                      <p className="mt-1 text-gray-400">
                        {rewards.pendingCoins > 0
                          ? `You have +${rewards.pendingCoins} SoleCoins pending delivery.`
                          : `Complete an order to earn ${formatSoleCoinPercent(soleCoinRatePercent)}% back in SoleCoins.`}
                      </p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-gray-100">
                      {rewards.transactions.map((tx) => {
                        const isCredit = tx.coins > 0;
                        return (
                          <li key={tx.id} className="py-3 flex items-center justify-between gap-4">
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-gray-900 truncate">
                                {tx.description}
                              </p>
                              <p className="text-[11px] text-gray-400 mt-0.5">
                                {formatDate(tx.createdAt)}
                                {tx.orderNumber ? ` · Order #${tx.orderNumber}` : ''}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 text-xs sm:text-sm font-bold px-2.5 py-1 rounded-full ${
                                isCredit
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {isCredit ? `+${tx.coins}` : tx.coins} coins
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {/* TAB 6: SETTINGS */}
            {activeTab === 'settings' && (
              <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-xs space-y-6">
                <div>
                  <h2 className="text-xl md:text-2xl font-bold text-gray-900 tracking-tight mb-1">
                    Account Details &amp; Communication
                  </h2>
                  <p className="text-xs text-gray-500">
                    Manage personal information, contact channels, and live order tracking notifications.
                  </p>
                </div>

                <form onSubmit={handleSaveSettings} className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="settings-name" className="text-xs font-bold text-gray-700 block mb-1.5">
                        Full Name
                      </label>
                      <input
                        id="settings-name"
                        type="text"
                        autoComplete="name"
                        value={settingsForm.fullName}
                        onChange={(e) => setSettingsForm({ ...settingsForm, fullName: e.target.value })}
                        placeholder="Your full name"
                        className="w-full h-11 px-3.5 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary focus:bg-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="settings-phone" className="text-xs font-bold text-gray-700 block mb-1.5">
                        Phone Number
                      </label>
                      <input
                        id="settings-phone"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        value={settingsForm.phone}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })
                        }
                        placeholder="10-digit mobile number"
                        className="w-full h-11 px-3.5 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="settings-email" className="text-xs font-bold text-gray-700 block mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="settings-email"
                      type="email"
                      autoComplete="email"
                      value={currentUser?.email || settingsForm.email}
                      // The sign-in email is the account identity (and how orders are matched),
                      // so it can't be changed from here.
                      readOnly={!!currentUser?.email}
                      onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
                      placeholder="you@domain.com"
                      className="w-full h-11 px-3.5 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary focus:bg-white read-only:text-gray-500 read-only:cursor-not-allowed"
                    />
                    {currentUser?.email && (
                      <p className="text-[11px] text-gray-400 mt-1">Linked to your Google sign-in.</p>
                    )}
                  </div>

                  <div className="pt-4 border-t border-gray-100">
                    <h4 className="font-bold text-gray-900 text-sm mb-3">
                      Order Notification Preferences
                    </h4>
                    <div className="space-y-3">
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationSettings.whatsapp}
                          onChange={(e) =>
                            setNotificationSettings({
                              ...notificationSettings,
                              whatsapp: e.target.checked,
                            })
                          }
                          className="w-4 h-4 text-primary rounded accent-primary cursor-pointer"
                        />
                        <span className="text-xs text-gray-700 font-medium">
                          Receive live tracking updates &amp; delivery OTPs via WhatsApp
                        </span>
                      </label>
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationSettings.sms}
                          onChange={(e) =>
                            setNotificationSettings({
                              ...notificationSettings,
                              sms: e.target.checked,
                            })
                          }
                          className="w-4 h-4 text-primary rounded accent-primary cursor-pointer"
                        />
                        <span className="text-xs text-gray-700 font-medium">
                          Send SMS delivery status updates
                        </span>
                      </label>
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationSettings.email}
                          onChange={(e) =>
                            setNotificationSettings({
                              ...notificationSettings,
                              email: e.target.checked,
                            })
                          }
                          className="w-4 h-4 text-primary rounded accent-primary cursor-pointer"
                        />
                        <span className="text-xs text-gray-700 font-medium">
                          Email order confirmations &amp; invoices
                        </span>
                      </label>
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationSettings.dropAlerts}
                          onChange={(e) =>
                            setNotificationSettings({
                              ...notificationSettings,
                              dropAlerts: e.target.checked,
                            })
                          }
                          className="w-4 h-4 text-primary rounded accent-primary cursor-pointer"
                        />
                        <span className="text-xs text-gray-700 font-medium">
                          Notify me about exclusive Festive and New Season drops
                        </span>
                      </label>
                    </div>
                  </div>

                  <div className="pt-4 flex items-center gap-4">
                    <button
                      type="submit"
                      className="bg-primary hover:bg-[#5E0018] text-white text-xs font-bold px-6 py-3 rounded-xl transition-all shadow-md cursor-pointer"
                    >
                      Save Profile Changes
                    </button>
                    {settingsError ? (
                      <span className="text-xs text-red-600 font-bold" role="alert">
                        {settingsError}
                      </span>
                    ) : (
                      savedFeedback && (
                        <span className="text-xs text-green-600 font-bold flex items-center gap-1" role="status">
                          ✓ Profile preferences saved successfully!
                        </span>
                      )
                    )}
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>

      {/* Live Order Tracking Modal (NimbusPost) */}
      <OrderTrackingModal
        order={trackingOrder}
        isOpen={!!trackingOrder}
        onClose={() => setTrackingOrder(null)}
      />

      {/* =========================================================================
          MODAL 2: 36-HOUR SIZE EXCHANGE MODAL (EXCHANGE ONLY)
         ========================================================================= */}
      {exchangeOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={closeExchangeModal}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs animate-fade-in"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="exchange-title"
            className="relative bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full z-10 shadow-2xl border border-gray-100 animate-scale-up space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <span className="text-[10px] font-bold text-primary uppercase tracking-wider block">
                  36-Hour Doorstep Fit Guarantee (Exchange Only)
                </span>
                <h3 id="exchange-title" className="text-xl font-bold text-gray-900 tracking-tight">
                  Size Exchange for #{exchangeOrder.orderNumber}
                </h3>
              </div>
              <button
                onClick={closeExchangeModal}
                aria-label="Close"
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg text-lg font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitExchange} className="space-y-4">
              {/* Select Item to Exchange */}
              <div>
                <label htmlFor="exchange-item" className="text-[11px] font-bold text-gray-700 block mb-1">
                  Select Footwear Style
                </label>
                <select
                  id="exchange-item"
                  value={exchangeItemIndex}
                  onChange={(e) => handleSelectExchangeItem(exchangeOrder, Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl bg-gray-50 border border-gray-200 text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {exchangeOrder.items.map((item, idx) => {
                    const alreadyRequested = !!findExchangeRequest(exchangeOrder.orderNumber, item.productName);
                    return (
                      <option key={item.id || idx} value={idx} disabled={alreadyRequested}>
                        {item.productName} (Current: {item.size}){alreadyRequested ? ' — exchange requested' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Select Replacement Size */}
              <div>
                <h4 id="exchange-size-label" className="text-[11px] font-bold text-gray-700 block mb-1">
                  Requested Replacement Size
                </h4>
                <div className="flex flex-wrap gap-2" role="group" aria-labelledby="exchange-size-label">
                  {AVAILABLE_SIZES.map((sz) => {
                    const isCurrentSize = sz === exchangeItem?.size;
                    return (
                      <button
                        type="button"
                        key={sz}
                        disabled={isCurrentSize}
                        aria-pressed={exchangeSize === sz}
                        title={isCurrentSize ? 'This is the size you received' : undefined}
                        onClick={() => {
                          setExchangeSize(sz);
                          setExchangeError(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 disabled:line-through ${
                          exchangeSize === sz
                            ? 'bg-primary text-white shadow-xs'
                            : 'bg-gray-100 text-gray-800 hover:bg-gray-200'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Select Reason */}
              <div>
                <label htmlFor="exchange-reason" className="text-[11px] font-bold text-gray-700 block mb-1">
                  Reason for Exchange
                </label>
                <select
                  id="exchange-reason"
                  value={exchangeReason}
                  onChange={(e) => setExchangeReason(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {EXCHANGE_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-[11px] text-amber-950 space-y-1">
                <p className="font-bold text-amber-900">⚠️ Exchange-Only Policy (Valid within 36 Hours of Delivery)</p>
                <p>
                  CraftYourSole accepts size exchanges strictly within <strong>36 hours of delivery</strong>. We operate on an <strong>Exchange-Only policy</strong>; returns and monetary refunds are not offered.
                </p>
                <p className="text-[10px] text-amber-800 pt-0.5">
                  Our courier executive will deliver your replacement size ({exchangeSize}) right to your doorstep and collect your current pair simultaneously. 100% free of charge.
                </p>
              </div>

              {exchangeError && (
                <p className="text-xs text-red-600 font-semibold" role="alert">
                  {exchangeError}
                </p>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeExchangeModal}
                  className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingExchange}
                  className="px-5 py-2.5 text-xs font-bold text-white bg-primary hover:bg-[#5E0018] rounded-xl shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                >
                  {isSubmittingExchange ? 'Submitting…' : 'Confirm 36-Hr Size Exchange'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 3: OFFICIAL GST INVOICE MODAL
         ========================================================================= */}
      {invoiceOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:static print:block print:p-0">
          {/* Navbar/Footer live outside this page, so hide everything except the invoice when printing. */}
          <style>{`@media print {
            body { overflow: visible !important; }
            body * { visibility: hidden !important; }
            #invoice-print, #invoice-print * { visibility: visible !important; }
            #invoice-print { position: absolute; inset: 0 auto auto 0; width: 100%; max-height: none !important; overflow: visible !important; }
          }`}</style>
          <div
            onClick={closeInvoiceModal}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs animate-fade-in print:hidden"
          />
          <div
            id="invoice-print"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invoice-title"
            className="relative bg-white rounded-3xl p-6 sm:p-8 max-w-xl w-full z-10 shadow-2xl border border-gray-100 animate-scale-up space-y-5 max-h-[90vh] overflow-y-auto print:max-w-none print:rounded-none print:shadow-none print:border-0 print:animate-none"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <span className="text-[10px] font-bold text-primary uppercase tracking-wider block">
                  Tax Invoice / Receipt
                </span>
                <h3 id="invoice-title" className="text-xl font-bold text-gray-900 tracking-tight">
                  Order #{invoiceOrder.orderNumber}
                </h3>
              </div>
              <button
                onClick={closeInvoiceModal}
                aria-label="Close"
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg text-lg font-bold cursor-pointer print:hidden"
              >
                ✕
              </button>
            </div>

            <div className="text-xs space-y-4">
              <div className="flex justify-between border-b border-gray-100 pb-3">
                <div>
                  <h4 className="font-bold text-gray-900">CraftYourSole Footwear Pvt. Ltd.</h4>
                  <p className="text-gray-500 text-[11px]">HAL 2nd Stage, Indiranagar, Bengaluru, KA 560038</p>
                  <p className="text-gray-500 text-[11px]">GSTIN: 29AAACC1234F1Z5</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-gray-900">Date: {formatDate(invoiceOrder.createdAt)}</p>
                  <p className="text-gray-500 text-[11px]">Payment: {invoiceOrder.paymentMethod} ({invoiceOrder.paymentStatus})</p>
                </div>
              </div>

              <div>
                <h5 className="font-bold text-gray-900 mb-1">Billed To:</h5>
                <p className="font-semibold text-gray-800">{invoiceOrder.customerName}</p>
                <p className="text-gray-600 text-[11px]">
                  {invoiceOrder.shippingAddress.street}, {invoiceOrder.shippingAddress.city},{' '}
                  {invoiceOrder.shippingAddress.state} - {invoiceOrder.shippingAddress.pincode}
                </p>
                <p className="text-gray-500 text-[11px]">Phone: {formatPhone(invoiceOrder.customerPhone)}</p>
              </div>

              {/* Items Table */}
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-y border-gray-200 text-gray-400 text-[10px] uppercase font-bold">
                    <th className="py-2">Item Description</th>
                    <th className="py-2 text-center">Size</th>
                    <th className="py-2 text-center">Qty</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {invoiceOrder.items.map((it, idx) => (
                    <tr key={it.id || idx} className="border-b border-gray-100">
                      <td className="py-2 font-medium text-gray-900">{it.productName}</td>
                      <td className="py-2 text-center">{it.size}</td>
                      <td className="py-2 text-center">{it.quantity}</td>
                      {/* Line total, so the rows add up to the subtotal for qty > 1. */}
                      <td className="py-2 text-right font-bold">{formatINR(it.price * it.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="space-y-1.5 pt-2 text-right">
                <div className="flex justify-between text-gray-600">
                  <span>Subtotal:</span>
                  <span>{formatINR(invoiceOrder.subtotal)}</span>
                </div>
                {invoiceOrder.discount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-semibold">
                    <span>Discount:</span>
                    <span>-{formatINR(invoiceOrder.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-gray-600">
                  <span>Pan-India Shipping:</span>
                  {invoiceOrder.shippingFee > 0 ? (
                    <span>{formatINR(invoiceOrder.shippingFee)}</span>
                  ) : (
                    <span className="text-emerald-600 font-bold">FREE</span>
                  )}
                </div>
                <div className="flex justify-between text-base font-bold text-gray-900 pt-2 border-t border-gray-200">
                  <span>{invoiceTotalLabel}:</span>
                  <span>{formatINR(invoiceOrder.totalAmount)}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-gray-100 print:hidden">
              <button
                onClick={() => window.print()}
                className="px-5 py-2.5 bg-primary hover:bg-[#5E0018] text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 4: ADD / EDIT ADDRESS MODAL
         ========================================================================= */}
      {isAddressModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={closeAddressModal}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs animate-fade-in"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="address-modal-title"
            className="relative bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full z-10 shadow-2xl border border-gray-100 animate-scale-up space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h4 id="address-modal-title" className="font-bold text-gray-900 text-sm">
                {editingAddressId ? 'Edit Delivery Address' : 'Add New Delivery Address'}
              </h4>
              <button
                type="button"
                onClick={closeAddressModal}
                className="text-xs text-gray-400 hover:text-gray-600 font-bold cursor-pointer"
              >
                ✕ Cancel
              </button>
            </div>

            <form onSubmit={handleSaveAddress} className="space-y-4">
              {/* Address Tag */}
              <div>
                <label className="text-[11px] font-bold text-gray-700 block mb-1">
                  Address Label
                </label>
                <div className="flex gap-2">
                  {(['Home', 'Work', 'Other'] as const).map((tag) => (
                    <button
                      type="button"
                      key={tag}
                      onClick={() => setAddressForm({ ...addressForm, tag })}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        addressForm.tag === tag
                          ? 'bg-primary text-white shadow-xs'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="addr-name" className="text-[11px] font-bold text-gray-700 block mb-1">Full Name *</label>
                  <input
                    id="addr-name"
                    autoComplete="name"
                    type="text"
                    required
                    value={addressForm.fullName}
                    onChange={(e) => setAddressForm({ ...addressForm, fullName: e.target.value })}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full h-10 px-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label htmlFor="addr-phone" className="text-[11px] font-bold text-gray-700 block mb-1">
                    Phone Number (10 digits) *
                  </label>
                  <input
                    id="addr-phone"
                    inputMode="numeric" autoComplete="tel-national"
                    type="tel"
                    required
                    value={addressForm.phone}
                    onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value.replace(/[^0-9]/g, '').slice(0, 10) })}
                    placeholder="e.g. 9876543210"
                    className="w-full h-10 px-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="addr-email" className="text-[11px] font-bold text-gray-700 block mb-1">Email Address</label>
                <input
                    id="addr-email"
                    autoComplete="email"
                  type="email"
                  value={addressForm.email}
                  onChange={(e) => setAddressForm({ ...addressForm, email: e.target.value })}
                  placeholder="you@domain.com"
                  className="w-full h-10 px-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div>
                <label htmlFor="addr-street" className="text-[11px] font-bold text-gray-700 block mb-1">
                  Street Address / House / Flat No. *
                </label>
                <input
                    id="addr-street"
                    autoComplete="street-address"
                  type="text"
                  required
                  value={addressForm.street}
                  onChange={(e) => setAddressForm({ ...addressForm, street: e.target.value })}
                  placeholder="e.g. Flat 301, Sunshine Heights, 5th Cross"
                  className="w-full h-10 px-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="addr-city" className="text-[11px] font-bold text-gray-700 block mb-1">City *</label>
                  <input
                    id="addr-city"
                    autoComplete="address-level2"
                    type="text"
                    required
                    value={addressForm.city}
                    onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                    placeholder="e.g. Bengaluru"
                    className="w-full h-10 px-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label htmlFor="addr-state" className="text-[11px] font-bold text-gray-700 block mb-1">State *</label>
                  <input
                    id="addr-state"
                    autoComplete="address-level1"
                    type="text"
                    required
                    value={addressForm.state}
                    onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
                    placeholder="e.g. Karnataka"
                    className="w-full h-10 px-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label htmlFor="addr-pincode" className="text-[11px] font-bold text-gray-700 block mb-1">PIN Code (6 digits) *</label>
                  <input
                    id="addr-pincode"
                    inputMode="numeric" autoComplete="postal-code"
                    type="text"
                    required
                    value={addressForm.pincode}
                    onChange={(e) => setAddressForm({ ...addressForm, pincode: e.target.value.replace(/[^0-9]/g, '').slice(0, 6) })}
                    placeholder="e.g. 560038"
                    className="w-full h-10 px-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={addressForm.isDefault}
                  onChange={(e) => setAddressForm({ ...addressForm, isDefault: e.target.checked })}
                  className="w-4 h-4 text-primary rounded accent-primary cursor-pointer"
                />
                <span className="text-xs font-semibold text-gray-700">Set as default delivery address</span>
              </label>

              {addressError && (
                <p className="text-xs text-red-600 font-semibold" role="alert">
                  {addressError}
                </p>
              )}

              <div className="pt-3 flex justify-end gap-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={closeAddressModal}
                  className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-bold text-white bg-primary hover:bg-[#5E0018] rounded-xl shadow-xs cursor-pointer"
                >
                  {editingAddressId ? 'Save Changes' : 'Save Address'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
