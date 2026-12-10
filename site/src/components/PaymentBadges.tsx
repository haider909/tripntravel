// Name badges for the ways to pay. Swap in each company's official logo file when we have them.
const WAYS = ['Visa', 'Mastercard', 'JazzCash', 'Easypaisa', 'Bank transfer'];

export function PaymentBadges() {
  return (
    <ul className="pay-badges notranslate" translate="no" aria-label="Ways to pay">
      {WAYS.map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ul>
  );
}
