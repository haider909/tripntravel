import { formatPKR } from '@/lib/site';
import { discountPercent, type PackageRecord } from '@/lib/packages';

/** The crossed-out regular price and "10% off", shown only while a package has a discount. */
export function WasPrice({ p }: { p: Pick<PackageRecord, 'price' | 'old_price'> }) {
  const off = discountPercent(p);
  if (!off) return null;
  return (
    <span className="was-price">
      <s aria-label={`Was ${formatPKR(p.old_price!)}`}>{formatPKR(p.old_price!)}</s>
      <span className="off-badge">{off}% off</span>
    </span>
  );
}
