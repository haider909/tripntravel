// Logos for the ways to pay. The bank picture has no words, so its name is written beside it.
const WAYS = [
  { name: 'JazzCash', file: 'jazzcash', width: 169, height: 132, onDark: true },
  { name: 'Easypaisa', file: 'easypaisa', width: 131, height: 132, onDark: true },
  { name: 'Raast', file: 'raast', width: 123, height: 132 },
  { name: 'Bank transfer', file: 'bank', width: 136, height: 72, showName: true },
];

/** Only the ways to pay that have saved details. */
export function PaymentBadges({ ways }: { ways: string[] }) {
  return (
    <ul className="pay-badges notranslate" translate="no" aria-label="Ways to pay">
      {WAYS.filter((way) => ways.includes(way.name)).map((way) => (
        <li key={way.file}>
          <img
            className={way.onDark ? 'on-light' : undefined}
            src={`/img/pay/${way.file}.webp`}
            width={way.width}
            height={way.height}
            alt={way.showName ? '' : way.name}
            loading="lazy"
          />
          {way.onDark ? (
            // The same logo with white lettering, for dark backgrounds.
            <img className="on-dark" src={`/img/pay/${way.file}-dark.webp`} width={way.width} height={way.height} alt={way.name} loading="lazy" />
          ) : null}
          {way.showName ? way.name : null}
        </li>
      ))}
    </ul>
  );
}
