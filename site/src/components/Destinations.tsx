import Link from 'next/link';
import { filterOpenPackages, type PackageRecord } from '@/lib/packages';
import { formatPKR, requestLink } from '@/lib/site';

// Northern Pakistan trips are priced on request.
const DOMESTIC: ReadonlyArray<readonly [string, string]> = [
  ['Hunza', 'Karimabad, Attabad Lake and the Passu peaks.'],
  ['Skardu', 'Shangrila, Upper Kachura Lake and the Deosai plains.'],
  ['Swat Valley', 'Mingora, Malam Jabba and Kalam.'],
  ['Naran & Kaghan', 'Saif-ul-Malook lake and the road to Babusar Top.'],
  ['Murree', 'Hill station walks, Patriata and the Galiyat.'],
];

/** International and domestic destination cards on the home page. */
export function Destinations({ packages, today }: { packages: PackageRecord[]; today: string }) {
  const open = filterOpenPackages(packages, today);
  // A card shows only when something is on sale for it, with its lowest price.
  const cards = [
    { title: 'Umrah packages', type: 'umrah', word: '', href: '/umrah-packages/', photo: '/img/makkah.webp' },
    { title: 'Dubai packages', type: 'tour', word: 'dubai', href: '/tours/', photo: '' },
    { title: 'Malaysia packages', type: 'tour', word: 'malaysia', href: '/tours/', photo: '' },
    { title: 'Turkey packages', type: 'tour', word: 'turkey', href: '/tours/', photo: '/img/istanbul.webp' },
  ].flatMap((card) => {
    const found = open
      .filter((p) => p.type === card.type && p.title.toLowerCase().includes(card.word) && p.price > 0)
      .sort((a, b) => a.price - b.price);
    if (!found.length) return [];
    return [{ ...card, from: found[0].price, photo: card.photo || found[0].image_url || '' }];
  });

  return (
    <>
      {cards.length ? (
        <section className="sec">
          <div className="wrap">
            <h2>Best international tours</h2>
            <div className="dest-grid">
              {cards.map((c) => (
                <Link key={c.title} className="dest" href={c.href}>
                  {c.photo ? <img src={c.photo} alt="" loading="lazy" /> : null}
                  <span>
                    <b>{c.title}</b>
                    <small>From {formatPKR(c.from)}</small>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="sec">
        <div className="wrap">
          <h2>Most popular domestic tours</h2>
          <div className="grid">
            {DOMESTIC.map(([place, text]) => (
              <div key={place} className="box">
                <h3>{place}</h3>
                <p>{text}</p>
                <Link className="more" href={requestLink(`${place} tour. Dates, days and number of travellers`)}>
                  Ask for a price
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
