import { createClient } from '@supabase/supabase-js';
import type { Order, OrderItem } from '../types/order';
import type { Product, NewProductInput, ProductGender, ProductStylingTip } from '../types/product';
import type { HeroSlide } from '../context/HeroContext';
import type { FooterContent } from '../types/footer';
import type { FaqItem, NewFaqInput } from '../types/faq';
import type { NavSection, NewCategoryInput, StoreCategoryItem } from '../types/category';
import {
  sanitizeSoleCoinRatePercent,
  writeLocalSoleCoinRatePercent,
  type CustomerRewardsSummary,
  type RewardTransaction,
} from '../types/rewards';
import {
  mergeReviewsStores,
  readLocalReviewsStore,
  sanitizeReviewsStore,
  writeLocalReviewsStore,
  type ProductReviewsStore,
} from './reviewsStore';
import type { ProductReview } from '../types/product';
import type {
  NewSizeGuideEntryInput,
  SizeGuideCategorySettingsInput,
  SizeGuideEntry,
} from '../constants/sizeGuide';
import { sanitizeDeliverySettings, type DeliverySettings } from '../types/delivery';
import { normalizeGenderCards, type GenderCategoryCard } from '../constants/genderCards';
import {
  normalizeMenCategoryCards,
  type CuratedMenCategoryCard,
} from '../constants/menCategoryCards';

export interface AdminCoupon {
  id: string;
  code: string;
  discountType: 'PERCENT' | 'FLAT';
  value: number;
  minOrderValue: number;
  isActive: boolean;
  expiryDate?: string | null;
  createdAt: string;
}

export interface ReturnExchangeItem {
  id: string;
  requestNumber: string;
  orderNumber: string;
  productName: string;
  oldSize: string;
  requestedSize: string;
  reason: string;
  status: 'SCHEDULED_PICKUP' | 'IN_TRANSIT' | 'COMPLETED' | 'REJECTED';
  customerEmail?: string | null;
  createdAt: string;
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  supabaseUrl.startsWith('https://') &&
  !supabaseUrl.includes('YOUR_SUPABASE')
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AR_MODELS_LOCAL_KEY = 'craftyoursole_product_ar_models';
const AR_MODELS_SETTING_KEY = 'product_ar_models';
const DETAILS_LOCAL_KEY = 'craftyoursole_product_details_overrides';
const DETAILS_SETTING_KEY = 'product_details_overrides';

export interface ProductExtraDetails {
  isWaterproof?: boolean;
  craftNote?: string;
  materialsNote?: string;
  stylingTips?: ProductStylingTip[];
  careInstructions?: string[];
}

function hasExtraProductDetails(details?: ProductExtraDetails | null): details is ProductExtraDetails {
  return Boolean(
    details &&
      (typeof details.isWaterproof === 'boolean' ||
        details.craftNote ||
        details.materialsNote ||
        (details.stylingTips && details.stylingTips.length > 0) ||
        (details.careInstructions && details.careInstructions.length > 0))
  );
}

export function readLocalProductDetailsMap(): Record<string, ProductExtraDetails> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(DETAILS_LOCAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, ProductExtraDetails>) : {};
  } catch {
    return {};
  }
}

export function writeLocalProductDetailsEntry(
  keys: string[],
  details?: ProductExtraDetails | null
): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readLocalProductDetailsMap();
    const hasValues = hasExtraProductDetails(details);
    for (const k of keys) {
      if (!k) continue;
      if (hasValues && details) {
        map[k] = details;
      } else {
        delete map[k];
      }
    }
    localStorage.setItem(DETAILS_LOCAL_KEY, JSON.stringify(map));
  } catch {
    // ignore localStorage quota errors
  }
}

async function getRemoteProductDetailsMapFromSupabase(): Promise<Record<string, ProductExtraDetails>> {
  if (!supabase) return {};
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', DETAILS_SETTING_KEY)
      .maybeSingle();
    if (error || !data?.value || typeof data.value !== 'object') return {};
    return data.value as Record<string, ProductExtraDetails>;
  } catch {
    return {};
  }
}

async function saveProductDetailsMapToSupabase(
  keys: string[],
  details?: ProductExtraDetails | null
): Promise<void> {
  writeLocalProductDetailsEntry(keys, details);
  if (!supabase) return;
  try {
    const existing = await getRemoteProductDetailsMapFromSupabase();
    const next: Record<string, ProductExtraDetails> = { ...existing };
    const hasValues = hasExtraProductDetails(details);
    for (const k of keys) {
      if (!k) continue;
      if (hasValues && details) {
        next[k] = details;
      } else {
        delete next[k];
      }
    }
    await supabase.from('site_settings').upsert(
      {
        key: DETAILS_SETTING_KEY,
        value: next,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
  } catch {
    // non-fatal fallback
  }
}

export function readLocalArModelMap(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(AR_MODELS_LOCAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function writeLocalArModelEntry(keys: string[], glbUrl?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readLocalArModelMap();
    for (const k of keys) {
      if (!k) continue;
      if (glbUrl && glbUrl.trim()) {
        map[k] = glbUrl.trim();
      } else {
        delete map[k];
      }
    }
    localStorage.setItem(AR_MODELS_LOCAL_KEY, JSON.stringify(map));
  } catch {
    // ignore localStorage quota errors
  }
}

async function getRemoteArModelMapFromSupabase(): Promise<Record<string, string>> {
  if (!supabase) return {};
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', AR_MODELS_SETTING_KEY)
      .maybeSingle();
    if (error || !data?.value || typeof data.value !== 'object') return {};
    return data.value as Record<string, string>;
  } catch {
    return {};
  }
}

async function saveArModelMapToSupabase(keys: string[], glbUrl?: string): Promise<void> {
  writeLocalArModelEntry(keys, glbUrl);
  if (!supabase) return;
  try {
    const existing = await getRemoteArModelMapFromSupabase();
    const next: Record<string, string> = { ...existing };
    for (const k of keys) {
      if (!k) continue;
      if (glbUrl && glbUrl.trim()) {
        next[k] = glbUrl.trim();
      } else {
        delete next[k];
      }
    }
    await supabase.from('site_settings').upsert(
      {
        key: AR_MODELS_SETTING_KEY,
        value: next,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
  } catch {
    // non-fatal fallback
  }
}

/**
 * Resolves a product's UUID from either a direct UUID, a slug, or a name.
 */
async function resolveProductId(idOrSlug: string): Promise<string | null> {
  if (!supabase) return null;
  if (UUID_REGEX.test(idOrSlug)) {
    return idOrSlug;
  }
  const cleanId = idOrSlug.split('-')[0];
  const { data } = await supabase
    .from('products')
    .select('id')
    .or(`slug.eq.${idOrSlug},slug.eq.${cleanId},name.eq.${idOrSlug}`)
    .maybeSingle();

  return data?.id || null;
}

/**
 * Fetch active products from Supabase with their size variant inventory
 */
export async function getProductsFromSupabase(): Promise<Product[]> {
  if (!supabase) return [];
  try {
    const [{ data, error }, remoteArMap, remoteDetailsMap] = await Promise.all([
      supabase
        .from('products')
        .select('*, product_variants(size, stock)')
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      getRemoteArModelMapFromSupabase(),
      getRemoteProductDetailsMapFromSupabase(),
    ]);

    if (error) {
      console.warn('[Supabase] Products query error:', error.message);
      return [];
    }

    if (!data) return [];

    const localArMap = readLocalArModelMap();
    const localDetailsMap = readLocalProductDetailsMap();

    return data.map((item: Record<string, unknown>) => {
      const rawVariants = Array.isArray(item.product_variants) ? item.product_variants : [];
      const variants = rawVariants.map((v: Record<string, unknown>) => ({
        size: String(v.size || ''),
        stock: Number(v.stock || 0),
      }));
      const idStr = String(item.id);
      const slugStr = String(item.slug);
      const mappedArGlb =
        (item.ar_model_glb ? String(item.ar_model_glb) : undefined) ||
        remoteArMap[idStr] ||
        remoteArMap[slugStr] ||
        localArMap[idStr] ||
        localArMap[slugStr];
      const extraDetails =
        remoteDetailsMap[idStr] ||
        remoteDetailsMap[slugStr] ||
        localDetailsMap[idStr] ||
        localDetailsMap[slugStr];

      return {
        id: idStr,
        slug: slugStr,
        name: String(item.name),
        category: String(item.category),
        subcategory: item.subcategory ? String(item.subcategory) : undefined,
        gender: (item.gender as ProductGender) || 'Unisex',
        tag: item.tag ? String(item.tag) : undefined,
        price: Number(item.price),
        originalPrice: Number(item.original_price || item.price),
        rating: Number(item.rating || 5.0),
        reviewsCount: Number(item.reviews_count || 0),
        img: String(item.img),
        additionalImages: Array.isArray(item.additional_images) ? (item.additional_images as string[]) : [],
        description: String(item.description || ''),
        story: String(item.story || ''),
        isWaterproof:
          typeof extraDetails?.isWaterproof === 'boolean'
            ? extraDetails.isWaterproof
            : typeof item.is_waterproof === 'boolean'
              ? item.is_waterproof
              : undefined,
        craftNote: extraDetails?.craftNote,
        materialsNote: extraDetails?.materialsNote,
        stylingTips: extraDetails?.stylingTips,
        careInstructions: extraDetails?.careInstructions,
        upperMaterial: String(item.upper_material || 'Full-Grain Vegan Leather'),
        soleMaterial: String(item.sole_material || 'TPR Anti-Skid Rubber'),
        insoleType: String(item.insole_type || 'Orthopedic Memory Foam'),
        idealFor: String(item.ideal_for || 'Festive & Daily Wear'),
        artisanRegion: item.artisan_region ? String(item.artisan_region) : 'Agra & Kolhapur, India',
        sizes: variants.length > 0 ? variants.map((v) => v.size) : ['UK 7', 'UK 8', 'UK 9', 'UK 10'],
        variants,
        arModelGlb: mappedArGlb,
        isActive: Boolean(item.is_active),
        totalSold: Number(item.total_sold || 0),
        createdAt: String(item.created_at || new Date().toISOString()),
      };
    });
  } catch (err) {
    console.warn('[Supabase] getProducts exception:', err);
    return [];
  }
}

/**
 * Insert a new product into Supabase 'products' and seed its size variants
 */
export async function createProductInSupabase(
  input: NewProductInput,
  customSlug?: string
): Promise<Product | null> {
  if (!supabase) return null;
  try {
    const rawSlug = input.name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const slug = customSlug || `${rawSlug}-${Math.floor(1000 + Math.random() * 9000)}`;

    const baseInsertRow = {
      slug,
      name: input.name,
      category: input.category,
      subcategory: input.subcategory || null,
      gender: input.gender || 'Unisex',
      tag: input.tag || null,
      price: input.price,
      original_price: input.originalPrice || input.price,
      rating: 5.0,
      reviews_count: 0,
      img: input.img,
      additional_images: input.additionalImages || [],
      description: input.description,
      story: input.story || '',
      upper_material: input.upperMaterial || 'Full-Grain Vegan Leather',
      sole_material: input.soleMaterial || 'TPR Anti-Skid Rubber',
      insole_type: input.insoleType || 'Orthopedic Memory Foam',
      ideal_for: input.idealFor || 'Festive & Daily Wear',
      artisan_region: input.artisanRegion || 'Agra & Kolhapur, India',
      is_active: input.isActive ?? true,
      total_sold: 0,
    };

    const insertRow = input.arModelGlb
      ? { ...baseInsertRow, ar_model_glb: input.arModelGlb }
      : baseInsertRow;

    let { data: newProd, error } = await supabase
      .from('products')
      .insert([insertRow])
      .select()
      .single();

    if (error && input.arModelGlb && error.message.includes('ar_model_glb')) {
      const retry = await supabase
        .from('products')
        .insert([baseInsertRow])
        .select()
        .single();
      newProd = retry.data;
      error = retry.error;
    }

    if (error || !newProd) {
      console.warn('[Supabase] Create product error:', error?.message);
      return null;
    }

    const rawVariants =
      input.variants && input.variants.length > 0
        ? input.variants
        : input.sizes && input.sizes.length > 0
        ? input.sizes.map((s) => ({ size: s, stock: 20 }))
        : ['UK 7', 'UK 8', 'UK 9', 'UK 10'].map((s) => ({ size: s, stock: 20 }));

    const variantRows = rawVariants.map((v) => ({
      product_id: newProd.id,
      size: v.size,
      stock: Math.max(0, v.stock),
    }));

    const { data: insertedVariants, error: variantError } = await supabase
      .from('product_variants')
      .insert(variantRows)
      .select('size, stock');

    if (variantError) {
      console.warn('[Supabase] Create variants error:', variantError.message);
    }

    const finalVariants = (insertedVariants || variantRows).map((v) => ({
      size: String(v.size),
      stock: Number(v.stock),
    }));

    if (input.arModelGlb) {
      await saveArModelMapToSupabase([String(newProd.id), String(newProd.slug)], input.arModelGlb);
    }

    if (
      typeof input.isWaterproof === 'boolean' ||
      input.craftNote ||
      input.materialsNote ||
      (input.stylingTips && input.stylingTips.length > 0) ||
      (input.careInstructions && input.careInstructions.length > 0)
    ) {
      await saveProductDetailsMapToSupabase([String(newProd.id), String(newProd.slug)], {
        isWaterproof: input.isWaterproof,
        craftNote: input.craftNote,
        materialsNote: input.materialsNote,
        stylingTips: input.stylingTips,
        careInstructions: input.careInstructions,
      });
    }

    return {
      id: String(newProd.id),
      slug: String(newProd.slug),
      name: String(newProd.name),
      category: String(newProd.category),
      subcategory: newProd.subcategory ? String(newProd.subcategory) : undefined,
      gender: (newProd.gender as ProductGender) || 'Unisex',
      tag: newProd.tag ? String(newProd.tag) : undefined,
      price: Number(newProd.price),
      originalPrice: Number(newProd.original_price || newProd.price),
      rating: Number(newProd.rating || 5.0),
      reviewsCount: Number(newProd.reviews_count || 0),
      img: String(newProd.img),
      additionalImages: Array.isArray(newProd.additional_images) ? (newProd.additional_images as string[]) : [],
      description: String(newProd.description || ''),
      story: String(newProd.story || ''),
      isWaterproof: input.isWaterproof,
      craftNote: input.craftNote,
      materialsNote: input.materialsNote,
      stylingTips: input.stylingTips,
      careInstructions: input.careInstructions,
      upperMaterial: String(newProd.upper_material || ''),
      soleMaterial: String(newProd.sole_material || ''),
      insoleType: String(newProd.insole_type || ''),
      idealFor: String(newProd.ideal_for || ''),
      artisanRegion: newProd.artisan_region ? String(newProd.artisan_region) : undefined,
      sizes: finalVariants.map((v) => v.size),
      variants: finalVariants,
      arModelGlb: newProd.ar_model_glb ? String(newProd.ar_model_glb) : input.arModelGlb,
      isActive: Boolean(newProd.is_active),
      totalSold: Number(newProd.total_sold || 0),
      createdAt: String(newProd.created_at || new Date().toISOString()),
    };
  } catch (err) {
    console.warn('[Supabase] createProduct exception:', err);
    return null;
  }
}

/**
 * Update an existing product and its variant inventory in Supabase
 */
export async function updateProductInSupabase(
  id: string,
  updates: Partial<Product>
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const targetId = await resolveProductId(id);
    if (!targetId) {
      console.warn('[Supabase] Could not resolve product ID for update:', id);
      return false;
    }

    const dbUpdates: Record<string, unknown> = {};
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.slug !== undefined) dbUpdates.slug = updates.slug;
    if (updates.category !== undefined) dbUpdates.category = updates.category;
    if (updates.subcategory !== undefined) dbUpdates.subcategory = updates.subcategory;
    if (updates.gender !== undefined) dbUpdates.gender = updates.gender;
    if (updates.tag !== undefined) dbUpdates.tag = updates.tag;
    if (updates.price !== undefined) dbUpdates.price = updates.price;
    if (updates.originalPrice !== undefined) dbUpdates.original_price = updates.originalPrice;
    if (updates.rating !== undefined) dbUpdates.rating = updates.rating;
    if (updates.reviewsCount !== undefined) dbUpdates.reviews_count = updates.reviewsCount;
    if (updates.img !== undefined) dbUpdates.img = updates.img;
    if (updates.additionalImages !== undefined) dbUpdates.additional_images = updates.additionalImages;
    if (updates.description !== undefined) dbUpdates.description = updates.description;
    if (updates.story !== undefined) dbUpdates.story = updates.story;
    if (updates.upperMaterial !== undefined) dbUpdates.upper_material = updates.upperMaterial;
    if (updates.soleMaterial !== undefined) dbUpdates.sole_material = updates.soleMaterial;
    if (updates.insoleType !== undefined) dbUpdates.insole_type = updates.insoleType;
    if (updates.idealFor !== undefined) dbUpdates.ideal_for = updates.idealFor;
    if (updates.artisanRegion !== undefined) dbUpdates.artisan_region = updates.artisanRegion;
    if ('arModelGlb' in updates) dbUpdates.ar_model_glb = updates.arModelGlb || null;
    if (updates.isActive !== undefined) dbUpdates.is_active = updates.isActive;
    if (updates.totalSold !== undefined) dbUpdates.total_sold = updates.totalSold;

    if (Object.keys(dbUpdates).length > 0) {
      let { error } = await supabase
        .from('products')
        .update(dbUpdates)
        .eq('id', targetId);

      if (error && 'ar_model_glb' in dbUpdates && error.message.includes('ar_model_glb')) {
        const { ar_model_glb: _omit, ...fallbackUpdates } = dbUpdates;
        void _omit;
        if (Object.keys(fallbackUpdates).length > 0) {
          const retry = await supabase
            .from('products')
            .update(fallbackUpdates)
            .eq('id', targetId);
          error = retry.error;
        } else {
          error = null;
        }
      }

      if (error) {
        console.warn('[Supabase] Update product error:', error.message);
        return false;
      }
    }

    // Sync variants if provided (upsert active sizes and remove unchecked/renamed sizes)
    if (updates.variants) {
      const activeSizeSet = new Set(updates.variants.map((v) => v.size));
      if (updates.variants.length > 0) {
        const variantRows = updates.variants.map((v) => ({
          product_id: targetId,
          size: v.size,
          stock: Math.max(0, v.stock),
        }));

        const { error: variantError } = await supabase
          .from('product_variants')
          .upsert(variantRows, { onConflict: 'product_id,size' });

        if (variantError) {
          console.warn('[Supabase] Upsert variants error:', variantError.message);
        }
      }

      const { data: existingVariants } = await supabase
        .from('product_variants')
        .select('size')
        .eq('product_id', targetId);

      const staleSizes = (existingVariants || [])
        .map((row) => String(row.size))
        .filter((sz) => !activeSizeSet.has(sz));

      if (staleSizes.length > 0) {
        await supabase
          .from('product_variants')
          .delete()
          .eq('product_id', targetId)
          .in('size', staleSizes);
      }
    }

    if ('arModelGlb' in updates) {
      await saveArModelMapToSupabase(
        [id, targetId, ...(updates.slug ? [updates.slug] : [])],
        updates.arModelGlb
      );
    }

    if (
      'isWaterproof' in updates ||
      'craftNote' in updates ||
      'materialsNote' in updates ||
      'stylingTips' in updates ||
      'careInstructions' in updates
    ) {
      await saveProductDetailsMapToSupabase(
        [id, targetId, ...(updates.slug ? [updates.slug] : [])],
        {
          isWaterproof: updates.isWaterproof,
          craftNote: updates.craftNote,
          materialsNote: updates.materialsNote,
          stylingTips: updates.stylingTips,
          careInstructions: updates.careInstructions,
        }
      );
    }

    return true;
  } catch (err) {
    console.warn('[Supabase] updateProduct exception:', err);
    return false;
  }
}

/**
 * Delete a product from Supabase (cascades to product_variants)
 */
export async function deleteProductInSupabase(id: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const targetId = await resolveProductId(id);
    if (!targetId) return false;

    const { error } = await supabase.from('products').delete().eq('id', targetId);
    if (error) {
      console.warn('[Supabase] Delete product error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] deleteProduct exception:', err);
    return false;
  }
}

/**
 * Toggle active status of a product in Supabase
 */
export async function toggleProductStatusInSupabase(
  id: string,
  newStatus: boolean
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const targetId = await resolveProductId(id);
    if (!targetId) return false;

    const { error } = await supabase
      .from('products')
      .update({ is_active: newStatus })
      .eq('id', targetId);

    if (error) {
      console.warn('[Supabase] Toggle status error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] toggleProductStatus exception:', err);
    return false;
  }
}

/**
 * Deduct size variant stock & increment total_sold in Supabase on order placement
 */
export async function deductVariantStockInSupabase(
  items: { productId: string; size: string; quantity: number }[]
): Promise<boolean> {
  if (!supabase || items.length === 0) return false;
  try {
    // Preferred: server-side function (works after the Phase 3 lockdown, where
    // customers can no longer edit product rows directly).
    const { error: rpcError } = await supabase.rpc('deduct_stock', { p_items: items });
    if (!rpcError) return true;
    if (!isMissingFunction(rpcError)) {
      console.warn('[Supabase] deduct_stock error:', rpcError.message);
      return false;
    }
    // Fallback for databases that don't have the function yet.
    for (const item of items) {
      const targetId = await resolveProductId(item.productId);
      if (!targetId) continue;

      // Increment total_sold on product
      const { data: prod } = await supabase
        .from('products')
        .select('total_sold')
        .eq('id', targetId)
        .maybeSingle();

      if (prod) {
        await supabase
          .from('products')
          .update({ total_sold: (prod.total_sold || 0) + item.quantity })
          .eq('id', targetId);
      }

      // Decrement variant stock
      const { data: variant } = await supabase
        .from('product_variants')
        .select('stock')
        .eq('product_id', targetId)
        .eq('size', item.size)
        .maybeSingle();

      if (variant) {
        const newStock = Math.max(0, Number(variant.stock) - item.quantity);
        await supabase
          .from('product_variants')
          .update({ stock: newStock })
          .eq('product_id', targetId)
          .eq('size', item.size);
      }
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] deductVariantStock exception:', err);
    return false;
  }
}

/**
 * Save an order to Supabase
 */
export async function saveOrderToSupabase(order: Order): Promise<boolean> {
  if (!supabase) return false;
  try {
    const basePayload = {
      order_number: order.orderNumber,
      customer_name: order.customerName,
      customer_email: order.customerEmail,
      customer_phone: order.customerPhone,
      shipping_address: order.shippingAddress,
      items: order.items,
      subtotal: order.subtotal,
      discount: order.discount,
      shipping_fee: order.shippingFee,
      total_amount: order.totalAmount,
      payment_method: order.paymentMethod,
      payment_status: order.paymentStatus,
      order_status: order.orderStatus,
      estimated_delivery: order.estimatedDelivery,
    };

    const { error } = await supabase.from('orders').insert([
      {
        ...basePayload,
        coins_redeemed: order.coinsRedeemed ?? 0,
        coins_discount: order.coinsDiscount ?? 0,
        coins_earned: order.coinsEarned ?? 0,
        awb_code: order.awbCode ?? null,
        courier_name: order.courierName ?? null,
        tracking_url: order.trackingUrl ?? null,
      },
    ]);

    if (!error) return true;

    // Fallback when optional reward or courier columns are not installed yet
    if (
      /coins_redeemed|coins_discount|coins_earned|awb_code|courier_name|tracking_url/i.test(
        error.message || ''
      ) &&
      (order.coinsRedeemed ?? 0) === 0
    ) {
      const { error: fallbackError } = await supabase.from('orders').insert([basePayload]);
      if (!fallbackError) return true;
      console.warn('[Supabase] Save order fallback error:', fallbackError.message);
      return false;
    }

    console.warn('[Supabase] Save order error:', error.message);
    return false;
  } catch (err) {
    console.warn('[Supabase] saveOrder exception:', err);
    return false;
  }
}

/**
 * Update an order's status and payment status in Supabase
 */
export async function updateOrderStatusInSupabase(
  orderIdOrNumber: string,
  status: string,
  paymentStatus?: string
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const updates: Record<string, unknown> = { order_status: status };
    if (paymentStatus) updates.payment_status = paymentStatus;

    const { error } = await supabase
      .from('orders')
      .update(updates)
      .or(`order_number.eq.${orderIdOrNumber},id.eq.${orderIdOrNumber}`);

    if (error) {
      console.warn('[Supabase] Update order status error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] updateOrderStatus exception:', err);
    return false;
  }
}

/**
 * Update an order's shipping fee, recalculated total amount, and optional ETA in Supabase
 */
export async function updateOrderDeliveryInSupabase(
  orderIdOrNumber: string,
  shippingFee: number,
  totalAmount: number,
  estimatedDelivery?: string
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const updates: Record<string, unknown> = {
      shipping_fee: shippingFee,
      total_amount: totalAmount,
    };
    if (estimatedDelivery !== undefined) {
      updates.estimated_delivery = estimatedDelivery;
    }

    const { error } = await supabase
      .from('orders')
      .update(updates)
      .or(`order_number.eq.${orderIdOrNumber},id.eq.${orderIdOrNumber}`);

    if (error) {
      console.warn('[Supabase] Update order delivery error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] updateOrderDelivery exception:', err);
    return false;
  }
}

/**
 * Validate a promo coupon code from Supabase
 */
export async function validateCouponInSupabase(
  code: string,
  cartTotal: number
): Promise<{ valid: boolean; discountAmount: number; message: string }> {
  if (!supabase) {
    return { valid: false, discountAmount: 0, message: 'Database not connected' };
  }

  try {
    const { data, error } = await supabase
      .from('coupons')
      .select('*')
      .eq('code', code.toUpperCase())
      .eq('is_active', true)
      .single();

    if (error || !data) {
      return { valid: false, discountAmount: 0, message: 'Invalid or inactive coupon code' };
    }

    if (data.min_order_value && cartTotal < data.min_order_value) {
      return {
        valid: false,
        discountAmount: 0,
        message: `Requires minimum order of ₹${data.min_order_value}`,
      };
    }

    let discount = 0;
    if (data.discount_type === 'PERCENT') {
      discount = Math.round((cartTotal * data.value) / 100);
    } else {
      discount = Math.min(data.value, cartTotal);
    }

    return {
      valid: true,
      discountAmount: discount,
      message: `Coupon ${code} applied successfully!`,
    };
  } catch {
    return { valid: false, discountAmount: 0, message: 'Error checking coupon' };
  }
}

/**
 * Upload an image file directly to Supabase Storage bucket ('product-images').
 * Returns the public CDN URL on success, or null on error.
 */
export async function uploadImageToSupabase(
  file: File,
  folder: 'products' | 'hero' = 'products'
): Promise<string | null> {
  if (!supabase) return null;
  try {
    const fileExt = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const cleanName = file.name
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .substring(0, 30);
    const filePath = `${folder}/${cleanName}-${Date.now()}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from('product-images')
      .upload(filePath, file, {
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadError) {
      console.warn('[Supabase Storage] Upload error:', uploadError.message);
      return null;
    }

    const { data } = supabase.storage
      .from('product-images')
      .getPublicUrl(filePath);

    return data?.publicUrl || null;
  } catch (err) {
    console.warn('[Supabase Storage] uploadImage exception:', err);
    return null;
  }
}

/**
 * Upload a 3D .glb model file to Supabase Storage bucket ('product-images').
 * Returns the public CDN URL on success, or null on error.
 */
export async function uploadGlbModelToSupabase(
  file: File,
  folder: 'models' | 'products' = 'models'
): Promise<string | null> {
  if (!supabase) return null;
  try {
    const cleanName = file.name
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .substring(0, 30);
    const filePath = `${folder}/${cleanName}-${Date.now()}.glb`;

    const { error: uploadError } = await supabase.storage
      .from('product-images')
      .upload(filePath, file, {
        cacheControl: '31536000',
        contentType: 'model/gltf-binary',
        upsert: false,
      });

    if (uploadError) {
      console.warn('[Supabase Storage] 3D model upload error:', uploadError.message);
      return null;
    }

    const { data } = supabase.storage
      .from('product-images')
      .getPublicUrl(filePath);

    return data?.publicUrl || null;
  } catch (err) {
    console.warn('[Supabase Storage] uploadGlbModel exception:', err);
    return null;
  }
}

function mapRowToOrder(row: Record<string, unknown>): Order {
  return {
    id: String(row.id),
    orderNumber: String(row.order_number),
    customerName: String(row.customer_name),
    customerEmail: String(row.customer_email),
    customerPhone: String(row.customer_phone),
    shippingAddress: (row.shipping_address as Order['shippingAddress']) || {
      street: '',
      city: '',
      state: '',
      pincode: '',
    },
    items: Array.isArray(row.items) ? (row.items as OrderItem[]) : [],
    subtotal: Number(row.subtotal),
    discount: Number(row.discount || 0),
    shippingFee: Number(row.shipping_fee || 0),
    coinsRedeemed: row.coins_redeemed !== undefined ? Number(row.coins_redeemed || 0) : undefined,
    coinsDiscount: row.coins_discount !== undefined ? Number(row.coins_discount || 0) : undefined,
    coinsEarned: row.coins_earned !== undefined ? Number(row.coins_earned || 0) : undefined,
    totalAmount: Number(row.total_amount),
    paymentMethod: (row.payment_method as Order['paymentMethod']) || 'UPI',
    paymentStatus: (row.payment_status as Order['paymentStatus']) || 'PENDING',
    orderStatus: (row.order_status as Order['orderStatus']) || 'PENDING',
    createdAt: String(row.created_at || new Date().toISOString()),
    estimatedDelivery: row.estimated_delivery ? String(row.estimated_delivery) : '3-5 Business Days',
    awbCode: row.awb_code ? String(row.awb_code) : undefined,
    courierName: row.courier_name ? String(row.courier_name) : undefined,
    trackingUrl: row.tracking_url ? String(row.tracking_url) : undefined,
  };
}

function isMissingFunction(error: { code?: string; message?: string }): boolean {
  return error.code === 'PGRST202' || /could not find the function/i.test(error.message || '');
}

/**
 * Customer order lookup through the customer_orders() database function, which
 * only returns that customer's orders. Returns null if the function isn't
 * installed yet, so callers can fall back to the old direct query.
 */
async function customerOrdersViaRpc(contact: { email?: string; phone?: string }): Promise<Order[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('customer_orders', {
    p_email: contact.email ?? null,
    p_phone: contact.phone ?? null,
  });
  if (error) {
    if (isMissingFunction(error)) return null;
    console.warn('[Supabase] customer_orders error:', error.message);
    return [];
  }
  return (data || []).map(mapRowToOrder);
}

/**
 * Fetch all customer orders from Supabase (for Admin)
 */
export async function getAllOrdersFromSupabase(): Promise<Order[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !data) return [];
    return data.map(mapRowToOrder);
  } catch (err) {
    console.warn('[Supabase] getAllOrders exception:', err);
    return [];
  }
}

/**
 * Fetch orders for a specific customer email from Supabase (for customer Profile)
 */
export async function getCustomerOrdersFromSupabase(email: string): Promise<Order[]> {
  if (!supabase || !email) return [];
  try {
    const viaRpc = await customerOrdersViaRpc({ email });
    if (viaRpc) return viaRpc;
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .ilike('customer_email', email.trim())
      .order('created_at', { ascending: false });

    if (error || !data) return [];
    return data.map(mapRowToOrder);
  } catch (err) {
    console.warn('[Supabase] getCustomerOrders exception:', err);
    return [];
  }
}

/**
 * Fetch orders for a customer who signed in with a phone number (no email on the account).
 * Orders store phones as "+91 9876543210", so match on the last 10 digits.
 */
export async function getCustomerOrdersByPhoneFromSupabase(phone: string): Promise<Order[]> {
  const last10 = phone.replace(/\D/g, '').slice(-10);
  if (!supabase || last10.length !== 10) return [];
  try {
    const viaRpc = await customerOrdersViaRpc({ phone: last10 });
    if (viaRpc) return viaRpc;
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .ilike('customer_phone', `%${last10}`)
      .order('created_at', { ascending: false });

    if (error || !data) return [];
    return data.map(mapRowToOrder);
  } catch (err) {
    console.warn('[Supabase] getCustomerOrdersByPhone exception:', err);
    return [];
  }
}

/**
 * Fetch all active coupons from Supabase
 */
export async function getActiveCouponsFromSupabase(): Promise<
  { code: string; label: string; discountType: string; value: number; minOrderValue: number }[]
> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('coupons')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (error || !data) return [];

    return data.map((c) => {
      const isPercent = c.discount_type === 'PERCENT';
      const label = isPercent
        ? `${c.value}% OFF (Min ₹${c.min_order_value || 0})`
        : `₹${c.value} FLAT OFF (Min ₹${c.min_order_value || 0})`;
      return {
        code: String(c.code),
        label,
        discountType: String(c.discount_type),
        value: Number(c.value),
        minOrderValue: Number(c.min_order_value || 0),
      };
    });
  } catch (err) {
    console.warn('[Supabase] getActiveCoupons exception:', err);
    return [];
  }
}

/**
 * Record a size exchange / return request into Supabase 'returns_exchanges'
 */
export async function createReturnExchangeInSupabase(exchange: {
  orderNumber: string;
  productName: string;
  oldSize: string;
  requestedSize: string;
  reason: string;
  customerEmail?: string;
}): Promise<string | null> {
  if (!supabase) return null;
  try {
    const requestNumber = `EX-${Math.floor(100000 + Math.random() * 900000)}`;
    const { error } = await supabase.from('returns_exchanges').insert([
      {
        request_number: requestNumber,
        order_number: exchange.orderNumber,
        product_name: exchange.productName,
        old_size: exchange.oldSize,
        requested_size: exchange.requestedSize,
        reason: exchange.reason,
        status: 'SCHEDULED_PICKUP',
        customer_email: exchange.customerEmail || null,
      },
    ]);
    if (error) {
      console.warn('[Supabase] Create return exchange error:', error.message);
      return null;
    }
    return requestNumber;
  } catch (err) {
    console.warn('[Supabase] createReturnExchange exception:', err);
    return null;
  }
}

/**
 * Fetch all coupons from Supabase (for Admin)
 */
export async function getAllCouponsFromSupabase(): Promise<AdminCoupon[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('coupons')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !data) return [];
    return data.map((c) => ({
      id: String(c.id),
      code: String(c.code),
      discountType: (c.discount_type as 'PERCENT' | 'FLAT') || 'FLAT',
      value: Number(c.value),
      minOrderValue: Number(c.min_order_value || 0),
      isActive: Boolean(c.is_active),
      expiryDate: c.expiry_date ? String(c.expiry_date) : null,
      createdAt: String(c.created_at || new Date().toISOString()),
    }));
  } catch (err) {
    console.warn('[Supabase] getAllCoupons exception:', err);
    return [];
  }
}

/**
 * Create a new coupon in Supabase
 */
export async function createCouponInSupabase(coupon: {
  code: string;
  discountType: 'PERCENT' | 'FLAT';
  value: number;
  minOrderValue?: number;
  expiryDate?: string | null;
  isActive?: boolean;
}): Promise<AdminCoupon | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('coupons')
      .insert([
        {
          code: coupon.code.toUpperCase().trim(),
          discount_type: coupon.discountType,
          value: coupon.value,
          min_order_value: coupon.minOrderValue || 0,
          is_active: coupon.isActive ?? true,
          expiry_date: coupon.expiryDate || null,
        },
      ])
      .select()
      .single();

    if (error || !data) {
      console.warn('[Supabase] Create coupon error:', error?.message);
      return null;
    }

    return {
      id: String(data.id),
      code: String(data.code),
      discountType: data.discount_type,
      value: Number(data.value),
      minOrderValue: Number(data.min_order_value || 0),
      isActive: Boolean(data.is_active),
      expiryDate: data.expiry_date ? String(data.expiry_date) : null,
      createdAt: String(data.created_at),
    };
  } catch (err) {
    console.warn('[Supabase] createCoupon exception:', err);
    return null;
  }
}

/**
 * Toggle a coupon's active status in Supabase
 */
export async function toggleCouponStatusInSupabase(
  id: string,
  newStatus: boolean
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase
      .from('coupons')
      .update({ is_active: newStatus })
      .eq('id', id);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Delete a coupon from Supabase
 */
export async function deleteCouponInSupabase(id: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('coupons').delete().eq('id', id);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Fetch all size return & exchange requests from Supabase (for Admin)
 */
export async function getAllReturnExchangesFromSupabase(): Promise<ReturnExchangeItem[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('returns_exchanges')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !data) return [];
    return data.map((r) => ({
      id: String(r.id),
      requestNumber: String(r.request_number),
      orderNumber: String(r.order_number),
      productName: String(r.product_name),
      oldSize: String(r.old_size),
      requestedSize: String(r.requested_size),
      reason: String(r.reason),
      status: (r.status as ReturnExchangeItem['status']) || 'SCHEDULED_PICKUP',
      customerEmail: r.customer_email ? String(r.customer_email) : null,
      createdAt: String(r.created_at || new Date().toISOString()),
    }));
  } catch (err) {
    console.warn('[Supabase] getAllReturnExchanges exception:', err);
    return [];
  }
}

/**
 * Update the status of a size exchange request in Supabase
 */
export async function updateReturnExchangeStatusInSupabase(
  id: string,
  status: string
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase
      .from('returns_exchanges')
      .update({ status })
      .eq('id', id);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Fetch hero slides (all pages) from Supabase
 */
export async function getHeroSlidesFromSupabase(): Promise<HeroSlide[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('hero_slides')
      .select('*')
      .order('display_order', { ascending: true });

    if (error || !data || data.length === 0) return [];

    const opt = (v: unknown) => (v === null || v === undefined || v === '' ? undefined : String(v));
    return data.map((s) => ({
      id: String(s.id),
      page: opt(s.page) || 'home',
      isFullBanner: s.is_full_banner === undefined || s.is_full_banner === null ? true : Boolean(s.is_full_banner),
      scriptText: opt(s.tag),
      title: opt(s.title),
      subtitle: opt(s.subtitle),
      ctaText: opt(s.button_label),
      to: s.target_path === null || s.target_path === undefined ? '/collections' : String(s.target_path),
      img: String(s.desktop_img),
      imgWebp: opt(s.desktop_img_webp),
      mobileImg: opt(s.mobile_img),
      mobileImgWebp: opt(s.mobile_img_webp),
      alt: opt(s.alt_text) ?? [s.title, s.subtitle].filter(Boolean).join(' - '),
      isActive: Boolean(s.is_active),
    }));
  } catch (err) {
    console.warn('[Supabase] getHeroSlides exception:', err);
    return [];
  }
}

/**
 * True when hero_slides has the per-page columns added by
 * supabase/migrations/20261202_04_hero_banners_per_page.sql.
 */
export async function checkHeroSlidesPageColumn(): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('hero_slides').select('page').limit(1);
  return !error;
}

/**
 * Save or update a hero slide in Supabase
 */
export async function saveHeroSlideToSupabase(
  slide: HeroSlide,
  displayOrder: number = 1
): Promise<boolean> {
  if (!supabase) return false;
  const page = slide.page || 'home';
  const base = {
    id: slide.id,
    title: slide.title || null,
    subtitle: slide.subtitle || null,
    tag: slide.scriptText || null,
    desktop_img: slide.img,
    mobile_img: slide.mobileImg || null,
    target_path: slide.to ?? '',
    button_label: slide.ctaText || null,
    is_active: slide.isActive ?? true,
    display_order: displayOrder,
  };
  try {
    const { error } = await supabase.from('hero_slides').upsert(
      {
        ...base,
        page,
        alt_text: slide.alt || null,
        is_full_banner: slide.isFullBanner ?? true,
        desktop_img_webp: slide.imgWebp || null,
        mobile_img_webp: slide.mobileImgWebp || null,
      },
      { onConflict: 'id' }
    );
    if (!error) return true;

    // Database not upgraded yet (per-page columns missing): homepage slides can
    // still be saved in the old shape, other pages cannot.
    if (page !== 'home') return false;
    const { error: legacyError } = await supabase.from('hero_slides').upsert(
      {
        ...base,
        title: base.title || '',
        subtitle: base.subtitle || '',
        mobile_img: base.mobile_img || slide.img,
      },
      { onConflict: 'id' }
    );
    return !legacyError;
  } catch (err) {
    console.warn('[Supabase] saveHeroSlide exception:', err);
    return false;
  }
}

/**
 * Delete a hero slide from Supabase
 */
export async function deleteHeroSlideFromSupabase(id: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('hero_slides').delete().eq('id', id);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Toggle active status of a hero slide in Supabase
 */
export async function toggleHeroSlideStatusInSupabase(
  id: string,
  isActive: boolean
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase
      .from('hero_slides')
      .update({ is_active: isActive })
      .eq('id', id);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Fetch footer content from Supabase 'site_settings' table
 */
export async function getFooterContentFromSupabase(): Promise<FooterContent | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'footer_content')
      .maybeSingle();

    if (error) {
      console.warn('[Supabase] Get footer_content warning:', error.message);
      return null;
    }
    return (data?.value as FooterContent) || null;
  } catch (err) {
    console.warn('[Supabase] getFooterContent exception:', err);
    return null;
  }
}

/**
 * Save footer content into Supabase 'site_settings' table
 */
export async function saveFooterContentToSupabase(content: FooterContent): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('site_settings').upsert(
      {
        key: 'footer_content',
        value: content,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );

    if (error) {
      console.warn('[Supabase] Save footer_content error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] saveFooterContent exception:', err);
    return false;
  }
}

/**
 * Fetch homepage Men/Women/Kids collection card images from Supabase 'site_settings'
 */
export async function getGenderCardsFromSupabase(): Promise<GenderCategoryCard[] | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'homepage_gender_cards')
      .maybeSingle();

    if (error || !data?.value) return null;
    return normalizeGenderCards(data.value);
  } catch (err) {
    console.warn('[Supabase] getGenderCards exception:', err);
    return null;
  }
}

/**
 * Save homepage Men/Women/Kids collection card images into Supabase 'site_settings'
 */
export async function saveGenderCardsToSupabase(cards: GenderCategoryCard[]): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('site_settings').upsert(
      {
        key: 'homepage_gender_cards',
        value: cards,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );

    if (error) {
      console.warn('[Supabase] Save homepage_gender_cards error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] saveGenderCards exception:', err);
    return false;
  }
}

/**
 * Fetch Men page "Footwear for Men" category card images from Supabase 'site_settings'
 */
export async function getMenCategoryCardsFromSupabase(): Promise<CuratedMenCategoryCard[] | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'men_category_cards')
      .maybeSingle();

    if (error || !data?.value) return null;
    return normalizeMenCategoryCards(data.value);
  } catch (err) {
    console.warn('[Supabase] getMenCategoryCards exception:', err);
    return null;
  }
}

/**
 * Save Men page "Footwear for Men" category card images into Supabase 'site_settings'
 */
export async function saveMenCategoryCardsToSupabase(
  cards: CuratedMenCategoryCard[]
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('site_settings').upsert(
      {
        key: 'men_category_cards',
        value: cards,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );

    if (error) {
      console.warn('[Supabase] Save men_category_cards error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] saveMenCategoryCards exception:', err);
    return false;
  }
}

/**
 * Fetch delivery charge settings from Supabase 'site_settings' table
 */
export async function getDeliverySettingsFromSupabase(): Promise<DeliverySettings | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'delivery_settings')
      .maybeSingle();

    if (error) {
      console.warn('[Supabase] Get delivery_settings warning:', error.message);
      return null;
    }
    if (!data?.value) return null;
    return sanitizeDeliverySettings(data.value as Partial<DeliverySettings>);
  } catch (err) {
    console.warn('[Supabase] getDeliverySettings exception:', err);
    return null;
  }
}

/**
 * Save delivery charge settings into Supabase 'site_settings' table
 */
export async function saveDeliverySettingsToSupabase(settings: DeliverySettings): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('site_settings').upsert(
      {
        key: 'delivery_settings',
        value: sanitizeDeliverySettings(settings),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );

    if (error) {
      console.warn('[Supabase] Save delivery_settings error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] saveDeliverySettings exception:', err);
    return false;
  }
}

/**
 * Fetch recent audit logs from Supabase
 */
export async function getAuditLogsFromSupabase(limit = 100): Promise<unknown[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.warn('[Supabase] Audit logs query error:', error.message);
      return [];
    }
    return data || [];
  } catch {
    return [];
  }
}

/**
 * Fetch fraud blocklist entries from Supabase
 */
export async function getFraudBlocklistFromSupabase(): Promise<unknown[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('fraud_blocklist')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[Supabase] Fraud blocklist query error:', error.message);
      return [];
    }
    return data || [];
  } catch {
    return [];
  }
}

// ─── FAQS ───────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapFaqRow(row: any): FaqItem {
  return {
    id: String(row.id),
    question: String(row.question || ''),
    answer: String(row.answer || ''),
    category: String(row.category || 'General'),
    displayOrder: Number(row.display_order ?? 1),
    isActive: row.is_active !== false,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

function isMissingFaqTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === '42P01' || error.code === 'PGRST205') return true;
  return /relation .*faqs.* does not exist|could not find the table/i.test(error.message || '');
}

/**
 * Fetch storefront FAQs from Supabase `faqs` table.
 */
export async function getFaqsFromSupabase(
  includeInactive = false
): Promise<{ items: FaqItem[]; tableReady: boolean; error?: string }> {
  if (!supabase) {
    return { items: [], tableReady: false, error: 'Supabase client is not configured.' };
  }
  try {
    let query = supabase
      .from('faqs')
      .select('*')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) {
      if (isMissingFaqTableError(error)) {
        return { items: [], tableReady: false, error: error.message };
      }
      return { items: [], tableReady: true, error: error.message };
    }
    return { items: (data || []).map(mapFaqRow), tableReady: true };
  } catch (err) {
    return {
      items: [],
      tableReady: true,
      error: err instanceof Error ? err.message : 'Failed to load FAQs',
    };
  }
}

/**
 * Create a new FAQ item in Supabase.
 */
export async function createFaqInSupabase(
  input: NewFaqInput
): Promise<{ item: FaqItem | null; error?: string }> {
  if (!supabase) return { item: null, error: 'Supabase is not configured.' };
  try {
    const { data, error } = await supabase
      .from('faqs')
      .insert({
        question: input.question.trim(),
        answer: input.answer.trim(),
        category: (input.category || 'General').trim() || 'General',
        display_order: input.displayOrder ?? 1,
        is_active: input.isActive ?? true,
      })
      .select()
      .single();

    if (error || !data) {
      return { item: null, error: error?.message || 'Unable to create FAQ.' };
    }
    return { item: mapFaqRow(data) };
  } catch (err) {
    return { item: null, error: err instanceof Error ? err.message : 'Unable to create FAQ.' };
  }
}

/**
 * Update an existing FAQ item in Supabase.
 */
export async function updateFaqInSupabase(
  id: string,
  updates: Partial<NewFaqInput>
): Promise<{ item: FaqItem | null; error?: string }> {
  if (!supabase) return { item: null, error: 'Supabase is not configured.' };
  try {
    const payload: Record<string, unknown> = {};
    if (updates.question !== undefined) payload.question = updates.question.trim();
    if (updates.answer !== undefined) payload.answer = updates.answer.trim();
    if (updates.category !== undefined) payload.category = updates.category.trim() || 'General';
    if (updates.displayOrder !== undefined) payload.display_order = updates.displayOrder;
    if (updates.isActive !== undefined) payload.is_active = updates.isActive;

    const { data, error } = await supabase
      .from('faqs')
      .update(payload)
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      return { item: null, error: error?.message || 'Unable to update FAQ.' };
    }
    return { item: mapFaqRow(data) };
  } catch (err) {
    return { item: null, error: err instanceof Error ? err.message : 'Unable to update FAQ.' };
  }
}

/**
 * Delete an FAQ item from Supabase.
 */
export async function deleteFaqFromSupabase(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase.from('faqs').delete().eq('id', id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to delete FAQ.' };
  }
}

// ─── CATEGORIES & SUBCATEGORIES ─────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapCategoryRow(row: any): StoreCategoryItem {
  const section =
    row.section === 'women' || row.section === 'kids' || row.section === 'accessories'
      ? (row.section as NavSection)
      : 'men';
  return {
    id: String(row.id),
    section,
    groupName: String(row.group_name || ''),
    name: String(row.name || ''),
    groupOrder: Number(row.group_order ?? 1),
    displayOrder: Number(row.display_order ?? 1),
    isActive: row.is_active !== false,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

function isMissingTableError(
  error: { code?: string; message?: string } | null,
  tableName: string
): boolean {
  if (!error) return false;
  if (error.code === '42P01' || error.code === 'PGRST205') return true;
  return new RegExp(`relation .*${tableName}.* does not exist|could not find the table`, 'i').test(
    error.message || ''
  );
}

/**
 * Fetch storefront navigation categories & subcategories from Supabase `categories` table.
 */
export async function getCategoriesFromSupabase(
  includeInactive = false
): Promise<{ items: StoreCategoryItem[]; tableReady: boolean; error?: string }> {
  if (!supabase) {
    return { items: [], tableReady: false, error: 'Supabase client is not configured.' };
  }
  try {
    let query = supabase
      .from('categories')
      .select('*')
      .order('section', { ascending: true })
      .order('group_order', { ascending: true })
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error, 'categories')) {
        return { items: [], tableReady: false, error: error.message };
      }
      return { items: [], tableReady: true, error: error.message };
    }
    return { items: (data || []).map(mapCategoryRow), tableReady: true };
  } catch (err) {
    return {
      items: [],
      tableReady: true,
      error: err instanceof Error ? err.message : 'Failed to load categories',
    };
  }
}

/**
 * Create a new category / subcategory entry in Supabase.
 */
export async function createCategoryInSupabase(
  input: NewCategoryInput
): Promise<{ item: StoreCategoryItem | null; error?: string }> {
  if (!supabase) return { item: null, error: 'Supabase is not configured.' };
  try {
    const { data, error } = await supabase
      .from('categories')
      .insert({
        section: input.section,
        group_name: input.groupName.trim(),
        name: input.name.trim(),
        group_order: input.groupOrder ?? 1,
        display_order: input.displayOrder ?? 1,
        is_active: input.isActive ?? true,
      })
      .select()
      .single();

    if (error || !data) {
      return { item: null, error: error?.message || 'Unable to create category.' };
    }
    return { item: mapCategoryRow(data) };
  } catch (err) {
    return {
      item: null,
      error: err instanceof Error ? err.message : 'Unable to create category.',
    };
  }
}

/**
 * Update a category / subcategory entry in Supabase.
 */
export async function updateCategoryInSupabase(
  id: string,
  updates: Partial<NewCategoryInput>
): Promise<{ item: StoreCategoryItem | null; error?: string }> {
  if (!supabase) return { item: null, error: 'Supabase is not configured.' };
  try {
    const payload: Record<string, unknown> = {};
    if (updates.section !== undefined) payload.section = updates.section;
    if (updates.groupName !== undefined) payload.group_name = updates.groupName.trim();
    if (updates.name !== undefined) payload.name = updates.name.trim();
    if (updates.groupOrder !== undefined) payload.group_order = updates.groupOrder;
    if (updates.displayOrder !== undefined) payload.display_order = updates.displayOrder;
    if (updates.isActive !== undefined) payload.is_active = updates.isActive;

    const { data, error } = await supabase
      .from('categories')
      .update(payload)
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      return { item: null, error: error?.message || 'Unable to update category.' };
    }
    return { item: mapCategoryRow(data) };
  } catch (err) {
    return {
      item: null,
      error: err instanceof Error ? err.message : 'Unable to update category.',
    };
  }
}

/**
 * Delete a category / subcategory entry from Supabase.
 */
export async function deleteCategoryFromSupabase(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase.from('categories').delete().eq('id', id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to delete category.',
    };
  }
}

// ─── SOLECOINS REWARDS LEDGER ────────────────────────────────────────────────

const EMPTY_REWARDS: CustomerRewardsSummary = {
  balance: 0,
  pendingCoins: 0,
  lifetimeEarned: 0,
  lifetimeRedeemed: 0,
  transactions: [],
  tableReady: false,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapRewardTxRow(row: any): RewardTransaction {
  return {
    id: String(row.id),
    customerEmail: row.customer_email ?? row.customerEmail ?? null,
    customerPhone: row.customer_phone ?? row.customerPhone ?? null,
    orderNumber: row.order_number ?? row.orderNumber ?? null,
    type: row.type,
    coins: Number(row.coins || 0),
    description: String(row.description || ''),
    createdBy: row.created_by ?? row.createdBy ?? null,
    createdAt: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
  };
}

/**
 * Fetch live SoleCoins balance, pending coins, and transaction ledger for a customer.
 */
export async function getCustomerRewardsFromSupabase(contact: {
  email?: string | null;
  phone?: string | null;
}): Promise<CustomerRewardsSummary> {
  const email = contact.email?.trim() || null;
  const phone = contact.phone?.trim() || null;
  if (!supabase || (!email && !phone)) return EMPTY_REWARDS;

  try {
    const { data, error } = await supabase.rpc('get_customer_rewards', {
      p_email: email,
      p_phone: phone,
    });

    if (error) {
      if (isMissingFunction(error) || isMissingTableError(error, 'reward_transactions')) {
        return { ...EMPTY_REWARDS, tableReady: false };
      }
      console.warn('[Supabase] get_customer_rewards error:', error.message);
      return { ...EMPTY_REWARDS, tableReady: true };
    }

    const payload = (data || {}) as Record<string, unknown>;
    const rawTx = Array.isArray(payload.transactions) ? payload.transactions : [];
    return {
      balance: Math.max(0, Number(payload.balance || 0)),
      pendingCoins: Math.max(0, Number(payload.pendingCoins || 0)),
      lifetimeEarned: Math.max(0, Number(payload.lifetimeEarned || 0)),
      lifetimeRedeemed: Math.max(0, Number(payload.lifetimeRedeemed || 0)),
      transactions: rawTx.map(mapRewardTxRow),
      tableReady: true,
    };
  } catch (err) {
    console.warn('[Supabase] getCustomerRewards exception:', err);
    return EMPTY_REWARDS;
  }
}

/**
 * Admin only: fetch recent reward transactions across all customers.
 */
export async function adminListRewardTransactionsFromSupabase(
  limit = 150
): Promise<{ items: RewardTransaction[]; tableReady: boolean; error?: string }> {
  if (!supabase) return { items: [], tableReady: false, error: 'Supabase not configured.' };
  try {
    const { data, error } = await supabase
      .from('reward_transactions')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      if (isMissingTableError(error, 'reward_transactions')) {
        return { items: [], tableReady: false, error: error.message };
      }
      return { items: [], tableReady: true, error: error.message };
    }
    return { items: (data || []).map(mapRewardTxRow), tableReady: true };
  } catch (err) {
    return {
      items: [],
      tableReady: true,
      error: err instanceof Error ? err.message : 'Unable to load rewards ledger',
    };
  }
}

/**
 * Admin only: grant or deduct SoleCoins for a customer with an audit description.
 */
export async function adminAdjustCustomerRewardsInSupabase(input: {
  email?: string;
  phone?: string;
  coins: number;
  description: string;
}): Promise<{ transaction: RewardTransaction | null; error?: string }> {
  if (!supabase) return { transaction: null, error: 'Supabase is not configured.' };
  try {
    const { data, error } = await supabase.rpc('admin_adjust_customer_rewards', {
      p_email: input.email?.trim() || null,
      p_phone: input.phone?.trim() || null,
      p_coins: Math.round(input.coins),
      p_description: input.description.trim(),
    });
    if (error || !data) {
      return {
        transaction: null,
        error: error?.message || 'Unable to adjust SoleCoins balance.',
      };
    }
    return { transaction: mapRewardTxRow(data) };
  } catch (err) {
    return {
      transaction: null,
      error: err instanceof Error ? err.message : 'Unable to adjust SoleCoins balance.',
    };
  }
}

/**
 * Fetch configured SoleCoins earn rate (%) from Supabase `site_settings` ('solecoins_earn_rate').
 */
export async function getSoleCoinRateFromSupabase(): Promise<number | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'solecoins_earn_rate')
      .maybeSingle();

    if (error || !data?.value) return null;
    const raw =
      typeof data.value === 'object' && data.value !== null && 'percent' in data.value
        ? (data.value as { percent?: unknown }).percent
        : data.value;
    const clean = sanitizeSoleCoinRatePercent(raw);
    writeLocalSoleCoinRatePercent(clean);
    return clean;
  } catch (err) {
    console.warn('[Supabase] getSoleCoinRate exception:', err);
    return null;
  }
}

/**
 * Save SoleCoins earn rate (%) into Supabase `site_settings` ('solecoins_earn_rate').
 */
export async function saveSoleCoinRateToSupabase(
  percent: number
): Promise<{ percent: number; synced: boolean; error?: string }> {
  const clean = writeLocalSoleCoinRatePercent(percent);
  if (!supabase) return { percent: clean, synced: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase.from('site_settings').upsert(
      {
        key: 'solecoins_earn_rate',
        value: { percent: clean },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
    if (error) {
      return { percent: clean, synced: false, error: error.message };
    }
    return { percent: clean, synced: true };
  } catch (err) {
    return {
      percent: clean,
      synced: false,
      error: err instanceof Error ? err.message : 'Unable to save SoleCoins rate.',
    };
  }
}

// ─── PRODUCT REVIEWS MODERATION ───────────────────────────────────────────────

export async function getProductReviewsStoreFromSupabase(): Promise<ProductReviewsStore | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'product_reviews_store')
      .maybeSingle();

    if (error || !data?.value) return null;
    return sanitizeReviewsStore(data.value);
  } catch (err) {
    console.warn('[Supabase] getProductReviewsStore exception:', err);
    return null;
  }
}

export async function saveProductReviewsStoreToSupabase(
  store: ProductReviewsStore
): Promise<{ synced: boolean; store: ProductReviewsStore; error?: string }> {
  const clean = writeLocalReviewsStore(store);
  if (!supabase) return { synced: false, store: clean, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase.from('site_settings').upsert(
      {
        key: 'product_reviews_store',
        value: clean,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
    if (error) {
      return { synced: false, store: clean, error: error.message };
    }
    return { synced: true, store: clean };
  } catch (err) {
    return {
      synced: false,
      store: clean,
      error: err instanceof Error ? err.message : 'Unable to save reviews store.',
    };
  }
}

export async function submitProductReviewToStore(
  slug: string,
  review: ProductReview
): Promise<ProductReviewsStore> {
  const local = readLocalReviewsStore();
  const next: ProductReviewsStore = {
    reviewsBySlug: {
      ...local.reviewsBySlug,
      [slug]: [review, ...(local.reviewsBySlug[slug] || []).filter((r) => r.id !== review.id)],
    },
    deletedIds: local.deletedIds.filter((id) => id !== review.id),
  };
  writeLocalReviewsStore(next);

  if (supabase) {
    try {
      await supabase.rpc('submit_product_review', {
        p_slug: slug,
        p_review: review,
      });
    } catch {
      // Fallback safely when migration RPC is not installed yet
    }
  }
  return next;
}

export async function updateProductReviewHelpfulInStore(
  slug: string,
  reviewsForSlug: ProductReview[],
  reviewId: string
): Promise<ProductReviewsStore> {
  const local = readLocalReviewsStore();
  const next: ProductReviewsStore = {
    reviewsBySlug: {
      ...local.reviewsBySlug,
      [slug]: reviewsForSlug,
    },
    deletedIds: local.deletedIds,
  };
  writeLocalReviewsStore(next);

  if (supabase) {
    try {
      await supabase.rpc('vote_product_review_helpful', {
        p_slug: slug,
        p_review_id: reviewId,
      });
    } catch {
      // ignore if RPC not installed yet
    }
  }
  return next;
}

export async function deleteProductReviewAsAdmin(
  slug: string,
  reviewId: string
): Promise<{ synced: boolean; store: ProductReviewsStore; error?: string }> {
  const remote = await getProductReviewsStoreFromSupabase();
  const merged = mergeReviewsStores(remote, readLocalReviewsStore());
  const updatedBySlug: Record<string, ProductReview[]> = { ...merged.reviewsBySlug };
  if (updatedBySlug[slug]) {
    updatedBySlug[slug] = updatedBySlug[slug].filter((r) => r.id !== reviewId);
    if (updatedBySlug[slug].length === 0) delete updatedBySlug[slug];
  }
  // Remove across any slug if duplicated (e.g., fallback)
  for (const key of Object.keys(updatedBySlug)) {
    updatedBySlug[key] = updatedBySlug[key].filter((r) => r.id !== reviewId);
    if (updatedBySlug[key].length === 0) delete updatedBySlug[key];
  }

  const nextStore: ProductReviewsStore = {
    reviewsBySlug: updatedBySlug,
    deletedIds: Array.from(new Set([...merged.deletedIds, reviewId])),
  };
  return saveProductReviewsStoreToSupabase(nextStore);
}

// ─── FOOTWEAR SIZE GUIDES ─────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapSizeGuideRow(row: any): SizeGuideEntry {
  return {
    id: String(row.id),
    category: String(row.category || 'men').toLowerCase(),
    categoryLabel: String(row.category_label ?? ''),
    categoryShortLabel: String(row.category_short_label ?? ''),
    categorySubtitle: String(row.category_subtitle ?? ''),
    bufferCm: Number(row.buffer_cm ?? 0.5),
    isKids: row.is_kids === true,
    sizeLabel: String(row.size_label || ''),
    minCm: Number(row.min_cm ?? 0),
    maxCm: Number(row.max_cm ?? 0),
    notes: String(row.notes ?? ''),
    categoryOrder: Number(row.category_order ?? 1),
    displayOrder: Number(row.display_order ?? 1),
    isActive: row.is_active !== false,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

/**
 * Fetch storefront size guide entries from Supabase `size_guides` table.
 */
export async function getSizeGuidesFromSupabase(
  includeInactive = false
): Promise<{ items: SizeGuideEntry[]; tableReady: boolean; error?: string }> {
  if (!supabase) {
    return { items: [], tableReady: false, error: 'Supabase client is not configured.' };
  }
  try {
    let query = supabase
      .from('size_guides')
      .select('*')
      .order('category_order', { ascending: true })
      .order('category', { ascending: true })
      .order('display_order', { ascending: true })
      .order('min_cm', { ascending: true });

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error, 'size_guides')) {
        return { items: [], tableReady: false, error: error.message };
      }
      return { items: [], tableReady: true, error: error.message };
    }
    return { items: (data || []).map(mapSizeGuideRow), tableReady: true };
  } catch (err) {
    return {
      items: [],
      tableReady: true,
      error: err instanceof Error ? err.message : 'Failed to load size guides',
    };
  }
}

/**
 * Create a new size guide row in Supabase.
 */
export async function createSizeGuideEntryInSupabase(
  input: NewSizeGuideEntryInput
): Promise<{ item: SizeGuideEntry | null; error?: string }> {
  if (!supabase) return { item: null, error: 'Supabase is not configured.' };
  try {
    const { data, error } = await supabase
      .from('size_guides')
      .insert({
        category: input.category.trim().toLowerCase(),
        category_label: input.categoryLabel.trim(),
        category_short_label: input.categoryShortLabel.trim(),
        category_subtitle: input.categorySubtitle.trim(),
        buffer_cm: input.bufferCm,
        is_kids: input.isKids,
        size_label: input.sizeLabel.trim(),
        min_cm: input.minCm,
        max_cm: input.maxCm,
        notes: (input.notes ?? '').trim(),
        category_order: input.categoryOrder ?? 1,
        display_order: input.displayOrder ?? 1,
        is_active: input.isActive ?? true,
      })
      .select()
      .single();

    if (error || !data) {
      return { item: null, error: error?.message || 'Unable to create size guide entry.' };
    }
    return { item: mapSizeGuideRow(data) };
  } catch (err) {
    return {
      item: null,
      error: err instanceof Error ? err.message : 'Unable to create size guide entry.',
    };
  }
}

/**
 * Update a single size guide row in Supabase.
 */
export async function updateSizeGuideEntryInSupabase(
  id: string,
  updates: Partial<NewSizeGuideEntryInput>
): Promise<{ item: SizeGuideEntry | null; error?: string }> {
  if (!supabase) return { item: null, error: 'Supabase is not configured.' };
  try {
    const payload: Record<string, unknown> = {};
    if (updates.category !== undefined) payload.category = updates.category.trim().toLowerCase();
    if (updates.categoryLabel !== undefined) payload.category_label = updates.categoryLabel.trim();
    if (updates.categoryShortLabel !== undefined) payload.category_short_label = updates.categoryShortLabel.trim();
    if (updates.categorySubtitle !== undefined) payload.category_subtitle = updates.categorySubtitle.trim();
    if (updates.bufferCm !== undefined) payload.buffer_cm = updates.bufferCm;
    if (updates.isKids !== undefined) payload.is_kids = updates.isKids;
    if (updates.sizeLabel !== undefined) payload.size_label = updates.sizeLabel.trim();
    if (updates.minCm !== undefined) payload.min_cm = updates.minCm;
    if (updates.maxCm !== undefined) payload.max_cm = updates.maxCm;
    if (updates.notes !== undefined) payload.notes = updates.notes.trim();
    if (updates.categoryOrder !== undefined) payload.category_order = updates.categoryOrder;
    if (updates.displayOrder !== undefined) payload.display_order = updates.displayOrder;
    if (updates.isActive !== undefined) payload.is_active = updates.isActive;

    const { data, error } = await supabase
      .from('size_guides')
      .update(payload)
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      return { item: null, error: error?.message || 'Unable to update size guide entry.' };
    }
    return { item: mapSizeGuideRow(data) };
  } catch (err) {
    return {
      item: null,
      error: err instanceof Error ? err.message : 'Unable to update size guide entry.',
    };
  }
}

/**
 * Update shared category settings (label, subtitle, buffer cm, kids toggle, tab order)
 * across all rows belonging to a category in `public.size_guides`.
 */
export async function updateSizeGuideCategoryMetaInSupabase(
  category: string,
  settings: SizeGuideCategorySettingsInput
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase
      .from('size_guides')
      .update({
        category_label: settings.categoryLabel.trim(),
        category_short_label: settings.categoryShortLabel.trim(),
        category_subtitle: settings.categorySubtitle.trim(),
        buffer_cm: settings.bufferCm,
        is_kids: settings.isKids,
        category_order: settings.categoryOrder,
      })
      .eq('category', category.trim().toLowerCase());

    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to update category settings.',
    };
  }
}

/**
 * Delete a size guide row from Supabase.
 */
export async function deleteSizeGuideEntryFromSupabase(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase.from('size_guides').delete().eq('id', id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to delete size guide entry.',
    };
  }
}
