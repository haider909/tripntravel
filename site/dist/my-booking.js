// One booking in the customer's account: choose a flight, pay, get the ticket.
import { el, button } from './supabase.js';
import { current, asCustomer } from './auth.js';
import { checkFile, upload, download } from './files.js';

const STATUS = {
  quote_requested: 'Waiting for our price',
  pending_payment: 'Waiting for your payment',
  payment_review: 'Checking your payment',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
};
const money = (n) => 'PKR ' + Number(n).toLocaleString('en-PK');
const note = (text) => el('p', { className: 'note' }, text);

// offer may be missing: staff have not sent one yet. reload() redraws the list.
export function bookingCard(booking, offer, reload) {
  const error = el('p', { className: 'error', role: 'alert' });
  const act = async (control, action) => {
    error.textContent = '';
    control.disabled = true;
    try {
      await action();
      await reload();
    } catch (e) {
      error.textContent = e.message;
      control.disabled = false;
    }
  };

  const open = ['quote_requested', 'pending_payment'].includes(booking.status);
  const options = offer?.options || [];
  const optionList = open && options.length ? el('div', { className: 'offers' },
    el('h4', {}, booking.product_type === 'flight' ? 'Choose your flight' : 'Confirm your price'),
    ...options.map((o, i) => {
      const chosen = booking.status === 'pending_payment' && offer.chosen === i;
      const pick = button(chosen ? 'Chosen' : 'Choose', () => act(pick, () => asCustomer('/rest/v1/rpc/choose_option', { method: 'POST', body: { p_booking: booking.id, p_index: i } })), chosen ? 'btn' : 'btn ghost');
      pick.disabled = chosen;
      return el('div', { className: chosen ? 'offer on' : 'offer' }, el('span', { className: 'pre' }, o.text), el('b', {}, money(o.price)), pick);
    })) : null;

  let payment = null;
  if (booking.status === 'pending_payment' && booking.amount > 0) {
    const file = el('input', { type: 'file', accept: '.pdf,image/jpeg,image/png,image/webp' });
    const send = button('Send receipt', () => act(send, async () => {
      const chosenFile = file.files[0];
      const ext = checkFile(chosenFile);
      const user = await asCustomer('/auth/v1/user'); // also renews an expired sign-in
      const path = `${user.id}/receipts/${booking.ref}-${Date.now()}.${ext}`;
      await upload(current().token, path, chosenFile);
      await asCustomer('/rest/v1/rpc/submit_receipt', { method: 'POST', body: { p_booking: booking.id, p_path: path, p_method: 'Bank transfer' } });
    }));
    payment = el('div', { className: 'pay' },
      el('h4', {}, 'Pay ' + money(booking.amount) + ' by bank transfer'),
      el('p', { className: 'pre' }, offer?.payment_instructions || 'Contact us for our bank details.'),
      el('label', {}, 'Upload your payment receipt (PDF or photo, up to 5 MB)', file),
      send);
  }

  let ticket = null;
  if (booking.status === 'confirmed' && offer?.ticket_path) {
    const get = button(booking.product_type === 'flight' ? 'Download e-ticket' : 'Download your documents', async () => {
      error.textContent = '';
      try {
        await asCustomer('/auth/v1/user');
        await download(current().token, offer.ticket_path);
      } catch (e) { error.textContent = e.message; }
    });
    ticket = el('p', {}, get);
  }

  return el('article', { className: 'panel-card' },
    el('h3', {}, booking.product_title),
    el('p', {}, el('span', { className: 'badge' }, STATUS[booking.status] || booking.status)),
    el('p', { className: 'pre' }, (booking.details?.lines || []).join('\n')),
    booking.amount > 0 && booking.status !== 'pending_payment' ? el('p', {}, el('b', {}, 'Price: ' + money(booking.amount))) : null,
    optionList,
    payment,
    booking.status === 'payment_review' ? el('p', {}, 'We have your receipt and will confirm once the payment is checked.') : null,
    ticket,
    error,
    note(`Reference ${booking.ref} · sent ${new Date(booking.created_at).toLocaleDateString()}`));
}
