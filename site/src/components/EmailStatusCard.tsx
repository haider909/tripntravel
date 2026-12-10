import React from 'react';
import { SITE } from '@/lib/site';

const ICONS = {
  mail: (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2" />
      <path d="M3.5 7l8.5 6.5L20.5 7" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  alert: (
    <>
      <path d="M12 4l9 16H3z" />
      <path d="M12 10v4.5M12 17.5v.1" />
    </>
  ),
};

// The full-page card for each step of an email link: sent, confirmed, or not working.
export function EmailStatusCard({
  icon,
  eyebrow,
  title,
  text,
  steps,
  children,
}: {
  icon: keyof typeof ICONS;
  eyebrow: string;
  title: string;
  text: React.ReactNode;
  steps?: string[];
  children: React.ReactNode;
}) {
  return (
    <section className={`sec notice-page${icon === 'alert' ? ' tone-alert' : ''}`}>
      <div className="wrap">
        <div className="notice-card">
          <span className="notice-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {ICONS[icon]}
            </svg>
          </span>
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p className="notice-text" role="status">
            {text}
          </p>

          {steps ? (
            <ol className="notice-steps">
              {steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          ) : null}

          <div className="actions middle">{children}</div>

          <p className="notice-help">
            Need help? Message us on{' '}
            <a href={SITE.wa('Hi, I need help with my account')} target="_blank" rel="noopener">
              WhatsApp
            </a>{' '}
            or call <a href={`tel:${SITE.phone.replace(/\s/g, '')}`}>{SITE.phone}</a>.
          </p>
        </div>
      </div>
    </section>
  );
}
