'use client';

import React, { useId, useState } from 'react';

// A drop-down that looks like the airport list, for a short set of fixed choices.
export function ListSelect({
  label,
  name,
  options,
  value,
  onChange,
}: {
  label: string;
  name: string;
  options: string[];
  value: string;
  onChange: (next: string) => void;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const show = () => {
    setActive(Math.max(0, options.indexOf(value)));
    setOpen(true);
  };
  const pick = (option: string) => {
    onChange(option);
    setOpen(false);
  };
  const move = (step: number) => {
    const next = (active + step + options.length) % options.length;
    setActive(next);
    document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <label>
      {label}
      <button
        type="button"
        className="list-select"
        role="combobox"
        aria-label={`${label}: ${value}`}
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (open) move(e.key === 'ArrowDown' ? 1 : -1);
            else show();
          } else if (open && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            pick(options[active]);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
      >
        {value}
      </button>
      <input type="hidden" name={name} data-label={label} value={value} />
      <ul className="places" id={listId} role="listbox" hidden={!open}>
        {options.map((option, i) => (
          <li
            key={option}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.preventDefault();
              pick(option);
            }}
          >
            {option}
          </li>
        ))}
      </ul>
    </label>
  );
}
