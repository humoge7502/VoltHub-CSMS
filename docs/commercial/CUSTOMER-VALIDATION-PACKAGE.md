# VoltHub — Customer Validation Package

**Status:** outreach-ready drafts. No interviews have been conducted, no prospect
contacted, no pilot signed. Nothing here may be sent in the founder's name without
explicit approval.

## 1. Ideal customer profile (ordered)

1. **Small/mid charge-point operator (CPO)** — 5–500 connectors, OCPP 1.6J hardware,
   priced out of Driivz/Ampcontrol, needs reservations + billing + console now.
2. **Fleet depot operator** — 20–300 EVs, demand-charge / ToU pain, overnight or
   opportunity charging, needs departure-readiness + load control.
3. **Campus / workplace charging** — 10–200 connectors, transparent pricing, prepaid
   wallet, minimal ops staff.
4. **Charger OEM** — needs a white-label CSMS/companion software for its installed base.
5. **Energy manager / ESCO** — manages multi-site charging loads, wants demand-charge
   receipts and carbon reporting.

**Out of scope now:** public fast-charging networks needing OCPI roaming on day 1;
V2G/ISO 15118; consumer-only apps.

## 2. Personas and jobs-to-be-done

| Persona                   | Job                                          | Pain today                             | VoltHub answer                                                | Proof they can see                  |
| ------------------------- | -------------------------------------------- | -------------------------------------- | ------------------------------------------------------------- | ----------------------------------- |
| Fleet operations manager  | Keep vehicles charged and departing on time  | manual spreadsheets, missed departures | sessions, reservations, deadline-aware scheduling, alerts     | `/analytics`, control-loop receipts |
| Charging network operator | Run reliable chargers & billing across sites | double bookings, billing disputes      | OCPP gateway, race-safe reservations, bill-once invoices      | race suite, audit log               |
| Depot manager             | Overnight schedule for 20–100 vehicles       | load spikes, charger downtime          | site power caps, priority schedule, fault triage              | E1b/E6 benchmarks, roster UI        |
| Energy manager            | Cut energy & demand charges                  | no visibility into ToU/peak            | ToU-aware optimisation, demand-charge view, carbon receipts   | `POST /roi`, `docs/perf.md`         |
| Technical administrator   | Integrate, provision, operate                | closed APIs, fragile tools             | OpenAPI (104 paths), webhooks, API keys, exports              | `/docs`, webhook test               |
| Security administrator    | Prove access control & audit                 | no audit trail, shared logins          | RBAC, permission matrix, audit log, data export/erasure       | threat model, security tests        |
| Finance administrator     | Bill correctly, reconcile                    | invoice disputes, ledger doubts        | wallet ledger, invoices, payments, GST fields (roadmap)       | invoice + ledger screens            |
| Executive decision-maker  | Know costs and value                         | no KPIs                                | dashboards, ROI model, monthly report                         | ROI calculator                      |
| Auditor                   | Verify what happened                         | no receipts                            | immutable-ish ledger, audit log, hash-chained audit (roadmap) | export + audit trail                |

## 3. Customer discovery questionnaire (20–30 min)

1. How many connectors/vehicles do you operate today, and what growth do you plan?
2. Which charger brands/models? Which OCPP version(s)? Any smart-charging needs?
3. Walk me through how you schedule charging today. What tools/spreadsheets?
4. What is your electricity tariff structure (ToU, demand charges, peak limits)?
5. What happens when a charger fails? How do you find out, and how long to fix?
6. How do you bill drivers/fleets today? Where do disputes come from?
7. What did you try before? Why did it not work?
8. Who approves software spend, and what is the budget range per connector/month?
9. What would make this a must-buy in the next 90 days?
10. Would you run a 4–6 week pilot on 5–20 connectors? What data could you share?

**Problem scoring model (1–5 each):** frequency (daily/weekly), cost of pain
(quantified), urgency (deadline), budget authority, willingness to pilot, data access.
Score ≥ 20 = qualified pilot candidate.

## 4. Interview record template

`date · company · role · connector count · tariff structure · current tool · top 3
pains (verbatim) · quantified cost · decision maker/process · pilot appetite (Y/N) ·
data offered · next step · notes on accuracy`.

## 5. Pilot proposal (one page)

- **Objective:** validate [X] on [N] connectors over [4–6] weeks with agreed success
  criteria.
- **Scope:** VoltHub Control (OCPP 1.6J gateway, reservations, sessions, invoices,
  console) + optional Optimise in `ADVISORY` (never `ENFORCED` without commissioned caps).
- **Customer provides:** 5–20 connectors (simulator or lab first), one site contact,
  baseline data (12 weeks of energy bills, downtime log, schedule).
- **VoltHub provides:** deployment (single VM or Kubernetes-less compose), onboarding,
  weekly review, baseline vs pilot ROI report.
- **Success criteria (agreed before start):** e.g. ≥95% session success; zero
  double-bookings; invoice discrepancy <0.5%; ≥80% schedule adherence; measured energy
  cost reduction vs baseline (with methodology); operator hours saved.
- **Commercial:** free pilot; conversion price per published plan (Network $12, Grid $29
  per connector/month), 15% annual prepay discount.
- **Exit:** either party ends with 7 days' notice; data exported; no lock-in.
- **Legal:** NDA + pilot agreement (draft; counsel to finalise); DPA if personal data is
  processed. See `docs/legal/`.

## 6. Technical evaluation questionnaire (for the customer's IT/security team)

1. Deployment model: single-tenant VM (compose) or SaaS? Data region?
2. OCPP: 1.6J supported messages; TLS/wss; per-charger credentials; Smart Charging.
3. Auth: SSO/SAML/OIDC (roadmap), MFA (roadmap), RBAC roles and permission matrix.
4. Data: export format/API; retention; erasure; backup/restore; DR.
5. Integrations: REST API (OpenAPI), webhooks (HMAC), fleet/energy/BMS/accounting.
6. Security: pen-test availability, vulnerability disclosure, dependency scanning,
   logging, incident notification timeline.
7. SLA: availability target, support hours, response times, credits.
8. Pricing: per connector, tiers, prepay discount, setup fees.

## 7. Other collateral

- **Demo script:** `docs/demo-script.md`; product tour via the console.
- **Pricing:** `docs/business-model.md` §3 (Garage / Network / Grid; Enterprise/OEM by order).
- **Competitive positioning:** `docs/business-model.md` §1–2; investor package §4.
- **Case-study template:** Problem → Baseline → Deployment (connectors, sites, dates) →
  Measured results (energy cost, uptime, schedule adherence, hours saved) → Verbatim
  quote (written permission) → What's next. _Do not publish without the customer's
  written sign-off; no fictional case studies._
- **Partnership proposal:** for CPOs/OEMs — co-sell/referral (10–20% margin),
  white-label licence (annual platform fee + per connector), integration partnership
  (joint API/webhooks + co-marketing).
- **OEM licensing proposal:** white-label console (brand tokens), per-connector royalty
  or annual licence, support/SLA terms, source-escrow for self-hosted OEMs, roadmap
  alignment (OCPP 2.0.1, manufacturer-specific diagnostics).
- **Outreach status:** none sent. Sending requires the founder's explicit approval and
  verified recipient data.

## 8. Commercial validation — what is still external

Real interviews, signed pilots, paying customers, charger deployments, customer
references, certification, legal sign-off, investor commitments and buyer interest are
**not** achieved by this package. They are listed as external-validation items in the
final report.
