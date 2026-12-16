'use client';

import React, { useRef } from 'react';
import { withCommas } from '@/lib/supabase';

interface MoneyInputProps {
  value: string;
  onChange: (formatted: string) => void;
  required?: boolean;
  ariaLabel?: string;
  placeholder?: string;
}

export function MoneyInput({ value, onChange, required, ariaLabel, placeholder }: MoneyInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={11}
      required={required}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={value}
      onBeforeInput={(e) => {
        const native = e.nativeEvent as InputEvent;
        if (native.data === '.') e.preventDefault();
      }}
      onChange={(e) => {
        const el = e.currentTarget;
        const start = el.selectionStart ?? el.value.length;
        const digitsBefore = el.value.slice(0, start).replace(/\D/g, '').length;
        const nextFormatted = withCommas(el.value);
        onChange(nextFormatted);

        requestAnimationFrame(() => {
          const target = inputRef.current;
          if (!target) return;
          let at = 0;
          for (let seen = 0; at < nextFormatted.length && seen < digitsBefore; at++) {
            if (/\d/.test(nextFormatted[at])) seen++;
          }
          target.setSelectionRange(at, at);
        });
      }}
    />
  );
}
