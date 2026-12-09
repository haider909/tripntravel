'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';

type Ask = { message: string; confirmLabel: string; danger: boolean };

type Options = { confirmLabel?: string; danger?: boolean };

/**
 * Themed replacement for window.confirm().
 *
 *   const [confirm, confirmDialog] = useConfirm();
 *   if (!(await confirm('Delete this task?'))) return;
 *   ...render {confirmDialog} once in the component's JSX.
 */
export function useConfirm(): [
  (message: string, options?: Options) => Promise<boolean>,
  React.ReactNode,
] {
  const [ask, setAsk] = useState<Ask | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const confirm = useCallback(
    (message: string, options: Options = {}) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false);
        resolver.current = resolve;
        setAsk({
          message,
          confirmLabel: options.confirmLabel || 'Delete',
          danger: options.danger !== false,
        });
      }),
    [],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (ask && dialog && !dialog.open) dialog.showModal();
  }, [ask]);

  const close = (ok: boolean) => {
    dialogRef.current?.close();
    const resolve = resolver.current;
    resolver.current = null;
    setAsk(null);
    resolve?.(ok);
  };

  const node = ask ? (
    <dialog
      ref={dialogRef}
      className="confirm"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        close(false);
      }}
    >
      <p id={titleId} className="confirm-msg">
        {ask.message}
      </p>
      <div className="confirm-actions">
        <button type="button" className="btn ghost" autoFocus onClick={() => close(false)}>
          Cancel
        </button>
        <button
          type="button"
          className={ask.danger ? 'btn danger' : 'btn'}
          onClick={() => close(true)}
        >
          {ask.confirmLabel}
        </button>
      </div>
    </dialog>
  ) : null;

  return [confirm, node];
}
