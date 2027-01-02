# VoltHub — Commercial Validation, Pricing & ROI Package

**Status:** Prepared outreach-ready assets. No real customer interviews, signed pilots, or payments exist yet.

## 1. Target Market & ICP

**Primary segment:** Commercial EV fleets and multi-site depot charging operators (electric bus operators, logistics/delivery fleets, depot managers, multi-site CPOs, charger manufacturers).
**Economic outcomes:** Lower energy costs, guaranteed departure readiness, higher charger uptime, automated ops, faster fault resolution, multi-site centralisation.

## 2. Commercial Plans (Configurable via `/api/v1/subscriptions/plans`)

| Plan              | Intended Customer                     | Baseline Price (editable)                 | Included                                                                            |
| ----------------- | ------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------- |
| STARTER           | Single-site depot (≤10 connectors)    | ₹8,000 / site / month or OEM-configurable | Core CSMS, OCPP 1.6J/2.0.1, reservations, sessions, basic analytics                 |
| GROWTH            | Multi-site fleet (11–100 connectors)  | ₹299 / connector / month                  | + Optimise control loop, AI advisory, ROI reports, webhooks, API keys               |
| ENTERPRISE        | Large fleets / CPOs / utilities       | Custom annual / quote                     | + Multi-tenancy, RBAC admin, SSO architecture, SLA, audit export, dedicated support |
| OEM / WHITE-LABEL | Charger manufacturers / CSMS partners | Custom license + per-connector royalty    | White-label console, private deployment, integration services                       |

Pricing is stored as configurable plan records; never hardcoded to block commercial experiments.

## 3. ROI Measurement Engine

Implemented at `POST /api/v1/roi` (transparent assumptions, no double-counting):
`Annual customer benefit = verified energy savings + verified avoided downtime cost + verified labour savings − VoltHub subscription and implementation costs`.

- Only the energy-cost delta is computed as verified savings from supplied inputs; downtime and labour defaults are 0 unless explicitly supplied to prevent double counting.
- Supports before/after comparisons, payback months, NPV, ROI %, and JSON/CSV export (`/reports`).

## 4. Customer Discovery & Pilot Readiness

- Discovery questionnaire: `docs/commercial/customer-discovery-questionnaire.md`
- Pilot proposal & evaluation criteria: `docs/commercial/pilot-proposal.md`
- Onboarding guide & SLAs: `docs/commercial/customer-onboarding-sla.md`
- Demo script: `docs/demo-script.md`
- Competitor landscape: Driivz, AMPECO, SteVe, CitrineOS, Monta, ChargeLab, AmpUp. Claims about competitor weaknesses remain unverified hypotheses until hands-on validation.

## 5. Honest Separation of Evidence

- **Confirmed facts:** Code and tests in this repository (104 OpenAPI paths, 10 OCPP 2.0.1 wire tests, 47 API tests, 14 relay tests, 12 twin tests, scale benchmarks 100→10,000 chargers).
- **Assumptions:** Pricing, CAC, churn, conversion rates, demand-charge savings on real sites.
- **Unverified/Blocked externally:** Real customer interviews, signed pilots, live charger interoperability, customer payments, references, OCA certification.
