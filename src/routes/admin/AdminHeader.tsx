import { Icon } from '../../components/ui/Icon';
import type { AdminSection } from './adminTypes';

interface AdminHeaderProps {
  activeSection: AdminSection;
  productsCount: number;
  ordersCount: number;
  heroSlidesCount: number;
  activeHeroSlidesCount: number;
  totalRevenue: number;
  showRevenue?: boolean;
  maintenanceMode?: boolean;
  onToggleMaintenanceMode?: () => void;
  onNavigateHome: () => void;
}

export function AdminHeader({
  activeSection,
  productsCount,
  ordersCount,
  heroSlidesCount,
  activeHeroSlidesCount,
  totalRevenue,
  showRevenue = true,
  maintenanceMode = false,
  onToggleMaintenanceMode,
  onNavigateHome,
}: AdminHeaderProps) {
  return (
    <header className="bg-white border-b border-gray-200 px-6 py-3.5 flex items-center justify-between sticky top-0 z-20">
      <div>
        <h1 className="text-base font-bold text-gray-900 capitalize">
          {activeSection === 'dashboard'
            ? 'Dashboard'
            : activeSection === 'catalog'
              ? 'Product Catalog'
              : activeSection === 'categories'
                ? 'Categories & Navigation'
              : activeSection === 'orders'
                ? 'Orders & Shipping'
                : activeSection === 'delivery'
                  ? 'Delivery Charges'
                  : activeSection === 'returns'
                  ? 'Size Exchanges (36h Window)'
                  : activeSection === 'coupons'
                    ? 'Coupons & Promotions'
                    : activeSection === 'footer'
                      ? 'Footer & Navigation CMS'
                      : activeSection === 'faqs'
                        ? 'FAQs & Help Center'
                        : activeSection === 'size-guide'
                          ? 'Footwear Size Guide'
                          : activeSection === 'reviews'
                            ? 'Product Reviews Moderation'
                            : activeSection === 'security'
                        ? 'Security & Audit Controls'
                        : activeSection === 'finance'
                          ? 'Finance & Accounts'
                          : activeSection === 'team'
                            ? 'Team & Roles'
                            : activeSection === 'account'
                              ? 'My Account'
                            : 'Hero Banners & Carousel'}
        </h1>
        <p className="text-xs text-gray-400">
          {activeSection === 'dashboard' && 'Sales overview and key metrics'}
          {activeSection === 'catalog' && `${productsCount} products · manage your storefront`}
          {activeSection === 'categories' && 'Manage Navbar hover categories & subcategories across Men, Women, Kids & Accessories'}
          {activeSection === 'orders' && `${ordersCount} orders total`}
          {activeSection === 'delivery' && 'Edit storefront shipping fees, free-delivery thresholds & COD surcharges'}
          {activeSection === 'returns' && 'Customer 36-hour size exchange requests (Exchange-only policy)'}
          {activeSection === 'coupons' && 'Manage promotional discount codes & minimum order rules'}
          {activeSection === 'banners' && `${heroSlidesCount} banners (${activeHeroSlidesCount} live on homepage)`}
          {activeSection === 'footer' && 'Live edit footer navigation, links, social profiles, and legal disclaimers'}
          {activeSection === 'faqs' && 'Add, edit, reorder, and publish customer FAQ questions & answers'}
          {activeSection === 'size-guide' && 'Edit footwear sizing charts, foot-length cm ranges, comfort buffers, and notes'}
          {activeSection === 'reviews' && 'Inspect and delete customer or featured reviews across any footwear product'}
          {activeSection === 'security' && 'Merchant audit trails, 2FA guard, session monitor, fraud engine & database recovery'}
          {activeSection === 'finance' && 'Revenue, profit & loss, COD/prepaid tracking, GST and expense logs'}
          {activeSection === 'team' && 'Invite admins and choose what each person can access'}
          {activeSection === 'account' && 'Your 2FA, password, devices and sign-in history'}
        </p>
      </div>

      {/* Quick stats & Maintenance Mode */}
      <div className="flex items-center gap-4 text-xs">
        {onToggleMaintenanceMode && (
          <button
            onClick={onToggleMaintenanceMode}
            title={maintenanceMode ? 'Storefront is currently locked in Maintenance Mode' : 'Storefront is Live'}
            className={`hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-full border text-xs font-bold transition cursor-pointer ${maintenanceMode
              ? 'bg-amber-50 border-amber-300 text-amber-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${maintenanceMode ? 'bg-amber-500 animate-bounce' : 'bg-emerald-500 animate-pulse'
                }`}
            />
            <span>{maintenanceMode ? 'Maintenance Mode ON' : 'Storefront Live'}</span>
          </button>
        )}

        {showRevenue && (
        <div className="hidden sm:block text-right">
          <p className="text-[11px] text-gray-400">Gross Revenue</p>
          <p className="font-extrabold text-gray-900 text-sm">
            ₹{totalRevenue.toLocaleString('en-IN')}
          </p>
        </div>
        )}
        <button
          onClick={onNavigateHome}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 text-xs font-medium transition cursor-pointer"
        >
          <Icon name="arrow_left" className="w-3.5 h-3.5" />
          Storefront
        </button>
      </div>
    </header>
  );
}
