import Link from 'next/link';
import { filterOpenPackages, type PackageRecord } from '@/lib/packages';
import { formatPKR } from '@/lib/site';

// Northern Pakistan places. A card shows only while a tour package for that place is on sale.
const DOMESTIC = ['Hunza', 'Skardu', 'Swat', 'Naran', 'Murree'];

/** Northern Pakistan cards on the home page. */
export function Destinations({ packages, today }: { packages: PackageRecord[]; today: string }) {
  const open = filterOpenPackages(packages, today);
  const domestic = DOMESTIC.flatMap((place) => {
    const prices = open
      .filter((p) => p.type === 'tour' && p.title.toLowerCase().includes(place.toLowerCase()) && p.price > 0)
      .map((p) => p.price);
    return prices.length ? [{ place, from: Math.min(...prices) }] : [];
  });

  return (
    <>
      {domestic.length ? (
        <section className="sec">
          <div className="wrap">
            <h2>Explore northern Pakistan</h2>
            <div className="grid">
              {domestic.map((d) => (
                <div key={d.place} className="box">
                  <h3>{d.place}</h3>
                  <p>From {formatPKR(d.from)}</p>
                  <Link className="more" href="/tours/">
                    See the tours
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
