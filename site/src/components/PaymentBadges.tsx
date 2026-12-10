// Logos for the ways to pay. The bank picture has no words, so its name is written beside it.
const WAYS = [
  { name: 'Visa', file: 'visa' },
  { name: 'Mastercard', file: 'mastercard' },
  { name: 'JazzCash', file: 'jazzcash' },
  { name: 'Easypaisa', file: 'easypaisa' },
  { name: 'Raast', file: 'raast' },
  { name: 'Bank transfer', file: 'bank', showName: true },
];

export function PaymentBadges() {
  return (
    <ul className="pay-badges notranslate" translate="no" aria-label="Ways to pay">
      {WAYS.map((way) => (
        <li key={way.file}>
          <img src={`/img/pay/${way.file}.webp`} alt={way.showName ? '' : way.name} loading="lazy" />
          {way.showName ? way.name : null}
        </li>
      ))}
    </ul>
  );
}
