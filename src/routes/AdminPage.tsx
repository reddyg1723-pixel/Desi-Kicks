import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useNavigate, useLocation, Routes, Route, Navigate } from 'react-router-dom';
import { SeoHead } from '../components/SeoHead';
import { useProductCatalog } from '../context/ProductContext';
import { useOrders } from '../context/OrderContext';
import { useHero, type HeroSlide } from '../context/HeroContext';
import type { Product, NewProductInput, ProductGender } from '../types/product';
import {
  getAllCategories,
  getSubcategoriesForCategory,
} from '../constants/taxonomy';

// Subcomponents & types
import {
  type AdminSection,
  type AdminNavItem,
  ALL_ADMIN_SIZES,
  GENDER_SIZE_PRESETS,
} from './admin/adminTypes';
import { AdminLoginPage, type AdminLoginView } from './admin/AdminLoginPage';
import { FinanceSection } from './admin/FinanceSection';
import { TeamSection } from './admin/TeamSection';
import { AccountSection } from './admin/AccountSection';
import { AdminAccessProvider, buildAdminAccess, NoAccessPanel } from './admin/AdminAccessContext';
import { ROLE_LABELS, type AdminMember, type AdminPermission } from '../lib/rbac';
import {
  getRbacStatus,
  getCurrentAdminMember,
  signInAdmin,
  signUpAdmin,
  signOutAdmin,
  sendAdminPasswordReset,
  updateAdminPassword,
} from '../lib/adminAuth';
import { supabase } from '../lib/supabase';
import {
  getMfaState,
  needsChallenge,
  verifyMfaCode,
  startTotpEnrollment,
  confirmTotpEnrollment,
  getSecuritySettings,
  checkLoginLockout,
} from '../lib/adminMfa';
import { AdminSidebar } from './admin/AdminSidebar';
import { AdminHeader } from './admin/AdminHeader';
import { DashboardSection } from './admin/DashboardSection';
import { CatalogSection } from './admin/CatalogSection';
import { CategoriesSection } from './admin/CategoriesSection';
import { OrdersSection } from './admin/OrdersSection';
import { DeliverySection } from './admin/DeliverySection';
import { BannersSection } from './admin/BannersSection';
import { CouponsSection } from './admin/CouponsSection';
import { ReturnsSection } from './admin/ReturnsSection';
import { FooterSection } from './admin/FooterSection';
import { FaqsSection } from './admin/FaqsSection';
import { SizeGuideSection } from './admin/SizeGuideSection';
import { ReviewsSection } from './admin/ReviewsSection';
import { SecuritySection } from './admin/SecuritySection';
import {
  logAdminActivity,
  recordLoginAttempt,
  getTwoFactorConfig,
  verifyAdmin2FA,
  isDeviceTrusted,
  trustCurrentDevice,
  getBruteForceAlert,
} from '../lib/securityService';
import {
  AddProductModal,
  EditProductModal,
  type ProductFormData,
} from './admin/ProductFormModal';
import {
  BannerFormModal,
  emptyBannerForm,
  type BannerFormData,
} from './admin/BannerFormModal';

export { ALL_ADMIN_SIZES, GENDER_SIZE_PRESETS };

const CATEGORIES = getAllCategories();

function parseExtraProductDetails(data: ProductFormData) {
  const stylingTips = [
    { title: (data.stylingTitle1 || '').trim(), description: (data.stylingDesc1 || '').trim() },
    { title: (data.stylingTitle2 || '').trim(), description: (data.stylingDesc2 || '').trim() },
    { title: (data.stylingTitle3 || '').trim(), description: (data.stylingDesc3 || '').trim() },
  ].filter((t) => t.title || t.description);
  const careInstructions = (data.careInstructionsText || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return {
    isWaterproof: Boolean(data.isWaterproof),
    craftNote: data.craftNote?.trim() || undefined,
    materialsNote: data.materialsNote?.trim() || undefined,
    stylingTips: stylingTips.length > 0 ? stylingTips : undefined,
    careInstructions: careInstructions.length > 0 ? careInstructions : undefined,
  };
}

export function AdminPage() {
  const navigate = useNavigate();
  const {
    products,
    addProduct,
    updateProduct,
    deleteProduct,
    toggleProductStatus,
    resetToDefaultCatalog,
  } = useProductCatalog();
  const { orders, updateOrderStatus, updateOrderDelivery, metrics, clearAllOrders, loadAllOrders } = useOrders();
  const {
    slides: heroSlides,
    activeSlides: activeHeroSlides,
    addSlide: addHeroSlide,
    updateSlide: updateHeroSlide,
    deleteSlide: deleteHeroSlide,
    moveSlide: moveHeroSlide,
    toggleSlideActive: toggleHeroSlideActive,
    resetPage: resetHeroPage,
    getPageSlides: getHeroPageSlides,
    genderCards,
    updateGenderCard,
    resetGenderCards,
    menCategoryCards,
    updateMenCategoryCard,
    resetMenCategoryCards,
    pageColumnReady: heroPageColumnReady,
  } = useHero();

  // ─── Admin Auth & Roles ──────────────────────────────────────────────────────
  // 'rbac'   → per-person Supabase Auth accounts + admin_members roles.
  // 'legacy' → RBAC tables not installed yet; old shared login acts as Super Admin.
  const [authMode, setAuthMode] = useState<'checking' | 'rbac' | 'legacy'>('checking');
  const [member, setMember] = useState<AdminMember | null>(null);
  const [loginView, setLoginView] = useState<AdminLoginView>(() =>
    isRecoveryRedirect() ? 'new_password' : 'signin'
  );
  // Member who passed the password step but still owes a 2FA code (or 2FA setup).
  const pendingMemberRef = useRef<{ member: AdminMember; remember: boolean } | null>(null);

  const adminUser = member?.email || 'admin@craftyoursole.in';
  const access = useMemo(
    () => (member && authMode !== 'checking' ? buildAdminAccess(member, authMode) : null),
    [member, authMode]
  );
  const can = (permission: AdminPermission) => Boolean(access?.can(permission));

  // Legacy (shared login) 2FA: browser-stored TOTP secret.
  const needsLegacy2FA = (email: string) => {
    if (!getTwoFactorConfig().isEnabled || isDeviceTrusted()) return false;
    try {
      return sessionStorage.getItem(TWO_FA_PASSED_KEY) !== email;
    } catch {
      return true;
    }
  };

  /**
   * Per-person mode: decide whether a signed-in admin must enter a 2FA code,
   * must set up 2FA first (when required for everyone), or can go straight in.
   */
  const routeAfterPassword = async (m: AdminMember, remember: boolean): Promise<'done' | 'pending'> => {
    const mfa = await getMfaState();
    if (needsChallenge(mfa)) {
      pendingMemberRef.current = { member: m, remember };
      recordLoginAttempt(m.email, 'CHALLENGE_2FA');
      setLoginView('two_factor');
      return 'pending';
    }
    if (mfa.factors.length === 0) {
      const settings = await getSecuritySettings();
      if (settings.require2fa) {
        pendingMemberRef.current = { member: m, remember };
        setLoginView('enroll_2fa');
        return 'pending';
      }
    }
    return 'done';
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const status = await getRbacStatus();
      if (cancelled) return;
      if (status !== 'ready') {
        setAuthMode('legacy');
        const legacy = readLegacySession();
        if (legacy) setMember(legacyMember(legacy));
        return;
      }
      setAuthMode('rbac');
      if (isRecoveryRedirect()) return; // wait for the user to pick a new password
      const current = await getCurrentAdminMember();
      if (cancelled || !current) return;
      const next = await routeAfterPassword(current, true);
      if (!cancelled && next === 'done') setMember(current);
    })();
    return () => {
      cancelled = true;
    };
     
  }, []);

  // Pull all orders once an admin is signed in (the storefront never does this).
  useEffect(() => {
    if (member) void loadAllOrders();
  }, [member, loadAllOrders]);

  // React to sign-out in another tab and to password-recovery links.
  useEffect(() => {
    if (authMode !== 'rbac' || !supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setMember(null);
        setLoginView('new_password');
      } else if (event === 'SIGNED_OUT') {
        pendingMemberRef.current = null;
        setMember(null);
        setLoginView('signin');
      }
    });
    return () => data.subscription.unsubscribe();
  }, [authMode]);

  const finishLogin = (m: AdminMember, remember: boolean) => {
    recordLoginAttempt(m.email, 'SUCCESS');
    if (authMode === 'legacy') {
      try {
        const storage = remember ? localStorage : sessionStorage;
        storage.setItem('craftyoursole_admin_authorized', 'true');
        storage.setItem('craftyoursole_admin_user', m.email);
      } catch {
        // ignore
      }
    }
    pendingMemberRef.current = null;
    setLoginView('signin');
    setMember(m);
  };

  const handleSignIn = async (email: string, password: string, remember: boolean) => {
    const cleanEmail = email.trim().toLowerCase() || 'unknown_admin';

    if (authMode === 'rbac') {
      const lockout = await checkLoginLockout(cleanEmail);
      if (lockout.locked) {
        recordLoginAttempt(cleanEmail, 'LOCKED', `${lockout.failedCount} failed attempts`);
        return {
          error: `Too many failed attempts. Sign-in is locked for about ${lockout.retryAfterMinutes} more minute${
            lockout.retryAfterMinutes === 1 ? '' : 's'
          }.`,
        };
      }
      const res = await signInAdmin(email, password);
      if (res.error || !res.member) {
        recordLoginAttempt(cleanEmail, 'FAILED', res.error);
        return { error: res.error || 'Sign-in failed.' };
      }
      if ((await routeAfterPassword(res.member, remember)) === 'done') finishLogin(res.member, remember);
      return {};
    }

    const legacyEmail = checkLegacyCredentials(email, password);
    if (!legacyEmail) {
      recordLoginAttempt(cleanEmail, 'FAILED');
      const alertStatus = getBruteForceAlert();
      return {
        error: alertStatus.isAlert
          ? `Multiple failed attempts detected (${alertStatus.failedCount}). Rate-limit monitor active.`
          : 'Invalid username or password. Access denied.',
      };
    }
    const signedIn = legacyMember(legacyEmail);
    if (needsLegacy2FA(signedIn.email)) {
      pendingMemberRef.current = { member: signedIn, remember };
      setLoginView('two_factor');
      return {};
    }
    finishLogin(signedIn, remember);
    return {};
  };

  const handleVerify2FA = async (code: string, trustDevice: boolean) => {
    const pending = pendingMemberRef.current;
    if (!pending) {
      setLoginView('signin');
      return { error: 'Your session expired. Please sign in again.' };
    }

    if (authMode === 'rbac') {
      const res = await verifyMfaCode(code);
      if (res.error) {
        recordLoginAttempt(pending.member.email, 'FAILED_2FA');
        return res;
      }
      finishLogin(pending.member, pending.remember);
      return {};
    }

    const res = await verifyAdmin2FA(code);
    if (!res.success) {
      recordLoginAttempt(pending.member.email, 'FAILED');
      return { error: res.error || 'Invalid 6-digit passcode or emergency recovery key. Access denied.' };
    }
    if (trustDevice) trustCurrentDevice(30);
    try {
      sessionStorage.setItem(TWO_FA_PASSED_KEY, pending.member.email);
    } catch {
      // ignore
    }
    finishLogin(pending.member, pending.remember);
    return {};
  };

  const handleStartEnroll = () => startTotpEnrollment(pendingMemberRef.current?.member.email || 'Admin');

  const handleConfirmEnroll = async (factorId: string, code: string) => {
    const pending = pendingMemberRef.current;
    if (!pending) {
      setLoginView('signin');
      return { error: 'Your session expired. Please sign in again.' };
    }
    const res = await confirmTotpEnrollment(factorId, code);
    if (res.error) return res;
    logAdminActivity({
      actorEmail: pending.member.email,
      actionType: 'SECURITY_SETTINGS',
      entityType: 'auth',
      actionSummary: 'Set up an authenticator app for 2FA',
    });
    finishLogin(pending.member, pending.remember);
    return {};
  };

  const handleSetNewPassword = async (password: string) => {
    const res = await updateAdminPassword(password);
    if (res.error) return res;
    clearRecoveryFromUrl();
    const current = await getCurrentAdminMember();
    if (!current) {
      await signOutAdmin();
      setLoginView('signin');
      return { error: 'Password saved, but this account does not have admin access yet.' };
    }
    if ((await routeAfterPassword(current, true)) === 'done') finishLogin(current, true);
    return {};
  };

  const handleAdminLogout = () => {
    if (member) {
      logAdminActivity({
        actorEmail: member.email,
        actionType: 'AUTH_EVENT',
        entityType: 'auth',
        actionSummary: 'Signed out',
      });
    }
    try {
      sessionStorage.removeItem('craftyoursole_admin_authorized');
      sessionStorage.removeItem('craftyoursole_admin_user');
      sessionStorage.removeItem(TWO_FA_PASSED_KEY);
      localStorage.removeItem('craftyoursole_admin_authorized');
      localStorage.removeItem('craftyoursole_admin_user');
    } catch {
      // ignore
    }
    if (authMode === 'rbac') {
      if (member) recordLoginAttempt(member.email, 'SIGNED_OUT');
      void signOutAdmin();
    }
    pendingMemberRef.current = null;
    setLoginView('signin');
    setMember(null);
  };

  const denied = (what: string) => showToast(`Your role doesn't allow ${what}. Ask a Super Admin for access.`);

  // ─── UI & Routing State ───────────────────────────────────────────────────────
  const location = useLocation();

  // Derive active section from the current URL path
  const activeSection: AdminSection = useMemo(() => {
    const path = location.pathname.toLowerCase();
    if (path.includes('/admin/products') || path.includes('/admin/catalog')) return 'catalog';
    if (path.includes('/admin/categories')) return 'categories';
    if (path.includes('/admin/orders')) return 'orders';
    if (path.includes('/admin/delivery')) return 'delivery';
    if (path.includes('/admin/returns')) return 'returns';
    if (path.includes('/admin/coupons')) return 'coupons';
    if (path.includes('/admin/banners')) return 'banners';
    if (path.includes('/admin/footer')) return 'footer';
    if (path.includes('/admin/faqs')) return 'faqs';
    if (path.includes('/admin/size-guide')) return 'size-guide';
    if (path.includes('/admin/reviews')) return 'reviews';
    if (path.includes('/admin/security')) return 'security';
    if (path.includes('/admin/finance')) return 'finance';
    if (path.includes('/admin/team')) return 'team';
    if (path.includes('/admin/account')) return 'account';
    return 'dashboard';
  }, [location.pathname]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Storefront Maintenance Mode Toggle
  const [maintenanceMode, setMaintenanceMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('craftyoursole_maintenance_mode') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleMaintenanceMode = () => {
    if (!can('system.maintenance')) {
      denied('turning maintenance mode on or off');
      return;
    }
    const next = !maintenanceMode;
    setMaintenanceMode(next);
    try {
      localStorage.setItem('craftyoursole_maintenance_mode', String(next));
      window.dispatchEvent(new Event('storage'));
    } catch {
      // ignore
    }
    logAdminActivity({
      actorEmail: adminUser,
      actionType: 'SYSTEM_CONFIG',
      entityType: 'system',
      actionSummary: next
        ? 'Storefront Maintenance Mode ENABLED. Storefront locked to public.'
        : 'Storefront Maintenance Mode DISABLED. Storefront restored live.',
      status: 'SUCCESS',
      details: { maintenanceMode: next },
    });
    showToast(
      next
        ? 'Storefront Maintenance Mode ENABLED. Customer storefront is now offline.'
        : 'Storefront Maintenance Mode DISABLED. Storefront is now live.'
    );
  };

  const showToast = (message: string) => {
    setSuccessToast(message);
    setTimeout(() => setSuccessToast(null), 3500);
  };

  // ─── Add Product Form ────────────────────────────────────────────────────────
  const [formData, setFormData] = useState<ProductFormData>({
    name: '',
    category: CATEGORIES[0],
    subcategory: getSubcategoriesForCategory(CATEGORIES[0])[0] || '',
    gender: 'Unisex' as ProductGender,
    tag: 'New Drop',
    price: 2995,
    originalPrice: 4495,
    description: '',
    story: '',
    upperMaterial: '',
    soleMaterial: '',
    insoleType: '',
    idealFor: '',
    artisanRegion: 'Jaipur, Rajasthan',
    img: '',
    additionalImg1: '',
    additionalImg2: '',
    additionalImg3: '',
    additionalImg4: '',
    arModelGlb: '',
    isWaterproof: false,
    craftNote: '',
    materialsNote: '',
    stylingTitle1: '',
    stylingDesc1: '',
    stylingTitle2: '',
    stylingDesc2: '',
    stylingTitle3: '',
    stylingDesc3: '',
    careInstructionsText: '',
  });

  const [addSelectedSizes, setAddSelectedSizes] = useState<string[]>([
    'UK 4',
    'UK 5',
    'UK 6',
    'UK 7',
    'UK 8',
    'UK 9',
    'UK 10',
    'UK 11',
  ]);
  const [addSizeStocks, setAddSizeStocks] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    ALL_ADMIN_SIZES.forEach((s) => {
      init[s] = 15;
    });
    return init;
  });

  const handleAddProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!can('catalog.manage')) {
      denied('adding products');
      return;
    }
    if (!formData.name.trim() || !formData.img.trim()) {
      alert('Please provide at least a Product Name and Image URL.');
      return;
    }
    const finalSizes =
      addSelectedSizes.length > 0
        ? addSelectedSizes
        : (GENDER_SIZE_PRESETS[formData.gender] as string[]);
    const variants = finalSizes.map((size) => ({
      size,
      stock: Math.max(0, Number(addSizeStocks[size]) || 0),
    }));
    const additionalImages: string[] = [
      formData.additionalImg1,
      formData.additionalImg2,
      formData.additionalImg3,
      formData.additionalImg4,
    ]
      .map((s) => s.trim())
      .filter(Boolean);

    const newProd: NewProductInput = {
      name: formData.name.trim(),
      category: formData.category,
      subcategory: formData.subcategory.trim() || undefined,
      gender: formData.gender,
      tag: formData.tag.trim() || 'New Launch',
      price: Number(formData.price) > 0 ? Number(formData.price) : 2495,
      originalPrice:
        Number(formData.originalPrice) > 0
          ? Number(formData.originalPrice)
          : (Number(formData.price) > 0 ? Number(formData.price) : 2495) + 1500,
      img: formData.img.trim(),
      additionalImages,
      description:
        formData.description.trim() ||
        'Engineered for maximum comfort with traditional craftsmanship and ergonomic memory foam footbed.',
      story:
        formData.story.trim() ||
        `Handcrafted by generational artisans in ${formData.artisanRegion}. Built for modern celebrations.`,
      upperMaterial: formData.upperMaterial.trim() || 'Handcrafted Premium Upper',
      soleMaterial: formData.soleMaterial.trim() || 'Durable Anti-Skid Grip Sole',
      insoleType: formData.insoleType.trim() || 'Ortho-Cushion Double Memory Foam',
      idealFor: formData.idealFor.trim() || 'Daily Wear, Celebrations & Festive Events',
      artisanRegion: formData.artisanRegion.trim() || 'Jaipur, Rajasthan',
      sizes: finalSizes,
      variants,
      arModelGlb: formData.arModelGlb ? formData.arModelGlb.trim() : undefined,
      ...parseExtraProductDetails(formData),
      isActive: true,
    };

    addProduct(newProd);
    logAdminActivity({
      actorEmail: adminUser,
      actionType: 'CATALOG_MUTATION',
      entityType: 'product',
      entityId: newProd.name,
      actionSummary: `Added new product "${newProd.name}" (₹${newProd.price})`,
      details: { category: newProd.category, price: newProd.price },
    });
    setIsAddModalOpen(false);
    showToast(`"${formData.name}" added to catalog!`);
    setFormData({
      name: '',
      category: CATEGORIES[0],
      subcategory: getSubcategoriesForCategory(CATEGORIES[0])[0] || '',
      gender: 'Unisex',
      tag: 'New Drop',
      price: 2995,
      originalPrice: 4495,
      description: '',
      story: '',
      upperMaterial: '',
      soleMaterial: '',
      insoleType: '',
      idealFor: '',
      artisanRegion: 'Jaipur, Rajasthan',
      img: '',
      additionalImg1: '',
      additionalImg2: '',
      additionalImg3: '',
      additionalImg4: '',
      arModelGlb: '',
      isWaterproof: false,
      craftNote: '',
      materialsNote: '',
      stylingTitle1: '',
      stylingDesc1: '',
      stylingTitle2: '',
      stylingDesc2: '',
      stylingTitle3: '',
      stylingDesc3: '',
      careInstructionsText: '',
    });
  };

  // ─── Edit Product ────────────────────────────────────────────────────────────
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<ProductFormData>({
    name: '',
    category: CATEGORIES[0],
    subcategory: '',
    gender: 'Unisex' as ProductGender,
    tag: '',
    price: 0,
    originalPrice: 0,
    description: '',
    story: '',
    upperMaterial: '',
    soleMaterial: '',
    insoleType: '',
    idealFor: '',
    artisanRegion: '',
    img: '',
    additionalImg1: '',
    additionalImg2: '',
    additionalImg3: '',
    additionalImg4: '',
    arModelGlb: '',
    isWaterproof: false,
    craftNote: '',
    materialsNote: '',
    stylingTitle1: '',
    stylingDesc1: '',
    stylingTitle2: '',
    stylingDesc2: '',
    stylingTitle3: '',
    stylingDesc3: '',
    careInstructionsText: '',
  });
  const [editSelectedSizes, setEditSelectedSizes] = useState<string[]>([]);
  const [editSizeStocks, setEditSizeStocks] = useState<Record<string, number>>({});

  const handleOpenEditModal = (prod: Product) => {
    setEditingProductId(prod.id);
    const addImages = prod.additionalImages || [];
    const existingSizes =
      prod.sizes && prod.sizes.length > 0
        ? prod.sizes
        : prod.variants?.map((v) => v.size) || (GENDER_SIZE_PRESETS[prod.gender || 'Unisex'] as string[]);
    setEditSelectedSizes(existingSizes);

    const stocks: Record<string, number> = {};
    ALL_ADMIN_SIZES.forEach((sz) => {
      const match = prod.variants?.find((v) => v.size === sz);
      stocks[sz] = match ? match.stock : 0;
    });
    prod.variants?.forEach((v) => {
      stocks[v.size] = v.stock;
    });
    setEditSizeStocks(stocks);

    setEditFormData({
      name: prod.name,
      category: prod.category,
      subcategory: prod.subcategory || getSubcategoriesForCategory(prod.category)[0] || '',
      gender: prod.gender || 'Unisex',
      tag: prod.tag || '',
      price: prod.price,
      originalPrice: prod.originalPrice || prod.price,
      description: prod.description || '',
      story: prod.story || '',
      upperMaterial: prod.upperMaterial || '',
      soleMaterial: prod.soleMaterial || '',
      insoleType: prod.insoleType || '',
      idealFor: prod.idealFor || '',
      artisanRegion: prod.artisanRegion || '',
      img: prod.img,
      additionalImg1: addImages[0] || '',
      additionalImg2: addImages[1] || '',
      additionalImg3: addImages[2] || '',
      additionalImg4: addImages[3] || '',
      arModelGlb: prod.arModelGlb || '',
      isWaterproof: Boolean(prod.isWaterproof),
      craftNote: prod.craftNote || '',
      materialsNote: prod.materialsNote || '',
      stylingTitle1: prod.stylingTips?.[0]?.title || '',
      stylingDesc1: prod.stylingTips?.[0]?.description || '',
      stylingTitle2: prod.stylingTips?.[1]?.title || '',
      stylingDesc2: prod.stylingTips?.[1]?.description || '',
      stylingTitle3: prod.stylingTips?.[2]?.title || '',
      stylingDesc3: prod.stylingTips?.[2]?.description || '',
      careInstructionsText: prod.careInstructions?.join('\n') || '',
    });
    setIsEditModalOpen(true);
  };

  const handleEditProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!can('catalog.manage')) {
      denied('editing products');
      return;
    }
    if (!editingProductId || !editFormData.name.trim() || !editFormData.img.trim()) {
      alert('Please provide product name and image URL.');
      return;
    }
    const finalSizes =
      editSelectedSizes.length > 0
        ? editSelectedSizes
        : (GENDER_SIZE_PRESETS[editFormData.gender] as string[]);
    const variants = finalSizes.map((size) => ({
      size,
      stock: Math.max(0, Number(editSizeStocks[size]) || 0),
    }));
    const additionalImages = [
      editFormData.additionalImg1,
      editFormData.additionalImg2,
      editFormData.additionalImg3,
      editFormData.additionalImg4,
    ]
      .map((s) => s.trim())
      .filter(Boolean);

    updateProduct(editingProductId, {
      name: editFormData.name.trim(),
      category: editFormData.category,
      subcategory: editFormData.subcategory.trim() || undefined,
      gender: editFormData.gender,
      tag: editFormData.tag.trim(),
      price: Number(editFormData.price) > 0 ? Number(editFormData.price) : 2495,
      originalPrice:
        Number(editFormData.originalPrice) > 0
          ? Number(editFormData.originalPrice)
          : Number(editFormData.price) > 0
            ? Number(editFormData.price)
            : 2495,
      description: editFormData.description.trim(),
      story: editFormData.story.trim(),
      upperMaterial: editFormData.upperMaterial.trim(),
      soleMaterial: editFormData.soleMaterial.trim(),
      insoleType: editFormData.insoleType.trim(),
      idealFor: editFormData.idealFor.trim(),
      artisanRegion: editFormData.artisanRegion.trim(),
      img: editFormData.img.trim(),
      additionalImages,
      arModelGlb: editFormData.arModelGlb ? editFormData.arModelGlb.trim() : undefined,
      ...parseExtraProductDetails(editFormData),
      sizes: finalSizes,
      variants,
    });
    setIsEditModalOpen(false);
    setEditingProductId(null);
    logAdminActivity({
      actorEmail: adminUser,
      actionType: 'CATALOG_MUTATION',
      entityType: 'product',
      entityId: editingProductId,
      actionSummary: `Updated product details & variants for "${editFormData.name}"`,
      details: { price: Number(editFormData.price) || 2495 },
    });
    showToast(`"${editFormData.name}" updated successfully.`);
  };

  // ─── Hero Banner Modal State ────────────────────────────────────────────────
  const [isBannerModalOpen, setIsBannerModalOpen] = useState(false);
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerPage, setBannerPage] = useState('home');
  const [bannerFormData, setBannerFormData] = useState<BannerFormData>(() => emptyBannerForm('home'));

  const handleOpenAddBannerModal = () => {
    setEditingBannerId(null);
    setBannerFormData(emptyBannerForm(bannerPage));
    setIsBannerModalOpen(true);
  };

  const handleOpenEditBannerModal = (slide: HeroSlide) => {
    setEditingBannerId(slide.id);
    setBannerFormData({
      page: slide.page || 'home',
      scriptText: slide.scriptText || '',
      title: slide.title || '',
      subtitle: slide.subtitle || '',
      ctaText: slide.ctaText || '',
      to: slide.to ?? '',
      img: slide.img || '',
      imgWebp: slide.imgWebp || '',
      mobileImg: slide.mobileImg || '',
      mobileImgWebp: slide.mobileImgWebp || '',
      alt: slide.alt || slide.title || '',
      isFullBanner: slide.isFullBanner ?? true,
      isActive: slide.isActive ?? true,
    });
    setIsBannerModalOpen(true);
  };

  const handleBannerFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerFormData.img.trim()) {
      alert('Please provide at least a Desktop Banner image URL.');
      return;
    }
    const page = bannerFormData.page;
    const fields = {
      page,
      scriptText: bannerFormData.scriptText.trim() || undefined,
      title: bannerFormData.title.trim() || undefined,
      subtitle: bannerFormData.subtitle.trim() || undefined,
      ctaText: bannerFormData.ctaText.trim() || undefined,
      // The homepage carousel always links somewhere; other pages may show a banner with no link.
      to: bannerFormData.to.trim() || (page === 'home' ? '/collections' : ''),
      img: bannerFormData.img.trim(),
      imgWebp: bannerFormData.imgWebp.trim() || undefined,
      mobileImg: bannerFormData.mobileImg.trim() || undefined,
      mobileImgWebp: bannerFormData.mobileImgWebp.trim() || undefined,
      alt: bannerFormData.alt.trim() || bannerFormData.title.trim() || 'Hero Banner Promotion',
      isFullBanner: bannerFormData.isFullBanner,
      isActive: bannerFormData.isActive,
    };

    if (editingBannerId) {
      updateHeroSlide(editingBannerId, fields);
      showToast('Hero banner updated successfully.');
    } else {
      addHeroSlide(fields);
      showToast('New hero banner added!');
    }
    setIsBannerModalOpen(false);
    setEditingBannerId(null);
  };

  // ─── If not signed in, show Login Page ──────────────────────────────────────
  if (!access) {
    return (
      <AdminLoginPage
        mode={authMode}
        view={loginView}
        setView={(v) => {
          const leavingPending = loginView === 'two_factor' || loginView === 'enroll_2fa';
          if (v !== 'two_factor' && v !== 'enroll_2fa') pendingMemberRef.current = null;
          if (leavingPending && v === 'signin' && authMode === 'rbac') void signOutAdmin();
          setLoginView(v);
        }}
        onSignIn={handleSignIn}
        onVerify2FA={handleVerify2FA}
        onStartEnroll={handleStartEnroll}
        onConfirmEnroll={handleConfirmEnroll}
        onSignUp={signUpAdmin}
        onResetPassword={sendAdminPasswordReset}
        onSetNewPassword={handleSetNewPassword}
        onBack={() => navigate('/')}
      />
    );
  }

  const canViewOrders = can('orders.view') || can('orders.manage');
  const canViewSecurity = can('security.view') || can('security.manage');
  const allNavItems: (AdminNavItem & { allowed: boolean })[] = [
    { id: 'dashboard', label: 'Dashboard', icon: 'briefcase', path: '/admin/dashboard', allowed: can('dashboard.view') },
    { id: 'catalog', label: 'Products', icon: 'running', path: '/admin/products', count: products.length, allowed: can('catalog.manage') },
    { id: 'categories', label: 'Categories', icon: 'category', path: '/admin/categories', allowed: can('catalog.manage') || can('footer.manage') || access.isSuper },
    { id: 'orders', label: 'Orders', icon: 'shopping_bag', path: '/admin/orders', count: orders.length, allowed: canViewOrders },
    { id: 'delivery', label: 'Delivery Charges', icon: 'truck', path: '/admin/delivery', allowed: can('orders.manage') || can('footer.manage') || access.isSuper },
    { id: 'returns', label: 'Size Exchanges (36h)', icon: 'package', path: '/admin/returns', allowed: can('returns.manage') },
    { id: 'coupons', label: 'Coupons', icon: 'tag', path: '/admin/coupons', allowed: can('coupons.manage') },
    { id: 'banners', label: 'Hero Banners', icon: 'lifestyle', path: '/admin/banners', count: heroSlides.length, allowed: can('banners.manage') },
    { id: 'footer', label: 'Footer CMS', icon: 'edit', path: '/admin/footer', allowed: can('footer.manage') },
    { id: 'faqs', label: 'FAQs', icon: 'help_circle', path: '/admin/faqs', allowed: can('faqs.manage') || can('footer.manage') || access.isSuper },
    { id: 'size-guide', label: 'Size Guide', icon: 'ruler', path: '/admin/size-guide', allowed: can('catalog.manage') || can('footer.manage') || access.isSuper },
    { id: 'reviews', label: 'Reviews', icon: 'star', path: '/admin/reviews', allowed: can('catalog.manage') || can('footer.manage') || access.isSuper },
    { id: 'finance', label: 'Finance', icon: 'card', path: '/admin/finance', allowed: can('finance.view') },
    { id: 'security', label: 'Security & Logs', icon: 'shield', path: '/admin/security', allowed: canViewSecurity },
    { id: 'team', label: 'Team & Roles', icon: 'person', path: '/admin/team', allowed: access.isSuper && access.mode === 'rbac' },
    { id: 'account', label: 'My Account', icon: 'lock', path: '/admin/account', allowed: access.mode === 'rbac' },
  ];
  const navItems: AdminNavItem[] = allNavItems.filter((item) => item.allowed);
  const homePath = navItems[0]?.path || '/admin/dashboard';
  const guard = (allowed: boolean, what: string, element: React.ReactNode) =>
    allowed ? element : <NoAccessPanel what={what} />;
  const dashboardElement = can('dashboard.view') ? (
    <DashboardSection
      products={products}
      orders={orders}
      metrics={metrics}
      onViewCatalog={() => navigate('/admin/products')}
    />
  ) : navItems.length > 0 ? (
    <Navigate to={homePath} replace />
  ) : (
    <NoAccessPanel what="any section yet" />
  );

  return (
    <AdminAccessProvider value={access}>
    <div className="min-h-screen bg-gray-50 flex font-sans">
      <SeoHead
        title="Admin | CraftYourSole"
        description="CraftYourSole internal catalog and order management portal."
        canonicalPath={location.pathname}
        noindex
      />

      {/* Sidebar Navigation */}
      <AdminSidebar
        navItems={navItems}
        activeSection={activeSection}
        sidebarCollapsed={sidebarCollapsed}
        setSidebarCollapsed={setSidebarCollapsed}
        adminUser={member?.displayName || adminUser}
        adminRoleLabel={ROLE_LABELS[access.member.role]}
        onLogout={handleAdminLogout}
        onAddProduct={
          can('catalog.manage')
            ? () => {
                navigate('/admin/products');
                setIsAddModalOpen(true);
              }
            : undefined
        }
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <AdminHeader
          activeSection={activeSection}
          productsCount={products.length}
          ordersCount={orders.length}
          heroSlidesCount={heroSlides.length}
          activeHeroSlidesCount={activeHeroSlides.length}
          totalRevenue={metrics.totalRevenue}
          showRevenue={can('finance.view') || can('dashboard.view')}
          maintenanceMode={maintenanceMode}
          onToggleMaintenanceMode={can('system.maintenance') ? handleToggleMaintenanceMode : undefined}
          onNavigateHome={() => navigate('/')}
        />

        <main className="flex-1 p-6 overflow-auto">
          {/* Toast Notification */}
          {successToast && (
            <div className="mb-5 flex items-center justify-between gap-3 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl shadow-sm text-sm font-medium">
              <div className="flex items-center gap-2">
                <span className="text-emerald-600 font-bold">✓</span>
                {successToast}
              </div>
              <button
                onClick={() => setSuccessToast(null)}
                className="text-emerald-600 hover:text-emerald-900 cursor-pointer font-bold"
              >
                ✕
              </button>
            </div>
          )}

          {/* Sub-Routes Section Views */}
          <Routes>
            <Route index element={dashboardElement} />
            <Route path="dashboard" element={dashboardElement} />
            <Route
              path="products"
              element={guard(
                can('catalog.manage'),
                'Products',
                <CatalogSection
                  products={products}
                  onEdit={handleOpenEditModal}
                  onDelete={(id, name) => {
                    if (!can('catalog.delete')) {
                      denied('deleting products');
                      return;
                    }
                    deleteProduct(id);
                    showToast(`Removed "${name}".`);
                  }}
                  onToggleStatus={toggleProductStatus}
                  onReset={() => {
                    if (!can('catalog.delete')) {
                      denied('resetting the catalog');
                      return;
                    }
                    resetToDefaultCatalog();
                  }}
                  onAdd={() => setIsAddModalOpen(true)}
                  showToast={showToast}
                />
              )}
            />
            <Route path="catalog" element={<Navigate to="/admin/products" replace />} />
            <Route
              path="categories"
              element={guard(
                can('catalog.manage') || can('footer.manage') || access.isSuper,
                'Categories',
                <CategoriesSection showToast={showToast} />
              )}
            />
            <Route
              path="orders"
              element={guard(
                canViewOrders,
                'Orders',
                <OrdersSection
                  orders={orders}
                  onUpdateStatus={(...args) => {
                    if (!can('orders.manage')) {
                      denied('changing orders');
                      return;
                    }
                    return updateOrderStatus(...args);
                  }}
                  onUpdateDelivery={(...args) => {
                    if (!can('orders.manage')) {
                      denied('editing order delivery charges');
                      return;
                    }
                    return updateOrderDelivery(...args);
                  }}
                  onClearAll={() => {
                    if (!access.isSuper) {
                      denied('clearing all orders');
                      return;
                    }
                    clearAllOrders();
                  }}
                  showToast={showToast}
                />
              )}
            />
            <Route
              path="delivery"
              element={guard(
                can('orders.manage') || can('footer.manage') || access.isSuper,
                'Delivery Charges',
                <DeliverySection showToast={showToast} />
              )}
            />
            <Route
              path="returns"
              element={guard(can('returns.manage'), 'Size Exchanges', <ReturnsSection showToast={showToast} />)}
            />
            <Route
              path="coupons"
              element={guard(can('coupons.manage'), 'Coupons', <CouponsSection showToast={showToast} />)}
            />
            <Route
              path="banners"
              element={guard(
                can('banners.manage'),
                'Hero Banners',
                <BannersSection
                  page={bannerPage}
                  onPageChange={setBannerPage}
                  getPageSlides={getHeroPageSlides}
                  pageColumnReady={heroPageColumnReady}
                  onMove={(idx, dir) => moveHeroSlide(bannerPage, idx, dir)}
                  onToggleActive={toggleHeroSlideActive}
                  onEdit={handleOpenEditBannerModal}
                  onDelete={deleteHeroSlide}
                  onAdd={handleOpenAddBannerModal}
                  onReset={() => resetHeroPage(bannerPage)}
                  genderCards={genderCards}
                  onUpdateGenderCard={updateGenderCard}
                  onResetGenderCards={resetGenderCards}
                  menCategoryCards={menCategoryCards}
                  onUpdateMenCategoryCard={updateMenCategoryCard}
                  onResetMenCategoryCards={resetMenCategoryCards}
                  showToast={showToast}
                />
              )}
            />
            <Route
              path="footer"
              element={guard(can('footer.manage'), 'Footer CMS', <FooterSection showToast={showToast} />)}
            />
            <Route
              path="faqs"
              element={guard(
                can('faqs.manage') || can('footer.manage') || access.isSuper,
                'FAQs',
                <FaqsSection showToast={showToast} />
              )}
            />
            <Route
              path="size-guide"
              element={guard(
                can('catalog.manage') || can('footer.manage') || access.isSuper,
                'Size Guide',
                <SizeGuideSection showToast={showToast} />
              )}
            />
            <Route
              path="reviews"
              element={guard(
                can('catalog.manage') || can('footer.manage') || access.isSuper,
                'Product Reviews',
                <ReviewsSection showToast={showToast} />
              )}
            />
            <Route
              path="security"
              element={guard(
                canViewSecurity,
                'Security & Logs',
                <SecuritySection showToast={showToast} canManage={can('security.manage')} />
              )}
            />
            <Route
              path="finance"
              element={guard(can('finance.view'), 'Finance', <FinanceSection showToast={showToast} />)}
            />
            <Route
              path="team"
              element={guard(
                access.isSuper && access.mode === 'rbac',
                'Team & Roles',
                <TeamSection showToast={showToast} />
              )}
            />
            <Route
              path="account"
              element={guard(access.mode === 'rbac', 'My Account', <AccountSection showToast={showToast} />)}
            />
            <Route path="*" element={<Navigate to={homePath} replace />} />
          </Routes>
        </main>
      </div>

      {/* Modal: Add Product */}
      <AddProductModal
        isOpen={isAddModalOpen}
        formData={formData}
        setFormData={setFormData}
        selectedSizes={addSelectedSizes}
        setSelectedSizes={setAddSelectedSizes}
        sizeStocks={addSizeStocks}
        setSizeStocks={setAddSizeStocks}
        onSubmit={handleAddProductSubmit}
        onClose={() => setIsAddModalOpen(false)}
      />

      {/* Modal: Edit Product */}
      <EditProductModal
        isOpen={isEditModalOpen}
        formData={editFormData}
        setFormData={setEditFormData}
        selectedSizes={editSelectedSizes}
        setSelectedSizes={setEditSelectedSizes}
        sizeStocks={editSizeStocks}
        setSizeStocks={setEditSizeStocks}
        onSubmit={handleEditProductSubmit}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingProductId(null);
        }}
      />

      {/* Modal: Add / Edit Banner */}
      <BannerFormModal
        isOpen={isBannerModalOpen}
        editingBannerId={editingBannerId}
        bannerFormData={bannerFormData}
        setBannerFormData={setBannerFormData}
        onSubmit={handleBannerFormSubmit}
        onClose={() => {
          setIsBannerModalOpen(false);
          setEditingBannerId(null);
        }}
      />
    </div>
    </AdminAccessProvider>
  );
}

// ─── Auth helpers ───────────────────────────────────────────────────────────────
const TWO_FA_PASSED_KEY = 'craftyoursole_admin_2fa_passed';

function isRecoveryRedirect(): boolean {
  try {
    return /type=recovery/.test(window.location.hash) || /type=recovery/.test(window.location.search);
  } catch {
    return false;
  }
}

function clearRecoveryFromUrl() {
  try {
    window.history.replaceState(null, '', window.location.pathname);
  } catch {
    // ignore
  }
}

function legacyMember(email: string): AdminMember {
  return { email, role: 'super_admin', permissions: [], isActive: true, displayName: null };
}

function readLegacySession(): string | null {
  try {
    const authorized =
      sessionStorage.getItem('craftyoursole_admin_authorized') === 'true' ||
      localStorage.getItem('craftyoursole_admin_authorized') === 'true';
    if (!authorized) return null;
    return (
      sessionStorage.getItem('craftyoursole_admin_user') ||
      localStorage.getItem('craftyoursole_admin_user') ||
      'admin@craftyoursole.in'
    );
  } catch {
    return null;
  }
}

/**
 * Old shared login. Only used until the RBAC migration is installed in Supabase;
 * after that every admin signs in with their own account.
 */
function checkLegacyCredentials(user: string, password: string): string | null {
  const expectedUser = (import.meta.env.VITE_ADMIN_USER || 'admin@craftyoursole.in').trim().toLowerCase();
  const expectedPass =
    import.meta.env.VITE_ADMIN_PASSWORD || import.meta.env.VITE_ADMIN_PASSCODE || 'craftyoursole2026';
  const enteredUser = user.trim().toLowerCase();
  const isUserValid =
    enteredUser === expectedUser || enteredUser === 'admin' || enteredUser === 'admin@craftyoursole.in';
  return isUserValid && password.trim() === expectedPass ? enteredUser : null;
}
