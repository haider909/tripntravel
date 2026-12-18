import { AIRLINES } from '@/lib/site';

/** The airline's official logo from our own set; the fare service's small icon only for airlines we have none for. */
export function AirlineLogo({ flightNumbers, icon }: { flightNumbers: string; icon?: string }) {
  const code = flightNumbers.split(' ')[0];
  if (AIRLINES.some(([c]) => c === code)) {
    return (
      <span className="fare-logo" aria-hidden="true">
        <span className={`lg lg-${code}`} />
      </span>
    );
  }
  // Airlines outside our set still get their logo: the icon the fare search sent, or Google Flights' logo for that airline code.
  if (!icon && /^[A-Z0-9]{2}$/.test(code)) icon = `https://www.gstatic.com/flights/airline_logos/70px/${code}.png`;
  return icon ? (
    <span className="fare-logo">
      <img src={icon} alt="" width={34} height={34} />
    </span>
  ) : null;
}
