// Builds the static website into ./dist. Run: npm run build
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { SITE, PAGES, NOT_FOUND, BOOK, PORTAL, TRACK, ACCOUNT, REQUEST, packageSection } from './src/content.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const assets = path.join(root, '..', 'assets');
const dist = path.join(root, 'dist');
const img = path.join(dist, 'img');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const NAV = [
  ['/book/', 'Book flights'],
  ['/air-tickets/', 'Air tickets'],
  ['/umrah-packages/', 'Umrah'],
  ['/visa-services/', 'Visas'],
  ['/tours/', 'Tours'],
  ['/packages/', 'All packages'],
  ['/corporate-travel/', 'Company travel'],
  ['/about/', 'About'],
  ['/contact/', 'Contact'],
];

// What each page script imports, so the browser can fetch them together.
const MODULES = {
  'book.js': ['trip.js', 'supabase.js', 'config.js', 'auth.js'],
  'account.js': ['supabase.js', 'config.js', 'auth.js', 'my-booking.js', 'files.js', 'avatar.js'],
  'portal.js': ['supabase.js', 'config.js', 'avatar.js', 'package-picture.js', 'staff-booking.js', 'files.js', 'portal-chat.js'],
  'track.js': ['supabase.js', 'config.js'],
  'request.js': ['supabase.js', 'config.js', 'auth.js'],
};

// Service pages: [name for search engines, link text, related pages].
const SERVICES = {
  '/air-tickets/': ['Air ticket booking', 'Air tickets from Karachi', ['/umrah-packages/', '/visa-services/', '/corporate-travel/']],
  '/umrah-packages/': ['Umrah and Hajj packages', 'Umrah packages from Karachi', ['/air-tickets/', '/visa-services/', '/tours/']],
  '/visa-services/': ['Visa assistance', 'Visa services in Karachi', ['/air-tickets/', '/tours/', '/umrah-packages/']],
  '/tours/': ['Tour planning', 'Tour planning from Karachi', ['/visa-services/', '/air-tickets/', '/corporate-travel/']],
  '/corporate-travel/': ['Corporate travel management', 'Corporate travel in Karachi', ['/air-tickets/', '/visa-services/', '/tours/']],
};

const related = (path) => (SERVICES[path]
  ? `<section class="sec"><div class="wrap"><h2>Related services</h2><p class="row">${[...SERVICES[path][2].map((p) => [p, SERVICES[p][1]]), ['/book/', 'Book a flight online']]
    .map(([href, text]) => `<a class="btn ghost" href="${href}">${text}</a>`).join('')}</p></div></section>`
  : '');

const agency = {
  '@type': 'TravelAgency',
  '@id': SITE.url + '/#agency',
  name: SITE.name,
  url: SITE.url + '/',
  logo: SITE.url + '/img/logo.webp',
  image: SITE.url + '/img/og-image.jpg',
  telephone: '+' + SITE.phoneDigits,
  description: 'Travel agency in PECHS, Karachi for air tickets, Umrah and Hajj, visas, hotels, tours and company travel.',
  areaServed: [{ '@type': 'City', name: 'Karachi' }, { '@type': 'Country', name: 'Pakistan' }],
  hasMap: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(SITE.address),
  email: SITE.email,
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Plot No. 68E, Block 2, PECHS, Kashmir Road',
    addressLocality: 'Karachi',
    addressCountry: 'PK',
  },
  openingHoursSpecification: {
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    opens: '10:00',
    closes: '21:00',
  },
  knowsLanguage: ['en', 'ur'],
  sameAs: [SITE.facebook, SITE.instagram],
};

// Package pages also list their packages and starting prices for search engines.
const PACKAGE_PAGES = { '/umrah-packages/': 'umrah', '/tours/': 'tour', '/visa-services/': 'visa', '/packages/': 'all' };

function packageList(page) {
  const type = PACKAGE_PAGES[page.path];
  if (!type) return null;
  const today = new Date().toLocaleDateString('en-CA');
  const open = packages.filter((p) => (type === 'all' || p.type === type) && (!p.departures?.length || p.departures.some((d) => d >= today)));
  if (!open.length) return null;
  return {
    '@type': 'ItemList',
    name: page.title,
    numberOfItems: open.length,
    itemListElement: open.map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'Product',
        name: p.title,
        description: [p.location, p.duration, ...(p.includes || [])].filter(Boolean).join('. ') || p.title,
        ...(p.image_url ? { image: p.image_url.startsWith('/') ? SITE.url + p.image_url : p.image_url } : {}),
        url: `${SITE.url}${page.path}#p-${p.id}`,
        brand: { '@id': agency['@id'] },
        // Listed prices are starting prices, so they are given as the lowest price.
        offers: { '@type': 'AggregateOffer', priceCurrency: 'PKR', lowPrice: Number(p.price), offerCount: 1, seller: { '@id': agency['@id'] } },
      },
    })),
  };
}

function jsonLd(page) {
  const graph = [agency];
  const list = packageList(page);
  if (list) graph.push(list);
  if (page.path === '/') graph.push({ '@type': 'WebSite', '@id': SITE.url + '/#website', url: SITE.url + '/', name: SITE.name, publisher: { '@id': agency['@id'] } });
  if (SERVICES[page.path]) {
    graph.push({ '@type': 'Service', name: SERVICES[page.path][0], url: SITE.url + page.path, description: page.description, provider: { '@id': agency['@id'] }, areaServed: agency.areaServed });
  }
  if (page.path && page.path !== '/') {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: SITE.url + '/' },
        { '@type': 'ListItem', position: 2, name: page.crumb, item: SITE.url + page.path },
      ],
    });
  }
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

// Shown by app.js, which also sets its icon and label.
const THEME_BUTTON = '<button type="button" class="theme-btn" data-theme-toggle hidden></button>';

// Not on pages with personal details (they have their own script), because Urdu is translated by Google.
const LANG_BUTTON = '<button type="button" class="theme-btn lang-btn notranslate" translate="no" data-lang-toggle hidden><span></span></button>';

const icon = (shape) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>`;
// The three social buttons share one style: a round brand-colour badge with a white mark.
const badge = (fill, mark, defs = '') => `<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">${defs}<circle cx="12" cy="12" r="12" fill="${fill}"/><g fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${mark}</g></svg>`;
const FACEBOOK_ICON = badge('#1877F2', '<path fill="#fff" stroke="none" d="M13.4 23.9v-8.3h2.8l.5-3.5h-3.3V9.9c0-1 .5-1.9 2-1.9h1.5V5s-1.4-.2-2.7-.2c-2.7 0-4.5 1.700-4.500 4.700v2.600H6.700v3.500h3v8.300c1.200.2 2.500.2 3.700 0z"/>');
const INSTAGRAM_ICON = badge('url(#tt-insta)', '<rect x="5.8" y="5.8" width="12.4" height="12.4" rx="3.8"/><circle cx="12" cy="12" r="3"/><path d="M15.7 8.3h.01"/>',
  '<defs><linearGradient id="tt-insta" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FEDA75"/><stop offset=".3" stop-color="#FA7E1E"/><stop offset=".55" stop-color="#D62976"/><stop offset=".8" stop-color="#962FBF"/><stop offset="1" stop-color="#4F5BD5"/></linearGradient></defs>');
const WHATSAPP_MARK = '<path d="M5.4 18.600l1-3.400a7.200 7.200 0 1 1 2.600 2.500z"/><path fill="#fff" stroke="none" d="M9.300 8.400c.3-.3.900-.3 1.100.1l.8 1.800c.1.3-.4.8-.6 1.100.7 1.400 1.800 2.400 3.200 3.100.3-.3.7-.9 1-.9l1.8.9c.2.2.1 1-.3 1.4-.5.6-1.400.9-2.300.7-2.700-.7-5-3-5.600-5.200-.2-1.200.3-2.300.9-3z"/>';
const WHATSAPP_BADGE = badge('#25D366', WHATSAPP_MARK);
// Same mark as the footer badge, for the floating button (its circle comes from CSS).
const WHATSAPP_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${WHATSAPP_MARK}</svg>`;

function footer(page) {
  const links = (items) => items.map(([h, l]) => `<a href="${h}">${l}</a>`).join('');
  return `<footer class="foot">
<div class="wrap foot-in">
<div class="foot-brand"><img class="foot-logo" src="/img/logo.webp" width="139" height="44" alt="TripnTravel.pk" loading="lazy">${page.path === '/about/' ? '' : '<p>A travel agency in PECHS, Karachi, open since 2024. Flights, hotels, Umrah, visas and tours, booked in English or Urdu.</p>'}
<p class="social"><a href="${SITE.facebook}" rel="noopener" aria-label="Facebook" title="Facebook">${FACEBOOK_ICON}</a><a href="${SITE.instagram}" rel="noopener" aria-label="Instagram" title="Instagram">${INSTAGRAM_ICON}</a><a href="${SITE.wa('Salam TripnTravel.')}" rel="noopener" aria-label="WhatsApp" title="WhatsApp">${WHATSAPP_BADGE}</a></p></div>
<div><b>Explore</b>${links(NAV.slice(0, 7))}</div>
<div><b>Support</b>${links([['/track/', 'Track request'], ['/account/', 'My account'], ['/#faq', 'Help'], ['/contact/', 'Contact']])}</div>
<div><b>Company</b>${links([['/about/', 'About'], ['/corporate-travel/', 'Corporate travel']])}</div>
${`<div><b>Talk to us</b><a href="tel:+${SITE.phoneDigits}">${SITE.phone}</a><a href="mailto:${SITE.email}">${SITE.email}</a><span>${esc(SITE.address)}</span><span>Mon–Sat 10am–9pm · Sun closed</span></div>`}
</div>
<div class="wrap"><div class="foot-pay"><div><b>How you pay</b><span>By online bank transfer, only after you approve the price. Upload your receipt in My account.</span></div><a class="btn" href="/request/">Book now</a></div></div>
<div class="wrap foot-end"><span>© TripnTravel.pk · Since 2024</span><span>Visa decisions rest with the embassy or authority.</span><a href="#main">Back to top ↑</a></div>
</footer>
<a class="wa-float" href="${SITE.wa('Salam TripnTravel. I would like a price.')}" aria-label="Chat on WhatsApp" title="Chat on WhatsApp">${WHATSAPP_ICON}</a>`;
}

// Four main links with icons; the rest sit under "More".
const MAIN = [
  // Flights: airplane. Umrah: mosque. Visas: passport. Tours: suitcase.
  ['/book/', 'Flights', '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>'],
  ['/umrah-packages/', 'Umrah', '<path d="M2 21h20M4 21V9M20 21V9M4 6v.01M20 6v.01M7 21v-6c0-3 3-4 5-6 2 2 5 3 5 6v6M12 9V5M10.5 21v-3a1.5 1.5 0 0 1 3 0v3"/>'],
  ['/visa-services/', 'Visas', '<rect x="4" y="2" width="16" height="20" rx="2"/><circle cx="12" cy="10" r="4"/><path d="M8 10h8M12 6c2 2 2 6 0 8M12 6c-2 2-2 6 0 8M9 18h6"/>'],
  ['/tours/', 'Tours', '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M8 7v13M16 7v13"/>'],
];

function menu(page) {
  const link = ([href, label], cls = '', picture = '') => `<a href="${href}"${cls ? ` class="${cls}"` : ''}${href === page.path ? ' aria-current="page"' : ''}>${picture}${label}</a>`;
  const rest = [['/packages/', 'All packages'], ['/contact/', 'Contact']];
  const inRest = rest.some(([href]) => href === page.path);
  return `<nav class="nav" id="menu" aria-label="Main">${link(['/', 'Home'], 'main-link narrow-only', icon('<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>'))}${MAIN.map(([href, label, shape]) => link([href, label], 'main-link', icon(shape))).join('')}
<details class="more-menu"><summary${inRest ? ' class="here"' : ''}>More ${icon('<path d="M6 9l6 6 6-6"/>')}</summary><div>
${rest.map((r) => link(r)).join('')}
<a href="/track/" rel="nofollow">Track request</a><a href="/account/?register" rel="nofollow" class="narrow-only">Register</a></div></details><a class="btn narrow-only menu-book" href="/request/">Book now</a></nav>`;
}

function layout(page) {
  const indexed = Boolean(page.path);
  const url = SITE.url + (page.path || '/');
  // The staff portal has its own tabs, so it leaves out the customer menu and footer.
  const staff = page === PORTAL;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#F5D000">
<script>/* Apply the saved theme before the page is drawn, so it does not flash. */try{var t=localStorage.getItem('tt-theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}catch(e){}</script>
<title>${esc(page.title)}</title>
<meta name="description" content="${esc(page.description)}">
${indexed ? `<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="en_PK">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:title" content="${esc(page.title)}">
<meta property="og:description" content="${esc(page.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE.url}/img/og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="TripnTravel.pk logo">
<meta name="twitter:card" content="summary_large_image">` : '<meta name="robots" content="noindex">'}
<link rel="icon" href="/img/icon-circle.png" type="image/png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800&amp;family=IBM+Plex+Sans:wght@400;500;600;700&amp;display=swap">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@500&amp;text=${encodeURIComponent('اردو')}&amp;display=swap">
<link rel="stylesheet" href="/styles.css">
<script type="application/ld+json">${jsonLd(page)}</script>
${/data-places=|type="date"/.test(page.body) ? '<script src="/places.js" defer></script>\n' : ''}<script src="/app.js" defer></script>${page.script ? `${(MODULES[page.script] || []).map((m) => `<link rel="modulepreload" href="/${m}">`).join('')}<script type="module" src="/${page.script}"></script>` : ''}
</head>
<body${staff ? ' class="staff"' : ''}>
<a class="skip" href="#main">Skip to content</a>
${staff ? '' : '<div class="topbar"><div class="wrap"><a href="/admin/" rel="nofollow">Staff portal</a></div></div>\n'}<header class="head">
<div class="wrap head-in">
<a class="logo" href="${page === PORTAL ? '/admin/' : '/'}"><img src="/img/logo.webp" width="139" height="44" alt="${page === PORTAL ? 'Staff portal home' : 'TripnTravel.pk home'}"></a>
${staff ? THEME_BUTTON + '<a class="btn ghost view-site" href="/" target="_blank" rel="noopener">View website</a>' :`${menu(page)}
<div class="cta">${page.script ? '' : LANG_BUTTON}${THEME_BUTTON}<a class="account-link" href="/account/" rel="nofollow">${icon('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>')}<span data-account>Sign in</span></a><a class="btn ghost register-btn" href="/account/?register" rel="nofollow" data-register>Register</a><a class="btn wa-btn" href="/request/">Book now</a><button type="button" class="theme-btn menu-btn" data-menu-toggle aria-controls="menu" aria-expanded="false" aria-label="Menu" hidden>${icon('<path d="M4 6h16M4 12h16M4 18h16"/>')}</button></div>`}
</div>
</header>
<main id="main">
${page.body.replace('</section>', () => '</section>' + packageSection(page.path, packages))}${related(page.path)}
</main>
${staff ? '' : footer(page)}
</body>
</html>
`;
}

// Active packages are read from Supabase at build time, so they are part of the page for search engines.
const res = await fetch(`${SITE.supabaseUrl}/rest/v1/products?select=id,type,title,location,duration,price,departures,highlights,includes,image_url&active=eq.true&order=price`, { headers: { apikey: SITE.supabaseKey } });
if (!res.ok) throw new Error(`Could not read packages from Supabase (${res.status}).`);
const packages = await res.json();
// Poster sizes, so the page does not jump while they load. A missing poster file is left out.
for (const p of packages) {
  if (!/^\/posters\/[\w-]+\.webp$/.test(p.image_url || '')) continue;
  p.size = await sharp(path.join(root, 'src', p.image_url)).metadata().catch(() => null);
}

async function images() {
  await fs.mkdir(img, { recursive: true });
  const src = (f) => path.join(assets, f);
  const webp = (file, out, opts, quality = 76) =>
    sharp(src(file)).resize(opts).webp({ quality }).toFile(path.join(img, out));
  const logo = 'bfea01a42eaa1efcc8fb933a86f69eda.png';

  await Promise.all([
    webp(logo, 'logo.webp', { width: 417 }, 90),
    sharp(src('1f01b09061cf328e417c68b8f9aea06e.png')).resize({ width: 1296 }).flatten({ background: '#fff' }).webp({ lossless: true }).toFile(path.join(img, 'airlines.webp')),
    webp('ac0497c7e792eb3d8ee06f6909088d45.jpg', 'travellers.webp', { width: 800 }),
    sharp(src('dab3c31a7cc2b4ae8d37a64abbf9ef5c.jpg')).extract({ left: 0, top: 660, width: 800, height: 500 }).webp({ quality: 62 }).toFile(path.join(img, 'makkah.webp')),
    webp('02120bf5297713d5b10f7d89ae9e48b1.jpg', 'istanbul.webp', { width: 800, height: 500, fit: 'cover' }),
    webp('3fc521eea38aacc0b4524d8211c7bc1c.jpg', 'mountain-lake.webp', { width: 800, height: 500, fit: 'cover' }),
  ]);

  // Social preview card and icons, made from the logo.
  const card = await sharp(src(logo)).resize({ width: 960 }).toBuffer();
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#ffffff' } })
    .composite([{ input: card, gravity: 'centre' }]).jpeg({ quality: 88 }).toFile(path.join(img, 'og-image.jpg'));
  // Icons show the tick, paper plane and stars only, in black on yellow.
  const { data, info } = await sharp(src(logo)).extract({ left: 0, top: 0, width: 330, height: 345 })
    .flatten({ background: '#ffffff' }).toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const black = Buffer.alloc(info.width * info.height * 4);
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const p = (y * info.width + x) * info.channels;
      // The lettering beside the tick is black and the tick is yellow, so keep only yellow there.
      if (x >= 176 && y >= 165 && data[p] - data[p + 2] < 60) continue;
      // Distance from white; boosted so thin lines stay solid.
      black[(y * info.width + x) * 4 + 3] = Math.min(255, (255 - Math.min(data[p], data[p + 1], data[p + 2])) * 1.6);
    }
  }
  const tight = await sharp(await sharp(black, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer()).trim().png().toBuffer();

  // How far the drawing reaches from its centre, so the circle never cuts it.
  const ink = await sharp(tight).raw().toBuffer({ resolveWithObject: true });
  let reach = 0;
  for (let y = 0; y < ink.info.height; y++) {
    for (let x = 0; x < ink.info.width; x++) {
      if (ink.data[(y * ink.info.width + x) * 4 + 3] > 40) reach = Math.max(reach, Math.hypot(x - ink.info.width / 2, y - ink.info.height / 2));
    }
  }

  // The browser tab icon is a circle. Phones round the home-screen icon themselves, so it stays square.
  for (const [name, size, round] of [['icon-circle.png', 96, true], ['apple-touch-icon.png', 180, false]]) {
    const scale = round ? (size * 0.46) / reach : (size * 0.86) / Math.max(ink.info.width, ink.info.height);
    const fitted = await sharp(tight).resize(Math.round(ink.info.width * scale), Math.round(ink.info.height * scale)).png().toBuffer();
    const backdrop = Buffer.from(`<svg width="${size}" height="${size}">${round
      ? `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#F5D000"/>`
      : `<rect width="${size}" height="${size}" fill="#F5D000"/>`}</svg>`);
    await sharp(backdrop).composite([{ input: fitted, gravity: 'centre' }]).png().toFile(path.join(img, name));
  }
}

async function write(rel, text) {
  const file = path.join(dist, rel);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, text, 'utf8');
}

// Each logo has different blank space inside its cell on the sheet. Trim the moving line's cells
// to the logo's real edges so the gap between any two logos is the same.
async function evenLogoSpacing() {
  const css = await fs.readFile(path.join(dist, 'styles.css'), 'utf8');
  const { data, info } = await sharp(path.join(img, 'airlines.webp')).greyscale().raw().toBuffer({ resolveWithObject: true });
  const w = info.width / 6, h = info.height / 5; // six logos across, five down, shown at half size
  const rules = [...css.matchAll(/\.lg-(\w\w)\{background-position:(\d+)% (\d+)%\}/g)].map(([, code, x, y]) => {
    const left = (x / 20) * w, top = (y / 25) * h;
    let min = w, max = 0;
    for (let row = top; row < top + h; row++) for (let col = 0; col < w; col++) {
      if (data[(row * info.width + left + col) * info.channels] < 244) { min = Math.min(min, col); max = Math.max(max, col + 1); }
    }
    return `.marquee .lg-${code}{width:${(max - min) / 2}px;background-position:${-(left + min) / 2}px ${-top / 2}px}`;
  });
  await fs.appendFile(path.join(dist, 'styles.css'), `\n.marquee .lg{background-size:${info.width / 2}px ${info.height / 2}px}\n${rules.join('\n')}\n`);
}

await fs.rm(dist, { recursive: true, force: true });
await images();
const ALL = [...PAGES, BOOK];
for (const page of ALL) await write(page.path.slice(1) + 'index.html', layout(page));
await write('404.html', layout(NOT_FOUND));
await write('admin/index.html', layout(PORTAL));
await write('track/index.html', layout(TRACK));
await write('account/index.html', layout(ACCOUNT));
await write('request/index.html', layout(REQUEST));
await write('config.js', `export const SUPABASE_URL = '${SITE.supabaseUrl}';\nexport const SUPABASE_KEY = '${SITE.supabaseKey}';\nexport const SITE_WHATSAPP = '${SITE.phoneDigits}';\n`);
await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${ALL.map((p) => `<url><loc>${SITE.url}${p.path}</loc><lastmod>${new Date().toLocaleDateString('en-CA')}</lastmod></url>`).join('\n')}
</urlset>
`);
// Settings for cPanel / Apache hosting; other hosts ignore this file and use 404.html by themselves.
await write('.htaccess', `ErrorDocument 404 /404.html
Options -Indexes
<IfModule mod_expires.c>
  ExpiresActive On
  ExpiresByType image/webp "access plus 30 days"
  ExpiresByType image/png "access plus 30 days"
  ExpiresByType image/jpeg "access plus 30 days"
  ExpiresByType text/css "access plus 1 hour"
  ExpiresByType application/javascript "access plus 1 hour"
  ExpiresByType text/javascript "access plus 1 hour"
  ExpiresByType text/html "access plus 0 seconds"
</IfModule>
# After the SSL certificate works, remove the # from the next three lines to force https.
# RewriteEngine On
# RewriteCond %{HTTPS} off
# RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
`);
await write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE.url}/sitemap.xml\n`);
for (const f of ['styles.css', 'places.js', 'app.js', 'supabase.js', 'portal.js', 'track.js', 'book.js', 'trip.js', 'auth.js', 'account.js', 'files.js', 'my-booking.js', 'staff-booking.js', 'portal-chat.js', 'package-picture.js', 'avatar.js', 'request.js']) await fs.copyFile(path.join(root, 'src', f), path.join(dist, f));
await evenLogoSpacing();
await fs.cp(path.join(root, 'src', 'posters'), path.join(dist, 'posters'), { recursive: true });
console.log(`Built ${ALL.length} pages into ${dist}`);
