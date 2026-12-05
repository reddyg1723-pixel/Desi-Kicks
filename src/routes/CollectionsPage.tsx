import { useState, useMemo, useCallback } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { COLLECTIONS_CONFIG, SITE_URL } from '../constants/site';
import {
  getSubcategoriesForCategory,
  getAllSubcategories,
} from '../constants/taxonomy';
import { useProductCatalog } from '../context/ProductContext';
import { useCategories } from '../context/CategoryContext';
import type { NavSection } from '../types/category';
import { ProductCard } from '../components/ProductCard';
import { SeoHead } from '../components/SeoHead';
import { Icon } from '../components/ui/Icon';
import {
  CollectionFilters,
  CollectionFilterSheet,
  type FilterFacets,
} from '../components/CollectionFilters';
import { NotFoundPage } from './NotFoundPage';
import { FALLBACK_BEST_SELLERS } from '../lib/bestSellerAlgorithm';
import { MenCollectionShowcase } from '../components/MenCollectionShowcase';
import { WomensCollection } from '../components/WomensCollection';
import { KidsCollectionShowcase } from '../components/KidsCollectionShowcase';
import { PageHeroCarousel } from '../components/PageHeroCarousel';
import { AllCollectionsShowcase } from '../components/AllCollectionsShowcase';
import {
  DISCOUNT_THRESHOLDS,
  allSizes,
  applyFilters,
  countBy,
  getProductDiscountPercent,
  isProductWaterproof,
  matchesCollection,
  sortProducts,
  type CollectionFilterState,
} from '../lib/collectionFilters';

export function CollectionsPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const subcategoryParam = searchParams.get('subcategory');
  const groupParam = searchParams.get('group');
  const { activeProducts } = useProductCatalog();
  const { getSectionGroups, activeCategories } = useCategories();

  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);

  const urlFilterKey = `${slug || ''}|${groupParam || ''}|${subcategoryParam || ''}`;
  const [prevUrlKey, setPrevUrlKey] = useState(urlFilterKey);
  const [filterState, setFilterState] = useState<CollectionFilterState>(() => ({
    genders: [],
    groups: groupParam ? [groupParam] : [],
    subcategories: subcategoryParam ? [subcategoryParam] : [],
    sizes: [],
    waterproof: [],
    minDiscount: null,
    priceRange: null,
    inStockOnly: false,
    sort: 'featured',
  }));

  if (urlFilterKey !== prevUrlKey) {
    setPrevUrlKey(urlFilterKey);
    setFilterState((prev) => ({
      genders: [],
      groups: groupParam ? [groupParam] : [],
      subcategories: subcategoryParam ? [subcategoryParam] : [],
      sizes: [],
      waterproof: [],
      minDiscount: null,
      priceRange: null,
      inStockOnly: false,
      sort: prev.sort,
    }));
  }

  const updateFilters = useCallback((patch: Partial<CollectionFilterState>) => {
    setFilterState((prev) => ({ ...prev, ...patch }));
  }, []);

  const setSelectedSubcategory = useCallback(
    (subcat: string) => {
      const next = new URLSearchParams(searchParams);
      next.delete('group');
      if (!subcat || subcat === 'All') {
        next.delete('subcategory');
      } else {
        next.set('subcategory', subcat);
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const setSelectedGroup = useCallback(
    (groupName: string | null) => {
      const next = new URLSearchParams(searchParams);
      next.delete('subcategory');
      if (!groupName) {
        next.delete('group');
      } else {
        next.set('group', groupName);
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const activeCollection = slug
    ? COLLECTIONS_CONFIG.find((c) => c.slug === slug.toLowerCase())
    : undefined;

  const isNavSection =
    activeCollection?.slug === 'men' ||
    activeCollection?.slug === 'women' ||
    activeCollection?.slug === 'kids' ||
    activeCollection?.slug === 'accessories';

  const isGenderPage =
    activeCollection?.slug === 'men' ||
    activeCollection?.slug === 'women' ||
    activeCollection?.slug === 'kids';

  const sectionGroups = useMemo(() => {
    if (!isNavSection || !activeCollection) return [];
    return getSectionGroups(activeCollection.slug as NavSection, false);
  }, [isNavSection, activeCollection, getSectionGroups]);

  // Group -> lowercase subcategory Set lookup for applyFilters
  const groupToSubcategories = useMemo(() => {
    const map = new Map<string, Set<string>>();
    const source = isNavSection
      ? sectionGroups.flatMap((g) => g.items)
      : activeCategories;
    for (const item of source) {
      const key = item.groupName.toLowerCase();
      const set = map.get(key) ?? new Set<string>();
      set.add(item.name.toLowerCase());
      map.set(key, set);
    }
    return map;
  }, [isNavSection, sectionGroups, activeCategories]);

  const baseProducts = useMemo(() => {
    const catalog = activeProducts.length > 0 ? activeProducts : FALLBACK_BEST_SELLERS;
    if (!activeCollection) return catalog;
    return catalog.filter((product) => matchesCollection(product, activeCollection));
  }, [activeCollection, activeProducts]);

  const subcategoryCounts = useMemo(
    () => countBy(baseProducts, (p) => p.subcategory),
    [baseProducts]
  );

  const facets: FilterFacets = useMemo(() => {
    const prices = baseProducts.map((p) => p.price).filter((p) => Number.isFinite(p) && p >= 0);
    const minPrice = prices.length > 0 ? Math.floor(Math.min(...prices) / 50) * 50 : 0;
    const maxPrice = prices.length > 0 ? Math.ceil(Math.max(...prices) / 50) * 50 : 5000;

    // Genders (shown when not already inside a specific Men/Women/Kids collection)
    const genderFacetSource = applyFilters(baseProducts, filterState, groupToSubcategories, 'genders');
    const genders = isGenderPage
      ? []
      : (['Men', 'Women', 'Kids'] as const)
          .map((g) => ({
            value: g,
            count: genderFacetSource.filter((p) =>
              g === 'Kids'
                ? p.gender === 'Kids'
                : p.gender === g || p.gender === 'Unisex'
            ).length,
          }))
          .filter((item) => item.count > 0);

    // Groups (Categories)
    const groupFacetSource = applyFilters(baseProducts, filterState, groupToSubcategories, 'groups');
    const groups =
      sectionGroups.length > 0
        ? sectionGroups.map((g) => {
            const set = groupToSubcategories.get(g.groupName.toLowerCase());
            const count = groupFacetSource.filter((p) => {
              const sub = p.subcategory?.toLowerCase() || '';
              return sub === g.groupName.toLowerCase() || (set ? set.has(sub) : false);
            }).length;
            return { value: g.groupName, count };
          })
        : [];

    // Subcategories (Styles)
    const subFacetSource = applyFilters(
      baseProducts,
      filterState,
      groupToSubcategories,
      'subcategories'
    );
    const subCountMap = countBy(subFacetSource, (p) => p.subcategory?.toLowerCase());

    const orderedSubcategories: { value: string; group?: string; count: number }[] = [];
    const seenSubs = new Set<string>();

    if (sectionGroups.length > 0) {
      for (const grp of sectionGroups) {
        for (const item of grp.items) {
          const key = item.name.toLowerCase();
          if (seenSubs.has(key)) continue;
          seenSubs.add(key);
          orderedSubcategories.push({
            value: item.name,
            group: grp.groupName,
            count: subCountMap.get(key) ?? 0,
          });
        }
      }
    } else if (activeCollection) {
      for (const name of getSubcategoriesForCategory(activeCollection.name)) {
        const key = name.toLowerCase();
        if (seenSubs.has(key)) continue;
        seenSubs.add(key);
        orderedSubcategories.push({ value: name, count: subCountMap.get(key) ?? 0 });
      }
    } else {
      for (const name of getAllSubcategories()) {
        const key = name.toLowerCase();
        if (seenSubs.has(key)) continue;
        seenSubs.add(key);
        orderedSubcategories.push({ value: name, count: subCountMap.get(key) ?? 0 });
      }
    }

    // Also include any product subcategories present on live products that aren't in the preset list
    for (const p of baseProducts) {
      if (!p.subcategory) continue;
      const key = p.subcategory.toLowerCase();
      if (!seenSubs.has(key)) {
        seenSubs.add(key);
        orderedSubcategories.push({
          value: p.subcategory,
          count: subCountMap.get(key) ?? 0,
        });
      }
    }

    // Sizes
    const sizeFacetSource = applyFilters(baseProducts, filterState, groupToSubcategories, 'sizes');
    const sizes = allSizes(baseProducts).map((size) => ({
      value: size,
      count: sizeFacetSource.filter((p) =>
        p.variants?.length
          ? p.variants.some((v) => v.size === size && v.stock > 0)
          : p.sizes?.includes(size)
      ).length,
    }));

    const inStockSource = applyFilters(
      baseProducts,
      filterState,
      groupToSubcategories,
      'inStockOnly'
    );
    const inStockCount = inStockSource.filter((p) => {
      const total = p.variants?.reduce((sum, v) => sum + v.stock, 0);
      return total === undefined || total > 0;
    }).length;

    const waterproofSource = applyFilters(
      baseProducts,
      filterState,
      groupToSubcategories,
      'waterproof'
    );
    const waterproof = [
      {
        value: 'waterproof' as const,
        label: 'Waterproof',
        count: waterproofSource.filter((p) => isProductWaterproof(p)).length,
      },
      {
        value: 'non-waterproof' as const,
        label: 'Non-Waterproof',
        count: waterproofSource.filter((p) => !isProductWaterproof(p)).length,
      },
    ];

    const discountSource = applyFilters(
      baseProducts,
      filterState,
      groupToSubcategories,
      'minDiscount'
    );
    const discounts = DISCOUNT_THRESHOLDS.map((pct) => ({
      value: pct,
      count: discountSource.filter((p) => getProductDiscountPercent(p) >= pct).length,
    }));

    return {
      genders,
      groups,
      subcategories: orderedSubcategories,
      sizes,
      waterproof,
      discounts,
      priceBounds: [minPrice, maxPrice],
      inStockCount,
    };
  }, [baseProducts, filterState, groupToSubcategories, isGenderPage, sectionGroups, activeCollection]);

  const displayProducts = useMemo(() => {
    const filtered = applyFilters(baseProducts, filterState, groupToSubcategories);
    return sortProducts(filtered, filterState.sort);
  }, [baseProducts, filterState, groupToSubcategories]);

  const effectiveGroup = useMemo(() => {
    if (filterState.groups.length === 1) return filterState.groups[0];
    if (filterState.subcategories.length === 1) {
      const target = filterState.subcategories[0].toLowerCase();
      const parent = sectionGroups.find((g) =>
        g.items.some((i) => i.name.toLowerCase() === target)
      );
      if (parent) return parent.groupName;
    }
    return null;
  }, [filterState.groups, filterState.subcategories, sectionGroups]);

  const activeFilterCount =
    filterState.genders.length +
    filterState.groups.length +
    filterState.subcategories.length +
    filterState.sizes.length +
    filterState.waterproof.length +
    (filterState.minDiscount !== null ? 1 : 0) +
    (filterState.priceRange ? 1 : 0) +
    (filterState.inStockOnly ? 1 : 0);

  const resetFilters = useCallback(() => {
    setFilterState((prev) => ({
      genders: [],
      groups: [],
      subcategories: [],
      sizes: [],
      waterproof: [],
      minDiscount: null,
      priceRange: null,
      inStockOnly: false,
      sort: prev.sort,
    }));
    if (groupParam || subcategoryParam) {
      const next = new URLSearchParams(searchParams);
      next.delete('group');
      next.delete('subcategory');
      setSearchParams(next, { replace: true });
    }
  }, [groupParam, subcategoryParam, searchParams, setSearchParams]);

  if (slug && !activeCollection) {
    return <NotFoundPage />;
  }

  const pageTitle = activeCollection
    ? activeCollection.seoTitle
    : 'All Footwear Collections | CraftYourSole';
  const pageDescription = activeCollection
    ? activeCollection.seoDescription
    : 'Browse all CraftYourSole footwear collections: handcrafted festive juttis, leather loafers, women’s block heels, daily slip-ons, and athletic runners.';
  const canonicalPath = activeCollection ? `/collections/${activeCollection.slug}` : '/collections';

  const breadcrumbItems = [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
    { '@type': 'ListItem', position: 2, name: 'Collections', item: `${SITE_URL}/collections` },
    ...(activeCollection
      ? [
          {
            '@type': 'ListItem',
            position: 3,
            name: activeCollection.name,
            item: `${SITE_URL}/collections/${activeCollection.slug}`,
          },
        ]
      : []),
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: activeCollection ? activeCollection.headline : 'All CraftYourSole Footwear Collections',
        description: pageDescription,
        url: `${SITE_URL}${canonicalPath}`,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbItems,
      },
    ],
  };

  const singleSub = filterState.subcategories.length === 1 ? filterState.subcategories[0] : null;
  const headingLabel = singleSub
    ? singleSub
    : effectiveGroup
    ? effectiveGroup
    : activeCollection?.slug === 'men'
    ? "All Men's Footwear"
    : activeCollection?.slug === 'women'
    ? "All Women's Footwear"
    : activeCollection?.slug === 'kids'
    ? "All Kids' Footwear"
    : activeCollection
    ? activeCollection.name
    : 'All Footwear';

  return (
    <div className="bg-white text-gray-900 pb-16">
      <SeoHead
        title={pageTitle}
        description={pageDescription}
        canonicalPath={canonicalPath}
        image={activeCollection?.img}
        jsonLd={jsonLd}
      />

      {/* Breadcrumbs */}
      <div className="bg-gray-50 border-b border-gray-100 py-3">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex items-center gap-2 text-xs text-gray-500">
            <Link to="/" className="hover:text-primary transition-colors flex items-center gap-1">
              <Icon name="home" className="w-3.5 h-3.5" />
              <span>Home</span>
            </Link>
            <span className="text-gray-300">/</span>
            {activeCollection ? (
              <>
                <Link to="/collections" className="hover:text-primary transition-colors">
                  Collections
                </Link>
                <span className="text-gray-300">/</span>
                <span className="text-gray-900 font-bold">{activeCollection.name}</span>
              </>
            ) : (
              <span className="text-gray-900 font-bold">Collections</span>
            )}
          </nav>
        </div>
      </div>

      {/* Category Hero / Showcase Section */}
      {activeCollection?.slug === 'men' ? (
        <section className="bg-white pt-4 sm:pt-6 pb-2">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <MenCollectionShowcase
              selectedSubcategory={singleSub || 'All'}
              selectedGroup={effectiveGroup}
              onSelectSubcategory={setSelectedSubcategory}
              onSelectGroup={setSelectedGroup}
              subcategoryCounts={subcategoryCounts}
            />
          </div>
        </section>
      ) : activeCollection?.slug === 'women' ? (
        <section className="bg-white pt-4 sm:pt-6 pb-2">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <WomensCollection
              selectedSubcategory={singleSub || 'All'}
              selectedGroup={effectiveGroup}
              onSelectSubcategory={setSelectedSubcategory}
              onSelectGroup={setSelectedGroup}
              subcategoryCounts={subcategoryCounts}
              showProductsShelf={false}
            />
          </div>
        </section>
      ) : activeCollection?.slug === 'kids' ? (
        <section className="bg-white pt-4 sm:pt-6 pb-2">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <KidsCollectionShowcase
              selectedSubcategory={singleSub || 'All'}
              selectedGroup={effectiveGroup}
              onSelectSubcategory={setSelectedSubcategory}
              onSelectGroup={setSelectedGroup}
              subcategoryCounts={subcategoryCounts}
            />
          </div>
        </section>
      ) : !activeCollection ? (
        <section className="bg-white pt-4 sm:pt-6 pb-2">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <AllCollectionsShowcase />
          </div>
        </section>
      ) : (
        <section className="bg-white pt-4 sm:pt-6 pb-2">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <PageHeroCarousel
              page={activeCollection.slug}
              ariaLabel={`${activeCollection.name} featured`}
              headlineAsH1
            />
          </div>
        </section>
      )}

      {/* Catalog Section */}
      <div
        id={
          activeCollection?.slug === 'women'
            ? 'women-products-grid'
            : activeCollection?.slug === 'kids'
            ? 'kids-products-grid'
            : activeCollection?.slug === 'men'
            ? 'men-products-grid'
            : 'collections-catalog-grid'
        }
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6 scroll-mt-24"
      >
        {/* Minimalist Top Bar (Title + Active Filter Tags + Filters Drawer Trigger) */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200/80 pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl md:text-2xl font-bold tracking-tight text-gray-900">
              {headingLabel}
            </h2>
            <span className="text-sm text-gray-400">({displayProducts.length})</span>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="cursor-pointer text-xs font-semibold text-primary hover:underline underline-offset-4"
              >
                Clear all
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsFilterDrawerOpen(true)}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-gray-300 bg-white px-4 text-xs font-bold uppercase tracking-wider text-gray-900 shadow-2xs transition-colors hover:border-gray-900 active:scale-95"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 fill-none stroke-current"
                strokeWidth="1.75"
                strokeLinecap="round"
              >
                <line x1="4" y1="6" x2="20" y2="6" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="18" x2="20" y2="18" />
                <circle cx="9" cy="6" r="2" fill="white" />
                <circle cx="15" cy="12" r="2" fill="white" />
                <circle cx="10" cy="18" r="2" fill="white" />
              </svg>
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Active removable filter tags (only shown when filters are applied) */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {filterState.groups.map((grp) => (
              <button
                key={`g-${grp}`}
                type="button"
                onClick={() =>
                  updateFilters({
                    groups: filterState.groups.filter((x) => x !== grp),
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-primary"
              >
                <span>{grp}</span>
                <Icon name="close" className="h-3 w-3" />
              </button>
            ))}
            {filterState.subcategories.map((sub) => (
              <button
                key={`s-${sub}`}
                type="button"
                onClick={() =>
                  updateFilters({
                    subcategories: filterState.subcategories.filter((x) => x !== sub),
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-primary"
              >
                <span>{sub}</span>
                <Icon name="close" className="h-3 w-3" />
              </button>
            ))}
            {filterState.genders.map((g) => (
              <button
                key={`gen-${g}`}
                type="button"
                onClick={() =>
                  updateFilters({
                    genders: filterState.genders.filter((x) => x !== g),
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-primary"
              >
                <span>{g}</span>
                <Icon name="close" className="h-3 w-3" />
              </button>
            ))}
            {filterState.sizes.map((sz) => (
              <button
                key={`sz-${sz}`}
                type="button"
                onClick={() =>
                  updateFilters({
                    sizes: filterState.sizes.filter((x) => x !== sz),
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-primary"
              >
                <span>{sz}</span>
                <Icon name="close" className="h-3 w-3" />
              </button>
            ))}
            {filterState.waterproof.map((wp) => (
              <button
                key={`wp-${wp}`}
                type="button"
                onClick={() =>
                  updateFilters({
                    waterproof: filterState.waterproof.filter((x) => x !== wp),
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-primary"
              >
                <span>{wp === 'waterproof' ? 'Waterproof' : 'Non-Waterproof'}</span>
                <Icon name="close" className="h-3 w-3" />
              </button>
            ))}
            {filterState.minDiscount !== null && (
              <button
                type="button"
                onClick={() => updateFilters({ minDiscount: null })}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-primary"
              >
                <span>{filterState.minDiscount}% Off or more</span>
                <Icon name="close" className="h-3 w-3" />
              </button>
            )}
            {filterState.priceRange && (
              <button
                type="button"
                onClick={() => updateFilters({ priceRange: null })}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-primary"
              >
                <span>
                  ₹{filterState.priceRange[0].toLocaleString('en-IN')} – ₹
                  {filterState.priceRange[1].toLocaleString('en-IN')}
                </span>
                <Icon name="close" className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

        {/* Two-column Desktop Layout: Minimalist Left Sidebar + Product Grid */}
        <div className="flex flex-col lg:flex-row gap-8 lg:gap-10">
          {/* Desktop Sidebar (mirrors the reference drawer layout cleanly inline) */}
          <aside className="hidden lg:block w-64 xl:w-72 shrink-0 self-start sticky top-24 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white px-5 py-2 shadow-xs">
            <CollectionFilters state={filterState} facets={facets} onChange={updateFilters} />
          </aside>

          {/* Product Grid / Empty State */}
          <div className="flex-1 min-w-0">
            {displayProducts.length === 0 ? (
              <section
                aria-live="polite"
                className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-[#FBF5F1] to-white px-6 py-12 sm:px-12 sm:py-16 text-center"
              >
                <div className="mx-auto max-w-md">
                  <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-white text-primary shadow-sm ring-1 ring-primary/15">
                    <Icon name="package" className="h-5 w-5" />
                  </div>

                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
                    {activeFilterCount > 0 ? 'Coming soon' : 'Nothing here yet'}
                  </p>
                  <h3 className="mt-2 text-2xl font-bold tracking-tight text-gray-900">
                    {singleSub
                      ? `${singleSub} are being crafted`
                      : effectiveGroup
                      ? `${effectiveGroup} are being crafted`
                      : 'No matching styles found'}
                  </h3>
                  <p className="mx-auto mt-3 text-sm leading-relaxed text-gray-600">
                    Try adjusting your filters or explore the rest of our handcrafted collection.
                  </p>

                  <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="inline-flex w-full sm:w-auto cursor-pointer items-center justify-center rounded-full bg-primary px-7 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition-colors hover:bg-primary-dark"
                    >
                      {activeCollection ? `View All ${activeCollection.name}` : 'View All Footwear'}
                    </button>
                    <Link
                      to="/"
                      className="inline-flex w-full sm:w-auto items-center justify-center rounded-full border border-gray-300 bg-white px-7 py-3 text-xs font-bold uppercase tracking-wider text-gray-800 transition-colors hover:border-gray-900"
                    >
                      Back to Home
                    </Link>
                  </div>

                  {/* Suggest subcategories that actually have stock */}
                  {(() => {
                    const suggestions = [...subcategoryCounts.entries()]
                      .filter(
                        ([name]) =>
                          !filterState.subcategories.some(
                            (s) => s.toLowerCase() === name.toLowerCase()
                          )
                      )
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 5);
                    if (suggestions.length === 0) return null;
                    return (
                      <div className="mt-10 border-t border-gray-200/80 pt-6">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gray-500">
                          Popular right now
                        </p>
                        <div className="mt-3 flex flex-wrap justify-center gap-2">
                          {suggestions.map(([name, count]) => (
                            <button
                              key={name}
                              type="button"
                              onClick={() => setSelectedSubcategory(name)}
                              className="cursor-pointer rounded-full border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-800 transition-all hover:border-primary hover:text-primary"
                            >
                              {name} <span className="text-gray-400">({count})</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </section>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-8 md:gap-x-5">
                {displayProducts.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Minimalist Full-Height Filter Drawer (Reference Image 2) */}
      <CollectionFilterSheet
        open={isFilterDrawerOpen}
        onClose={() => setIsFilterDrawerOpen(false)}
        resultCount={displayProducts.length}
        hasActiveFilters={activeFilterCount > 0}
        onClearAll={resetFilters}
        state={filterState}
        facets={facets}
        onChange={updateFilters}
      />
    </div>
  );
}
