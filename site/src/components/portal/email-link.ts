/** A new Gmail message, already written, for staff to check and send. */
export function emailLink(to: string | null | undefined, subject: string, body: string): string {
  const q = new URLSearchParams({ view: 'cm', fs: '1', to: to || '', su: subject, body });
  // Gmail shows "+" as a plus sign in some fields, so spaces go as %20.
  return `https://mail.google.com/mail/?${q.toString().replace(/\+/g, '%20')}`;
}

/** The customer's email as saved in a booking's lines ("Email: name@example.com"). */
export function bookingEmail(lines: string[] | undefined): string {
  for (const line of lines || []) {
    const m = /^Email:\s*(\S+@\S+)\s*$/.exec(line);
    if (m) return m[1];
  }
  return '';
}
