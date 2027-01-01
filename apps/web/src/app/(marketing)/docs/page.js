import Link from 'next/link';
import { DemoNote } from '../../../components/marketing-shell';

export const metadata = {
  title: 'Docs',
  description: 'VoltHub documentation index — API spec, architecture decisions, operations and legal drafts.',
};

const DOCS = [
  ['API reference (OpenAPI)', '/api/v1/docs', 'Live OpenAPI document served by the API.'],
  [
    'Architecture decisions',
    'https://github.com/humoge7502/VoltHub-CSMS/tree/main/docs/adr',
    'ADR index covering the two-engine split, wallet rail, control loop and AI guardrails.',
  ],
  [
    'Business model & pricing',
    'https://github.com/humoge7502/VoltHub-CSMS/blob/main/docs/business-model.md',
    'Sourced market receipts and tier structure.',
  ],
  [
    'AI platform',
    'https://github.com/humoge7502/VoltHub-CSMS/blob/main/docs/ai-platform.md',
    'Forecast contract, conformal intervals, drift and explainability.',
  ],
  [
    'OCPP 2.0.1 architecture',
    'https://github.com/humoge7502/VoltHub-CSMS/blob/main/docs/ocpp-2.0.1-architecture.md',
    'Design notes for the next protocol generation.',
  ],
  [
    'Verification receipts',
    'https://github.com/humoge7502/VoltHub-CSMS/blob/main/docs/verification.md',
    'Test and benchmark evidence indexed per guarantee.',
  ],
];

export default function DocsPage() {
  return (
    <>
      <section className="hero">
        <div className="micro">DOCS · START HERE</div>
        <h1 className="display" style={{ margin: 'var(--sp-3) 0 0' }}>
          Documentation.
        </h1>
        <p className="lede" style={{ marginTop: 'var(--sp-4)' }}>
          Where to find API contracts, architecture records, operational receipts and draft legal terms. The live
          OpenAPI document is served by the API; the rest live in the public repository.
        </p>
        <DemoNote>
          External links point to the public repository; availability depends on the deployment environment.
        </DemoNote>
      </section>
      <section className="sec">
        <div className="grid">
          {DOCS.map(([label, href, note]) => (
            <a
              key={label}
              href={href}
              className="card"
              style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}
              {...(href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            >
              <div className="micro">DOCUMENT</div>
              <h2 style={{ margin: 'var(--sp-1) 0', fontSize: '1.05rem' }}>{label}</h2>
              <p style={{ color: 'var(--tx2)', fontSize: 13, margin: 0 }}>{note}</p>
            </a>
          ))}
        </div>
        <div style={{ marginTop: 'var(--sp-4)' }}>
          <Link href="/" className="btn">
            Back to home
          </Link>
        </div>
      </section>
    </>
  );
}
