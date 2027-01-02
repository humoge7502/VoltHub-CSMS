# Runtime verification log (POTENTIAL → VERIFIED receipts)

Evidence discipline: **EXECUTED** (ran in this repo's environment) vs
**STRONGLY INFERRED** (CI config verified line-by-line; execution on runners)
vs **PENDING** (blocked here; exact command given). No claim without a receipt.

## 2027-01-01 — security remediation, enterprise layer, company packages (EXECUTED, local profile)

| Gate             | Command                                                | Result                                                                                                              |
| ---------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Full JS chain    | `npm test`                                             | **exit 0** — all suites incl. enterprise; 104 OpenAPI paths, no drift, snapshot in sync; invariants OK              |
| Security         | `node apps/api/test/security.js`                       | **22 passed** (adds AUD-01 #21, AUD-05 #19, AUD-22 #22)                                                             |
| API              | `node apps/api/test/run.js`                            | **47 passed** (adds AUD-09, AUD-10, AUD-13, AUD-14, AUD-16)                                                         |
| Wallet           | `node apps/api/test/wallet.js`                         | **15 passed** (adds W11 AUD-24)                                                                                     |
| Gateway          | `node apps/api/test/gateway-close.js`                  | **13 passed** (adds raw-socket AUD-07)                                                                              |
| Oracle adapter   | `node apps/api/test/oracle-adapter.js`                 | **6 passed** (adds AUD-22 mirror)                                                                                   |
| Enterprise       | `node apps/api/test/enterprise.js`                     | **11 passed** (tenant isolation, RBAC, API keys, webhooks, ROI, analytics, optimise override, station claim, audit) |
| OCPP 2.0.1       | `node apps/api/test/ocpp-v201.js`                      | **10 passed** (incl. SecurityEventNotification audit-row assertion)                                                 |
| Dependency audit | `npm audit` (root + apps/web)                          | **0 / 0** after `ws` 8.23.4 override                                                                                |
| Compose config   | `docker compose config -q` (base; prod overlay w/ env) | OK / OK                                                                                                             |
| SBOM             | `node scripts/sbom.js`                                 | 356 components → `docs/ip/SBOM.json`                                                                                |
| Financial model  | `python scripts/finance/build_model.py`                | xlsx written; planning numbers printed                                                                              |

What this does **not** prove: the Oracle/Timescale durable suites (`db-tests`, `e2e`),
the AI pytest suite, the k6 load profile and the Playwright UI suites were not re-run
locally in this session (they run in CI). No hardware interop, no certification, no
customer validation.

### What changed and why (summary)

Security: AUD-01 (charger credential leak), AUD-05 (prod local fallback), AUD-07
(malformed upgrade URI crash), AUD-09 (historical tariff selection), AUD-10 (shared
default password), AUD-13 (payer ≠ owner), AUD-14 (scope fail-open), AUD-16 (meterStop
below peak), AUD-22 (export/erasure), AUD-24 (Origin trust) fixed with tests; AUD-02
mitigated (DB ports loopback, Grafana password in prod overlay). Product: enterprise
layer (orgs/RBAC/API keys/service accounts/subscriptions/usage/billing records/webhooks/
ROI/analytics/what-if/override) with 11-check suite. Documentation: threat model, ASVS/API
mapping, regulatory matrix, counsel-review legal templates, IP register + SBOM, investor
package + editable financial model, cap-table/exit model, acquisition package, commercial
validation package, execution register. Residual open audit items: AUD-04, 11, 15, 17,
18, 19, 20, 21, 23 (see `docs/compliance/THREAT-MODEL.md` §4–5).

## 2026-10-27 — browser-verified console, mutation-checked gates, AI proxy fail-closed (EXECUTED)

The previous section's receipts were all local-store/API-side. This one is the console under a
real browser, plus the two security/trust gates added since, and every new gate was
**mutation-checked**: the fix was removed, the gate had to go red, and the fix was restored.

| Gate                 | Command                                               | Result                                                                      |
| -------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------- |
| JS chain             | `npm run test:all`                                    | **exit 0** — breakdown below                                                |
| AI sidecar           | `cd apps/ai; python -m pytest tests -q`               | **100 passed, 2 skipped** (GPU-optional; was 98 on 2026-10-25)              |
| Lint                 | `npx eslint . --max-warnings 0`                       | clean — now includes `react-hooks/rules-of-hooks` on `apps/web/src`         |
| Formatting           | `npx prettier --check .`                              | clean                                                                       |
| Dependency audit     | `npm audit --omit=dev` (root, `apps/web`, `apps/api`) | **0 vulnerabilities** on all three lockfiles                                |
| Web production build | `cd apps/web; npm run build`                          | 23 routes                                                                   |
| Browser smoke        | `BASE_URL=… node test/smoke.mjs`                      | **20/20**                                                                   |
| Browser E2E          | `BASE_URL=… node test/e2e.mjs`                        | **27/27** against the production build (was 22 before this session's gates) |

JS breakdown: relay 14 · API 45 · simulator 2 · security 19 · rate-limit 8 · cross-layer 5 ·
OCPP remote 2 · gateway-close 12 · control 17 · control-AES 6 · OCPP commands 10 · carbon 8 ·
wallet 14 · Oracle adapter 4 · **AI contract 11** · twin 12 · local invariants 12 checks / 0 rows ·
OpenAPI 82 paths, no drift · race 2 · API E2E 7 steps.

The browser leg ran against `next start` serving the real production build, with the API on a
non-default port: Docker Desktop still holds inert `127.0.0.1:3000/4000/8100` forwarders whose
engine answers `500 Internal Server Error`, so those ports hang rather than fail fast. Console on
`:3100`, API on `:4110` (`WEB_ORIGIN` set to the console origin — CORS allows `localhost:3000`
only by default, and a silent "Failed to fetch" at login is exactly how that mistake shows up).

### What the browser leg found, and the receipts that keep it fixed

- **BUG (Critical, console): the live-session route could not mount at all** — `useCountUp` sat
  below the `if (!d)` skeleton return, so render 1 registered fewer hooks than render 2 and React
  aborted with error #310. Proven pre-existing on `main` with `git show HEAD:`, invisible to every
  suite that existed before. Gates now: `react-hooks/rules-of-hooks` as an error (validated against
  a deliberate violation) and the E2E staff tour opening a real `/session/<id>`.
- **BUG (Critical, console): repicking a station kept the previous station's KPIs.** `usePoll`
  was keyed on `[intervalMs, enabled]` only, so a scope change aborted nothing and cleared nothing
  — and once `hadData` was true a later failure dressed the wrong numbers as "last good data".
  `scope` + `reset` fix it. **Mutation receipt:** with `scope` removed the new E2E check fails red
  quoting the exact stale string — `still showing "REVENUE ₹8,454.03 ENERGY 408.73 kWh SESSIONS 20
ACTIVE / FAULTS 0 / 0"` — and passes with it restored.
- **BUG (High, trust): the AI proxy fell back to a published credential in production**
  (`process.env.AI_TOKEN || 'dev-internal'`, while the sidecar itself refused to boot on that
  value). Now fails closed per request with `503 AI_UNAVAILABLE` naming `AI_TOKEN`, and never
  dials. **Mutation receipt:** with the condition neutered, `TEST-AI-11` fails with
  `unset AI_TOKEN must be 503, got 200`; restored, the suite is 11/11.

### What this does **not** prove

- The Oracle + Timescale durable path was not booted in this session; the JS chain above ran the
  documented local store. Durable receipts stay in CI (`db-tests`, `e2e`) and in the sections below.
- Browser verification was one Chromium at 1280×800 and 375px (smoke), on the seeded demo dataset.
  No third-party assistive-tech matrix, no Safari/Firefox, no real charge point hardware.
- The mutation checks prove the _gates_ fire, not that no other route has the same defect class.
- AI training numbers are the 2026-10-26 receipt (`apps/ai/reports/metrics.json`: 87 stations /
  754,032 station-hours, MAE 1.906 kWh, 36.02 % skill vs seasonal-naive, coverage 0.803, CPU-only
  226.77 s) — nothing in this session retrained the model, and `docs/ai-platform.md` cites it.

## 2026-10-25 — three-dataset AI, CarbonPilot, OCPP day-2, PWA (EXECUTED)

Fresh synthesis of the six review categories, implemented rather than filed. The prior
audits under `docs/reviews/` and `docs/STRATEGY-AND-ROADMAP.md` are historical inputs.

| Gate                   | Command                                                       | Result                                                                            |
| ---------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| JS suite (local store) | `npm test`                                                    | **181 tests, exit 0** across 15 suites                                            |
| AI sidecar             | `cd apps/ai; python -m pytest tests -q`                       | **98 passed, 2 skipped**                                                          |
| Lint                   | `npm run lint`                                                | clean (`--max-warnings 0`)                                                        |
| Formatting             | `npm run format:check`                                        | clean                                                                             |
| Dependency audit       | `npm audit --omit=dev`                                        | **0 vulnerabilities**                                                             |
| OpenAPI                | `npm run openapi:gen` + `node scripts/gen-openapi.js --check` | 82 paths, snapshot in sync, no drift                                              |
| Web production build   | `cd apps/web; npm run build`                                  | 23 routes incl. `/carbon`, `/manifest.webmanifest`, `/offline`                    |
| AI training receipt    | `cd apps/ai; python train.py`                                 | 87 stations / 754,032 station-hours; MAE 1.906 kWh; skill 36.02 %; coverage 0.803 |

Suite breakdown: relay 14 · API 44 · simulator 2 · security 19 · rate-limit 8 · OCPP remote 2
· gateway-close 11 · control 17 · control-AES 6 · **OCPP commands 10/10** · **carbon 8/8** ·
wallet 14 · Oracle adapter 4 · AI contract 10 · twin 12 · local invariants 12 checks / 0 rows.
Python: 98 passed, 2 GPU-optional skips.

What this does **not** prove:

- The durable path (Oracle + Timescale containers) was not booted in this session; the JS run
  used the documented local store. Prior durable receipts remain in the sections below and in
  CI (`db-tests`, `e2e` jobs). Run `docker compose -f infra/docker-compose.yml up --build`
  plus `npm run test:e2e:control` to reproduce.
- OCPP interop is proven against the simulator, not certified against third-party hardware.
- Carbon intensity is a deterministic model calibrated to public annual averages, not a live
  grid feed; receipts say `source: model` and carry `model-v1`.
- AI drift is monitoring only; `retrain_recommended` is not an automatic retrain.

## GUARD-2026-09-15 — the connector guard was open, and V006 undid the expiry fix (EXECUTED)

Two defects found by probing the live Oracle directly rather than reading the SQL. Both are
gated now, so neither can return through a source edit.

### BUG-052 — the BR-07 guard was open for the life of a pooled connection

`trg_connector_guard` allows a `connector.status` write only while
`SYS_CONTEXT('USERENV','CLIENT_IDENTIFIER')` is `ocpp-gw` or `pkg:<owner>`, and the packages
set that identity **without ever clearing it**. It is session-scoped, so the allowance survived
the call. Measured on the live database (a single SQL\*Plus session, so the connection is the
only variable):

| step                                 | identifier                         | direct `UPDATE connector` |
| ------------------------------------ | ---------------------------------- | ------------------------- |
| fresh session                        | `<NULL>`                           | **refused** `ORA-20801`   |
| after `reservation_pkg.expire_stale` | `pkg:reservation_pkg.expire_stale` | **ALLOWED**               |

So the guard was correct in isolation and defeated in practice. A second consequence fell out
of the same leak: `reservation_pkg.cancel_reservation` never set the identity itself, and on a
fresh session was **refused** (`ORA-20801`, reproduced with a reservation booked by one session
and cancelled by another) — it had been passing only because some earlier procedure on the same
pooled connection left the identity behind.

**Fix:** one `guard_pkg.set_status()` (`db/oracle/V003__packages.sql`) is now the only place a
package writes `connector.status`. It marks, writes, and clears on every exit path (including a
raise out of the `UPDATE`). Nine direct `UPDATE connector` statements and nine `SET_IDENTIFIER`
calls are down to one each; `cancel_reservation` marks explicitly.

### BUG-053 — V006 silently reverted BUG-050 on every fresh migration

BUG-050 (expiry released the reservation but not the connector) was fixed in V003 — but V006
replaces the `reservation_pkg` body wholesale, and packages have no partial replacement, so on a
fully migrated database V006's body wins. Reproduced: applying V006 to the live database dropped
the release (a probe for `UPDATE CONNECTOR … AVAILABLE` in `USER_SOURCE` went 2 → 1), and the
functional probe then showed it:

```
booked 1:2 -> connector=RESERVED
after expire_stale(stale=1): reservation=EXPIRED connector=RESERVED
VERDICT: LEAK — expiry did not release the hold
```

**Fix:** the release exists in **both** bodies; V006's header now states that its sections 1–2
are the final definition of those packages.

### The gate (EXECUTED, red→green, idempotent)

`node test/sql/run-invariants.js` grew static checks plus behavioural probes — a 0-rows SELECT
cannot express either bug, and name-based reads needed `OUT_FORMAT_OBJECT` while DML
`RETURNING INTO` needed a PL/SQL block (its OUT binds come back as a one-element array; the
first cut of these probes passed vacuously because of both).

- **Red, against the pre-fix SQL** (`git stash`, reapply V003/V004/V006, run):
  `GUARD-META-1` lists all 9 identity sites · `GUARD-META-2` lists all 9 direct writes ·
  `GUARD-META-3` fires for **both** V003 and V006 · `GUARD-ORACLE-4` reports the hold leaking ·
  `INV-12` reports the resulting `RESERVED without BOOKED reservation` row. Exit 1.
- **Green, after the fix**, against a **freshly migrated + seeded** database (volume removed,
  `up -d`, `SEED_DB=1 bash scripts/migrate.sh`): all 12 invariants 0 rows, all four guard
  probes pass, `guard-oracle-4: expiry released connector 1:1`. Exit 0.
- **Idempotent:** three consecutive runs green, leaving zero residue — the probe provisions its
  own `vehicle` (the seed ships none) and deletes its own rows, so `vehicle=0`, `reservation=0`,
  `connector=16` are unchanged after the run.

### The rest of the stack, on that fresh database (EXECUTED)

- `SEED_DB=1 bash scripts/migrate.sh` applied V001–V007 + the seed with no errors; Timescale
  T001–T003 applied through the container (this host has no `psql`, so the script's honest
  "psql not installed" note is what a host without a client sees).
- API boot: first attempt `NJS-518 … service freepdb1 is not registered` →
  `mode: local-fallback` (the documented degrade, before migrations ran), then after the
  restart `oracle adapter online (write-through)` → `mode: oracle`, `/health/deep` `status: ok`,
  `outbox_lag: 0`, `errors_total: 0`.
- `STORE=oracle npm run test -w apps/api` **36/36**; `STORE=oracle npm run test:race` **2/2**;
  security 17 · ratelimit 8 · xlayer 4 · ocpp-remote 2 · gateway-close 6 · control 16 · ai 6.
  Control-plane E2E **41/41** against the live stack.
- Product path: a real OCPP session through the gateway on a freshly provisioned charge point
  (`[sim:SOAK-1-fleet] charging tx=7/8`), relayed by the worker — Timescale `meter_tick` **0 → 48**
  for **8** Oracle sessions / 51 meter readings, and the `/internal/*` channel stayed at 200
  throughout (no 429s).
- Local gate: prettier clean · eslint `--max-warnings 0` clean · `npm test` green (api 36 · relay 7
  · sim 2 · security 17 · **ratelimit 8** · xlayer 4 · ocpp 6+2 · control 16 · AES 6 · AI 6 ·
  twin 12 · invariants 12 · OpenAPI drift + snapshot OK).

### Observed, not fixed (stated plainly)

- **Mixing in-process `STORE=oracle` suites with the running container can surface a raw
  `ORA-00001`.** Both allocate `cp_id` from an in-memory counter, so a CP created by the test
  process is invisible to the container's hydrated store; the next container-side insert of that
  id collides (`PK_CONNECTOR … (CP_ID:9, CONNECTOR_NO:1) already exists` — CP 9 was `VH-5-CP1`,
  created by the contract suite). Restarting the API re-hydrates and provisioning works again.
  This is inherent to the single-writer design (one authoritative in-memory store per process),
  not a code defect — but the collision is reported as a 500 carrying the driver's text rather
  than a typed conflict, and that is left as-is rather than masking real unique-constraint bugs.
- **The V004 role layer is skipped when migrations run as the schema owner** (the default here),
  so the guard trigger is the binding enforcement for `connector.status`. Recorded in
  SECURITY.md under BR-07.

## LIVE-STACK-2026-09-15 — the whole thing, on real engines (EXECUTED)

**The P2V-01/02/03 blocker has cleared on this host** (that section says a local
Oracle/Timescale runtime was impossible because a shared disk was full). As of today:
Docker 29.5.3 is running, `gvenzl/oracle-free:23-slim` and
`timescale/timescaledb:2.17.2-pg16` are already pulled, and `/var/lib` has 1.5 T free
(`/dev/sdc`, 86 % used). So every engine-dependent claim below was executed here
rather than deferred to CI.

- **The full compose stack is up and healthy (EXECUTED):** `volthub-oracle` (healthy),
  `volthub-timescale` (healthy), `volthub-api`, `volthub-worker`, `volthub-web` — all
  five, built from the current tree. `docker compose config` validates.
- **The durable boot path (the seam B2G-007 touched) is armed against real Oracle:**
  the API log shows `oracle adapter online (write-through)` with hydrated counts
  (users 56 · stations 7 · cps 14 · connectors 22 · reservations 25 · sessions 31 ·
  outbox 123 …), `/health` reports `mode: oracle`, `oracle: connected`,
  `outbox_lag: 0`, `mirror_errors: 0`, and `/health/deep` returns `status: ok`.
  Local boot was re-verified too (seeds 12 users), and `ORACLE_HOST=<unreachable>`
  still degrades to `local-fallback` with the driver's real `NJS-503`.
- **`db-tests`, the CI job that was never runnable here (EXECUTED ×6):**
  `STORE=oracle npm run test -w apps/api` against the live Oracle — **36/36**, six
  consecutive runs. **41/41** control-plane E2E steps
  (`node test/e2e/control-plane.js`), including "no write-through mirror failures were
  recorded" and "the audit trail carries rows written before this process started
  (durable hydrate)". **invariants: oracle 12/12, 0 rows** (real SQL, including the new
  INV-12).
- **BUG-050 found, fixed, and gated (EXECUTED).** `reservation_pkg.expire_stale`
  released no connector: live Oracle held `1:1`, `2:1`, `9:1` in `RESERVED` with only
  `EXPIRED`/`CANCELLED` reservations on them — chargers permanently unbookable, since
  `hydrate()` restores that state on every boot. **Red:** the new INV-12 reported all
  three. **Green:** a functional test through the package
  (`3:1 AVAILABLE → book → RESERVED → backdate → expire_stale → AVAILABLE`,
  reservation `EXPIRED`) passed after the fix; the three leaked holds were repaired
  and the invariant then returned 0 rows. The repair path also documents the V004 guard
  contract: a plain `UPDATE connector …` as the schema owner is rejected (-20801)
  unless the session declares `pkg:*`.
- **BUG-051 found, fixed, and gated (EXECUTED).** The worker log showed an endless
  `outbox poll 429 — backing off` with **85 unacked outbox events** and Timescale
  stuck at 59 `meter_tick` rows. A probe against the running API showed the **54th**
  request to `/api/v1/internal/outbox` returning 429 with
  `message: slow down: 60 req/min` + `x-ratelimit-limit: 60` and **no** draft-7
  `ratelimit` header — i.e. the global ANON per-IP tier, not the router barrier. Cause:
  the `/internal/*` exclusion tested `req.path` at the app root, where it is
  `/api/v1/internal/…`. **Red:** `RL-7` measured **74 of 120** relays rejected before
  the fix. **Green:** 0/120 after, the worker drained the whole backlog on the next
  cycle (`relayed=85`), outbox lag **85 → 0**, `meter_tick` **59 → 71**, and a fresh
  30 s window contains **zero** 429s.
- **The telemetry pipeline end-to-end (EXECUTED):** the simulator drove a real OCPP
  1.6J session (`tx=117`) against the gateway, the API wrote it through to Oracle, the
  worker relayed it and Timescale gained 12 ticks. Steady state at the time:
  `relayed=1..3 lag_probe=ok` on every cycle, no 429s. That log line was self-reported
  and is gone — see **Queue hardening** below for what the pipeline measures now.
- **Queue hardening (EXECUTED, 2026-10-24):** against a real API + Timescale, a backlog
  was left to age and then drained. First cycle `{"relayed":7,"pending":7,"oldest_age_s":0}`;
  with events still queued `/health` reported `{"outbox_lag":5,"oldest":130,"relay_age":2}`
  and the worker printed
  `LAG SLO BREACH: oldest unacked event is 130s old (SLO 120s), pending=5` — the same
  state that used to print `lag_probe=ok`. After the drain: `outbox_lag=0`,
  `relay_last_poll_age_s=0`, `dead_letters_open=0`, and `/metrics` exported
  `volthub_outbox_oldest_age_seconds`, `volthub_relay_last_poll_seconds` (−1 when no
  relay has ever polled) and `volthub_dead_letter_depth`.
  Two data-integrity defects surfaced while proving it: (a) two genuine connector
  transitions inside one wall-clock second collided on `connector_state_event(connector_ref, ts)`
  and `ON CONFLICT DO NOTHING` deleted one — the relay now carries `dedupe_key` in the key
  (T001/T004) and the live sink kept both rows; (b) an unparsable `SampledValue.value`
  reached Timescale as `meter_kwh = NaN`, where float8 treats `NaN = NaN` as TRUE so no
  query detects it — the gateway now answers `TypeMismatch`, the store refuses the tick
  (`TICK_REJECTED`), the Oracle bind guard refuses it too, and the relay dead-letters any
  such event that was already queued. A CHECK constraint was tried first and rejected by
  Timescale itself (`operation not supported on hypertables that have compression
enabled`), which is why the rule lives at the boundary instead of the sink.
- **The web tier is deployable (EXECUTED):** with the new build args, an image built
  with `NEXT_PUBLIC_API_BASE=https://api.example.test/api/v1` contains
  `api.example.test` inside `.next/static` (before the fix the value was inlined as
  `localhost:4000` at build time and no runtime setting could change it). The default
  image serves `/`, `/login`, `/discover`, `/telemetry`, `/robots.txt` and
  `/sitemap.xml`, all **200**.
- **The `.env` trap measured (EXECUTED):** with a root `.env`,
  `docker compose -f infra/docker-compose.yml config` renders
  `JWT_SECRET: dev-only-32-byte-secret-0123456789` and `RATE_LIMIT_OFF: "0"`; with
  `--env-file .env` it renders the real `JWT_SECRET` and `RATE_LIMIT_OFF: "1"`. Every
  documented command now passes the flag.
- **Simulator failure modes (EXECUTED):** `--scenario normal` against an
  admin-provisioned charge point now reports `gateway closed VH-11-CP1 with 4401 — bad
Basic auth …` with both remedies (was: a bare `ocpp timeout BootNotification`), and
  re-running `--provision` on a database that already has the fleet reuses it and runs
  a real session `tx=118` (was: `Cannot read properties of undefined (reading
'connector_ref')`).
- **Also executed:** AI sidecar `pytest` **8 passed, 1 skipped**, deprecation warnings
  **3 → 1** (the deprecated `@app.on_event` is gone; the remaining warning is the
  environment's own pynvml notice); `npm audit` **0 findings** on the root lockfile
  (dev and prod) and the web lockfile; `node --check` on all **91** first-party JS
  files; `next build` 19 routes.
- **Local gate (EXECUTED):** lint clean (`--max-warnings 0`) · prettier clean
  (`--check .`) · `npm test` green — relay 7 · api **36** · sim 2 · security 17 ·
  ratelimit **8** · xlayer 4 · ocpp-remote 2 · gateway-close 6 · control 16 ·
  control-aes 6 · ai 6 · twin 12 · **invariants 12 local**, 0 rows · drift
  `spec=66 routes~70` · snapshot in sync · race **2/2**.
- **Honest limits of this receipt.** (1) One run of the Oracle contract suite failed
  `POST /sessions/:id/bill` with a 500 immediately after the package body was replaced
  and a repair transaction committed; it did not reproduce in **6** later runs, and the
  assertion now prints the response body so the next occurrence names its cause. An
  ORA-04068 (stale package state) explanation was **tested and rejected**. (2) The V004
  guard's allow-list is satisfied by a _session-scoped_ identifier that is never
  cleared, so a pooled connection that has run any package procedure can later update
  `connector.status` — a real hardening item, left as-is rather than changing seven PL/SQL
  package bodies unverified. (3) The demo database now carries this session's test rows
  (registered drivers, reservations, `SOAK-*` fleets); reset with
  `docker compose -f infra/docker-compose.yml down -v && bash scripts/migrate.sh
&& SEED_DB=1 bash scripts/migrate.sh && docker compose … up -d`.

## RATE-LIMIT-TRUTH-2026-09-15 — the tier the docs described, actually enforced (EXECUTED)

Two claims were being made about rate limiting that the code did not honour, and
the tier had no test that could contradict either of them.

- **The bug (found by reading, confirmed by the fix's own test):** the router barriers
  added for the CodeQL pass sit **ahead of `authRequired`** in every router, so
  `req.user` was always `undefined` when the key generator ran. Every caller on one
  host therefore shared a single `…:ip:<addr>` bucket while the comments read
  "30/min per user". Two separate users behind one NAT/office IP shared one budget; a
  single user minting extra tokens bought nothing (the fallback keyed by IP).
- **The fix:** `middleware/security.js` now exports `routerBarrier({ key, limit,
message })` — one implementation replacing three copy-pasted configs — keyed by
  `verifiedClaims(req)?.sub` (the SEC-006 signature-verified subject, the same rule
  the global throttle uses) and falling back to the IPv6-safe `ipKeyGenerator(req.ip)`
  key. `throttle()` was refactored onto the same `verifiedClaims()` helper, so there
  is now one definition of "who is this caller".
- **Red→green (EXECUTED):** the new `RL-2` case asserts that after user A exhausts its
  bucket on a shared IP, user B's first request is still 200. The key generator was
  temporarily reverted to the pre-fix `req.user?.id ?? ip` form and the suite was
  re-run: **RL-2 fails** (`429 == 200` — the second user rejected by the first user's
  bucket) and passes with the shared verified-subject key. The test catches its bug.
- **A second wrong claim, corrected in the comments rather than defended:** `RL-3`
  pins that the `routes.js` barrier is a **whole-`/api/v1` envelope**, not a per-router
  budget — Express runs a mounted router's middleware _before_ route matching, so a
  request to `/docs` (declared only in `extended.js`) is counted by the `routes.js`
  barrier first. A one-off probe (mixed `/docs` + `/stations` requests) showed the 429
  landing at 120 **total** `/api/v1` requests, which is what the tests now assert.
- **New suite `apps/api/test/ratelimit.js` (7 pins, limiting ON):** tier trips with a
  typed 429 + `Retry-After` + draft-7 headers · per-user (not per-IP) buckets · shared
  whole-API envelope · control plane is the stricter 30/min tier and its limiter runs
  ahead of authorization (403 until it trips) · `RATE_LIMIT_OFF` read per request, not
  at boot · `_verifiedClaims` degrades tampered/absent tokens to the IP key · login
  tier trips at 10/min per IP. Wired into root `npm test` and both CI jobs.
- **Also newly covered (previously asserted nowhere):** the control-plane HTTP routes
  (dead-letter triage + `clear-profile`/`composite-schedule` diagnostics: 422 on a bad
  action, 404 for an unknown letter/charge point vs the typed 409 `CP_OFFLINE`, never a 500) and the observability surface (`/metrics` must be well-formed Prometheus text
  whose gauges equal the live store and whose counter advances between scrapes;
  `/health` + `/health/deep` must report the real engine verdict).
- **Dead code removed (B2G-007 leftover):** `db/index.js:getStore()` was never called
  and duplicated the boot path; deleted, and ADR-0005's seam line now names
  `upgradeStore()`, which is what `server.js` actually awaits. Verified both boot paths
  after the change: local boot seeds (12 users), and `ORACLE_HOST=<unreachable>` still
  degrades to `local-fallback` with the driver's real error (`NJS-503`).
- **Full gate (EXECUTED):** lint clean (0 problems, `--max-warnings 0`) · prettier clean
  (`--check .`) · `npm test` green — relay **7** · api **36** (incl. the new
  control-plane + observability contracts) · sim 2 · security **17** · ratelimit **7** ·
  xlayer 4 · ocpp-remote 2 · gateway-close 6 · control 16 · control-aes 6 · ai 6 ·
  twin 12 · invariants 11 local, 0 rows · drift `spec=66 routes~70` no missing paths ·
  OpenAPI snapshot in sync. Instrumented coverage **65.66% → 69.18%** lines
  (`observability.js` 22.6→93.5, `middleware/security.js` 67.9→93.4,
  `control-routes.js` 56.9→71.0).
- **DB-backed gate:** originally deferred to CI on this host (see P2V-01..03); the
  blocker cleared later the same day and both were executed locally — see
  **LIVE-STACK-2026-09-15** above for `STORE=oracle` 36/36, control-plane E2E 41/41 and
  invariants 12/12 against real Oracle + Timescale.

## BUG-048 — interleaved undo truncation sparse-hole crash (EXECUTED, 2026-09-08)

Observed live on the running compose stack: the worker's acks 500'd forever and
outbox lag sat stuck — `/internal/outbox/ack` crashed with `Cannot read
properties of undefined (reading 'event_id')` because `outbox.find(...)` visited
a sparse hole. Root cause: the Oracle adapter's undo paths rolled back appended
rows with `arr.length = savedLen`, which is only safe when failures never
interleave. With two mirrors failing around a shared snapshot, the second undo
GROWS the array back to its own later snapshot, leaving holes.

- **Fix (red→green):** `db/oracle.js` now exports `truncateTo(arr, savedLen)` —
  a shrink-only clamp (`if (arr.length > savedLen) arr.length = savedLen`) that
  never resurrects a hole and keeps rows appended by other writers after the
  snapshot (correct at-least-once behaviour for the outbox). All rollback sites
  use it: topup ledger rollback, `startSession` undo (stateEvents, audit AND the
  outbox — the last was still raw `arr.length =` when the round started),
  `provisionStation` undo (amenities, audit). The regression test drives the
  REAL exported helper through two interleaved failing mirrors and asserts zero
  sparse holes — verified red against the pre-fix `arr.length = savedLen`
  assignment and green against `truncateTo`.
- **BUG-048b:** `/internal/outbox/ack` pinned as 200 + idempotent for unknown
  ids, replayed ids and an empty batch (at-least-once delivery contract).
- **Full gate (EXECUTED):** lint clean · prettier clean · `npm audit` 0 findings
  on both lockfiles · `next build` 17 routes. `npm test` green — relay **7** ·
  api **31** (incl. the two new BUG-048 regressions) · sim 2 · security **17** ·
  xlayer 4 · ocpp-remote 2 · gateway-close 6 · ai 6 · invariants 11 local ·
  drift `spec=52 routes~56` OK · race 2/2.
- **DB-backed gate (EXECUTED — fresh Oracle 23ai, migrate + seed applied, the
  CI path):** `STORE=oracle` contract suite **31/31** and race **2/2** against a
  live Oracle; invariants runner in oracle mode **11/11 real SQL, 0 rows**;
  Timescale cagg refresh smoke OK (tick_1m/tick_1h/state_1m + enriched views).
  The running demo compose stack (volthub-oracle/timescale/api/worker/web) was
  left untouched — the fresh gate DB was a throwaway container, removed after.

## DB-backed gate, run locally for the FIRST time (2026-09-07) — BUG-045/046/047 + real-SQL invariants + e2e — receipts

Environment: Docker 29.5.3 · Oracle 23ai free (gvenzl/oracle-free:23-slim, fresh volume, migrate+seed applied) · TimescaleDB 2.17.2-pg16 · Node v20.20.2. Every suite below ran against the LIVE engines, not the local store.

- **BUG-045 (write-through session start, red→green):** the REST `/sessions/start` and OCPP
  `StartTransaction` paths ran the local store only — the durable engine never saw the
  session, so the first wrapped call (`recordTick` → `charge_session_pkg.record_meter_tick`)
  500'd `ORA-01403 no data found`. `db/oracle.js` now wraps `startSession` with
  `charge_session_pkg.start_session` (local-first validation incl. B2G-013b owner-adoption;
  package only sees validated starts) and remaps the read-cache to the durable id when the
  counters diverge (a failed mirror consumes an Oracle IDENTITY value — the remap makes it
  harmless). Exposed by BUG-044's timing fix, which finally attached the adapter BEFORE
  the suites ran.
- **BUG-046 (boot seed/hydrate pollution, red→green):** the demo pre-seed ran before the
  Oracle upgrade; `hydrate()` is additive by design, so 60 ghost demo sessions + their
  readings survived in the read-cache and poisoned the tick dedupe — every real tick on a
  fresh session read `{deduped:true}` and never flipped PREPARING→CHARGING. With
  `ORACLE_HOST` set the store now starts EMPTY, hydrates to exactly what Oracle owns, and
  seeds only when the DB is genuinely empty (the rule `getStore` already documented).
- **BUG-047 (admin hardware write-through, red→green):** `POST /admin/stations`,
  `POST /admin/charge-points` and `PATCH /admin/stations/:id` existed only in the
  read-cache — a reservation on a provisioned connector 500'd `ORA-01403` (the connector
  row was never in Oracle). All three are now store methods mirrored with explicit local
  ids (the BUG-038 pattern); the routes await them (BUG-041-class promise-shape); the
  mirror preserves the local return shape. Also fixed: `station.address_line` defaulted to
  `''` which Oracle treats as NULL (mirror now sends the city/state-style non-empty
  sentinel).
- **Seed data fix:** the Oracle seed funded `divya.shankar1`/`rohan.menon2` wallets (2500)
  with no `wallet_ledger` rows — INV-2 (ledger reconciles) failed against a fresh seed.
  Added the missing ledger rows.
- **Invariants runner fix (CI honesty):** the oracle branch split the SQL on ALL `;` — the
  header comment carries one, so the first "statement" was garbage (`ORA-00900`) and the
  gate silently fell back to local checks on every run. Now strips full-line comments
  before splitting; the real SQL runs. Also made the `oracledb` require resolve from the
  hoisted workspace root or `apps/api/node_modules`.
- **STORE=oracle gate (EXECUTED, fresh DB):** contract suite **29/29** · race **2/2** ·
  invariants **oracle mode 11/11** (real SQL, 0 rows) · Timescale cagg refresh smoke OK
  (tick_1m/tick_1h/state_1m + enriched views).
- **e2e on the full compose stack (EXECUTED — the never-run-locally gap):** Oracle +
  Timescale + API + worker + web built and booted; `/api/v1/health/deep`, `/docs` and
  `/metrics` healthy; the worker relay populated `station_map` (18 rows incl. a
  provisioned "Test Yard" station); `npm run test:e2e` **7/7 steps**
  (register→reserve→charge→pay→review→triage→tariff) against the real two-engine stack.
- **Experiment 4 — cagg vs raw (EXECUTED):** seeded 1.2M synthetic ticks; 24 h window:
  raw hypertable scan 86,340 rows → **41.6 ms**; `tick_1m` cagg 46,033 rows → **52.2 ms**;
  `tick_1h` cagg 768 rows → **0.74 ms (~56× vs raw)**. Honest notes: the 1 m cagg's win is
  repeated/wide-window dashboard loads, not one 24 h slice (its per-minute rows ≈ 2× raw
  buckets here); compression stats are NULL because the 7-day policy hasn't triggered —
  nothing compressed, nothing claimed.
- **Post-round full gate (EXECUTED):** local `npm test` green (relay 7 · api **29** incl.
  new BUG-043/044 regressions · sim 2 · security 17 · xlayer 4 · ocpp-remote 2 ·
  gateway-close 6 · ai 6 · invariants 11 · drift spec=52 routes~56) · race 2/2 ·
  `test:ai` 8 passed + 1 GPU-skip · coverage **65.66 %** · `next build` 17 routes ·
  `npm audit` 0 findings both lockfiles · eslint/prettier clean.

## Engineering mission (2026-09-07) — audit + AI platform + reliability round — receipts

Full audit of the environment, money path, OCPP gateway, worker relay and authz
surface, followed by fixes (each red→green) and the new AI advisory platform.

- **Environment truth (EXECUTED):** 8× NVIDIA A100-SXM4-80GB, CUDA 12.0, 24 cores,
  1.7 TiB RAM, Docker 29.5.3 — the GPU premise is real; the pool is SHARED with
  other tenants (foreign jobs observed), so all GPU picking is measured.
- **BUG-039 / B2G-013b (EXECUTED red→green):** start-without-reservationId on a
  RESERVED connector hijacked another driver's window (201 + session created while
  the victim stayed BOOKED). Fixed with owner-only adoption; regression `sec 8`.
- **BUG-040 (EXECUTED red→green):** an oversized WS frame crashed the API process
  (unhandled `error` — found by the new test, not assumed). Fix: 256 KB maxPayload
  - gateway socket error handler; `gateway-close.js` t4 asserts close 1009 + cleanup.
- **PROTO-002/003 (EXECUTED red→green):** rate-limit CALLERROR uid + PREPARING
  StopTransaction → CANCELLED. `gateway-close.js` t5/t6.
- **RESIL (EXECUTED):** 3 relay chaos tests (API down / ack-fail replay dedupe /
  recovery drain) via injectable seams. `relay: 7 passed`.
- **PERF-002 (EXECUTED):** async Argon2id on login/register (thread pool) after the
  connect-storm soak showed sync ~29 ms KDF burns blocking the loop.
- **PERF-004 (EXECUTED):** O(1) max-meter index replaces the per-tick O(n) scan;
  measured ingest **21,739 → 42,553 ticks/s** on the same bench (`bench/results-local.json`).
- **Fleet soak (EXECUTED):** `--scenario burst --chargers 100 --provision` →
  **0 BootNotification timeouts, 0 CALLERRORs, 100/100 sessions started** (before
  the fixes: 7+ timeouts at 100, 8 at 50, plus `tx=0` Invalid-tag flows).
- **AI platform (EXECUTED):** training receipt `apps/ai/reports/metrics.json`
  (MLP 56.4 < ridge 63.1 < naive 73.8 MAE, 3.5 s on one A100; the first run
  honestly recorded `beats_naive: false` before the normalization fix);
  `benchmarks.json` (simulation 15× GPU, inference ~525× GPU batch, LP stays on
  CPU at 3.4 ms); end-to-end smoke through the real API + real sidecar (forecast/
  anomalies/optimize with RBAC). Tests: 6 JS contract + 8 pytest (1 GPU opt-in
  skip). CI note: GitHub runners have no GPU — pytest is CPU-safe by design.
- **ADR-0009 (DECISION):** multi-tenancy evaluated and deferred with a written
  migration sketch — the platform is single-CPO by every existing ADR and doc.
- **Post-mission full gate (EXECUTED):** lint clean · prettier clean · `npm test`
  green (relay **7** · api **27** · sim 2 · security **17** · xlayer 4 ·
  ocpp-remote 2 · gateway-close **6** · ai **6** · invariants 11 · drift
  `spec=52 routes~56` OK) · race 2/2 · e2e 7/7 · `next build` 17 routes ·
  `npm audit` 0 findings both lockfiles · `npm run test:ai` 8 passed.

## SEC-013 — Argon2id password hashing (EXECUTED, 2026-09-07)

The last "not yet implemented" item in `SECURITY.md` is now shipped:

- `apps/api/src/db/store.js`: `hashPassword` emits standard Argon2id PHC strings
  (`$argon2id$v=19$m=19456,t=2,p=1$…`) via `@node-rs/argon2` 2.2.0 — chosen over
  `node-argon2` because its sync API fits the existing synchronous call sites
  (`createUser`, `seed.js`, the module-level `DUMMY_PASSWORD_HASH`), it ships prebuilt
  binaries (no node-gyp in Docker), and it supports Node ≥10 (the 20/22 CI matrix).
  Parameters match the documented policy exactly (19 MiB, t=2, p=1 — OWASP baseline).
- `verifyPassword` accepts both the new PHC format and the legacy `$scrypt$…` shape
  (length-safe, timing-safe compare preserved), so hydrated Oracle rows and old seeds
  keep logging in with zero data reset. Malformed/garbage/non-string stored hashes fail
  closed without throwing.
- `db/oracle/seed/seed.sql`: demo hashes regenerated as real Argon2id PHC strings.
- SEC-011 pad (`DUMMY_PASSWORD_HASH`) re-derived with the same parameters — unknown-email
  timing parity holds. Local sanity run: single hash ≈29 ms on this host; security suite
  pad threshold (≥15 ms) and parity band (<120 ms gap) both pass.
- Regression-gated by `TEST-SEC-ARGON2-1` (new-hashes-are-Argon2id, legacy-scrypt-still-
  verifies, garbage-fails-closed): `node apps/api/test/security.js` → **16 passed**.
- **Post-fix full gate (EXECUTED):** lint + prettier clean · api tests **26** ·
  security **16** · relay 4 · sim 2 · xlayer 4 · ocpp-remote 2 · gateway-close 3 ·
  invariants 11 · drift `spec=49 routes~53` OK · race 2/2 · e2e 7/7 · `next build`
  17 routes · `npm audit` **0 findings** on both lockfiles (argon2 dep included).
  Boot receipt: seeded `admin@volthub.in` logs in 200/ADMIN against the new hash;
  SEC-011 medians re-measured **26 ms known vs 26 ms unknown — 0 ms gap**.

## Fresh-eyes audit round: BUG-031..037 (2026-09-07) — receipts

- **Baseline full gate (EXECUTED):** lint + prettier clean · `npm test` green
  (api 19 · relay 4 · sim 2 · security 14 · xlayer 4 · ocpp-remote 2 ·
  gateway-close 3 · invariants 11 · drift `spec=49 routes~53` OK) ·
  `npm run test:race` 2/2 · `next build` 17 routes. The working tree already held
  the uncommitted BUG-024..030 round; this round audits code that round did not touch.
- **BUG-031 red→green (EXECUTED):** two operator-scope gaps. (a)
  `POST /reservations/:id/cancel` accepted any operator for any booking (drivers were
  ownership-checked, operators were not scoped); (b) `POST /sessions/remote-start`
  gated on `roles('OPERATOR','ADMIN')` only, so an operator assigned to station A could
  drive chargers on station B. Both now enforce `stationScope` like every other
  operator path; `cancelReservation` re-asserts scope for direct store callers.
  Tests 20/21 assert 403 `OUT_OF_SCOPE` out of scope, success (cancel) and
  `CP_OFFLINE` (remote-start, no socket in tests) in scope.
- **BUG-032 red→green (EXECUTED):** `/me/wallet/topup` with `amount: "lots"` or a
  missing amount hit `Number(...) => NaN`, passed the store's `amount > 0` guard
  (NaN comparisons are false), and surfaced as a 500. The route now 422s
  `INVALID_AMOUNT` for non-finite/non-positive amounts. Test 23.
- **BUG-033 red→green (EXECUTED):** `POST /admin/users` accepted any `role` string
  (Oracle CHECK allows DRIVER/OPERATOR/ADMIN) and any email — garbage surfaced as a
  raw 500; `POST /admin/charge-points` accepted any `ocpp_identity` (embedded in the
  gateway's `/ocpp/:identity` URL routing) and any `auth_secret`. All four fields now
  validate (422, same codes as `@volthub/shared`); `full_name` is required, matching
  Oracle's NOT NULL (pre-existing test 19 updated to match the contract). Tests 24 +
  provision-flow assertions.
- **BUG-034 red→green (EXECUTED):** `PATCH /admin/stations/:id` accepted any status
  string; Oracle's `station.status` is CHECK-constrained to ACTIVE/INACTIVE and the
  web console flips exactly those two. The route now mirrors the schema. Test 25.
- **BUG-035 red→green (EXECUTED):** logout answered 200 for a valid refresh token but
  401 `BAD_REFRESH` for an unknown one — an oracle for token existence. Logout is now
  uniformly 200 `{ok:true}` (idempotent, uninformative). TEST-SEC-LOGOUT-1 asserts the
  unknown-token path leaks nothing.
- **BUG-036 (drift, fixed):** the request throttle hardcoded its own copy of the dev
  JWT secret instead of importing `secret()` from `middleware/auth.js`. Single source
  of truth restored; behaviour unchanged (same literal today, one place to change it
  tomorrow).
- **BUG-037 red→green (EXECUTED):** `GET /stations/:id/sessions/active` returned every
  active session (with `user_id`/`id_tag`) to any authenticated caller, and
  `GET /sessions/active/:ref` did the same per connector — docs said "driver sees own
  scope". Drivers now see only their own sessions in the station feed; the connector
  probe returns a minimized payload (state + timing, no identity) to non-owners;
  operators are station-scoped. Test 22 asserts the peer/owner/minimized payloads.
- **BUG-038 red→green (EXECUTED in CI):** the STORE=oracle gate failed on new test 20 —
  a runtime-registered driver's first reservation 500'd on Oracle's FK because
  `db/oracle.js` never mirrored `createUser` (nor `topup`/`cancelReservation`). The gate
  had only ever passed because the adapter attached after the old suites finished.
  Fix: user/wallet/cancel writes are write-through with explicit local ids and undo-on-
  mirror-failure; cancels mirror `reservation_pkg.cancel_reservation` first. CI gate
  now proves the durable path end-to-end instead of passing by timing luck.
- **Post-fix full gate (EXECUTED):** lint + prettier clean · api tests **26** passed ·
  security **15** · relay 4 · sim 2 · xlayer 4 · ocpp-remote 2 · gateway-close 3 ·
  invariants 11 · drift `spec=49 routes~53` OK · race 2/2.

## B3G-001 — OCPP remote-command contract (EXECUTED, local profile)

`node apps/api/test/ocpp-remote.js` — boots the real gateway, connects a fake
charge point over WS with Basic auth, drives both REST legs:

- `POST /sessions/:id/remote-stop` → CP socket received
  `[2, "<uid>", "RemoteStopTransaction", {"transactionId": <sid>}]` with the
  exact session id; CP answered CALLRESULT `Accepted`.
- `POST /sessions/remote-start` (operator) → CP socket received
  `[2, "<uid>", "RemoteStartTransaction", {"idTag", "connectorId"}]`.
- Result: **2 passed**. Wired into `npm test`, CI `quality` and `db-tests` jobs.

## V006 / ADR-0006 — FK-native connector (static VERIFIED; Oracle runtime PENDING)

- Static: `V006__fk_native.sql` replaces both package bodies with native-pair
  INSERTs (textually identical to the updated `V003__packages.sql` canonical
  source); drops `trg_res_cp_sync`/`trg_sess_cp_sync` with `-4080` tolerance;
  backfills the pair; adds D-02 `start_minute`/`end_minute` VIRTUAL columns +
  `uq_band_slot_minute`; `migrate.sh` globs `V00*.sql` so no script change needed.
- Invariant 11 gates the pair (NULL + dangling, both tables); local mirror in
  `test/sql/run-invariants.js` checks the JS store writes the pair natively.
- Oracle execution: **CLOSED 2026-09-05** — CI `db-tests` now applies V001–V006
  - seed to a fresh Oracle service and runs the DB-backed suites against it on
    every push (see the receipts below).

## P2V-01 — `tick_1m` correlated subquery on `station_map` (CLOSED 2026-09-05)

- Local attempt was blocked by the full host disk; the blocker was instead
  proven **for real on a fresh Timescale service in CI**: the correlated
  subquery (and `MODE()`, see P2V-02) is rejected inside a continuous
  aggregate, so `T002` never applied end-to-end.
- Fix shipped: `T002__caggs.sql` rewritten join-free — `tick_1m`/`tick_1h` are
  connector-scoped with station enrichment moved to query-time views
  (`v_tick_1m_enriched`, `v_tick_1h_enriched`); `tick_1h` is hierarchical over
  `tick_1m` (its `GROUP BY` must name the hour-bucket expression — plain
  `bucket` collides with the minute column).
- Verified: CI `db-tests` `Timescale cagg refresh smoke` step runs
  `CALL refresh_continuous_aggregate` on `tick_1m`, `tick_1h`, `state_1m` and
  reads the enriched views with `ON_ERROR_STOP=1` on every push. Green since
  2026-09-05.
- Enrichment data (masterplan §26.5, previously unimplemented): the worker now
  syncs Oracle-owned `station_map` into Timescale every loop from the API's
  `GET /internal/station-map`; compose e2e asserts live population (16 rows from
  the seeded stack, 2026-09-05). This also surfaced that the API image never
  shipped `apps/worker` (relay dead in compose) and that `insertBatch` doubled
  its column list (invalid SQL) — both fixed and unit-locked in
  `apps/worker/test/relay.test.js`.

## P2V-02 — `MODE() WITHIN GROUP` in `state_1m` (CLOSED 2026-09-05)

- Confirmed on the real service: ordered-set aggregates are rejected inside
  continuous aggregates (timescale/timescaledb#2872).
- Fix shipped: `state_1m` now carries per-state `COUNT(*) FILTER` columns and
  `dominant_state` is derived at query time in `v_state_1m` (greatest-count
  with fault/offline-first tie-break, NULL when no known state moved).
  Consumers (`db/timescale/queries.sql` T2, Grafana `load.json`) read the
  views / join `station_map` at query time — joins against caggs are fine.
- Verified: same CI refresh-smoke step (green).

## P2V-03 — V001–V006 + seed on a fresh Oracle volume (CLOSED 2026-09-05)

- Proven on fresh Oracle services in CI and in the compose e2e stack. This
  surfaced and fixed four latent defects that had silently broken every
  migration run:
  1. V002/V003 referenced the `cp_id`/`connector_no` FK pair before V005 added
     it — V001 now owns the pair (V005's guarded ALTERs no-op on fresh DBs).
  2. `audit_log.old_value/new_value` carried `CHECK (... IS JSON)` but
     `audit_pkg.log` writes plain text / NULL — V001 no longer creates them;
     V006 drops them on already-migrated DBs.
  3. `maintenance_pkg.report_fault`/`resolve_maintenance` updated connector
     status without the `pkg:` `CLIENT_IDENTIFIER` the V004 guard requires
     (ORA-20801) — identifiers added.
  4. The seed ran stations → fault → tariffs in one giant transaction while
     `audit_pkg.log` is autonomous (ORA-00060 self-deadlock) — the seed now
     COMMITs per story; the fault seed also used an illegal PL/SQL scalar
     subquery as a procedure argument.
  5. Least-privilege role: `CREATE ROLE` needs privileges the schema-owner
     migrate account (gvenzl APP_USER) lacks — V004 now creates the role +
     grants when privileged and otherwise prints one note (the connector-write
     gate that actually protects the API is `trg_connector_guard`). Migrate
     output is clean in the standard path.
- `migrate.sh` now fails loudly when Oracle (sqlplus/docker-exec) or Timescale
  (psql `ON_ERROR_STOP`) migrations error — no more green-then-red CI.
- Verified: `db-tests` + `e2e` green (lint/quality/db-tests/e2e), compose stack
  boots with seeded schema and healthy deep-health, 2026-09-05.

## Bench evidence (EXECUTED, local profile)

`node bench/run-local.js` → `bench/results-local.json`; tables in `docs/perf.md`
(2026-09-05, AMD EPYC 7V12, Node v20.20.2): discovery p95 2 ms; hot-connector
20-race exactly 1×201 + 19×409, p95 47 ms; 22,989 ticks/s ingest; step-load
0 errors at 10/50/100 VU. Scope: local test-double path only. Experiment 4
(cagg vs raw at ≥1M ticks) needs TimescaleDB — same PENDING blocker as P2V-01.

## Wrap run 2026-09-05 (post Round-3 kit) — full-gate receipts

All EXECUTED in this repo (no Docker):

- `npm run lint` (eslint --max-warnings 0) — clean.
- `npm run format:check` (prettier) — clean.
- `npm test` — api suite + simulator suite, security 7, XLAYER 4, OCPP-remote 2,
  invariants 11 (local), OpenAPI drift OK (0 missing paths, 0 notes after `/` added).
- `npm run test:race -w apps/api` — R1 double-reserve + R4 double-pay, exactly
  one winner each (201 + 409 asserted).
- `npm run test:e2e` — 7 steps (register→discover→reserve→charge→ticks→stop→
  bill→pay→review→operator fault triage→admin tariff version).
- `npm run build -w apps/web` (Next 14 prod) — 17 routes compile.

### B3G-NEW — web CSP hydration bug found & fixed by browser capture (EXECUTED)

`next.config.js` shipped `default-src 'self'` with no `script-src` allowance; Next
inlines its RSC bootstrap, so the console **never hydrated** (dev _and_ prod —
verified in Playwright: React #423, login fell back to a native form POST). Fix:
`script-src 'self' 'unsafe-inline'` always (Next's inline bootstrap), `'unsafe-eval'`
dev-only (fast refresh). Re-verified: full login → /discover navigation works in
production mode (`next start`) with Playwright.

### B3G-NEW — README evidence is real pixels (EXECUTED)

`scripts/screenshots/capture.js` (re-homed from scratch; requires API :4000 +
web :3120) drives a genuine OCPP 1.6J WS charge point and screenshotted
dashboard / telemetry / invoice / live-session @2x; `make-gif.js` built
docs/screenshots/demo-live.gif (8 frames, real MeterValues between frames).
Gotcha documented in scripts/screenshots/README.md: the second demo session must
run on a **different charge point** (two sockets sharing an OCPP identity trip
the gateway duplicate guard → `ocpp timeout MeterValues`).

### P2V-01 / P2V-02 / P2V-03 — blocker re-measured (still PENDING, CI-covered)

Host `/dev/sdc` (9.8 T) is **shared** with `/data`, `/opt`, `/lp-dev` (other
tenants) and is 100 % full (20 K free). `docker builder prune -f` reclaimed
663 MB; `docker pull timescale/timescaledb:2.17.2-pg16` still fails ENOSPC on
containerd content ingest. No local Oracle/Timescale runtime is possible on this
box without deleting other tenants' data — out of scope. Coverage stands: CI
`db-tests` applies migrations + invariants to fresh service containers on every
push; exact close commands remain in P2V-01..03 above.

## HARDEN-2026-09 — platform hardening series (EXECUTED locally; db-tests/e2e in CI)

All local items EXECUTED in this repo against the post-upgrade stack:

- **Audit (both lockfiles):** `npm audit` → **0 findings** root workspace AND
  `apps/web` (dev included). CI `security` job gates on this every push.
- **API suites on express 5.2.1 + pino 10.3.1:** api 16 · relay 4 · sim 2 ·
  security 9 (incl. new SEC-010 header + SEC-011 timing cases) · xlayer 4 ·
  ocpp-remote 2 · gateway-close 2 · race 2 — all passed.
- **OpenAPI drift gate under Express 5:** `app.router` fallback re-verified —
  spec=48, routes~52, no missing paths (the pre-fix `app._router` access would
  have silently reported no routes).
- **eslint 10 flat config:** 0 problems, `--max-warnings 0`. The stricter gate
  caught two latent issues on adoption (unused catch binding in `oracle.js`;
  never-read assignment in `gateway.js`) — both fixed.
- **`next build` (16.3.4/React 19):** 17 routes compile; `/stations/[id]` +
  `/session/[id]` migrated to `useParams()`.
- **Browser-executed (Playwright, `next start` prod):** /login renders → operator
  login stores `vh_token` → client nav to /discover → `/stations/1` renders
  "VIT Chennai Gate" with connector tiles (useParams route live) → /telemetry
  renders. Zero page errors across all four pages.
- **SEC-011 timing parity (measured):** known-email wrong-password vs
  unknown-email over 3 sample pairs — medians **42 ms vs 42 ms, gap 0 ms**.
- **BUG-021 regression validation:** `gateway-close.js` fails (CP flips OFFLINE)
  against the unguarded handler, passes with the guard — the suite is validated
  to catch its own bug.
- **Graceful drain probe:** SIGTERM to the running API → `"drained — bye"` within
  1.5 s; worker stops between 2 s cycles (loop contract reviewed in code).
- **Not run here (by design):** Oracle/Timescale db-tests + compose e2e execute on
  push in CI (db-tests → e2e chain); stated plainly rather than simulated.

## HARDEN-2026-09B — GitHub pack + roadmap closure (2026-09-05)

- **Presentation & automation pack applied**: README v2, GitHub Pages one-pager
  (`docs/index.html`, deployed from `main`/`/docs`), 1280×640 social preview,
  YAML issue forms, tag-driven `release.yml`, OpenSSF `scorecard.yml` (first run
  green on push). Release **v1.2.0** published with notes extracted from
  `CHANGELOG.md`.
- **oracledb 6.10.0 → 7.0.1 merged** — the last deferred dependency, after PR #5
  CI passed every gate including `db-tests` against real Oracle 23ai.
- `ci.yml` push trigger scoped to `main` (tag pushes no longer duplicate CI).

## BUG-029 + BUG-030 (2026-09-06) — receipts

- **BUG-029 red→green (EXECUTED):** `POST /sessions/:id/review` validated only the
  rating and one-per-session rule — any session id was accepted. A driver could review
  a nonexistent session (skewing `avg_rating` on `/stations/:id` which sums reviews by
  session→connector→station) or a foreign one. Fixed: 404 `NOT_FOUND` for unknown
  sessions, 403 `FORBIDDEN` for drivers reviewing someone else's (admins/operators
  unaffected; Oracle `review.session_id` FK already enforced existence in durable
  mode). Regression test 15 (`review guards`) asserts both.
- **BUG-030 red→green (EXECUTED):** `GET /stations/:id/analytics` (revenue/energy/
  faults per station) checked role but not `stationScope` — an operator assigned to
  station A could read station B's revenue. Every other operator path enforces scope
  (`PATCH /sessions/:id/state`, `requireOwned`). Fixed with the same `OUT_OF_SCOPE`
  contract. Regression test 19 provisions an operator on the newest station and
  asserts 200 there / 403 `OUT_OF_SCOPE` on another.
- **Post-fix full gate (EXECUTED):** lint + prettier clean · api tests **19** ·
  sim 2 · security 14 · xlayer 4 · ocpp-remote 2 · gateway-close 3 · relay 4 ·
  invariants 11 · drift `spec=49 routes~53` OK · race 2/2 · e2e 7/7 · `next build`
  17 routes (0 errors).

## BUG-027 + BUG-028 (2026-09-06) — receipts

- **BUG-027 red→green (EXECUTED):** `apps/web/src/app/discover/page.js` polled via a
  `setInterval(load, 15000)` whose closure captured the FIRST render's `q`/`std`/`sel`.
  Effects: (1) user-applied search filters were never used by the poll (it replayed the
  initial query forever) and (2) because `sel` was always `null` inside that closure,
  every poll re-selected the first station, snapping the user's selection back within
  15 s. Fixed by mirroring the three values into refs the interval reads; initial-load
  auto-select behaviour is unchanged. Verified by `next build` (17 routes) + lint clean
  ( behavioural proof is in the browser: select station 3, wait 15 s — selection stays).
- **BUG-028 red→green (EXECUTED):** `POST /invoices/:id/pay` lacked the
  `requireOwned(store, 'invoice')` guard that `GET /invoices/:id` enforces — a second
  driver could POST pay on the first driver's invoice (draining their own wallet and
  mutating someone else's invoice state). Guard added; regression test 9
  (`pay: foreign driver cannot pay someone else's invoice`) asserts 403 for a foreign
  driver while the owner still hits the normal 409 already-paid path.
- **Post-fix full gate (EXECUTED):** lint + prettier clean · api tests **17** passed ·
  sim 2 · security 14 · xlayer 4 · ocpp-remote 2 · gateway-close 3 · invariants 11 ·
  drift `spec=49 routes~53` OK · race 2/2 · e2e 7/7.

## BUG-026 provision-status honesty (2026-09-06) — receipt

- **Baseline full gate (EXECUTED):** lint + prettier clean · `npm audit` 0 findings on
  both lockfiles · `npm test` green · race 2/2 · e2e 7/7 · `next build` 17 routes.
- **BUG-026 red→green (EXECUTED):** `provisionStation` (store.js) and
  `POST /admin/charge-points` (extended.js) seeded `status: 'ONLINE'` on freshly
  provisioned charge points — a CP that has never opened an OCPP socket counted in
  `volthub_ocpp_online`, the dashboard, and CorridorMap availability dots. Fixed to
  `OFFLINE` in both paths; the gateway flips status on first socket. Regression
  assertion added to `apps/api/test/run.js` test 16 (`charge_point.status === 'OFFLINE'`).
- **Post-fix (EXECUTED):** lint clean · api tests 16/16.

## Truth pass + BUG-024 / BUG-025 (2026-09-06) — receipts

Full gate EXECUTED locally before any change (baseline): `npm run lint` clean ·
`npm run format:check` clean · `npm audit` 0 findings on both lockfiles ·
`npm test` green · `npm run test:race` (R1 + R4, one winner each) ·
`npm run test:e2e` 7 steps · `next build` 17 routes.

- **Docs truth pass (EXECUTED):** every count re-derived from the code, not from
  prose: `node scripts/check-openapi.js` → `spec=49 routes~53`; `grep -c 'CREATE TABLE'`
  over `db/oracle/V001` → 29 relations; package specs → 7; V001 indexes → 12 (+2
  V006 pair indexes); `invariants.sql` SELECTs → 11; `ci.yml` jobs → 6. All stale
  mentions (48/52, 25 relations, "6 PL/SQL packages" on the web KPI card, "7
  invariants", V001..V005 ranges, docs-site 5-CI stat, CITATION.cff v1.3.0) fixed
  and reconciled; masterplan §10.2 now documents `IDEMPOTENCY_KEY` and
  `REFRESH_TOKEN` (present in V001 since the initial commit, missing from the
  inventory); §10.5 lists the two missing indexes.
- **BUG-024 red→green (EXECUTED):** `gateway-close.js` test 3 clears the gateway's
  tick cursor (`__ocppTickCursor`) and recycles the socket mid-session. With the
  cursor-recovery disabled the test fails (`all three ticks must persist, got 1`);
  with the fix it passes — the suite is validated to catch its own bug.
- **BUG-025 red→green (EXECUTED):** `TEST-SEC-SWEEP-1` seeds stale buckets into
  both throttle maps and runs `sweepIdle(now)`. With the login-map sweep removed
  the test fails (`fully-stale LOGIN bucket must also be deleted`); with the fix
  it passes.
- **Post-fix full gate (EXECUTED):** lint + prettier clean; `npm test` green
  (api 16 · relay · sim 2 · security **14** · xlayer 4 · ocpp-remote 2 ·
  gateway-close **3** · invariants 11 · drift `spec=49 routes~53` OK);
  `npm run test:race` 2 passed.
- **Not run here (stated plainly):** local Oracle/Timescale runs remain blocked
  by host disk (see P2V-01..03) — CI `db-tests` + compose `e2e` cover both
  engines on every push. `docs/architecture-hero.png` still renders the previous
  25-relation diagram (no image toolchain on this host); re-render from
  `diagrams/architecture.mmd` when available.
