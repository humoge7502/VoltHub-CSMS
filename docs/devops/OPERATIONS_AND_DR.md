# VoltHub DevOps, Operations Runbook, DR & Cost Estimates

## 1. Environments

- Development: local profile (`npm run dev:api`, `apps/web` dev), in-process store.
- Testing/CI: GitHub Actions (`ci.yml`: lint/security/quality/coverage/db-tests/e2e; `ui.yml`: web smoke; `load.yml`: nightly k6; `security.yml`: CodeQL, gitleaks, Trivy).
- Staging: Docker Compose with Oracle 23ai + TimescaleDB + API + worker + web + Caddy TLS + optional AI sidecar profile.
- Production: single-VM Docker Compose behind Caddy (ADR-0001); TLS required; `NODE_ENV=production`, strong `JWT_SECRET`, `ADMIN_BOOTSTRAP_PASSWORD`, unique DB passwords, `TRUST_PROXY=1`.

## 2. Health, Monitoring & Rollback

- Health: `GET /api/v1/health` (mode/outbox lag), `GET /api/v1/health/deep` (DB probes), `GET /api/v1/metrics` (Prometheus; Grafana dashboards in `infra/grafana`).
- Rollback: tag-driven releases (`release.yml`); redeploy previous image tag or git checkout previous commit and `docker compose up -d --build`; DB migrations backward-compatible; take `pg_dump`/Oracle backup before migrations.

## 3. Backup & Disaster Recovery

- Oracle: RMAN/expdp daily full + hourly archive logs; RPO ≤ 15 min, RTO ≤ 4 h.
- TimescaleDB: daily `pg_dump` of schema/policies + rebuild telemetry from Oracle outbox if needed.
- Restore drill: restore into staging, boot API (hydrates from Oracle), verify outbox relay lag drains to 0.

## 4. Infrastructure Cost Estimate (Monthly, indicative)

- Single small VM (4 vCPU, 16 GB RAM, 100 GB SSD): ~$40–$80/mo; managed backups ~$10–$20/mo; domain/TLS $0 (Let's Encrypt via Caddy). Total launch-scale ~$50–$100/mo. Enterprise/staging adds second VM/DB ~$100–$200/mo. No paid external API credits assumed.

## 5. Deployment Verification Checklist

- [ ] `.env` has `NODE_ENV=production`, strong `JWT_SECRET`, `ADMIN_BOOTSTRAP_PASSWORD`, non-default DB passwords, `WEB_ORIGIN`.
- [ ] `wss://` TLS terminated at Caddy; `TRUST_PROXY=1`.
- [ ] `docker compose -f infra/docker-compose.prod.yml up -d --build`.
- [ ] Verify `/api/v1/health` and `/api/v1/health/deep`.
- [ ] Verify no default admin password works; rotate if needed (`scripts/rotate-admin.js`).
- [ ] Run `npm test` and `npm run test:web` against staging.
