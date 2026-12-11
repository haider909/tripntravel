'use client';

import React, { useId, useRef, useState } from 'react';
import { matchPlaces, type PlaceKind, type PlaceOption } from '@/lib/places';
import { samePlace } from '@/lib/trip';

interface PlacesInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue'> {
  kind: PlaceKind;
  label: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (next: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  /** A place already used in the other box, left out of the list. */
  exclude?: string;
}

export function PlacesInput({
  kind,
  label,
  value,
  defaultValue,
  onValueChange,
  inputRef,
  exclude,
  onChange,
  onFocus,
  onClick,
  onBlur,
  onKeyDown,
  ...rest
}: PlacesInputProps) {
  const listId = useId();
  const internalRef = useRef<HTMLInputElement>(null);
  const ref = inputRef || internalRef;

  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<PlaceOption[]>([]);
  const [active, setActive] = useState(0);

  const openList = (typed: string) => {
    const matches = matchPlaces(kind, typed).filter((p) => !exclude || !samePlace(p.value, exclude));
    if (!matches.length) {
      setOpen(false);
      setFound([]);
      return;
    }
    const currentVal = ref.current?.value ?? '';
    setFound(matches);
    setOpen(true);
    setActive(typed.trim() ? 0 : matches.findIndex((p) => p.value === currentVal));
  };

  const closeList = () => {
    setOpen(false);
  };

  const pick = (place: PlaceOption) => {
    if (ref.current) {
      ref.current.value = place.value;
    }
    onValueChange?.(place.value);
    closeList();
  };

  const moveMark = (nextIdx: number) => {
    const wrapped =
      nextIdx < -1 ? found.length - 1 : nextIdx >= found.length ? 0 : nextIdx;
    setActive(wrapped);
    if (wrapped >= 0) {
      document.getElementById(`${listId}-${wrapped}`)?.scrollIntoView({ block: 'nearest' });
    }
  };

  return (
    <label>
      {label}
      <input
        ref={ref}
        value={value}
        defaultValue={defaultValue}
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        onFocus={(e) => {
          e.currentTarget.select();
          openList('');
          onFocus?.(e);
        }}
        onClick={(e) => {
          if (!open) openList('');
          onClick?.(e);
        }}
        onChange={(e) => {
          onValueChange?.(e.target.value);
          onChange?.(e);
          openList(e.target.value);
        }}
        onKeyDown={(e) => {
          if (!open) {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              openList('');
            }
            onKeyDown?.(e);
            return;
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            moveMark(active + (e.key === 'ArrowDown' ? 1 : -1));
          } else if (e.key === 'Enter' && active >= 0 && found[active]) {
            e.preventDefault();
            pick(found[active]);
          } else if (e.key === 'Tab' && active >= 0 && found[active]) {
            pick(found[active]);
          } else if (e.key === 'Escape') {
            closeList();
          }
          onKeyDown?.(e);
        }}
        onBlur={(e) => {
          const typed = e.currentTarget.value.trim().toLowerCase();
          const exact = matchPlaces(kind, '').find(
            (p) => p.code && p.code.toLowerCase() === typed,
          );
          if (exact) pick(exact);
          closeList();
          onBlur?.(e);
        }}
        {...rest}
      />
      <ul className="places" id={listId} role="listbox" hidden={!open}>
        {found.map((place, i) => (
          <li
            key={`${place.value}-${i}`}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.preventDefault();
              pick(place);
            }}
          >
            {place.value}
            <small>{place.note}</small>
          </li>
        ))}
      </ul>
    </label>
  );
}
