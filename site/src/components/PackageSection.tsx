'use client';

import { WasPrice } from './WasPrice';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  daysUntil,
  formatPKR,
  formatShortDate,
  requestLink,
  SITE,
  todayIso,
} from '@/lib/site';
import { startsFrom,
  filterOpenPackages,
  matchesFilters,
  monthLabel,
  NO_FILTERS,
  departureMonths,
  isSupabaseMediaUrl,
  PACKAGE_TYPE_LABELS,
  packageSearchText,
  pickFeaturedPackages,
  priceBands,
  soonestDeparture,
  orderLink,
  packageHref,
  type PackageRecord,
} from '@/lib/packages';

// Wording for the pages that are not trip packages.
const SERVICE_TEXT: Record<string, { noun: string; prices: string }> = {
  visa: {
    noun: 'visas',
    prices: 'Fees are per person. Ask us to confirm the fee and the documents before you pay.',
  },
  hotel: {
    noun: 'hotels',
    prices: 'Hotel prices depend on your dates and rooms. We confirm the price before you pay.',
  },
  transport: {
    noun: 'options',
    prices: 'Prices depend on the route, date and number of people. We confirm the price before you pay.',
  },
  insurance: {
    noun: 'plans',
    prices: 'Prices are per person unless a plan says otherwise.',
  },
};

interface PackageSectionProps {
  mode: 'featured' | 'umrah' | 'tour' | 'visa' | 'hotel' | 'transport' | 'insurance' | 'all';
  heading: string;
  packages: PackageRecord[];
  initialToday: string;
  initialType?: string;
}

interface PeekState {
  src: string;
  width: number;
  left: number;
  top: number;
}

export function PackageSection({
  mode,
  heading,
  packages,
  initialToday,
  initialType = '',
}: PackageSectionProps) {
  const [mounted, setMounted] = useState(false);
  const [today, setToday] = useState(initialToday);
  const [selectedType, setSelectedType] = useState(initialType);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'price' | 'high'>('date');
  const [posterModal, setPosterModal] = useState<{ src: string; alt: string } | null>(null);
  const [infoPkg, setInfoPkg] = useState<PackageRecord | null>(null);
  const [peek, setPeek] = useState<PeekState | null>(null);

  const posterDialogRef = useRef<HTMLDialogElement>(null);
  const infoDialogRef = useRef<HTMLDialogElement>(null);
  const infoBodyRef = useRef<HTMLDivElement>(null);
  const peekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only values are read after hydration to avoid a server/client mismatch
    setMounted(true);
    setToday(todayIso());
    if (mode === 'all') {
      const fromUrl = new URLSearchParams(window.location.search).get('type') || '';
      if (fromUrl) setSelectedType(fromUrl);
    }
  }, [mode]);

  useEffect(() => {
    const dialog = posterDialogRef.current;
    if (!dialog) return;
    if (posterModal && !dialog.open) dialog.showModal?.();
    else if (!posterModal && dialog.open) dialog.close();
  }, [posterModal]);

  useEffect(() => {
    const dialog = infoDialogRef.current;
    if (!dialog) return;
    if (infoPkg && !dialog.open) {
      dialog.showModal?.();
      if (infoBodyRef.current) infoBodyRef.current.scrollTop = 0;
    } else if (!infoPkg && dialog.open) {
      dialog.close();
    }
  }, [infoPkg]);

  useEffect(() => {
    const hidePeek = () => {
      if (peekTimerRef.current) clearTimeout(peekTimerRef.current);
      setPeek(null);
    };
    window.addEventListener('scroll', hidePeek, { passive: true });
    return () => {
      hidePeek();
      window.removeEventListener('scroll', hidePeek);
    };
  }, []);

  const baseList = useMemo(() => {
    if (mode === 'featured') {
      return pickFeaturedPackages(packages, today);
    }
    const open = filterOpenPackages(packages, today);
    const mine = mode === 'all' ? open : open.filter((p) => p.type === mode);
    return [...mine].sort((a, b) =>
      soonestDeparture(a, today).localeCompare(soonestDeparture(b, today)),
    );
  }, [mode, packages, today]);

  const typeCounts = useMemo(() => {
    if (mode !== 'all') return [];
    return PACKAGE_TYPE_LABELS.map(([type, label]) => ({
      type,
      label,
      count: baseList.filter((p) => p.type === type).length,
    })).filter((entry) => entry.count > 0);
  }, [mode, baseList]);

  const effectiveType = useMemo(() => {
    if (mode !== 'all' || !selectedType) return '';
    return typeCounts.some((t) => t.type === selectedType) ? selectedType : '';
  }, [mode, selectedType, typeCounts]);

  const [filters, setFilters] = useState(NO_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const months = useMemo(() => departureMonths(baseList, today), [baseList, today]);
  const filterCount = [filters.price, filters.month, filters.length].filter(Boolean).length;
  const filtering = filterCount > 0;

  const hasDepartures = useMemo(
    () => baseList.some((p) => Boolean(p.departures?.length)),
    [baseList],
  );

  const effectiveSort = sortBy === 'date' && !hasDepartures ? 'price' : sortBy;

  const shownByType = useMemo(() => {
    if (!effectiveType) return baseList;
    return baseList.filter((p) => p.type === effectiveType);
  }, [baseList, effectiveType]);

  const bands = useMemo(() => priceBands(effectiveType || mode), [effectiveType, mode]);
  const searched = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return shownByType;
    return shownByType.filter((p) => {
      const haystack = packageSearchText(p);
      return words.every((w) => haystack.includes(w));
    });
  }, [shownByType, query]);
  // Only choices that find something are offered. Each count is how many a click would show,
  // with the search and the other filters as they are now. Length in days
  // means nothing for visas, hotels, transport or insurance, so it is left out there.
  const filterGroups = useMemo(() => {
    const [lo, hi] = bands;
    const pkr = (n: number) => n.toLocaleString('en-US');
    const tripLike = !['visa', 'hotel', 'transport', 'insurance'].includes(effectiveType || mode);
    const groups: Array<{ key: 'price' | 'month' | 'length'; label: string; options: Array<[string, string]> }> = [
      {
        key: 'price',
        label: 'Price (PKR)',
        options: [
          ['low', `Under ${pkr(lo)}`],
          ['mid', `${pkr(lo)} to ${pkr(hi)}`],
          ['high', `Over ${pkr(hi)}`],
        ],
      },
      ...(months.length
        ? [{ key: 'month' as const, label: 'Leaving in', options: months.map((m): [string, string] => [m, monthLabel(m)]) }]
        : []),
      ...(tripLike
        ? [
            {
              key: 'length' as const,
              label: 'Length',
              options: [
                ['short', 'Up to 5 days'],
                ['medium', '6 to 10 days'],
                ['long', 'More than 10 days'],
              ] as Array<[string, string]>,
            },
          ]
        : []),
    ];
    return groups
      .map((g) => ({
        ...g,
        options: g.options
          .filter(
            ([value]) =>
              filters[g.key] === value ||
              shownByType.some((p) => matchesFilters(p, { ...NO_FILTERS, [g.key]: value }, today, bands)),
          )
          .map(([value, label]): [string, string, number] => [
            value,
            label,
            searched.filter((p) => matchesFilters(p, { ...filters, [g.key]: value }, today, bands)).length,
          ]),
        all: searched.filter((p) => matchesFilters(p, { ...filters, [g.key]: '' }, today, bands)).length,
      }))
      .filter((g) => g.options.length > 1 || filters[g.key]);
  }, [bands, effectiveType, mode, months, shownByType, searched, today, filters]);

  const filtered = useMemo(() => {
    const matched = searched.filter((p) => matchesFilters(p, filters, today, bands));

    return [...matched].sort((a, b) => {
      if (effectiveSort === 'price') return Number(a.price) - Number(b.price);
      if (effectiveSort === 'high') return Number(b.price) - Number(a.price);
      return soonestDeparture(a, today).localeCompare(soonestDeparture(b, today));
    });
  }, [searched, effectiveSort, today, filters, bands]);

  if (!baseList.length) {
    // The home page just leaves the section out; package pages say why the list is empty.
    if (mode === 'featured') return null;
    return (
      <section className="sec">
        <div className="wrap">
          <h2>{heading}</h2>
          <p className="note">
            No packages are open right now. Message us and we will plan one for your dates.
          </p>
          <a
            className="btn"
            href={SITE.wa(`Hi, I am looking for: ${heading}`)}
            target="_blank"
            rel="noopener"
          >
            Ask on WhatsApp
          </a>
        </div>
      </section>
    );
  }

  const hasAnyDaysLeft = baseList.some((p) =>
    (p.departures || []).some((d) => d >= today),
  );

  const chooseType = (type: string) => {
    setSelectedType(type);
    setFilters(NO_FILTERS);
    const url = new URL(window.location.href);
    if (type) url.searchParams.set('type', type);
    else url.searchParams.delete('type');
    window.history.replaceState(null, '', url);
  };

  const handlePosterHover = (
    e: React.MouseEvent<HTMLAnchorElement>,
    imageUrl: string,
    width?: number,
    height?: number,
  ) => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const target = e.currentTarget;
    if (peekTimerRef.current) clearTimeout(peekTimerRef.current);
    peekTimerRef.current = setTimeout(() => {
      const box = target.getBoundingClientRect();
      const ratio = width && height ? width / height : 1;
      const onLeft = box.left > window.innerWidth - box.right;
      const room = (onLeft ? box.left : window.innerWidth - box.right) - 32;
      const w = Math.min(380, room, (window.innerHeight - 130) * ratio);
      if (w < 240) return;
      const h = w / ratio + 12;
      setPeek({
        src: imageUrl,
        width: w,
        left: onLeft ? box.left - w - 24 : box.right + 24,
        top: Math.max(
          80,
          Math.min(box.top + box.height / 2 - h / 2, window.innerHeight - h - 16),
        ),
      });
    }, 400);
  };

  const hidePeek = () => {
    if (peekTimerRef.current) clearTimeout(peekTimerRef.current);
    setPeek(null);
  };

  const searchPlaceholder =
    mode === 'umrah'
      ? 'Hotel or month'
      : mode === 'all'
        ? 'Country, city or hotel'
        : 'Country or city';

  // On iPad and laptops the filter choices are always shown; phones open them with the Filters button.
  const singleFilter = filterGroups.length === 1;

  const statusText = query.trim() || filtering
    ? `${filtered.length} of ${shownByType.length} found`
    : `${shownByType.length} ${SERVICE_TEXT[mode]?.noun ?? 'packages'}`;

  const canUseDialog = mounted && typeof window !== 'undefined' && 'HTMLDialogElement' in window;

  return (
    <section className="sec">
      <div className="wrap">
        <h2>{heading}</h2>
        {mode === 'featured' ? (
          <p>Next departures and popular prices.</p>
        ) : (
          <p>
            {SERVICE_TEXT[mode]?.prices ?? 'Prices are per person unless a package says otherwise. Ask us to confirm the price and seats before you pay.'}
          </p>
        )}

        {mode === 'all' && typeCounts.length > 0 && (
          <div className="tabs type-filter" role="group" aria-label="Package type">
            <button
              type="button"
              data-type=""
              aria-pressed={effectiveType === ''}
              onClick={() => chooseType('')}
            >
              All <small>{baseList.length}</small>
            </button>
            {typeCounts.map((t) => (
              <button
                key={t.type}
                type="button"
                data-type={t.type}
                aria-pressed={effectiveType === t.type}
                onClick={() => chooseType(t.type)}
              >
                {t.label} <small>{t.count}</small>
              </button>
            ))}
          </div>
        )}

        {mode !== 'featured' && (
          <div className="package-tools" hidden={!mounted || baseList.length < 5}>
            <label>
              Search
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                autoComplete="off"
              />
            </label>
            <label>
              Sort by
              <select
                value={effectiveSort}
                onChange={(e) =>
                  setSortBy(e.target.value as 'date' | 'price' | 'high')
                }
              >
                {hasDepartures ? <option value="date">Next departure</option> : null}
                <option value="price">Price: low to high</option>
                <option value="high">Price: high to low</option>
              </select>
            </label>
            {filterGroups.length ? (
            <button
              type="button"
              className={`chip filter-toggle${singleFilter ? ' single' : ''}`}
              aria-expanded={showFilters}
              onClick={() => setShowFilters(!showFilters)}
            >
              Filters{filterCount ? ` (${filterCount})` : ''}
            </button>
            ) : null}
            {filterGroups.length ? (
              <div className={`filter-panel${singleFilter ? ' single' : ' multi'}${showFilters ? ' open' : ''}`}>
                {filterGroups.map((group) => (
                  <fieldset key={group.key}>
                    <legend>{group.label}</legend>
                    <div className="chips">
                      <button
                        type="button"
                        className="chip"
                        aria-pressed={!filters[group.key]}
                        onClick={() => setFilters({ ...filters, [group.key]: '' })}
                      >
                        All <small><span className="sr-only">, </span>{group.all}<span className="sr-only"> found</span></small>
                      </button>
                      {group.options.map(([value, label, count]) => (
                        <button
                          key={value}
                          type="button"
                          className="chip"
                          aria-pressed={filters[group.key] === value}
                          // A choice that would find nothing with the other filters can't be picked.
                          disabled={count === 0 && filters[group.key] !== value}
                          onClick={() =>
                            setFilters({ ...filters, [group.key]: filters[group.key] === value ? '' : value })
                          }
                        >
                          {label} <small><span className="sr-only">, </span>{count}<span className="sr-only"> found</span></small>
                        </button>
                      ))}
                    </div>
                  </fieldset>
                ))}
                <button type="button" className="btn filter-done" onClick={() => setShowFilters(false)}>
                  {filtered.length ? `Show ${filtered.length} result${filtered.length === 1 ? '' : 's'}` : 'No results, close'}
                </button>
              </div>
            ) : null}
            {filtering ? (
              <div className="filter-active">
                {filterGroups.map((group) =>
                  filters[group.key] ? (
                    <button
                      key={group.key}
                      type="button"
                      className="chip"
                      onClick={() => setFilters({ ...filters, [group.key]: '' })}
                    >
                      {group.options.find(([value]) => value === filters[group.key])?.[1] ?? filters[group.key]}
                      <span aria-hidden="true"> ×</span>
                      <span className="sr-only"> (remove filter)</span>
                    </button>
                  ) : null,
                )}
                <button type="button" className="chip clear" onClick={() => setFilters(NO_FILTERS)}>
                  Clear all
                </button>
              </div>
            ) : null}
            <p className="note" role="status">
              {statusText}
            </p>
          </div>
        )}

        {mounted && hasAnyDaysLeft && (
          <p className="days-key">
            <span className="soon">
              <b>Book soon</b> leaves within 14 days
            </span>
            <span className="later">
              <b>More time</b> leaves after 14 days
            </span>
          </p>
        )}

        <div className="grid packages">
          {filtered.map((p) => {
            const dates = (p.departures || []).filter((d) => d >= today).sort();
            const meta = [p.location, p.duration].filter(Boolean).join(' · ');
            const hasLines = Boolean(p.includes?.length || p.highlights?.length);
            const nextDate = dates[0];
            const daysLeftCount = nextDate ? daysUntil(nextDate, today) : null;
            const posterAlt = `${[p.title, p.location, p.duration].filter(Boolean).join(', ')}: from ${formatPKR(p.price)}`;

            return (
              <article
                key={p.id}
                id={`p-${p.id}`}
                className="box package"
                data-type={p.type}
                data-price={Number(p.price)}
              >
                {p.posterSize && p.image_url ? (
                  <a
                    className="package-frame"
                    href={p.image_url}
                    target="_blank"
                    rel="noopener"
                    data-poster=""
                    onMouseEnter={(e) =>
                      handlePosterHover(
                        e,
                        p.image_url!,
                        p.posterSize?.width,
                        p.posterSize?.height,
                      )
                    }
                    onMouseLeave={hidePeek}
                    onClick={(e) => {
                      hidePeek();
                      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                      e.preventDefault();
                      setPosterModal({ src: p.image_url!, alt: posterAlt });
                    }}
                  >
                    <img
                      src={p.image_url}
                      srcSet={`${p.image_url.replace('/posters/', '/posters/small/')} 450w, ${p.image_url} ${p.posterSize.width}w`}
                      sizes="(max-width: 760px) 45vw, 260px"
                      alt={posterAlt}
                      width={p.posterSize.width}
                      height={p.posterSize.height}
                      loading="lazy"
                    />
                  </a>
                ) : isSupabaseMediaUrl(p.image_url) && p.image_url ? (
                  <img
                    className="package-pic"
                    src={p.image_url}
                    alt={p.title}
                    width={800}
                    height={500}
                    loading="lazy"
                  />
                ) : null}

                <h3>
                  <Link className="card-title" href={packageHref(p)}>
                    {p.title}
                  </Link>
                </h3>
                <p className="price">
                  {startsFrom(p, today) ? <small>From</small> : null} {formatPKR(p.price)}
                  {(p.type === 'umrah' || p.type === 'tour') &&
                  !(p.highlights || []).some((h) => /not per person|for \d+ adults/i.test(h)) ? (
                    <small> per person</small>
                  ) : null}
                  <WasPrice p={p} />
                </p>
                {meta ? <p className="meta">{meta}</p> : null}
                {dates.length > 0 ? (
                  <p className="departs">Departs {dates.map(formatShortDate).join(', ')}</p>
                ) : null}
                {mounted && daysLeftCount !== null ? (
                  <p className={daysLeftCount <= 14 ? 'days-left soon' : 'days-left'}>
                    {daysLeftCount === 0
                      ? 'Departs today'
                      : `${daysLeftCount} ${daysLeftCount === 1 ? 'day' : 'days'} left to departure`}
                    {daysLeftCount <= 14 ? ' · book soon' : ''}
                  </p>
                ) : null}

                {hasLines ? (
                  <details hidden={canUseDialog}>
                    <summary>Full details</summary>
                    {p.includes?.length ? (
                      <>
                        <h4>Included</h4>
                        <ul>
                          {p.includes.map((line, i) => (
                            <li key={i}>{line}</li>
                          ))}
                        </ul>
                      </>
                    ) : null}
                    {p.highlights?.length ? (
                      <>
                        <h4>Good to know</h4>
                        <ul>
                          {p.highlights.map((line, i) => (
                            <li key={i}>{line}</li>
                          ))}
                        </ul>
                      </>
                    ) : null}
                  </details>
                ) : null}

                <div className="card-actions">
                  {hasLines ? (
                    <button
                      type="button"
                      className="btn ghost"
                      data-info=""
                      aria-label={`Info about ${p.title}`}
                      hidden={!canUseDialog}
                      onClick={() => setInfoPkg(p)}
                    >
                      Info
                    </button>
                  ) : null}
                  <Link className="btn" href={orderLink(p, today).href} aria-label={`${orderLink(p, today).label}: ${p.title}`}>
                    {orderLink(p, today).label}
                  </Link>
                </div>
              </article>
            );
          })}
        </div>

        {mode === 'featured' ? (
          <p className="view-all">
            <Link className="btn" href="/packages/">
              See all packages
            </Link>
          </p>
        ) : (
          <p className="package-none" hidden={filtered.length > 0}>
            No package matches.{' '}
            <button
              type="button"
              className="textlink"
              onClick={() => {
                setQuery('');
                setFilters(NO_FILTERS);
                chooseType('');
              }}
            >
              Clear search and filters
            </button>{' '}
            or{' '}
            <Link href={requestLink('Tour planning. Where would you like to go?')}>
              send a request
            </Link>{' '}
            and we will plan it.
          </p>
        )}
      </div>

      {peek ? (
        <div
          className="poster-peek"
          aria-hidden="true"
          style={{ width: peek.width, left: peek.left, top: peek.top }}
        >
          <img src={peek.src} alt="" />
        </div>
      ) : null}

      <dialog
        ref={posterDialogRef}
        className="poster-view"
        aria-label={posterModal?.alt || 'Package poster'}
        onClose={() => setPosterModal(null)}
        onClick={(e) => {
          if ((e.target as HTMLElement).tagName !== 'IMG') setPosterModal(null);
        }}
      >
        <button type="button" className="btn" onClick={() => setPosterModal(null)}>
          Close
        </button>
        {posterModal ? <img src={posterModal.src} alt={posterModal.alt} /> : null}
      </dialog>

      <dialog
        ref={infoDialogRef}
        className="info-view"
        aria-labelledby="info-title"
        onClose={() => setInfoPkg(null)}
        onClick={(e) => {
          if (e.target === infoDialogRef.current) setInfoPkg(null);
        }}
      >
        {infoPkg ? (
          <div className="info-inner package">
            <button
              type="button"
              className="info-close"
              aria-label="Close"
              onClick={() => setInfoPkg(null)}
            >
              ×
            </button>
            <h2 id="info-title">{infoPkg.title}</h2>
            <div ref={infoBodyRef} className="info-body">
              <p className="price">
                {startsFrom(infoPkg, today) ? <small>From</small> : null} {formatPKR(infoPkg.price)}
                <WasPrice p={infoPkg} />
              </p>
              {infoPkg.location || infoPkg.duration ? (
                <p className="meta">
                  {[infoPkg.location, infoPkg.duration].filter(Boolean).join(' · ')}
                </p>
              ) : null}
              {(infoPkg.departures || []).filter((d) => d >= today).length > 0 ? (
                <p className="departs">
                  Departs{' '}
                  {(infoPkg.departures || [])
                    .filter((d) => d >= today)
                    .sort()
                    .map(formatShortDate)
                    .join(', ')}
                </p>
              ) : null}
              {(() => {
                const next = (infoPkg.departures || []).filter((d) => d >= today).sort()[0];
                if (!next) return null;
                const d = daysUntil(next, today);
                return (
                  <p className={d <= 14 ? 'days-left soon' : 'days-left'}>
                    {d === 0
                      ? 'Departs today'
                      : `${d} ${d === 1 ? 'day' : 'days'} left to departure`}
                  </p>
                );
              })()}
              {infoPkg.includes?.length ? (
                <>
                  <h3 className="info-sub">Included</h3>
                  <ul>
                    {infoPkg.includes.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {infoPkg.highlights?.length ? (
                <>
                  <h3 className="info-sub">Good to know</h3>
                  <ul>
                    {infoPkg.highlights.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </>
              ) : null}
            </div>
            <Link className="btn" href={orderLink(infoPkg, today).href}>
              {orderLink(infoPkg, today).label}
            </Link>
          </div>
        ) : null}
      </dialog>
    </section>
  );
}
