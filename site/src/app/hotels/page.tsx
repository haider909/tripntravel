import type { Metadata } from 'next';
import { ServiceListPage } from '@/components/ServiceListPage';
import { buildPageMetadata } from '@/lib/seo';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;

const INFO = {
  path: '/hotels/',
  crumb: 'Hotels',
  title: 'Hotel Booking from Karachi | TripnTravel',
  description: 'Hotels for Umrah, holidays and business trips, booked through TripnTravel in Karachi.',
};

export const metadata: Metadata = buildPageMetadata(INFO);

export default function HotelsPage() {
  return (
    <ServiceListPage
      info={INFO}
      mode="hotel"
      title="Hotels"
      intro="Pick one of our hotels, or tell us the city and dates and we will find one."
      heading="Hotels and prices"
      ask="Ask for a hotel"
      request="Hotel booking. City, dates, rooms"
    />
  );
}
