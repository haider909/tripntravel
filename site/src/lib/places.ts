export type PlaceKind = 'air' | 'city' | 'country';

export interface PlaceOption {
  value: string;
  code: string;
  note: string;
}

const AIR_ROWS =
  'Karachi KHI Pakistan|Lahore LHE Pakistan|Islamabad ISB Pakistan|Peshawar PEW Pakistan|Quetta UET Pakistan|Multan MUX Pakistan|Faisalabad LYP Pakistan|Sialkot SKT Pakistan|Skardu KDU Pakistan|Gilgit GIL Pakistan|Sukkur SKZ Pakistan|Gwadar GWD Pakistan|Jeddah JED Saudi Arabia|Madinah MED Saudi Arabia|Riyadh RUH Saudi Arabia|Dammam DMM Saudi Arabia|Dubai DXB United Arab Emirates|Sharjah SHJ United Arab Emirates|Abu Dhabi AUH United Arab Emirates|Doha DOH Qatar|Muscat MCT Oman|Bahrain BAH Bahrain|Kuwait City KWI Kuwait|Istanbul IST Turkey|Baku GYD Azerbaijan|Tashkent TAS Uzbekistan|Almaty ALA Kazakhstan|Kuala Lumpur KUL Malaysia|Bangkok BKK Thailand|Singapore SIN Singapore|Colombo CMB Sri Lanka|Male MLE Maldives|Beijing PEK China|Guangzhou CAN China|Cairo CAI Egypt|Amman AMM Jordan|Beirut BEY Lebanon|London LHR United Kingdom|Manchester MAN United Kingdom|Birmingham BHX United Kingdom|Paris CDG France|Frankfurt FRA Germany|Amsterdam AMS Netherlands|Milan MXP Italy|Rome FCO Italy|Barcelona BCN Spain|Toronto YYZ Canada|New York JFK United States|Sydney SYD Australia|Melbourne MEL Australia';

const AIR: PlaceOption[] = AIR_ROWS.split('|').map((row) => {
  const match = row.match(/^(.+?) ([A-Z]{3}) (.+)$/);
  if (!match) return { value: row, code: '', note: '' };
  const [, city, code, country] = match;
  return { value: `${city} (${code})`, code, note: country };
});

const named = (names: string, note: string): PlaceOption[] =>
  names.split('|').map((value) => ({ value, code: '', note }));

export const PLACE_LISTS: Record<PlaceKind, PlaceOption[]> = {
  air: AIR,
  city: [
    ...named('Makkah|Madinah', 'Saudi Arabia'),
    ...named('Hunza|Swat|Naran', 'Pakistan'),
    ...AIR.map((p) => ({ ...p, value: p.value.replace(/ \(.*/, '') })).filter((p) => p.value !== 'Madinah'),
  ],
  country: [...new Set(AIR.map((p) => p.note).filter((c) => c !== 'Pakistan'))].map((value) => ({
    value,
    code: '',
    note: '',
  })),
};

export function matchPlaces(kind: PlaceKind, typed: string): PlaceOption[] {
  const list = PLACE_LISTS[kind];
  const q = typed.trim().toLowerCase();
  if (!q) return list;
  const rank = (p: PlaceOption) => {
    if (p.code.toLowerCase() === q) return 0;
    if (p.value.toLowerCase().startsWith(q)) return 1;
    if (`${p.value} ${p.note}`.toLowerCase().includes(q)) return 2;
    return 3;
  };
  return list.filter((p) => rank(p) < 3).sort((a, b) => rank(a) - rank(b));
}
