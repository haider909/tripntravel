import type { Metadata } from 'next';
import { ServiceListPage } from '@/components/ServiceListPage';
import { buildPageMetadata } from '@/lib/seo';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;

const INFO = {
  path: '/insurance/',
  crumb: 'Travel insurance',
  title: 'Travel Insurance from Karachi | TripnTravel',
  description: 'Medical and Schengen-compliant travel insurance, arranged by TripnTravel in Karachi.',
};

export const metadata: Metadata = buildPageMetadata(INFO);

export default function InsurancePage() {
  return (
    <ServiceListPage
      info={INFO}
      mode="insurance"
      title="Travel insurance"
      intro="Medical and Schengen-compliant cover where the trip or visa needs it."
      heading="Insurance plans and prices"
      ask="Ask for cover"
      request="Travel insurance. Travel dates"
    />
  );
}
