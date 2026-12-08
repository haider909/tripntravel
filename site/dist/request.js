// Book a package, or ask for anything else, without leaving the website.
// Staff confirm the price first; payment is then by bank transfer from My account.
import { request, newRef, el, button } from './supabase.js';
import { current, asCustomer } from './auth.js';

const stage = document.getElementById('stage');
const heading = document.getElementById('request-title');
const error = document.getElementById('message');
const params = new URLSearchParams(location.search);
const id = /^[0-9a-f-]{36}$/i.test(params.get('package') || '') ? params.get('package') : '';
const about = (params.get('about') || '').slice(0, 80);
const hint = (params.get('hint') || '').slice(0, 120);

const today = new Date().toLocaleDateString('en-CA');
const day = (d) => new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const daysLeft = (d) => {
  const n = Math.round((Date.parse(d) - Date.parse(today)) / 864e5);
  return n === 0 ? 'today' : `${n} ${n === 1 ? 'day' : 'days'} left`;
};
const money = (n) => 'PKR ' + Number(n).toLocaleString('en-PK');
const field = (label, props, tag = 'input') => el('label', {}, label, el(tag, props));
const choose = (label, name, values) => el('label', {}, label, el('select', { name }, ...values.map(([value, text]) => el('option', { value }, text))));

function done(ref, signedIn) {
  heading.textContent = 'Request sent';
  error.textContent = '';
  stage.replaceChildren(progress(4), el('div', { className: 'panel-card center', role: 'status' },
    el('p', {}, 'Your reference'),
    el('p', { className: 'ref' }, ref),
    el('p', {}, signedIn
      ? 'We will check availability and add the confirmed price and our bank details under My account. Pay there and upload your receipt.'
      : 'Our team will contact you. Keep this reference to check your request under Track request.'),
    el('div', { className: 'actions middle' },
      el('a', { className: 'btn', href: signedIn ? '/account/' : '/track/' }, signedIn ? 'My account' : 'Track request'),
      el('a', { className: 'btn ghost', href: '/' }, 'Home'))));
  stage.scrollIntoView({ block: 'nearest' });
}

// Add a method here only once the office can really take it. Card needs a payment gateway first.
const METHODS = [
  { name: 'Online bank transfer', text: 'Pay from your banking app after we confirm the total, then upload the receipt in My account.', ready: true },
  { name: 'Debit or credit card', text: 'Not available yet.', ready: false },
];

// Details, then checkout, then the reference.
const progress = (step) => el('ol', { className: 'progress' }, ...['Details', 'Checkout', 'Done'].map((label, i) => {
  const li = el('li', { className: i < step - 1 ? 'done' : '' }, label);
  if (i === step - 1) li.setAttribute('aria-current', 'step');
  return li;
}));

function checkout(item, order, back, place) {
  heading.textContent = 'Checkout';
  // Some listed prices cover a whole family, so they are not multiplied by travellers.
  const perPerson = !(item.highlights || []).some((h) => /not per person/i.test(h));
  const row = (label, value) => (value ? [el('dt', {}, label), el('dd', {}, String(value))] : []);
  const methods = METHODS.map((m, i) => el('label', { className: m.ready ? 'method' : 'method off' },
    el('input', { type: 'radio', name: 'method', value: m.name, checked: i === 0, disabled: !m.ready }),
    el('span', {}, el('b', {}, m.name), el('small', {}, m.text))));
  const confirm = el('button', { className: 'btn' }, 'Place booking');
  const form = el('form', { className: 'panel-card' },
    el('h2', {}, 'Your order'),
    el('dl', { className: 'review' },
      ...row('Package', item.title),
      ...row('Date', order.date && day(order.date)),
      ...row('Travellers', order.travellers),
      ...row('Room', order.room),
      ...row('Name', order.lead),
      ...row('Mobile', order.phone),
      ...row('Email', order.email),
      ...row(perPerson ? 'Price per person' : 'Listed price', 'From ' + money(item.price))),
    perPerson
      ? el('p', { className: 'total' }, 'Estimated total ', el('b', {}, money(item.price * order.travellers)))
      : el('p', { className: 'total' }, 'This price depends on your family size. We will confirm the total.'),
    el('p', { className: 'note' }, 'This is the starting price. Room type, dates and availability can change it. Nothing is charged until you accept the confirmed total.'),
    el('h2', {}, 'Payment method'),
    ...methods,
    el('div', { className: 'actions' }, button('Back', back, 'btn ghost'), confirm));
  form.onsubmit = (e) => {
    e.preventDefault();
    place(confirm, 'Place booking', new FormData(form).get('method'));
  };
  stage.replaceChildren(progress(2), form);
  stage.scrollIntoView({ block: 'start' });
}

function draw(item, me = {}) {
  const signedIn = Boolean(current());
  const dates = (item?.departures || []).filter((d) => d >= today).sort();
  const subject = item ? item.title : about || 'Travel request';
  heading.textContent = item ? 'Book: ' + item.title : subject;
  const send = el('button', { className: 'btn' }, item ? 'Continue to checkout' : 'Send request');
  const form = el('form', { className: 'panel-card' },
    item ? el('p', {}, el('b', {}, 'From ' + money(item.price)), ' ', [item.location, item.duration].filter(Boolean).join(' · ')) : '',
    el('div', { className: 'two' },
      dates.length ? choose('Departure date', 'date', dates.map((d) => [d, day(d) + ' (' + daysLeft(d) + ')'])) : field('Travel date (if you know it)', { name: 'date', type: 'date', min: today }),
      field('Number of travellers', { name: 'travellers', type: 'number', min: 1, max: 50, value: 1, required: true }),
      item?.type === 'umrah' ? choose('Room', 'room', ['Sharing', 'Quad', 'Triple', 'Double'].map((r) => [r, r])) : '',
      field('Your full name (as on passport)', { name: 'lead', required: true, maxLength: 80, autocomplete: 'name', value: me.full_name || '' }),
      field('Mobile', { name: 'phone', type: 'tel', required: true, maxLength: 30, autocomplete: 'tel', placeholder: '03xx xxxxxxx', value: me.phone || '' }),
      field('Email (optional)', { name: 'email', type: 'email', maxLength: 120, autocomplete: 'email', value: current()?.email || '' })),
    field(item ? 'Other traveller names or notes (optional)' : 'What do you need?', { name: 'notes', rows: 3, maxLength: 600, required: !item, placeholder: hint }, 'textarea'),
        el('p', { className: 'note' }, 'Nothing is charged now.'),
    signedIn ? '' : el('p', { className: 'note' }, el('a', { href: '/account/?next=' + encodeURIComponent(location.pathname + location.search) }, 'Sign in or register'),
      ' first to pay and get your documents online. You can also send this as a guest.'),
    el('div', { className: 'actions' }, button('Back', () => (history.length > 1 ? history.back() : location.assign('/')), 'btn ghost'), send));

  const showForm = () => {
    heading.textContent = item ? 'Book: ' + item.title : subject;
    error.textContent = '';
    stage.replaceChildren(item ? progress(1) : '', form);
  };

  form.onsubmit = (e) => {
    e.preventDefault();
    error.textContent = '';
    const v = Object.fromEntries(new FormData(form));
    const order = {
      date: v.date, room: v.room, lead: v.lead.trim(), phone: v.phone.trim(), email: v.email.trim(), notes: v.notes.trim(),
      travellers: Math.min(50, Math.max(1, Number.parseInt(v.travellers, 10) || 1)),
    };
    if (!order.lead) { error.textContent = 'Enter your name.'; return; }
    if (order.phone.replace(/\D/g, '').length < 10) { error.textContent = 'Enter a mobile number with at least 10 digits.'; return; }

    const place = async (control, label, method) => {
      const lines = [
        subject,
        item && `Listed price: from ${money(item.price)}`,
        order.date && 'Date: ' + day(order.date),
        `Travellers: ${order.travellers}`,
        order.room && 'Room: ' + order.room,
        method && 'Payment method: ' + method,
        order.email && 'Email: ' + order.email,
        order.notes && 'Notes: ' + order.notes,
      ].filter(Boolean);
      error.textContent = '';
      control.disabled = true;
      control.textContent = 'Sending…';
      const ref = newRef();
      try {
        if (signedIn) {
          // "custom" makes the database wait for a staff price instead of charging the listed one.
          await asCustomer('/rest/v1/bookings', {
            method: 'POST',
            prefer: 'return=minimal',
            body: { ref, product_type: 'custom', amount: 0, product_title: subject, travel_date: order.date || null, travellers: order.travellers, lead_name: order.lead, phone: order.phone, details: { lines, product_id: item?.id || null } },
          });
        } else {
          await request('/rest/v1/quote_requests', { method: 'POST', prefer: 'return=minimal', body: { ref, name: order.lead, email: order.email || null, service: item ? 'Package' : 'Request', phone: order.phone, details: lines.join('\n') } });
        }
      } catch (problem) {
        control.disabled = false;
        control.textContent = label;
        if (signedIn && problem.status === 401) { error.textContent = 'Your sign-in expired. Please sign in again from My account.'; return; }
        error.textContent = /^(Too many requests|That request is too long)/.test(problem.message)
          ? `Not sent. ${problem.message}.` : 'Not sent. Check your connection and try again, or call us.';
        return;
      }
      done(ref, signedIn);
    };

    if (item) checkout(item, order, showForm, place);
    else place(send, 'Send request');
  };
  showForm();
}

async function start() {
  let item = null;
  if (id) {
    try {
      [item] = await request('/rest/v1/products?select=id,type,title,location,duration,price,departures,highlights&active=eq.true&id=eq.' + id);
    } catch { /* shown below */ }
    if (!item) {
      heading.textContent = 'Package not available';
      stage.replaceChildren(el('p', {}, 'This package could not be loaded. It may no longer be offered.'), el('a', { className: 'btn', href: '/tours/' }, 'See packages'));
      return;
    }
  }
  let me = {};
  if (current()) {
    try {
      const user = await asCustomer('/auth/v1/user');
      [me = {}] = await asCustomer('/rest/v1/profiles?select=full_name,phone&id=eq.' + user.id);
    } catch { /* the form still works */ }
  }
  draw(item, me);
}

start();
