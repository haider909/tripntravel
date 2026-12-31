import { capital, words } from './labels';

/** Status buttons above a list, each with how many rows it has. */
export function FilterBar({
  value,
  onChange,
  statuses,
  rows,
}: {
  value: string;
  onChange: (status: string) => void;
  statuses: readonly string[];
  rows: Array<{ status: string }>;
}) {
  return (
    <div className="chips" role="group" aria-label="Show">
      {['all', ...statuses].map((s) => {
        const count = s === 'all' ? rows.length : rows.filter((r) => r.status === s).length;
        return (
          <button
            key={s}
            type="button"
            className="chip"
            aria-pressed={value === s}
            onClick={() => onChange(s)}
          >
            {capital(words(s))} {count}
          </button>
        );
      })}
    </div>
  );
}

/** The search box above a list, and how many rows are shown. */
export function ListSearch({
  label,
  placeholder,
  value,
  onChange,
  shown,
  loaded,
  more,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (text: string) => void;
  shown: number;
  loaded: number;
  /** Older rows are not loaded yet. */
  more: boolean;
}) {
  return (
    <div className="portal-search">
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="note" role="status">
        {value.trim() ? `${shown} found` : `${shown} of ${loaded}${more ? ' newest' : ''}`}
      </span>
    </div>
  );
}
