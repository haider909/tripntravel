import Link from 'next/link';
import { papersFor, routePath, routesFor, visaPagesIn, visaPath } from '@/lib/destinations';
import type { PackageRecord } from '@/lib/packages';

const placesOf = (p: PackageRecord) => `${p.title} ${p.location || ''}`;

/** How a visa package works and the papers for its countries, taken from our visa pages. */
export function VisaPackageInfo({ p }: { p: PackageRecord }) {
  const pages = visaPagesIn(placesOf(p));
  const several = /\b\d countries\b/i.test(p.location || '');
  return (
    <>
      <h2>How it works</h2>
      <ol>
        <li>Send us your travel date and how many people are going.</li>
        <li>We send the current list of papers{several ? ' for each country' : ''} and check yours before anything is submitted.</li>
        <li>You pay after we confirm the price, and we apply for you or book the appointment.</li>
        <li>We tell you as soon as there is an answer, and you get the visa in your account.</li>
      </ol>
      <h2>Papers to prepare</h2>
      <ul>
        {papersFor(pages).map((line) => (
          <li key={line}>{line}</li>
        ))}
        {/business/i.test(p.title) ? <li>Business papers, such as an invitation letter, when asked for</li> : null}
      </ul>
      <p className="note">
        This is the usual list. {several ? 'Each country decides' : 'The embassy or authority decides'} on its own, so do not
        buy a ticket you cannot change before the visa is in your hand.
      </p>
    </>
  );
}

/** Links to the pages that help with the same trip. */
export function TripHelp({ p }: { p: PackageRecord }) {
  const links: Array<[string, string]> = [];
  const add = (href: string, label: string) => {
    if (!links.some(([h]) => h === href)) links.push([href, label]);
  };
  if (p.type === 'umrah') {
    add('/umrah-calendar/', 'All Umrah group dates');
    add('/guides/choose-an-umrah-package/', 'How to choose an Umrah package');
    add('/guides/umrah-with-family/', 'Umrah with children and elders');
    add('/guides/umrah-packing-list/', 'Umrah packing list');
    add('/visa-services/saudi-arabia/', 'Saudi Arabia visa');
  } else if (p.type === 'visa' || p.type === 'tour') {
    for (const v of visaPagesIn(placesOf(p))) {
      add(visaPath(v), `${v.country} visa`);
      const route = routesFor(v)[0];
      if (route) add(routePath(route), `Karachi to ${route.city} flights`);
    }
    add('/guides/prepare-a-visa-file/', 'How to prepare a visa file');
    if (p.type === 'tour') {
      if (/dubai|uae/i.test(placesOf(p))) add('/guides/dubai-trip-from-karachi/', 'Planning a Dubai trip');
      add('/guides/group-tour-or-family-trip/', 'Group tour or family trip?');
    }
  }
  if (p.type !== 'hotel') add('/hotels/', 'Hotels');
  if (p.type !== 'transport') add('/transport/', 'Transport and transfers');
  if (p.type !== 'insurance') add('/insurance/', 'Travel insurance');
  add('/contact/', 'Visit our office');
  return (
    <>
      <h2>Useful for this trip</h2>
      <ul className="trip-links">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} prefetch={false}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
