import { DemoNote } from '../../../../components/marketing-shell';

export const metadata = {
  title: 'Terms of service (draft)',
  description: 'VoltHub terms of service draft for counsel review — service scope, plans, responsibilities, data.',
};

export default function TermsPage() {
  return (
    <>
      <section className="hero">
        <div className="micro">LEGAL · DRAFT — NOT FOR PUBLICATION UNTIL COUNSEL SIGNS OFF</div>
        <h1 className="display" style={{ margin: 'var(--sp-3) 0 0' }}>
          Terms of service.
        </h1>
        <p className="lede" style={{ marginTop: 'var(--sp-4)' }}>
          Draft document mirrored from docs/legal/TERMS-OF-SERVICE-DRAFT.md. Effective date and legal entity remain
          placeholders until sign-off.
        </p>
        <DemoNote>This draft is shown for review in the demo deployment and is not legal advice.</DemoNote>
      </section>
      <section className="sec">
        <div className="grid" style={{ gap: 'var(--sp-3)', maxWidth: '78ch' }}>
          <h2>1. The service</h2>
          <p style={{ color: 'var(--tx2)' }}>
            VoltHub provides a charge-point management system (CSMS): charger connectivity over OCPP, reservations,
            sessions, metering, invoicing, a signed prepaid wallet, a deterministic charging-optimisation control plane
            (opt-in per site), advisory AI insights, reporting and enterprise administration. Provided on a SaaS,
            self-hosted licence, or both basis per an Order Form.
          </p>
          <h2>2. Plans and fees</h2>
          <p style={{ color: 'var(--tx2)' }}>
            Plans are indicative and configurable: Garage (free, ≤ 10 connectors, self-host), Network, Grid, Enterprise
            and OEM/white-label per Order Form. Fees are exclusive of taxes. Overdue amounts may suspend service after
            notice.
          </p>
          <h2>3. Customer responsibilities</h2>
          <ul style={{ color: 'var(--tx2)', paddingLeft: 20 }}>
            <li>Provide accurate account information and keep credentials secure.</li>
            <li>
              Own and operate chargers in compliance with electrical safety and metrology law; VoltHub does not certify
              hardware.
            </li>
            <li>Obtain all consents/notices needed for driver personal data entered into the service.</li>
            <li>
              Use the control plane only after commissioning and an agreed safety procedure; acknowledge commands are
              capped by configured power envelopes.
            </li>
            <li>
              Do not breach, overload or reverse-engineer the service; do not resell except under a white-label/OEM
              agreement.
            </li>
          </ul>
          <h2>4. Acceptable use</h2>
          <p style={{ color: 'var(--tx2)' }}>
            No unlawful, harmful or fraudulent use; no unauthorised access to other tenants&apos; data; no probing
            beyond your own deployment without written permission.
          </p>
          <h2>5. Data and privacy</h2>
          <p style={{ color: 'var(--tx2)' }}>
            The Data Processing Agreement (docs/legal/DPA-TEMPLATE.md) and Privacy Policy apply. Customer data belongs
            to the Customer. On termination the Customer may export data; VoltHub deletes or anonymises it subject to
            legal retention.
          </p>
          <h2>6. Security and incidents</h2>
          <p style={{ color: 'var(--tx2)' }}>
            VoltHub maintains the controls described in docs/compliance/THREAT-MODEL.md and will notify the Customer
            without undue delay of a personal-data breach. No system is unconditionally secure; the Customer remains
            responsible for its own credentials and network.
          </p>
        </div>
      </section>
    </>
  );
}
