'use client';

import React, { useRef, useState } from 'react';
import { checkFile } from '@/lib/files';
import { MAX_TICKET_FILES } from '@/lib/tickets';

const sizeOf = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/** Staff send the airline's own ticket files (or a hotel voucher, visa and so on) exactly as they are. */
export function OriginalTicket({
  flight,
  replacing,
  busy,
  onSend,
}: {
  flight: boolean;
  /** The customer already has a ticket, which this one replaces. */
  replacing: boolean;
  busy: boolean;
  onSend: (files: Array<{ blob: Blob; ext: string }>) => Promise<void>;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const word = flight ? 'ticket' : 'documents';

  const add = (chosen: File[]) => {
    const problems: string[] = [];
    const next = [...files];
    for (const file of chosen) {
      if (next.some((f) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified)) continue;
      try {
        checkFile(file);
        if (next.length >= MAX_TICKET_FILES) throw new Error(`You can send up to ${MAX_TICKET_FILES} files.`);
        next.push(file);
      } catch (e) {
        problems.push(`${file.name}: ${e instanceof Error ? e.message : 'could not be added.'}`);
      }
    }
    setFiles(next);
    setError(problems.join(' '));
  };

  const open = (file: File) => {
    const address = URL.createObjectURL(file);
    window.open(address, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(address), 60000);
  };

  const send = async () => {
    setError('');
    setWorking(true);
    try {
      await onSend(files.map((file) => ({ blob: file, ext: checkFile(file) })));
      setFiles([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The files could not be sent.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="original-ticket">
      <p className="note">
        {flight
          ? 'The customer gets the files exactly as the airline made them. Check that the ticket does not show your own cost price.'
          : 'The customer gets the files exactly as they are. Check that they do not show your own cost price.'}
      </p>
      {files.length ? (
        <ul className="ticket-files">
          {files.map((file, i) => (
            <li key={`${file.name}-${file.size}-${file.lastModified}`}>
              <span>
                {file.name} <small>{sizeOf(file.size)}</small>
              </span>
              <button type="button" className="textlink mini" onClick={() => open(file)} aria-label={`Open ${file.name}`}>
                Open
              </button>
              <button
                type="button"
                className="textlink mini"
                disabled={working}
                onClick={() => setFiles(files.filter((_, at) => at !== i))}
                aria-label={`Remove ${file.name}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        aria-label={flight ? 'Ticket files' : 'Document files'}
        accept=".pdf,image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const chosen = [...(e.target.files || [])];
          e.target.value = '';
          add(chosen);
        }}
      />
      <p className="error" role="alert">
        {error}
      </p>
      <div className="actions">
        <button type="button" className={files.length ? 'btn ghost' : 'btn'} disabled={busy || working || files.length >= MAX_TICKET_FILES} onClick={() => picker.current?.click()}>
          {files.length ? 'Add another file' : 'Choose files'}
        </button>
        {files.length ? (
          <button type="button" className="btn" disabled={busy || working} onClick={() => void send()}>
            {working ? 'Please wait…' : replacing ? `Replace the ${word} and email the customer` : flight ? 'Send original ticket and confirm' : 'Send documents and confirm'}
          </button>
        ) : null}
      </div>
      <p className="note">PDF, JPG, PNG or WebP. Up to {MAX_TICKET_FILES} files, 5 MB each.</p>
    </div>
  );
}
