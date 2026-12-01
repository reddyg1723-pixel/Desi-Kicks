import { useState, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Icon } from './ui/Icon';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useAuth } from '../context/AuthContext';
import craftYourSoleLogo from '../assets/craftyoursole_logo.svg';

interface MegaMenuSubLink {
  label: string;
  path: string;
}

interface MegaMenuColumn {
  heading: string;
  links: MegaMenuSubLink[];
}

interface NavLinkItem {
  name: string;
  path: string;
  columns: MegaMenuColumn[];
}

const NAV_LINKS: NavLinkItem[] = [
  {
    name: 'Men',
    path: '/collections/men',
    columns: [
      {
        heading: 'Shoes',
        links: [
          { label: 'Loafers & Slip-Ons', path: '/collections/men?subcategory=Loafers+%26+Slip-Ons' },
          { label: 'Formal Oxfords & Derbies', path: '/collections/men?subcategory=Formal+Oxfords+%26+Derbies' },
          { label: 'Casual Sneakers', path: '/collections/men?subcategory=Casual+Sneakers' },
          { label: 'Boots & Chelsea', path: '/collections/men?subcategory=Boots+%26+Chelsea' },
        ],
      },
      {
        heading: 'Ethnic & Sandals',
        links: [
          { label: 'Ethnic Mojaris', path: '/collections/men?subcategory=Ethnic+Mojaris' },
          { label: 'Comfort Chappals & Sandals', path: '/collections/men?subcategory=Comfort+Chappals+%26+Sandals' },
          { label: 'Festive & Ethnic', path: '/collections/festive-ethnic' },
        ],
      },
      {
        heading: 'Shop By Occasion',
        links: [
          { label: 'Work & Formal', path: '/collections/work-formal' },
          { label: 'Daily Comfort', path: '/collections/daily-comfort' },
          { label: 'Gym & Sports', path: '/collections/gym-sports' },
          { label: 'Size & Fit Guide', path: '/size-guide' },
        ],
      },
    ],
  },
  {
    name: 'Women',
    path: '/collections/women',
    columns: [
      {
        heading: 'Heels & Ethnic',
        links: [
          { label: 'Block Heels & Wedges', path: '/collections/women?subcategory=Block+Heels+%26+Wedges' },
          { label: 'Embroidered Juttis', path: '/collections/women?subcategory=Embroidered+Juttis' },
          { label: 'Flats & Mules', path: '/collections/women?subcategory=Flats+%26+Mules' },
        ],
      },
      {
        heading: 'Sneakers & Slides',
        links: [
          { label: 'Casual Sneakers', path: '/collections/women?subcategory=Casual+Sneakers' },
          { label: 'Comfort Slides', path: '/collections/women?subcategory=Comfort+Slides' },
          { label: 'Daily Comfort', path: '/collections/daily-comfort' },
        ],
      },
      {
        heading: 'New & Trending',
        links: [
          { label: 'Festive & Ethnic', path: '/collections/festive-ethnic' },
          { label: 'Work & Formal', path: '/collections/work-formal' },
          { label: 'Gym & Sports', path: '/collections/gym-sports' },
          { label: 'Size & Fit Guide', path: '/size-guide' },
        ],
      },
    ],
  },
  {
    name: 'Kids',
    path: '/collections/kids',
    columns: [
      {
        heading: 'Everyday & School',
        links: [
          { label: 'Casual Sneakers', path: '/collections/kids?subcategory=Casual+Sneakers' },
          { label: 'School & Sports Shoes', path: '/collections/kids?subcategory=School+%26+Sports+Shoes' },
        ],
      },
      {
        heading: 'Sandals & Festive',
        links: [
          { label: 'Comfort Sandals & Chappals', path: '/collections/kids?subcategory=Comfort+Sandals+%26+Chappals' },
          { label: 'Ethnic & Festive Shoes', path: '/collections/kids?subcategory=Ethnic+%26+Festive+Shoes' },
        ],
      },
      {
        heading: 'Helpful Guides',
        links: [
          { label: 'Size & Fit Guide', path: '/size-guide' },
          { label: '36-Hour Size Exchange', path: '/returns-exchange' },
          { label: 'All Collections', path: '/collections' },
        ],
      },
    ],
  },
  {
    name: 'Accessories',
    path: '/collections/accessories',
    columns: [
      {
        heading: 'Shoe Care',
        links: [
          { label: 'Shoe Polish & Creams', path: '/collections/accessories?subcategory=Shoe+Polish+%26+Creams' },
          { label: 'Brushes & Buffers', path: '/collections/accessories?subcategory=Brushes+%26+Buffers' },
          { label: 'Water & Stain Sprays', path: '/collections/accessories?subcategory=Water+%26+Stain+Sprays' },
        ],
      },
      {
        heading: 'Fit & Longevity',
        links: [
          { label: 'Shoe Trees & Shapers', path: '/collections/accessories?subcategory=Shoe+Trees+%26+Shapers' },
          { label: 'Insoles & Laces', path: '/collections/accessories?subcategory=Insoles+%26+Laces' },
        ],
      },
      {
        heading: 'Craft & Heritage',
        links: [
          { label: 'Authenticity Verification', path: '/authenticity' },
          { label: 'Our Story & Craft', path: '/about' },
        ],
      },
    ],
  },
  {
    name: 'All Collections',
    path: '/collections',
    columns: [
      {
        heading: 'Shop By Gender',
        links: [
          { label: "Men's Footwear", path: '/collections/men' },
          { label: "Women's Footwear", path: '/collections/women' },
          { label: "Kids' Footwear", path: '/collections/kids' },
          { label: 'Accessories & Care', path: '/collections/accessories' },
        ],
      },
      {
        heading: 'Shop By Occasion',
        links: [
          { label: 'Festive & Ethnic', path: '/collections/festive-ethnic' },
          { label: 'Daily Comfort', path: '/collections/daily-comfort' },
          { label: 'Work & Formal', path: '/collections/work-formal' },
          { label: 'Gym & Sports', path: '/collections/gym-sports' },
        ],
      },
      {
        heading: 'Customer Care',
        links: [
          { label: 'Size & Fit Guide', path: '/size-guide' },
          { label: 'Shipping Policy', path: '/shipping-policy' },
          { label: '36-Hour Size Exchange', path: '/returns-exchange' },
          { label: 'About CraftYourSole', path: '/about' },
        ],
      },
    ],
  },
];

export function Navbar() {
  const { totalItemsCount } = useCart();
  const { wishlistCount } = useWishlist();
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hoveredMenu, setHoveredMenu] = useState<string | null>(null);
  const [lastMenu, setLastMenu] = useState<string>(NAV_LINKS[0].name);
  const [animKey, setAnimKey] = useState(0);
  const closeTimerRef = useRef<number | null>(null);

  const isWishlistActive = pathname === '/profile' && search.includes('tab=wishlist');
  const isProfileActive = (pathname === '/profile' && !search.includes('tab=wishlist')) || pathname === '/login';

  const isMegaOpen = hoveredMenu !== null;
  const displayedMegaMenu =
    NAV_LINKS.find((item) => item.name === (hoveredMenu ?? lastMenu)) || NAV_LINKS[0];

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openMegaMenu = (name: string) => {
    clearCloseTimer();
    if (hoveredMenu !== name) {
      setAnimKey((k) => k + 1);
    }
    setHoveredMenu(name);
    setLastMenu(name);
  };

  const scheduleCloseMegaMenu = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setHoveredMenu(null);
      closeTimerRef.current = null;
    }, 90);
  };

  const closeMegaMenu = () => {
    clearCloseTimer();
    setHoveredMenu(null);
  };

  return (
    <>
      {/* Subtle page backdrop dim while mega-menu is open */}
      <div
        aria-hidden="true"
        className={`hidden md:block fixed inset-0 z-30 bg-black/20 backdrop-blur-[1.5px] pointer-events-none transition-opacity duration-[400ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isMegaOpen ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <header
        onMouseEnter={clearCloseTimer}
        onMouseLeave={scheduleCloseMegaMenu}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            closeMegaMenu();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') closeMegaMenu();
        }}
        className={`sticky top-0 z-40 transition-colors duration-[380ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isMegaOpen
            ? 'bg-[#B91E2A] border-b border-transparent'
            : 'bg-white/95 backdrop-blur-md border-b border-gray-100 shadow-2xs'
        }`}
      >
      <div className="w-full px-3 sm:px-6 md:px-8 lg:px-10 xl:px-12 h-18 sm:h-20 flex items-center justify-between md:grid md:grid-cols-[1fr_auto_1fr] gap-4">
        
        {/* Left End: Brand Logo */}
        <div className="flex items-center justify-start shrink-0">
          <Link
            to="/"
            onClick={closeMegaMenu}
            aria-label="CraftYourSole Home"
            className="flex items-center cursor-pointer hover:opacity-90 transition-opacity"
          >
            <img
              src={craftYourSoleLogo}
              alt="CraftYourSole"
              className={`h-8 sm:h-9 w-auto transition-all duration-[350ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
                isMegaOpen ? 'brightness-0 invert' : ''
              }`}
            />
          </Link>
        </div>

        {/* Middle: Centered Category Navigation Links */}
        <nav
          aria-label="Main Navigation"
          className="hidden md:flex items-center justify-center gap-3 lg:gap-5 xl:gap-6 text-sm font-semibold tracking-wide"
        >
          {NAV_LINKS.map((link) => {
            const isActive = link.path.startsWith('/#')
              ? pathname === '/' && hash === link.path.replace('/', '')
              : pathname === link.path;
            const isHovered = hoveredMenu === link.name;

            return (
              <Link
                key={link.name}
                to={link.path}
                onMouseEnter={() => openMegaMenu(link.name)}
                onFocus={() => openMegaMenu(link.name)}
                onClick={closeMegaMenu}
                className={`relative px-4 py-1.5 rounded-full transition-all duration-[320ms] ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer whitespace-nowrap ${
                  isHovered
                    ? 'bg-white text-[#B91E2A] font-semibold shadow-xs scale-[1.02]'
                    : isMegaOpen
                    ? 'text-white/95 hover:text-white font-medium'
                    : isActive
                    ? 'text-primary font-bold'
                    : 'text-gray-700 hover:text-primary font-medium'
                }`}
              >
                {link.name}
                {isActive && !isMegaOpen && (
                  <span className="absolute bottom-0 inset-x-4 h-0.5 bg-primary rounded-full" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right End: Desktop Actions (Profile, Cart, Wishlist) & Mobile Hamburger */}
        <div
          className={`flex items-center justify-end gap-1.5 sm:gap-2.5 shrink-0 transition-colors duration-200 ${
            isMegaOpen ? 'text-white' : 'text-gray-700'
          }`}
        >
          {/* Desktop Actions */}
          <div className="hidden md:flex items-center gap-1.5 sm:gap-2.5">
            {/* 1. Profile */}
            <button
              onClick={() => {
                closeMegaMenu();
                navigate(currentUser ? '/profile' : '/login');
              }}
              title={currentUser?.displayName || 'My Profile / Sign In'}
              aria-label="Account Profile"
              className={`p-2 rounded-full transition-all duration-200 cursor-pointer relative flex items-center justify-center ${
                isMegaOpen
                  ? 'text-white hover:bg-white/15'
                  : isProfileActive
                  ? 'text-primary bg-primary/10 ring-1 ring-primary/30'
                  : 'hover:text-primary hover:bg-gray-100'
              }`}
            >
              {currentUser?.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt={currentUser.displayName || 'Profile'}
                  className={`w-6 h-6 rounded-full object-cover ring-1 ${
                    isMegaOpen ? 'ring-white/70' : 'ring-primary/40'
                  }`}
                />
              ) : (
                <Icon
                  name="person"
                  className="w-5 h-5 sm:w-6 sm:h-6"
                  filled={isProfileActive}
                />
              )}
            </button>

            {/* 2. Cart */}
            <button
              onClick={() => {
                closeMegaMenu();
                navigate('/cart');
              }}
              title="Shopping Bag"
              aria-label={`Shopping Bag (${totalItemsCount} items)`}
              className={`p-2 rounded-full transition-all duration-200 cursor-pointer relative flex items-center justify-center ${
                isMegaOpen
                  ? 'text-white hover:bg-white/15'
                  : pathname === '/cart'
                  ? 'text-primary bg-primary/10 ring-1 ring-primary/30'
                  : 'hover:text-primary hover:bg-gray-100'
              }`}
            >
              <Icon
                name="shopping_bag"
                className="w-5 h-5 sm:w-6 sm:h-6"
                filled={pathname === '/cart'}
              />
              {totalItemsCount > 0 && (
                <span
                  className={`absolute -top-0.5 -right-0.5 text-[10px] font-bold rounded-full min-w-4 h-4 px-1 flex items-center justify-center shadow-xs transition-colors ${
                    isMegaOpen
                      ? 'bg-white text-[#B91E2A]'
                      : 'bg-primary text-white'
                  }`}
                >
                  {totalItemsCount}
                </span>
              )}
            </button>

            {/* 3. Like (Wishlist) */}
            <button
              onClick={() => {
                closeMegaMenu();
                navigate('/profile?tab=wishlist');
              }}
              title="Wishlist"
              aria-label={`Wishlist (${wishlistCount} items)`}
              className={`p-2 rounded-full transition-all duration-200 cursor-pointer relative flex items-center justify-center ${
                isMegaOpen
                  ? 'text-white hover:bg-white/15'
                  : isWishlistActive
                  ? 'text-red-500 bg-red-50 ring-1 ring-red-200'
                  : 'hover:text-red-500 hover:bg-gray-100'
              }`}
            >
              <Icon
                name="favorite"
                className="w-5 h-5 sm:w-6 sm:h-6"
                filled={isWishlistActive}
              />
              {wishlistCount > 0 && (
                <span
                  className={`absolute -top-0.5 -right-0.5 text-[10px] font-bold rounded-full min-w-4 h-4 px-1 flex items-center justify-center shadow-xs transition-colors ${
                    isMegaOpen
                      ? 'bg-white text-[#B91E2A]'
                      : 'bg-red-500 text-white'
                  }`}
                >
                  {wishlistCount}
                </span>
              )}
            </button>
          </div>

          {/* Mobile Hamburger Toggle Button */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 -mr-1 text-gray-700 hover:text-primary hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            <div className="w-6 h-6 relative flex items-center justify-center">
              <span
                className={`absolute h-0.5 w-5 bg-current rounded-full transition-all duration-300 ease-in-out ${
                  mobileMenuOpen
                    ? 'rotate-45 translate-y-0'
                    : '-translate-y-1.5'
                }`}
              />
              <span
                className={`absolute h-0.5 w-5 bg-current rounded-full transition-all duration-300 ease-in-out ${
                  mobileMenuOpen
                    ? 'opacity-0 scale-x-0'
                    : 'opacity-100'
                }`}
              />
              <span
                className={`absolute h-0.5 w-5 bg-current rounded-full transition-all duration-300 ease-in-out ${
                  mobileMenuOpen
                    ? '-rotate-45 translate-y-0'
                    : 'translate-y-1.5'
                }`}
              />
            </div>
          </button>
        </div>
      </div>

      {/* Desktop Full-Width Hover Mega Menu (Smooth Grid Curtain Reveal + Left-to-Right Text Flow) */}
      <div
        aria-hidden={!isMegaOpen}
        className={`hidden md:grid absolute left-0 right-0 top-full will-change-[grid-template-rows,opacity] transition-[grid-template-rows,opacity] duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isMegaOpen
            ? 'grid-rows-[1fr] opacity-100 pointer-events-auto'
            : 'grid-rows-[0fr] opacity-0 pointer-events-none'
        }`}
      >
        <div className="overflow-hidden rounded-b-[28px] shadow-[0_24px_48px_-12px_rgba(0,0,0,0.28)]">
          <div
            className={`bg-[#B91E2A] text-white w-full px-6 sm:px-10 md:px-12 lg:px-16 xl:px-20 pt-5 pb-7 transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isMegaOpen ? 'translate-y-0' : '-translate-y-3'
            }`}
          >
            <div
              key={`${displayedMegaMenu.name}-${animKey}`}
              className="flex flex-wrap gap-x-16 lg:gap-x-24 xl:gap-x-28 gap-y-6"
            >
              {displayedMegaMenu.columns.map((column, colIdx) => (
                <div key={column.heading} className="min-w-[160px]">
                  <h3
                    style={{ animationDelay: `${colIdx * 90}ms` }}
                    className="text-sm font-bold text-white tracking-wide mb-3.5 animate-mega-text"
                  >
                    {column.heading}
                  </h3>
                  <ul className="space-y-2.5">
                    {column.links.map((item, linkIdx) => (
                      <li
                        key={item.label}
                        style={{ animationDelay: `${colIdx * 90 + (linkIdx + 1) * 45}ms` }}
                        className="animate-mega-text"
                      >
                        <Link
                          to={item.path}
                          onClick={closeMegaMenu}
                          className="block text-sm text-white/90 hover:text-white hover:translate-x-1.5 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div
              key={`${displayedMegaMenu.name}-footer-${animKey}`}
              style={{ animationDelay: '240ms' }}
              className="mt-8 pt-4 border-t border-white/35 animate-mega-text"
            >
              <Link
                to={displayedMegaMenu.path}
                onClick={closeMegaMenu}
                className="flex items-center justify-between text-sm font-bold text-white hover:opacity-90 transition-opacity group cursor-pointer"
              >
                <span>View All</span>
                <span className="text-lg leading-none transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-2">
                  →
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Slide-Down Navigation Menu */}
      <div
        className={`md:hidden grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
          mobileMenuOpen
            ? 'grid-rows-[1fr] opacity-100'
            : 'grid-rows-[0fr] opacity-0 pointer-events-none'
        }`}
      >
        <div className="overflow-hidden border-t border-gray-100 bg-white/98 backdrop-blur-md shadow-lg">
          <div className="px-4 py-4 space-y-1">
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider px-3 pb-1">
              Collections &amp; Categories
            </p>
            {NAV_LINKS.map((link) => {
              const isActive = link.path.startsWith('/#')
                ? pathname === '/' && hash === link.path.replace('/', '')
                : pathname === link.path;
              return (
                <Link
                  key={link.name}
                  to={link.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-primary/10 text-primary font-bold'
                      : 'text-gray-700 hover:bg-gray-50 hover:text-primary'
                  }`}
                >
                  <span>{link.name}</span>
                  <span className="text-xs text-gray-400">→</span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </header>
    </>
  );
}
