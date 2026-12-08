// Quick request tabs, WhatsApp messages and flight status. Pages work without this file.
(() => {
  // Count contact clicks once analytics is added (Google Tag Manager or gtag reads dataLayer).
  const track = (event) => (window.dataLayer = window.dataLayer || []).push({ event });
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href]');
    if (!link) return;
    if (link.href.startsWith('https://wa.me/')) track('whatsapp_click');
    else if (link.protocol === 'tel:') track('phone_click');
  });

  const account = document.querySelector('[data-account]');
  const register = document.querySelector('[data-register]');
  const label = () => {
    const signedIn = Boolean(localStorage.getItem('tt-customer'));
    if (account) account.textContent = signedIn ? 'My account' : 'Sign in';
    if (register) register.hidden = signedIn;
  };
  label();
  window.addEventListener('storage', label);
  window.addEventListener('tt-auth', label);

  const tabs = document.querySelector('.tabs');
  if (!tabs) return;
  const panels = document.querySelectorAll('.panel');
  const show = (id) => {
    panels.forEach((p) => { p.hidden = p.id !== 'panel-' + id; });
    tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === id)));
  };
  tabs.hidden = false;
  document.querySelector('.quote').classList.add('has-tabs');
  tabs.addEventListener('click', (e) => { if (e.target.dataset.tab) show(e.target.dataset.tab); });
  show('flights');

  // Save the lead for staff. WhatsApp still opens if saving fails or is slow.
  const saveLead = async (form, details) => {
    try {
      const { request, newRef } = await import('/supabase.js');
      const ref = newRef();
      await Promise.race([
        request('/rest/v1/quote_requests', {
          method: 'POST',
          prefer: 'return=minimal',
          body: { ref, name: form.elements.lead_name.value.trim(), phone: form.elements.lead_phone.value.trim(), service: form.dataset.service, details: details.join('\n') },
        }),
        new Promise((_, reject) => setTimeout(reject, 5000)),
      ]);
      return ref;
    } catch {
      return null;
    }
  };

  panels.forEach((form) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (form.hasAttribute('data-status')) {
      const number = form.elements.number.value.replace(/\D/g, '').replace(/^0+/, '');
      if (!number) return form.elements.number.focus();
      window.open('https://www.flightaware.com/live/flight/' + form.elements.airline.value + number, '_blank', 'noopener');
      return;
    }
    // The flight form continues on the booking page.
    if (form.dataset.service === 'Flight') {
      const query = Object.fromEntries([...form.querySelectorAll('[data-label]')].map((i) => [i.name, i.value.trim()]));
      query.from = query.from || 'Karachi (KHI)';
      window.location.href = '/book/?' + new URLSearchParams(query);
      return;
    }
    const details = [...form.querySelectorAll('[data-label]')]
      .filter((i) => i.value.trim())
      .map((i) => i.dataset.label + ': ' + (i.type === 'date' ? new Date(i.value + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
        : i.tagName === 'SELECT' ? i.selectedOptions[0].text : i.value.trim()));
    const send = form.querySelector('[type="submit"]');
    send.disabled = true;
    const ref = await saveLead(form, details);
    send.disabled = false;
    const text = ['Salam TripnTravel. ' + form.dataset.service + ' request.', ...details, ...(ref ? ['Reference: ' + ref] : [])].join('\n');
    track('whatsapp_click');
    window.location.href = 'https://wa.me/923332990779?text=' + encodeURIComponent(text);
  }));
})();
