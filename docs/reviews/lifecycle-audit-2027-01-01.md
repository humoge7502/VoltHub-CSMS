# Startup-Lifecycle Audit pass — 2027-01-01 (VoltHub CSMS)

**Skill:** `startup-lifecycle` (scope guard: existing repo in review — no scaffolding; lane = **Audit** of
the committed delivery branch). **Scope:** `5f83d0c..b16d958` on
`fix/audit-remediation-enterprise-layer` (security remediation + enterprise layer + docs + gitleaks
config). **Author ≠ approver:** the independent reviewers are fresh-context subagents
(dispatched `deleg_c501351b`, security + correctness); their findings are appended below when
they return.

## 1. Local scans (run 2027-01-01, repo root)

| Scan                          | Command                                                                                          | Result                                                                                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gitleaks (commit range)       | `gitleaks git . --redact --no-banner --log-opts "5f83d0c..HEAD"`                                 | **1 leak**: `generic-api-key` at `apps/api/test/gateway-close.js:718` (commit 60de64d)                                                                           |
| Gitleaks + config (after fix) | `gitleaks git . --redact --no-banner -c .gitleaks.toml --log-opts "5f83d0c..HEAD"`               | **0 leaks**                                                                                                                                                      |
| Allowlist self-test           | synthetic file with fake `sk_live_…` / `ghp_…` / `x-api-key:` values                             | **2 leaks with the config loaded** (rule not neutered); exact RFC literal suppressed                                                                             |
| Semgrep (JS)                  | `semgrep scan --config p/javascript apps/api/src packages/ocpp-messages/src packages/shared/src` | **68 rules on 30 files: 0 findings**                                                                                                                             |
| Bandit (Python)               | `bandit -r apps/ai -q -f txt --severity-level medium`                                            | 3 Medium `B310` at `apps/ai/ingest.py:322,333,343` — `urllib.request.urlopen` on **constant HTTPS dataset URLs**, fixed file lists → reviewed, benign, no change |
| npm audit                     | `npm audit --audit-level=high`                                                                   | 0 vulnerabilities                                                                                                                                                |
| Trivy                         | skipped                                                                                          | dependency CVEs already covered by `npm audit` (0); Trivy runs in CI security workflow                                                                           |

## 2. Finding and fix

**Finding (gitleaks):** the AUD-07 raw-socket test sends a WebSocket handshake with the
**RFC 6455 §1.3 sample key** `dGhlIHNhbXBsZSBub25jZQ==` ("the sample nonce"). It is a public
protocol constant, not a credential — but gitleaks' `generic-api-key` rule matches the
`Sec-WebSocket-Key:` line.

**Fix (commit `b16d958`):**

- `.gitleaks.toml` — extends the default ruleset, allowlists **only the exact literal**
  (`regexTarget = "match"`, `regexes = ['''dGhlIHNhbXBsZSBub25jZQ==''']`). A real secret added to
  the same test file would still be reported (verified with the synthetic probe).
- `.github/workflows/security.yml` — `GITLEAKS_CONFIG: .gitleaks.toml` on the gitleaks step so
  CI applies the same config.

## 3. Independent review (security + correctness)

- Dispatched: 2 fresh-context subagents, read-only, scoped to the committed diff (untracked
  concurrent-writer files excluded), cap 12 findings each, schema
  `{severity, file, line, title, evidence, recommendation, confidence}`.
- **Status: running** — results appended in §4 on return; each finding will be opened at the
  cited `file:line` before any fix is accepted.

## 4. Reviewer results (2 fresh-context subagents, read-only)

Dispatched 2027-01-01 20:14 IST (`deleg_c501351b`, security + correctness), returned
~20:55. Each cited `file:line` was opened before acting; every finding below was
confirmed. 14 distinct items (two appeared in both reviews).

| #   | Sev    | Finding (file:line)                                                                                                                                                                      | Disposition                                                                                                                                                                                                          |
| --- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | High   | `db/oracle/V012__reservation_hold.sql:274` — V012 redefines `charge_session_pkg` after V011 and its `stop_session` dropped the AUD-16 clamp, so the durable path silently lost the fix   | **Fixed** — clamp carried into V012 (`v_peak` + `GREATEST(p_meter_stop, v_peak)`); new static invariant `GUARD-META-5` in `test/sql/run-invariants.js` fails if the winning body lacks it                            |
| R2  | Medium | `enterprise/routes.js:276` — `{ org_id, ...req.body }` let a body key override the tenant on `POST /billing/invoices` (cross-tenant row injection)                                       | **Fixed** — route whitelists accepted fields, `org_id` from tenant context only; `recordInvoice` validates amounts; regression test added                                                                            |
| R3  | Medium | `enterprise/routes.js:110` / `store.js` — a site could bind any station (V013 had no unique station constraint), so `/analytics/product` could be pointed at another tenant's station    | **Fixed** — `addSite` refuses an already-bound station (409 `STATION_CLAIMED`); `UNIQUE (station_id)` added to V013 `org_site` + idempotent `V014`; test added                                                       |
| R4  | Medium | `db/oracle.js:850` — erasure mirror never revoked Oracle `wallet_link`, so hydration (`revoked_at IS NULL`) re-linked the erased account on restart                                      | **Fixed** — `UPDATE wallet_link SET revoked_at = SYSTIMESTAMP ...` in the same transaction; oracle-adapter test asserts the statement + bind                                                                         |
| R5  | Medium | `oracle.js:875` — failed erasure mirror restored only identifiers: refresh-token revocations and the ERASE audit row survived the 500                                                    | **Fixed** — snapshot + restore of live token `revoked_at` values and `audit.length` on mirror failure; new oracle-adapter test (fake pool, rowsAffected 0)                                                           |
| R6  | Medium | `carbon-routes.js:27` — AUD-14 fail-closed fix missed this router (old `stationId != null` guard), so an orphaned session's receipt was readable by any OPERATOR                         | **Fixed** — same fail-closed predicate as control-routes (`stationId == null                                                                                                                                         |                        | not in scope`); carbon suite 8/8                                            |
| R7  | Medium | `docker-compose.prod.yml:50` — `${GRAFANA_ADMIN_PASSWORD:?}` aborted the documented prod compose command even with the observability profile off; var missing from `.env.example`/DEPLOY | **Fixed** — overlay uses `${GRAFANA_ADMIN_PASSWORD:-}` + container entrypoint guard that exits 1 when empty; verified `compose config` passes without the var; `.env.example` + `DEPLOY.md` updated                  |
| R8  | Low    | `enterprise/routes.js:38` — malformed `X-Org-Id` (NaN → falsy) silently fell back to the caller's first membership instead of failing closed                                             | **Fixed** — named-but-invalid header → 400 `INVALID_ORG_ID`; absent header still defaults; test added                                                                                                                |
| R9  | Low    | `enterprise/routes.js:372` — enterprise mutations were never audit-logged; API-key actions had null actor                                                                                | **Fixed** — audit calls on org, site, invitation, API key create/revoke, service account, webhook, invoice, integration, export, subscription, override; API-key actor stays NULL (numeric FK) — documented residual |
| R10 | Low    | `routes.js:214` — `DELETE /me` password check sat outside the login throttle (guessing oracle + Argon2id burn)                                                                           | **Fixed** — `checkLoginThrottle(req, res)` on the handler (same 10/min/IP bucket as login)                                                                                                                           |
| R11 | Low    | `store.js:528` — erasure left reviews/notifications/vehicles/wallet challenges behind and understated `retained`                                                                         | **Fixed** — those rows are purged (session `vehicle_id` nulled), `retained` lists `reservations` too and the audit-log retention is stated; security test asserts email/reviews/notifs gone                          |
| R12 | Low    | `enterprise/store.js:266` — unbounded `webhookEvents` / `overrides` arrays; `/webhooks/:id/test` fanned out to every webhook                                                             | **Fixed** — both capped at 5000; test event targets only the addressed webhook                                                                                                                                       |
| R13 | Low    | `scripts/sbom.js:66` — compound SPDX expressions copied into CycloneDX `license.id` (schema-invalid)                                                                                     | **Fixed** — compound expressions emitted as `license.expression`; SBOM regenerated (5 expressions, 0 compound ids)                                                                                                   |
| R14 | Low    | `apps/api/test/security.js:532` — tautological AUD-22 assertion (`!store.users.has(0)                                                                                                    |                                                                                                                                                                                                                      | ...`) could never fail | **Fixed** — real assertion on the user table + reviews/notifications erased |
| R15 | Medium | `db/oracle/V013__enterprise_tenancy.sql:9` — single unguarded `EXECUTE IMMEDIATE` block; mid-block failure commits a half schema no re-run can complete                                  | **Fixed** — end-of-block check asserts all 14 tables exist (raises `-20130` otherwise)                                                                                                                               |
| R16 | —      | Minor (not filed): `POST /usage` accepted negative/Infinity quantity, unvalidated metric                                                                                                 | **Fixed** — metric (1–64 chars) and finite quantity ≥ 0 validated (422); `sites_limit` still unenforced (residual, no consumer yet)                                                                                  |
| R17 | —      | Test-only: `AUD-05` spawn used a 20 s timeout; a refused Oracle connect takes ~50 s on this loaded host → flaky                                                                          | **Fixed** — timeout raised to 120 s (exit code is the assertion)                                                                                                                                                     |

**Residuals recorded (not fixed, deliberate):** API-key-initiated mutations audit with
`actor_user_id NULL`; `org_subscription.sites_limit` not enforced; station-existence
error text on `POST /sites` (station ids are already public via `GET /stations`).

## 5. Verification after fixes

| Command                                                                                 | Result                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node apps/api/test/enterprise.js`                                                      | **11 checks passed** (was 7: + invoice org_id override, malformed X-Org-Id, station claim 409, audit trail)                                                                                                                                                               |
| `node apps/api/test/oracle-adapter.js`                                                  | **6 passed** (was 5: + wallet_link revoke assertion, rollback test)                                                                                                                                                                                                       |
| `node apps/api/test/carbon.js`                                                          | 8/8 passed                                                                                                                                                                                                                                                                |
| `node test/sql/run-invariants.js`                                                       | 12 checks OK (now includes `GUARD-META-5`)                                                                                                                                                                                                                                |
| `node scripts/sbom.js`                                                                  | 356 components regenerated, 5 `expression` licences                                                                                                                                                                                                                       |
| `docker compose -f infra/docker-compose.yml -f infra/docker-compose.prod.yml config -q` | exit 0 **without** `GRAFANA_ADMIN_PASSWORD`                                                                                                                                                                                                                               |
| `npm test`                                                                              | **full chain completed** — apps/api `run.js` + `enterprise.js` (11) + `ocpp-v201`; security 22; wallet 15; oracle-adapter 6; carbon 8; ai 11; twin 12; invariants 12 checks OK; openapi snapshot 104 paths in sync; ended at `openapi snapshot … OK` (the last `&&` step) |

## 6. Next in the lifecycle

- Validate phase: pilots/interviews (blocked on founder — VH-05).
- Open backlog on the kanban board (VH-08…VH-16) is unchanged; VH-10 (enterprise durable
  persistence) absorbs the V013/V014 work.
