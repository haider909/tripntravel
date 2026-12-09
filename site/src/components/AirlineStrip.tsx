import { AIRLINES } from '@/lib/site';

function AirlineList({ hidden }: { hidden?: boolean }) {
  return (
    <ul className="airlines" aria-hidden={hidden || undefined}>
      {AIRLINES.map(([code, name]) => (
        <li key={code}>
          <span className={`lg lg-${code}`} role="img" aria-label={name} title={name} />
        </li>
      ))}
    </ul>
  );
}

export function AirlineStrip() {
  return (
    <section className="sec white">
      <div className="wrap center">
        <h2 className="small">Airlines we book include</h2>
        <div className="marquee">
          <div className="marquee-track">
            <AirlineList />
            <AirlineList hidden />
          </div>
        </div>
      </div>
    </section>
  );
}
