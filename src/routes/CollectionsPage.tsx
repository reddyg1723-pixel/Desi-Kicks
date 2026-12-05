import { useState, useMemo } from 'react';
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
import { NotFoundPage } from './NotFoundPage';
import { FALLBACK_BEST_SELLERS } from '../lib/bestSellerAlgorithm';
import { MenCollectionShowcase } from '../components/MenCollectionShowcase';
import { WomensCollection } from '../components/WomensCollection';
import { KidsCollectionShowcase } from '../components/KidsCollectionShowcase';
import { PageHeroCarousel } from '../components/PageHeroCarousel';
import { AllCollectionsShowcase } from '../components/AllCollectionsShowcase';
import { countBy, matchesCollection } from '../lib/collectionFilters';

export function CollectionsPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const subcategoryParam = searchParams.get('subcategory');
  const groupParam = searchParams.get('group');
  const { activeProducts } = useProductCatalog();
  const { getSectionGroups, activeCategories } = useCategories();

  // Multi-Filter State synced with URL search params
  const selectedSubcategory = subcategoryParam || 'All';
  const setSelectedSubcategory = (subcat: string) => {
    const next = new URLSearchParams(searchParams);
    next.delete('group');
    if (!subcat || subcat === 'All') {
      next.delete('subcategory');
    } else {
      next.set('subcategory', subcat);
    }
    setSearchParams(next, { replace: true });
  };
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'rating'>('featured');

  const activeCollection = slug
    ? COLLECTIONS_CONFIG.find((c) => c.slug === slug.toLowerCase())
    : undefined;

  const isNavSection =
    activeCollection?.slug === 'men' ||
    activeCollection?.slug === 'women' ||
    activeCollection?.slug === 'kids' ||
    activeCollection?.slug === 'accessories';

  // Subcategories available for active collection or full catalog
  const availableSubcategories = useMemo(() => {
    if (isNavSection && activeCollection) {
      const groups = getSectionGroups(activeCollection.slug as NavSection, false);
      const fromDb = groups.flatMap((g) => g.items.map((i) => i.name));
      if (fromDb.length > 0) return fromDb;
    }
    if (activeCollection) {
      const match = getSubcategoriesForCategory(activeCollection.name);
      if (match && match.length > 0) return match;
    }
    const dynamicAll = activeCategories.map((c) => c.name);
    return Array.from(new Set([...dynamicAll, ...getAllSubcategories()]));
  }, [activeCollection, isNavSection, getSectionGroups, activeCategories]);

  const baseProducts = useMemo(() => {
    const catalog = activeProducts.length > 0 ? activeProducts : FALLBACK_BEST_SELLERS;
    if (!activeCollection) return catalog;
    // Gender pages match on product.gender, not loose keywords ("women" contains "men").
    return catalog.filter((product) => matchesCollection(product, activeCollection));
  }, [activeCollection, activeProducts]);

  const subcategoryCounts = useMemo(
    () => countBy(baseProducts, (p) => p.subcategory),
    [baseProducts]
  );

  const displayProducts = useMemo(() => {
    let result = baseProducts;

    // Filter: Group (e.g. ?group=Slippers from Navbar column heading)
    if (groupParam && selectedSubcategory === 'All') {
      const sectionSlug = isNavSection && activeCollection ? (activeCollection.slug as NavSection) : null;
      const matchingSubcats = new Set(
        activeCategories
          .filter(
            (c) =>
              c.groupName.toLowerCase() === groupParam.toLowerCase() &&
              (!sectionSlug || c.section === sectionSlug)
          )
          .map((c) => c.name.toLowerCase())
      );
      result = result.filter((p) => {
        const sub = p.subcategory?.toLowerCase() || '';
        return sub === groupParam.toLowerCase() || matchingSubcats.has(sub);
      });
    }

    // Filter: Subcategory
    if (selectedSubcategory !== 'All') {
      result = result.filter(
        (p) => p.subcategory?.toLowerCase() === selectedSubcategory.toLowerCase()
      );
    }

    // Sorting
    return [...result].sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
      return 0;
    });
  }, [baseProducts, selectedSubcategory, groupParam, isNavSection, activeCollection, activeCategories, sortBy]);

  const resetFilters = () => {
    setSelectedSubcategory('All');
    setSortBy('featured');
  };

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
              selectedSubcategory={selectedSubcategory}
              onSelectSubcategory={setSelectedSubcategory}
              subcategoryCounts={subcategoryCounts}
            />
          </div>
        </section>
      ) : activeCollection?.slug === 'women' ? (
        <section className="bg-white pt-4 sm:pt-6 pb-2">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <WomensCollection
              selectedSubcategory={selectedSubcategory}
              onSelectSubcategory={setSelectedSubcategory}
              subcategoryCounts={subcategoryCounts}
              showProductsShelf={false}
            />
          </div>
        </section>
      ) : activeCollection?.slug === 'kids' ? (
        <section className="bg-white pt-4 sm:pt-6 pb-2">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <KidsCollectionShowcase
              selectedSubcategory={selectedSubcategory}
              onSelectSubcategory={setSelectedSubcategory}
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
        /* Thematic Collection Hero Banner (e.g. festive-ethnic, daily-comfort, gym-sports, work-formal) */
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

      {/* Scroll target for category tiles — always rendered, even when the result is empty */}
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
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6 scroll-mt-24">
        {/* Thematic Subcategories Filter Chips (Only on thematic collections, not Men/Women/Kids/All) */}
        {activeCollection &&
          activeCollection.slug !== 'men' &&
          activeCollection.slug !== 'women' &&
          activeCollection.slug !== 'kids' &&
          availableSubcategories.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
              <span className="text-[11px] uppercase tracking-wider font-bold text-gray-500 shrink-0 mr-1">
                Subcategory:
              </span>
              <button
                onClick={() => setSelectedSubcategory('All')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  selectedSubcategory === 'All'
                    ? 'bg-gray-900 text-white shadow-xs'
                    : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                }`}
              >
                All Styles
              </button>
              {availableSubcategories.map((subcat) => (
                <button
                  key={subcat}
                  onClick={() => setSelectedSubcategory(subcat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    selectedSubcategory === subcat
                      ? 'bg-primary text-white shadow-xs'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                  }`}
                >
                  {subcat}
                </button>
              ))}
            </div>
          )}

        {/* Product Grid / Empty States */}
        {displayProducts.length === 0 ? (
          <section
            aria-live="polite"
            className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-[#FBF5F1] to-white px-6 py-12 sm:px-12 sm:py-16 text-center"
          >
            {/* Soft decorative glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
            />

            <div className="relative mx-auto max-w-xl">
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-white text-primary shadow-sm ring-1 ring-primary/15">
                <Icon name="package" className="h-6 w-6" />
              </div>

              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
                {selectedSubcategory !== 'All' ? 'Coming soon' : 'Nothing here yet'}
              </p>
              <h3 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
                {selectedSubcategory !== 'All'
                  ? `${selectedSubcategory} are being crafted`
                  : 'New styles are on the way'}
              </h3>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-gray-600">
                We’re handcrafting fresh pairs for this range right now. In the meantime, explore
                the rest of the {activeCollection ? activeCollection.name.toLowerCase() : ''}{' '}
                collection — every pair ships free across India.
              </p>

              <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  onClick={resetFilters}
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-primary px-7 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition-colors hover:bg-[#5E0018] cursor-pointer"
                >
                  {activeCollection ? `Shop all ${activeCollection.name}` : 'Shop all footwear'}
                  <Icon name="chevron_right" className="h-4 w-4" />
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
                  .filter(([name]) => name.toLowerCase() !== selectedSubcategory.toLowerCase())
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 5);
                if (suggestions.length === 0) return null;
                return (
                  <div className="mt-10 border-t border-gray-200/80 pt-6">
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-500">
                      Popular right now
                    </p>
                    <div className="mt-3 flex flex-wrap justify-center gap-2">
                      {suggestions.map(([name, count]) => (
                        <button
                          key={name}
                          onClick={() => setSelectedSubcategory(name)}
                          className="rounded-full border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-800 transition-all hover:border-primary hover:text-primary cursor-pointer"
                        >
                          {name}
                          <span className="ml-1.5 text-gray-400">{count}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          </section>
        ) : (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-3">
                <h2 className="text-xl md:text-2xl font-bold tracking-tight text-gray-900">
                  {activeCollection?.slug === 'men'
                    ? selectedSubcategory !== 'All'
                      ? selectedSubcategory
                      : groupParam || "All Men's Footwear"
                    : activeCollection?.slug === 'women'
                    ? selectedSubcategory !== 'All'
                      ? selectedSubcategory
                      : groupParam || "All Women's Footwear"
                    : activeCollection?.slug === 'kids'
                    ? selectedSubcategory !== 'All'
                      ? selectedSubcategory
                      : groupParam || "All Kids' Footwear"
                    : activeCollection
                    ? selectedSubcategory !== 'All'
                      ? selectedSubcategory
                      : groupParam || activeCollection.name
                    : 'All Footwear'}{' '}
                  ({displayProducts.length} Styles)
                </h2>
                {(selectedSubcategory !== 'All' || groupParam) && (
                  <button
                    onClick={() => setSelectedSubcategory('All')}
                    className="text-xs font-bold text-primary hover:underline cursor-pointer"
                  >
                    View All →
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4">
                <span className="text-xs text-gray-500 hidden sm:inline">
                  Pan-India Free Delivery • 36-Hour Doorstep Size Exchange
                </span>

                {/* Sleek inline Sort dropdown */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Sort:
                  </span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer shadow-xs"
                  >
                    <option value="featured">Featured / Newest</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="rating">Top Customer Rated</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-8 md:gap-x-5">
              {displayProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
