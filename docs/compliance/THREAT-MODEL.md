# VoltHub CSMS — Threat Model & Security Remediation Ledger

**Version:** 2027-01-01 · **Baseline:** v1.8.1 (`5f83d0c`) + working-tree remediation
**Inputs:** `docs/reviews/security-architecture-audit-2026-10-25.md` (AUD-01…24),
`SECURITY.md`, `docs/adr/0011` (control-path integrity), ADR-0016 (wallet rail).

This document states the system's attack surface, the controls that exist **in code**,
and what is knowingly still open. A control that is not tested is listed as a residual
risk, not as a control.

---

## 1. System under review

| Component                | Entry point                                            | Trust boundary                                                                                       |
| ------------------------ | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| REST API `/api/v1`       | internet (behind Caddy/TLS in prod)                    | untrusted → authenticated by JWT (`15m`) or refresh cookie (`vh_rt`, httpOnly, `/api/v1/auth`)       |
| OCPP 1.6J gateway        | `wss://…/ocpp/<identity>`                              | untrusted charger → HTTP Basic (Security Profile 1), per-CP secret, constant-time compare            |
| Charger fleet            | simulated (`apps/simulator`) / OCPP hardware           | charger-controlled input: `MeterValues`, `StatusNotification`, `StartTransaction`, `StopTransaction` |
| Worker relay             | internal only (`INTERNAL_TOKEN`, constant-time)        | loopback/compose network                                                                             |
| AI sidecar               | `127.0.0.1` / internal                                 | API → sidecar with `AI_TOKEN` (fails closed in production)                                           |
| Oracle 23ai              | compose network                                        | schema owner credentials (`volthub`)                                                                 |
| TimescaleDB              | compose network                                        | `volthub` role                                                                                       |
| Web console              | browser                                                | CSP, same-origin API, token in memory/httpOnly cookie                                                |
| Enterprise tenancy layer | `/api/v1` (`organisations`, `api-keys`, `webhooks`, …) | bearer JWT or `X-API-Key`; tenant context by membership, cross-tenant reads return 404               |

**Assets (in impact order):** money path (wallet ledger, invoices, payments), charger
credentials (`auth_secret`), audit trail, personal data (`app_user`, `wallet_link`
addresses, session history), control-plane state (grid caps, charging profiles),
availability of the API process.

---

## 2. Trust boundaries and attacker capabilities

1. **Anonymous internet** — can call every `security: []` route (`/stations*`,
   `/auth/*`, `/health*`, `/metrics`, `/docs`), open an OCPP upgrade without credentials.
2. **Authenticated driver** — own wallet, sessions, invoices, reservations, vehicles;
   can attempt BOLA on any id, IDOR on connectors, tariff gaming, refund/erase abuse.
3. **Operator (station-scoped)** — mutates only assigned stations (fail-closed).
4. **Admin** — full platform authority; actions are audit-logged.
5. **Authenticated charger** — can send arbitrary OCPP frames for its own identity,
   including malformed ones, duplicate frames, foreign `transactionId`s.
6. **Enterprise API key holder** — role + explicit permission intersection; org-scoped.
7. **Network attacker** — no TLS termination inside compose; production requires the
   Caddy profile (`wss://`) and the product overlay (`BIND_ADDR`).
8. **Insider with DB credentials** — can rewrite rows; the app role has no `DELETE` on
   the ledger; audit-log tamper evidence is a known gap (AUD-19).

---

## 3. Threat catalogue (controls in force)

| #    | Threat                                                                   | Control                                                                                                                                    | Evidence                                                           |
| ---- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| T-01 | Steal charger Basic-auth secret from a public endpoint                   | `/stations/:id` strips `auth_secret`; provisioning returns it once to ADMIN only                                                           | `routes.js` AUD-01 block; `security.js` "AUD-01"                   |
| T-02 | Replay/forge an OCPP charger connection                                  | per-CP secret from `auth_secret`, `dev-*` and `OCPP_AUTH=off` refused in production, constant-time compare, 256 KB frame cap, 10 msg/s/CP  | `gateway.js checkBasic`; `security.js` SEC-069                     |
| T-03 | Crash the API with a malformed upgrade URI                               | `decodeURIComponent` contained; bad path closes one socket (4404)                                                                          | `gateway.js` AUD-07; `gateway-close.js` close 13                   |
| T-04 | Double-book a connector                                                  | `SELECT … FOR UPDATE` / in-process mutex on connector key; 409 OVERLAP; race suite in CI on both engines                                   | `apps/api/test/race.js`                                            |
| T-05 | Double-pay / double-bill                                                 | invoice state guard + mutex; `PAY_CONFLICT` 409; ledger append-only                                                                        | `run.js` "bill exactly once"; `race.js`                            |
| T-06 | Mint wallet balance from an unsigned client                              | ADR-0016 signed rail (EIP-191, amount in message, single-use nonce, server-side recovery); unsigned route opt-in and off in production     | `wallet.js` 15 cases; `WALLET_UNSIGNED_TOPUP=0` in prod overlay    |
| T-07 | Use a superseded (cheaper) tariff                                        | `/sessions/start` rejects inactive/not-yet-effective plan versions (422 `INACTIVE_PLAN`)                                                   | `routes.js` AUD-09; `run.js` AUD-09                                |
| T-08 | Pay someone else's invoice from a staff wallet                           | payer must be the invoice owner (`sess.user_id === req.user.id`), else 403 `PAYER_NOT_OWNER`                                               | `routes.js` AUD-13; `run.js` AUD-13                                |
| T-09 | Operator reads/mutates a foreign station through a missing mapping       | station scope fails closed when the station cannot be resolved (AUD-14)                                                                    | `routes.js`, `extended.js`, `control-routes.js`; `run.js` AUD-14   |
| T-10 | Operator reads another station's sessions/faults/revenue                 | SEC-065 station scoping on list/detail surfaces                                                                                            | `run.js` BUG-030/031/059 blocks                                    |
| T-11 | Driver self-completes a session to avoid billing                         | `PATCH /sessions/:id/state` is staff-only (SEC-064)                                                                                        | `run.js` SEC-064 assertions                                        |
| T-12 | Meter fraud: stop register below measured peak                           | effective end = `max(meterStop, max(recorded reading))` on both engines                                                                    | `store.stopSession` AUD-16; `V011`; `run.js` AUD-16                |
| T-13 | Session hijack on a RESERVED connector                                   | reservation ownership + connector hold (`RESERVATION_MISMATCH` 409)                                                                        | `run.js` hijack probes; `store.startSession`                       |
| T-14 | Refresh-token replay                                                     | rotation + family revocation on reuse; httpOnly cookie; suspension kills refresh                                                           | `security.js` TEST-REFRESH-FAMILY, SEC-061                         |
| T-15 | Credential stuffing / user enumeration                                   | Argon2id (19 MiB, t=2) + dummy-hash timing pad; login throttle 10/min/IP; unknown-email path costs the same                                | `security.js` TEST-SEC-ARGON2-1, SEC-011 timing                    |
| T-16 | Production boots with a published secret                                 | boot assertions refuse published/short `JWT_SECRET`, `INTERNAL_TOKEN`, `AI_TOKEN`                                                          | `security.js` SEC-069; `server.js assertBootSecrets`               |
| T-17 | Production silently falls back to an in-memory store when Oracle is down | boot exits 1 in production when `ORACLE_HOST` is unreachable                                                                               | `server.js` AUD-05; `security.js` AUD-05                           |
| T-18 | Prompt/HTTP surface abuse: SQL injection, XSS, SSRF                      | parameterised SQL (named binds), CSP + security headers, wallet challenge origin allow-list, no server-side URL fetch                      | `securityHeaders`, `extended.js originOf` AUD-24 (`wallet.js` W11) |
| T-19 | Abuse via volume                                                         | per-IP + per-user token buckets, IPv6 /64 normalisation, signup cap, 256 KB body cap, OCPP 10 msg/s per CP                                 | `ratelimit.js`; `middleware/security.js`                           |
| T-20 | Cross-tenant data access in the enterprise layer                         | tenant context only from membership; cross-org ids return **404** (existence hidden); API keys hash-only at rest, revocable                | `apps/api/test/enterprise.js` (7 checks)                           |
| T-21 | Webhook spoofing                                                         | HMAC-SHA256 signature over payload with per-endpoint secret                                                                                | `enterprise/engines.js` (`signWebhook`); `enterprise.js` ok 4      |
| T-22 | Unauthorised control commands                                            | allow-listed OCPP command catalog, ADMIN-only, awaited CALLRESULT, audit; optimizer-independent envelope rejects cap violations (`-20903`) | `control.js`, `ocpp-commands.js`, ADR-0011                         |
| T-23 | Personal-data erasure request ignored                                    | `GET /me/export` + `DELETE /me` (re-auth, anonymise, revoke sessions/links, keep statutory records under surrogate id)                     | `security.js` AUD-22; `oracle-adapter.js` AUD-22                   |
| T-24 | Operator causes a plan cycle on a foreign site                           | `outOfScope` fails closed on null station                                                                                                  | `control-routes.js` AUD-14                                         |

---

## 4. Remediation ledger — every AUD finding has a verdict

| AUD | Severity | Verdict                                                                                                                                                                                                                                                                                        | Where                                                      |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 01  | Critical | **Fixed** (2027-01-01) — `auth_secret` stripped from public station detail                                                                                                                                                                                                                     | `routes.js`; `security.js`                                 |
| 02  | Critical | **Mitigated** — prod overlay requires JWT/INTERNAL/AI secrets, `SEED_PROFILE=empty`, `WELCOME_CREDIT=0`, `WALLET_UNSIGNED_TOPUP=0`; DB ports now loopback-only; Grafana admin password required in prod. Remaining: base compose still uses dev DB passwords (documented for the demo profile) | `infra/docker-compose*.yml`                                |
| 03  | Critical | **Fixed** — signed wallet rail (ADR-0016)                                                                                                                                                                                                                                                      | `wallet.js`                                                |
| 04  | High     | **Open (accepted, documented)** — OCPP `Authorize`/`StartTransaction` accept `TAG-<user_id>` for seeded/demo users; a production deployment must provision an id-tag registry. Not claimed as fixed.                                                                                           | `gateway.js`                                               |
| 05  | High     | **Fixed** — production refuses local-store fallback                                                                                                                                                                                                                                            | `server.js`; `security.js` AUD-05                          |
| 06  | High     | **Fixed** — SEC-065 operator scoping on sessions/live/telemetry/revenue/faults                                                                                                                                                                                                                 | `routes.js`                                                |
| 07  | High     | **Fixed** — malformed OCPP URI contained                                                                                                                                                                                                                                                       | `gateway.js`; `gateway-close.js` close 13                  |
| 08  | High     | **Mitigated** — `startSession` rejects an occupied connector (`NOT_BOOKABLE` 409) on both engines; REST and OCPP share the same store method                                                                                                                                                   | `store.js`; `run.js`                                       |
| 09  | High     | **Fixed** — inactive tariff versions rejected                                                                                                                                                                                                                                                  | `routes.js`; `run.js` AUD-09                               |
| 10  | High     | **Fixed** — no shared default password; omitted password mints a unique one-time secret returned once                                                                                                                                                                                          | `routes.js`; `admin/page.js`; `run.js` AUD-10              |
| 11  | Medium   | **Open** — ToU band resolution uses server-local `getHours()`; deployment must pin `TZ=Asia/Kolkata` and the tariff-midnight work is partial. Documented residual.                                                                                                                             | `store.resolveBandPrice`                                   |
| 12  | Medium   | **Fixed** — refresh tokens persisted (Oracle + local); client refresh single-flight                                                                                                                                                                                                            | SEC-012; `ui.js`; `security.js`                            |
| 13  | Medium   | **Fixed** — invoice payment restricted to the owner                                                                                                                                                                                                                                            | `routes.js`; `run.js` AUD-13                               |
| 14  | Medium   | **Fixed** — scope checks fail closed on unresolvable station (routes, extended, control, carbon)                                                                                                                                                                                                                                   | AUD-14 sites; `run.js`                                     |
| 15  | Medium   | **Open** — durable outbox ack still matches session events with a `LIKE 'sess:<id>:<STATE>:%'` prefix (bounded to the same session + state)                                                                                                                                                    | `routes.js markDurableProcessed`                           |
| 16  | Medium   | **Fixed** — end register never below the measured peak (local + Oracle; the clamp lives in the winning `charge_session_pkg` body — V012 — guarded by `GUARD-META-5`)                                                                                                                                                                                                                   | `store.stopSession`; `V011`; `run.js` AUD-16               |
| 17  | Medium   | **Open** — in-process telemetry arrays (`readings`, `ticks`) are bounded only by process lifetime; worker JSONL reads whole files                                                                                                                                                              | `store.js`, `worker/src/index.js`                          |
| 18  | Medium   | **Open by architecture** — single API process (ADR-0001); multi-replica needs shared rate-limit/mutex state                                                                                                                                                                                    | `ARCHITECTURE.md`                                          |
| 19  | Medium   | **Open** — audit log has no hash chain / sequence anchor; schema owner can rewrite                                                                                                                                                                                                             | `V005`, `V001`                                             |
| 20  | Low      | **Open** — web access token still in `localStorage` (15-min TTL; refresh token is httpOnly)                                                                                                                                                                                                    | `apps/web/src/lib/ui.js`                                   |
| 21  | Low      | **Open** — `MeterValues` without an explicit `measurand` are dropped (simulator always labels them)                                                                                                                                                                                            | `gateway.js`                                               |
| 22  | Low      | **Fixed** — export + erasure endpoints, Oracle mirror (app_user, refresh tokens, wallet_link) with local rollback on mirror failure                                                                                                                                                                                                                                          | `routes.js`, `store.js`, `oracle.js`; `security.js` AUD-22 |
| 23  | Low      | **Accepted** — `/metrics` and `/health*` stay unauthenticated for the scrape path; they expose no secrets (counts, lag, mode). Put them behind the proxy if required.                                                                                                                          | `routes.js`                                                |
| 24  | Low      | **Fixed** — wallet challenge origin is allow-listed                                                                                                                                                                                                                                            | `extended.js`; `wallet.js` W11                             |

**Not to be claimed:** independent certification (OCA), pen-test sign-off, ISO 27001,
SOC 2, DPDP/GDPR compliance certification, real-hardware interop — all remain
external-validation items (§ "External validation" in the final report).

---

## 5. Residual risk register (top 6)

| Risk                                       | Likelihood | Impact               | Mitigation / next step                                                              |
| ------------------------------------------ | ---------- | -------------------- | ----------------------------------------------------------------------------------- |
| id-tag spoofing on real chargers (AUD-04)  | Medium     | High (billing fraud) | id-tag registry per user/RFID; admin issuance; reject unknown tags in production    |
| Audit log rewrite by DB owner (AUD-19)     | Low        | High                 | append-only hash chain (`prev_hash` + daily anchor) in a V014 migration             |
| Single API process (AUD-18)                | Medium     | Medium               | ADR-0001 accepted for single-VM; multi-replica requires shared limiter/outbox lease |
| Unbounded in-process telemetry (AUD-17)    | Medium     | Medium               | cap `readings`/`ticks` with ring buffers; stream worker JSONL                       |
| `localStorage` access token (AUD-20)       | Low        | Medium               | move to in-memory + cookie refresh bootstrap                                        |
| Metrics endpoint unreachable-auth (AUD-23) | Low        | Low                  | restrict at proxy; keep public only for the demo profile                            |

---

## 6. Verification

Commands that produced the evidence above (2027-01-01, local profile):

```bash
npm test                                   # exit 0 — all suites incl. enterprise (104 OpenAPI paths)
node apps/api/test/security.js             # 22 passed (adds AUD-01/05/22)
node apps/api/test/wallet.js               # 15 passed (adds W11 AUD-24)
node apps/api/test/gateway-close.js        # 13 passed (adds close 13 AUD-07)
node apps/api/test/oracle-adapter.js       # 6 passed (adds AUD-22 oracle mirror + rollback)
npm audit                                  # 0 vulnerabilities (root); apps/web 0
```

Durable-engine (Oracle/Timescale) suites run in CI (`db-tests`, `e2e`) — not re-run
locally in this session; see `docs/verification.md` for the standing receipts.

---

## 7. Second-pass independent review (2027-01-01)

Two fresh-context reviewers (security + correctness) read the committed diff
`5f83d0c..b16d958` read-only. 14 distinct findings + minor notes, all fixed; detail and
evidence in `docs/reviews/lifecycle-audit-2027-01-01.md` §4–5. Highest impact:

- **V012 replaced V011's `charge_session_pkg` body without the AUD-16 clamp** (durable
  path regression) — fixed and now guarded by `GUARD-META-5` (static invariant).
- **Cross-tenant writes** via `POST /billing/invoices` (`org_id` body override) and via
  site binding of another tenant's station — fixed (field whitelist; 409
  `STATION_CLAIMED`; `UNIQUE(org_site.station_id)` in V013 + idempotent V014).
- **Erasure mirror** missed `wallet_link` revocation and its rollback missed
  token/audit restoration — fixed with tests.
- **`docker-compose.prod.yml`** required `GRAFANA_ADMIN_PASSWORD` at interpolation time,
  breaking the documented prod command — fixed (empty default + entrypoint guard).

Residuals: API-key audit actor is NULL (numeric FK; `last_used_at`/`created_by` remain);
`org_subscription.sites_limit` not enforced.
