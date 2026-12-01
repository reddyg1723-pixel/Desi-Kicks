# Mock, Demo, Placeholder & Hardcoded Fallback Data Audit

> **Repository:** `Desi-Kicks` / CraftYourSole (`craftyoursole.in`)  
> **Recorded:** 2026-12-01  
> **Goal:** Complete inventory of all mock, demo, sample, placeholder, seeded, and hardcoded fallback data across the codebase so every item can be removed or replaced with real backend/database data before production launch.

---

## Summary Checklist

- [ ] **1. Products, Catalog & Visual Placeholders**
- [ ] **2. Orders, Reviews & Admin Operations**
- [ ] **3. Security, Fraud Detection & Auth Fallbacks**
- [ ] **4. Shiprocket Logistics, Pincode & Tracking Simulations**
- [ ] **5. Database Seed Inserts (`supabase-schema.sql`)**

---

## 1. Products, Catalog & Visual Placeholders

### 1.1 `FALLBACK_BEST_SELLERS`
- **File:** `src/lib/bestSellerAlgorithm.ts` (lines 103–649)
- **Used in:**
  - `src/lib/bestSellerAlgorithm.ts` (`getBestSellerProducts` merges `FALLBACK_BEST_SELLERS` when catalog items are fewer than `limit`)
  - `src/routes/CollectionsPage.tsx` (lines 13, 45: `activeProducts.length > 0 ? activeProducts : FALLBACK_BEST_SELLERS`)
- **What it is:** Hardcoded fallback product array (`bs-1`, `bs-2`, `bs-3`, `bs-4`, `bs-5`, etc.) with static pricing, ratings, `totalSold`, and variant stock.
- **Removal plan:** Delete `FALLBACK_BEST_SELLERS` and its merge logic in `bestSellerAlgorithm.ts`; render an empty state in `BestSellers.tsx` and `CollectionsPage.tsx` when `activeProducts` is empty.

### 1.2 `WOMEN_PLACEHOLDER_PRODUCTS`
- **File:** `src/components/WomensCollection.tsx` (lines 91–185, rendered at line 531)
- **What it is:** `WomenProductPlaceholder` interface and 6 hardcoded women's products (`w-1` through `w-6`) rendered in the Women's collection shelf (`Flora Botanical Cushion Slide`, `In Bloom Pastel Retro Sneaker`, `Aura Rose Gold Block Heel`, `Zari Embroidered Velvet Flat`, `CloudWalk Everyday Comfort Mule`, `Riviera Cushioned Low Wedge`), some using Unsplash URLs.
- **Removal plan:** Remove `WOMEN_PLACEHOLDER_PRODUCTS` and query live women's products from `useProductCatalog()` (`activeProducts`).

### 1.3 `PRODUCT_CATALOG_DETAILS` & `getEnrichedProductDetails` Fallbacks
- **File:** `src/constants/productCatalog.ts` (lines 3–306)
- **What it is:** Hardcoded product metadata dictionary keyed by product name (descriptions, stories, materials, ratings, `reviewsCount`, Unsplash `additionalImages`) plus fallback defaults in `getEnrichedProductDetails()` (`price || 2995`, `rating || 4.8`, `reviewsCount || 280`, default materials/sizes).
- **Removal plan:** Ensure all product attributes (`story`, `description`, `upperMaterial`, `soleMaterial`, `insoleType`, `idealFor`, `additionalImages`, `sizes`, `rating`, `reviewsCount`) come strictly from Supabase `products` records without fabricated fallback values or stock Unsplash photos.

### 1.4 Legacy `MOCK_IDS` Filter
- **File:** `src/context/ProductContext.tsx` (lines 15, 46)
- **What it is:** `MOCK_IDS = new Set(['prod-1', 'prod-2', 'prod-3', 'prod-4', 'prod-5', 'prod-6'])` used to strip legacy mock products from `localStorage`.
- **Removal plan:** Remove `MOCK_IDS` once `localStorage` catalog caching is retired or migrated purely to Supabase.

### 1.5 `ALL_PRODUCTS` in Search Constants
- **File:** `src/constants/search.ts` (lines 23–105)
- **What it is:** 9 hardcoded `SearchProductItem` entries with static prices, ratings, and Unsplash URLs.
- **Removal plan:** Remove `ALL_PRODUCTS` (currently unused outside `src/constants/search.ts`) and ensure all search uses live `ProductContext` / Supabase data.

### 1.6 Visual & UI Placeholders
- **`StudioImagePlaceholder` (`"Image Placeholder • 4:3"`):** `src/components/BestSellers.tsx` (lines 15–65, 200) — shown when `product.img` is empty.
- **"Coming Soon" teaser grids & `IMG` URLs:** `src/components/Recommendations.tsx` (lines 33–53), `src/components/NewArrivals.tsx` (lines 31–46), and `src/constants/images.ts` (lines 1–11: external `lh3.googleusercontent.com/aida-public/...` URLs).
- **Hardcoded style counts:** `src/components/AllCollectionsShowcase.tsx` (lines 69–120: `"210+ Styles"`, `"185+ Styles"`, `"60+ Styles"`, `"120+ Styles"`, `"95+ Styles"`, `"70+ Styles"`).
- **Removal plan:** Replace static counts with dynamic counts from `activeProducts`, require valid product images in catalog records, and remove `src/constants/images.ts` teaser URLs if unused or replace with real assets.

---

## 2. Orders, Reviews & Admin Operations

### 2.1 `INITIAL_ORDERS` & "Load Demo Orders"
- **File:** `src/context/OrderContext.tsx` (lines 12–161, 229, 351–353)
- **Used in:**
  - `src/context/OrderContext.tsx`: Fallback when `localStorage` is empty and target of `resetOrders()`.
  - `src/routes/AdminPage.tsx` (line 726) & `src/routes/admin/OrdersSection.tsx` (lines 18, 47, 165–173): **"Load Demo Orders"** button invoking `onResetDemo`.
- **What it is:** 4 hardcoded demo orders (`ord-demo-1` to `ord-demo-4` for `Aarav Sharma`, `Vikramaditya Rathore`, `Priya Sundaram`, `Rohit Verma`) including a simulated `shippingLabel` (`AWB-SR-948201948`).
- **Removal plan:** Set `INITIAL_ORDERS = []`, remove `resetOrders` / `onResetDemo` and the **"Load Demo Orders"** button from `OrdersSection.tsx` and `AdminPage.tsx`.

### 2.2 `SAMPLE_PRODUCT_REVIEWS`
- **File:** `src/constants/productReviews.ts` (lines 3–156)
- **Used in:** `src/routes/ProductDetailPage.tsx` (lines 8, 73)
- **What it is:** Hardcoded fake customer reviews (`rev-101`, `rev-102`, `rev-103`, `rev-201`, `rev-202`, `rev-301`, `rev-302`, `rev-401`, `rev-501`, `rev-601`) keyed by product slug, falling back to `'royal-velvet-embroidered-mojari'` reviews for any unmapped product.
- **Removal plan:** Remove `SAMPLE_PRODUCT_REVIEWS` and load real moderated reviews from Supabase (`product_reviews` table); show an empty reviews state (`"No reviews yet"`) when none exist.

### 2.3 `DEFAULT_COUPONS` & Offline Coupon Rules
- **Files:**
  - `src/routes/admin/CouponsSection.tsx` (lines 17–23, 26)
  - `src/routes/CartPage.tsx` (lines 184–227)
- **What it is:**
  - `DEFAULT_COUPONS` (`FESTIVE20`, `DIWALI500`, `WELCOME10`, `SOLEFIRST`, `FESTIVE500`) used as initial state in Admin Coupons CMS.
  - Hardcoded `if/else` offline fallback coupon validation rules in `CartPage.tsx`.
- **Removal plan:** Initialize `coupons` in `CouponsSection.tsx` as `[]` and validate coupons exclusively via Supabase (`validateCouponInSupabase`) without client-side hardcoded coupon rules.
- **Status (2026-12-01):** ✅ Cart side done — `CartPage.tsx` no longer has default coupons or offline rules; coupons come only from Supabase and are re-validated when the bag total changes. ⏳ `DEFAULT_COUPONS` in `CouponsSection.tsx` and the seeded coupons in `supabase-schema.sql` remain.

### 2.3a Cart & Checkout Simulations (removed)
- **File:** `src/routes/CartPage.tsx`
- **Status (2026-12-01):** ✅ Removed: fake SoleCoins wallet (1,250 balance / ₹250 off), ₹299 spray upsell that was charged but never added to the order, "pre-launch simulated preview" banner, hardcoded UK 5–11 size list (now uses the product's real sizes and stock), fixed "+3 days" delivery date, default order number `CYS-2026-9852`, Shiprocket simulation/admin-dashboard links shown to customers.
- **Payment:** checkout now offers **Cash on Delivery only**. The previous UPI / card / net-banking UI (`src/components/checkout/PaymentMethodSelector.tsx`, now unused) was simulated: UPI ID "verification" was a timeout, card details were collected but never processed, the UPI QR pointed at an unverified VPA (`desikicks@okhdfcbank`), and non-COD orders were marked `PAID` without any payment. Re-enable online payments only through a real gateway (e.g. Razorpay) with server-side payment verification.
- **Order numbers:** `OrderContext.createOrder` accepts the number sent to Shiprocket so both systems match; the year is no longer hardcoded.

### 2.4 `DEFAULT_RETURNS` (Size Exchange Queue)
- **File:** `src/routes/admin/ReturnsSection.tsx` (lines 14–39, 42)
- **What it is:** 2 hardcoded size exchange requests (`ret-1` / `EX-849201` and `ret-2` / `EX-620194`).
- **Removal plan:** Initialize `requests` as `[]` and load strictly from Supabase `returns_exchanges`.

### 2.5 Hardcoded Dashboard KPI Growth Metric
- **File:** `src/routes/admin/DashboardSection.tsx` (line 120)
- **What it is:** Static string `'↑ 28.4% vs last 30d'` on the Gross Revenue KPI card.
- **Removal plan:** Compute the 30-day period-over-period delta dynamically from actual `orders` timestamps or remove the static trend label when historical data is unavailable.

### 2.6 Fallback Shipping Label & Barcode Simulation
- **File:** `src/routes/admin/ShippingLabelModal.tsx` (lines 12–27, 85–102)
- **What it is:** Hardcoded fallback `shippingLabel` (`AWB-SR-...`, `BlueDart Air Express`, `DEL / JPR / AIR-01`, Jaipur Sitapura hub) and decorative bar pattern (`AWB Barcode Simulation`).
- **Removal plan:** Require real AWB / courier label data from Shiprocket fulfillment API rather than fabricating a fallback label and synthetic barcode.

### 2.7 Unpersisted Contact & Public Order Tracking Forms
- **File:** `src/routes/StorefrontInfoPages.tsx` (lines 453–570)
- **What it is:** Contact form sets local `submitted` state without backend/email persistence; `TrackOrderPage` renders a static "under development" notice without querying order status.
- **Removal plan:** Wire contact form to Supabase/email endpoint and wire `/track-order` to real order/Shiprocket tracking lookup.

---

## 3. Security, Fraud Detection & Auth Fallbacks

### 3.1 Seeded Audit Logs, Login History & 2FA Demo Bypass
- **File:** `src/lib/securityService.ts` (lines 11–124, 182, 424–427)
- **What it is:**
  - `DEFAULT_AUDIT_LOGS` (`log-101` through `log-105`) with simulated actions and IP `49.36.128.45`.
  - `DEFAULT_LOGIN_HISTORY` (`sess-current`, `sess-prev-1` through `sess-prev-3`) with simulated devices/locations.
  - Line 182: Hardcoded `ipAddress: '49.36.128.45'` (`// simulated admin client IP`) on new audit log entries.
  - Lines 424–427: `// Demo convenience code: if user enters '123456', permit in local dev test` in `verifyAdmin2FA()`.
- **Removal plan:** Remove `DEFAULT_AUDIT_LOGS`, `DEFAULT_LOGIN_HISTORY`, the hardcoded `'123456'` 2FA bypass, and the simulated IP string; source audit logs, login sessions, and TOTP verification from the backend.

### 3.2 Database Restore Simulation
- **File:** `src/routes/admin/SecuritySection.tsx` (lines 365–367)
- **What it is:** `handleExecuteRestore()` calls `resetToDefaultCatalog()` and displays `'Database restore simulation complete! Data safely refreshed.'` instead of restoring uploaded snapshot records.
- **Removal plan:** Implement real snapshot restoration or remove the simulated restore action.

### 3.3 `DEFAULT_BLOCKLIST`
- **File:** `src/lib/fraudDetection.ts` (lines 17–42, 51)
- **What it is:** 3 seeded fraud blocklist entries (`block-1`: `9999999999`, `block-2`: `fraud-test@trashmail.com`, `block-3`: `000000`).
- **Removal plan:** Initialize blocklist as `[]` from persistent backend storage rather than hardcoded demo entries.

### 3.4 Hardcoded Admin & Firebase Auth Fallbacks
- **Files:**
  - `src/routes/AdminPage.tsx` (lines 113–119): Hardcoded fallback credentials (`'admin@craftyoursole.in'` and `'craftyoursole2026'`) when `VITE_ADMIN_USER` / `VITE_ADMIN_PASSWORD` are unset.
  - `src/lib/firebase.ts` (line 57): Logs `'[Firebase] Running in mock mode...'` when `VITE_FIREBASE_*` env vars are missing.
- **Removal plan:** Remove hardcoded admin credentials from client bundle (move admin auth to Supabase/Firebase server-verified roles) and enforce required env configuration at startup/build.

---

## 4. Shiprocket Logistics, Pincode & Tracking Simulations

### 4.1 Shiprocket Mock Mode & Hardcoded Fallback Credentials
- **File:** `src/services/shiprocket.ts` (lines 44, 85–86, 91, 140–168, 186, 289–296)
- **Used in:** `src/routes/CartPage.tsx` (lines 97, 385, 464–498)
- **What it is:**
  - Hardcoded fallback credentials (`'care@craftyoursole.in'`, `'2@7g3sx5PWeMEdlSWjolc5sa&1XwY%zk'`, and fallback pickup location `'lohith kumar shoe mart'`) on lines 85–86, 144–145, 186.
  - `isMock: true` simulated `createShiprocketOrder` response (`SHIP-...`, `'Simulated Shiprocket order created successfully (Testing Mode)'`).
  - Simulated `trackShiprocketOrder` response (`currentStatus: 'In Transit'`, `courier: 'BlueDart / Delhivery (Simulated)'`) when `!token`.
- **Removal plan:** Remove all hardcoded credentials, `isMock` branches, and simulated responses; move Shiprocket API calls to a secure backend/edge function so credentials are never shipped in client JS.

### 4.2 Simulated Pincode Delivery Date Math
- **File:** `src/routes/ProductDetailPage.tsx` (lines 133–147)
- **What it is:** `handlePincodeCheck` computes a synthetic delivery date (`3 + (lastDigit % 2)` days) locally instead of querying Shiprocket courier serviceability.
- **Removal plan:** Replace with live Shiprocket serviceability & ETA API query.

---

## 5. Database Seed Inserts (`supabase-schema.sql`)

- **File:** `supabase-schema.sql`
  - **Lines 97–105:** `INSERT INTO public.coupons` seeding 5 default coupons (`FESTIVE20`, `DIWALI500`, `WELCOME10`, `SOLEFIRST`, `FESTIVE500`).
  - **Lines 371–600:** Section 11 (`SEED INITIAL SIGNATURE FOOTWEAR CATALOG & VARIANT INVENTORY`) inserting 6 initial products and their `product_variants` stock counts.
- **Removal plan:** Separate schema DDL from sample/seed inserts (or remove Section 11 and demo coupons before running on production Supabase).
