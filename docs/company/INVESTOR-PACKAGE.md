# VoltHub — Investor Package (2027-01)

**Status:** outreach-ready drafts. No investor has been contacted; no interest, term
sheet, commitment or valuation exists. Nothing here is an offer to sell securities.
Numbers marked "assumption" come from `docs/company/FINANCIAL-MODEL.md`; market numbers
carry sources from `docs/business-model.md`.

## 1. Executive summary

**VoltHub is an open, auditable charge-point management system (CSMS) for commercial EV
operators** — small/mid CPOs (5–500 connectors), fleet depots and campus/workplace
charging. The platform pairs an OCPP 1.6J gateway and a two-engine money/telemetry
architecture (Oracle 23ai for ACID billing, TimescaleDB for meter telemetry) with a
deterministic charging-optimisation control loop (certify → plan → actuate → verify) and
an advisory AI layer.

**Why now.** EV charging management software is growing at ~25% p.a. ($3.4B base 2025,
24.8% CAGR per GM Insights); incumbents (Driivz, Ampcontrol, AMPECO) are quote-based and
opaque; the credible open-source alternative (SteVe) has no smart charging, telemetry
analytics or money-path proof. VoltHub's wedge is **provable correctness**: overlap-free
reservations, bill-once invoices and an outbox that lands every meter tick in both
databases — with the tests and benchmarks shipped in the repo.

**Traction (facts, not marketing).** Open-source repository with 100+ commits, 200+
automated checks, CI across two database engines, measured benchmarks (E1b/E6), a
published threat model and an editable financial model. **No paying customers, no signed
pilots, no certified hardware, no external funding** — these are the next milestones and
are listed in §7.

## 2. Product

| Module                 | What it does                                                                                                                                                                             | Receipt                                                                                                      |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| VoltHub Control (CSMS) | charger identity/provisioning, OCPP 1.6J gateway, sessions, reservations, metering, invoices, wallet, faults, audit                                                                      | `apps/api`, `docs/ocpp-1.6-conformance.md`                                                                   |
| VoltHub Optimise       | deterministic charging optimisation: feasibility certificates, acceptance-envelope scheduling, site power caps, peak/ToU-aware, opt-in actuation (`OFF/ADVISORY/ENFORCED`)               | ADR-0010/0011/0014/0015; `bench/e6-taper.js`; E1b −46.7 cost units vs static cap, E6 shortfall 42.6% → 2.36% |
| VoltHub Intelligence   | advisory demand forecast (87-station pooled panel; MAE 1.906 kWh, 36% skill vs seasonal-naive), anomaly scan, model card, explanations, drift                                            | `apps/ai`, ADR-0008                                                                                          |
| CarbonPilot            | deterministic grid-intensity model, per-session hashed carbon receipts, carbon-aware scheduling at weight 0 by default                                                                   | ADR-0017                                                                                                     |
| Enterprise             | organisations/sites, RBAC permission matrix, API keys, service accounts, subscriptions, usage metering, billing invoice records, webhooks (HMAC), exports, ROI engine, product analytics | `apps/api/src/enterprise/*`, `docs/EXECUTION_REGISTER.md`                                                    |
| Console                | 18-route Next.js operations console + marketing landing; design system "Grid Current"; PWA                                                                                               | `apps/web`                                                                                                   |

## 3. Technical differentiation (defensible)

1. **Provable money path** — Oracle PL/SQL packages own the writes; `SELECT … FOR UPDATE`
   serialises reservation/payment races; a race suite fires parallel double-reserves and
   double-bills on both engines in CI.
2. **One transaction boundary across two engines** — in-transaction outbox + at-least-once
   relay with idempotent sink; telemetry analytics can never break billing.
3. **Measured optimisation honesty** — the taper-binding failure was published (E3) and
   then repaired (E6) without editing the benchmark; acceptance curve shared by
   allocator, certifier and simulator.
4. **Security engineering with receipts** — threat model, ASVS/API-security mapping, 22
   security tests; audit findings 01/05/07/09/10/13/14/16/22/24 fixed with regression
   tests in the working tree (see `docs/compliance/THREAT-MODEL.md`).
5. **Open-core distribution** — MIT licence; self-host Garage tier; one-command demo is
   the sales call.

## 4. Market & competition (summary)

- Market: EV charging management software **$3.4B (2025), 24.8% CAGR 2026–2035**
  (GM Insights); station market $22.93B (2026) → $139.93B (2034) (Fortune Business
  Insights). Pricing norm: per-connector monthly, $10–50/port (Kodenique 2026); opaque
  quotes at the top (Driivz/Ampcontrol).
- Competitors: full-stack operators (Driivz, AMPECO, ChargeLab, AmpUp, Monta), open-source
  cores (SteVe, Open e-Mobility, CitrineOS), hardware-bundled (ABB, Siemens), roaming
  layers (Hubject, Gireve). VoltHub's position: **the open CSMS you can audit**, at a
  published price.

## 5. Business model & pricing

| Tier              | Price                           | Target                         |
| ----------------- | ------------------------------- | ------------------------------ |
| Garage            | free, ≤10 connectors, self-host | funnel, community, developers  |
| Network           | $12 / connector / month         | small/mid CPOs, campuses       |
| Grid              | $29 / connector / month         | depots with demand/ToU pain    |
| Enterprise        | order form                      | multi-site fleets, utilities   |
| OEM / white-label | licence + per-connector         | charger OEMs, energy companies |

Revenue streams: subscriptions (SaaS or self-host at the same price), implementation
services, white-label licensing, premium optimisation/analytics, support.

## 6. Financial model summary

Editable workbook: `docs/company/VoltHub-Financial-Model.xlsx` (see
`FINANCIAL-MODEL.md`). Base case: revenue $37k (2027) → $1.23M (2031); EBITDA breakeven
in 2030; cash trough +$135k from a $250k start — **all assumptions**, no customer
commitments. Conservative needs ~$47k additional cash; Aggressive reaches $6.4M revenue
by 2031 on a 35k-connector ramp.

## 7. Use of funds (pre-seed, illustrative $250k)

| Area                                         | Share | What it buys                                                                                                     |
| -------------------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------- |
| Engineering (2 FTE, 12 months, India-loaded) | 55%   | OCPP 2.0.1 groundwork, id-tag registry, multi-replica hardening, enterprise durability (Oracle adapter for V013) |
| Customer pilots & onboarding                 | 15%   | 2–3 pilot deployments, commissioning support, training                                                           |
| Security & conformance                       | 10%   | external pen-test, OCA test-tool access, legal review (DPDP/DPA/ToS)                                             |
| Cloud, tooling, legal/accounting             | 12%   | staging/production, IP assignments, incorporation                                                                |
| Buffer                                       | 8%    | contingency                                                                                                      |

Milestones this should buy: 2 paying pilots; OCPP hardware interop on ≥2 charger
brands; id-tag registry; external security review; SOC-ready audit log.

## 8. Milestones (12–18 months)

1. **Pilot → paid:** 2 fleet/depot pilots, 150+ connectors on paid plans; verified ROI
   report from real data (baseline vs optimised).
2. **Hardware interop:** tested with at least two OCPP 1.6J charger vendors; publish
   compatibility matrix (currently simulator-only).
3. **Enterprise readiness:** durable tenancy (Oracle adapter for V013), SSO (OIDC),
   audit-log hash chain, id-tag registry; external pen-test.
4. **OCPP 2.0.1 base module + OCA certification submission.**
5. **Channel:** one OEM/white-label partnership.

## 9. Risk register

| Risk                                   | Likelihood | Impact | Mitigation                                                                 |
| -------------------------------------- | ---------- | ------ | -------------------------------------------------------------------------- |
| No customers (demand risk)             | High       | High   | run the discovery/pilot package; spend little until a paid pilot is signed |
| Charger interop surprises              | High       | Medium | hardware interop before claiming compatibility; simulator tests            |
| Incumbent price cut / feature bundling | Medium     | Medium | open-core + auditability; self-host option                                 |
| Security incident                      | Medium     | High   | threat model + pen-test + id-tag registry; disclosure policy               |
| Key-person dependency                  | High       | High   | documentation-first repo; IP assignments; hire #2                          |
| Regulatory (DPDP/PPI/payment)          | Medium     | Medium | counsel; PSP model; no card data                                           |
| Open-source contributors' IP           | Medium     | Medium | IP assignments (see IP-REGISTER — two contributors outstanding)            |

## 10. Investor FAQ (short)

- **Is there revenue?** No. Pilots will be the first.
- **What is proven?** Software correctness and optimisation metrics on public/simulated
  data, in a reproducible repository; not product-market fit.
- **Why won't an incumbent copy it?** They can copy features; the two-engine transaction
  boundary + measured receipts + open-core distribution take re-architecture and time.
- **Exit path?** strategic acquirers — charger OEMs (Exicom, Delta), CPOs (Statiq, Kazam,
  ChargeZone), CSMS platforms (AMPECO, Driivz), energy/EVSE (SolarEdge, WEG), payments
  (Nayax), Epic Charging. See `ACQUISITION-READINESS.md`. No buyer interest is claimed.
- **What does $250k get?** 2 engineers, legal/security, pilots — see §7.

## 11. Technical due-diligence pack (index)

`README.md` · `ARCHITECTURE.md` · `docs/adr/*` · `docs/perf.md` · `docs/verification.md` ·
`docs/ocpp-1.6-conformance.md` · `docs/ai-platform.md` · `docs/compliance/THREAT-MODEL.md` ·
`docs/compliance/ASVS-API-SECURITY-MAPPING.md` · `docs/compliance/REGULATORY-APPLICABILITY.md` ·
`docs/ip/IP-REGISTER.md` · `docs/ip/THIRD-PARTY-LICENSES.md` · `docs/ip/SBOM.json` ·
`docs/company/VoltHub-Financial-Model.xlsx` · `docs/EXECUTION_REGISTER.md` ·
`docs/compliance/` and `docs/legal/` drafts.
