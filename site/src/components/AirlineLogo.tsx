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
  return icon ? (
    <span className="fare-logo">
      <img src={icon} alt="" width={34} height={34} />
    </span>
  ) : null;
}
