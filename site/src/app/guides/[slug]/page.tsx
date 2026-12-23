import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { HeroSection } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { GUIDES, guidePath } from '@/lib/guides';
import { formatShortDate } from '@/lib/site';
import { brandTitle, buildPageJsonLd, buildPageMetadata } from '@/lib/seo';

export const dynamicParams = false;
export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

type Props = { params: Promise<{ slug: string }> };

const find = (slug: string) => GUIDES.find((g) => g.slug === slug);

const pageInfo = (g: (typeof GUIDES)[number]) => ({
  path: guidePath(g),
  crumb: g.title,
  parent: { name: 'Travel guides', path: '/guides/' },
  title: brandTitle(g.title),
  description: g.description,
  image: g.image,
  article: { headline: g.title, updated: g.updated },
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const g = find((await params).slug);
  return g ? buildPageMetadata(pageInfo(g)) : {};
}

export default async function GuidePage({ params }: Props) {
  const g = find((await params).slug);
  if (!g) notFound();

  return (
    <>
      <JsonLd json={buildPageJsonLd(pageInfo(g))} />
      <HeroSection crumb="Travel guide" title={g.title} intro={g.intro} />
      <section className="sec">
        <div className="wrap prose">
          <p className="note">
            Updated <time dateTime={g.updated}>{formatShortDate(g.updated)}</time>
          </p>
          {g.sections.map((s) => (
            <div key={s.h}>
              <h2>{s.h}</h2>
              {s.text ? <p>{s.text}</p> : null}
              {s.list ? (
                <ul className="ticks">
                  {s.list.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
          <p className="note">Rules change. Ask us what applies on your dates.</p>
          <p className="row">
            <Link className="btn" href={g.more.href}>
              {g.more.label}
            </Link>
            <Link className="btn ghost" href="/guides/">
              More guides
            </Link>
          </p>
          <h2>Useful for the same trip</h2>
          <p className="row link-grid">
            {g.related
              .filter((r) => r.href !== guidePath(g))
              .map((r) => (
                <Link key={r.href} className="btn ghost" href={r.href}>
                  {r.label}
                </Link>
              ))}
          </p>
        </div>
      </section>
    </>
  );
}
