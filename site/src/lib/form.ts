// Shows a form error right under the field it belongs to, marks the field for screen readers,
// and moves focus there. The message goes away as soon as the person changes the field.
export function flagField(el: Element | null | undefined, message: string): void {
  if (!(el instanceof HTMLElement)) return;
  const id = `err-${el.getAttribute('name') || 'field'}`;
  el.parentElement?.querySelector('.field-error')?.remove();

  const note = document.createElement('span');
  note.className = 'field-error';
  note.id = id;
  note.textContent = message;
  el.insertAdjacentElement('afterend', note);
  el.setAttribute('aria-invalid', 'true');
  el.setAttribute('aria-describedby', id);
  el.focus();

  const clear = () => {
    note.remove();
    el.removeAttribute('aria-invalid');
    el.removeAttribute('aria-describedby');
    el.removeEventListener('input', clear);
    el.removeEventListener('change', clear);
  };
  el.addEventListener('input', clear);
  el.addEventListener('change', clear);
}
