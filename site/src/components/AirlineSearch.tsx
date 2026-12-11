'use client';

import { useId, useState } from 'react';

export interface AirlineChoice {
  name: string;
  /** Shown on the right of the row, like the airline's lowest price. */
  note: string;
  /** The short name people type, like "PIA". */
  short?: string;
}

/** A small search box with the same dropdown as From and To. Empty means every airline. */
export function AirlineSearch({
  value,
  onChange,
  choices,
}: {
  value: string;
  onChange: (next: string) => void;
  choices: readonly AirlineChoice[];
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [active, setActive] = useState(-1);

  // While typing the list narrows; just opening it shows everything, so another airline is one tap away.
  const typed = typing ? value.trim().toLowerCase() : '';
  const rows = [
    ...(typed ? [] : [{ name: 'All airlines', note: '' }]),
    ...choices.filter((c) => `${c.name} ${c.short ?? ''}`.toLowerCase().includes(typed)),
  ];
  const shown = open && rows.length > 0;

  const show = () => {
    setOpen(true);
    setTyping(false);
    setActive(-1);
  };
  const pick = (name: string) => {
    onChange(name === 'All airlines' ? '' : name);
    setOpen(false);
  };

  return (
    <label className="fare-search">
      Search airline
      <input
        value={value}
        placeholder="All airlines"
        role="combobox"
        aria-label="Search airline"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={listId}
        aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        onFocus={(e) => {
          e.currentTarget.select();
          show();
        }}
        onClick={() => {
          if (!open) show();
        }}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setTyping(true);
          setActive(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) show();
            else if (rows.length) {
              const step = e.key === 'ArrowDown' ? 1 : -1;
              setActive((active < 0 && step < 0 ? rows.length - 1 : active + step + rows.length) % rows.length);
            }
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (shown && rows[active]) pick(rows[active].name);
            else setOpen(false);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
      />
      <ul className="places" id={listId} role="listbox" hidden={!shown}>
        {rows.map((row, i) => (
          <li
            key={row.name}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.preventDefault();
              pick(row.name);
            }}
          >
            {row.name}
            <small>{row.note}</small>
          </li>
        ))}
      </ul>
    </label>
  );
}
