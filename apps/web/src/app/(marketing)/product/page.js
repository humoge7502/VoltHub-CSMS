import Link from 'next/link';
import { DemoNote } from '../../../components/marketing-shell';

export const metadata = {
  title: 'Product',
  description:
    'VoltHub CSMS product surface — OCPP gateway, reservations, metering, control plane, enterprise tenancy.',
};

const PILLARS = [
  {
    n: '01',
    t: 'Charge-point connectivity',
    d: 'OCPP 1.6J gateway with an allow-listed command console, awaited CALLRESULT handling, and typed error codes. OCPP 2.0.1 architecture is documented separately in the repo (docs/ocpp-2.0.1-architecture.md).',
  },
  {
    n: '02',
    t: 'Reservations & metering',
    d: 'Reservation overlap is prevented at the database constraint level. Meter ticks land in both the billing path and the telemetry pipeline through one transaction boundary.',
  },
  {
    n: '03',
    t: 'Smart-charging control plane',
    d: 'Deterministic linear-programme scheduling over site power caps, with an explicit certify → plan → actuate → verify loop and per-site opt-in. No AI output can actuate hardware.',
  },
  {
    n: '04',
    t: 'Enterprise tenancy',
    d: 'Organisations, sites, granular RBAC, API keys, service accounts, webhooks, usage metering, audit export and tenant isolation (out-of-org resources return 404).',
  },
  {
    n: '05',
    t: 'Advisory AI rail',
    d: 'Hourly demand forecasts with conformal intervals, statistical anomaly flags, drift monitoring, model card and feature-occlusion explanations. Advisory-only: it cannot bill or curtail.',
  },
  {
    n: '06',
    t: 'Signed prepaid wallet',
    d: 'EIP-191 signed top-ups — no card data is collected or stored. Every signature is credited once and the ledger is append-only.',
  },
];

export default function ProductPage() {
  return (
    <>
      <section className="hero">
        <div className="micro">PRODUCT · TWO ENGINES, ONE TRANSACTION BOUNDARY</div>
        <h1 className="display" style={{ margin: 'var(--sp-3) 0 0' }}>
          Built for operators
          <br />
          who need receipts.
        </h1>
        <p className="lede" style={{ marginTop: 'var(--sp-4)' }}>
          VoltHub is a charge-point management system covering driver discovery, reservations, metering, billing,
          smart-charging control, advisory AI guidance and enterprise administration.
        </p>
        <div style={{ display: 'flex', gap: 'var(--sp-2)', marginTop: 'var(--sp-5)', flexWrap: 'wrap' }}>
          <Link href="/pricing" className="btn pri">
            See pricing
          </Link>
          <Link href="/demo" className="btn">
            Request a demo
          </Link>
          <Link href="/dashboard" className="btn">
            Operator console
          </Link>
        </div>
        <DemoNote />
      </section>
      <section className="sec">
        <div className="sec-h">
          <h2>Capability map</h2>
          <p>
            Every capability below is present in the codebase; where a vendor integration is unavailable it reports 503
            instead of pretending.
          </p>
        </div>
        <div className="grid cards">
          {PILLARS.map((p) => (
            <article key={p.n} className="card">
              <span className="secnum">{p.n}</span>
              <h3 style={{ margin: 'var(--sp-2) 0', textTransform: 'none', letterSpacing: 0 }}>{p.t}</h3>
              <p style={{ color: 'var(--tx2)', fontSize: 13, margin: 0 }}>{p.d}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
