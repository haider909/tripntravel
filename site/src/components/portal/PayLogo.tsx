/** The official logo of a way to pay, on a white tile so it reads on light and dark screens. */
const FILES: ReadonlyArray<readonly [RegExp, readonly string[]]> = [
  [/jazzcash/i, ['jazzcash']],
  [/easypaisa/i, ['easypaisa']],
  [/raast/i, ['raast']],
  [/card/i, ['visa', 'mastercard']],
  [/bank/i, ['bank']],
];

export function PayLogo({ method }: { method: string }) {
  const files = FILES.find(([pattern]) => pattern.test(method))?.[1];
  if (!files) return null;
  return (
    <span className="pay-chip" aria-hidden="true">
      {files.map((file) => (
        <img key={file} src={`/img/pay/${file}.webp`} alt="" />
      ))}
    </span>
  );
}
