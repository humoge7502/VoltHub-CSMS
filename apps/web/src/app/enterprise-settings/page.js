'use client';
import { useEffect, useState } from 'react';
import { PageHead } from '../../lib/ui';
import { entApi, errText } from '../../lib/enterprise';

export default function EnterpriseSettingsPage() {
  const [orgs, setOrgs] = useState([]);
  const [usage, setUsage] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [o, u] = await Promise.all([
          entApi('/organisations').catch(() => ({ organisations: [] })),
          entApi('/usage').catch(() => null),
        ]);
        setOrgs(o.organisations ? o.organisations : o.organisation ? [o.organisation] : []);
        setUsage(u);
      } catch (e) {
        setErr(errText(e));
      }
    })();
  }, []);

  return (
    <div className="wrap">
      <PageHead
        eyebrow="ENTERPRISE · ORGANISATION SETTINGS & RETENTION"
        title="Enterprise Settings"
        lede="Organisation profile, site power ceilings, data retention policy, SSO architecture status (OIDC/SAML integration-ready), and customer data export controls."
      />
      {err && (
        <div className="card" role="alert" style={{ marginBottom: 12 }}>
          {err}
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        <section className="card">
          <h2 className="sec-h">Organisations & Sites</h2>
          {orgs.length === 0 ? (
            <p className="micro">No organisation attached (or enterprise permission required).</p>
          ) : (
            <ul style={{ fontSize: 13 }}>
              {orgs.map((o) => (
                <li key={o.id || o.name}>
                  {o.name} ({o.slug || `id ${o.id}`})
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h2 className="sec-h">Usage Metering Snapshot</h2>
          {!usage ? (
            <p className="micro">Usage endpoint unavailable (billing:read required).</p>
          ) : (
            <pre style={{ fontSize: 12, overflow: 'auto' }}>{JSON.stringify(usage, null, 2)}</pre>
          )}
        </section>
        <section className="card">
          <h2 className="sec-h">Data Retention & Compliance Posture</h2>
          <ul style={{ fontSize: 13 }}>
            <li>Telemetry retention: 90/180-day policy in TimescaleDB (`db/timescale`).</li>
            <li>Money-path audit &amp; ledger: append-only; no DELETE grants in least-privilege role.</li>
            <li>
              SSO architecture: OIDC/SAML mapping documented in `docs/security/sso-architecture.md`; IdP connector is
              deployment-configured.
            </li>
            <li>Data export: CSV/JSON export endpoints available via `/exports` and audit export.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
