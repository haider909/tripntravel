'use client';

/** Tick boxes for the extras. */
export function AddOns({
  options,
  chosen,
  onChange,
}: {
  options: readonly string[];
  chosen: readonly string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <fieldset className="addons">
      <legend>Add to your trip (optional)</legend>
      <div>
        {options.map((name) => (
          <label key={name} className="check">
            <input
              type="checkbox"
              checked={chosen.includes(name)}
              onChange={(e) => onChange(e.target.checked ? [...chosen, name] : chosen.filter((n) => n !== name))}
            />
            {name}
          </label>
        ))}
      </div>
      <p className="note">We send you the price of each before anything is charged.</p>
    </fieldset>
  );
}
