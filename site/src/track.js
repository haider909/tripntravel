// Track a request by reference and mobile number.
import { request, el } from './supabase.js';

// The staff portal's request statuses, in words a customer understands.
const STATUS = {
  new: 'Received. We will contact you with the fare.',
  quoted: 'Price sent. Check your WhatsApp or phone.',
  paid: 'Payment received.',
  completed: 'Completed.',
  cancelled: 'Cancelled. Message us if this is unexpected.',
};

const form = document.getElementById('track');
const out = document.getElementById('result');
const message = document.getElementById('message');

form.onsubmit = async (e) => {
  e.preventDefault();
  out.replaceChildren();
  message.textContent = '';
  try {
    const [found] = await request('/rest/v1/rpc/track_request', { method: 'POST', body: { p_ref: form.ref.value, p_phone: form.phone.value } });
    if (!found) {
      message.textContent = 'No request found with that reference and mobile number.';
      return;
    }
    out.replaceChildren(el('div', { className: 'box' },
      el('h2', {}, found.ref),
      el('p', {}, STATUS[found.status] || 'Status: ' + found.status),
      el('p', {}, 'Sent ' + new Date(found.created_at).toLocaleDateString())));
  } catch {
    message.textContent = 'We could not check right now. Please try again or message us on WhatsApp.';
  }
};
