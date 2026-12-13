import { AIRLINES } from '@/lib/site';

// Each airline's own website, opened from its logo.
const WEBSITES: Record<string, string> = {
  'PK': 'https://www.piac.com.pk',
  'PA': 'https://www.airblue.com',
  'PF': 'https://www.airsial.com',
  '9P': 'https://www.flyjinnah.com',
  'ER': 'https://www.sereneair.com',
  'EK': 'https://www.emirates.com',
  'FZ': 'https://www.flydubai.com',
  'QR': 'https://www.qatarairways.com',
  'EY': 'https://www.etihad.com',
  'SV': 'https://www.saudia.com',
  'XY': 'https://www.flynas.com',
  'G9': 'https://www.airarabia.com',
  'TK': 'https://www.turkishairlines.com',
  'GF': 'https://www.gulfair.com',
  'WY': 'https://www.omanair.com',
  'OV': 'https://www.salamair.com',
  'KU': 'https://www.kuwaitairways.com',
  'J2': 'https://www.azal.az',
  'RJ': 'https://www.rj.com',
  'MS': 'https://www.egyptair.com',
  'ME': 'https://www.mea.com.lb',
  'UL': 'https://www.srilankan.com',
  'TG': 'https://www.thaiairways.com',
  'MH': 'https://www.malaysiaairlines.com',
  'CZ': 'https://www.csair.com',
  'BA': 'https://www.britishairways.com',
  'VS': 'https://www.virginatlantic.com',
  'LH': 'https://www.lufthansa.com',
  'KL': 'https://www.klm.com',
  'AF': 'https://www.airfrance.com',
};

function AirlineList({ hidden }: { hidden?: boolean }) {
  return (
    <ul className="airlines" aria-hidden={hidden || undefined}>
      {AIRLINES.map(([code, name]) => (
        <li key={code}>
          <a
            href={WEBSITES[code]}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${name} website (opens in a new tab)`}
            title={`${name} website`}
            tabIndex={hidden ? -1 : undefined}
          >
            <span className={`lg lg-${code}`} />
          </a>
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
