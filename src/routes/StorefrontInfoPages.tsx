import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { SeoHead } from '../components/SeoHead';
import { Icon } from '../components/ui/Icon';
import { SizeGuidePanel } from '../components/SizeGuidePanel';
import { SITE_NAME, SITE_URL, SUPPORT_EMAIL } from '../constants/site';
import { getFaqsFromSupabase, isSupabaseConfigured } from '../lib/supabase';
import type { FaqItem } from '../types/faq';

interface PageShellProps {
  badge: string;
  title: string;
  subtitle: string;
  breadcrumb: string;
  devBanner?: {
    title: string;
    detail: string;
  };
  children: React.ReactNode;
}

function InfoPageShell({
  badge,
  title,
  subtitle,
  breadcrumb,
  devBanner,
  children,
}: PageShellProps) {
  return (
    <div className="bg-white text-gray-900 pb-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 py-4 text-xs text-gray-500">
          <Link to="/" className="hover:text-gray-900 transition-colors">
            Home
          </Link>
          <span className="text-gray-300">/</span>
          <span className="text-gray-900 font-medium" aria-current="page">{breadcrumb}</span>
        </nav>

        <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl md:rounded-[32px] border border-neutral-200/80 bg-gradient-to-br from-[#FBF5F1] via-white to-white px-5 py-8 sm:px-8 sm:py-10 md:px-12 md:py-14 shadow-xs">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-primary/10 blur-3xl"
          />
          <div className="relative">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-primary">
              {badge}
            </span>
            <h1 className="mt-3 text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 tracking-tight">
              {title}
            </h1>
            <p className="mt-2 max-w-2xl text-xs sm:text-sm md:text-base text-gray-600 leading-relaxed">
              {subtitle}
            </p>
          </div>
        </section>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
        {devBanner && (
          <div className="rounded-2xl border border-neutral-200/80 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div>
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-primary mb-1">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                <span>{devBanner.title}</span>
              </div>
              <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                {devBanner.detail}
              </p>
            </div>
            <Link
              to="/collections"
              className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-gray-300 bg-white px-4 py-2 text-xs font-bold text-gray-900 transition-colors hover:border-gray-900 w-fit"
            >
              Browse footwear
              <Icon name="chevron_right" className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {children}
      </div>
    </div>
  );
}

export function AboutPage() {
  return (
    <>
      <SeoHead
        title={`About ${SITE_NAME} | Handcrafted Indian Footwear & Artisan Hubs`}
        description="Learn how CraftYourSole partners with generational cobblers across Jaipur, Agra, Kanpur, Mumbai, Bengaluru, and Jalandhar to craft comfortable Indian footwear."
        canonicalPath="/about"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'AboutPage',
          name: `About ${SITE_NAME}`,
          url: `${SITE_URL}/about`,
        }}
      />
      <InfoPageShell
        badge="Our Craft & Story"
        title="About CraftYourSole"
        subtitle="Born in India to unite centuries-old regional shoemaking heritage with modern orthopedic comfort engineering."
        breadcrumb="About CraftYourSole"
        devBanner={{
          title: 'Artisan Studio Stories Under Development',
          detail:
            'We are filming behind-the-scenes artisan workshop profiles and interactive leather craft timelines for upcoming release. Core brand standards and regional hub details are live below.',
        }}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              hub: 'Jaipur, Rajasthan',
              specialty: 'Festive Juttis & Zari Mojaris',
              detail:
                'Hand-embroidered silk and velvet uppers paired with softened collar linings and 6mm memory foam arch cushioning.',
            },
            {
              hub: 'Agra & Kanpur, UP',
              specialty: 'Full-Grain Formal Leather & Ortho Slides',
              detail:
                '72-hour hand-burnished crust leather loafers and contoured medical-grade EVA orthopedic comfort footwear.',
            },
            {
              hub: 'Bengaluru, Mumbai & Jalandhar',
              specialty: 'AirKnit Daily Slip-Ons, Heels & Athletic',
              detail:
                'Breathable 3D knit commuters, cushioned block heels for evening wear, and high-rebound athletic trainers.',
            },
          ].map((item) => (
            <div key={item.hub} className="p-5 sm:p-6 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                {item.hub}
              </span>
              <h2 className="font-bold text-base text-gray-900 mt-1 mb-2">{item.specialty}</h2>
              <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">{item.detail}</p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs p-6 sm:p-8 space-y-3">
          <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
            Why We Build For Indian Feet
          </h2>
          <p className="text-sm text-gray-600 leading-relaxed">
            Traditional ethnic shoes often sacrifice comfort for embroidery, while imported western
            silhouettes run narrow for Indian foot anatomy and tropical humidity. Every {SITE_NAME}{' '}
            pair combines wide-toe ergonomics, breathable insoles, and anti-skid soles across
            festive, formal, daily comfort, and athletic categories.
          </p>
        </div>
      </InfoPageShell>
    </>
  );
}

export function SizeGuidePage() {
  return (
    <>
      <SeoHead
        title={`Footwear Size & Fit Guide (UK, EU & CM) | ${SITE_NAME}`}
        description="Find your exact CraftYourSole footwear size for Men, Women, Youth, Kids, and EU Toddler using our interactive foot-length calculator and cm conversion charts."
        canonicalPath="/size-guide"
      />
      <InfoPageShell
        badge="Precision Fit Guide"
        title="Footwear Size & Fit Chart"
        subtitle="Measure your foot in centimetres and use our interactive size finder — we automatically add +0.5 cm for adults and +1.0 cm growing room for kids."
        breadcrumb="Size & Fit Guide"
      >
        <SizeGuidePanel />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs">
            <h2 className="font-bold text-sm text-gray-900 mb-1">1. Stand On Paper</h2>
            <p className="text-xs text-gray-600 leading-relaxed">
              Place your heel lightly against a wall on a flat sheet of paper and mark the tip of
              your longest toe. Measure in cm.
            </p>
          </div>
          <div className="p-5 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs">
            <h2 className="font-bold text-sm text-gray-900 mb-1">2. Comfort & Growing Room</h2>
            <p className="text-xs text-gray-600 leading-relaxed">
              Add <strong>+0.5 cm</strong> for adult footwear and <strong>+1.0 cm</strong> for kids’
              growing room before matching to the chart (our Size Finder does this automatically).
            </p>
          </div>
          <div className="p-5 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs">
            <h2 className="font-bold text-sm text-gray-900 mb-1">3. Free 36-Hour Size Swap</h2>
            <p className="text-xs text-gray-600 leading-relaxed">
              Every order includes a free doorstep adjacent-size exchange requested within 36 hours of delivery.
            </p>
          </div>
        </div>
      </InfoPageShell>
    </>
  );
}

export function ShippingPolicyPage() {
  return (
    <>
      <SeoHead
        title={`Shipping & Dispatch Policy | ${SITE_NAME}`}
        description="Pan-India free footwear shipping across 28,000+ pin codes. Learn about CraftYourSole dispatch timelines, COD availability, and metro express delivery."
        canonicalPath="/shipping-policy"
      />
      <InfoPageShell
        badge="Pan-India Logistics"
        title="Shipping & Dispatch Policy"
        subtitle="Complimentary pan-India shipping across 28,000+ serviceable pin codes with Cash on Delivery support."
        breadcrumb="Shipping Policy"
        devBanner={{
          title: 'Live Courier Webhook Notifications Under Development',
          detail:
            'Real-time WhatsApp & SMS courier milestone webhooks are currently under development. Dispatch timelines and COD coverage rules below apply to all active orders.',
        }}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
          <div className="p-5 sm:p-6 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs space-y-2">
            <h2 className="font-bold text-gray-900 text-base">Dispatch & Transit Timelines</h2>
            <ul className="space-y-2 text-xs sm:text-sm text-gray-600 list-disc pl-5">
              <li>Ready-to-ship footwear dispatches within 24–48 business hours.</li>
              <li>Metro cities (Delhi NCR, Mumbai, Bengaluru, Hyderabad, Pune, Chennai): 2–4 days.</li>
              <li>Rest of India & Tier-2/3 pin codes: 4–7 business days.</li>
            </ul>
          </div>
          <div className="p-5 sm:p-6 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs space-y-2">
            <h2 className="font-bold text-gray-900 text-base">Shipping Fees & COD</h2>
            <ul className="space-y-2 text-xs sm:text-sm text-gray-600 list-disc pl-5">
              <li>Free standard shipping on all launch storefront orders across India.</li>
              <li>Cash on Delivery (COD), UPI, net banking, and major debit/credit cards accepted.</li>
              <li>Every pair ships in protective dust bags and reinforced crush-proof footwear boxes.</li>
            </ul>
          </div>
        </div>
      </InfoPageShell>
    </>
  );
}

export function ReturnsExchangePage() {
  return (
    <>
      <SeoHead
        title={`36-Hour Size Exchange Policy (Exchange Only) | ${SITE_NAME}`}
        description="CraftYourSole operates on an Exchange-Only policy. We offer free doorstep size swaps within 36 hours of delivery. No returns or monetary refunds."
        canonicalPath="/returns-exchange"
      />
      <InfoPageShell
        badge="Exchange-Only Policy"
        title="36-Hour Doorstep Size Exchange Policy"
        subtitle="Hassle-free doorstep size swap within 36 hours of delivery. We operate strictly on an Exchange-Only basis — no monetary returns or refunds."
        breadcrumb="Size Exchange Policy"
      >
        <div className="space-y-5 text-sm text-gray-600">
          {/* Policy Overview Callout */}
          <div className="p-5 sm:p-6 rounded-2xl md:rounded-3xl bg-primary/5 border border-primary/20 text-gray-700 space-y-2">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary" />
              <h2 className="font-bold text-primary text-base">Exchange-Only Notice</h2>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed">
              Because all CraftYourSole footwear is meticulously handcrafted in limited artisanal batches with authentic materials, <strong>we maintain a strict Exchange-Only policy. We do NOT accept returns or provide cash/bank refunds.</strong>
            </p>
            <p className="text-xs text-gray-600">
              If your footwear does not fit perfectly, we are happy to exchange it for your preferred adjacent UK size free of charge, provided the exchange is requested within <strong>36 hours of delivery</strong>.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-5 sm:p-6 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs space-y-3">
              <h2 className="font-bold text-gray-900 text-base">36-Hour Eligibility Rules</h2>
              <ul className="space-y-2 text-xs sm:text-sm list-disc pl-5">
                <li>
                  <strong>Strict 36-Hour Window:</strong> The exchange request must be submitted within 36 hours of carrier-marked delivery.
                </li>
                <li>
                  <strong>Unworn Indoors-Only:</strong> Footwear must be in pristine condition with zero outdoor dirt, scuffs, or sole wear. We advise trying on shoes over clean carpets.
                </li>
                <li>
                  <strong>Original Packaging:</strong> Original shoebox, fabric dust bags, tags, and shoe trees must remain intact.
                </li>
                <li>
                  <strong>First Swap Free:</strong> Your initial size exchange per order is completely free of courier pickup or re-dispatch charges.
                </li>
              </ul>
            </div>

            <div className="p-5 sm:p-6 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs space-y-3">
              <h2 className="font-bold text-gray-900 text-base">How Doorstep Exchange Works</h2>
              <ol className="space-y-2 text-xs sm:text-sm list-decimal pl-5">
                <li>
                  Log in and visit your <Link to="/profile" className="text-primary font-bold hover:underline">Customer Profile Orders tab</Link> within 36 hours of delivery.
                </li>
                <li>
                  Click <strong>&quot;Request Size Exchange (36h)&quot;</strong> on your delivered order, select your desired replacement size, and state your reason.
                </li>
                <li>
                  Our logistics partner will arrive at your doorstep with the replacement pair and collect your original pair simultaneously.
                </li>
                <li>
                  Need urgent help? Reach our team at <a href="mailto:support@craftyoursole.in" className="text-primary font-bold hover:underline">support@craftyoursole.in</a>.
                </li>
              </ol>
            </div>
          </div>

          <div className="p-5 sm:p-6 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs space-y-2">
            <h2 className="font-bold text-gray-900 text-base">Damaged or Defective Items</h2>
            <p className="text-xs sm:text-sm leading-relaxed">
              In the rare event of transit damage or a manufacturing defect, please notify us within 36 hours of delivery with unboxing photos at <a href="mailto:support@craftyoursole.in" className="text-primary font-bold hover:underline">support@craftyoursole.in</a>. We will dispatch an express replacement immediately at no extra cost.
            </p>
          </div>
        </div>
      </InfoPageShell>
    </>
  );
}

export function AuthenticityPage() {
  return (
    <>
      <SeoHead
        title={`Craftsmanship & Authenticity Verification | ${SITE_NAME}`}
        description="Every CraftYourSole pair passes 14-point sole adhesion, leather grain, and cushioning quality checks before dispatch."
        canonicalPath="/authenticity"
      />
      <InfoPageShell
        badge="Quality & Provenance"
        title="Craftsmanship & Authenticity"
        subtitle="Direct-from-artisan sourcing with strict material transparency and 14-point workshop inspection."
        breadcrumb="Authenticity"
        devBanner={{
          title: 'QR Batch Serial Lookup Under Development',
          detail:
            'Scannable shoe-box QR batch verification linking each pair to its artisan cluster and inspection log is currently under development.',
        }}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              title: 'Verified Materials',
              body: 'Full-grain burnished leather, breathable AirKnit yarn, velvet Zari embroidery, and vegan microfibers are explicitly listed on every product page.',
            },
            {
              title: '14-Point Inspection',
              body: 'Each pair undergoes sole-flex adhesion testing, stitching tension checks, and arch-insole alignment before boxing.',
            },
            {
              title: 'Fair Artisan Sourcing',
              body: 'Produced directly with generational cobbler workshops in Jaipur, Agra, Kanpur, and Jalandhar without middlemen.',
            },
          ].map((card) => (
            <div key={card.title} className="p-5 sm:p-6 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs">
              <h2 className="font-bold text-gray-900 text-sm mb-1.5">{card.title}</h2>
              <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">{card.body}</p>
            </div>
          ))}
        </div>
      </InfoPageShell>
    </>
  );
}

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    setSubmitted(true);
    setName('');
    setEmail('');
    setMessage('');
  };

  return (
    <>
      <SeoHead
        title={`Contact Customer Support | ${SITE_NAME}`}
        description={`Reach CraftYourSole support at ${SUPPORT_EMAIL} for footwear sizing guidance, wedding bulk orders, or order assistance.`}
        canonicalPath="/contact"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'ContactPage',
          name: `Contact ${SITE_NAME}`,
          url: `${SITE_URL}/contact`,
        }}
      />
      <InfoPageShell
        badge="Customer Care"
        title="Contact CraftYourSole"
        subtitle="Questions about sizing, wedding family sets, or order exchanges? Our support desk responds within 1 business day."
        breadcrumb="Contact Us"
        devBanner={{
          title: 'Live WhatsApp Concierge Under Development',
          detail:
            'Instant WhatsApp sizing assistance and live ticket sync are under development. Use the inquiry form below or write directly to support@craftyoursole.in.',
        }}
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-5 space-y-4">
            <div className="p-5 sm:p-6 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs space-y-3">
              <h2 className="font-bold text-base text-gray-900">Direct Support Channels</h2>
              <div className="text-xs sm:text-sm text-gray-600 space-y-2">
                <p>
                  <strong className="text-gray-900">Email:</strong>{' '}
                  <a href={`mailto:${SUPPORT_EMAIL}`} className="text-primary font-semibold hover:underline">
                    {SUPPORT_EMAIL}
                  </a>
                </p>
                <p>
                  <strong className="text-gray-900">Hours:</strong> Mon – Sat, 10:00 AM – 7:00 PM IST
                </p>
                <p>
                  <strong className="text-gray-900">Coverage:</strong> Pan-India Online Storefront
                </p>
              </div>
              <div className="pt-2 border-t border-gray-200/80">
                <Link
                  to="/faqs"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                >
                  <span>Browse Frequently Asked Questions (FAQs) →</span>
                </Link>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="md:col-span-7 p-5 sm:p-6 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs space-y-4"
          >
            <h2 className="font-bold text-base text-gray-900">Send a Support Message</h2>
            {submitted && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
                Thank you! Your inquiry has been noted. For urgent requests, please also email{' '}
                {SUPPORT_EMAIL}.
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                className="px-3.5 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="px-3.5 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
              />
            </div>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share your order ID, preferred size, or question..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
            />
            <button
              type="submit"
              className="px-6 py-2.5 rounded-full bg-primary hover:bg-primary-dark text-white text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              Submit Inquiry
            </button>
          </form>
        </div>
      </InfoPageShell>
    </>
  );
}

export function TrackOrderPage() {
  const [orderId, setOrderId] = useState('');
  const [checkedId, setCheckedId] = useState('');

  const handleTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (orderId.trim()) {
      setCheckedId(orderId.trim());
    }
  };

  return (
    <>
      <SeoHead
        title={`Track Your Order | ${SITE_NAME}`}
        description="Check your CraftYourSole footwear order dispatch status or view recent orders in your account profile."
        canonicalPath="/track-order"
        noindex
      />
      <InfoPageShell
        badge="Order Status"
        title="Track Your Order"
        subtitle="Check order progress or sign in to view your recent CraftYourSole orders."
        breadcrumb="Track Order"
        devBanner={{
          title: 'Live Courier GPS Tracking Under Development',
          detail:
            'Real-time courier AWB sync (Delhivery / Bluedart) is currently under development. Signed-in shoppers can inspect placed orders under My Profile → Orders.',
        }}
      >
        <div className="max-w-xl p-6 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs space-y-4">
          <form onSubmit={handleTrack} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              placeholder="Enter Order ID (e.g. CYS-1042)"
              className="flex-1 px-4 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
            />
            <button
              type="submit"
              className="px-6 py-2.5 rounded-full bg-primary hover:bg-primary-dark text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Check Status
            </button>
          </form>

          {checkedId && (
            <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200/80 text-xs text-gray-700 space-y-1.5">
              <p className="font-bold text-gray-900">Order Reference: {checkedId}</p>
              <p>
                Live courier webhook sync is currently rolling out. View your full order status in{' '}
                <Link to="/profile" className="text-primary font-bold hover:underline">
                  My Profile
                </Link>{' '}
                or email{' '}
                <a href={`mailto:${SUPPORT_EMAIL}`} className="text-primary font-bold hover:underline">
                  {SUPPORT_EMAIL}
                </a>
                .
              </p>
            </div>
          )}
        </div>
      </InfoPageShell>
    </>
  );
}

export function PrivacyPolicyPage() {
  return (
    <>
      <SeoHead
        title={`Privacy Policy | ${SITE_NAME}`}
        description="Read how CraftYourSole collects, stores, and protects customer account, shipping, and footwear order data."
        canonicalPath="/privacy-policy"
      />
      <InfoPageShell
        badge="Legal & Privacy"
        title="Privacy Policy"
        subtitle={`How ${SITE_NAME} (${SITE_URL}) handles account, address, and order information responsibly.`}
        breadcrumb="Privacy Policy"
      >
        <div className="space-y-5 text-xs sm:text-sm text-gray-600 leading-relaxed max-w-3xl">
          <section className="space-y-1.5">
            <h2 className="font-bold text-base text-gray-900">1. Information We Collect</h2>
            <p>
              When you browse {SITE_NAME}, sign in with Firebase Authentication, or place an order,
              we process only the details needed to fulfill your footwear purchase — such as your
              name, email address, phone number, delivery pin code/address, and selected shoe sizes.
            </p>
          </section>
          <section className="space-y-1.5">
            <h2 className="font-bold text-base text-gray-900">2. How We Use Information</h2>
            <p>
              We use your data strictly to process orders, provide size-exchange doorstep pickups,
              communicate delivery updates, and maintain saved wishlist or cart items in your
              browser. We do not sell personal contact data to third parties.
            </p>
          </section>
          <section className="space-y-1.5">
            <h2 className="font-bold text-base text-gray-900">3. Contact & Data Requests</h2>
            <p>
              To update or remove your account data, email{' '}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="text-primary font-semibold hover:underline">
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          </section>
        </div>
      </InfoPageShell>
    </>
  );
}

export function TermsPage() {
  return (
    <>
      <SeoHead
        title={`Terms & Conditions | ${SITE_NAME}`}
        description="Terms of service governing orders, pricing in INR, sizing exchanges, and intellectual property on CraftYourSole."
        canonicalPath="/terms"
      />
      <InfoPageShell
        badge="Legal & Terms"
        title="Terms & Conditions"
        subtitle={`Terms governing use of ${SITE_NAME} storefront, pricing, and pan-India footwear orders.`}
        breadcrumb="Terms & Conditions"
      >
        <div className="space-y-5 text-xs sm:text-sm text-gray-600 leading-relaxed max-w-3xl">
          <section className="space-y-1.5">
            <h2 className="font-bold text-base text-gray-900">1. Storefront & Pricing</h2>
            <p>
              All prices displayed on {SITE_NAME} are in Indian Rupees (INR) inclusive of
              applicable taxes unless noted otherwise at checkout. Product availability and
              artisan stock counts are updated continuously.
            </p>
          </section>
          <section className="space-y-1.5">
            <h2 className="font-bold text-base text-gray-900">2. Handcrafted Variations</h2>
            <p>
              Because our festive mojaris and burnished leather loafers are handcrafted by artisans,
              subtle variations in Zari stitch pattern or natural leather patina are inherent marks
              of authenticity rather than defects.
            </p>
          </section>
          <section className="space-y-1.5">
            <h2 className="font-bold text-base text-gray-900">3. Exchanges & Support</h2>
            <p>
              Exchanges follow our{' '}
              <Link to="/returns-exchange" className="text-primary font-semibold hover:underline">
                36-Hour Size Exchange Policy (Exchange Only; No Returns)
              </Link>
              . Questions can be sent to{' '}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="text-primary font-semibold hover:underline">
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          </section>
        </div>
      </InfoPageShell>
    </>
  );
}

function readLocalActiveFaqs(): FaqItem[] {
  try {
    const raw = localStorage.getItem('craftyoursole_faqs');
    const parsed = raw ? (JSON.parse(raw) as FaqItem[]) : [];
    return Array.isArray(parsed) ? parsed.filter((f) => f.isActive !== false) : [];
  } catch {
    return [];
  }
}

export function FaqsPage() {
  const [faqs, setFaqs] = useState<FaqItem[]>(() => (isSupabaseConfigured ? [] : readLocalActiveFaqs()));
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [openId, setOpenId] = useState<string | null>(() => {
    if (isSupabaseConfigured) return null;
    return readLocalActiveFaqs()[0]?.id ?? null;
  });

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let mounted = true;

    getFaqsFromSupabase(false)
      .then((res) => {
        if (!mounted) return;
        setFaqs(res.items);
        if (res.items[0]) setOpenId(res.items[0].id);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(faqs.map((f) => f.category).filter(Boolean)));
    return ['All', ...unique];
  }, [faqs]);

  const filteredFaqs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return faqs.filter((item) => {
      const matchCat = selectedCategory === 'All' || item.category === selectedCategory;
      const matchQuery =
        !q ||
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [faqs, selectedCategory, search]);

  const faqJsonLd = useMemo(() => {
    if (faqs.length === 0) return undefined;
    return {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: f.answer,
        },
      })),
    };
  }, [faqs]);

  return (
    <>
      <SeoHead
        title={`Frequently Asked Questions (FAQs) | ${SITE_NAME}`}
        description="Answers to common questions about CraftYourSole UK shoe sizing, pan-India shipping, Cash on Delivery, 36-hour doorstep size exchanges, and footwear care."
        canonicalPath="/faqs"
        jsonLd={faqJsonLd}
      />
      <InfoPageShell
        badge="Help Center"
        title="Frequently Asked Questions"
        subtitle="Quick answers on UK sizing, pan-India shipping, Cash on Delivery, leather care, and our 36-hour doorstep size exchange."
        breadcrumb="FAQs"
      >
        {/* Search & Category Filter */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Icon
              name="search"
              className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search questions (sizing, exchange, COD...)"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
            />
          </div>

          {categories.length > 2 && (
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-primary text-white'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Accordion List */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-16 rounded-2xl bg-gray-100 animate-pulse" />
            ))}
          </div>
        ) : filteredFaqs.length === 0 ? (
          <div className="p-8 sm:p-12 rounded-2xl md:rounded-3xl bg-gradient-to-b from-[#FBF5F1] to-white text-center space-y-3">
            <p className="text-sm font-bold text-gray-900">
              {faqs.length === 0 ? 'No FAQs published yet' : 'No matching questions found'}
            </p>
            <p className="text-xs sm:text-sm text-gray-600 max-w-md mx-auto">
              {faqs.length === 0
                ? 'Still have a question about sizing, orders, or materials? Reach out to our team directly.'
                : 'Try another search term or view all categories.'}
            </p>
            <Link
              to="/contact"
              className="inline-block px-5 py-2.5 rounded-full bg-primary hover:bg-primary-dark text-white text-xs font-bold uppercase tracking-wider transition-colors"
            >
              Contact Support
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-neutral-200/80 rounded-2xl md:rounded-3xl border border-neutral-200/80 overflow-hidden bg-white shadow-xs">
            {filteredFaqs.map((item) => {
              const isOpen = openId === item.id;
              return (
                <div key={item.id} className="transition-colors">
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                    aria-expanded={isOpen}
                    className="w-full px-5 py-4 text-left flex items-start justify-between gap-4 hover:bg-gray-50/80 transition-colors cursor-pointer"
                  >
                    <div className="space-y-1">
                      <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-primary">
                        {item.category}
                      </span>
                      <h2 className="text-sm sm:text-base font-bold text-gray-900">
                        {item.question}
                      </h2>
                    </div>
                    <span
                      className={`mt-1 shrink-0 w-7 h-7 rounded-full border border-gray-200 flex items-center justify-center text-gray-600 transition-transform ${
                        isOpen ? 'rotate-180 bg-primary text-white border-primary' : 'bg-white'
                      }`}
                    >
                      <Icon name="chevron_right" className="w-4 h-4 rotate-90" />
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 text-xs sm:text-sm text-gray-600 leading-relaxed whitespace-pre-line">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Still need help CTA */}
        <div className="p-5 sm:p-6 rounded-2xl md:rounded-3xl border border-neutral-200/80 bg-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-bold text-sm sm:text-base text-gray-900">Still have questions?</h2>
            <p className="text-xs sm:text-sm text-gray-600 mt-0.5">
              Write to{' '}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="text-primary font-semibold hover:underline">
                {SUPPORT_EMAIL}
              </a>{' '}
              or send us a message directly.
            </p>
          </div>
          <Link
            to="/contact"
            className="shrink-0 px-5 py-2.5 rounded-full bg-primary hover:bg-primary-dark text-white text-xs font-bold uppercase tracking-wider transition-colors w-fit"
          >
            Contact Us →
          </Link>
        </div>
      </InfoPageShell>
    </>
  );
}

