// Destination drop-downs and date fields. Inputs opt in with data-places="air", "city" or "country".
(() => {
  // City, airport code, country
  const AIR = 'Karachi KHI Pakistan|Lahore LHE Pakistan|Islamabad ISB Pakistan|Peshawar PEW Pakistan|Quetta UET Pakistan|Multan MUX Pakistan|Faisalabad LYP Pakistan|Sialkot SKT Pakistan|Skardu KDU Pakistan|Gilgit GIL Pakistan|Sukkur SKZ Pakistan|Gwadar GWD Pakistan|Jeddah JED Saudi Arabia|Madinah MED Saudi Arabia|Riyadh RUH Saudi Arabia|Dammam DMM Saudi Arabia|Dubai DXB United Arab Emirates|Sharjah SHJ United Arab Emirates|Abu Dhabi AUH United Arab Emirates|Doha DOH Qatar|Muscat MCT Oman|Bahrain BAH Bahrain|Kuwait City KWI Kuwait|Istanbul IST Turkey|Baku GYD Azerbaijan|Tashkent TAS Uzbekistan|Almaty ALA Kazakhstan|Kuala Lumpur KUL Malaysia|Bangkok BKK Thailand|Singapore SIN Singapore|Colombo CMB Sri Lanka|Male MLE Maldives|Beijing PEK China|Guangzhou CAN China|Cairo CAI Egypt|Amman AMM Jordan|Beirut BEY Lebanon|London LHR United Kingdom|Manchester MAN United Kingdom|Birmingham BHX United Kingdom|Paris CDG France|Frankfurt FRA Germany|Amsterdam AMS Netherlands|Milan MXP Italy|Rome FCO Italy|Barcelona BCN Spain|Toronto YYZ Canada|New York JFK United States|Sydney SYD Australia|Melbourne MEL Australia'
    .split('|').map((row) => {
      const [, city, code, country] = row.match(/^(.+?) ([A-Z]{3}) (.+)$/);
      return { value: `${city} (${code})`, code, note: country };
    });
  const named = (names, note) => names.split('|').map((value) => ({ value, code: '', note }));
  const LISTS = {
    air: AIR,
    city: [...named('Makkah|Madinah', 'Saudi Arabia'), ...named('Hunza|Swat|Naran', 'Pakistan'), ...AIR.map((p) => ({ ...p, value: p.value.replace(/ \(.*/, '') })).filter((p) => p.value !== 'Madinah')],
    country: [...new Set(AIR.map((p) => p.note).filter((c) => c !== 'Pakistan'))].map((value) => ({ value, code: '', note: '' })),
  };

  const matches = (list, typed) => {
    const q = typed.trim().toLowerCase();
    if (!q) return list;
    // Airport code first, then names that start with the text, then anything containing it.
    const rank = (p) => (p.code.toLowerCase() === q ? 0 : p.value.toLowerCase().startsWith(q) ? 1 : `${p.value} ${p.note}`.toLowerCase().includes(q) ? 2 : 3);
    return list.filter((p) => rank(p) < 3).sort((a, b) => rank(a) - rank(b));
  };

  document.querySelectorAll('input[data-places]').forEach((input, n) => {
    const list = LISTS[input.dataset.places];
    const box = document.createElement('ul');
    box.className = 'places';
    box.id = 'places-' + n;
    box.setAttribute('role', 'listbox');
    box.hidden = true;
    input.setAttribute('aria-label', input.parentElement.textContent.trim());
    Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': box.id, autocomplete: 'off' })
      .forEach(([k, v]) => input.setAttribute(k, v));
    input.after(box);

    let found = [];
    let active = 0;
    const close = () => { box.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
    const pick = (place) => {
      input.value = place.value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      close();
    };
    const mark = (i) => {
      active = i < -1 ? found.length - 1 : i >= found.length ? 0 : i;
      [...box.children].forEach((li, j) => li.setAttribute('aria-selected', String(j === active)));
      if (active < 0) return input.removeAttribute('aria-activedescendant');
      box.children[active].scrollIntoView({ block: 'nearest' });
      input.setAttribute('aria-activedescendant', box.children[active].id);
    };
    const open = (typed) => {
      found = matches(list, typed);
      if (!found.length) return close(); // other places can still be typed in
      box.replaceChildren(...found.map((p, i) => {
        const li = document.createElement('li');
        li.id = `${box.id}-${i}`;
        li.setAttribute('role', 'option');
        const note = document.createElement('small');
        note.textContent = p.note;
        li.append(p.value, note);
        li.onmousedown = (e) => e.preventDefault(); // keep focus in the input
        li.onclick = (e) => { e.preventDefault(); pick(p); };
        return li;
      }));
      box.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      // Highlight the best match when typing; otherwise only the value already in the field.
      mark(typed.trim() ? 0 : found.findIndex((p) => p.value === input.value));
    };

    input.addEventListener('focus', () => { input.select(); open(''); });
    input.addEventListener('click', () => { if (box.hidden) open(''); });
    input.addEventListener('input', (e) => { if (e.isTrusted) open(input.value); });
    input.addEventListener('keydown', (e) => {
      if (box.hidden) { if (e.key === 'ArrowDown') { e.preventDefault(); open(''); } return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mark(active + (e.key === 'ArrowDown' ? 1 : -1)); }
      else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(found[active]); }
      else if (e.key === 'Tab' && active >= 0) pick(found[active]);
      else if (e.key === 'Escape') close();
    });
    input.addEventListener('blur', () => {
      const exact = list.find((p) => p.code && p.code.toLowerCase() === input.value.trim().toLowerCase());
      if (exact) pick(exact);
      close();
    });
  });

  // Dates: no past days, and the calendar opens wherever the field is clicked.
  const iso = (d) => d.toLocaleDateString('en-CA');
  document.querySelectorAll('input[type=date]').forEach((input) => {
    input.min = iso(new Date());
    input.addEventListener('click', () => { try { input.showPicker(); } catch { /* older browsers use the icon */ } });
  });
  document.querySelectorAll('form').forEach((form) => {
    const { trip, depart, back } = form.elements;
    if (!trip || !depart || !back) return;
    const sync = (e) => {
      if (e?.target.name === 'trip' && trip.value === 'oneway') back.value = '';
      back.closest('label').hidden = trip.value !== 'return';
      back.min = depart.value || iso(new Date());
      if (back.value && back.value < back.min) back.value = '';
      back.required = trip.value === 'return';
    };
    form.addEventListener('input', sync);
    form.addEventListener('reset', () => setTimeout(sync));
    sync();
  });
  document.querySelectorAll('[data-days]').forEach((chip) => chip.addEventListener('click', () => {
    const input = chip.closest('form').elements.depart;
    const day = new Date();
    day.setDate(day.getDate() + Number(chip.dataset.days));
    input.value = iso(day);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }));
})();