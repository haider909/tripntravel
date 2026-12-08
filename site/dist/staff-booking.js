// One booking in the staff portal: send flight options, check the receipt, issue the ticket.
import { el, button } from './supabase.js';
import { checkFile, upload, download } from './files.js';

const STATUSES = ['quote_requested', 'pending_payment', 'payment_review', 'confirmed', 'cancelled'];

// A whole-rupee box that shows commas while typing. Read it with amountOf().
export const amountOf = (input) => Number(input.value.replace(/\D/g, ''));
const withCommas = (text) => {
  const digits = String(text).split('.')[0].replace(/\D/g, '');
  return digits ? Number(digits).toLocaleString('en-US') : '';
};
export function moneyInput(value) {
  const input = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', value: withCommas(value), maxLength: 11 }); // up to 999,999,999
  // No decimals: otherwise "1500.50" would turn into 150,050.
  input.addEventListener('beforeinput', (e) => { if (e.data === '.') e.preventDefault(); });
  input.addEventListener('input', () => {
    // Keep the cursor after the same digit once commas move.
    const before = input.value.slice(0, input.selectionStart).replace(/\D/g, '').length;
    input.value = withCommas(input.value);
    let at = 0;
    for (let seen = 0; at < input.value.length && seen < before; at++) if (/\d/.test(input.value[at])) seen++;
    input.setSelectionRange(at, at);
  });
  return input;
}

// tools: { change, db, log, run, redraw, token() }. offer is null until one is saved;
// offersReady is false until database/booking-offers.sql has been run.
export function staffBookingCard(booking, offer, offersReady, lastInstructions, tools) {
  const { change, db, log, run, redraw } = tools;
  const saveOffer = async (fields) => {
    const rows = await db('booking_offers?on_conflict=booking_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: { booking_id: booking.id, ...fields, updated_at: new Date().toISOString() },
    });
    if (!rows.length) throw new Error('Nothing was saved. You may not have permission.');
  };
  const update = (fields) => change('bookings?id=eq.' + booking.id, 'PATCH', fields);

  const status = el('select', { ariaLabel: 'Status' }, ...STATUSES.map((s) => el('option', { value: s }, s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' '))));
  status.value = booking.status;
  const price = moneyInput(booking.amount);
  // The price is the total for the whole booking. This updates as it is typed.
  const sum = el('p', { className: 'note' });
  const pkr = (n) => 'PKR ' + Math.round(n).toLocaleString('en-PK');
  const calculate = () => {
    const total = amountOf(price);
    const people = Math.max(1, booking.travellers);
    sum.textContent = `Total ${pkr(total)}` + (people > 1 ? ` · ${pkr(total / people)} per traveller (${people})` : '');
  };
  price.addEventListener('input', calculate);
  calculate();

  const parts = [
    el('h3', {}, `${booking.ref} · ${booking.product_title}`),
    el('p', {}, `${booking.lead_name} · ${booking.phone} · ${booking.travellers} traveller(s)`),
    el('p', { className: 'pre' }, booking.details?.lines ? booking.details.lines.join('\n') : booking.travel_date || ''),
    el('p', { className: 'note' }, 'Received ' + new Date(booking.created_at).toLocaleString()),
  ];

  if (booking.receipt_path) {
    parts.push(el('p', {}, button('Download payment receipt', () => run(async () => download(await tools.token(), booking.receipt_path)), 'btn ghost')));
  }

  if (offersReady && ['quote_requested', 'pending_payment'].includes(booking.status)) {
    const rows = [0, 1, 2].map((i) => ({
      text: el('textarea', { rows: 2, maxLength: 300, value: offer?.options?.[i]?.text || '', placeholder: booking.product_type === 'flight' ? 'Airline, flight, times, baggage' : 'What this price covers' }),
      price: moneyInput(offer?.options?.[i]?.price || ''),
    }));
    const instructions = el('textarea', { rows: 3, maxLength: 600, value: offer?.payment_instructions || lastInstructions, placeholder: 'Bank name, account title, account number' });
    parts.push(el('details', { className: 'staff-offer', open: !offer },
      el('summary', {}, offer ? `${booking.product_type === 'flight' ? 'Flight options' : 'Price'} sent${offer.chosen === null ? '' : ` · customer chose option ${offer.chosen + 1}`}` : booking.product_type === 'flight' ? 'Send flight options' : 'Send price and bank details'),
      ...rows.map((r, i) => el('div', { className: 'offer-edit' }, el('label', {}, `Option ${i + 1}`, r.text), el('label', {}, 'Total price (PKR)', r.price))),
      el('label', {}, 'How to pay (shown to this customer only)', instructions),
      button('Send options to customer', () => run(async () => {
        const options = rows.filter((r) => r.text.value.trim() || r.price.value).map((r) => ({ text: r.text.value.trim(), price: amountOf(r.price) }));
        if (!options.length || options.some((o) => !o.text || !(o.price > 0))) throw new Error('Each option needs a description and a price.');
        await saveOffer({ options, payment_instructions: instructions.value.trim(), chosen: null });
        // New options replace any earlier choice.
        await update({ status: 'quote_requested', amount: 0 });
        await log(booking.product_type === 'flight' ? 'flight options sent' : 'price sent', booking.ref);
        await tools.finishTasks(booking.ref, 'options_sent');
        await redraw();
      }))));
  }

  if (offersReady && ['payment_review', 'confirmed'].includes(booking.status)) {
    const file = el('input', { type: 'file', accept: '.pdf,image/jpeg,image/png,image/webp' });
    parts.push(el('div', { className: 'pay' },
      el('label', {}, offer?.ticket_path ? 'Replace the e-ticket' : 'E-ticket (after you have checked the payment)', file),
      button('Upload ticket and confirm', () => run(async () => {
        const ext = checkFile(file.files[0]);
        const path = `${booking.user_id}/tickets/${booking.ref}-${Date.now()}.${ext}`;
        await upload(await tools.token(), path, file.files[0]);
        await saveOffer({ ticket_path: path });
        await update({ status: 'confirmed' });
        await log('e-ticket uploaded', booking.ref);
        await tools.finishTasks(booking.ref, 'confirmed');
        await redraw();
      }))));
  }

  parts.push(el('div', { className: 'row' },
    el('label', {}, 'Status', status),
    el('label', {}, 'Price (PKR)', price),
    button('Save', () => run(async () => {
      await update({ status: status.value, amount: amountOf(price) });
      await log('booking status: ' + status.value, booking.ref);
      await tools.finishTasks(booking.ref, status.value);
      await redraw();
    }))), sum);

  return el('article', { className: 'box' }, ...parts);
}
