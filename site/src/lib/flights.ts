// Live flight fares: the shape shared by the server route and the page.
import { PLACE_LISTS } from './places';

export interface Fare {
  airline: string;
  flightNumbers: string;
  /** Local airport time, "2026-12-20 08:15". */
  departs: string;
  arrives: string;
  minutes: number;
  stops: number;
  /** In rupees, as Google Flights shows it. */
  price: number;
  /** Where the plane stops and how long the wait is, in minutes. */
  via?: Array<{ code: string; name: string; minutes: number }>;
  /** The airline's logo. */
  logo?: string;
}

export interface FareReply {
  /** False until the flight price service is connected. */
  enabled: boolean;
  fares?: Fare[];
}

/** "Karachi (KHI)", "khi" or "Karachi" → "KHI". Empty when we cannot tell which airport is meant. */
export function airportCode(place: string): string {
  const text = place.trim();
  const code = /\(([A-Za-z]{3})\)/.exec(text)?.[1] ?? (/^[A-Z]{3}$/i.test(text) ? text : '');
  if (code) return code.toUpperCase();
  if (text.length < 3) return '';
  return PLACE_LISTS.air.find((p) => p.value.toLowerCase().startsWith(text.toLowerCase()))?.code ?? '';
}

/** "2026-12-20 20:15" → "8:15 PM", with "+1" when it lands on a later day than the trip starts. */
export function fareTime(time: string, startDay: string): string {
  const [day, clock = ''] = time.split(' ');
  const later = Math.round((Date.parse(day) - Date.parse(startDay)) / 86400000);
  const [hour, minute] = clock.split(':');
  const shown = minute ? `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? 'AM' : 'PM'}` : clock;
  return later > 0 ? `${shown} +${later}` : shown;
}

/** Reads back the "Chosen flight: …" line the booking page saves with a request. */
export function chosenFlight(lines: readonly string[]) {
  for (const line of lines) {
    const m = /^Chosen flight: (.+?) ((?:[A-Z0-9]{2} \d{1,4})(?:, [A-Z0-9]{2} \d{1,4})*), (.+?) → (.+?), (.+?)\. Online price when chosen: (PKR [\d,]+)$/.exec(line);
    if (m) return { airline: m[1], flightNumbers: m[2], departs: m[3], arrives: m[4], stops: m[5], price: m[6] };
  }
  return null;
}

export const fareLength = (minutes: number) => `${Math.floor(minutes / 60)}h ${minutes % 60}m`;

export const fareStops = (stops: number) => (stops === 0 ? 'Direct' : `${stops} ${stops === 1 ? 'stop' : 'stops'}`);
