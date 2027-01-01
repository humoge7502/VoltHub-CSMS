# Customer Onboarding, Support & SLA Framework (Draft — Legal Review Required)

## Onboarding Steps

1. Create Organisation (`POST /api/v1/organisations`) and invite members with least-privilege roles (`OWNER`/`ADMIN`/`OPERATOR`/`VIEWER`).
2. Create Sites and set electrical power ceilings (`POST /api/v1/sites`, `/stations/:id/grid-assets`).
3. Provision charge points (`POST /api/v1/admin/charge-points`) — secret shown once; rotate if exposed.
4. Configure tariffs, reservations, wallet/payment method, and webhook/API key integrations.
5. Run readiness check: `/api/v1/health/deep`, OCPP test connection via simulator/lab charger, verify audit logging.
6. Training: operator documentation (`docs/ocpp-troubleshooting.md`, `README.md`), support ticket workflow (see below).

## Support Workflow

- Severity 1 (site-wide outage / safety): acknowledge within 1 hour (24×7 option), workaround target 4 hours.
- Severity 2 (degraded charging / billing issue): acknowledge within 4 business hours, target 1 business day.
- Severity 3 (question / enhancement): 1 business day, next release.

## SLA Template (Requires Legal Review)

- Target availability: 99.5% (Growth) / 99.9% (Enterprise) excluding scheduled maintenance and upstream carrier/utility outages.
- RPO ≤ 15 min for OLTP backup (Oracle RMAN/backup schedule); RTO ≤ 4 h documented in DR runbook.
- Incident communication: status updates every 60 min during Sev-1.
- Service credits per contract; no SLA claim implied until signed by both parties.
