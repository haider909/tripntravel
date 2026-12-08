// All page text lives here. Edit, then run: npm run build

const phoneDigits = '923332990779';

export const SITE = {
  url: 'https://tripntravel.pk', // no trailing slash
  name: 'TripnTravel.pk',
  phone: '+92 333 2990779',
  phoneDigits,
  email: 'info@tripntravel.pk',
  // Public values. Never put the secret or service_role key in this project.
  supabaseUrl: 'https://cjaezuvibjehyokogiwk.supabase.co',
  supabaseKey: 'sb_publishable_dV4REKNm_8TS9-ONTgtopg_FZt275ck',
  address: 'Plot No. 68E, Block 2 P.E.C.H.S, Kashmir Road, Karachi',
  facebook: 'https://www.facebook.com/tripntravel.pakistan/',
  instagram: 'https://www.instagram.com/tripntravel.pakistan/',
  wa: (text) => `https://wa.me/${phoneDigits}?text=${encodeURIComponent(text)}`,
};

const ur = '<span class="ur" lang="ur" dir="rtl">اردو</span>';

const ask = (label, message, cls = 'btn') => `<a class="${cls}" href="${SITE.wa('Salam TripnTravel. ' + message)}">${label}</a>`;

const cards = (items) => `<div class="grid">${items.map(([title, text, href, link, picture = '']) => `
<div class="box">${picture}<h3>${title}</h3><p>${text}</p>${href ? `<a class="more" href="${href}">${link} →</a>` : ''}</div>`).join('')}
</div>`;

const section = (heading, inner, cls = '') => `<section class="sec ${cls}"><div class="wrap"><h2>${heading}</h2>${inner}</div></section>`;

const list = (items) => `<ul class="ticks">${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;

const faq = (items, id = '') => `<section class="sec faq"${id ? ` id="${id}"` : ''}><div class="wrap"><h2>Questions people ask us</h2>${
  items.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div></section>`;

const photo = (file, alt, w, h, lazy = true) => {
  const img = `<img class="photo" src="/img/${file}" width="${w}" height="${h}" alt="${alt}"${lazy ? ' loading="lazy"' : ' fetchpriority="high"'}>`;
  // Phones hide the top photo (see styles.css), so give them an empty one instead of downloading it.
  return lazy ? img : `<picture class="hero-pic"><source media="(max-width:760px)" srcset="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">${img}</picture>`;
};

const steps = section('How booking works', `<ol class="steps">
<li><b>Send a request</b>Send your route or destination, dates and number of travellers.</li>
<li><b>Get a quote on WhatsApp</b>We check availability and send you the price. Nothing is booked yet.</li>
<li><b>Pay and send the receipt</b>Pay by bank transfer to the account we give you, then upload the receipt in My account or send it on WhatsApp.</li>
<li><b>Get your documents</b>We confirm and send your e-ticket, visa or hotel voucher.</li>
</ol>`, 'ink');

const PAY = ['Do I pay before I see the price?', 'No. You send a request, we reply with the price on WhatsApp, and you pay only after you say yes.'];
const HOW = ['How do I pay?', 'By bank transfer to the account we send you with your quote. If you booked while signed in, upload the receipt under My account. Otherwise send it to us on WhatsApp.'];
const CHANGE = ['Can I change or cancel?', "Yes, within the airline's, hotel's or embassy's rules, which can include fees. Ask us for the rules before you pay."];

// Inner page: heading, intro, quote button, optional photo.
const hero = (crumb, h1, intro, button, picture = '') => `<section class="hero"><div class="wrap hero-in${picture ? ' split' : ''}"><div>
<p class="crumb"><a href="/">Home</a> / ${crumb}</p>
<h1>${h1}</h1><p class="lead">${intro}</p>${button ? `<p>${button}</p>` : ''}</div>${picture}</div></section>`;

// Quick request forms on the home page. Each one opens WhatsApp with the details filled in.
const FORMS = [
  ['flights', 'Flights', 'Get fares', 'Flight', [['Trip', 'trip', [['oneway', 'One way'], ['return', 'Round trip']]], ['From', 'Karachi (KHI)', 'air', 'from'], ['To', 'Jeddah, Dubai, Lahore…', 'air', 'to'], ['Depart', '', 'date', 'depart'], ['Return', '', 'date', 'back'], ['Adults', 'adults', [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, n])], ['Class', 'cabin', ['Economy', 'Premium economy', 'Business'].map((c) => [c, c])]]],
  ['hotels', 'Hotels', 'Get prices', 'Hotel', [['City', 'Makkah, Dubai, Istanbul…', 'city'], ['Check-in', '', 'date'], ['Nights', '3'], ['Rooms', '1 room, 2 adults']]],
  ['umrah', 'Umrah & Hajj', 'Get packages', 'Umrah or Hajj', [['Month', 'Ramadan, March…'], ['Flying from', 'Karachi', 'city'], ['Days', '15'], ['Travellers', '4']]],
  ['visa', 'Visa', 'Ask about this visa', 'Visa', [['Country', 'Where you are going', 'country'], ['Visa type', 'Tourist / visit'], ['Travel date', '', 'date'], ['Travellers', '1']]],
  ['tour', 'Tour', 'Plan my tour', 'Tour', [['Destination', 'Baku, Istanbul, Hunza…', 'city'], ['Date', 'Month or dates'], ['Days', '7'], ['Travellers', '2']]],
];

// A quick-form field: [label, placeholder, kind, name] or, for a drop-down, [label, name, [[value, text]]].
const formField = ([label, ph, kind, name]) => (Array.isArray(kind)
  ? `<label>${label}<select name="${ph}" data-label="${label}">${kind.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`
  : `<label>${label}<input data-label="${label}"${name ? ` name="${name}"` : ''}${kind === 'date' ? ' type="date"' : ` placeholder="${ph}"${kind ? ` data-places="${kind}"` : ''}`}></label>`);

// Who to reply to. Flights ask for this later, on the booking page.
const contactFields = `<label>Your name<input name="lead_name" data-label="Name" autocomplete="name" maxlength="100" required></label>
<label>Mobile / WhatsApp<input name="lead_phone" data-label="Mobile" type="tel" autocomplete="tel" maxlength="30" placeholder="03xx xxxxxxx" pattern="(\\D*\\d){10,}\\D*" title="At least 10 digits" required></label>`;

const AIRLINES = [['PK', 'PIA', 'PIA'], ['PA', 'Airblue', 'ABQ'], ['PF', 'AirSial', 'SIF'], ['9P', 'Fly Jinnah', 'FJL'], ['ER', 'Serene Air', 'SEP'], ['EK', 'Emirates', 'UAE'], ['FZ', 'flydubai', 'FDB'], ['QR', 'Qatar Airways', 'QTR'], ['EY', 'Etihad', 'ETD'], ['SV', 'Saudia', 'SVA'], ['XY', 'flynas', 'KNE'], ['G9', 'Air Arabia', 'ABY'], ['TK', 'Turkish Airlines', 'THY'], ['GF', 'Gulf Air', 'GFA'], ['WY', 'Oman Air', 'OMA'], ['OV', 'SalamAir', 'OMS'], ['KU', 'Kuwait Airways', 'KAC'], ['J2', 'Azerbaijan Airlines', 'AHY'], ['RJ', 'Royal Jordanian', 'RJA'], ['MS', 'EgyptAir', 'MSR'], ['ME', 'Middle East Airlines', 'MEA'], ['UL', 'SriLankan', 'ALK'], ['TG', 'Thai Airways', 'THA'], ['MH', 'Malaysia Airlines', 'MAS'], ['CZ', 'China Southern', 'CSN'], ['BA', 'British Airways', 'BAW'], ['VS', 'Virgin Atlantic', 'VIR'], ['LH', 'Lufthansa', 'DLH'], ['KL', 'KLM', 'KLM'], ['AF', 'Air France', 'AFR']];

const airlineStrip = `<section class="sec white"><div class="wrap center"><h2 class="small">Airlines we book include</h2><ul class="airlines">${
  AIRLINES.map(([c, n]) => `<li><span class="lg lg-${c}" role="img" aria-label="${n}" title="${n}"></span></li>`).join('')}</ul></div></section>`;

const quoteBox = `<div class="wrap"><div class="quote">
<div class="tabs" role="group" aria-label="What to book" hidden>${
  [...FORMS.map(([id, label]) => [id, label]), ['status', 'Flight status']]
    .map(([id, label], i) => `<button type="button" data-tab="${id}" aria-pressed="${i === 0}">${label}</button>`).join('')}</div>
${FORMS.map(([id, label, go, service, fields]) => `<form class="panel" id="panel-${id}" data-service="${service}" action="https://wa.me/${phoneDigits}">
<h2 class="panel-title">${label}</h2>
<div class="fields">${fields.map(formField).join('')}${id === 'flights' ? '' : contactFields}
<button class="btn" type="submit">${go}</button></div>
<input type="hidden" name="text" value="Salam TripnTravel. ${service} request.">
</form>`).join('\n')}
<form class="panel" id="panel-status" data-status>
<h2 class="panel-title">Flight status</h2>
<div class="fields"><label>Airline<select name="airline">${AIRLINES.map(([c, n, icao]) => `<option value="${icao}">${n} (${c})</option>`).join('')}</select></label>
<label>Flight number<input name="number" inputmode="numeric" maxlength="4" placeholder="e.g. 301" required></label>
<button class="btn" type="submit">Check live status</button></div>
<p class="note">Opens live times on FlightAware, a flight-tracking site. Check with the airline before you leave.</p>
</form>
<p class="note">Flights continue to our booking page. Other requests are saved for our team and open in WhatsApp: press send there and we reply with a price.</p>
</div></div>`;

const home = {
  path: '/',
  title: 'Travel Agency in Karachi | Umrah, Tickets & Visas | TripnTravel',
  description: 'TripnTravel is a travel agency in PECHS, Karachi. Umrah, air tickets, visas, hotels and tours. Get a quote on WhatsApp in English or Urdu.',
  body: `<section class="hero"><div class="wrap hero-in split"><div>
<p class="eyebrow">Travel agency · PECHS, Karachi · since 2024</p>
<h1>Umrah, air tickets, visas and tours. <span>Booked from Karachi.</span></h1>
<p class="lead">Tell us where you want to go and when. We reply on WhatsApp with fares or packages, and book it once you say yes. English or ${ur}.</p></div>
${photo('travellers.webp', 'A group of travellers at sunset', 800, 533, false)}</div>
${quoteBox}</section>
${airlineStrip}
${section('Why book with us', cards([
    ['Ask first, pay later', 'A request costs nothing. You pay after you approve the quote.'],
    [`English or ${ur}`, 'Call, WhatsApp, or come to the office.'],
    ['Walk-in office', 'Plot 68E, Block 2, PECHS, Kashmir Road, Karachi.'],
    ['Groups of 10 or more', 'Umrah groups, students, delegations and company teams.'],
  ]))}
${section('What we book', `<p>For individuals, families, groups and companies.</p>${cards([
    ['Air tickets', 'Domestic and international fares, group fares, date changes, reissues and refunds. Airline fare rules apply.', '/air-tickets/', 'Air tickets from Karachi'],
    ['Umrah &amp; Hajj', 'Visa, flights, hotels near the Haram, transport and ziyarat, for individuals, families and groups.', '/umrah-packages/', 'Umrah packages from Karachi'],
    ['Visas', 'Requirements, document checklist, appointments and submission for tourist, business and visit visas. The embassy decides.', '/visa-services/', 'Visa services in Karachi'],
    ['Tours', 'Northern Pakistan, the Gulf, Central Asia, the Far East and Europe, planned around your days and budget.', '/tours/', 'Tour planning'],
    ['Hotels', 'Hotels for holidays, business visits, delegations and events, including group room blocks.', SITE.wa('Salam TripnTravel. I need hotel prices. City, dates, rooms:'), 'Get hotel prices'],
    ['Travel insurance', 'Medical and Schengen-compliant cover where the trip or visa needs it.', SITE.wa('Salam TripnTravel. I need travel insurance. Travel dates:'), 'Get cover'],
    ['Transport', 'Airport transfers, intercity travel, private cars and group coaches.', SITE.wa('Salam TripnTravel. I need transport. Pickup point, date and time:'), 'Book transport'],
    ['MICE', 'Meetings, incentives, conferences and exhibitions, including international exhibition participation.', '/corporate-travel/', 'Company travel and events'],
  ])}`)}
${steps}
${faq([
    ['What can I book with you?', 'Air tickets, hotels, Umrah and Hajj, visas, tours, travel insurance, transport, company travel and MICE. For individuals, families, groups and companies.'],
    PAY, HOW,
    ['How do I know my booking is confirmed?', 'Once your payment is checked, we send your e-ticket, visa or hotel voucher on WhatsApp.'],
    CHANGE,
    ['How do I check on my request?', 'If you booked while signed in, open <a href="/account/">My account</a>. As a guest, use <a href="/track/">Track request</a> with your reference and mobile number. You can also WhatsApp or call us.'],
    ['Can I talk to you in Urdu?', 'Yes. English or Urdu, on WhatsApp, by phone or at our office in PECHS.'],
  ], 'faq')}`,
};

const tickets = {
  path: '/air-tickets/',
  crumb: 'Air tickets',
  title: 'Air Tickets from Karachi | Travel Agency | TripnTravel',
  description: 'Domestic and international air tickets from Karachi, plus group fares, date changes, reissues and refunds. Ask TripnTravel for a fare on WhatsApp.',
  body: `${hero('Air tickets', 'Air tickets from Karachi',
    'Domestic and international fares, group fares, date changes, reissues and refunds. Airline fare rules apply.',
    '<a class="btn" href="/book/">Book a flight</a> ' + ask('Ask on WhatsApp', 'I need a flight. From, to, dates, travellers:', 'btn ghost light'))}
${section('What we need to quote your fare', list([
    'Where you are flying from and to', 'Travel dates, and a return date if you need one',
    'Number of adults, children and infants', 'Cabin class', 'Names as written on the passport, when you book',
  ]))}
${section('Changes, reissues and refunds', '<p>Message us with your booking details. What can be changed or refunded, and any fee, depends on the rules of your fare.</p>')}
${airlineStrip}
${steps}
${faq([PAY, HOW, CHANGE])}`,
};

const umrah = {
  path: '/umrah-packages/',
  crumb: 'Umrah packages',
  title: 'Umrah Packages from Karachi | TripnTravel',
  description: 'Umrah from Karachi with visa, flights, hotels near the Haram, transport and ziyarat. For individuals, families and groups. Ask for a quote.',
  body: `${hero('Umrah packages', 'Umrah packages from Karachi',
    'Visa, flights, hotels near the Haram, transport and ziyarat, for individuals, families and groups.',
    ask('Ask for Umrah packages', 'I want Umrah packages. Month, days, number of people:'),
    photo('makkah.webp', 'Pilgrims around the Kaaba in Makkah', 800, 500, false))}
${section('What we can arrange', cards([
    ['Visa', 'We handle your Umrah visa request. The decision rests with the authority.'],
    ['Flights', 'Flights from Karachi, or from the city you are travelling from.'],
    ['Hotels', 'Hotels near the Haram in Makkah, and your stay in Madinah.'],
    ['Transport and ziyarat', 'Transfers between cities and visits to the holy sites.'],
  ]))}
${section('What to tell us', list(['The month you want to travel', 'The city you fly from', 'How many days', 'How many people, with ages of any children']))}
${section('Group Umrah', `<p>Travelling with 10 or more people? One plan and one point of contact.</p><p>${ask('Ask for group rates', 'I want group Umrah rates. Month and group size:')}</p>`)}
${steps}
${faq([PAY, HOW, CHANGE])}`,
};

const visas = {
  path: '/visa-services/',
  crumb: 'Visa services',
  title: 'Visa Services in Karachi | Tourist & Business | TripnTravel',
  description: 'Help with tourist, business and visit visas in Karachi: requirements, document checklist, appointments and submission. The embassy decides.',
  body: `${hero('Visa services', 'Visa services in Karachi',
    'Help with tourist, business and visit visas. The embassy or authority makes the decision.',
    ask('Ask about a visa', 'I want to ask about a visa. Country, visa type, travel date:'))}
${section('How we help', cards([
    ['Requirements', 'We tell you what the visa you need asks for.'],
    ['Document checklist', 'We send you a list so your file is complete.'],
    ['Appointments', 'We help arrange your appointment where one is needed.'],
    ['Submission', 'We handle the file and its submission.'],
  ]))}
${section('What to send us first', list(['The country you want to visit', 'Type of visa: tourist, business or visit', 'Your travel dates', 'Number of travellers', 'A passport copy']))}
${section('Travel insurance', '<p>We also arrange medical and Schengen-compliant cover where the trip or visa needs it.</p>')}
${faq([
    ['Can you guarantee my visa?', 'No. The embassy or authority decides every visa application.'],
    PAY, HOW, CHANGE,
  ])}`,
};

const tours = {
  path: '/tours/',
  crumb: 'Tours',
  title: 'Tour Packages from Karachi & Pakistan | TripnTravel',
  description: 'Tours to Northern Pakistan, the Gulf, Central Asia, the Far East and Europe, planned from Karachi around your days and budget.',
  body: `${hero('Tours', 'Tours planned from Karachi',
    'Northern Pakistan, the Gulf, Central Asia, the Far East and Europe, planned around your days and budget.',
    ask('Plan a tour', 'I want to plan a tour. Destination, days, budget:'),
    photo('istanbul.webp', 'The Blue Mosque in Istanbul', 800, 500, false))}
${section('Where we plan tours', cards([
    ['Northern Pakistan', 'Hunza and other northern destinations.'],
    ['The Gulf', 'Gulf trips, planned around your days and budget.'],
    ['Central Asia', 'Including Baku and the wider region.'],
    ['Far East and Europe', 'Including Turkey. Planned around your dates.'],
  ]))}
${section('What to tell us', `<div class="split-2">${list(['Destination', 'Month or dates', 'Number of days', 'Number of travellers', 'Your budget'])}${photo('mountain-lake.webp', 'A person sitting on a wooden jetty facing a mountain lake', 800, 500)}</div>`)}
${section('Group tours', `<p>Groups of 10 or more: students, delegations, families and company teams.</p><p>${ask('Ask for group rates', 'I want group tour rates. Destination and group size:')}</p>`)}
${steps}
${faq([PAY, HOW, CHANGE])}`,
};

const corporate = {
  path: '/corporate-travel/',
  crumb: 'Company travel',
  title: 'Corporate Travel Agency in Karachi | TripnTravel',
  description: "One coordinator in Karachi for your staff's flights, hotels and visas, plus group travel, conferences and exhibitions. Ask for a proposal.",
  body: `${hero('Company travel', 'Corporate travel agency in Karachi',
    "One coordinator for your staff's flights, hotels and visas. We keep each traveller's passport, visa and seat preferences on file, handle changes and reissues, and give you the full trip history.",
    ask('Ask for a company proposal', 'We want a company travel proposal. Company, travellers per year, usual routes:'))}
${section('What you get', list([
    'Business itineraries planned around your meetings', 'Hotels close to offices, plants and venues',
    'Teams moved together for trainings and conferences', 'Changes, reissues and updates with a record of every trip',
  ]))}
${section('Meetings, incentives, conferences and exhibitions', '<p>We arrange MICE travel, including international exhibition participation. Tell us the city, dates and headcount.</p>')}
${section('Sectors we work with', '<p>FMCG, pharmaceuticals, banking, technology, engineering, insurance and education.</p>')}`,
};

const about = {
  path: '/about/',
  crumb: 'About',
  title: 'About TripnTravel | Travel Agency in PECHS, Karachi',
  description: 'TripnTravel.pk is a travel agency on Kashmir Road, PECHS, Karachi, open since 2024. Flights, hotels, visas, Umrah, tours and company travel.',
  body: `${hero('About', "Who you'll be dealing with",
    'TripnTravel.pk is a travel agency on Kashmir Road in PECHS, Karachi, open since 2024.',
    '<a class="btn" href="/contact/">Contact us</a>')}
${section('What we do', '<p>We book flights, hotels, visas, Umrah and Hajj, tours and company travel. Our logo is a tick that takes off, and our line is the job in three steps: <mark>Booked. Confirmed. Airborne.</mark></p>')}
`,
};

const contact = {
  path: '/contact/',
  crumb: 'Contact',
  title: 'Contact TripnTravel | Kashmir Road, PECHS, Karachi',
  description: 'Visit TripnTravel at Plot 68E, Block 2 PECHS, Kashmir Road, Karachi, or call or WhatsApp +92 333 2990779. Open Monday to Saturday, 10am to 9pm.',
  body: `${hero('Contact', 'Contact our Karachi office', 'Call, WhatsApp, email, or come in.', '')}
${section('Office details', `<dl class="details">
<dt>Office</dt><dd>${SITE.address}<br><a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(SITE.address)}" rel="noopener">Find us on Google Maps</a></dd>
<dt>Hours</dt><dd>Monday to Saturday, 10am to 9pm · Sunday closed</dd>
<dt>Phone and WhatsApp</dt><dd><a href="tel:+${phoneDigits}">${SITE.phone}</a></dd>
<dt>Email</dt><dd><a href="mailto:${SITE.email}">${SITE.email}</a></dd>
<dt>Languages</dt><dd>English, ${ur}</dd>
<dt>Follow us</dt><dd><a href="${SITE.facebook}" rel="noopener">Facebook</a> · <a href="${SITE.instagram}" rel="noopener">Instagram</a></dd></dl>
<iframe class="map" title="Map to the TripnTravel office" src="https://www.google.com/maps?q=${encodeURIComponent(SITE.address)}&amp;z=16&amp;output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>`)}`,
};

export const PAGES = [home, tickets, umrah, visas, tours, corporate, about, contact];

export const NOT_FOUND = {
  title: 'Page not found | TripnTravel',
  description: 'This page does not exist.',
  body: '<section class="hero"><div class="wrap hero-in"><div><h1>Page not found</h1><p class="lead">The page may have moved.</p><p><a class="btn" href="/">Go to the home page</a></p></div></div></section>',
};

const clean = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Package cards, from packages marked "Show to customers" in the staff portal.
export function packageSection(pagePath, packages) {
  const [type, heading] = { '/umrah-packages/': ['umrah', 'Umrah packages and prices'], '/tours/': ['tour', 'Tour packages and prices'], '/visa-services/': ['visa', 'Visa fees'] }[pagePath] || [];
  const mine = packages.filter((p) => p.type === type);
  if (!mine.length) return '';
  return section(heading, `<p>Prices are per person.</p>${cards(mine.map((p) => [
    clean(p.title),
    `<b>From PKR ${Number(p.price).toLocaleString('en-PK')}</b><br>${clean([p.location, p.duration].filter(Boolean).join(' · '))}<br>${clean((p.includes || []).join(', '))}`,
    clean(SITE.wa(`Salam TripnTravel. I am interested in the package: ${p.title}.`)),
    'Ask about this package',
    // Only pictures uploaded through the staff portal are shown.
    p.image_url?.startsWith(SITE.supabaseUrl + '/storage/v1/object/public/media/')
      ? `<img class="package-pic" src="${clean(p.image_url)}" alt="${clean(p.title)}" width="800" height="500" loading="lazy">` : '',
  ]))}`);
}

const appPage = (title, heading, inner) => `<section class="sec"><div class="wrap"><h1>${heading}</h1>${inner}<p id="message" class="error" role="alert"></p></div></section>`;

const stepper = (name, label, hint, start) => `<div class="stepper"><span><b>${label}</b><small>${hint}</small></span>
<span><button type="button" data-for="${name}" data-step="-1" aria-label="Fewer ${label.toLowerCase()}">−</button><output name="${name}-out">${start}</output><button type="button" data-for="${name}" data-step="1" aria-label="More ${label.toLowerCase()}">+</button></span>
<input type="hidden" name="${name}" value="${start}"></div>`;

export const BOOK = {
  path: '/book/',
  crumb: 'Book flights',
  title: 'Book Flights from Karachi Online | TripnTravel',
  description: 'Request a one-way or round-trip flight from Karachi in three steps. TripnTravel replies with the fare on WhatsApp before anything is booked.',
  script: 'book.js',
  body: `<section class="sec booking"><div class="wrap">
<h1>Book a flight</h1>
<p>Tell us your trip. We reply with the fare, and you pay only after you agree.</p>
<p id="who" class="note"></p>
<ol class="progress"><li aria-current="step">Trip</li><li>Travellers</li><li>Review</li></ol>
<form id="search" class="panel-card" novalidate>
<fieldset class="segmented"><legend>Trip type</legend>
<label><input type="radio" name="trip" value="oneway" checked><span>One way</span></label>
<label><input type="radio" name="trip" value="return"><span>Round trip</span></label></fieldset>
<div class="route">
<label>From<input name="from" value="Karachi (KHI)" data-places="air" required></label>
<button type="button" class="swap" aria-label="Swap From and To">⇄</button>
<label>To<input name="to" placeholder="City or code, e.g. DXB" data-places="air" required></label></div>
<div class="when">
<label>Departure<input name="depart" type="date" required></label>
<label>Return<input name="back" type="date"></label>
<div class="pax-wrap"><span class="cap">Travellers and class</span><details class="pax"><summary><span>1 adult · Economy</span></summary><div class="pax-menu">
${stepper('adults', 'Adults', '12 years and over', 1)}${stepper('children', 'Children', '2 to 11 years', 0)}${stepper('infants', 'Infants', 'Under 2, on lap', 0)}
<label>Class<select name="cabin"><option>Economy</option><option>Premium economy</option><option>Business</option><option>First</option></select></label>
<button type="button" class="btn">Done</button></div></details></div></div>
<div class="row quick"><span class="note">Quick departure:</span>${[['Today', 0], ['Tomorrow', 1], ['In 1 week', 7], ['In 1 month', 30]].map(([l, d]) => `<button type="button" data-days="${d}">${l}</button>`).join('')}</div>
<div class="actions"><button class="btn">Continue</button></div>
</form>
<div id="stage"></div>
<p id="message" class="error" role="alert"></p>
<noscript><p>Please <a href="${SITE.wa('Salam TripnTravel. I need a flight.')}">send your trip on WhatsApp</a>.</p></noscript>
</div></section>`,
};

export const PORTAL = {
  title: 'Staff portal | TripnTravel',
  description: 'For TripnTravel staff.',
  script: 'portal.js',
  body: appPage('Portal', 'Staff portal', '<div id="portal" class="stack"></div>'),
};


export const TRACK = {
  title: 'Track your request | TripnTravel',
  description: 'Check the status of your TripnTravel request.',
  script: 'track.js',
  body: appPage('Track', 'Track your request', `<form id="track" class="box narrow">
<label>Reference<input name="ref" placeholder="TT-XXXXXX" required></label>
<label>Mobile number you used<input name="phone" type="tel" required></label>
<button class="btn">Check status</button></form><div id="result" class="stack"></div>`),
};
export const ACCOUNT = {
  title: 'My account | TripnTravel',
  description: 'Sign in to see your TripnTravel bookings.',
  script: 'account.js',
  body: `<section class="sec booking"><div class="wrap"><h1>My account</h1><div id="account"></div><p id="message" class="error" role="alert"></p></div></section>`,
};
