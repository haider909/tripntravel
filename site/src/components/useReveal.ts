'use client';

import { useEffect, type RefObject } from 'react';

/** Scrolls a message (error, result) into view whenever its content changes to something non-empty. */
export function useRevealOnChange(ref: RefObject<HTMLElement | null>, value: unknown) {
  useEffect(() => {
    if (!value) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ref.current?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  }, [ref, value]);
}
