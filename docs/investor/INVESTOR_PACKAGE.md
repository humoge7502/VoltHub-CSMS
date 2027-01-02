# VoltHub Investor Package — Executive Summary, Deck Outline & Risk Register

**Honest status:** Pre-revenue, pre-customer, no external investors. All financials below are explicit scenario assumptions (conservative/base/aggressive), not guaranteed valuations or forecasts.

## 1. Executive Summary

VoltHub is a vendor-neutral, enterprise-grade EV charging operations and intelligent energy optimisation platform for commercial fleets, depots, and charging network operators. Core differentiation: deterministic acceptance-envelope optimisation (measured 42.6%→2.36% shortfall reduction, deadline misses 56.6%→15.7%), two-engine ACID money path + TimescaleDB telemetry with outbox relay, OCPP 1.6J + 2.0.1 gateway, enterprise multi-tenancy/RBAC/webhooks/ROI, and reproducible test/benchmark receipts.

## 2. Pitch Deck Outline (18 slides)

1. Problem: commercial EV fleets/depots lose money on energy spikes, charger downtime, missed departures.
2. Solution: VoltHub Control + Optimise + Intelligence + Enterprise.
3. Product demo (labelled simulation/demo data).
4. Technical architecture: two-engine OLTP + telemetry, outbox relay, OCPP gateway.
5. Differentiation: deterministic safety-constrained optimisation with plan-honesty receipts.
6. OCPP 1.6J/2.0.1/2.1 path and honest non-certified status.
7. Scalability receipts: 100→10,000 simulated chargers measured locally (see `docs/benchmarks-scale.md`).
8. Market: CSMS platform market $3.4B (2025), 24.8% CAGR (GM Insights); per-connector pricing standard.
9. Pricing architecture: STARTER / GROWTH / ENTERPRISE / OEM.
10. Unit economics (assumption-based, founder-led sales).
11. Go-to-market: pilot → GROWTH → ENTERPRISE/OEM.
12. Revenue scenarios (Conservative / Base / Aggressive — see `docs/investor/financial-model.csv`).
13. Hiring plan (post-seed: backend, OCPP interop, SRE, sales).
14. Use of funds.
15. Risk register & mitigations.
16. Roadmap (real hardware interop, OCA certification, OCPI roaming, PKI).
17. Capital ask & milestone-based release.
18. Investor FAQ.

## 3. Financial & Ownership Summary

See editable `docs/investor/financial-model.csv` and `docs/investor/cap-table-exit.js` (run `node docs/investor/cap-table-exit.js`).

- Gross margin assumption ~80–84% (infra + support).
- Founder proceeds sensitivity models US$1M+ gross objective under conservative exit values, clearly separating enterprise value, equity value, dilution, escrow/earnout, and net proceeds.

## 4. Risk Register

| Risk                             | Severity | Mitigation                                                 |
| -------------------------------- | -------- | ---------------------------------------------------------- |
| No distribution/customers        | Critical | OEM/CPO pilot pipeline, outreach materials ready           |
| Incumbents copy optimisation     | High     | Data moat (real acceptance curves), audit retention, speed |
| Hardware interop bugs            | High     | OCPP conformance + simulator suite; lab test before claims |
| Solo-founder bandwidth           | High     | CSMS engineering automated tests/CI; modular architecture  |
| Regulatory/payment compliance    | Medium   | No card data; DPDP/GDPR/CERT-In matrix prepared            |
| External certifications not held | Medium   | Honest disclaimers; OCA readiness package prepared         |

## 5. Investor FAQ

- **Are you OCA certified?** No. Honest conformance statements and wire tests exist; certification is externally blocked.
- **Has this run on real hardware?** No. Tested with simulator suite only; real charger interop is untested.
- **What traction exists?** Zero paying customers/interviews yet; commercial validation assets prepared.
- **Can founder net ≥$1M on exit?** Sensitivity table shows required equity value vs dilution; not a promise.
