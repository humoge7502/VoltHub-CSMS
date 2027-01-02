import Link from 'next/link';

// Public marketing sub-navigation. Rendered inside the existing root layout so the
// primary console topbar stays untouched.
export const MARKETING_LINKS = [
  ['/product', 'Product'],
  ['/pricing', 'Pricing'],
  ['/security', 'Security'],
  ['/integrations', 'Integrations'],
  ['/docs', 'Docs'],
  ['/demo', 'Demo'],
];

export function MarketingNav() {
  return (
    <nav
      aria-label="Marketing pages"
      style={{
        display: 'flex',
        gap: 'var(--sp-2)',
        flexWrap: 'wrap',
        padding: 'var(--sp-3) 0',
        borderBottom: '1px solid var(--hair)',
      }}
    >
      {MARKETING_LINKS.map(([href, label]) => (
        <Link key={href} href={href} className="btn sm">
          {label}
        </Link>
      ))}
    </nav>
  );
}

// Explicit badge for anything simulated/demo — used on every marketing page so no
// visitor mistakes a seeded corridor for live customer telemetry.
export function DemoNote({ children }) {
  return (
    <p className="micro" style={{ marginTop: 'var(--sp-3)', color: 'var(--tx3)' }}>
      DEMO MODE · {children || 'All figures on this site come from the seeded demo deployment, not customer accounts.'}
    </p>
  );
}
