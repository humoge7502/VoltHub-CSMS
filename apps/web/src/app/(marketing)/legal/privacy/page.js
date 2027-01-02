import { DemoNote } from '../../../../components/marketing-shell';

export const metadata = {
  title: 'Privacy policy (draft)',
  description: 'VoltHub privacy policy draft for counsel review — data categories, lawful basis, retention, rights.',
};

export default function PrivacyPage() {
  return (
    <>
      <section className="hero">
        <div className="micro">LEGAL · DRAFT — NOT FOR PUBLICATION UNTIL COUNSEL SIGNS OFF</div>
        <h1 className="display" style={{ margin: 'var(--sp-3) 0 0' }}>
          Privacy policy.
        </h1>
        <p className="lede" style={{ marginTop: 'var(--sp-4)' }}>
          Draft document mirrored from docs/legal/PRIVACY-POLICY-DRAFT.md. Bracketed fields are placeholders to be
          filled by the operating legal entity before publication.
        </p>
        <DemoNote>This draft is shown for review in the demo deployment and is not legal advice.</DemoNote>
      </section>
      <section className="sec">
        <div className="grid" style={{ gap: 'var(--sp-3)', maxWidth: '78ch' }}>
          <h2>1. Who we are</h2>
          <p style={{ color: 'var(--tx2)' }}>
            [Company legal name] (&quot;VoltHub&quot;, &quot;we&quot;) operates an EV charging management platform.
            Contact: [address] · [email] · Grievance Officer: [name, email, address].
          </p>
          <h2>2. What we collect</h2>
          <ul style={{ color: 'var(--tx2)', paddingLeft: 20 }}>
            <li>Account data — name, email, phone, role (to authenticate you and provide the service).</li>
            <li>Charging data — reservations, sessions, meter readings, invoices, wallet ledger.</li>
            <li>Vehicle data — make/model, battery size, connector preference.</li>
            <li>Wallet link data — public wallet address (no private keys).</li>
            <li>Support and security/technical data — messages, IP address, request logs, device info.</li>
          </ul>
          <p style={{ color: 'var(--tx2)' }}>We do not collect card numbers or CVVs. We do not sell personal data.</p>
          <h2>3. Lawful basis (DPDP / GDPR)</h2>
          <p style={{ color: 'var(--tx2)' }}>
            Consent where required, contract for the service you requested, legal obligation for invoicing/tax/security
            reporting, and other legitimate uses permitted by applicable law.
          </p>
          <h2>4. Sharing</h2>
          <p style={{ color: 'var(--tx2)' }}>
            With the charge-point operator / fleet you charge with; with processors under written contracts (hosting,
            email, support); with authorities where required by law. We do not disclose charger credentials, wallet
            keys, or your charging history to other drivers.
          </p>
          <h2>5. Retention</h2>
          <p style={{ color: 'var(--tx2)' }}>
            Account data while your account is active and erased/anonymised on request. Financial records for the period
            required by Indian law. Charging telemetry: 90 days raw, aggregates longer.
          </p>
          <h2>6. Your rights</h2>
          <p style={{ color: 'var(--tx2)' }}>
            Access a machine-readable copy via <code className="num">GET /api/v1/me/export</code>; correct via profile;
            erase via <code className="num">DELETE /api/v1/me</code> (requires your password). Withdraw consent or lodge
            a grievance with the Grievance Officer.
          </p>
          <h2>7. Security</h2>
          <p style={{ color: 'var(--tx2)' }}>
            Argon2id passwords, TLS in production, role-based access, audit logs, encrypted transport for charger
            connections in production.
          </p>
        </div>
      </section>
    </>
  );
}
