// Flight booking request in three steps: trip, travellers, review.
import { readTrip, travellerText, CABINS } from './trip.js';
import { request, newRef, el, button } from './supabase.js';
import { SITE_WHATSAPP } from './config.js';
import { current, asCustomer } from './auth.js';

const form = document.getElementById('search');
const stage = document.getElementById('stage');
const steps = [...document.querySelectorAll('.progress li')];
const error = document.getElementById('message');

const NO_DETAILS = { passengers: [], phone: '', email: '', time: 'Any time', direct: false, notes: '' };
let trip = null;
let details = { ...NO_DETAILS };

const day = (d) => new Date(d + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const tripName = () => (trip.trip === 'return' ? 'Round trip' : 'One way');
const legs = () => [
  ['Outward', trip.from, trip.to, trip.depart],
  ...(trip.trip === 'return' ? [['Return', trip.to, trip.from, trip.back]] : []),
];

/* Travellers picker */
const picker = form.querySelector('.pax');
const count = (name) => Number(form.elements[name].value);
function paxText() {
  picker.querySelector('summary span').textContent = `${travellerText({ adults: count('adults'), children: count('children'), infants: count('infants') })} · ${form.elements.cabin.value}`;
  const full = count('adults') + count('children') >= 9;
  picker.querySelectorAll('[data-step]').forEach((b) => {
    const name = b.dataset.for;
    const next = count(name) + Number(b.dataset.step);
    b.disabled = next < (name === 'adults' ? 1 : 0)
      || (b.dataset.step === '1' && (name === 'infants' ? next > count('adults') : full));
    picker.querySelector(`output[name="${name}-out"]`).value = count(name);
  });
}
picker.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (!b.dataset.step) { picker.open = false; return; }
  form.elements[b.dataset.for].value = count(b.dataset.for) + Number(b.dataset.step);
  if (count('infants') > count('adults')) form.elements.infants.value = count('adults');
  paxText();
});
form.elements.cabin.addEventListener('change', paxText);
// composedPath still includes the picker when a clicked button has just been disabled.
document.addEventListener('click', (e) => { if (!e.composedPath().includes(picker)) picker.open = false; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') picker.open = false; });

form.querySelector('.swap').onclick = () => {
  const { from, to } = form.elements;
  [from.value, to.value] = [to.value, from.value];
};

const say = (text) => { error.textContent = text; error.scrollIntoView({ block: 'nearest' }); };

/* Steps */
function show(step) {
  error.textContent = '';
  steps.forEach((li, i) => {
    li.classList.toggle('done', i < step - 1);
    if (i === step - 1) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  });
  form.hidden = step !== 1;
  stage.replaceChildren();
  if (step === 2) travellersStep();
  if (step === 3) reviewStep();
}
function go(step) {
  history.pushState({ step }, '');
  show(step);
  document.querySelector('.progress').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
// The browser's Back button moves one step back.
window.addEventListener('popstate', (e) => show(trip ? e.state?.step || 1 : 1));

form.onsubmit = (e) => {
  e.preventDefault();
  const result = readTrip(Object.fromEntries(new FormData(form)));
  if (result.error) {
    say(result.error);
    (form.elements[result.field] || picker.querySelector('summary')).focus();
    return;
  }
  trip = result;
  go(2);
};

const summary = () => el('div', { className: 'summary' },
  el('div', {},
    el('b', {}, `${trip.from} ${trip.trip === 'return' ? '⇄' : '→'} ${trip.to}`),
    el('span', {}, `${tripName()} · ${day(trip.depart)}${trip.back ? ' to ' + day(trip.back) : ''} · ${travellerText(trip)} · ${trip.cabin}`)),
  button('Change trip', () => go(1), 'btn ghost'));

const field = (label, props) => el('label', {}, label, el('input', props));

function travellersStep() {
  const types = [...Array(trip.adults).fill('Adult'), ...Array(trip.children).fill('Child'), ...Array(trip.infants).fill('Infant')];
  const time = el('select', { name: 'time' }, ...['Any time', 'Morning', 'Afternoon', 'Evening', 'Night'].map((t) => el('option', {}, t)));
  time.value = details.time;
  const f = el('form', { className: 'panel-card' },
    el('h2', {}, 'Who is travelling?'),
    el('p', { className: 'note' }, 'Names exactly as on the passport or CNIC.'),
    el('div', { className: 'two' }, ...types.map((t, i) => field(`${t} ${types.slice(0, i + 1).filter((x) => x === t).length} full name`, { name: 'passenger', required: true, maxLength: 80, autocomplete: i ? 'off' : 'name', value: details.passengers[i] || '' }))),
    el('h2', {}, 'How do we reach you?'),
    el('div', { className: 'two' },
      field('Mobile / WhatsApp', { name: 'phone', type: 'tel', required: true, autocomplete: 'tel', placeholder: '03xx xxxxxxx', value: details.phone }),
      field('Email (optional)', { name: 'email', type: 'email', autocomplete: 'email', value: details.email || current()?.email || '' })),
    el('h2', {}, 'Preferences'),
    el('div', { className: 'two' }, el('label', {}, 'Preferred departure time', time),
      field('Anything else (optional)', { name: 'notes', maxLength: 500, placeholder: 'Airline, baggage, budget…', value: details.notes })),
    el('label', { className: 'check' }, el('input', { type: 'checkbox', name: 'direct', checked: details.direct }), 'Direct flights only'),
    el('div', { className: 'actions' }, button('Back', () => go(1), 'btn ghost'), el('button', { className: 'btn' }, 'Review request')),
  );
  // Keep what was typed if the visitor goes back.
  const keep = () => {
    const v = new FormData(f);
    details = { passengers: v.getAll('passenger'), phone: v.get('phone'), email: v.get('email'), time: v.get('time'), direct: v.has('direct'), notes: v.get('notes') };
  };
  f.oninput = keep;
  f.onsubmit = (e) => {
    e.preventDefault();
    keep();
    details.passengers = details.passengers.map((n) => n.trim());
    if (details.passengers.some((n) => !n)) { say('Enter every traveller’s name.'); return; }
    if (details.phone.replace(/\D/g, '').length < 10) { say('Enter a mobile number with at least 10 digits.'); return; }
    go(3);
  };
  stage.replaceChildren(summary(), f);
}

function reviewStep() {
  const row = (label, value) => (value ? [el('dt', {}, label), el('dd', {}, value)] : []);
  const send = button('Send booking request', async () => {
    send.disabled = true;
    send.textContent = 'Sending…';
    error.textContent = '';
    const ref = newRef();
    const lines = [
      `FLIGHT REQUEST (${tripName()})`,
      ...legs().map(([name, from, to, date]) => `${name}: ${from} → ${to}, ${day(date)}`),
      `${travellerText(trip)} · ${trip.cabin}`,
      'Travellers: ' + details.passengers.join(', '),
      details.email && 'Email: ' + details.email,
      details.time !== 'Any time' && 'Preferred time: ' + details.time,
      details.direct && 'Direct flights only',
      details.notes && 'Notes: ' + details.notes,
    ].filter(Boolean);
    const signedIn = Boolean(current());
    try {
      if (signedIn) {
        // Saved to the customer's own bookings. The database sets the price to 0 until staff quote it.
        await asCustomer('/rest/v1/bookings', {
          method: 'POST',
          prefer: 'return=minimal',
          body: {
            ref, product_type: 'flight', amount: 0,
            product_title: `Flight: ${trip.from} ${trip.trip === 'return' ? '⇄' : '→'} ${trip.to}`,
            travel_date: trip.depart, travellers: trip.adults + trip.children + trip.infants,
            lead_name: details.passengers[0], phone: details.phone,
            details: { lines: lines.slice(1) },
          },
        });
      } else {
        await request('/rest/v1/quote_requests', { method: 'POST', prefer: 'return=minimal', body: { ref, name: details.passengers[0], email: details.email || null, service: 'Flight', phone: details.phone, details: lines.join('\n') } });
      }
    } catch (e) {
      if (signedIn && e.status === 401) {
        send.disabled = false;
        send.textContent = 'Send booking request';
        say('Your sign-in expired. Press Send again to send without signing in.');
        return;
      }
      send.disabled = false;
      send.textContent = 'Send booking request';
      // The database explains a refusal (spam limit or too long); anything else is likely the network.
      say(/^(Too many requests|That request is too long)/.test(e.message) ? `Your request was not sent. ${e.message}.`
        : 'Your request was not sent. Check your connection and try again, or message us on WhatsApp.');
      return;
    }
    done(ref, signedIn);
  });
  stage.replaceChildren(summary(), el('div', { className: 'panel-card' },
    el('h2', {}, 'Check and send'),
    ...legs().map(([name, from, to, date]) => el('div', { className: 'leg' }, el('b', {}, name), el('span', {}, `${from} → ${to}`), el('span', {}, day(date)))),
    el('dl', { className: 'review' },
      ...row('Travellers', details.passengers.join(', ')),
      ...row('Class', trip.cabin),
      ...row('Mobile', details.phone),
      ...row('Email', details.email),
      ...row('Preferred time', details.time),
      ...row('Stops', details.direct ? 'Direct only' : 'Any'),
      ...row('Notes', details.notes)),
    el('p', { className: 'note' }, 'We reply on WhatsApp or by phone with the fare. Nothing is booked or charged until you agree the price.'),
    el('div', { className: 'actions' }, button('Edit travellers', () => go(2), 'btn ghost'), send)));
}

function done(ref, signedIn) {
  const message = `Salam TripnTravel. I sent flight request ${ref}.`;
  trip = null;
  details = { ...NO_DETAILS };
  steps.forEach((li) => { li.classList.add('done'); li.removeAttribute('aria-current'); });
  const copy = button('Copy reference', () => navigator.clipboard.writeText(ref).then(() => { copy.textContent = 'Copied'; }), 'btn ghost');
  stage.replaceChildren(el('div', { className: 'panel-card center', role: 'status' },
    el('h2', {}, 'Request sent'),
    el('p', {}, 'Your reference'),
    el('p', { className: 'ref' }, ref),
    el('p', { className: 'note' }, signedIn ? 'Our price and your next step will appear under My account.' : 'Keep it to check your request under Track request.'),
    el('div', { className: 'actions middle' }, copy,
      el('a', { className: 'btn', href: `https://wa.me/${SITE_WHATSAPP}?text=${encodeURIComponent(message)}` }, 'Message us on WhatsApp'),
      signedIn ? el('a', { className: 'btn ghost', href: '/account/' }, 'My account') : el('a', { className: 'btn ghost', href: '/track/' }, 'Track request'),
      el('a', { className: 'btn ghost', href: '/book/' }, 'New request'))));
}

/* Signed-in state */
const who = document.getElementById('who');
if (current()) who.replaceChildren('Signed in as ' + current().email + '. This request will be saved to ', el('a', { href: '/account/' }, 'your account'), '.');
else who.replaceChildren(el('a', { href: '/account/?next=/book/' }, 'Sign in'), ' to keep your bookings in one place, or continue as a guest.');

/* Start: fill in anything passed from the home page. */
const query = new URLSearchParams(location.search);
for (const key of ['trip', 'from', 'to', 'depart', 'back']) if (query.get(key)) form.elements[key].value = query.get(key);
if (CABINS.includes(query.get('cabin'))) form.elements.cabin.value = query.get('cabin');
for (const [key, min] of [['adults', 1], ['children', 0], ['infants', 0]]) {
  const n = Number.parseInt(query.get(key), 10);
  if (n >= min && n <= 9) form.elements[key].value = n;
}
form.elements.depart.dispatchEvent(new Event('input', { bubbles: true }));
form.addEventListener('input', () => { error.textContent = ''; });
paxText();
history.replaceState({ step: 1 }, '');
