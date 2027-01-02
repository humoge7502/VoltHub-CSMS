import Link from 'next/link';
import { DemoNote } from '../../../components/marketing-shell';

export const metadata = {
  title: 'Security',
  description:
    'VoltHub security architecture — RBAC, tenant isolation, signed wallet rail, audit logging, OWASP ASVS mapping.',
};

const CONTROLS = [
  [
    'Authentication',
    'Argon2id password hashing, 15-minute access tokens, rotating httpOnly refresh cookies with family-wide revocation on reuse.',
  ],
  [
    'Tenant isolation',
    'Every enterprise route resolves tenant context from bearer JWT or X-API-Key. Out-of-scope resources return 404 to avoid existence leaks.',
  ],
  [
    'Grant escalation guard',
    'API keys, service accounts and invitations can never receive a permission the caller does not hold.',
  ],
  [
    'Signed wallet rail',
    'EIP-191 signed top-ups; no card numbers or CVVs are collected or stored. Each signature credits the ledger once.',
  ],
  [
    'Audit trail',
    'Auth, admin, AI and enterprise mutations write audit rows. Export available to authorised roles via POST /api/v1/exports.',
  ],
  [
    'Rate limiting & headers',
    'Security headers on both API and web layers, CORS allow-list, login throttle, payload caps on REST and OCPP WS.',
  ],
  [
    'Advisory AI guardrail',
    'AI endpoints are staff-only, station-scope checked, and cannot mutate charging, billing or connector state.',
  ],
];

export default function SecurityPage() {
  return (
    <>
      <section className="hero">
        <div className="micro">SECURITY · ARCHITECTURE & CONTROLS</div>
        <h1 className="display" style={{ margin: 'var(--sp-3) 0 0' }}>
          Describe the controls,
          <br />
          not the badges.
        </h1>
        <p className="lede" style={{ marginTop: 'var(--sp-4)' }}>
          We do not claim certifications we have not audited. Below are the concrete controls implemented in this
          codebase, each traceable to source and tests. See the disclosure contact on{' '}
          <Link href="/docs" className="link">
            Docs
          </Link>{' '}
          for reporting issues.
        </p>
        <DemoNote>
          This page summarises implementation state in the demo deployment; no third-party certification is implied.
        </DemoNote>
      </section>
      <section className="sec">
        <div className="sec-h">
          <h2>Implemented controls</h2>
          <p>Mapped against OWASP API Top 10 in docs/compliance/ASVS-API-SECURITY-MAPPING.md.</p>
        </div>
        <div className="grid cards">
          {CONTROLS.map(([t, d]) => (
            <article key={t} className="card">
              <h3 style={{ margin: 0, fontSize: '0.95rem', textTransform: 'none', letterSpacing: 0 }}>{t}</h3>
              <p style={{ color: 'var(--tx2)', fontSize: 13, margin: 'var(--sp-2) 0 0' }}>{d}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="sec">
        <div className="sec-h">
          <h2>Privacy & compliance</h2>
          <p>Draft legal documents are available for review; they are not yet published for a specific legal entity.</p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
          <Link href="/legal/privacy" className="btn">
            Privacy policy draft
          </Link>
          <Link href="/legal/terms" className="btn">
            Terms draft
          </Link>
          <Link href="/security-admin" className="btn">
            Security admin console
          </Link>
        </div>
      </section>
    </>
  );
}
