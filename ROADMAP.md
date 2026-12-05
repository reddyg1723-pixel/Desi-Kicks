# 🗺️ Desi-Kicks / CraftYourSole — Product & Technical Roadmap

> **Target Release:** Q1/Q2 2026  
> **Repository:** `Desi-Kicks`  
> **Brand Identity:** CraftYourSole (`craftyoursole.in`)  
> **Status:** Pre-Launch Beta — Phase 0 (Launch Safety) is the top priority; Phase 3B & Phase 4 in progress  
> **Last Updated:** 2026-12-05 (revised after a full codebase review)  

---

## 📌 Executive Summary

**Desi-Kicks** unites centuries-old Indian footwear artistry (Amritsar royal mojaris, Agra handcrafted leather formals, Kolhapuri chappals) with 21st-century ergonomic shoe mechanics (dual-density orthopedic memory foam, shock-absorbing EVA, breathable AirKnit meshes).

This document outlines the product vision, technical milestones, requirements traceability, and delivery timeline — from launch safety work through omnichannel scale.

### What changed in this revision (2026-12-05)

A full review of every page and service found that the storefront and admin portal are feature-rich, but **several "completed" items only work inside one browser, or trust the browser for money and stock**. This revision:

1. Adds **Phase 0: Launch Safety & Trust** — work that must finish before taking real payments.
2. Corrects stale entries: Cashfree checkout, admin delivery charges, phone sign-in, and the 3D viewer are already built; the roadmap said otherwise.
3. Downgrades items marked ✅ that do not fully work (maintenance mode, 36h exchange window, GST invoice, collection filters).
4. Fixes provider names: payments run on **Cashfree** and shipping on **NimbusPost** (not Shiprocket).
5. Refreshes the mock/placeholder-data checklist against the current code.

---

## 🚦 Status Legend

| Status Icon | Meaning | Definition |
| :---: | :--- | :--- |
| ✅ | **Completed** | Production-ready, verified in code, passing lint and typecheck. |
| 🟡 | **Partial** | Works in the UI, but a known gap stops it being production-ready (gap stated inline). |
| 🚧 | **In Progress** | Active development underway or integration pending. |
| 📋 | **Planned** | Scoped, prioritized, scheduled for subsequent sprint waves. |
| ⚠️ | **Launch Blocker** | Critical prerequisite before accepting live public transactions. |

---

## 🧭 Phased Delivery Plan

```mermaid
flowchart TD
    P0["Phase 0: Launch Safety & Trust (Blocker — Now)"] --> P4
    P1["Phase 1: Storefront & Discovery (Complete)"] --> P2["Phase 2: Relational DB & Auth (Complete)"]
    P2 --> P3["Phase 3A: Admin Portal, RBAC & CMS (Complete, with gaps)"]
    P3 --> P3B["Phase 3B: Extended Admin Modules & AI Suite (Planned)"]
    P3 --> P4["Phase 4: Server Checkout, Payments & Logistics (In Progress)"]
    P4 --> P5["Phase 5: Real-time Tracking & Alerts (Planned)"]
    P5 --> P6["Phase 6: Custom Soles & Omnichannel Scale (Planned)"]

    style P0 fill:#fee2e2,stroke:#dc2626,stroke-width:3px;
    style P1 fill:#dcfce7,stroke:#16a34a,stroke-width:2px;
    style P2 fill:#dcfce7,stroke:#16a34a,stroke-width:2px;
    style P3 fill:#dcfce7,stroke:#16a34a,stroke-width:2px;
    style P3B fill:#fef3c7,stroke:#d97706,stroke-width:2px;
    style P4 fill:#e0f2fe,stroke:#0284c7,stroke-width:2px;
    style P5 fill:#f3e8ff,stroke:#9333ea,stroke-width:2px;
    style P6 fill:#f1f5f9,stroke:#64748b,stroke-width:2px;
```

---

## 🚨 Phase 0: Launch Safety & Trust (⚠️ Blocker — Do First)
*Goal: Make sure no secret, payment, or order can be faked or stolen from the browser before real customers pay.*

### 0.1 Secrets out of the browser bundle ⚠️ P0
Every `VITE_*` variable is compiled into the public JavaScript. A review of the current `dist/` build confirmed these are readable by anyone visiting the site:

| Secret | Used in | Risk |
| :--- | :--- | :--- |
| `VITE_CASHFREE_SECRET_KEY` | `services/cashfree.ts` (`x-client-secret` header) | Anyone can create orders, read payments, or issue refunds on the merchant account |
| `VITE_NIMBUSPOST_API_SECRET` | `services/nimbuspost.ts` | Anyone can book or cancel shipments billed to the account |
| `VITE_ADMIN_PASSWORD` | `AdminPage.tsx` legacy login | Anyone can open the admin portal while legacy mode is active |

- [ ] ⚠️ **Rotate** the Cashfree secret, NimbusPost secret, and admin password now (the old values are already public in any deployed build).
- [ ] ⚠️ Move Cashfree order creation and verification into a **Supabase Edge Function** (`create-payment`, `verify-payment`); the browser receives only the `payment_session_id`.
- [ ] ⚠️ Move NimbusPost booking and tracking calls into an Edge Function (`book-shipment`, `track-shipment`); remove the `/api/nimbuspost` and `/api/cashfree*` pass-through proxies from `vite.config.ts` and `nginx.conf.template`.
- [ ] ⚠️ Delete `VITE_CASHFREE_SECRET_KEY`, `VITE_NIMBUSPOST_API_*`, `VITE_ADMIN_USER`, `VITE_ADMIN_PASSWORD` from `.env`, `Dockerfile`, and `cloudbuild.yaml`; store them as Edge Function secrets.
- [ ] Add a CI check that fails the build if `dist/` contains known secret prefixes.

### 0.2 Server-authoritative orders ⚠️ P0
Today `CartPage.tsx` decides the order total, whether payment succeeded, and deducts stock — all in the browser.

- [ ] ⚠️ Edge Function `place-order`: recompute prices from `products`, re-validate the coupon, apply delivery settings, check stock, and insert the order in one transaction.
- [ ] ⚠️ Confirm prepaid orders only from a **verified Cashfree webhook** (signature check), never from the browser redirect alone.
- [ ] ⚠️ Deduct variant stock inside the same transaction (row lock or `UPDATE … WHERE stock >= qty`) to prevent overselling.
- [ ] Generate order numbers on the server (current random `CYS-YYYY-NNNNNN` can collide).

### 0.3 Database lockdown ⚠️ P0
- [ ] ⚠️ Re-apply and verify `20261202_03_lock_down_tables.sql` — `orders` still returned rows to `anon` in live Supabase at last check.
- [ ] Customers read only their own orders (match on the Firebase-verified email/phone via an Edge Function or Supabase third-party auth), not by client-supplied email.
- [ ] Remove the legacy shared-password admin mode entirely once every admin has an RBAC account.

### 0.4 "Completed" features that only work in one browser
- [ ] **Maintenance mode** — stored in `localStorage` (`App.tsx`), so only the admin's own browser sees it. Move the flag to `site_settings` and read it in `CustomerLayout`.
- [ ] **36-hour exchange window** — not enforced. Orders have no `deliveredAt` timestamp, so "Request Size Exchange" shows on every delivered order forever. Add `delivered_at` to `orders`, set it on the `DELIVERED` transition, and enforce the window on the server.
- [ ] **Customer reviews** — saved only in `localStorage`; every new review is labelled "Verified buyer". Move to a `product_reviews` table with moderation (see FR-30).
- [ ] **Contact form** (`/contact`) — shows "Thank you" but sends nothing. Persist to a `support_tickets` table or send email.
- [ ] **Track order** (`/track-order`) — echoes the ID back without looking anything up. Wire to order number + phone lookup.
- [ ] **Pincode check** on product pages — delivery date is guessed from the PIN's last digit. Replace with NimbusPost serviceability (FR-04).

### 0.5 Honest data & compliance
- [ ] Replace the placeholder GSTIN (`29AAACC1234F1Z5`) and registered address on the invoice (`ProfilePage.tsx`) with real values; add HSN codes and a CGST/SGST/IGST breakdown so it qualifies as a GST tax invoice.
- [ ] Product page: compute the star breakdown from real reviews (currently hardcoded 86/11/3%).
- [ ] SEO structured data: mark `OutOfStock` when total stock is 0 (currently `InStock` whenever the product is active), and omit `aggregateRating` when there are no reviews (currently defaults to 4.8).
- [ ] Align the Shipping Policy page ("free shipping on all orders") with the admin delivery settings, which may charge a fee.
- [ ] Use `SUPPORT_EMAIL` on the Returns page instead of the hardcoded address.

---

## 📅 Detailed Phase Breakdown

### Phase 1: Core Storefront, Responsive Art Direction & Discovery (✅ Completed, one gap)
*Goal: Provide a lightning-fast, visually captivating customer experience celebrating Indian artisanal footwear.*

- [x] **Infinite Hero Slider (`Hero.tsx`)**:
  - Touch-swipe gestures for mobile and mouse-drag for desktop.
  - Dual-orientation `<picture>` art direction (16:9 widescreen desktop & 9:16 portrait mobile).
  - Virtual cloned slides for seamless, continuous looping with no visual snapback.
  - Hover/touch pause controls and indicator dots.
- [x] **Gender Selection Cards (`GenderSelection.tsx`)**:
  - 3-column curated poster grid in 4:5 aspect ratio for Men, Women, and Kids collections.
- [x] **Algorithmic Best Sellers Shelf (`BestSellers.tsx`, `bestSellerAlgorithm.ts`)**:
  - Objective 4-pillar scoring: sales volume (45%), Bayesian rating confidence (25%), variant stock availability (15%), merchant boosts (15%).
- [x] **Men's, Women's & Kids' Collection Showcases (`MenCollectionShowcase.tsx`, `WomensCollection.tsx`, `KidsCollectionShowcase.tsx`, `AllCollectionsShowcase.tsx`)**:
  - Per-gender promotional sliders and subcategory quick-filter tiles with live counts.
- [ ] 🟡 **Collections Catalog Filtering (`CollectionsPage.tsx`)**:
  - ✅ Subcategory filter (synced to the URL), sorting by Featured / Price / Rating, and empty-state suggestions.
  - ❌ Gender, UK size, in-stock and price-bracket filters: built in `CollectionFilters.tsx` / `collectionFilters.ts` but **not rendered on any page**. Wire them into `CollectionsPage.tsx` with URL params.
- [x] **Product Detail Experience (`ProductDetailModal.tsx`, `ProductDetailPage.tsx`)**:
  - Quick-view modal and deep-linkable `/products/:slug` pages, 5-angle gallery, UK size grid with live stock, material specs, artisan story.
  - Interactive 3D viewer with admin-uploaded `.glb` models and automatic left/right pair orientation (`Footwear3DViewer.tsx`, `footwear3d.ts`).
- [x] **Storefront Information Pages (`StorefrontInfoPages.tsx`)**:
  - About, Size & Fit Guide, Shipping, Returns & Exchange, Authenticity, Contact, Track Order, Privacy, Terms, FAQs. (Contact and Track Order are UI-only — see Phase 0.4.)
- [x] **Search & Navigation (`Navbar.tsx`, `MobileSearch.tsx`, `BottomNav.tsx`)**.
- [x] **Automated XML Sitemap (`scripts/generate-sitemap.mjs`)** during `prebuild`.

---

### Phase 2: Full-Stack Persistence, Auth & Relational Catalog (✅ Completed — server hardening in Phase 0)
*Goal: Establish robust database schemas, secure authentication, and offline-first client resilience.*

- [x] **Supabase PostgreSQL Relational Schema (`supabase-schema.sql`, `supabase/migrations/`)**:
  - `products`, `product_variants`, `orders`, `coupons`, `hero_slides`, `returns_exchanges`, `site_settings`, `faqs`, and the `product-images` storage bucket.
- [x] **Catalog Reads & Admin Mutations (`ProductContext.tsx`, `supabase.ts`)**.
- [x] 🟡 **Variant Stock Decrement** — works, but runs from the browser after checkout; moves server-side in Phase 0.2.
- [x] 🟡 **Order Insertion & Status Updates** — works, but the browser writes the order; moves server-side in Phase 0.2.
- [x] **Multi-Device Order History Sync** by customer email/phone (tighten with Phase 0.3).
- [x] **Live Coupon Validation** — server-validated only; no client-side codes.
- [x] **Self-Serve Size Exchange Sync** to `returns_exchanges` (window enforcement in Phase 0.4).
- [x] **Firebase Authentication (`AuthContext.tsx`, `LoginPage.tsx`)** — Google sign-in **and** Indian mobile OTP sign-in with invisible reCAPTCHA, safe post-login redirects.
- [x] **Cart & Pricing Engine (`CartContext.tsx`)** — persistent cart, MRP/discount math, admin-configurable delivery fee, free-delivery threshold and COD fee via `DeliveryContext`.
- [x] **Offline-First Client Fallback** to `localStorage` when Supabase is unreachable.

---

### Phase 3A: Admin Operations Portal, RBAC & Merchandising CMS (✅ Completed, with gaps)
*Goal: Empower store teams with role-based access, finance/security operations, and catalog, order, and CMS controls.*

- [x] **Role-Based Access Control & Team Management** — `super_admin`, `manager`, `finance` roles with granular permissions (incl. new `faqs.manage`), enforced in UI and RLS.
- [x] **Finance, P&L & Expense Module (`FinanceSection.tsx`, `financeService.ts`)** — note: GST slab settings are stored in `localStorage`; move to `site_settings`.
- [x] **Security, 2FA, Fraud & Backup Controls** — audit logs, login history, lockout, TOTP 2FA, fraud scoring and blocklist.
- [x] **Executive Analytics Dashboard (`DashboardSection.tsx`)**.
- [x] **Product Catalog CRUD, Image & 3D Model Upload (`CatalogSection.tsx`, `ProductFormModal.tsx`, `ImageUploadField.tsx`, `Model3DUploadField.tsx`)**.
- [x] **Per-Size Inventory Matrix (`SizeInventoryManager.tsx`)**.
- [x] **Order Approval & Status Updates (`OrdersSection.tsx`, `DeclineOrderModal.tsx`)**.
- [x] **Per-Page Hero Banner CMS (`BannersSection.tsx`, `HeroContext.tsx`)**.
- [x] **Coupons CMS (`CouponsSection.tsx`)**.
- [x] **Delivery Charges Settings (`DeliverySection.tsx`, `DeliveryContext.tsx`)** — standard fee, free-delivery threshold, COD fee, and default delivery estimate, used at checkout and on product pages.
- [x] 🟡 **36-Hour Size Exchange Queue (`ReturnsSection.tsx`)** — queue works; the 36h window is not enforced (Phase 0.4).
- [x] **Editable Footer CMS (`FooterSection.tsx`)**.
- [ ] 🚧 **FAQ CMS (`FaqsSection.tsx`, `20261205_01_faqs.sql`, `FaqsPage`)** — admin add/edit/reorder/publish of FAQs, storefront search and category filters, `FAQPage` structured data. Uncommitted; needs the migration run in Supabase.
- [ ] 🟡 **Storefront Maintenance Mode Switch** — toggle exists but only affects the admin's own browser (Phase 0.4).

---

### Phase 3B: Extended Admin Modules, Catalog Specs & AI/Analytics Suite (📋 Planned)
*Goal: Complete remaining admin capabilities across catalog attributes, fulfillment, customer retention, moderation, support, promotions, and analytics.*

- [ ] **Dashboard KPIs & AI Smart Insights (`DashboardSection.tsx`)**:
  - Replace the static 30-day revenue delta with live period-over-period calculation.
  - Add KPI cards for Net Profit, Active Users, Exchange Requests, Churn Rate, Retention Rate, Revenue at Risk, and Conversion Rate.
  - Automated anomaly alerts (weekly sales drops, category cart abandonment, top profitable city).
- [ ] **Extended Catalog Attributes, Brands & Stock Intelligence**:
  - **SKU** and **barcode generation** per product/variant.
  - **Brand / Company attribution** rendered beneath product images on storefront cards.
  - Expanded top-level categories (`Slippers`, `Sandals`, `Casual Shoes`, `Sneakers`, `Sports Footwear`, `Ortho`, `Other Accessories`).
  - Structured fit specs: **Colors**, **Toe Designs**, **Comfort Tags**, **Toe-Area Width**.
  - **Fast-moving item tracking** and **dead-stock analysis**.
- [ ] **Full Order Pipeline & 80×40 Labels (`OrdersSection.tsx`, `order.ts`)**:
  - Statuses *Pending → Confirmed → Packed → Shipped → Out for Delivery → Delivered* (and *Declined/Cancelled*), recording `delivered_at`.
  - **80×40 printable shipping labels** and admin-side invoice printing.
  - COD fee is already configurable (Phase 3A); add it as a separate line in order records and Finance reports.
- [ ] **Pincode-Level Delivery Rules (`/admin/delivery`)**:
  - Region/pincode-wise charges, serviceable-pincode CRUD with delivery days and COD toggles, wired to product-page and checkout pincode checks.
  - Regional shipping performance analytics.
- [ ] **Banner Resize, Today's Deals & Multi-Language CMS**.
- [ ] **Customer Management & Churn Prediction (`/admin/customers`)**.
- [ ] **Review & Rating Moderation (`/admin/reviews`)** — depends on the `product_reviews` table (Phase 0.4 / FR-30).
- [ ] **Customer Support & Case Management (`/admin/support`)** — ticket queue (`FV-YYYY-XXXXXX`) fed by the `/contact` form.
- [ ] **Promotions & Recommendation Controls (`/admin/offers`)** — flash sales, BOGO, first-order discounts, referrals; "Frequently Bought Together" and smarter "You may also like" (currently the first 4 active products).
- [ ] **Analytics & Reporting Suite (`/admin/analytics`)**.

---

### Phase 4: Server Checkout, Payment Gateway & Courier Logistics (🚧 In Progress)
*Goal: Convert high-intent traffic into completed, verified transactions with Indian payments and logistics.*

- [x] 🟡 **Cashfree Checkout (`services/cashfree.ts`, `CartPage.tsx`)** — UPI, cards, net banking via the Cashfree JS SDK, plus 3DS/bank-redirect resume. Gap: secret key and verification run in the browser → Phase 0.1/0.2.
- [x] **Cash on Delivery** with an admin-configurable COD fee.
- [x] 🟡 **NimbusPost Booking at Checkout (`services/nimbuspost.ts`)** — AWB booked when an order is placed. Gap: credentials in the browser (Phase 0.1); falls back to a simulated booking when unconfigured.
- [ ] ⚠️ **Webhook Verification & Serverless Payment Confirmation (`FR-10`)** — see Phase 0.2.
- [ ] ⚠️ **Live Pincode Serviceability & Delivery SLA (`FR-04`)** — NimbusPost serviceability plus admin pincode rules, replacing the PIN-digit guess in `ProductDetailPage.tsx`.
- [ ] **Book Shipment on Admin Approval (`FR-15`)** — move AWB creation from checkout to the "Accept & Ship" action, so declined orders never get a shipment.
- [ ] **Contact, Support Ticket & Newsletter Persistence (`FR-14`)**.

---

### Phase 5: Customer Notifications, Real-Time Tracking & Engagement (📋 Planned)
*Goal: Maximize post-purchase delight, minimize return-to-origin (RTO), and build community.*

- [ ] **Automated WhatsApp, SMS & Email Updates (`FR-16`)** on confirmation, dispatch, out-for-delivery, and delivery; 1-click COD address confirmation to reduce RTO. Respect the notification preferences customers already set in Profile → Settings (currently saved but unused).
- [ ] **Live Public Order Tracking (`/track-order`)** via NimbusPost tracking webhooks using Order Number + Phone/Email.
- [ ] **Verified Customer Review & Photo Engine (`FR-30`)** — post-delivery review invite; only customers with a delivered order for that product get the "Verified buyer" badge.
- [ ] **Cloud Wishlist, Addresses & Fit Profile** — move `WishlistContext`, saved addresses, and shoe-size profile from `localStorage` to the signed-in user's Supabase profile; "Back in Stock" alerts.
- [ ] **SoleCoins Rewards Ledger** — the Wallet tab promises 5% back but no ledger exists (balance is always 0). Either build the ledger or hide the tab until it does.

---

### Phase 6: Customization Studio, 3D Soles & Omnichannel Scale (📋 Planned)
*Goal: Deliver on the "CraftYourSole" promise with bespoke personalization and offline presence.*

- [ ] **"Craft Your Sole" Interactive 3D Customizer (`FR-35`)** — builds on the existing Three.js / `<model-viewer>` 3D viewer: upper tones, embroidery, sole materials, heel debossing, live pricing, artisan production queue.
- [ ] **Algorithmic Foot Sizing Scanner (`FR-36`)** — camera-guided A4 foot scan (MediaPipe is already a dependency).
- [ ] **Omnichannel POS & Pop-up Store Integration (`FR-37`)**.
- [ ] **B2B Bulk & Corporate Gifting Portal**.

---

## 🎯 Launch Blockers & Action Checklist (re-prioritized)

| # | Action Item | Priority | Target Files / Scope | Deliverable |
| :-: | :--- | :---: | :--- | :--- |
| **1** | **Rotate leaked secrets & remove them from the bundle** | 🚨 P0 | `.env`, `cashfree.ts`, `nimbuspost.ts`, `AdminPage.tsx`, Edge Functions | No secret in `dist/`; old keys revoked |
| **2** | **Server-side order placement & payment webhook** | 🚨 P0 | Edge Functions `place-order`, `cashfree-webhook`; `CartPage.tsx` | Prices, coupon, stock, and payment verified on the server |
| **3** | **RLS lockdown on store tables** | 🚨 P0 | `20261202_03_lock_down_tables.sql` | `anon` cannot read orders; customers see only their own |
| **4** | **Remove legacy shared admin login** | 🚨 P0 | `AdminPage.tsx`, `adminAuth.ts` | RBAC accounts only |
| **5** | **Real GSTIN & GST-compliant invoice** | 🚨 P1 | `ProfilePage.tsx` | Valid tax invoice with HSN and tax split |
| **6** | **Global maintenance mode** | 🚨 P1 | `App.tsx`, `AdminPage.tsx`, `site_settings` | Toggle affects every visitor |
| **7** | **Enforce 36h exchange window** | 🚨 P1 | `orders.delivered_at`, `ProfilePage.tsx`, Edge Function | Exchange offered and accepted only within 36h |
| **8** | **Live pincode serviceability** | 🚨 P1 | `ProductDetailPage.tsx`, `CartPage.tsx`, NimbusPost | Real ETA and COD eligibility per PIN |
| **9** | **Wire or hide fake features** (contact, track order, reviews, SoleCoins) | ⚠️ P1 | `StorefrontInfoPages.tsx`, `ProductDetailPage.tsx`, `ProfilePage.tsx` | No UI that pretends to work |
| **10** | **Ship FAQ CMS** | ⚠️ P2 | `FaqsSection.tsx`, `20261205_01_faqs.sql` | Commit, run migration, verify RLS |
| **11** | **80×40 labels & full order pipeline** | ⚠️ P2 | `OrdersSection.tsx`, `nimbuspost.ts` | Printable labels; AWB on approval |
| **12** | **Support tickets, review moderation, customer directory** | ⚠️ P2 | `/admin/support`, `/admin/reviews`, `/admin/customers` | Persistent tickets and moderated reviews |

---

## 🧪 Technical Debt & Engineering Milestones

### 1. Automated Testing Suite
- [ ] **Unit Tests (Vitest)**: best-seller scoring, `calculateDeliveryCharge`, coupon re-validation, stock deduction, `collectionFilters.ts`, `financeService.summarize`, TOTP.
- [ ] **Edge Function Tests**: `place-order` price recomputation, coupon abuse, overselling under concurrent orders, webhook signature rejection.
- [ ] **Component Tests**: hero swipe, size selector out-of-stock states, checkout validation.
- [ ] **End-to-End (Playwright)**: guest checkout (COD + Cashfree sandbox), admin login + 2FA, product creation, order approval.
- [ ] **CI**: run `lint`, `tsc -b`, tests, and the `dist/` secret scan on every PR.

### 2. Security & RLS Lockdown
- [x] Per-person Supabase Auth RBAC, granular permissions, 2FA/MFA, audit logging, login lockout, fraud blocklist.
- [ ] Phase 0.1–0.3 items above (secrets, server orders, RLS, legacy login removal).
- [ ] Move browser-only security data (fraud blocklist fallback, legacy 2FA secret, GST settings) out of `localStorage`.
- [ ] Add a Content-Security-Policy header in `nginx.conf.template`.

### 3. Code Health
- [ ] Split the largest files: `ProfilePage.tsx` (~2,200 lines), `SecuritySection.tsx` (~1,700), `supabase.ts` (~1,500), `CartPage.tsx` (~1,300) into per-tab / per-domain modules.
- [ ] Unify duplicated helpers: three copies of the Google "G" logo SVG, three auth-error mappers, multiple `formatINR` functions.
- [ ] Replace `alert()` calls in `AdminPage.tsx` with the existing toast.
- [ ] Remove the unused `PageRoute` type and legacy hash redirects in `App.tsx` once traffic confirms they're unused.

### 4. Performance & Asset Delivery
- [ ] Move `src/assets/hero/` photography to an image CDN (Supabase Image Transformation / Cloudinary) with AVIF/WebP `srcset`.
- [ ] Lazy-load the 3D viewer (`three`, `@google/model-viewer`) and MediaPipe so they don't weigh down product pages.
- [ ] Cache public catalog queries at the edge.

### 5. Mock, Demo & Placeholder Data Removal
> Full inventory in [`MOCK_DATA_AUDIT.md`](./MOCK_DATA_AUDIT.md). Status re-checked against the code on 2026-12-05.

**Already removed ✅:** `INITIAL_ORDERS` / `resetOrders` demo orders, the `'123456'` 2FA bypass, `WOMEN_PLACEHOLDER_PRODUCTS`, the offline coupon fallback in `CartPage.tsx`.

**Still present:**
- [ ] Catalog fallbacks: `FALLBACK_BEST_SELLERS` (`bestSellerAlgorithm.ts`, used by `CollectionsPage.tsx` and `WomensCollection.tsx`), `MOCK_IDS` (`ProductContext.tsx`).
- [ ] Reviews: `SAMPLE_PRODUCT_REVIEWS` — products without reviews show another product's sample reviews; hardcoded star breakdown; auto "Verified buyer".
- [ ] Admin defaults: `DEFAULT_COUPONS` (`CouponsSection.tsx`), `DEFAULT_RETURNS` (`ReturnsSection.tsx`).
- [ ] Security demo data: `DEFAULT_AUDIT_LOGS`, `DEFAULT_LOGIN_HISTORY` (`securityService.ts`), `DEFAULT_BLOCKLIST` (`fraudDetection.ts`).
- [ ] Simulated courier: NimbusPost mock booking (`isMock` in `nimbuspost.ts` / `CartPage.tsx`) and the PIN-digit ETA guess in `ProductDetailPage.tsx`.
- [ ] Placeholder business details: invoice GSTIN and address in `ProfilePage.tsx`.
- [ ] SEO fallbacks: default 4.8 rating and always-`InStock` availability in product structured data.
- [ ] Seed `INSERT` statements in `supabase-schema.sql` — move to a separate `seed.sql`.

---

## 📊 Functional Requirements Traceability Matrix

| Requirement ID | Description | Module / File | Current Status |
| :--- | :--- | :--- | :---: |
| **FR-00** | Secrets server-side & server-authoritative orders | Edge Functions, `cashfree.ts`, `nimbuspost.ts`, `CartPage.tsx` | ⚠️ Blocker |
| **FR-01** | Dual-orientation infinite hero slider | `Hero.tsx`, `HeroContext.tsx` | ✅ Completed |
| **FR-02** | 3-column gender poster selection | `GenderSelection.tsx` | ✅ Completed |
| **FR-03** | Algorithmic best sellers shelf | `BestSellers.tsx`, `bestSellerAlgorithm.ts` | ✅ Completed |
| **FR-04** | Pincode serviceability & courier SLA | `ProductDetailPage.tsx`, `CartPage.tsx` | 📋 Planned (UI is simulated) |
| **FR-05** | Men's collection promotional showcase | `MenCollectionShowcase.tsx` | ✅ Completed |
| **FR-06** | Women's floral showcase | `WomensCollection.tsx` | ✅ Completed |
| **FR-07** | Admin authentication | `AdminLoginPage.tsx`, `AdminPage.tsx` | 🟡 Partial (legacy shared login still active) |
| **FR-08** | Multi-faceted collections filtering | `CollectionsPage.tsx`, `CollectionFilters.tsx` | 🟡 Partial (only subcategory + sort wired) |
| **FR-09** | UK 1–12 variant sizing matrix | `ProductDetailModal.tsx`, `ProductDetailPage.tsx` | ✅ Completed |
| **FR-10** | Address capture & verified payment confirmation | `CartPage.tsx`, Edge Functions | 🚧 In Progress (address ✅, verification ⚠️) |
| **FR-11** | Cashfree online checkout | `CartPage.tsx`, `cashfree.ts` | 🟡 Partial (works; secret in browser) |
| **FR-12** | Printable GST tax invoices | `ProfilePage.tsx` | 🟡 Partial (placeholder GSTIN, no tax split) |
| **FR-13** | Self-serve 36h size exchange | `ProfilePage.tsx`, `ReturnsSection.tsx` | 🟡 Partial (window not enforced) |
| **FR-14** | Contact, support tickets & newsletter persistence | `StorefrontInfoPages.tsx`, `Footer.tsx`, Admin Support | 📋 Planned (form is UI-only) |
| **FR-15** | AWB on approval, 80×40 labels & full order pipeline | `OrdersSection.tsx`, `nimbuspost.ts` | 🚧 In Progress |
| **FR-16** | WhatsApp, SMS & email notifications | Edge Functions / provider | 📋 Planned |
| **FR-17** | Phone OTP & Google customer sign-in | `LoginPage.tsx`, `firebase.ts` | ✅ Completed |
| **FR-18** | Interactive 3D product viewer & `.glb` upload | `Footwear3DViewer.tsx`, `Model3DUploadField.tsx` | ✅ Completed |
| **FR-19** | Admin-managed FAQs | `FaqsSection.tsx`, `FaqsPage`, `20261205_01_faqs.sql` | 🚧 In Progress |
| **FR-23** | Product catalog CRUD, SKU/barcode, brand & fit specs | `CatalogSection.tsx`, `ProductFormModal.tsx` | 🚧 In Progress |
| **FR-24** | Per-size variant inventory management | `SizeInventoryManager.tsx` | ✅ Completed |
| **FR-25** | Dashboard KPIs, Smart Insights & Analytics | `DashboardSection.tsx`, `FinanceSection.tsx` | 🚧 In Progress |
| **FR-26** | Storefront maintenance mode switch | `AdminHeader.tsx`, `AdminPage.tsx`, `App.tsx` | 🟡 Partial (one browser only) |
| **FR-27** | Direct image upload to Supabase bucket | `ImageUploadField.tsx` | ✅ Completed |
| **FR-28** | Per-page Hero banner & Footer CMS | `BannersSection.tsx`, `FooterSection.tsx` | ✅ Completed |
| **FR-29** | Coupons, flash/BOGO offers & recommendations | `CouponsSection.tsx` | 🚧 In Progress |
| **FR-30** | Verified reviews & moderation | `ProductDetailPage.tsx`, Admin Reviews | 📋 Planned (reviews are local-only) |
| **FR-31** | Admin RBAC, Team Roles, Finance P&L & Security/2FA | `TeamSection.tsx`, `FinanceSection.tsx`, `SecuritySection.tsx` | ✅ Completed |
| **FR-32** | Delivery charges & COD fee | `DeliverySection.tsx`, `DeliveryContext.tsx` | ✅ Completed (pincode rules → FR-04) |
| **FR-33** | Customer directory & churn prediction | Admin Customers | 📋 Planned |
| **FR-34** | SoleCoins rewards ledger | `ProfilePage.tsx` | 📋 Planned (UI shows 0) |
| **FR-35** | "Craft Your Sole" 3D customizer | Future module | 📋 Planned |
| **FR-38** | Rollup code-splitting & Web Vitals | `vite.config.ts`, `App.tsx` | ✅ Completed |
