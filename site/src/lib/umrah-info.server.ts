// Free outside information shown on the Umrah page. If either service is down, its box is left out.

export const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;

export interface CityPrayers {
  city: string;
  times: Array<{ name: string; time: string }>;
}

/** Today's prayer times in Makkah and Madinah, from AlAdhan (Umm al-Qura method). */
export async function fetchPrayerTimes(): Promise<CityPrayers[]> {
  const date = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Riyadh' }).replaceAll('/', '-');
  try {
    return await Promise.all(
      [
        ['Makkah', 'Makkah'],
        ['Madinah', 'Medina'],
      ].map(async ([city, query]) => {
        const res = await fetch(
          `https://api.aladhan.com/v1/timingsByCity/${date}?city=${query}&country=Saudi%20Arabia&method=4`,
          { next: { revalidate: 3600 }, signal: AbortSignal.timeout(5000) },
        );
        const data = (await res.json()) as { data?: { timings?: Record<string, string> } };
        const timings = data.data?.timings;
        if (!res.ok || !timings) throw new Error('No prayer times');
        return { city, times: PRAYERS.map((name) => ({ name, time: timings[name].slice(0, 5) })) };
      }),
    );
  } catch {
    return [];
  }
}

export interface Rates {
  /** Rupees for one unit of each currency. */
  perUnit: { SAR: number; AED: number; USD: number };
  updated: string;
}

/** Today's exchange rates, from ExchangeRate-API's free service. */
export async function fetchRates(): Promise<Rates | null> {
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      next: { revalidate: 6 * 3600 },
      signal: AbortSignal.timeout(5000),
    });
    const data = (await res.json()) as { result?: string; time_last_update_unix?: number; rates?: Record<string, number> };
    const { PKR, SAR, AED } = data.rates ?? {};
    if (!res.ok || data.result !== 'success' || !PKR || !SAR || !AED || !data.time_last_update_unix) return null;
    return {
      perUnit: { SAR: PKR / SAR, AED: PKR / AED, USD: PKR },
      updated: new Date(data.time_last_update_unix * 1000).toISOString().slice(0, 10),
    };
  } catch {
    return null;
  }
}
