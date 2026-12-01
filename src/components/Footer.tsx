import { useState } from 'react';
import { Link } from 'react-router-dom';
import craftYourSoleLogo from '../assets/craftyoursole_logo.svg';
import { useFooter } from '../context/FooterContext';
import { Icon, type IconName } from './ui/Icon';
import type { FooterLink, FooterSocialLinks } from '../types/footer';

/** Perk icons the admin can type by name; anything else is shown as-is (e.g. an emoji). */
const PERK_ICONS = new Set<IconName>(['truck', 'refresh', 'card', 'shield', 'package', 'map_pin', 'check', 'tag']);

/** A social URL with no handle (e.g. "https://instagram.com") is a placeholder — don't show it. */
function isRealProfileUrl(url: string) {
  try {
    const { pathname } = new URL(url);
    return pathname.replace(/\//g, '').length > 0;
  } catch {
    return false;
  }
}

const SOCIAL_ICONS: Record<keyof FooterSocialLinks, { label: string; path: string }> = {
  instagram: {
    label: 'Instagram',
    path: 'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z',
  },
  facebook: {
    label: 'Facebook',
    path: 'M9 8H6v4h3v12h5V12h3.642L18 8h-4V6.333C14 5.374 14.5 5 15.6 5H18V0h-3.808C10.597 0 9 1.583 9 4.615V8z',
  },
  x: {
    label: 'X',
    path: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
  },
  youtube: {
    label: 'YouTube',
    path: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
  },
};

function FooterNavLink({ link, className }: { link: FooterLink; className: string }) {
  const external = /^https?:\/\//.test(link.path);
  if (external || link.path.endsWith('.xml')) {
    return (
      <a
        href={link.path}
        className={className}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        {link.label}
      </a>
    );
  }
  return (
    <Link to={link.path} className={className}>
      {link.label}
    </Link>
  );
}

/** Collapsible on phones (keeps the footer short), always open from md up. */
function LinkGroup({ id, heading, links }: { id: string; heading: string; links: FooterLink[] }) {
  const [open, setOpen] = useState(false);
  if (links.length === 0) return null;
  return (
    <nav aria-labelledby={`${id}-heading`} className="border-b border-white/10 md:border-0">
      <h2 id={`${id}-heading`} className="text-sm font-semibold text-white">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={`${id}-list`}
          className="flex w-full cursor-pointer items-center justify-between py-4 text-left md:pointer-events-none md:cursor-default md:py-0"
        >
          {heading}
          <Icon
            name="chevron_right"
            className={`h-4 w-4 text-white/50 transition-transform md:hidden ${open ? 'rotate-90' : ''}`}
          />
        </button>
      </h2>
      <ul id={`${id}-list`} className={`space-y-3 pb-5 md:mt-4 md:block md:pb-0 ${open ? 'block' : 'hidden'}`}>
        {links.map((link) => (
          <li key={`${link.label}-${link.path}`}>
            <FooterNavLink link={link} className="text-sm text-white/60 transition-colors hover:text-white" />
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Footer() {
  const { footerContent: c } = useFooter();

  const socials = (Object.keys(SOCIAL_ICONS) as (keyof FooterSocialLinks)[]).filter((key) =>
    isRealProfileUrl(c.socialLinks[key] || '')
  );

  return (
    <footer className="mb-16 mt-16 bg-gray-950 text-white/70 selection:bg-primary selection:text-white md:mb-0">
      {/* ---------- Reassurance strip ---------- */}
      {c.perks.length > 0 && (
        <div className="border-b border-white/10">
          <ul className="mx-auto grid max-w-7xl gap-4 px-4 py-6 sm:grid-cols-3 sm:px-6 lg:px-8">
            {c.perks.map((perk) => (
              <li key={perk.text} className="flex items-center gap-3 text-sm text-white/80">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/5 text-white">
                  {PERK_ICONS.has(perk.icon as IconName) ? (
                    <Icon name={perk.icon as IconName} className="h-4 w-4" />
                  ) : perk.icon === 'dot' || perk.icon === 'emerald-dot' ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  ) : (
                    <span aria-hidden="true">{perk.icon}</span>
                  )}
                </span>
                {perk.text}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ---------- Main ---------- */}
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr] md:gap-8 md:py-14 lg:px-8">
        {/* Brand */}
        <div className="max-w-xs">
          <Link to="/" aria-label="CraftYourSole home" className="inline-block">
            <img src={craftYourSoleLogo} alt="CraftYourSole" className="h-7 w-auto brightness-0 invert" />
          </Link>
          {c.brandDescription && (
            <p className="mt-4 text-sm leading-relaxed text-white/60">{c.brandDescription}</p>
          )}
          {socials.length > 0 && (
            <div className="mt-6 flex items-center gap-2">
              {socials.map((key) => (
                <a
                  key={key}
                  href={c.socialLinks[key]}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`CraftYourSole on ${SOCIAL_ICONS[key].label}`}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-white/70 transition-colors hover:bg-white hover:text-gray-950"
                >
                  <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d={SOCIAL_ICONS[key].path} />
                  </svg>
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Link groups — collapsible on mobile */}
        <div className="-mt-4 md:col-span-2 md:mt-0 md:grid md:grid-cols-2 md:gap-8">
          <LinkGroup id="footer-shop" heading={c.collectionsHeading} links={c.collectionsLinks} />
          <LinkGroup id="footer-help" heading={c.supportHeading} links={c.supportLinks} />
        </div>

        {/* Contact */}
        {(c.supportEmail || c.supportHours) && (
          <div>
            <h2 className="text-sm font-semibold text-white">Need help?</h2>
            {c.supportEmail && (
              <a
                href={`mailto:${c.supportEmail}`}
                className="mt-4 flex items-center gap-2 text-sm text-white transition-colors hover:text-primary"
              >
                {c.supportEmail}
              </a>
            )}
            {c.supportHours && <p className="mt-1.5 text-sm text-white/50">{c.supportHours}</p>}
          </div>
        )}
      </div>

      {/* ---------- Bottom bar ---------- */}
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 text-xs text-white/50 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <p>
            © {new Date().getFullYear()} CraftYourSole.{c.copyrightText ? ` ${c.copyrightText}` : ''}
          </p>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            {c.paymentBadges.length > 0 && (
              <ul className="flex flex-wrap items-center gap-1.5" aria-label="Payment options">
                {c.paymentBadges.map((badge) => (
                  <li key={badge} className="rounded border border-white/15 px-2 py-0.5 text-[11px] font-medium text-white/70">
                    {badge}
                  </li>
                ))}
              </ul>
            )}
            {c.legalLinks.length > 0 && (
              <nav aria-label="Legal" className="flex items-center gap-5">
                {c.legalLinks.map((link) => (
                  <FooterNavLink
                    key={`${link.label}-${link.path}`}
                    link={link}
                    className="transition-colors hover:text-white"
                  />
                ))}
              </nav>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
