# VoltHub — Customer Onboarding, Support & SLA Framework

**Status:** working drafts; SLA numbers are templates to agree in an Order Form and are
for counsel/customer negotiation. No customers exist yet.

## 1. Onboarding journey (target: operator live in < 1 day, self-serve where possible)

| Step                          | Who               | What                                                                                                                                                       | Done when                                             |
| ----------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1. Account                    | Admin             | Create organisation (or use admin bootstrap); rotate admin password; enable TLS/prod overlay                                                               | `/api/v1/health` reports `mode: oracle` in production |
| 2. Site & tariff              | Admin             | Create site/station; set tariff plan version (active) and site power cap (`grid-assets`); control mode starts **OFF**                                      | station ACTIVE, plan active, grid asset ACTIVE        |
| 3. Chargers                   | Admin + installer | Provision charge point (`POST /admin/stations` returns one-time `auth_secret`); configure charger with identity + secret over wss; verify BootNotification | CP status ONLINE                                      |
| 4. Connectors & commissioning | Operator          | Verify connectors (available/status), run a test session on a lab connector, confirm MeterValues                                                           | one test session completes and bills                  |
| 5. Users                      | Admin             | Invite operators/drivers/administrators; assign station scope; API keys for integrations                                                                   | users can log in; scopes verified                     |
| 6. Integrations               | Technical admin   | Webhooks (HMAC), API keys, exports; fleet/energy meter hooks                                                                                               | test webhook returns 2xx; key works                   |
| 7. Optimisation (optional)    | Energy manager    | Import tariff/ToU, set caps, run plan cycle in ADVISORY, review decisions/certificates, then ENFORCED after commissioning sign-off                         | certified plan + operator sign-off recorded           |
| 8. Data import                | Operator          | Vehicles/drivers (CSV→API), historical baselines for ROI                                                                                                   | baseline imported/reported                            |
| 9. Training                   | VoltHub           | 45-min operator training (console tour, fault triage, reservations, billing, OCPP commands); security briefing                                             | session held; docs shared                             |
| 10. Go-live review            | Both              | Readiness checklist signed; support contacts; escalation path; SLA terms                                                                                   | signed checklist                                      |

**Readiness checks (must all pass before ENFORCED control):** site cap ACTIVE; grid
asset approved; tariff bands cover 24h; charger times synced; operator trained; manual
override procedure documented; emergency contact.

## 2. Support model (proposed)

| Severity | Definition                                                     | Response                                          | Resolution target                          |
| -------- | -------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------ |
| P1       | Production down, charging impossible, data-loss risk           | 1 business hour (best-effort 24×7 for ENTERPRISE) | 4 business hours workaround; daily updates |
| P2       | Major function impaired (billing wrong, many chargers offline) | 4 business hours                                  | 1 business day workaround                  |
| P3       | Minor defect / question                                        | 2 business days                                   | next release / answer                      |
| P4       | Feature request                                                | acknowledgement                                   | roadmap review                             |

Channels: email `[support@…]`, chat `[…]`, status page `[…]`. **No 24×7 commitment in
the base tiers.** Self-hosted customers: configuration/upgrade support only.

**Troubleshooting runbook starting points:** `GET /api/v1/health/deep` (engine probes),
`GET /api/v1/health` (outage/lag/dead-letter counters), logs with request id, OCPP
connection traces (identity, close codes 4401/4404), dead-letter queue (`/ops/dead-letters`),
OCPP commands inventory (`/admin/charge-points`), charger status page.

## 3. SLA template (numbers to agree; not yet offered)

- **Availability:** 99.5% per calendar month for SaaS; excludes planned maintenance
  announced 48h ahead, force majeure, customer network/charger faults.
- **Measurement:** platform availability probe (health endpoint) per minute;
  monthly report.
- **Credits:** e.g. 10% of monthly fee per 0.5% below target (cap 30%); sole remedy.
- **Exclusions:** self-hosted deployments, third-party networks, charger firmware,
  customer misconfiguration.
- **Data:** RPO/RTO targets `[24h / 8h]` for SaaS; backups daily, restore tested
  quarterly (self-hosted: customer's responsibility, runbook in INTEGRATION guide).

## 4. Subscription lifecycle (architecture exists in the enterprise layer)

- Plans: STARTER / GROWTH / ENTERPRISE / OEM (configurable) with site/seat limits
  (`/subscriptions`, `GET /usage`, `/billing/invoices` records). Currently in-process
  records; real billing integration (PSP) is a roadmap item.
- Upgrade/downgrade: change plan; usage metered per connector.
- **Cancellation:** export data (`GET /me/export`, station reports), revoke API keys,
  end by contract notice period; data deleted/anonymised per retention schedule.
- **Export on exit:** JSON export + CSV of sessions/invoices from reports; no lock-in.

## 5. Training materials to prepare (checklist)

- 1-page quickstart (login, find station, start/stop, reserve, bill).
- 10-minute console video tour (screen recording).
- OCPP commissioning checklist for the installer.
- Incident/emergency card: escalation contacts + safe shutdown steps.
- FAQ: billing disputes, reservations, failed sessions, wallet top-up.
