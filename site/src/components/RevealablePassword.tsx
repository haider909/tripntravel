'use client';

import React, { useEffect, useRef, useState } from 'react';
import { EyeIcon } from './Icons';

interface RevealablePasswordProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
}

export function RevealablePassword({ label, ...inputProps }: RevealablePasswordProps) {
  const [shown, setShown] = useState(false);
  const box = useRef<HTMLInputElement>(null);

  // Hidden again when the form is sent, so the browser still offers to save the password.
  useEffect(() => {
    const form = box.current?.form;
    const hide = () => setShown(false);
    form?.addEventListener('submit', hide);
    return () => form?.removeEventListener('submit', hide);
  }, []);

  return (
    <label>
      {label}
      <span className="pw">
        <input
          ref={box}
          type={shown ? 'text' : 'password'}
          aria-label={label}
          {...inputProps}
        />
        <button
          type="button"
          className="eye"
          title={shown ? "Hide password" : "Show password"}
          aria-label="Show password"
          aria-pressed={shown}
          onClick={() => setShown((v) => !v)}
        >
          <EyeIcon />
        </button>
      </span>
    </label>
  );
}
