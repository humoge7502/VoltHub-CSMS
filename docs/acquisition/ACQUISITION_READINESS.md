# VoltHub Strategic Acquisition Readiness Package

**Honesty rule:** No buyer has been contacted and no expressed interest exists. All strategic rationales are hypotheses based on public market positioning, not confirmed buyer intent.

## 1. Potential Buyer Categories & Map

| Category                              | Example Organisations                     | Strategic Rationale                                      | Product Overlap / Gaps VoltHub Fills                                                | Geographic Relevance | Potential Synergies / Conflicts                                  | Evidence Needed to Be Acquisition-Relevant                               |
| ------------------------------------- | ----------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------ |
| EV Charger Manufacturers              | Exicom, Delta Electronics, WEG, SolarEdge | Bundle auditable CSMS + depot optimisation with hardware | Hardware-native firmware vs vendor-neutral multi-brand CSMS + proven control loop   | India / EU / Global  | Channel bundling; conflict if buyer prefers closed ecosystem     | Live pilot on buyer's charger models, signed LOI, ARR/recurring revenue  |
| Charging Network Operators            | Statiq, Kazam, ChargeZone                 | Multi-site operations, reservations, billing integrity   | Fleet/depot optimisation + race-tested money path                                   | India primary        | Direct deploy into network; conflict if operator builds in-house | 99.9% SLA evidence, uptime pilot, customer references                    |
| International CSMS / Energy Platforms | AMPECO, Driivz, Epic Charging, Nayax      | Add deterministic fleet optimisation & carbon scheduling | Open-core verifiability, FC-HCC control loop, Oracle/Timescale transaction boundary | EU / Global          | Feature/team tuck-in; overlap on core CSMS                       | OCPP 2.0.1/OCA readiness, clean IP assignment, multi-tenant SaaS metrics |
| Energy / Smart-Grid                   | SolarEdge, smart-grid integrators         | Demand-charge avoidance, DR verifiable certificates      | Persisted feasibility certificates + plan-honesty audit                             | Global               | Grid & depot integration; conflict with existing EMS             | Real demand-response pilot with utility, audited savings                 |

## 2. Transaction Structures to Evaluate

- Full acquisition (100% share sale), majority acquisition, asset sale, strategic investment, OEM/white-label licensing, partial secondary transaction.
- Sensitivity: see `docs/investor/financial-model.csv` and `docs/investor/cap-table-exit.js`. Never optimise headline valuation over founder net cash/equity proceeds.

## 3. Data Room Index (Confidential)

1. Corporate & IP: cap table, IP assignments, contributor audit, SBOM (`docs/legal/`).
2. Product & Architecture: README, ARCHITECTURE, ADRs, OCPP matrices.
3. Security & Compliance: threat model, audit reports, residual risks.
4. Financials: editable model, scenarios, pricing, unit economics.
5. Commercial: pilot proposals, onboarding, SLAs, customer pipeline (currently empty).
6. Technical DD: test/benchmark receipts (`docs/verification.md`, `docs/perf.md`, `docs/benchmarks-scale.md`).

## 4. Confidential Information Memorandum (CIM) Outline & DD Checklist

- CIM template sections: Executive Summary, Product, Technology, Market, Customers/Traction (none yet — state honestly), Financials, IP, Team, Transaction Rationale.
- DD checklist: code ownership, third-party licences, security review, live interop proof, customer contracts, regulatory compliance, personnel/IP assignments. **Do not disclose or contact any buyer without owner approval.**
