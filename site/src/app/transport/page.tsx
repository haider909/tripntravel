import type { Metadata } from 'next';
import { ServiceListPage } from '@/components/ServiceListPage';
import { buildPageMetadata } from '@/lib/seo';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;

const INFO = {
  path: '/transport/',
  crumb: 'Transport',
  title: 'Airport Transfers and Car Hire | TripnTravel',
  description: 'Airport pickups, private cars, vans and coaches in Pakistan, Saudi Arabia and abroad, including Umrah transport. Booked through TripnTravel in Karachi.',
};

export const metadata: Metadata = buildPageMetadata(INFO);

export default function TransportPage() {
  return (
    <ServiceListPage
      info={INFO}
      mode="transport"
      title="Transport"
      intro="Airport transfers, private cars, vans and group coaches."
      heading="Transport and prices"
      ask="Ask for transport"
      request="Transport booking. Pickup point, date and time"
    />
  );
}
