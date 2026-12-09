'use client';

import React, { useState } from 'react';
import { EyeIcon } from './Icons';

interface RevealablePasswordProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
}

export function RevealablePassword({ label, ...inputProps }: RevealablePasswordProps) {
  const [shown, setShown] = useState(false);

  return (
    <label>
      {label}
      <span className="pw">
        <input
          type={shown ? 'text' : 'password'}
          aria-label={label}
          {...inputProps}
        />
        <button
          type="button"
          className="eye"
          title="Hold to show password"
          aria-label="Hold to show password"
          onPointerDown={(e) => {
            e.preventDefault();
            setShown(true);
          }}
          onPointerUp={() => setShown(false)}
          onPointerLeave={() => setShown(false)}
          onPointerCancel={() => setShown(false)}
          onBlur={() => setShown(false)}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              setShown(true);
            }
          }}
          onKeyUp={() => setShown(false)}
          onContextMenu={(e) => e.preventDefault()}
        >
          <EyeIcon />
        </button>
      </span>
    </label>
  );
}
