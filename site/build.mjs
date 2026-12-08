// Builds the static website into ./dist. Run: npm run build
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { SITE, PAGES, NOT_FOUND, BOOK, PORTAL, TRACK, ACCOUNT, packageSection } from './src/content.mjs';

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

function jsonLd(page) {
  const graph = [agency];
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

function layout(page) {
  const indexed = Boolean(page.path);
  const url = SITE.url + (page.path || '/');
  const nav = [['/', 'Home'], ...NAV].map(([href, label]) =>
    `<a href="${href}"${href === page.path ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  // The staff portal has its own tabs, so it leaves out the customer menu and footer.
  const staff = page === PORTAL;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#F5D000">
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
${staff ? '' : '<div class="topbar"><div class="wrap"><a href="/account/" rel="nofollow" data-account>Sign in</a><a href="/account/?register" rel="nofollow" data-register>Register</a><a href="/track/" rel="nofollow">Track request</a><a href="/admin/" rel="nofollow">Staff portal</a></div></div>\n'}<header class="head">
<div class="wrap head-in">
<a class="logo" href="${page === PORTAL ? '/admin/' : '/'}"><img src="/img/logo.webp" width="139" height="44" alt="${page === PORTAL ? 'Staff portal home' : 'TripnTravel.pk home'}"></a>
${staff ? '<a class="btn ghost view-site" href="/" target="_blank" rel="noopener">View website</a>' : `<nav class="nav" aria-label="Main">${nav}</nav>
<div class="cta"><a class="btn ghost" href="tel:+${SITE.phoneDigits}">Call</a><a class="btn" href="${SITE.wa('Salam TripnTravel. I would like a price.')}">WhatsApp us</a></div>`}
</div>
</header>
<main id="main">
${page.body}${packageSection(page.path, packages)}${related(page.path)}
</main>
${staff ? '' : `<footer class="foot">
<div class="wrap foot-in">
<div><img class="foot-logo" src="/img/logo.webp" width="139" height="44" alt="TripnTravel.pk" loading="lazy">${page.path === '/about/' ? '' : '<p>A travel agency in PECHS, Karachi, open since 2024. Flights, hotels, Umrah, visas and tours, booked in English or Urdu.</p>'}</div>
<div><b>Services</b>${NAV.slice(0, 6).map(([h, l]) => `<a href="${h}">${l}</a>`).join('')}</div>
<div><b>Company</b><a href="/about/">About</a><a href="/contact/">Contact</a><a href="/#faq">Help</a></div>
${page.path === '/contact/' ? '' : `<div><b>Contact</b><span>${esc(SITE.address)}</span><span>Mon–Sat 10am–9pm · Sun closed</span><a href="tel:+${SITE.phoneDigits}">${SITE.phone}</a><a href="mailto:${SITE.email}">${SITE.email}</a><a href="${SITE.facebook}" rel="noopener">Facebook</a><a href="${SITE.instagram}" rel="noopener">Instagram</a></div>`}
</div>
<div class="wrap foot-end"><span>© TripnTravel.pk · Since 2024</span><span>Visa decisions rest with the embassy or authority.</span></div>
</footer>`}
</body>
</html>
`;
}

// Active packages are read from Supabase at build time, so they are part of the page for search engines.
const res = await fetch(`${SITE.supabaseUrl}/rest/v1/products?select=type,title,location,duration,price,includes,image_url&active=eq.true&order=price`, { headers: { apikey: SITE.supabaseKey } });
if (!res.ok) throw new Error(`Could not read packages from Supabase (${res.status}).`);
const packages = await res.json();

async function images() {
  await fs.mkdir(img, { recursive: true });
  const src = (f) => path.join(assets, f);
  const webp = (file, out, opts, quality = 76) =>
    sharp(src(file)).resize(opts).webp({ quality }).toFile(path.join(img, out));
  const logo = 'bfea01a42eaa1efcc8fb933a86f69eda.png';

  await Promise.all([
    webp(logo, 'logo.webp', { width: 417 }, 90),
    webp('1f01b09061cf328e417c68b8f9aea06e.png', 'airlines.webp', { width: 1296 }, 82),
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

await fs.rm(dist, { recursive: true, force: true });
await images();
const ALL = [...PAGES, BOOK];
for (const page of ALL) await write(page.path.slice(1) + 'index.html', layout(page));
await write('404.html', layout(NOT_FOUND));
await write('admin/index.html', layout(PORTAL));
await write('track/index.html', layout(TRACK));
await write('account/index.html', layout(ACCOUNT));
await write('config.js', `export const SUPABASE_URL = '${SITE.supabaseUrl}';\nexport const SUPABASE_KEY = '${SITE.supabaseKey}';\nexport const SITE_WHATSAPP = '${SITE.phoneDigits}';\n`);
await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${ALL.map((p) => `<url><loc>${SITE.url}${p.path}</loc></url>`).join('\n')}
</urlset>
`);
await write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE.url}/sitemap.xml\n`);
for (const f of ['styles.css', 'places.js', 'app.js', 'supabase.js', 'portal.js', 'track.js', 'book.js', 'trip.js', 'auth.js', 'account.js', 'files.js', 'my-booking.js', 'staff-booking.js', 'portal-chat.js', 'package-picture.js', 'avatar.js']) await fs.copyFile(path.join(root, 'src', f), path.join(dist, f));
console.log(`Built ${ALL.length} pages into ${dist}`);
