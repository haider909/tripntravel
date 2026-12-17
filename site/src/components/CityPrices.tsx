import { cityPrices, type PackageRecord } from '@/lib/packages';
import { formatPKR } from '@/lib/site';

/** "From Karachi PKR 499,000 / From Lahore PKR 525,000", shown only when a package has a price per city. */
export function CityPrices({ p }: { p: Pick<PackageRecord, 'highlights' | 'price' | 'old_price'> }) {
  // A discount on the package counts for every city, so the city prices drop by the same share.
  const old = Number(p.old_price);
  const share = old > Number(p.price) ? Number(p.price) / old : 1;
  const prices = cityPrices(p).map((c) => ({ ...c, price: Math.round(c.price * share) }));
  if (prices.length < 2) return null;
  return (
    <ul className="city-prices">
      {prices.map(({ city, price }) => (
        <li key={city}>
          <span>From {city}</span> <b>{formatPKR(price)}</b>
        </li>
      ))}
    </ul>
  );
}
