import { cityPricesNow, type PackageRecord } from '@/lib/packages';
import { formatPKR } from '@/lib/site';

/** "From Karachi PKR 499,000 / From Lahore PKR 525,000", shown only when a package has a price per city. */
export function CityPrices({ p }: { p: Pick<PackageRecord, 'highlights' | 'price' | 'old_price'> }) {
  const prices = cityPricesNow(p);
  if (!prices.length) return null;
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
