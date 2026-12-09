import React from 'react';

export function NavIcon({ name }: { name: 'home' | 'flights' | 'umrah' | 'visas' | 'tours' | 'chevron' | 'account' | 'menu' }) {
  const paths: Record<typeof name, React.ReactNode> = {
    home: <path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" />,
    flights: (
      <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
    ),
    umrah: (
      <path d="M2 21h20M4 21V9M20 21V9M4 6v.01M20 6v.01M7 21v-6c0-3 3-4 5-6 2 2 5 3 5 6v6M12 9V5M10.5 21v-3a1.5 1.5 0 0 1 3 0v3" />
    ),
    visas: (
      <>
        <rect x="4" y="2" width="16" height="20" rx="2" />
        <circle cx="12" cy="10" r="4" />
        <path d="M8 10h8M12 6c2 2 2 6 0 8M12 6c-2 2-2 6 0 8M9 18h6" />
      </>
    ),
    tours: (
      <>
        <rect x="3" y="7" width="18" height="13" rx="2" />
        <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M8 7v13M16 7v13" />
      </>
    ),
    chevron: <path d="M6 9l6 6 6-6" />,
    account: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
      </>
    ),
    menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  };
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

export type GlyphName =
  | 'wallet'
  | 'chat'
  | 'pin'
  | 'group'
  | 'plane'
  | 'mosque'
  | 'passport'
  | 'suitcase'
  | 'hotel'
  | 'shield'
  | 'bus'
  | 'briefcase';

const GLYPH_SHAPES: Record<GlyphName, React.ReactNode> = {
  wallet: (
    <>
      <path d="M3 7a2 2 0 0 1 2-2h12v3M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-3M3 7a2 2 0 0 0 2 2h14a1 1 0 0 1 1 1v2" />
      <path d="M16 12h5v4h-5a2 2 0 0 1 0-4z" />
    </>
  ),
  chat: (
    <>
      <path d="M4 5h16v11H9l-5 4z" />
      <path d="M8 9h8M8 12h5" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  group: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3.5 2.7-5.5 6-5.5s6 2 6 5.5M16 5.2a3 3 0 0 1 0 5.6M17.5 14.8c2.1.6 3.5 2.4 3.5 5.2" />
    </>
  ),
  plane: (
    <>
      <path d="M21 3L3 10.5l7 2.5 2.5 7z" />
      <path d="M21 3l-11 10" />
    </>
  ),
  mosque: (
    <path d="M2 21h20M4 21V9M20 21V9M7 21v-6c0-3 3-4 5-6 2 2 5 3 5 6v6M12 9V5" />
  ),
  passport: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <circle cx="12" cy="10" r="3.5" />
      <path d="M9 17h6" />
    </>
  ),
  suitcase: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7V4h6v3M8 7v13M16 7v13" />
    </>
  ),
  hotel: (
    <>
      <path d="M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6" />
      <circle cx="7" cy="11" r="2" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l8 3v5c0 5-3.4 8.4-8 10-4.600-1.600-8-5-8-10V6z" />
      <path d="M9 12l2 2 4-4" />
    </>
  ),
  bus: (
    <>
      <rect x="4" y="4" width="16" height="13" rx="3" />
      <path d="M4 11h16M8 17v2.500M16 17v2.500M8 14h.01M16 14h.01" />
    </>
  ),
  briefcase: <path d="M4 4h16v11H4zM12 15v5M8 20h8M8 11l3-3 2 2 3-3" />,
};

export function Glyph({ name }: { name: GlyphName }) {
  return (
    <span className="glyph">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {GLYPH_SHAPES[name]}
      </svg>
    </span>
  );
}

export function FacebookBadge() {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#1877F2" />
      <g fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path
          fill="#fff"
          stroke="none"
          d="M13.4 23.9v-8.3h2.8l.5-3.5h-3.3V9.9c0-1 .5-1.9 2-1.9h1.5V5s-1.4-.2-2.7-.2c-2.7 0-4.5 1.700-4.500 4.700v2.600H6.700v3.500h3v8.300c1.200.2 2.500.2 3.700 0z"
        />
      </g>
    </svg>
  );
}

export function InstagramBadge() {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
      <defs>
        <linearGradient id="tt-insta" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#FEDA75" />
          <stop offset=".3" stopColor="#FA7E1E" />
          <stop offset=".55" stopColor="#D62976" />
          <stop offset=".8" stopColor="#962FBF" />
          <stop offset="1" stopColor="#4F5BD5" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="12" fill="url(#tt-insta)" />
      <g fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <rect x="5.8" y="5.8" width="12.4" height="12.4" rx="3.8" />
        <circle cx="12" cy="12" r="3" />
        <path d="M15.7 8.3h.01" />
      </g>
    </svg>
  );
}

const WHATSAPP_MARK = (
  <>
    <path d="M5.4 18.600l1-3.400a7.200 7.200 0 1 1 2.600 2.500z" />
    <path
      fill="#fff"
      stroke="none"
      d="M9.300 8.400c.3-.3.900-.3 1.100.1l.8 1.800c.1.3-.4.8-.6 1.100.7 1.400 1.800 2.400 3.200 3.100.3-.3.7-.9 1-.9l1.8.9c.2.2.1 1-.3 1.4-.5.6-1.400.9-2.300.7-2.700-.7-5-3-5.600-5.200-.2-1.200.3-2.300.9-3z"
    />
  </>
);

export function WhatsAppBadge() {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#25D366" />
      <g fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        {WHATSAPP_MARK}
      </g>
    </svg>
  );
}

export function WhatsAppFloatIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="#fff"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {WHATSAPP_MARK}
    </svg>
  );
}

export function SunIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

export function MoonIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}

export function EyeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function ActionIcon({ name }: { name: 'edit' | 'delete' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d={
          name === 'edit'
            ? 'M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'
            : 'M3 6h18 M8 6V4h8v2 M19 6l-1 14H6L5 6 M10 11v5 M14 11v5'
        }
      />
    </svg>
  );
}
