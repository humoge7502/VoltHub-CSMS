import Link from 'next/link';
import { DemoNote } from '../../../components/marketing-shell';

export const metadata = {
  title: 'Pricing',
  description: 'VoltHub published per-connector pricing — Garage, Network, Grid, Enterprise and OEM tiers.',
};

const TIERS = [
  {
    name: 'GARAGE',
    price: 'free',
    unit: 'self-host',
    who: 'Small sites evaluating the platform',
    features: [
      '≤ 10 connectors',
      'OCPP 1.6J gateway',
      'Reservations, wallet, invoices',
      'Basic telemetry & dashboards',
      'Community support',
    ],
  },
  {
    name: 'NETWORK',
    price: '₹999',
    unit: 'per connector / month (indicative)',
    who: 'Public charging networks on OCPP 1.6J hardware',
    features: [
      'Unlimited connectors',
      'Multi-operator station scoping',
      'Enterprise tenancy & RBAC',
      'Webhooks, API keys, exports',
      'Audit log retention',
    ],
  },
  {
    name: 'GRID',
    price: '₹2,499',
    unit: 'per connector / month (indicative)',
    who: 'Fleet depots with demand-charge exposure',
    features: [
      'Everything in Network',
      'FC-HCC smart-charging control plane',
      'Deterministic LP scheduling',
      'Carbon intensity receipts',
      'Priority support',
    ],
  },
  {
    name: 'ENTERPRISE / OEM',
    price: 'custom',
    unit: 'per order form',
    who: 'Multi-site operators and white-label partners',
    features: [
      'Custom retention & SSO architecture',
      'Dedicated deployment or region',
      'White-label branding',
      'SLA and onboarding agreement',
    ],
  },
];

export default function PricingPage() {
  return (
    <>
      <section className="hero">
        <div className="micro">PRICING · PUBLISHED PER CONNECTOR</div>
        <h1 className="display" style={{ margin: 'var(--sp-3) 0 0' }}>
          Priced like infrastructure.
        </h1>
        <p className="lede" style={{ marginTop: 'var(--sp-4)' }}>
          Indicative list pricing for the demo deployment. Final commercial terms are set in an order form; taxes are
          exclusive. Enterprise and OEM pricing is quoted per deployment scope.
        </p>
      </section>
      <section className="sec">
        <div className="grid cards">
          {TIERS.map((t) => (
            <article
              key={t.name}
              className="card hl"
              style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}
            >
              <div className="micro">{t.name}</div>
              <div className="num" style={{ fontSize: '1.8rem', lineHeight: 1.1 }}>
                {t.price}
              </div>
              <div className="micro">{t.unit}</div>
              <p style={{ color: 'var(--tx2)', fontSize: 13, margin: 0 }}>{t.who}</p>
              <ul style={{ margin: 'var(--sp-2) 0 0', paddingLeft: 18, color: 'var(--tx2)', fontSize: 13 }}>
                {t.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <Link
                href={t.name === 'ENTERPRISE / OEM' ? '/demo' : '/signup'}
                className={`btn ${t.name === 'GRID' ? 'pri' : ''}`}
                style={{ marginTop: 'auto', justifyContent: 'center' }}
              >
                {t.name === 'ENTERPRISE / OEM' ? 'Talk to us' : 'Start'}
              </Link>
            </article>
          ))}
        </div>
        <DemoNote>Prices shown are indicative for this demo build and are not a billing quote.</DemoNote>
      </section>
    </>
  );
}
