import type { Metadata } from 'next';
import { HeroSection } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { PAGE_META } from '@/lib/content';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { SITE } from '@/lib/site';

export const metadata: Metadata = buildPageMetadata(PAGE_META.contact);

export default function ContactPage() {
  const encodedAddress = encodeURIComponent(SITE.address);

  return (
    <>
      <JsonLd json={buildPageJsonLd(PAGE_META.contact)} />

      <HeroSection
        crumb={PAGE_META.contact.crumb}
        title="Contact our Karachi office"
        intro="Call, WhatsApp, email, or come in."
      />

      <section className="sec">
        <div className="wrap">
          <h2>Office details</h2>
          <dl className="details">
            <dt>Office</dt>
            <dd>
              {SITE.address}
              <br />
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodedAddress}`}
                rel="noopener"
              >
                Find us on Google Maps
              </a>
            </dd>
            <dt>Hours</dt>
            <dd>Monday to Saturday, 10am to 9pm · Sunday closed</dd>
            <dt>Phone and WhatsApp</dt>
            <dd>
              <a href={`tel:+${SITE.callDigits}`}>{SITE.callPhone}</a>
              <br />
              <a href={SITE.wa('Salam TripnTravel.')} target="_blank" rel="noopener">WhatsApp {SITE.phone}</a>
            </dd>
            <dt>Email</dt>
            <dd>
              <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
            </dd>
            <dt>Languages</dt>
            <dd>
              English,{' '}
              <span className="ur" lang="ur" dir="rtl">
                اردو
              </span>
            </dd>
            <dt>Follow us</dt>
            <dd>
              <a href={SITE.facebook} rel="noopener">
                Facebook
              </a>{' '}
              ·{' '}
              <a href={SITE.instagram} rel="noopener">
                Instagram
              </a>
            </dd>
          </dl>

          <iframe
            className="map"
            title="Map to the TripnTravel office"
            src={`https://www.google.com/maps?q=${encodedAddress}&z=16&output=embed`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </div>
      </section>
    </>
  );
}
