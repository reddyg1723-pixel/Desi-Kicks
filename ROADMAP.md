# 🗺️ Desi-Kicks / CraftYourSole — Product & Technical Roadmap

> **Target Release:** Q1/Q2 2026  
> **Repository:** `Desi-Kicks`  
> **Brand Identity:** CraftYourSole (`craftyoursole.in`)  
> **Status:** Pre-Launch Beta / Admin RBAC Active (Phase 3B & Phase 4 In Progress)  
> **Last Updated:** 2026-12-03  

---

## 📌 Executive Summary

**Desi-Kicks** unites centuries-old Indian footwear artistry (Amritsar royal mojaris, Agra handcrafted leather formals, Kolhapuri chappals) with 21st-century ergonomic shoe mechanics (dual-density orthopedic memory foam, shock-absorbing EVA, breathable AirKnit meshes).

This document outlines the strategic product vision, technical architecture milestones, functional requirements traceability, and delivery timeline across six structured phases—from initial prototype to omnichannel enterprise scale.

---

## 🚦 Status Legend

| Status Icon | Meaning | Definition |
| :---: | :--- | :--- |
| ✅ | **Completed** | Production-ready, verified in code, passing lint and typecheck. |
| 🚧 | **In Progress** | Active development underway or integration pending. |
| 📋 | **Planned** | Scoped, prioritized, scheduled for subsequent sprint waves. |
| ⚠️ | **Launch Blocker** | Critical prerequisite before accepting live public transactions. |

---

## 🧭 Phased Delivery Plan

```mermaid
flowchart TD
    P1["Phase 1: Storefront & Discovery (Complete)"] --> P2["Phase 2: Relational DB & Auth (Complete)"]
    P2 --> P3["Phase 3A: Admin Portal, RBAC & CMS (Complete)"]
    P3 --> P3B["Phase 3B: Extended Admin Modules & AI Suite (Planned)"]
    P3B --> P4["Phase 4: Checkout, Payments & Logistics (In Progress)"]
    P4 --> P5["Phase 5: Real-time Tracking & Alerts (Planned)"]
    P5 --> P6["Phase 6: Custom Soles & Omnichannel Scale (Planned)"]

    style P1 fill:#dcfce7,stroke:#16a34a,stroke-width:2px;
    style P2 fill:#dcfce7,stroke:#16a34a,stroke-width:2px;
    style P3 fill:#dcfce7,stroke:#16a34a,stroke-width:2px;
    style P3B fill:#fef3c7,stroke:#d97706,stroke-width:2px;
    style P4 fill:#e0f2fe,stroke:#0284c7,stroke-width:2px;
    style P5 fill:#f3e8ff,stroke:#9333ea,stroke-width:2px;
    style P6 fill:#f1f5f9,stroke:#64748b,stroke-width:2px;
```

---

## 📅 Detailed Phase Breakdown

### Phase 1: Core Storefront, Responsive Art Direction & Discovery
*Goal: Provide a lightning-fast, visually captivating customer experience celebrating Indian artisanal footwear.*

- [x] **Infinite Hero Slider (`Hero.tsx`)**:
  - Touch-swipe gestures for mobile and mouse-drag for desktop.
  - Dual-orientation `<picture>` art direction (16:9 widescreen desktop & 9:16 portrait mobile).
  - Virtual cloned slides for seamless, continuous looping with no visual snapback.
  - Hover/touch pause controls and indicator dots.
- [x] **Gender Selection Cards (`GenderSelection.tsx`)**:
  - 3-column curated poster grid in 4:5 aspect ratio for Men, Women, and Kids collections.
  - Studio photography, hover scale effects, and direct collection routing.
- [x] **Algorithmic Best Sellers Shelf (`BestSellers.tsx`, `bestSellerAlgorithm.ts`)**:
  - Objective 4-pillar scoring algorithm weighing sales volume (45%), Bayesian rating confidence (25%), variant stock availability (15%), and merchant boosts (15%).
  - Horizontal drag/snap carousel with card pricing and size badges.
- [x] **Men's Collection Showcase (`MenCollectionShowcase.tsx`)**:
  - Dedicated promotional slider for men's retro casuals and street footwear.
  - Category quick-filter carousel for Casual Wear, Rain Ready, Slides, Sports, and Formals.
- [x] **Women's Collection Showcase (`WomensCollection.tsx`)**:
  - "Nature in Every Step" editorial ribbon banner and curated pastel slides showcase.
- [x] **Multi-Faceted Collections Catalog (`CollectionsPage.tsx`)**:
  - Subcategory filtering, target gender selector, UK size matrix, in-stock toggle, and price brackets.
  - Sorting by Featured, Price Low-to-High, Price High-to-Low, and Rating.
- [x] **Product Detail Experience (`ProductDetailModal.tsx`, `ProductDetailPage.tsx`)**:
  - Quick-view modal and standalone deep-linkable URLs (`/products/:slug`).
  - 5-angle image gallery with thumbnail preview.
  - Interactive UK 1 to UK 12 sizing selector with real-time stock alerts.
  - Material breakdown (upper, sole, insole) and artisan heritage stories.
- [x] **Storefront Policy & Information Pages (`StorefrontInfoPages.tsx`)**:
  - Authentic Craftsmanship, Size & Fit Guide, Shipping Policy, Returns & Exchange, Privacy Policy, Terms of Service, and About Us.
- [x] **Search & Navigation (`Navbar.tsx`, `MobileSearch.tsx`, `BottomNav.tsx`)**:
  - Autocomplete search with trending suggestions.
  - Mobile bottom navigation bar for thumb-friendly mobile browsing.
- [x] **Automated XML Sitemap (`scripts/generate-sitemap.mjs`)**:
  - Dynamic generation during `prebuild` ensuring high SEO search indexability.

---

### Phase 2: Full-Stack Persistence, Auth & Relational Catalog (✅ Completed)
*Goal: Establish robust database schemas, secure authentication, and offline-first client resilience.*

- [x] **Supabase PostgreSQL Relational Schema (`supabase-schema.sql`)**:
  - `products`: Catalog items, pricing, specs, tags, and multi-angle image arrays.
  - `product_variants`: Granular stock inventory per shoe size with cascade foreign keys.
  - `orders`: Structured order records with JSONB items and shipping addresses.
  - `coupons`: Promotional discount rules and minimum order values.
  - `hero_slides` & `returns_exchanges`: Tables for banner CMS and self-serve size exchange requests.
  - `product-images`: Public Supabase Storage bucket with upload policies.
- [x] **Catalog Read Queries (`getProductsFromSupabase` in `supabase.ts`)**:
  - Hydrates active products and variant sizes into the customer storefront on mount.
- [x] **Catalog Mutations Sync to Supabase (`ProductContext.tsx`, `supabase.ts`)**:
  - `createProductInSupabase`, `updateProductInSupabase`, `deleteProductInSupabase`, and `toggleProductStatusInSupabase` write directly to Supabase `products` and `product_variants`.
- [x] **Real-Time Variant Stock Decrement in Database (`ProductContext.tsx`, `supabase.ts`)**:
  - On checkout, `deductVariantStockInSupabase` decrements size variant stock in `product_variants` and increments `total_sold` on `products` in Supabase.
- [x] **Initial Order Insertion & Status Updates (`saveOrderToSupabase`, `updateOrderStatusInSupabase`)**:
  - Asynchronously writes customer order records to Supabase `orders` table and syncs admin status updates.
- [x] **Multi-Device Order History Sync (`OrderContext.tsx`, `ProfilePage.tsx`)**:
  - Customer orders are fetched from Supabase by `customer_email` upon authentication, ensuring order histories are synced across all devices.
- [x] **Live Coupon Validation Engine (`CartPage.tsx`, `supabase.ts`)**:
  - Connects `validateCouponInSupabase()` and `getActiveCouponsFromSupabase()` to live database promos with fallback rules.
- [x] **Self-Serve Size Exchange Sync (`ProfilePage.tsx`, `supabase.ts`)**:
  - Customer size exchange requests are inserted into the Supabase `returns_exchanges` table.
- [x] **Firebase Google Authentication (`AuthContext.tsx`, `LoginPage.tsx`)**:
  - Google OAuth popup flow with persistent session storage.
- [x] **Cart & Pricing Engine (`CartContext.tsx`)**:
  - Persistent cart state, dynamic MRP calculations, free delivery threshold (₹1,999+), and shoe care kit add-on.
- [x] **Offline-First Client Fallback**:
  - Graceful fallback to `localStorage` and curated catalog mocks if database connection is interrupted.

---

### Phase 3A: Admin Operations Portal, RBAC & Merchandising CMS (✅ Completed)
*Goal: Empower store teams with role-based access control, finance/security operations, and core catalog, order, and CMS controls.*

#### ✅ Completed in Phase 3A:
- [x] **Role-Based Access Control & Team Management (`rbac.ts`, `adminAuth.ts`, `TeamSection.tsx`, `AccountSection.tsx`)**:
  - Three roles (`super_admin`, `manager`, `finance`) and 14 granular permissions enforced in UI and Supabase RLS (`20261202_01_admin_rbac.sql`).
  - Super Admin can invite, edit permissions, disable/re-enable, and remove team members via `/admin/team`; per-person Supabase Auth sign-in with legacy fallback when RBAC tables are absent.
- [x] **Finance, P&L & Expense Module (`FinanceSection.tsx`, `financeService.ts`)**:
  - Revenue, Profit & Loss reports, monthly breakdown, and CSV exports (orders, expenses, P&L).
  - COD vs Prepaid payment tracking (`UPI`, `Card`, `NetBanking`, `COD`), configurable footwear GST slabs, and Supabase `expenses` log.
- [x] **Security, 2FA, Fraud & Backup Controls (`SecuritySection.tsx`, `TwoFactorPanel.tsx`, `securityService.ts`, `securityStore.ts`, `fraudDetection.ts`)**:
  - Append-only `audit_logs` with IP/UA stamping, `login_history` + brute-force lockout (`20261202_02_admin_security.sql`), sign out other devices, and TOTP 2FA enrollment/enforcement.
  - Heuristic order fraud risk scoring and `fraud_blocklist` (Phone, Email, IP, Pincode).
  - Full JSON snapshot export, PostgreSQL `.sql` dump export, and product-level restore.
- [x] **Executive Analytics Dashboard (`DashboardSection.tsx`)**:
  - 4 KPI cards (`Gross Revenue`, `Total Orders` + AOV, `Pending Dispatch`, `Total Inventory` + low-stock count).
  - Trailing 7-day revenue bar chart, category sales distribution, low-stock alerts (`stock <= 5`), and top-selling products table.
- [x] **Admin Navigation & Sub-Routes (`AdminPage.tsx`, `AdminSidebar.tsx`)**:
  - Permission-guarded sub-routes: `/admin/dashboard`, `/admin/products` (`/admin/catalog`), `/admin/orders`, `/admin/returns`, `/admin/coupons`, `/admin/banners`, `/admin/footer`, `/admin/finance`, `/admin/security`, `/admin/team`, `/admin/account`.
- [x] **Full Product Catalog UI & Forms (`CatalogSection.tsx`, `ProductFormModal.tsx`, `SizeInventoryManager.tsx`, `ImageUploadField.tsx`)**:
  - Add, edit, delete, and toggle Live/Draft status with primary + 4 additional images uploaded to Supabase Storage (`product-images`).
  - Per-size inventory matrix across UK 1 to UK 12 with gender presets and low-stock / out-of-stock indicators.
- [x] **Order Approval & Status Updates (`OrdersSection.tsx`, `DeclineOrderModal.tsx`, `OrderContext.tsx`)**:
  - Accept (`PENDING` → `SHIPPED`) and Decline (`→ CANCELLED` with reason logging) merchant actions, plus `SHIPPED` → `DELIVERED` confirmation and NimbusPost AWB display when booked at checkout.
- [x] **Per-Page Hero Banner CMS (`BannersSection.tsx`, `BannerFormModal.tsx`, `HeroContext.tsx`, `20261202_04_hero_banners_per_page.sql`)**:
  - Add, edit, activate/deactivate, and reorder slides across Homepage, All Collections, Men, Women, Kids, and Login with desktop, mobile, and WebP asset fields.
- [x] **Coupons CMS (`CouponsSection.tsx`, `CartPage.tsx`)**:
  - Create, search, filter, activate/deactivate, and delete `PERCENT` / `FLAT` coupons with minimum order value and expiry date.
- [x] **36-Hour Size Exchange Queue (`ReturnsSection.tsx`, `ProfilePage.tsx`)**:
  - Exchange-only policy queue (`SCHEDULED_PICKUP` → `IN_TRANSIT` → `COMPLETED` / `REJECTED`) with monetary returns disabled.
- [x] **Storefront Maintenance Mode Switch (`AdminHeader.tsx`, `AdminPage.tsx`, `MaintenanceScreen.tsx`, `App.tsx`)**:
  - Instant one-click toggle in the Admin header to lock the storefront behind a branded maintenance screen.
- [x] **Editable Footer CMS (`FooterSection.tsx`, `FooterContext.tsx`, `Footer.tsx`)**:
  - Structured editor with live preview for brand/perks, collection/support/legal links, 36h exchange copy, contact info, and payment badges synced via `site_settings`.

---

### Phase 3B: Extended Admin Modules, Catalog Specs & AI/Analytics Suite (📋 Planned)
*Goal: Complete the remaining admin portal capabilities across catalog attributes, fulfillment, delivery/pincode pricing, customer retention, moderation, support, promotions, and analytics.*

- [ ] **Dashboard KPIs & AI Smart Insights (`DashboardSection.tsx`)**:
  - Replace static 30-day revenue delta with live period-over-period calculation.
  - Add KPI cards for Net Profit, Active Users, Exchange Requests, Churn Rate, Retention Rate, Revenue at Risk, and Conversion Rate.
  - Add automated **AI Smart Insights** anomaly alerts (weekly sales drops, category cart abandonment, top profitable city).
- [ ] **Extended Catalog Attributes, Brands & Stock Intelligence (`CatalogSection.tsx`, `ProductFormModal.tsx`, `ProductCard.tsx`, `taxonomy.ts`)**:
  - Add **SKU** and **barcode generation** per product/variant.
  - Add **Brand / Company attribution** (e.g., GSR Footwear, Lohith Kumar Shoe Mart, Craft Your Sole) and render directly beneath product images on storefront cards.
  - Expand/align top-level categories (`Slippers`, `Sandals`, `Casual Shoes`, `Sneakers`, `Sports Footwear`, `Ortho`, `Other Accessories`).
  - Add structured footwear fit specs: **Colors**, **Toe Designs** (`Closed`, `Open`, `Single-Strap`, `Multi-Strap`, `Toe-Post`, `Slide`), **Comfort Tags** (`Arch Support`, `Memory Foam`, `Extra Cushion`), and **Toe-Area Width** (`Narrow`, `Normal`, `Wide`).
  - Add **fast-moving item tracking** and **dead-stock analysis**.
- [ ] **Full Order Pipeline, 80×40 Labels & ₹10 COD Fee (`OrdersSection.tsx`, `order.ts`, `CartPage.tsx`)**:
  - Expand status transitions across *Pending → Confirmed → Packed → Shipped → Out for Delivery → Delivered* (and *Declined/Cancelled*).
  - Build **automated 80×40 printable shipping labels** (name, full address, phone, barcode/order ID) and admin-side invoice/receipt printing.
  - Implement and track the **₹10 COD fee** in checkout (`CartPage.tsx`), order totals, and Finance reports.
- [ ] **Delivery, Pincode & Charges Management (`/admin/delivery`)**:
  - Admin editor for standard and region-wise delivery charges.
  - Serviceable pincode CRUD with per-pincode estimated delivery days and COD availability toggles, wired to storefront pincode checks (`ProductDetailPage.tsx`, `CartPage.tsx`).
  - Regional shipping performance analytics.
- [ ] **Banner Resize, Today's Deals & Multi-Language CMS (`BannersSection.tsx`, `Hero.tsx`)**:
  - In-admin image cropping/resizing, compact main hero height option, and **"Today's Deals"** banner controls.
  - Multi-language content management (i18n) for product descriptions, banners, and notifications.
- [ ] **Customer Management & Churn Prediction (`/admin/customers`)**:
  - User directory with order history, login activity, loyalty status, and account block/restrict actions.
  - Churn risk scoring (`Low`, `Medium`, `High`) based on inactivity, purchase frequency, and cart abandonment, with targeted re-engagement offer triggers.
- [ ] **Review & Rating Moderation (`/admin/reviews`)**:
  - Moderation queue to **Approve** (publish), **Hide** (unpublish), or **Report/Flag Misuse** on customer reviews, highlight verified buyers, and inspect Comfort/Quality/Durability/Fit sub-ratings.
- [ ] **Customer Support & Case Management (`/admin/support`, `StorefrontInfoPages.tsx`)**:
  - Support ticket queue (`FV-YYYY-XXXXXX`) filterable by Status (*Open, In Progress, Resolved, Closed*), Category (*Order, Size/Fit, Exchange, Payment, Technical*), Date, and Priority (*High, Medium, Low*).
  - Direct customer replies, internal admin-only notes, priority overrides, and spam ticket deletion.
- [ ] **Promotions & AI Recommendation Controls (`CouponsSection.tsx` / `/admin/offers`)**:
  - Festival/flash sales scheduler, BOGO offers, first-time user discounts, and referral/loyalty rewards.
  - Admin controls for "Frequently Bought Together," trending footwear, seasonal collections, and personalized size/shape recommendation rules.
- [ ] **Analytics & Reporting Suite (`/admin/analytics`)**:
  - Daily/weekly/monthly/yearly sales charts, expense breakdowns, net profit margins, and **AI sales forecasting**.
  - State/city revenue heatmaps, best-selling products, most-searched/voice-searched terms, and peak shopping hour graphs.

---

### Phase 4: Headless Checkout, Payment Gateway & Courier Logistics (`nimbuspost.ts`)
*Goal: Convert high-intent customer traffic into completed transactions with seamless Indian payments and logistics.*

- [ ] ⚠️ **Payment Gateway / Headless Checkout Integration (`FR-11`)**:
  - Replace simulated prepaid checkout in `CartPage.tsx` with a live payment gateway / headless checkout.
  - Native support for UPI Intent (GPay, PhonePe, Paytm), Credit/Debit Cards, NetBanking, and verified COD (with **₹10 COD fee**).
- [ ] ⚠️ **Webhook Verification & Serverless Payment Confirmation (`FR-10`)**:
  - Edge/Serverless function to verify payment signatures before confirming orders in the Supabase `orders` table.
- [ ] ⚠️ **Live Pincode Serviceability & Delivery SLA Query (`FR-04`)**:
  - Combine admin-configured pincode/delivery rules with courier serviceability API (`nimbuspost.ts`) across Indian pincodes.
  - Display exact estimated delivery turnaround and COD eligibility replacing mock date math in `ProductDetailPage.tsx`.
- [ ] ⚠️ **Automated Courier Fulfillment & 80×40 Label Generation (`FR-15`)**:
  - Trigger automated Air Waybill (AWB) generation upon order approval/packing in Admin (`nimbuspost.ts`).
  - Automated **80×40** shipping label & GST invoice PDF/print generation directly from `OrdersSection.tsx`.
- [ ] **Contact, Support Ticket & Newsletter Persistence (`FR-14`)**:
  - Wire `/contact` form (`FV-YYYY-XXXXXX` cases) and footer newsletter input to Supabase.

---

### Phase 5: Customer Notifications, Real-Time Tracking & Engagement
*Goal: Maximize customer post-purchase delight, minimize return-to-origin (RTO), and build brand community.*

- [ ] **Automated WhatsApp & SMS Updates (`FR-16`)**:
  - Real-time WhatsApp notifications via Shiprocket Engage / Twilio on order confirmation, dispatch, out-for-delivery, and successful delivery.
  - 1-click address confirmation to reduce COD Return-to-Origin (RTO).
- [ ] **Live Public Order Tracking (`/track-order`)**:
  - Direct live query against Shiprocket tracking webhooks using Order Number + Phone/Email.
  - Interactive multi-stop progress tracker (Order Placed → Picked Up → In Transit → Out for Delivery → Delivered).
- [ ] **Verified Customer Review & Photo Upload Engine (`FR-30`)**:
  - Post-delivery email/WhatsApp invite for customers to submit star ratings, fit reviews, and photos of their shoes.
  - Supabase table `product_reviews` with admin moderation before public display.
- [ ] **Customer Wishlist Cloud Synchronization**:
  - Upgrade `WishlistContext` from `localStorage` to sync with Supabase authenticated user profiles.
  - "Back in Stock" notification triggers when a favorited out-of-stock size is replenished in Admin.

---

### Phase 6: Customization Studio, 3D Soles & Omnichannel Scale
*Goal: Deliver on the brand promise of "CraftYourSole" with bespoke personalization and offline presence.*

- [ ] **"Craft Your Sole" Interactive 3D Customizer (`FR-35`)**:
  - WebGL / Three.js 3D shoe visualizer allowing customers to customize upper leather tones, thread embroidery patterns, sole materials, and personalized heel debossing.
  - Real-time custom price calculation and production queue tracking for Agra & Jaipur artisan workshops.
- [ ] **Algorithmic Foot Sizing Scanner (`FR-36`)**:
  - Camera-guided A4 sheet foot scanning tool within the browser to recommend exact UK sizing and wide/narrow fit suitability.
- [ ] **Omnichannel POS & Pop-up Store Integration (`FR-37`)**:
  - Unified inventory sync between online warehouse and offline retail pop-ups / trunk shows.
- [ ] **B2B Bulk & Corporate Gifting Portal**:
  - Dedicated wholesale inquiry flow for wedding party bulk orders, royal velvet sherwani sets, and corporate gifting.

---

## 🎯 Immediate Launch Blockers & Action Checklist

Before launching the storefront to the public, the following key action items must be completed:

| # | Action Item | Priority | Target Files / Scope | Deliverable |
| :-: | :--- | :---: | :--- | :--- |
| **1** | **Phase 3 RLS Lockdown on Store Tables** | 🚨 P0 | `supabase/migrations/20261202_03_lock_down_tables.sql` | Lock `orders`, `products`, `coupons`, etc. to authenticated admin permissions |
| **2** | **Live Payment Gateway & UPI Integration** | 🚨 P0 | `src/routes/CartPage.tsx` | Real prepaid payment processing, signature check, and ₹10 COD fee |
| **3** | **Payment Webhook Verification** | 🚨 P0 | Supabase Edge Functions | Verified transaction callbacks before order confirmation |
| **4** | **Live Pincode Serviceability & Delivery Charges** | 🚨 P1 | `src/routes/CartPage.tsx`, `src/routes/ProductDetailPage.tsx`, `/admin/delivery` | Admin-editable delivery/COD rules & real SLA dates per PIN |
| **5** | **Admin 80×40 Shipping Labels & AWB** | 🚨 P1 | `src/routes/admin/OrdersSection.tsx`, `src/services/nimbuspost.ts` | Printable 80×40 shipping labels, invoices, and full order status pipeline |
| **6** | **Support Ticket Queue (`FV-YYYY-XXXXXX`) & Contact Sync** | ⚠️ P2 | `src/routes/StorefrontInfoPages.tsx`, `/admin/support` | Persistent customer tickets, replies, internal notes, and newsletter sync |
| **7** | **Review Moderation & Customer Directory** | ⚠️ P2 | `/admin/reviews`, `/admin/customers` | Approve/hide/flag reviews and manage customers & churn risk |

---

## 🧪 Technical Debt & Engineering Milestones

### 1. Automated Testing Suite
- [ ] **Unit Tests (Vitest)**:
  - Objective Best Seller scoring algorithm edge cases (`bestSellerAlgorithm.test.ts`).
  - Cart dynamic pricing, discount thresholds, and coupon validation (`CartContext.test.tsx`).
  - Variant stock deduction logic (`ProductContext.test.tsx`).
- [ ] **Component Integration Tests**:
  - Infinite hero swipe gesture handling.
  - Sizing selector state transitions and out-of-stock disabling.
- [ ] **End-to-End Smoke Tests (Playwright)**:
  - Complete customer checkout flow from homepage search to order confirmation.
  - Admin login, product creation, stock adjustment, and order state transition.

### 2. Security & RLS Lockdown
- [x] Implement per-person Supabase Auth RBAC (`super_admin`, `manager`, `finance`), 14 granular permissions, 2FA/MFA, audit logging, login lockout, and fraud blocklist (`20261202_01_admin_rbac.sql`, `20261202_02_admin_security.sql`).
- [ ] Enforce Phase 3 RLS lockdown on live store tables (`20261202_03_lock_down_tables.sql`) — verified `orders` still returns rows to `anon` in live Supabase and needs re-application.
- [ ] Remove legacy shared-credential fallback (`VITE_ADMIN_USER` / `VITE_ADMIN_PASSWORD` in `AdminPage.tsx`) once Phase 3 is enforced and all team members use RBAC accounts.

### 3. Performance & Asset Delivery
- [ ] Migrate local photography in `src/assets/hero/` to a globally distributed Image CDN (Cloudinary / Supabase Image Transformation) with automatic AVIF/WebP generation and responsive `srcset`.
- [ ] Implement Redis / Edge caching for public catalog queries.

---

### 4. Mock, Demo & Placeholder Data Removal
> Full line-by-line inventory tracked in [`MOCK_DATA_AUDIT.md`](./MOCK_DATA_AUDIT.md).

- [ ] Remove all fallback/placeholder catalog data (`FALLBACK_BEST_SELLERS`, `WOMEN_PLACEHOLDER_PRODUCTS`, `PRODUCT_CATALOG_DETAILS` fallbacks, `ALL_PRODUCTS` in `search.ts`, `MOCK_IDS`).
- [ ] Remove demo orders (`INITIAL_ORDERS`, `resetOrders` / "Load Demo Orders"), sample reviews (`SAMPLE_PRODUCT_REVIEWS`), default coupons/returns (`DEFAULT_COUPONS`, `DEFAULT_RETURNS`, offline coupon fallback in `CartPage.tsx`), and static dashboard KPI delta (`DashboardSection.tsx`).
- [ ] Remove security/auth demo fallbacks (`DEFAULT_AUDIT_LOGS`, `DEFAULT_LOGIN_HISTORY`, `'123456'` 2FA bypass, simulated IP/restore in `securityService.ts` / `SecuritySection.tsx`, `DEFAULT_BLOCKLIST`, hardcoded admin fallback credentials in `AdminPage.tsx`).
- [ ] Remove NimbusPost simulation modes and mock pincode ETA math in `ProductDetailPage.tsx`.
- [ ] Separate/remove seed `INSERT` statements from production `supabase-schema.sql`.

---

## 📊 Functional Requirements Traceability Matrix

| Requirement ID | Description | Module / File | Current Status |
| :--- | :--- | :--- | :---: |
| **FR-01** | Dual-orientation infinite hero slider | `Hero.tsx`, `HeroContext.tsx` | ✅ Completed |
| **FR-02** | 3-column gender poster selection | `GenderSelection.tsx` | ✅ Completed |
| **FR-03** | Algorithmic best sellers shelf | `BestSellers.tsx`, `bestSellerAlgorithm.ts` | ✅ Completed |
| **FR-04** | Pincode serviceability & courier SLA | `CartPage.tsx` | 🚧 In Progress |
| **FR-05** | Men's collection promotional showcase | `MenCollectionShowcase.tsx` | ✅ Completed |
| **FR-06** | Women's floral showcase | `WomensCollection.tsx` | ✅ Completed |
| **FR-07** | Admin credential authentication | `AdminLoginPage.tsx`, `AdminPage.tsx` | ✅ Completed |
| **FR-08** | Multi-faceted collections filtering | `CollectionsPage.tsx` | ✅ Completed |
| **FR-09** | UK 1–12 variant sizing matrix | `ProductDetailModal.tsx`, `ProductDetailPage.tsx` | ✅ Completed |
| **FR-10** | Secure customer address capture | `CartPage.tsx`, `supabase-schema.sql` | ✅ Completed |
| **FR-11** | Shiprocket 1-click headless checkout | `CartPage.tsx` | 🚧 In Progress |
| **FR-12** | Printable GST tax invoices | `ProfilePage.tsx` | ✅ Completed |
| **FR-13** | Self-serve customer size exchange | `ProfilePage.tsx` | ✅ Completed |
| **FR-14** | Contact, support tickets (`FV-YYYY-XXXXXX`) & newsletter persistence | `StorefrontInfoPages.tsx`, `Footer.tsx`, Admin Support | 📋 Planned |
| **FR-15** | Automated AWB, 80×40 labels & full order pipeline | `OrdersSection.tsx`, `nimbuspost.ts` | 🚧 In Progress |
| **FR-16** | WhatsApp & SMS dispatch notifications | Third-party webhook / backend | 📋 Planned |
| **FR-23** | Product catalog CRUD, SKU/barcode, brand & fit specs | `CatalogSection.tsx`, `ProductFormModal.tsx` | 🚧 In Progress |
| **FR-24** | Per-size variant inventory management | `SizeInventoryManager.tsx` | ✅ Completed |
| **FR-25** | Dashboard KPIs, AI Smart Insights & Analytics Suite | `DashboardSection.tsx`, `FinanceSection.tsx` | 🚧 In Progress |
| **FR-26** | Storefront maintenance mode switch | `AdminHeader.tsx`, `AdminPage.tsx`, `App.tsx` | ✅ Completed |
| **FR-27** | Direct image upload to Supabase bucket | `ImageUploadField.tsx` | ✅ Completed |
| **FR-28** | Per-page Hero banner & Footer CMS management | `BannersSection.tsx`, `FooterSection.tsx` | ✅ Completed |
| **FR-29** | Coupons, flash/BOGO offers & AI recommendations | `CouponsSection.tsx` | 🚧 In Progress |
| **FR-30** | Customer review moderation & verified photo reviews | `ProductDetailPage.tsx`, Admin Reviews | 📋 Planned |
| **FR-31** | Admin RBAC, Team Roles, Finance P&L & Security/2FA | `TeamSection.tsx`, `FinanceSection.tsx`, `SecuritySection.tsx` | ✅ Completed |
| **FR-32** | Delivery charges, serviceable pincodes & COD fee (₹10) | `CartPage.tsx`, Admin Delivery | 📋 Planned |
| **FR-33** | Customer directory & churn prediction | Admin Customers | 📋 Planned |
| **FR-35** | "Craft Your Sole" 3D shoe visualizer | Future module | 📋 Planned |
| **FR-38** | Rollup code-splitting & Web Vitals | `vite.config.ts`, `App.tsx` | ✅ Completed |
