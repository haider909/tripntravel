import Link from 'next/link';
import { filterOpenPackages, type PackageRecord } from '@/lib/packages';
import { formatPKR } from '@/lib/site';

// Northern Pakistan places. A card shows only while a tour package for that place is on sale.
const DOMESTIC = ['Hunza', 'Skardu', 'Swat', 'Naran', 'Murree'];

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

  const domestic = DOMESTIC.flatMap((place) => {
    const prices = open
      .filter((p) => p.type === 'tour' && p.title.toLowerCase().includes(place.toLowerCase()) && p.price > 0)
      .map((p) => p.price);
    return prices.length ? [{ place, from: Math.min(...prices) }] : [];
  });

  return (
    <>
      {cards.length ? (
        <section className="sec">
          <div className="wrap">
            <h2>Trips abroad from Karachi</h2>
            <div className="dest-grid">
              {cards.map((c) => (
                <Link key={c.title} className="dest" href={c.href}>
                  {c.photo ? <img className={c.photo.startsWith('/img/') ? undefined : 'poster'} src={c.photo} alt="" loading="lazy" /> : null}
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
