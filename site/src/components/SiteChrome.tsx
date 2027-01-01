'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SITE } from '@/lib/site';
import { NewsletterForm } from './NewsletterForm';
import { waysText } from '@/lib/pay-details';
import { PaymentBadges } from './PaymentBadges';
import { PayWaysProvider } from './PayWays';
import { getCustomerSession, loadCustomerName } from '@/lib/auth';
import { VISA_MENU } from '@/lib/destinations';
import { LatestNews } from './LatestNews';
import { trackEvent } from '@/lib/supabase';
import {
  FacebookBadge,
  InstagramBadge,
  LinkedInBadge,
  TikTokBadge,
  XBadge,
  YouTubeBadge,
  MoonIcon,
  NavIcon,
  SunIcon,
  WhatsAppBadge,
  WhatsAppFloatIcon,
  BarIcon,
} from './Icons';

const INTERACTIVE_PREFIXES = ['/book', '/request', '/track', '/refund', '/notice', '/ticket', '/newsletter', '/account', '/admin'];

function setGoogleTranslateCookie(value: string, expires = '') {
  if (typeof window === 'undefined') return;
  const host = window.location.hostname.replace(/^www\./, '');
  for (const domain of ['', `; domain=.${host}`]) {
    document.cookie = `googtrans=${value}; path=/${domain}${expires}`;
  }
}

function ThemeToggle() {
  const [mounted, setMounted] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const device = window.matchMedia('(prefers-color-scheme: dark)');
    const root = document.documentElement;
    const checkDark = () =>
      root.dataset.theme ? root.dataset.theme === 'dark' : false;

    const sync = () => setDark(checkDark());
    sync();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- theme is stored in the browser, so it is read after hydration
    setMounted(true);

    const onStorage = (e: StorageEvent) => {
      if (e.key !== 'tt-theme') return;
      // The site opens in light mode unless the visitor chose dark.
      root.dataset.theme = e.newValue === 'dark' ? 'dark' : 'light';
      sync();
    };

    device.addEventListener('change', sync);
    window.addEventListener('storage', onStorage);
    return () => {
      device.removeEventListener('change', sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggle = () => {
    const root = document.documentElement;
    const nextDark = !dark;
    root.dataset.theme = nextDark ? 'dark' : 'light';
    try {
      localStorage.setItem('tt-theme', root.dataset.theme);
    } catch {
      // private browsing
    }
    setDark(nextDark);
  };

  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <button
      type="button"
      className="theme-btn"
      data-theme-toggle=""
      // Its place is kept from the start, so the header does not move when it appears.
      style={mounted ? undefined : { visibility: 'hidden' }}
      title={label}
      aria-label={label}
      onClick={toggle}
    >
      {dark ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}

// Google's translation rewrites the page, which breaks forms, so those pages stay in English.
// The button still shows there when Urdu is on, so nobody is stuck without a way back.
function LangToggle({ canTranslate }: { canTranslate: boolean }) {
  const [mounted, setMounted] = useState(false);
  const [urdu, setUrdu] = useState(false);

  useEffect(() => {
    let isUrdu = false;
    try {
      isUrdu = localStorage.getItem('tt-lang') === 'ur';
    } catch {
      // private browsing
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- language preference is stored in the browser, so it is read after hydration
    setUrdu(isUrdu);
    setMounted(true);

    if (isUrdu && !canTranslate) return;
    if (isUrdu) {
      setGoogleTranslateCookie('/en/ur');
      document.documentElement.dir = 'rtl';
      if (!document.getElementById('tt-urdu-font')) {
        const font = document.createElement('link');
        font.id = 'tt-urdu-font';
        font.rel = 'stylesheet';
        font.href =
          'https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;500;600;700&display=swap';
        document.head.append(font);
      }
      if (!document.getElementById('translator')) {
        const holder = document.createElement('div');
        holder.id = 'translator';
        holder.hidden = true;
        document.body.append(holder);
        const w = window as unknown as {
          ttTranslate?: () => void;
          google?: {
            translate?: {
              TranslateElement?: new (
                opts: Record<string, unknown>,
                elId: string,
              ) => unknown;
            };
          };
        };
        w.ttTranslate = () => {
          const TE = w.google?.translate?.TranslateElement;
          if (TE) {
            new TE({ pageLanguage: 'en', includedLanguages: 'ur', autoDisplay: false }, 'translator');
            document.documentElement.lang = 'ur';
          }
        };
        const script = document.createElement('script');
        script.src = 'https://translate.google.com/translate_a/element.js?cb=ttTranslate';
        script.onerror = () => {
          document.documentElement.dir = 'ltr';
        };
        document.head.append(script);
      }
    } else if (document.cookie.includes('googtrans=')) {
      setGoogleTranslateCookie('', '; expires=Thu, 01 Jan 1970 00:00:00 GMT');
    }
  }, [canTranslate]);

  const toggle = () => {
    try {
      localStorage.setItem('tt-lang', urdu ? 'en' : 'ur');
    } catch {
      return;
    }
    if (urdu) {
      setGoogleTranslateCookie('', '; expires=Thu, 01 Jan 1970 00:00:00 GMT');
    }
    window.location.reload();
  };

  return (
    <button
      type="button"
      className="theme-btn lang-btn notranslate"
      translate="no"
      data-lang-toggle=""
      lang={urdu ? 'en' : 'ur'}
      aria-label={urdu ? 'English: show the page in English' : 'اردو: read this page in Urdu'}
      hidden={!canTranslate && !urdu}
      style={mounted ? undefined : { visibility: 'hidden' }}
      title={urdu ? 'Show the page in English' : 'Read this page in Urdu (translated by Google)'}
      onClick={toggle}
    >
      <span>{urdu ? 'English' : 'اردو'}</span>
    </button>
  );
}

const MAIN_LINKS: Array<{
  href: string;
  label: string;
  icon: 'flights' | 'umrah' | 'visas' | 'tours' | 'packages';
}> = [
  { href: '/book/', label: 'Flights', icon: 'flights' },
  { href: '/umrah-packages/', label: 'Umrah & Hajj', icon: 'umrah' },
  { href: '/visa-services/', label: 'Visas', icon: 'visas' },
  { href: '/tours/', label: 'Tours', icon: 'tours' },
  { href: '/packages/', label: 'Packages', icon: 'packages' },
];

// The country list opens under "Visas" on wide screens, by mouse or keyboard. Phones go to the visa page.
function VisaMenu({ children }: { children: React.ReactNode }) {
  return (
    <div className="visa-menu">
      {children}
      <div className="visa-list">
        <b>Popular visas</b>
        <ul>
          {VISA_MENU.map(([country, href]) => (
            <li key={country}>
              {/* Letting go of the link closes the list after a choice. */}
              <Link href={href} onClick={(e) => e.currentTarget.blur()}>
                {country}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const MORE_LINKS = [
  { href: '/build-your-package/', label: 'Build your package' },
  { href: '/hotels/', label: 'Hotels' },
  { href: '/transport/', label: 'Transport' },
  { href: '/track/', label: 'Track booking' },
  { href: '/insurance/', label: 'Travel insurance' },
  { href: '/corporate-travel/', label: 'Corporate & MICE' },
  { href: '/contact/', label: 'Contact' },
] as const;

// Extra links for the tablet header row, where there is room for them.
const TABLET_LINKS = [
  { href: '/hotels/', label: 'Hotels' },
  { href: '/transport/', label: 'Transport' },
  { href: '/track/', label: 'Track booking' },
  { href: '/insurance/', label: 'Insurance' },
  { href: '/contact/', label: 'Contact' },
] as const;

const FOOTER_EXPLORE = [
  ['/book/', 'Flights'],
  ['/air-tickets/', 'Air tickets'],
  ['/umrah-packages/', 'Umrah & Hajj'],
  ['/visa-services/', 'Visas'],
  ['/tours/', 'Tours'],
  ['/packages/', 'All packages'],
] as const;

export function SiteChrome({ payWays, children }: { payWays: string[]; children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const normalizedPath = pathname.endsWith('/') ? pathname : `${pathname}/`;
  const isStaff = normalizedPath.startsWith('/admin/');
  const isAbout = normalizedPath === '/about/';
  const showLangToggle = !INTERACTIVE_PREFIXES.some((p) => normalizedPath.startsWith(p));

  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [firstName, setFirstName] = useState('');

  const headRef = useRef<HTMLElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const moreRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- close the mobile menu when the route changes
    setMenuOpen(false);
  }, [normalizedPath]);

  // With the phone menu open, the page behind it stays still and the keyboard starts in the menu.
  useEffect(() => {
    if (!menuOpen || !window.matchMedia('(max-width:1199px)').matches) return;
    document.body.style.overflow = 'hidden';
    headRef.current?.querySelector<HTMLElement>('.nav a')?.focus();
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const syncAuth = () => {
      const session = getCustomerSession();
      setSignedIn(Boolean(session));
      setFirstName(session?.name || '');
      // Signed in before the greeting existed: look the name up once.
      if (session && !session.name) void loadCustomerName().catch(() => {});
    };
    syncAuth();
    window.addEventListener('storage', syncAuth);
    window.addEventListener('tt-auth', syncAuth);
    return () => {
      window.removeEventListener('storage', syncAuth);
      window.removeEventListener('tt-auth', syncAuth);
    };
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest('a[href]') as HTMLAnchorElement | null;
      if (!link) return;
      if (link.href.startsWith('https://wa.me/')) trackEvent('whatsapp_click');
      else if (link.protocol === 'tel:') trackEvent('phone_click');
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  useEffect(() => {
    if (isStaff) return;
    // On narrow screens the "More" links are always listed; on wide ones it is a dropdown.
    // This must not depend on moreOpen, or opening the dropdown would re-run it and close it.
    const narrow = window.matchMedia('(max-width:1199px)');
    const syncMore = () => setMoreOpen(narrow.matches);
    syncMore();
    narrow.addEventListener('change', syncMore);
    return () => narrow.removeEventListener('change', syncMore);
  }, [isStaff]);

  useEffect(() => {
    if (isStaff) return;
    const narrow = window.matchMedia('(max-width:1199px)');

    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (headRef.current && (!headRef.current.contains(target) || target?.closest('.nav a'))) {
        setMenuOpen(false);
      }
      if (!narrow.matches && moreRef.current && !moreRef.current.contains(target)) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (menuOpen) {
        setMenuOpen(false);
        menuBtnRef.current?.focus();
      } else if (!narrow.matches && moreOpen) {
        setMoreOpen(false);
        moreRef.current?.querySelector('summary')?.focus();
      }
    };

    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isStaff, menuOpen, moreOpen]);

  const inMore = MORE_LINKS.some((item) => item.href === normalizedPath);

  const handleStaffLogoClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (document.querySelector('.portal-bar')) {
      e.preventDefault();
      window.scrollTo({ top: 0 });
      window.dispatchEvent(new Event('tt-staff-home'));
    }
  };

  return (
    <div className={isStaff ? 'staff' : undefined}>
      <a className="skip" href="#main">
        Skip to content
      </a>

      <header
        ref={headRef}
        className={`head${!isStaff ? ' has-menu' : ''}${scrolled ? ' scrolled' : ''}${menuOpen ? ' open' : ''}`}
      >
        <div className="wrap head-in">
          <Link
            className="logo"
            href={isStaff ? '/admin/' : '/'}
            onClick={
              isStaff
                ? handleStaffLogoClick
                : (e) => {
                    // Already on the home page: a normal link would do nothing, so load it fresh.
                    if (pathname !== '/' || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    window.scrollTo(0, 0);
                    window.location.reload();
                  }
            }
          >
            <img
              className="logo-light"
              src="/img/logo.webp?v=6"
              width={175}
              height={72}
              alt={isStaff ? 'Staff portal home' : 'TripnTravel.pk home'}
            />
            <img
              className="logo-dark"
              src="/img/logo-dark.webp?v=6"
              loading="lazy"
              width={175}
              height={72}
              alt={isStaff ? 'Staff portal home' : 'TripnTravel.pk home'}
            />
          </Link>

          {isStaff ? (
            <>
              <ThemeToggle />
              <Link className="btn ghost view-site" href="/" target="_blank" rel="noopener">
                View website
              </Link>
            </>
          ) : (
            <>
              <nav className="nav" id="menu" aria-label="Main">
                <Link
                  href="/"
                  className="main-link narrow-only"
                  aria-current={normalizedPath === '/' ? 'page' : undefined}
                >
                  <NavIcon name="home" />
                  Home
                </Link>
                {signedIn && firstName ? (
                  <Link href="/account/" rel="nofollow" className="main-link narrow-only hi-row">
                    <NavIcon name="account" />
                    Hi, {firstName}
                  </Link>
                ) : null}
                <Link href="/admin/" rel="nofollow" className="main-link narrow-only">
                  <NavIcon name="account" />
                  Staff portal
                </Link>
                {MAIN_LINKS.map((item) => {
                  const link = (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="main-link"
                      aria-current={normalizedPath === item.href ? 'page' : undefined}
                    >
                      <NavIcon name={item.icon} />
                      {item.label}
                    </Link>
                  );
                  return item.icon === 'visas' ? <VisaMenu key={item.href}>{link}</VisaMenu> : link;
                })}
                {TABLET_LINKS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`main-link tablet-only${item.href === '/contact/' || item.href === '/insurance/' ? ' wide-tablet' : ''}`}
                    aria-current={normalizedPath === item.href ? 'page' : undefined}
                  >
                    {item.label}
                  </Link>
                ))}
                <details
                  ref={moreRef}
                  className="more-menu"
                  open={moreOpen}
                  onToggle={(e) => setMoreOpen(e.currentTarget.open)}
                >
                  <summary className={inMore ? 'here' : undefined}>
                    More <NavIcon name="chevron" />
                  </summary>
                  <div>
                    {MORE_LINKS.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={normalizedPath === item.href ? 'page' : undefined}
                      >
                        {item.label}
                      </Link>
                    ))}
                    <Link href="/account/?register" rel="nofollow" className="narrow-only">
                      Register
                    </Link>
                  </div>
                </details>
                <Link className="btn narrow-only menu-book" href="/packages/">
                  Book now
                </Link>
              </nav>

              <div className="cta">
                <LangToggle canTranslate={showLangToggle} />
                <ThemeToggle />
                <Link className="account-link staff-link" href="/admin/" rel="nofollow">
                  Staff portal
                </Link>
                {/* Phones show only the icon, so the link carries its name itself. */}
                <Link
                  className="account-link"
                  href="/account/"
                  rel="nofollow"
                  aria-label={signedIn ? (firstName ? `Hi, ${firstName}: my account` : 'My account') : 'Sign in'}
                >
                  <NavIcon name="account" />
                  <span data-account="">{signedIn ? (firstName ? `Hi, ${firstName}` : 'My account') : 'Sign in'}</span>
                </Link>
                <Link
                  className="btn ghost register-btn"
                  href="/account/?register"
                  rel="nofollow"
                  data-register=""
                  hidden={signedIn}
                >
                  Register
                </Link>
                <Link className="btn wa-btn" href="/packages/">
                  Book now
                </Link>
                <button
                  ref={menuBtnRef}
                  type="button"
                  className="theme-btn menu-btn"
                  data-menu-toggle=""
                  aria-controls="menu"
                  aria-expanded={menuOpen}
                  aria-label="Menu"
                  onClick={() => setMenuOpen((o) => !o)}
                >
                  <NavIcon name="menu" />
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      <main id="main">
        <PayWaysProvider value={payWays}>{children}</PayWaysProvider>
      </main>

      {!isStaff && (
        <>
          <footer className="foot">
            <div className="wrap foot-in">
              <div className="foot-brand">
                <img
                  className="foot-logo"
                  src="/img/logo-dark.webp?v=6"
                  width={175}
                  height={72}
                  alt="TripnTravel.pk"
                  loading="lazy"
                />
                {!isAbout && (
                  <p>
                    A travel agency in PECHS, Karachi, for Umrah, Hajj, flights, hotels, visas and
                    tours. You pay after we confirm, track your booking online and get updates by email.
                  </p>
                )}
                <p className="social">
                  <a href={SITE.facebook} rel="noopener" aria-label="Facebook" title="Facebook">
                    <FacebookBadge />
                  </a>
                  <a href={SITE.instagram} rel="noopener" aria-label="Instagram" title="Instagram">
                    <InstagramBadge />
                  </a>
                  <a href={SITE.tiktok} rel="noopener" aria-label="TikTok" title="TikTok">
                    <TikTokBadge />
                  </a>
                  <a href={SITE.youtube} rel="noopener" aria-label="YouTube" title="YouTube">
                    <YouTubeBadge />
                  </a>
                  <a href={SITE.x} rel="noopener" aria-label="X" title="X">
                    <XBadge />
                  </a>
                  <a href={SITE.linkedin} rel="noopener" aria-label="LinkedIn" title="LinkedIn">
                    <LinkedInBadge />
                  </a>
                  <a
                    href={SITE.wa('Salam TripnTravel.')}
                    rel="noopener"
                    aria-label="WhatsApp"
                    title="WhatsApp"
                  >
                    <WhatsAppBadge />
                  </a>
                </p>
              </div>

              <div>
                <b>Explore</b>
                {FOOTER_EXPLORE.map(([href, label]) => (
                  <Link key={href} href={href}>
                    {label}
                  </Link>
                ))}
              </div>

              <div>
                <b>Support</b>
                <Link href="/track/">Track booking</Link>
                <Link href="/refund/" rel="nofollow">Request a refund</Link>
                <Link href="/account/">My account</Link>
                <Link href="/#faq">Help</Link>
                <Link href="/contact/">Contact</Link>
              </div>

              <div>
                <b>Company</b>
                <Link href="/about/">About</Link>
                <Link href="/corporate-travel/">Company travel</Link>
                <Link href="/build-your-package/">Build your package</Link>
                <Link href="/featured/">Featured</Link>
                <Link href="/guides/">Travel guides</Link>
                <Link href="/news/">Travel news</Link>
              </div>

              <div>
                <b>Talk to us</b>
                <a href={`tel:+${SITE.callDigits}`}>{SITE.callPhone}</a>
                <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
                <span>{SITE.address}</span>
                <span>Mon–Sat 10am–9pm · Sun closed</span>
              </div>
            </div>

            {/* Newsletter and How you pay sit side by side on laptops, stacked on smaller screens. */}
            <div className="wrap foot-boxes">
              <NewsletterForm />
              <div className="foot-pay">
                <div>
                  <b>How you pay</b>
                  <span>
                    By {waysText(payWays)}.{' '}
                    You pay only after you have seen the price.
                  </span>
                  <PaymentBadges ways={payWays} />
                </div>
                <Link className="btn" href="/request/">
                  Get a quote
                </Link>
              </div>
            </div>

            <div className="wrap foot-end">
              <p className="foot-note">
                <span>© TripnTravel.pk · Since 2024</span>
                <span>Visa decisions rest with the embassy or authority.</span>
              </p>
              <nav className="foot-legal" aria-label="Legal">
                <Link href="/privacy/">Privacy</Link>
                <Link href="/terms/">Terms</Link>
                <Link href="/refund-policy/">Refund policy</Link>
                <Link href="/admin/" rel="nofollow">Staff portal</Link>
                <a href="#main">Back to top ↑</a>
              </nav>
            </div>
          </footer>

          <a
            className="wa-float"
            href={SITE.wa('Salam TripnTravel. I would like a price.')}
            target="_blank"
            rel="noopener"
            aria-label="Chat on WhatsApp"
            title="Chat on WhatsApp"
          >
            <WhatsAppFloatIcon />
          </a>

          {/* Not over a package or a booking form, where it gets in the way of deciding and paying. */}
          {showLangToggle && !/^\/(news|book|request|account|packages\/[^/]+)\//.test(normalizedPath) ? <LatestNews /> : null}

          {/* On phones the three things most visitors want stay in reach at the bottom of the screen. */}
          <nav className="mobile-bar" aria-label="Quick contact">
            <a href={`tel:+${SITE.callDigits}`}>
              <BarIcon name="call" />
              Call
            </a>
            <a href={SITE.wa('Salam TripnTravel. I would like a price.')} target="_blank" rel="noopener">
              <BarIcon name="whatsapp" />
              WhatsApp
            </a>
            <Link href="/request/" className="main">
              Get a quote
              <BarIcon name="quote" />
            </Link>
          </nav>
        </>
      )}
    </div>
  );
}
