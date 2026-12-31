'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatPKR, formatShortDate, todayIso } from '@/lib/site';
import { monthLabel } from '@/lib/packages';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// 269999 → "270k": short enough to sit under a day number.
const shortPrice = (price: number) => (price >= 1000 ? `${Math.round(price / 1000)}k` : String(price));

function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** The date `n` days after another, both as year-month-day. */
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}

/**
 * One month of days. Days that can be chosen are buttons; a price shows under them when given.
 * With a start and an end, a band runs across the days from one till the other.
 */
export function CalendarMonth({
  month,
  onMonth,
  first,
  last,
  chosen,
  isOpen,
  onPick,
  price,
  from = '',
  till = '',
  onHover,
}: {
  /** The month on screen, as year-month. */
  month: string;
  onMonth: (month: string) => void;
  first: string;
  last: string;
  chosen: string;
  isOpen: (date: string) => boolean;
  onPick: (date: string) => void;
  price?: number;
  from?: string;
  till?: string;
  onHover?: (date: string) => void;
}) {
  const span = from && till && from < till;
  const band = (date: string) =>
    !span || date < from || date > till ? '' : date === from ? ' band start' : date === till ? ' band end' : ' band';
  const edge = (date: string) => (date === chosen || (span && (date === from || date === till)) ? ' edge' : '');
  const [year, m] = month.split('-').map(Number);
  const blanks = (new Date(Date.UTC(year, m - 1, 1)).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const today = todayIso();

  return (
    <div className="cal">
      <div className="cal-head">
        <button type="button" onClick={() => onMonth(addMonths(month, -1))} disabled={month <= first} aria-label="Earlier month">
          ‹
        </button>
        <b aria-live="polite">{monthLabel(month)}</b>
        <button type="button" onClick={() => onMonth(addMonths(month, 1))} disabled={month >= last} aria-label="Later month">
          ›
        </button>
      </div>
      <div className="cal-grid" onPointerLeave={() => onHover?.('')}>
        {WEEKDAYS.map((d) => (
          <span key={d} className="cal-weekday" aria-hidden="true">
            {d}
          </span>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`blank${i}`} />
        ))}
        {Array.from({ length }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`;
          return isOpen(date) ? (
            <button
              key={date}
              type="button"
              className={`cal-day open${date === today ? ' today' : ''}${band(date)}${edge(date)}`}
              aria-pressed={chosen === date}
              aria-label={price ? `${formatShortDate(date)}, ${formatPKR(price)}` : formatShortDate(date)}
              onClick={() => onPick(date)}
              onPointerEnter={() => onHover?.(date)}
            >
              <span>{i + 1}</span>
              {price ? <small>{shortPrice(price)}</small> : null}
            </button>
          ) : (
            <span key={date} className={`cal-day${band(date)}${edge(date)}`}>
              <span>{i + 1}</span>
            </span>
          );
        })}
      </div>
      {span ? (
        <p className="cal-span">
          <b>{formatShortDate(from)}</b> till <b>{formatShortDate(till)}</b>
        </p>
      ) : null}
    </div>
  );
}

/**
 * A date field that opens the calendar above. It keeps a real input underneath, so forms
 * read the value (year-month-day) and check "required" as they would with a date input.
 */
export function DateField({
  name,
  value,
  defaultValue = '',
  onChange,
  min,
  required,
  dates,
  price,
  from,
  till,
  days,
  onRange,
  mustReturn,
  placeholder = 'Choose date',
  'data-label': dataLabel,
}: {
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (date: string) => void;
  min?: string;
  required?: boolean;
  /** When given, only these days can be chosen. */
  dates?: string[];
  price?: number;
  /** This field picks the end of a trip that starts on this day. */
  from?: string;
  /** This field picks the start of a trip that ends on this day. */
  till?: string;
  /** This field picks the start of a trip this many days long. */
  days?: number;
  /** Both ends are chosen in this one calendar: first tap departs, second tap returns. */
  onRange?: (start: string, end: string) => void;
  /** With onRange: the trip always has a return, so "one way" is not offered. */
  mustReturn?: boolean;
  placeholder?: string;
  'data-label'?: string;
}) {
  const [own, setOwn] = useState(defaultValue);
  const current = value ?? own;
  const [month, setMonth] = useState('');
  const [hover, setHover] = useState('');
  const [returning, setReturning] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const open = month !== '';

  useEffect(() => {
    if (open && !dialogRef.current?.open) dialogRef.current?.showModal();
  }, [open]);

  // A date set from here fires no event of its own, and form error messages wait for one to go away.
  useEffect(() => {
    if (current) inputRef.current?.dispatchEvent(new Event('change'));
  }, [current]);

  // form.reset() does not reach React state, so follow it by hand.
  useEffect(() => {
    const form = inputRef.current?.form;
    const reset = () => setOwn(defaultValue);
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, [defaultValue]);

  const pick = (date: string) => {
    setHover('');
    if (onRange) {
      // The calendar stays open so the line from one date till the other can be seen.
      if (returning && date > current) {
        onRange(current, date);
        setReturning(false);
      } else {
        onRange(date, '');
        setReturning(true);
      }
      return;
    }
    setOwn(date);
    onChange?.(date);
    setMonth('');
    buttonRef.current?.focus();
  };

  const show = () => {
    setReturning(false);
    setMonth((current || dates?.[0] || min || todayIso()).slice(0, 7));
  };
  const thisMonth = todayIso().slice(0, 7);
  const first = dates?.[0]?.slice(0, 7) ?? min?.slice(0, 7) ?? addMonths(thisMonth, -24);
  const last = dates?.[dates.length - 1]?.slice(0, 7) ?? addMonths(thisMonth, 24);
  // While the pointer is over a day, show what the trip would look like if it were chosen.
  const aim = hover || current;
  let spanFrom = from || (till || days ? aim : '');
  let spanTill = from ? aim : till || (days && aim ? addDays(aim, days - 1) : '');
  if (onRange) {
    spanFrom = current;
    spanTill = returning ? hover : (till ?? '');
  }

  return (
    <span className="datefield">
      <button ref={buttonRef} type="button" className={`datefield-btn${current ? '' : ' empty'}`} onClick={show}>
        <span>{current ? formatShortDate(current) : placeholder}</span>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
      </button>
      <input
        ref={inputRef}
        className="datefield-value"
        name={name}
        data-label={dataLabel}
        value={current}
        required={required}
        onChange={() => {}}
        onFocus={() => buttonRef.current?.focus()}
        tabIndex={-1}
        aria-hidden="true"
      />
      {open
        ? // Outside the <label>, so a tap inside the calendar is not passed back to the field.
          createPortal(
            <dialog
              ref={dialogRef}
              className="cal-dialog"
              aria-label="Choose a date"
              onClose={() => setMonth('')}
              onClick={(e) => {
                if (e.target === e.currentTarget) setMonth('');
              }}
            >
              <div className="price-cal">
                <CalendarMonth
                  month={month}
                  onMonth={setMonth}
                  first={first}
                  last={last}
                  chosen={current}
                  isOpen={(d) => (dates ? dates.includes(d) : !min || d >= min)}
                  onPick={pick}
                  price={price}
                  from={spanFrom}
                  till={spanTill}
                  onHover={dates ? undefined : setHover}
                />
                <div className="cal-foot">
                  {onRange ? (
                    <span role="status">
                      {returning ? 'Now tap your return date' : till ? '' : 'Tap your departure date'}
                    </span>
                  ) : null}
                  {!required && current ? (
                    <button type="button" className="textlink mini" onClick={() => pick('')}>
                      Clear
                    </button>
                  ) : null}
                  <button type="button" className="btn cal-done" onClick={() => setMonth('')}>
                    {!onRange || (returning && mustReturn) ? 'Close' : returning ? 'Done, one way' : 'Done'}
                  </button>
                </div>
              </div>
            </dialog>,
            document.body,
          )
        : null}
    </span>
  );
}
