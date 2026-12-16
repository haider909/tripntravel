// Small hand-drawn travel doodles around a section heading. Decoration only, so screen readers skip them.
export function Doodles() {
  const line = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.4,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;

  return (
    <div className="doodles" aria-hidden="true">
      {/* Paper plane with a looping trail */}
      <svg className="doodle d-plane" viewBox="0 0 96 72" {...line}>
        <path
          d="M4 66c16 2 28-6 30-16 2-9-10-12-12-3-2 10 16 13 30-5"
          strokeDasharray="2 7"
        />
        <path d="M51 22l41-18-15 41-10-15-16-8zM67 30L92 4M67 30l-2 14 7-7" />
      </svg>

      {/* Suitcase with a sticker */}
      <svg className="doodle d-case" viewBox="0 0 72 80" {...line}>
        <path d="M11 25c16-2 33-2 50 0 2 15 2 29 0 43-17 2-33 2-50 0-2-14-2-28 0-43z" />
        <path d="M26 24c-1-18 21-18 20 0M23 70v6M49 70v6M24 31v31M48 31v31" />
        <circle cx="36" cy="47" r="6" />
        <path d="M62 10l4-6M66 17l6-2" />
      </svg>

      {/* Map pin on a dotted path */}
      <svg className="doodle d-pin" viewBox="0 0 72 80" {...line}>
        <path d="M36 62C21 45 15 35 15 25 15 12 24 5 36 5s21 7 21 20c0 10-6 20-21 37z" />
        <circle cx="36" cy="25" r="8" />
        <path d="M8 72c18 8 38 8 56 0" strokeDasharray="2 7" />
      </svg>

      {/* Crescent and stars */}
      <svg className="doodle d-moon" viewBox="0 0 80 80" {...line}>
        <path d="M45 12C25 10 10 25 11 43c1 18 17 30 35 27 11-2 19-9 23-18-25 10-47-14-24-40z" />
        <path d="M58 12l3 10 10 3-10 3-3 10-3-10-10-3 10-3zM72 66l1 8M68 70h9" />
      </svg>
    </div>
  );
}
