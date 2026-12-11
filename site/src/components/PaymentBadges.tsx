// Logos for the ways to pay. The bank picture has no words, so its name is written beside it.
const WAYS = [
  { name: 'Visa', file: 'visa', onDark: true },
  { name: 'Mastercard', file: 'mastercard' },
  { name: 'JazzCash', file: 'jazzcash', onDark: true },
  { name: 'Easypaisa', file: 'easypaisa', onDark: true },
  { name: 'Raast', file: 'raast' },
  { name: 'Bank transfer', file: 'bank', showName: true },
];

export function PaymentBadges({ cards }: { cards: boolean }) {
  return (
    <ul className="pay-badges notranslate" translate="no" aria-label="Ways to pay">
      {WAYS.filter((way) => cards || (way.file !== 'visa' && way.file !== 'mastercard')).map((way) => (
        <li key={way.file}>
          <img
            className={way.onDark ? 'on-light' : undefined}
            src={`/img/pay/${way.file}.webp`}
            alt={way.showName ? '' : way.name}
            loading="lazy"
          />
          {way.onDark ? (
            // The same logo with white lettering, for dark backgrounds.
            <img className="on-dark" src={`/img/pay/${way.file}-dark.webp`} alt={way.name} loading="lazy" />
          ) : null}
          {way.showName ? way.name : null}
        </li>
      ))}
    </ul>
  );
}
