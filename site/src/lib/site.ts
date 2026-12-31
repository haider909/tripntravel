// The number used until the owner saves a different one in the staff portal.
// The page layout puts the saved one in globalThis.ttPhone, on the server and in the browser.
export const DEFAULT_PHONE = '+92 325 9900339';
const currentPhone = () => (globalThis as { ttPhone?: string }).ttPhone || DEFAULT_PHONE;

// A live site that forgets this setting must not fall back to the local test database,
// so only development defaults to local.
export const IS_LOCAL_MODE =
  (process.env.NEXT_PUBLIC_APP_MODE || (process.env.NODE_ENV === 'production' ? 'supabase' : 'local')) === 'local';

export function rememberPhone(phone: string): void {
  (globalThis as { ttPhone?: string }).ttPhone = phone;
}

export const SITE = {
  // Set NEXT_PUBLIC_SITE_URL to the real address once the site is online.
  url: (process.env.NEXT_PUBLIC_SITE_URL || 'https://tripntravel.pk').replace(/\/+$/, ''),
  name: 'TripnTravel.pk',
  get phone(): string {
    return currentPhone();
  },
  get phoneDigits(): string {
    return currentPhone().replace(/\D/g, '');
  },
  // For calls. `phone` above is the WhatsApp number.
  callPhone: '+92 325 9900559',
  callDigits: '923259900559',
  email: 'info@tripntravel.pk',
  // Public values for optional cloud Supabase mode. Never put secret or service_role keys here.
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://cjaezuvibjehyokogiwk.supabase.co',
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_dV4REKNm_8TS9-ONTgtopg_FZt275ck',
  address: 'Plot No. 68E, Block 2 P.E.C.H.S, Kashmir Road, Karachi',
  facebook: 'https://www.facebook.com/tripntravel.pakistan/',
  instagram: 'https://www.instagram.com/tripntravel.pakistan/',
  linkedin: 'https://www.linkedin.com/company/trip-n-travels/',
  x: 'https://x.com/tripntravelpak',
  youtube: 'https://www.youtube.com/@tripntravel.pakistan',
  tiktok: 'https://www.tiktok.com/@tripntravel.pk',
  wa: (text: string) =>
    `https://wa.me/${currentPhone().replace(/\D/g, '')}?text=${encodeURIComponent(text)}`,
};

export function localApiUrl(base: string, relPath: string): string {
  const normalized = relPath.startsWith('/') ? relPath : '/' + relPath;
  const [pathname, search] = normalized.split('?');
  const withSlash = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return `${base}${withSlash}${search ? `?${search}` : ''}`;
}

export const AIRLINES: ReadonlyArray<readonly [string, string, string]> = [
  ['PK', 'PIA', 'PIA'],
  ['PA', 'Airblue', 'ABQ'],
  ['PF', 'AirSial', 'SIF'],
  ['9P', 'Fly Jinnah', 'FJL'],
  ['ER', 'Serene Air', 'SEP'],
  ['EK', 'Emirates', 'UAE'],
  ['FZ', 'flydubai', 'FDB'],
  ['QR', 'Qatar Airways', 'QTR'],
  ['EY', 'Etihad', 'ETD'],
  ['SV', 'Saudia', 'SVA'],
  ['XY', 'flynas', 'KNE'],
  ['G9', 'Air Arabia', 'ABY'],
  ['TK', 'Turkish Airlines', 'THY'],
  ['GF', 'Gulf Air', 'GFA'],
  ['WY', 'Oman Air', 'OMA'],
  ['OV', 'SalamAir', 'OMS'],
  ['KU', 'Kuwait Airways', 'KAC'],
  ['J2', 'Azerbaijan Airlines', 'AHY'],
  ['RJ', 'Royal Jordanian', 'RJA'],
  ['MS', 'EgyptAir', 'MSR'],
  ['ME', 'Middle East Airlines', 'MEA'],
  ['UL', 'SriLankan', 'ALK'],
  ['TG', 'Thai Airways', 'THA'],
  ['MH', 'Malaysia Airlines', 'MAS'],
  ['CZ', 'China Southern', 'CSN'],
  ['BA', 'British Airways', 'BAW'],
  ['VS', 'Virgin Atlantic', 'VIR'],
  ['LH', 'Lufthansa', 'DLH'],
  ['KL', 'KLM', 'KLM'],
  ['AF', 'Air France', 'AFR'],
];

export function requestLink(message: string): string {
  const [subject, ...rest] = message.split('. ');
  const params = new URLSearchParams({
    about: subject.replace(/[.:]$/, ''),
    hint: rest.join('. ').replace(/:$/, ''),
  });
  return '/request/?' + params.toString();
}

export function todayIso(): string {
  // Pakistan date, also on a server that runs in UTC.
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
}

/** A saved moment, always day first and in Karachi time: 1/2/2027 reads as two different days. */
export const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'Asia/Karachi' });
export const formatDayTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' });

export function formatShortDate(d: string): string {
  return new Date(d + 'T00:00').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatWeekdayDate(d: string): string {
  return new Date(d + 'T00:00').toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function daysUntil(d: string, today: string): number {
  return Math.round((Date.parse(d) - Date.parse(today)) / 864e5);
}

export function formatPKR(n: number | string): string {
  return 'PKR ' + Number(n).toLocaleString('en-PK');
}
