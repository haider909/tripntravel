// The details customers pay into: how they are written, checked before saving, and read on the booking.

export const PAY_FIELDS = [
  ['bank', 'Bank name'],
  ['title', 'Account title'],
  ['account', 'Account number or IBAN'],
  ['jazzcash', 'JazzCash number'],
  ['easypaisa', 'Easypaisa number'],
  ['raast', 'Raast ID'],
] as const;

export type PayFields = Partial<Record<(typeof PAY_FIELDS)[number][0], string>>;

/** The text customers see: one line for each box that is filled in. */
export const payText = (fields: PayFields) =>
  PAY_FIELDS.filter(([key]) => fields[key]?.trim())
    .map(([key, label]) => `${label}: ${fields[key]!.trim()}`)
    .join('\n');

const squeeze = (value: string) => value.replace(/[\s-]/g, '').toUpperCase();
const isMobile = (value: string) => /^(03|\+?923|00923)\d{9}$/.test(squeeze(value));

/** A Pakistani IBAN carries two check digits, so one wrong or swapped digit shows. */
export function isPakistaniIban(value: string): boolean {
  const iban = squeeze(value);
  if (!/^PK\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(iban)) return false;
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (const d of digits) rest = (rest * 10 + Number(d)) % 97;
  return rest === 1;
}

/** What is wrong with the details, or null. Money sent to a mistyped account is hard to get back. */
export function payProblem(fields: PayFields): string | null {
  const of = (key: keyof PayFields) => fields[key]?.trim() || '';
  const account = squeeze(of('account'));
  if ((of('bank') || of('title') || account) && !(of('bank') && of('title') && account)) {
    return 'For a bank account, fill in the bank name, the account title and the account number.';
  }
  if (/^[A-Z]/.test(account)) {
    if (!isPakistaniIban(account)) return 'That IBAN is not correct. Check every letter and digit: PK and 22 more.';
  } else if (account && !/^\d{8,20}$/.test(account)) {
    return 'That account number is not correct. Use only its digits, or the IBAN.';
  }
  if (of('jazzcash') && !isMobile(of('jazzcash'))) return 'The JazzCash number must be a mobile number, like 03001234567.';
  if (of('easypaisa') && !isMobile(of('easypaisa'))) return 'The Easypaisa number must be a mobile number, like 03001234567.';
  if (of('raast') && !isMobile(of('raast')) && !isPakistaniIban(of('raast'))) return 'The Raast ID must be a mobile number or an IBAN.';
  return null;
}

export const PAY_METHODS = ['Bank transfer', 'JazzCash', 'Easypaisa', 'Raast'] as const;

/** The ways to pay that these details really offer. All of them when the text does not say. */
export function payMethodsIn(text: string, all: readonly string[]): string[] {
  const has: Record<string, RegExp> = {
    'Bank transfer': /account|iban|bank/i,
    JazzCash: /jazz\s*cash/i,
    Easypaisa: /easy\s*paisa/i,
    Raast: /raast/i,
  };
  const found = all.filter((m) => has[m]?.test(text));
  return found.length ? found : [...all];
}

/** Only the number, for the box in a bank app. */
export const accountIn = (text: string) => /^Account number or IBAN:\s*(.+)$/m.exec(text)?.[1].trim() || '';
