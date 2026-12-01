import { useState, useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { COLLECTIONS_CONFIG, SITE_URL } from '../constants/site';
import {
  getSubcategoriesForCategory,
  getAllSubcategories,
} from '../constants/taxonomy';
import { useProductCatalog } from '../context/ProductContext';
import { ProductCard } from '../components/ProductCard';
import { SeoHead } from '../components/SeoHead';
import { Icon } from '../components/ui/Icon';
import { NotFoundPage } from './NotFoundPage';
import { FALLBACK_BEST_SELLERS } from '../lib/bestSellerAlgorithm';
import { MenCollectionShowcase } from '../components/MenCollectionShowcase';
import { WomensCollection } from '../components/WomensCollection';
import { KidsCollectionShowcase } from '../components/KidsCollectionShowcase';
import { AllCollectionsShowcase } from '../components/AllCollectionsShowcase';

export function CollectionsPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const subcategoryParam = searchParams.get('subcategory');
  const { activeProducts } = useProductCatalog();

  // Multi-Filter State synced with URL search params
  const selectedSubcategory = subcategoryParam || 'All';
  const setSelectedSubcategory = (subcat: string) => {
    const next = new URLSearchParams(searchParams);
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

  // Subcategories available for active collection or full catalog
  const availableSubcategories = useMemo(() => {
    if (activeCollection) {
      const match = getSubcategoriesForCategory(activeCollection.name);
      if (match && match.length > 0) return match;
    }
    return getAllSubcategories();
  }, [activeCollection]);

  const baseProducts = useMemo(() => {
    const catalog = activeProducts.length > 0 ? activeProducts : FALLBACK_BEST_SELLERS;
    if (!activeCollection) return catalog;
    return catalog.filter((product) => {
      // Direct gender matching for gender collection routes
      if (
        activeCollection.slug === 'men' &&
        (product.gender === 'Men' || product.category.toLowerCase().includes('men'))
      ) {
        return true;
      }
      if (
        activeCollection.slug === 'women' &&
        (product.gender === 'Women' || product.category.toLowerCase().includes('women'))
      ) {
        return true;
      }
      if (
        activeCollection.slug === 'kids' &&
        (product.gender === 'Kids' || product.category.toLowerCase().includes('kid'))
      ) {
        return true;
      }
      const haystack = `${product.name} ${product.category} ${product.subcategory || ''} ${product.tag || ''} ${product.gender || ''}`.toLowerCase();
      return activeCollection.categoryKeywords.some((kw) => haystack.includes(kw));
    });
  }, [activeCollection, activeProducts]);

  const displayProducts = useMemo(() => {
    let result = baseProducts;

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
  }, [baseProducts, selectedSubcategory, sortBy]);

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
            />
          </div>
        </section>
      ) : activeCollection?.slug === 'women' ? (
        <section className="bg-white pt-4 sm:pt-6 pb-2">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <WomensCollection
              selectedSubcategory={selectedSubcategory}
              onSelectSubcategory={setSelectedSubcategory}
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
            <div className="relative rounded-2xl md:rounded-3xl overflow-hidden aspect-[16/7] sm:aspect-[21/9] md:aspect-[2.4/1] bg-neutral-900 shadow-xs border border-gray-100">
              <img
                src={activeCollection.img}
                alt={activeCollection.name}
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-black/85 via-black/45 to-transparent flex items-end md:items-center p-6 sm:p-8 md:p-12">
                <div className="max-w-xl text-white space-y-2 sm:space-y-3">
                  <span className="inline-flex items-center gap-1.5 bg-primary/90 text-white text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full shadow-xs">
                    {activeCollection.countLabel}
                  </span>
                  <h1 className="font-anton text-2xl sm:text-3xl md:text-5xl uppercase tracking-wide text-white drop-shadow-sm">
                    {activeCollection.headline}
                  </h1>
                  <p className="text-white/80 text-xs sm:text-sm md:text-base leading-relaxed line-clamp-2 sm:line-clamp-none">
                    {activeCollection.description}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      <div id="collections-catalog-grid" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6 scroll-mt-24">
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
          <div className="bg-white rounded-3xl border border-gray-200/90 p-10 md:p-14 text-center max-w-lg mx-auto my-8 shadow-xs">
            <div className="w-16 h-16 bg-gray-100 text-gray-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Icon name="search" className="w-8 h-8" />
            </div>
            <h3 className="font-anton text-xl text-gray-900 tracking-wide uppercase">
              No Footwear Matches Your Filter Criteria
            </h3>
            <p className="text-gray-500 text-xs sm:text-sm mt-2 leading-relaxed">
              We couldn’t find any pairs matching your selected subcategory in this collection.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                onClick={resetFilters}
                className="px-6 py-2.5 bg-primary hover:bg-[#8A2600] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                Reset Filter
              </button>
              <Link
                to="/"
                className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold rounded-xl transition-colors"
              >
                Back to Home
              </Link>
            </div>
          </div>
        ) : (
          <div
            id={
              activeCollection?.slug === 'women'
                ? 'women-products-grid'
                : activeCollection?.slug === 'kids'
                ? 'kids-products-grid'
                : activeCollection?.slug === 'men'
                ? 'men-products-grid'
                : 'collections-products-grid'
            }
            className="scroll-mt-24"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-3">
                <h2 className="font-anton text-xl md:text-2xl uppercase tracking-wide text-gray-900">
                  {activeCollection?.slug === 'men'
                    ? selectedSubcategory !== 'All'
                      ? selectedSubcategory
                      : "All Men's Footwear"
                    : activeCollection?.slug === 'women'
                    ? selectedSubcategory !== 'All'
                      ? selectedSubcategory
                      : "All Women's Footwear"
                    : activeCollection?.slug === 'kids'
                    ? selectedSubcategory !== 'All'
                      ? selectedSubcategory
                      : "All Kids' Footwear"
                    : activeCollection
                    ? activeCollection.name
                    : 'All Footwear'}{' '}
                  ({displayProducts.length} Styles)
                </h2>
                {selectedSubcategory !== 'All' && (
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {displayProducts.map((p) => (
                <ProductCard
                  key={p.id}
                  id={p.id}
                  name={p.name}
                  slug={p.slug}
                  rating={p.rating}
                  price={`₹${p.price.toLocaleString('en-IN')}`}
                  originalPrice={`₹${p.originalPrice.toLocaleString('en-IN')}`}
                  tag={p.tag}
                  img={p.img}
                  stock={p.variants?.reduce((sum, v) => sum + v.stock, 0)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
