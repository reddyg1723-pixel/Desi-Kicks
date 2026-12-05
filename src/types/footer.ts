export interface FooterLink {
  label: string;
  path: string;
}

export interface FooterPerk {
  icon: string;
  text: string;
}

export interface FooterSocialLinks {
  instagram: string;
  facebook: string;
  x: string;
  youtube: string;
}

export interface FooterContent {
  brandDescription: string;
  perks: FooterPerk[];
  socialLinks: FooterSocialLinks;
  collectionsHeading: string;
  collectionsLinks: FooterLink[];
  supportHeading: string;
  supportLinks: FooterLink[];
  supportEmail: string;
  supportHours: string;
  newsletterHeading: string;
  newsletterSubtitle: string;
  newsletterButtonText: string;
  paymentBadges: string[];
  copyrightText: string;
  legalLinks: FooterLink[];
}

export const DEFAULT_FOOTER_CONTENT: FooterContent = {
  brandDescription:
    'Handcrafted Indian footwear for every step — festive juttis, everyday comfort and street style.',
  // `icon` can be an icon name (truck, refresh, card, shield, package, map_pin, check, tag) or an emoji.
  perks: [
    { icon: 'truck', text: 'Free delivery across India' },
    { icon: 'refresh', text: '36-hour size exchange' },
    { icon: 'card', text: 'Cash on delivery' },
  ],
  // Leave empty until the real profile exists — empty or bare-domain links are hidden.
  socialLinks: {
    instagram: '',
    facebook: '',
    x: '',
    youtube: '',
  },
  collectionsHeading: 'Shop',
  collectionsLinks: [
    { label: 'Men', path: '/collections/men' },
    { label: 'Women', path: '/collections/women' },
    { label: 'Kids', path: '/collections/kids' },
    { label: 'Festive & Ethnic', path: '/collections/festive-ethnic' },
    { label: 'Daily Comfort', path: '/collections/daily-comfort' },
    { label: 'All Collections', path: '/collections' },
  ],
  supportHeading: 'Help',
  supportLinks: [
    { label: 'Track your order', path: '/track-order' },
    { label: 'FAQs', path: '/faqs' },
    { label: 'Shipping', path: '/shipping-policy' },
    { label: 'Size exchange', path: '/returns-exchange' },
    { label: 'Size guide', path: '/size-guide' },
    { label: 'Our story', path: '/about' },
    { label: 'Contact us', path: '/contact' },
  ],
  supportEmail: 'care@craftyoursole.in',
  supportHours: 'Mon – Sat, 9:30 AM – 6:30 PM IST',
  // Not shown in the storefront footer (there is no subscriber backend yet); kept for the admin editor.
  newsletterHeading: 'Stay In The Loop',
  newsletterSubtitle: 'New drops and restocks, straight to your inbox.',
  newsletterButtonText: 'Join',
  // Only list methods checkout actually accepts.
  paymentBadges: ['Cash on Delivery'],
  copyrightText: 'All rights reserved.',
  legalLinks: [
    { label: 'Privacy', path: '/privacy-policy' },
    { label: 'Terms', path: '/terms' },
    { label: 'Sitemap', path: '/sitemap.xml' },
  ],
};
