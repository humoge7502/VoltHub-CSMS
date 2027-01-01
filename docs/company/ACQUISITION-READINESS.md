# Strategic Acquisition Readiness Package

**Date:** 2027-01-01 · **Status:** preparation only. No buyer has been contacted; no
interest is claimed or implied. Market facts below are public-record recollections that
must be re-verified from primary sources (annual reports, filings, press releases)
before any outreach. Labels: **[F]** fact to verify · **[C]** company-reported claim ·
**[E]** estimate/assumption · **[U]** unverified.

---

## 1. Why VoltHub could be strategically useful

- **Open, auditable CSMS core** with a two-engine transaction boundary and OCPP 1.6J
  gateway — complements a charger OEM's hardware with a software stack, or a CPO's
  network with a provable billing layer.
- **Optimisation control loop with measured receipts** (certify → plan → actuate →
  verify; E1b/E6 benchmarks) — a differentiator for demand-charge-heavy depots.
- **Open-core distribution** — MIT repo + published pricing creates developer/OEM
  top-of-funnel.
- **India + EU-ready wallet/roaming surface** (signed top-ups, published pricing,
  OCPP 1.6J; OCPI/2.0.1 roadmap) — useful for API access to Indian CPOs.

## 2. Buyer map

| Buyer                           | Category                            | Why they might want VoltHub                                                                                                                                    | Overlap / conflict                                                    | Route                                     | Evidence they'd want                                            | Facts status                                                                                 |
| ------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Exicom Tele-Systems** (India) | Charger OEM + critical power        | Indian OEM needing a software/CSMS layer for its EV chargers and CPO customers; post Tritium acquisition they own charger assets and may need a software stack | Has own software/partners; conflicts with third-party CSMS neutrality | OEM licence → acquisition                 | paying OEM licence, charger interop matrix, reference customers | **[F]** Exicom acquired Tritium assets (2024, company-reported); listed NSE/BSE 2024 **[F]** |
| **Delta Electronics** (Taiwan)  | Power electronics, EVSE             | Global EVSE maker; software defined charging/smart charging fits                                                                                               | Large internal software; acquisition likely needs strategic fit       | Technology partnership → OEM licence      | grid/optimisation receipts; multi-country compliance            | **[F]** EVSE + energy business publicly                                                      |
| **Statiq** (India)              | CPO / network                       | Needs reliable CSMS + billing + optimisation; India-focused pricing                                                                                            | May buy/partner with existing CSMS; low acquisition capacity          | pilot → licence → strategic               | pilot with real stations; ROI receipt                           | **[U]** size/ownership not verified                                                          |
| **Kazam** (India)               | Fleet/EV charging & energy platform | Fleet charging optimisation + billing for commercial EVs in India                                                                                              | Competitive overlap in software                                       | pilot → licence → acquisition             | fleet pilot, API/webhook integrations                           | **[U]** details to verify                                                                    |
| **ChargeZone** (India)          | CPO network                         | CSMS + roaming/billing; scale operations                                                                                                                       | Built/partnered on other CSMS                                         | technology supply → acquisition           | uptime/scale evidence, OCPI                                     | **[U]**                                                                                      |
| **AMPECO** (Bulgaria)           | White-label CSMS                    | Feature breadth (enterprise, API) — VoltHub is an open-core complement or acquisition target for India                                                         | Direct competitor; acquisition likely only if priced low              | partnership unlikely; IP/team acquisition | growth/users, enterprise logos                                  | **[F]** markup-based CSMS competitor (public pricing pages)                                  |
| **Driivz** (Israel; Vontier)    | CSMS incumbent                      | Strengthen India/fleet optimisation; acquihire                                                                                                                 | Competes directly                                                     | unlikely except assets/team               | paying customers                                                | **[F]** Vontier acquired Driivz (2022, Vontier PR)                                           |
| **SolarEdge** (Israel/US)       | Solar + EVSE                        | Software for EV charging + energy management                                                                                                                   | Large; EV business restructuring                                      | partnership/OEM                           | energy optimisation receipts                                    | **[F]** EVSE product line; **[U]** current EV strategy                                       |
| **WEG** (Brazil)                | Motors/drives/EVSE                  | EVSE + smart charging software; Latin America traction with Charging-as-a-Service                                                                              | Low software maturity; will buy/partner                               | OEM licence / partnership                 | smart charging evidence, Portuguese/English docs                | **[F]** WEG makes EV chargers (WEG EVSE line)                                                |
| **Nayax** (Israel)              | Payments for unattended machines    | Add CSMS/charging operations to its EV charging payments suite                                                                                                 | Payment-first, not operations                                         | partnership → acquisition                 | payments + monitoring integration                               | **[F]** Nayax offers EV charging payments/monitoring; **[U]** specifics                      |
| **Epic Charging** (US)          | EV charging software                | Direct-ish competitor; potential target/acquihire                                                                                                              | Competes                                                              | check                                     | US fleet logos                                                  | **[U]** details unverified                                                                   |

**Ranking for a first partner conversation (assumption):** Exicom (hardware OEM in the
same geography), Delta (global EVSE), Statiq/Kazam/ChargeZone (Indian CPOs → pilot →
licence), AMPECO/Driivz (competitive watch only).

## 3. What makes VoltHub acquisition-relevant (evidence checklist)

1. **Revenue & retention** — 2+ paying customers, ≥150 paid connectors, NRR evidence.
2. **Verified customer outcomes** — before/after ROI report from real depot data
   (`docs/commercial/ROI-CALCULATOR.md`), with baseline methodology.
3. **Hardware compatibility matrix** — tested OCPP 1.6J vendors (≥2); OCPP 2.0.1 plan.
4. **Compliance posture** — DPDP/DPA/ToS reviewed; pen-test report; audit-log tamper
   evidence; incident response runbook; ISO 27001 roadmap.
5. **Clean IP** — founder + contributor assignments; trademark; domain; SBOM; licence audit.
6. **Durable enterprise data plane** — multi-tenant isolation at DB level (Oracle
   adapter for V013 + VPD), not only in-process.
7. **Team** — at least 2 engineers beyond the founder, documented onboarding.
8. **Channel** — one OEM/white-label agreement or reseller.

## 4. Data room index (build before any buyer diligence)

| Folder            | Contents                                                                   | Status                                         |
| ----------------- | -------------------------------------------------------------------------- | ---------------------------------------------- |
| 01 Corporate      | incorporation, cap table, share register, board minutes, org chart         | not yet (no company)                           |
| 02 IP             | assignments, IP register, SBOM, licences, trademarks/domains               | `docs/ip/*` ready; assignments outstanding     |
| 03 Product & tech | README, ARCHITECTURE, ADRs, OpenAPI, conformance, perf/verification        | ready (`docs/*`)                               |
| 04 Security       | threat model, ASVS mapping, pen-test report, incident response, disclosure | threat model/ASVS ready; pen-test outstanding  |
| 05 Compliance     | DPA, privacy policy, ToS, regulatory matrix, DPIA                          | drafts ready (`docs/legal`, `docs/compliance`) |
| 06 Commercial     | pricing, business model, pipeline, pilot contracts, customer references    | pricing/business model ready; pipeline none    |
| 07 Financial      | financial model, P&L/management accounts, bank statements, tax             | model ready; accounts none                     |
| 08 Legal          | contracts, disputes, insurance                                             | none yet                                       |
| 09 People         | employment/contractor agreements, ESOP                                     | none yet                                       |
| 10 Growth         | metrics, usage, cohort data                                                | product analytics engine exists; no real data  |

## 5. Due-diligence checklist (buyer's likely asks → what to prepare)

- **Technical:** architecture, ADRs, test reports, CI runs, OpenAPI, benchmark method,
  known defects/residual risks (THREAT-MODEL §5), dependency licences (SBOM).
- **Security:** pen-test, vulnerability scan history, incident log, access reviews,
  secrets management, data-protection impact assessment.
- **Commercial:** contracts, pipeline, churn/retention, price realisations, CAC/LTV,
  customer concentration, renewal terms.
- **Financial:** 3-year model + monthly actuals, revenue recognition policy, GST/tax.
- **Legal:** IP assignments, open-source policies, privacy/DPAs, disputes, related-party.
- **People:** key-person risk, employment agreements, equity/ESOP, contractor terms.

## 6. Confidential Information Memorandum (CIM) — skeleton

1. Executive summary · 2. Company & history · 3. Product & technology · 4. Market &
   competition · 5. Customers & revenue (real numbers only) · 6. Business model &
   pricing · 7. Financials & projections (assumption-labelled) · 8. Team · 9. Legal &
   IP · 10. Risks · 11. Transaction overview (shares/assets/rollover) · 12. Appendix:
   receipts, data room index.

## 7. Transaction shapes and sensitivity

| Structure                          | Comment                                                               |
| ---------------------------------- | --------------------------------------------------------------------- |
| Share sale / full acquisition      | cleanest for founder; preference waterfall in `CAP-TABLE-AND-EXIT.md` |
| Asset sale                         | separates IP from liabilities; check tax                              |
| Majority acquisition with rollover | founder keeps 20–40% + role; model earn-out                           |
| Strategic investment               | dilution only; no founder liquidity                                   |
| OEM/white-label licence            | revenue without exit; often the first step                            |

Founder gross proceeds sensitivity (1× non-participating preference, pre-seed + seed
only, founder 64%): $2.86M exit → $1.0M gross; $5M → $2.93M; $10M → $6.4M. Full grid:
workbook `CapTable`/`Sensitivity` sheets.

## 8. Confirmed facts vs claims (discipline)

- **Confirmed (from this repo):** code, tests, benchmarks, docs, 104 OpenAPI paths,
  security-test results, threat-model fix status.
- **Company-reported / public:** buyer descriptions above — re-verify with primary sources.
- **Estimates/assumptions:** buyer appetite, ranking, valuation sensitivity inputs.
- **Unverified:** any acquisition interest, buyer budgets, market share claims.
  Do not send buyer names, the CIM, or any non-public information without the founder's
  explicit approval; contact is **not** authorised by this document.
