// Quick request tabs and flight status. Pages work without this file.
(() => {
  // Count contact clicks once analytics is added (Google Tag Manager or gtag reads dataLayer).
  const track = (event) => (window.dataLayer = window.dataLayer || []).push({ event });
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href]');
    if (!link) return;
    if (link.href.startsWith('https://wa.me/')) track('whatsapp_click');
    else if (link.protocol === 'tel:') track('phone_click');
  });

  // Light and dark button. Without a saved choice the page follows the device.
  const themeButton = document.querySelector('[data-theme-toggle]');
  if (themeButton) {
    const device = matchMedia('(prefers-color-scheme: dark)');
    const root = document.documentElement;
    const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : device.matches);
    const icon = (shape) => '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + shape + '</svg>';
    const SUN = icon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
    const MOON = icon('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>');
    // The icon shows what a press will switch to.
    const draw = () => {
      themeButton.innerHTML = isDark() ? SUN : MOON;
      themeButton.title = isDark() ? 'Switch to light mode' : 'Switch to dark mode';
      themeButton.setAttribute('aria-label', themeButton.title);
    };
    themeButton.addEventListener('click', () => {
      root.dataset.theme = isDark() ? 'light' : 'dark';
      try { localStorage.setItem('tt-theme', root.dataset.theme); } catch { /* private browsing: lasts for this page */ }
      draw();
    });
    device.addEventListener('change', draw);
    // Other open tabs follow along.
    window.addEventListener('storage', (e) => {
      if (e.key !== 'tt-theme') return;
      if (e.newValue === 'dark' || e.newValue === 'light') root.dataset.theme = e.newValue; else delete root.dataset.theme;
      draw();
    });
    draw();
    themeButton.hidden = false;
  }

  // The header gains a shadow once the page is scrolled.
  const head = document.querySelector('.head');
  if (head) {
    const lift = () => head.classList.toggle('scrolled', window.scrollY > 8);
    window.addEventListener('scroll', lift, { passive: true });
    lift();
  }

  // Narrow screens: the links fold into a menu. Without this script they stay on show.
  const menuButton = document.querySelector('[data-menu-toggle]');
  if (head && menuButton) {
    const open = (yes) => {
      head.classList.toggle('open', yes);
      menuButton.setAttribute('aria-expanded', String(yes));
    };
    head.classList.add('has-menu');
    menuButton.hidden = false;
    menuButton.addEventListener('click', () => open(!head.classList.contains('open')));
    document.addEventListener('click', (e) => { if (!head.contains(e.target) || e.target.closest('.nav a')) open(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !head.classList.contains('open')) return;
      open(false);
      menuButton.focus();
    });
  }

  // "More" closes like a menu. In the narrow-screen menu its links are simply listed.
  const more = document.querySelector('.more-menu');
  if (more) {
    const narrow = matchMedia('(max-width:1199px)');
    const reset = () => { more.open = narrow.matches; };
    narrow.addEventListener('change', reset);
    reset();
    document.addEventListener('click', (e) => { if (!narrow.matches && !more.contains(e.target)) more.open = false; });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || narrow.matches || !more.open) return;
      more.open = false;
      more.querySelector('summary').focus();
    });
  }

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

  // Remember the English wording of each choice before any translation, so staff receive English.
  document.querySelectorAll('option').forEach((o) => { o.dataset.en = o.text; });

  // English / Urdu. Urdu is machine-translated by Google, which is loaded only when chosen.
  // Pages with personal details (booking, account, tracking, staff) have no button and never load it.
  const langButton = document.querySelector('[data-lang-toggle]');
  if (langButton) {
    let urdu = false;
    try { urdu = localStorage.getItem('tt-lang') === 'ur'; } catch { /* private browsing */ }
    const cookie = (value, expires = '') => {
      for (const domain of ['', '; domain=.' + location.hostname.replace(/^www\./, '')]) document.cookie = `googtrans=${value}; path=/${domain}${expires}`;
    };
    langButton.querySelector('span').textContent = urdu ? 'English' : 'اردو';
    langButton.title = urdu ? 'Show the page in English' : 'Read this page in Urdu (translated by Google)';
    langButton.hidden = false;
    langButton.addEventListener('click', () => {
      try { localStorage.setItem('tt-lang', urdu ? 'en' : 'ur'); } catch { return; }
      if (urdu) cookie('', '; expires=Thu, 01 Jan 1970 00:00:00 GMT');
      location.reload();
    });
    if (urdu) {
      cookie('/en/ur');
      document.documentElement.dir = 'rtl';
      // Used when the visitor does not have Jameel Noori Nastaleeq installed.
      const font = document.createElement('link');
      font.rel = 'stylesheet';
      font.href = 'https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;500;600;700&display=swap';
      document.head.append(font);
      const holder = document.createElement('div');
      holder.id = 'translator';
      holder.hidden = true;
      document.body.append(holder);
      window.ttTranslate = () => new window.google.translate.TranslateElement({ pageLanguage: 'en', includedLanguages: 'ur', autoDisplay: false }, 'translator');
      const script = document.createElement('script');
      script.src = 'https://translate.google.com/translate_a/element.js?cb=ttTranslate';
      script.onerror = () => { document.documentElement.dir = 'ltr'; };
      document.head.append(script);
    } else if (document.cookie.includes('googtrans=')) {
      cookie('', '; expires=Thu, 01 Jan 1970 00:00:00 GMT');
    }
  }

  // A page built earlier may still list a package whose last departure has now passed. Remove it,
  // and keep the type-button counts right.
  const today = new Date().toLocaleDateString('en-CA');
  document.querySelectorAll('.package[data-last]').forEach((c) => { if (c.dataset.last < today) c.remove(); });
  document.querySelectorAll('.type-filter button').forEach((b) => {
    const n = document.querySelectorAll(b.dataset.type ? `.package[data-type="${b.dataset.type}"]` : '.packages .package').length;
    b.querySelector('small').textContent = n;
    b.hidden = !n && Boolean(b.dataset.type);
  });

  // Days left until the next departure, counted on the visitor's own date so it never goes stale.
  document.querySelectorAll('.package[data-dates]').forEach((card) => {
    const next = card.dataset.dates.split(',').find((d) => d >= today);
    const badge = card.querySelector('.departs');
    if (!next || !badge) return;
    const days = Math.round((Date.parse(next) - Date.parse(today)) / 864e5);
    const left = document.createElement('p');
    left.className = days <= 14 ? 'days-left soon' : 'days-left';
    left.textContent = days === 0 ? 'Departs today' : `${days} ${days === 1 ? 'day' : 'days'} left to departure`;
    badge.after(left);
  });

  // Say what the colours mean, only where there are day counts to explain.
  document.querySelectorAll('.grid.packages').forEach((grid) => {
    if (!grid.querySelector('.days-left')) return;
    const key = document.createElement('p');
    key.className = 'days-key';
    [['soon', 'Red: leaves within 14 days, book soon'], ['later', 'Grey: more than 14 days left']].forEach(([cls, text]) => {
      const item = document.createElement('span');
      item.className = cls;
      item.textContent = text;
      key.append(item);
    });
    grid.before(key);
  });

  // Package lists: search and sort.
  const tools = document.querySelector('.package-tools');
  if (tools) {
    const grid = document.querySelector('.packages');
    const search = tools.querySelector('input');
    const sort = tools.querySelector('select');
    const count = tools.querySelector('[role="status"]');
    const none = document.querySelector('.package-none');
    const cards = [...grid.children];
    const order = {
      price: (a, b) => a.dataset.price - b.dataset.price,
      high: (a, b) => b.dataset.price - a.dataset.price,
      // Packages without a date go last.
      date: (a, b) => (a.dataset.date || '9999').localeCompare(b.dataset.date || '9999'),
    };
    const draw = () => {
      const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
      const kind = typeButtons.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.type || '';
      const shown = cards.filter((c) => !kind || c.dataset.type === kind);
      const found = shown.filter((c) => words.every((w) => c.dataset.find.includes(w))).sort(order[sort.value]);
      cards.forEach((c) => { c.hidden = !found.includes(c); });
      grid.append(...found);
      count.textContent = words.length ? `${found.length} of ${shown.length} found` : `${shown.length} packages`;
      none.hidden = found.length > 0;
    };
    // Type buttons on the all-packages page. ?type=tour in the link opens that type.
    const typeButtons = [...document.querySelectorAll('.type-filter button')];
    const pick = (b) => { typeButtons.forEach((x) => x.setAttribute('aria-pressed', String(x === b))); };
    const wanted = typeButtons.find((b) => b.dataset.type && b.dataset.type === new URLSearchParams(location.search).get('type'));
    if (wanted) pick(wanted);
    typeButtons.forEach((b) => b.addEventListener('click', () => {
      pick(b);
      const url = new URL(location.href);
      if (b.dataset.type) url.searchParams.set('type', b.dataset.type); else url.searchParams.delete('type');
      history.replaceState(null, '', url);
      draw();
    }));
    // A short list needs no controls.
    tools.hidden = cards.length < 5;
    search.addEventListener('input', draw);
    sort.addEventListener('change', draw);
    draw();
  }

  // Posters open over the page; Escape, the button or a click outside closes them.
  if (document.querySelector('[data-poster]')) {
    const viewer = document.createElement('dialog');
    viewer.className = 'poster-view';
    viewer.innerHTML = '<button type="button" class="btn">Close</button><img alt="">';
    document.body.append(viewer);
    viewer.addEventListener('click', (e) => { if (e.target.tagName !== 'IMG') viewer.close(); });
    document.addEventListener('click', (e) => {
      const link = e.target.closest('[data-poster]');
      if (!link || !viewer.showModal || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      const picture = viewer.querySelector('img');
      picture.src = link.getAttribute('href');
      picture.alt = link.querySelector('img').alt;
      viewer.showModal();
    });
  }

  // "Info" on a package card opens its details over the page (a bottom sheet on phones).
  const infoButtons = document.querySelectorAll('.package [data-info]');
  if (infoButtons.length && window.HTMLDialogElement) {
    const sheet = document.createElement('dialog');
    sheet.className = 'info-view';
    sheet.setAttribute('aria-labelledby', 'info-title');
    document.body.append(sheet);
    sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.closest('[data-close]')) sheet.close(); });
    infoButtons.forEach((button) => {
      const card = button.closest('.package');
      const details = card.querySelector('details');
      button.hidden = false;
      details.hidden = true;
      button.addEventListener('click', () => {
        const close = Object.assign(document.createElement('button'), { type: 'button', className: 'info-close', textContent: '×' });
        close.dataset.close = '';
        close.setAttribute('aria-label', 'Close');
        const title = Object.assign(document.createElement('h2'), { id: 'info-title', textContent: card.querySelector('h3').textContent });
        const body = document.createElement('div');
        body.className = 'info-body';
        card.querySelectorAll('.price, .meta, .departs, .days-left').forEach((e) => body.append(e.cloneNode(true)));
        [...details.children].filter((e) => e.tagName !== 'SUMMARY').forEach((e) => body.append(e.cloneNode(true)));
        const book = card.querySelector('.card-actions a').cloneNode(true);
        const inner = document.createElement('div');
        inner.className = 'info-inner package';
        inner.append(close, title, body, book);
        sheet.replaceChildren(inner);
        sheet.showModal();
        body.scrollTop = 0;
      });
    });
  }

  // With a mouse, resting on a poster shows the whole of it beside the card.
  if (document.querySelector('[data-poster]') && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const peek = document.createElement('div');
    peek.className = 'poster-peek';
    peek.hidden = true;
    peek.setAttribute('aria-hidden', 'true');
    peek.append(document.createElement('img'), Object.assign(document.createElement('span'), { textContent: 'Click to enlarge' }));
    document.body.append(peek);
    let timer;
    const hide = () => { clearTimeout(timer); peek.hidden = true; };
    document.querySelectorAll('[data-poster]').forEach((link) => {
      link.addEventListener('mouseenter', () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          const picture = link.querySelector('img');
          const box = link.getBoundingClientRect();
          // Size it from the poster's own shape, then put it on the side of the card with more room.
          const ratio = picture.width && picture.getAttribute('width') / picture.getAttribute('height') || 1;
          const left = box.left > innerWidth - box.right;
          const room = (left ? box.left : innerWidth - box.right) - 32;
          const width = Math.min(460, room, (innerHeight - 130) * ratio);
          if (width < 240) return;
          const height = width / ratio + 30; // room for the caption
          peek.firstChild.src = link.getAttribute('href');
          peek.style.width = width + 'px';
          peek.style.left = (left ? box.left - width - 24 : box.right + 24) + 'px';
          peek.style.top = Math.max(80, Math.min(box.top + box.height / 2 - height / 2, innerHeight - height - 16)) + 'px';
          peek.hidden = false;
        }, 400);
      });
      link.addEventListener('mouseleave', hide);
      link.addEventListener('click', hide);
    });
    addEventListener('scroll', hide, { passive: true });
  }

  // Only the home page search box has these tabs (the package type buttons look alike but are separate).
  const tabs = document.querySelector('.quote .tabs');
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

  // Flight status: a drop-down of numbers recently checked for the chosen airline (kept in this
  // browser only), and a link to that airline's live flight list.
  const status = document.getElementById('panel-status');
  const readFlights = () => {
    try { return JSON.parse(localStorage.getItem('tt-flights')) || {}; } catch { return {}; }
  };
  const showFlights = () => {
    if (!status) return;
    const { airline, recent } = status.elements;
    const code = airline.value;
    const name = airline.selectedOptions[0].textContent.replace(/\s*\(\w\w\)$/, '');
    const link = status.querySelector('[data-fleet]');
    link.href = 'https://www.flightaware.com/live/fleet/' + code;
    link.textContent = `See ${name} flights now`;
    const numbers = (readFlights()[code] || []).filter((n) => /^\d{1,4}$/.test(n));
    recent.replaceChildren(new Option('Choose a flight', ''), ...numbers.map((n) => new Option(`${name} ${n}`, n)));
    recent.closest('label').hidden = !numbers.length;
  };
  if (status) {
    status.elements.airline.addEventListener('change', () => { status.elements.number.value = ''; showFlights(); });
    status.elements.recent.addEventListener('change', (e) => { if (e.target.value) status.elements.number.value = e.target.value; });
    showFlights();
  }
  const rememberFlight = (code, number) => {
    const all = readFlights();
    all[code] = [number, ...(all[code] || []).filter((n) => n !== number)].slice(0, 6);
    try { localStorage.setItem('tt-flights', JSON.stringify(all)); } catch { /* private browsing */ }
    showFlights();
  };

  // Save the request for staff. Gives up after eight seconds.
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
        new Promise((_, reject) => setTimeout(reject, 8000)),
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
      rememberFlight(form.elements.airline.value, number);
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
        : i.tagName === 'SELECT' ? i.selectedOptions[0].dataset.en || i.selectedOptions[0].text : i.value.trim()));
    const send = form.querySelector('[type="submit"]');
    send.disabled = true;
    const ref = await saveLead(form, details);
    send.disabled = false;
    // The answer is shown under the form; the visitor stays on the website.
    let reply = form.querySelector('[role="status"]');
    if (!reply) {
      reply = document.createElement('p');
      reply.setAttribute('role', 'status');
      form.append(reply);
    }
    reply.className = ref ? 'sent' : 'error';
    reply.textContent = ref
      ? 'Request sent. Your reference is ' + ref + '. We will contact you, and you can check it under Track request.'
      : 'Not sent. Check your connection and try again, or call us.';
    if (ref) {
      track('lead_sent');
      form.reset();
    }
  }));
})();
