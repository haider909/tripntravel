import React from 'react';
import Link from 'next/link';
import { SERVICES } from '@/lib/seo';

export function HeroPhoto({
  file,
  alt,
  width,
  height,
  lazy = true,
}: {
  file: string;
  alt: string;
  width: number;
  height: number;
  lazy?: boolean;
}) {
  const img = (
    <img
      className="photo"
      src={`/img/${file}`}
      width={width}
      height={height}
      alt={alt}
      loading={lazy ? 'lazy' : undefined}
      fetchPriority={lazy ? undefined : 'high'}
    />
  );
  if (lazy) return img;
  return (
    <picture className="hero-pic">
      <source
        media="(max-width:760px)"
        srcSet="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
      />
      {img}
    </picture>
  );
}

export function HeroSection({
  crumb,
  title,
  intro,
  actions,
  picture,
}: {
  crumb: string;
  title: string;
  intro: string;
  actions?: React.ReactNode;
  picture?: React.ReactNode;
}) {
  return (
    <section className="hero">
      <div className={`wrap hero-in${picture ? ' split' : ''}`}>
        <div>
          <nav className="crumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link> / <span aria-current="page">{crumb}</span>
          </nav>
          <h1>{title}</h1>
          <p className="lead">{intro}</p>
          {actions ? <p>{actions}</p> : null}
        </div>
        {picture}
      </div>
    </section>
  );
}

export function RelatedServices({ path }: { path: string }) {
  const service = SERVICES[path];
  if (!service) return null;
  const links: Array<[string, string]> = [
    ...service.related.map((p) => [p, SERVICES[p].linkText] as [string, string]),
    ['/book/', 'Book a flight online'],
  ];
  return (
    <section className="sec">
      <div className="wrap">
        <h2>Related services</h2>
        <p className="row">
          {links.map(([href, text]) => (
            <Link key={href} className="btn ghost" href={href}>
              {text}
            </Link>
          ))}
        </p>
      </div>
    </section>
  );
}
