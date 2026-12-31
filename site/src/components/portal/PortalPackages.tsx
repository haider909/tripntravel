'use client';

import React, { useEffect, useRef, useState } from 'react';
import { sameOffer } from '@/lib/duplicate-offer';
import { uploadPackagePicture } from '@/lib/files';
import type { PackageRecord, PackageType } from '@/lib/packages';
import { todayIso } from '@/lib/site';
import { amountOf, withCommas } from '@/lib/supabase';
import { ActionIcon } from '../Icons';
import { MoneyInput } from './MoneyInput';
import { WasPrice } from '../WasPrice';
import { CityPrices } from '../CityPrices';
import { refreshSite } from './refreshSite';
import { CITY_PRICE_LINE, cityPrices, discountPercent, guessPackageType, isRealDate } from '@/lib/packages';
import { ReviewsPanel } from './ReviewsPanel';
import { useConfirm } from '../useConfirm';
import type { PortalTools } from './types';

const PACKAGE_TYPES: PackageType[] = ['umrah', 'tour', 'visa', 'hotel', 'transport', 'insurance'];
// What a price is for. Everything not listed is per person.
const PRICE_UNIT: Partial<Record<PackageType, string>> = { hotel: 'per night', transport: 'per trip or day' };
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** What staff can change in the form, to see whether someone else changed it meanwhile. Seats also change by themselves. */
const contentOf = (p: Partial<PackageRecord>) =>
  JSON.stringify([p.type, p.title, p.location, p.duration, p.price, p.old_price, p.departures, p.includes, p.highlights, p.image_url, p.haram_distance, p.active]);

function PackageForm({
  pkg,
  onClose,
  tools,
}: {
  pkg: Partial<PackageRecord>;
  onClose: () => void;
  tools: PortalTools;
}) {
  const [type, setType] = useState<PackageType>(pkg.type || 'umrah');
  const [title, setTitle] = useState(pkg.title || '');
  // A new package takes its type from the name until staff choose one themselves.
  const [typeChosen, setTypeChosen] = useState(Boolean(pkg.id || pkg.type));
  const [location, setLocation] = useState(pkg.location || '');
  const [duration, setDuration] = useState(pkg.duration || '');
  const [priceStr, setPriceStr] = useState(withCommas(pkg.old_price || pkg.price || ''));
  const [discount, setDiscount] = useState(String(discountPercent({ price: pkg.price || 0, old_price: pkg.old_price }) || ''));
  const off = Number(discount) || 0;
  const salePrice = Math.round((amountOf(priceStr) * (100 - off)) / 100);
  const [includes, setIncludes] = useState((pkg.includes || []).join(', '));
  const [departures, setDepartures] = useState((pkg.departures || []).join(', '));
  // Prices per departure city get their own boxes; they are saved as "From Lahore: PKR 525,000" lines.
  const [cities, setCities] = useState(() =>
    cityPrices({ highlights: pkg.highlights ?? [] }).map((c) => ({ city: c.city, price: withCommas(c.price) })),
  );
  const [highlights, setHighlights] = useState(
    (pkg.highlights || []).filter((l) => !CITY_PRICE_LINE.test(l.trim())).join('\n'),
  );
  const [active, setActive] = useState(Boolean(pkg.active));
  const [removePic, setRemovePic] = useState(false);
  const [seatsBefore] = useState(pkg.seats_left === null || pkg.seats_left === undefined ? '' : String(pkg.seats_left));
  const [seats, setSeats] = useState(seatsBefore);
  // The seats box stays hidden until staff ask for it.
  const [countSeats, setCountSeats] = useState(seatsBefore !== '');
  const [distance, setDistance] = useState(pkg.haram_distance || '');
  const [previewSrc, setPreviewSrc] = useState(pkg.image_url || '');
  const [busy, setBusy] = useState(false);
  const [openedAs] = useState(() => contentOf(pkg));

  const fileRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    titleRef.current?.focus();
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    void tools
      .run(async () => {
        const body: Record<string, unknown> = {
          type,
          title: title.trim(),
          location: location.trim(),
          duration: duration.trim(),
          price: amountOf(priceStr),
          includes: includes
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          active,
          departures: [...new Set(departures.split(',').map((s) => s.trim()).filter(Boolean))].sort(),
          highlights: [
            ...cities
              .filter((c) => c.city.trim() && amountOf(c.price) > 0)
              .map((c) => `From ${c.city.trim().replace(/:/g, '')}: PKR ${amountOf(c.price).toLocaleString('en-PK')}`),
            ...highlights
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean),
          ],
        };
        if (cities.some((c) => (c.city.trim() && !(amountOf(c.price) > 0)) || (!c.city.trim() && amountOf(c.price) > 0))) {
          throw new Error('Each city price needs both a city and a price.');
        }
        if (!(Number(body.price) > 0)) throw new Error('Enter a price above zero.');
        // The website shows the main price as "From PKR …", so it has to be the lowest city price.
        const perCity = cityPrices({ highlights: body.highlights as string[] }).map((c) => c.price);
        if (perCity.length > 1 && Math.min(...perCity) !== Number(body.price)) {
          throw new Error(`The main price must be the lowest city price: PKR ${Math.min(...perCity).toLocaleString('en-PK')}.`);
        }
        if (!Number.isInteger(off) || off < 0 || off > 90) {
          throw new Error('Enter a discount from 0 to 90 percent.');
        }
        const left = seats.trim() === '' ? null : Number(seats);
        if (left !== null && (!Number.isInteger(left) || left < 0 || left > 999)) {
          throw new Error('Seats left must be a number from 0 to 999.');
        }
        // Seats also go down by themselves when a booking is confirmed, so they are only saved when typed here.
        const group = type === 'umrah' || type === 'tour';
        if (!pkg.id || !group || seats !== seatsBefore) body.seats_left = group ? left : null;
        body.haram_distance = type === 'umrah' ? distance.trim() || null : null;
        body.old_price = off ? body.price : null;
        body.price = off ? salePrice : body.price;
        const wrongDate = (body.departures as string[]).find((d) => !isRealDate(d));
        if (wrongDate) throw new Error(`"${wrongDate}" is not a real date. Write each date as year-month-day, like 2027-01-23.`);
        if (pkg.id) {
          const [now] = await tools.db<PackageRecord[]>(`products?select=*&id=eq.${pkg.id}`);
          if (!now) throw new Error('This package was deleted by someone else.');
          if (contentOf(now) !== openedAs) {
            await tools.redraw();
            throw new Error('Someone else changed this package while you had it open. Nothing was saved. Press Cancel, open it again and make your change.');
          }
        }
        if (!pkg.id) {
          // A new package that matches one already in the list is not saved a second time.
          const existing = await tools.db<Array<{ title: string; price: number; departures: string[] | null }>>(
            'products?select=title,price,departures',
          );
          const offer = { title: String(body.title), price: Number(body.price), departures: body.departures as string[] };
          const twin = existing.find((k) =>
            sameOffer({ title: k.title, price: Number(k.price), departures: k.departures ?? [] }, offer),
          );
          if (twin) throw new Error(`"${twin.title}" is already in your list. Edit that package instead of adding it again.`);
        }
        const file = fileRef.current?.files?.[0];
        if (file) body.image_url = await uploadPackagePicture(tools.token, file);
        else if (removePic) body.image_url = null;

        await tools.change(
          pkg.id ? `products?id=eq.${pkg.id}` : 'products',
          pkg.id ? 'PATCH' : 'POST',
          body,
        );
        await tools.log(`package saved: ${String(body.title)}`);
        await refreshSite(tools);
        onClose();
        await tools.redraw();
      })
      .finally(() => setBusy(false));
  };

  return (
    <form className="box editor" onSubmit={handleSubmit}>
      <h3>{pkg.id ? 'Edit package' : 'New package'}</h3>
      <div className="fields">
        <label>
          Type
          <select
            name="type"
            value={type}
            onChange={(e) => {
              setTypeChosen(true);
              setType(e.target.value as PackageType);
            }}
          >
            {PACKAGE_TYPES.map((t) => (
              <option key={t} value={t}>
                {capital(t)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Name
          <input
            ref={titleRef}
            name="title"
            required
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              const guess = typeChosen ? null : guessPackageType(e.target.value);
              if (guess) setType(guess);
            }}
          />
          {!typeChosen && guessPackageType(title) ? <small>Type picked from the name. Change it if it is wrong.</small> : null}
        </label>
        <label>
          Location
          <input
            name="location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        </label>
        <label>
          Duration
          <input
            name="duration"
            placeholder="15 days"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          />
        </label>
        <label>
          Price {PRICE_UNIT[type] ?? 'per person'} (PKR)
          <MoneyInput value={priceStr} onChange={setPriceStr} required />
        </label>
        <label>
          Discount % (optional)
          <input
            type="number"
            min={0}
            max={90}
            step={1}
            placeholder="0"
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
          />
          {off > 0 && off <= 90 && amountOf(priceStr) > 0 ? (
            <small>Customers pay PKR {salePrice.toLocaleString('en-PK')}</small>
          ) : null}
        </label>
        {countSeats && (type === 'umrah' || type === 'tour') ? (
          <label>
            Seats left
            <input type="number" required min={0} max={999} step={1} value={seats} onChange={(e) => setSeats(e.target.value)} />
            <small>Goes down by itself when a booking is confirmed.</small>
          </label>
        ) : null}
        {type === 'umrah' ? (
          <label>
            Hotel distance from the Haram (optional)
            <input maxLength={60} placeholder="400 m" value={distance} onChange={(e) => setDistance(e.target.value)} />
          </label>
        ) : null}
      </div>

      {type === 'umrah' || type === 'tour' ? (
        <label className="check">
          <input
            type="checkbox"
            checked={countSeats}
            onChange={(e) => {
              setCountSeats(e.target.checked);
              setSeats(e.target.checked ? seatsBefore : '');
            }}
          />
          Count seats for this group (customers see how many are left)
        </label>
      ) : null}

      <label>
        What is included (separate with commas)
        <input
          name="includes"
          value={includes}
          onChange={(e) => setIncludes(e.target.value)}
        />
      </label>

      <label>
        Departure dates (like 2027-01-23, separate with commas; leave empty if any date)
        <input
          name="departures"
          value={departures}
          onChange={(e) => setDepartures(e.target.value)}
        />
      </label>

      <fieldset className="city-price-edit">
        <legend>Price by departure city (optional, for posters with a Karachi and a Lahore price)</legend>
        {cities.map((c, i) => (
          <div className="row" key={i}>
            <label>
              From city
              <input
                maxLength={40}
                placeholder="Lahore"
                value={c.city}
                onChange={(e) => setCities((all) => all.map((x, n) => (n === i ? { ...x, city: e.target.value } : x)))}
              />
            </label>
            <label>
              Price per person (PKR)
              <MoneyInput
                value={c.price}
                onChange={(v) => setCities((all) => all.map((x, n) => (n === i ? { ...x, price: v } : x)))}
              />
            </label>
            <button
              type="button"
              className="btn ghost"
              aria-label={`Remove ${c.city || 'this city'}`}
              onClick={() => setCities((all) => all.filter((_, n) => n !== i))}
            >
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn ghost"
          onClick={() =>
            setCities((all) =>
              all.length ? [...all, { city: '', price: '' }] : [{ city: 'Karachi', price: priceStr }, { city: '', price: '' }],
            )
          }
        >
          + Add a city price
        </button>
        {cities.length ? <small>Customers choose their city at checkout and pay that city&apos;s price. The main price above must be the lowest one.</small> : null}
      </fieldset>

      <label>
        Extra details, one per line (room prices, hotels, notes)
        <textarea
          name="highlights"
          rows={4}
          value={highlights}
          onChange={(e) => setHighlights(e.target.value)}
        />
      </label>

      <label>
        Picture (JPG, PNG or WebP, wide photos look best)
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            if (objectUrlRef.current) {
              URL.revokeObjectURL(objectUrlRef.current);
              objectUrlRef.current = null;
            }
            const file = e.target.files?.[0];
            if (file) {
              const url = URL.createObjectURL(file);
              objectUrlRef.current = url;
              setPreviewSrc(url);
            } else {
              setPreviewSrc(pkg.image_url || '');
            }
            setRemovePic(false);
          }}
        />
      </label>

      {previewSrc ? (
        <img className="package-pic" src={previewSrc} alt="Package picture" />
      ) : null}

      {pkg.image_url ? (
        <label className="check">
          <input
            type="checkbox"
            checked={removePic}
            onChange={(e) => {
              // The last choice counts: removing also drops a new file chosen before.
              setRemovePic(e.target.checked);
              if (fileRef.current) fileRef.current.value = '';
              setPreviewSrc(e.target.checked ? '' : pkg.image_url || '');
            }}
          />
          Remove this picture
        </label>
      ) : null}

      <label className="check">
        <input
          type="checkbox"
          name="active"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
        />
        Show to customers
      </label>

      <div className="row">
        <button className="btn" type="submit" disabled={busy}>
          {busy ? 'Please wait…' : pkg.id ? 'Save changes' : 'Add package'}
        </button>
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function PortalPackages({
  rows,
  loaded = true,
  tools,
}: {
  rows: PackageRecord[];
  /** False until the first list has arrived, so staff do not see "0 packages" for a moment. */
  loaded?: boolean;
  tools: PortalTools;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [newestFirst, setNewestFirst] = useState(true);
  const [status, setStatus] = useState<'all' | 'shown' | 'hidden' | 'expired'>('all');
  const [confirm, confirmDialog] = useConfirm();
  const today = todayIso();

  // Resting the mouse on a package picture shows the whole poster beside it, as on the website.
  const [peek, setPeek] = useState<{ src: string; width: number; left: number; top: number } | null>(null);
  const peekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hidePeek = () => {
    if (peekTimer.current) clearTimeout(peekTimer.current);
    setPeek(null);
  };
  useEffect(() => {
    window.addEventListener('scroll', hidePeek, { passive: true });
    // Edit, delete or a filter can remove the picture under the mouse, which then never reports "mouse left".
    window.addEventListener('pointerdown', hidePeek);
    window.addEventListener('keydown', hidePeek);
    return () => {
      hidePeek();
      window.removeEventListener('scroll', hidePeek);
      window.removeEventListener('pointerdown', hidePeek);
      window.removeEventListener('keydown', hidePeek);
    };
  }, []);
  const showPeek = (img: HTMLImageElement) => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    hidePeek();
    peekTimer.current = setTimeout(() => {
      const box = img.getBoundingClientRect();
      const ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
      const onLeft = box.left > window.innerWidth - box.right;
      const room = (onLeft ? box.left : window.innerWidth - box.right) - 32;
      const width = Math.min(380, room, (window.innerHeight - 130) * ratio);
      if (width < 240) return;
      const height = width / ratio + 12;
      setPeek({
        src: img.currentSrc || img.src,
        width,
        left: onLeft ? box.left - width - 24 : box.right + 24,
        top: Math.max(80, Math.min(box.top + box.height / 2 - height / 2, window.innerHeight - height - 16)),
      });
    }, 400);
  };

  const currentPkg =
    editing === 'new' ? {} : rows.find((p) => p.id === editing) || null;
  const activeCount = rows.filter((p) => p.active).length;
  // The list arrives newest first, so oldest first is the same list turned round.
  // Recent: saved in the last 7 days.
  const [recentSince] = useState(() => Date.now() - 7 * 24 * 60 * 60 * 1000);
  const isRecent = (p: PackageRecord) => Boolean(p.created_at) && new Date(p.created_at as string).getTime() >= recentSince;
  // Only packages the poster reader saved get a tag.
  const readerTag = (p: PackageRecord) => (p.source !== 'poster_reader' ? null : isRecent(p) ? 'Recent' : 'Poster reader');
  // Expired: the package has dates and every one of them has passed.
  const isExpired = (p: PackageRecord) => Boolean(p.departures?.length) && (p.departures || []).every((d) => d < today);
  const counts = {
    all: rows.length,
    shown: rows.filter((p) => p.active && !isExpired(p)).length,
    hidden: rows.filter((p) => !p.active).length,
    expired: rows.filter(isExpired).length,
  };
  const matchesStatus = (p: PackageRecord) =>
    status === 'all' ||
    (status === 'shown' && p.active && !isExpired(p)) ||
    (status === 'hidden' && !p.active) ||
    (status === 'expired' && isExpired(p));
  const shownRows = (newestFirst ? rows : [...rows].reverse()).filter(matchesStatus);

  return (
    <>
      {confirmDialog}
      {peek ? (
        <div className="poster-peek" aria-hidden="true" style={{ width: peek.width, left: peek.left, top: peek.top }}>
          <img src={peek.src} alt="" />
        </div>
      ) : null}
      <ReviewsPanel tools={tools} />
      <div className="toolbar">
        <span>
          {loaded ? `${rows.length} package${rows.length === 1 ? '' : 's'} · ${activeCount} showing to customers` : 'Loading packages…'}
        </span>
        <label className="sort-by">
          Show
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="all">All ({counts.all})</option>
            <option value="shown">Showing ({counts.shown})</option>
            <option value="hidden">Hidden ({counts.hidden})</option>
            <option value="expired">Expired ({counts.expired})</option>
          </select>
        </label>
        <label className="sort-by sort-next">
          Sort
          <select value={newestFirst ? 'new' : 'old'} onChange={(e) => setNewestFirst(e.target.value === 'new')}>
            <option value="new">Newest first</option>
            <option value="old">Oldest first</option>
          </select>
        </label>
        <button type="button" className="btn" onClick={() => setEditing('new')}>
          + Add package
        </button>
      </div>

      {currentPkg ? (
        <PackageForm
          key={editing || 'new'}
          pkg={currentPkg}
          onClose={() => setEditing(null)}
          tools={tools}
        />
      ) : null}

      {rows.length && !shownRows.length ? <p className="note">No packages match this filter.</p> : null}

      {rows.length ? (
        <div className="cards">
          {shownRows
            .filter((p) => p.id !== editing)
            .map((p) => {
              const allPassed = isExpired(p);
              return (
                <article key={p.id} className="box">
                  {p.image_url ? (
                    <img
                      className="package-pic"
                      src={p.image_url}
                      alt={p.title}
                      loading="lazy"
                      onMouseEnter={(e) => showPeek(e.currentTarget)}
                      onMouseLeave={hidePeek}
                    />
                  ) : null}
                  <div className="card-head">
                    <h3>
                      {p.title}
                      {readerTag(p) ? (
                        <span className="recent-tag" title="Saved by the poster reader">
                          {readerTag(p)}
                        </span>
                      ) : null}
                    </h3>
                    <button
                      type="button"
                      className={p.active ? 'badge toggle' : 'badge off toggle'}
                      aria-label={`${p.active ? 'Showing. Hide' : 'Hidden. Show'} ${p.title}`}
                      onClick={() =>
                        void tools.run(async () => {
                          await tools.change(`products?id=eq.${p.id}`, 'PATCH', {
                            active: !p.active,
                          });
                          await tools.log(
                            `package ${p.active ? 'hidden' : 'shown'}: ${p.title}`,
                          );
                          await refreshSite(tools);
                          await tools.redraw();
                        })
                      }
                    >
                      <span className="now">{p.active ? 'Showing' : 'Hidden'}</span>
                      <span className="next">{p.active ? 'Hide' : 'Show'}</span>
                    </button>
                  </div>

                  <p>
                    <b>PKR {Number(p.price).toLocaleString('en-PK')}</b> {PRICE_UNIT[p.type] ?? 'per person'} <WasPrice p={p} />
                  </p>
                  <CityPrices p={p} />
                  <p className="note">
                    {[capital(p.type), p.location, p.duration].filter(Boolean).join(' · ')}
                  </p>
                  <p>{(p.includes || []).join(', ')}</p>
                  {p.departures?.length ? (
                    <p className="note">
                      {allPassed
                        ? 'Dates passed (not shown on the website): '
                        : 'Departs: '}
                      {p.departures.join(', ')}
                    </p>
                  ) : null}

                  <div className="row">
                    <button
                      type="button"
                      className="icon-btn edit"
                      title="Edit"
                      aria-label={`Edit ${p.title}`}
                      onClick={() => setEditing(p.id)}
                    >
                      <ActionIcon name="edit" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn delete"
                      title="Delete"
                      aria-label={`Delete ${p.title}`}
                      onClick={async () => {
                        if (!(await confirm(`Delete "${p.title}"?`))) return;
                        void tools.run(async () => {
                          await tools.change(`products?id=eq.${p.id}`, 'DELETE');
                          await tools.log(`package deleted: ${p.title}`);
                          await refreshSite(tools);
                          await tools.redraw();
                        });
                      }}
                    >
                      <ActionIcon name="delete" />
                    </button>
                  </div>
                </article>
              );
            })}
        </div>
      ) : (
        <p className="empty" role={loaded ? undefined : 'status'}>
          {loaded ? 'No packages yet.' : 'Loading packages…'}
        </p>
      )}
    </>
  );
}
