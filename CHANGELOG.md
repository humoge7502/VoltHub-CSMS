# Changelog

All notable changes. Format: Keep a Changelog, Semantic Versioning.

## [Unreleased]

### 2027-01-01 — security audit remediation, enterprise layer, commercial/legal/investor packages

Working-tree changes on top of `5f83d0c` (not yet released; blueprint: `docs/EXECUTION_REGISTER.md`).

**Security (audit-2026-10-25 findings closed with regression tests)**

- **AUD-01 (Critical):** anonymous `GET /stations/:id` no longer returns `auth_secret`
  (the OCPP Basic-auth password) — the CP object is stripped before serialisation;
  `security.js` #21.
- **AUD-05 (High):** production boot fails (`exit 1`) when `ORACLE_HOST` is configured
  but unreachable instead of silently serving writes from the in-memory store;
  `security.js` #19.
- **AUD-07 (High):** a malformed percent-escape in the OCPP upgrade URI is contained —
  that socket closes (4404) instead of crashing the API (`gateway.js`; raw-socket test
  `gateway-close.js` #13).
- **AUD-09 (High):** `/sessions/start` rejects superseded / not-yet-effective tariff
  plans (`422 INACTIVE_PLAN`); `run.js` AUD-09 test.
- **AUD-10 (High):** no shared `Temp@1234` default — an omitted password mints a unique
  one-time temporary secret returned once to the creating admin; admin console shows it;
  `run.js` + updated operator logins.
- **AUD-13 (Medium):** invoice payment debits only the invoice owner; staff wallets can
  no longer settle a driver invoice (`403 PAYER_NOT_OWNER`); `run.js` AUD-13 test.
- **AUD-14 (Medium):** station scope fails closed when the station cannot be resolved
  (orphaned connector) across reservations, session state and the control plane;
  `run.js` AUD-14 test.
- **AUD-16 (Medium):** effective stop register = `max(meterStop, peak reading)` on both
  engines (local store + `V011`); `run.js` AUD-16 test.
- **AUD-22 (Low):** `GET /me/export` (data portability) and `DELETE /me` (erasure with
  password re-auth, anonymise in place, revoke refresh tokens + wallet links, retain
  financial rows under the surrogate id) + Oracle mirror; `security.js` #22,
  `oracle-adapter.js` #5.
- **AUD-24 (Low):** wallet challenge EIP-4361 origin is allow-listed (`WEB_ORIGIN`); an
  arbitrary `Origin` header can no longer choose the URI; `wallet.js` W11.
- **AUD-02 (Critical, mitigated):** DB ports are published to loopback only; Grafana
  admin password is env-driven and required by the prod overlay.
- **Dependency advisory:** `ws` 8.23.1 (via ethers) flagged by `npm audit`; override
  `ws ^8.23.4` in root + `apps/web` — both lockfiles audit clean again.

**Enterprise layer (`apps/api/src/enterprise/*`)**

- Organisations, sites, invitations, member roles and a 21-permission × 5-role RBAC
  matrix; tenant context from membership, cross-org reads return 404; API keys
  (sha256 at rest, prefix display, revocable, `X-API-Key` auth), service accounts,
  subscriptions, usage events, billing invoice records, webhooks (HMAC-SHA256 test +
  event log), integration registry, exports, ROI engine (single benefit stream, no
  double counting), product analytics (demo/test/production separated), Optimise
  what-if and manual override bounded by the site power cap — 11-check `enterprise.js`
  suite wired into `npm test`; Oracle `V013` + Timescale `T005` schemas added.
- New OpenAPI paths (104 total): organisations, sites, invitations, rbac, api-keys,
  service-accounts, subscriptions, usage, billing, webhooks, integrations, exports,
  roi, analytics/product, optimise/what-if|override, plus `/me` DELETE + `/me/export`.

**Documentation & commercial readiness**

- `docs/compliance/THREAT-MODEL.md` (controls + AUD remediation ledger + residual risk),
  `ASVS-API-SECURITY-MAPPING.md`, `REGULATORY-APPLICABILITY.md` (DPDP/CERT-In/GDPR/
  payments/OCPP — with "what we do not claim").
- `docs/legal/` — 8 counsel-review templates (founder/contractor IP assignment, NDA,
  contributor agreement, DPA, privacy policy, ToS, customer contract checklist).
- `docs/ip/` — IP register, generated SBOM (`scripts/sbom.js`, 356 components) and
  third-party licence inventory.
- `docs/company/` — `VoltHub-Financial-Model.xlsx` (editable, formula-driven, generated
  by `scripts/finance/build_model.py`), `FINANCIAL-MODEL.md`, `CAP-TABLE-AND-EXIT.md`,
  `INVESTOR-PACKAGE.md`, `ACQUISITION-READINESS.md`.
- `docs/commercial/` — customer validation package, ROI methodology, onboarding &
  support/SLA framework.
- `docs/EXECUTION_REGISTER.md` — 30-section directive coverage + engineering register.
- `docs/FINAL-REPORT-2027-01-01.md` — session report.

**Verification:** `npm test` exit 0 (all suites incl. enterprise, 104 OpenAPI paths);
security 22, wallet 15, gateway-close 13, run 47, oracle-adapter 5, enterprise 7;
`npm audit` 0 (root + web); compose config OK for base and prod overlay.

### Console audit 2026-10-27 — stale data, token races, interval honesty

Seven defects found by walking the shipped console with a browser and a stopwatch
instead of reading the code. Every fix below is covered by a test that fails without it.

- **Single-flight token refresh** (`apps/web/src/lib/ui.js`). The access token lives 15
  minutes and the refresh cookie is rotated on every use (SEC-012), so five parallel
  dashboard requests reaching expiry together each tried to redeem the same cookie and
  the console signed itself out. One refresh is in flight now and every caller awaits it;
  the 401 → refresh → retry chain is bounded so it cannot recurse.
- **`usePoll` replaces five hand-rolled `setInterval` loops.** Ticks are serialised (one
  request in flight, always), paused while the document is hidden with a catch-up tick on
  reveal, aborted on unmount or when `enabled` flips, and reported as `error` only until
  there is data on screen and `stale` after it. `scope` + `reset` drop the previous
  entity's payload before the first tick, which closes the Critical defect where a station
  repick rendered station B's label over station A's KPIs — and, if the new station then
  errored, dressed that mismatch up as "last good data" indefinitely.
- **`EmptyState` mounts its live region unconditionally.** A region inserted in the same
  commit as its first message is never announced, so the first error of every visit —
  usually the one that matters — was silent. Its heading level is now a prop (`as`), so a
  card list under the page `h1` renders `h2` instead of skipping a level.
- **Honest forecast interval names** (`apps/ai/service.py`, `/ai/forecast`, `/ai/explain`).
  `lower`/`upper` always describe the level actually computed; `p10`/`p90` are published
  only while that level really is 0.8, and `null` otherwise. An artifact declaring an
  `interval_level` its own calibration table cannot produce is refused at load rather than
  500ing on the first forecast.
- **`AI_TOKEN` fails closed** (`apps/api/src/extended.js`). Production refuses to dial the
  sidecar with the published `dev-internal` literal, a missing value, or anything under 24
  bytes, and answers 503 `AI_UNAVAILABLE` naming the secret — "not wired" is not the same
  as "unreachable", and the operator should not restart a healthy container.
- **`react-hooks` is a build gate** (`eslint.config.js`): `rules-of-hooks` as an error,
  `exhaustive-deps` as a warning. `/session/[id]` had shipped a conditional early return
  above a `useCountUp()` call, which throws the moment the first fetch resolves.
- **Browser suites grew a staff tour** (`apps/web/test/e2e.mjs`). Every polled page must
  resolve its first tick, a station repick must drop the previous KPIs and re-poll, the
  toast live region must exist before it has anything to say, each telemetry chart must
  carry a data-table alternative (WCAG 1.1.1), and the session hero must announce its
  value through a scoped live region. `test/preflight.mjs` turns "nothing listening at
  `BASE_URL`" into a named error instead of a 45-second navigation timeout, and
  `playwright` is now a declared devDependency rather than an ad-hoc install.

Receipts moved: **189 Node cases** (was 143), **82 OpenAPI paths** (was 72). Every figure
in `README`, `docs/`, the landing page and the demo film was re-derived from a green run
rather than edited by hand.

### Added

- **Console signature layer.** The landing page is now investor-grade: scroll-reveal
  sections, pointer-tracked spotlight cards, a proof marquee, count-up market statistics
  ($3.4B market / 24.8% CAGR receipts in `docs/business-model.md`), and a published
  pricing strip (Garage free / Network $12 / Grid $29 per connector — the anti-opaque
  position). New primitives live in `lib/fx.js` (Motion + Lucide, reduced-motion
  collapses everything).
- **Command palette (Ctrl/Cmd+K).** Keyboard-first navigation and actions, role-aware
  (driver vs operator surfaces), ARIA combobox semantics, blurred backdrop; `⌘K` button
  in the topbar.
- **Business strategy docs.** `docs/business-model.md` (market receipts, ICP, published
  per-connector pricing, GTM, unit economics) and `docs/investor-one-pager.md`.
- **Expanded AI training receipt.** Forecaster retrained on the real licensed panel
  (87 stations, 754k station-hours) with rolling-origin folds and an honesty-gated writer:
  `reports/metrics.json` + `model.pt.sha256` are regenerated only when the trained artifact
  actually beats both statistical baselines. The current numbers are the ones below
  (4 folds, MLP 128×64, 746,616 test points, MAE 1.906 kWh, coverage 0.8029) — an earlier
  draft of this bullet quoted a 6-fold 256×128 run whose receipt no longer exists, and a
  changelog that disagrees with its own reports is worse than no changelog.

### Changed

- Web deps: `motion` (the modern animation library) + `lucide-react` (consistent icon
  system) added; `next` 16.4.3 / `react` 19.3.1 (latest); zero known vulnerabilities.
- Design-skill pack for agents installed (`.zcode/skills/`, untracked): UI/UX Pro Max,
  Addy Osmani's engineering skills, emil/impeccable/hallmark/taste already present.

### Added

- **Third real dataset + retrained forecaster** — Korea (figshare
  `10.6084/m9.figshare.22495141.v1`, CC-BY-4.0) joins Tennessee and Norway:
  **87 stations / 754,032 station-hours / 1,331,724 kWh**. Retrained MLP: **MAE 1.906 kWh**,
  RMSE 6.999, MASE 0.640, **36.0 % skill vs seasonal-naive**, conformal coverage **0.803**
  (4 rolling-origin folds, 746,616 test points, 642.6 s CPU). Provenance, raw SHA-256 and
  aggregation receipts in `apps/ai/reports/dataset.json`; no customer data.
- **CarbonPilot** (`apps/api/src/carbon/`, `apps/web/src/app/carbon/`, ADR-0017) —
  deterministic `model-v1` grid intensity, 48 h forecasts, SHA-256 session receipts with a
  stated regional baseline, site summaries, and carbon-aware scheduling at **weight 0 by
  default**. Average intensity for accounting vs marginal for scheduling; carbon never
  blocks a session or enters the money path. 8 API tests.
- **OCPP 1.6 management command suite** (`apps/api/src/ocpp/commands.js`, ADR-0018) —
  `Reset`, `UnlockConnector`, `ChangeAvailability`, `GetConfiguration`,
  `ChangeConfiguration`, `TriggerMessage`, `ReserveNow`, `CancelReservation`, `ClearCache`,
  `DataTransfer`, each with an allow-listed payload, awaited `CALLRESULT`, per-command
  accepted-status set, admin-only RBAC and audit. `GET /control/commands` documents the
  catalog; `POST /control/cp/:cpId/commands/:action` actuates; the admin console has an
  **OCPP commands** tab with a live inventory (`GET /admin/charge-points`, no secrets) and
  shows the charger's raw answer. 10 API tests + simulator parity. Conformance statement:
  `docs/ocpp-1.6-conformance.md`.
- **AI governance surface** — `GET /v1/model-card`, `POST /v1/explain` (feature-group
  occlusion), `POST /v1/drift` (value-bin PSI + two-sample KS + mean/zero/volatility/
  hourly-shape shifts), proxied through `GET /ai/model-card`, `GET /ai/drift`,
  `POST /ai/explain` with station scope and audit. 10 API tests, 21 sidecar tests.
- **Installable PWA + offline page** — `app/manifest.js`, generated 192/512/maskable/apple
  icons (`scripts/gen-pwa-icons.py`), a network-first `public/sw.js` that never caches API
  responses, `/offline`, and smoke checks for manifest/icons/display/offline.
- **Web smoke suite** — `apps/web/test/smoke.mjs` (+ `npm run test:smoke` in `apps/web`).
  16 outcome-based checks (hero, font, nav, no uncaught exceptions, no horizontal
  overflow at 375/1280, login fields, discover render, a11y floor: every input labelled,
  every button named, exactly one `h1`) runnable against any origin via `BASE_URL`.
  First automated test for the console (closes the ISS-02 gap).
- **Authenticated UI E2E** (`apps/web/test/e2e.mjs`, + `npm run test:e2e`) — 12 checks
  covering the signed-in driver tour (`/discover`, `/wallet`, `/invoices`,
  `/reservations`) with zero-uncaught-exception assertions. The admin leg is opt-in via
  `ADMIN_PASSWORD` so CI never stores the provisioned secret.
- **`ui` workflow** (`.github/workflows/ui.yml`) — boots the stack, then runs smoke + E2E
  against the real console.
- **AI sidecar is deployable and tested**: `apps/ai/Dockerfile` (CPU torch), pinned
  `requirements.txt`, an opt-in `ai` compose profile, and an `ai` CI job running pytest.
- **Nightly load workflow** (`.github/workflows/load.yml`) running the 10-minute k6
  profile against a booted stack.
- **Coverage thresholds** (`codecov.yml`, 70% project / 60% patch).
- **`docs/STRATEGY-AND-ROADMAP.md`** — full analysis: differentiation vectors, issue
  catalogue (severity/priority/effort/dependencies/timeline), per-module enhancements,
  advanced features, integrations, test strategy, and a 90-day plan.

### Changed

- **Docs resynced to the shipped system**: README OCPP scope (management commands,
  online-only auth, diagnostics/firmware gaps), AI receipts (three datasets, CPU training,
  model card/drift/explain) and 82-path API count; new ADR-0017/0018 and OCPP 1.6
  conformance statement; ADR-0007's out-of-scope list marked superseded.
- **Accessibility hardening**: visible `<caption>` on every data table, drawer focus moves
  in on open and returns to the trigger on close, explicit open/close label, `.sr-only`
  utility, PWA theme colour and `lang`/`dir` declared.
- **OpenAPI snapshot** regenerated after the CarbonPilot, OCPP-command and AI-governance
  routes landed (82 paths).
- **Landing page de-slopped** per the Impeccable detector: removed the hero eyebrow chip,
  the "TAKE IT FROM THE TOP" kicker, and the three numbered section labels; reduced
  em-dash saturation; corrected the stale **66 paths → 72 paths** figure.
- **Type system**: body Inter → **IBM Plex Sans** (pairs with IBM Plex Mono numerals);
  display Space Grotesk → **Bricolage Grotesque**. Removes the two most over-used
  AI-default faces while keeping the carbon/cream/lime identity. The detector now exits
  clean on the live site.
- **Compose healthchecks** on `api` and `web` (both now report `(healthy)`).
- `apps/ai` binds `AI_HOST` (default loopback; containers set `0.0.0.0`).
- **Demo film re-rendered** against the shipped product: the stage now uses the new faces
  (Bricolage Grotesque / IBM Plex Sans), the receipts scene and its narration cite
  **143 tests** instead of 137, and all nine segments were re-recorded against the
  current console (`video/out/volthub-demo.mp4`).

### Security

- **SEC-050 — admin credential is provisioned, not published.** The demo admin password
  is now read from `ADMIN_BOOTSTRAP_PASSWORD` at seed time, rotated in the live Oracle
  row and `seed.sql`, and removed from the landing page, login hint, README, DEPLOY,
  SECURITY, CONTRIBUTING and `share-demo.sh`. The Oracle seed writes the admin row with
  the `!unprovisioned` sentinel (which can never verify), and `scripts/migrate.sh`
  provisions the real hash from the env var via
  `scripts/rotate-admin.js --if-unprovisioned` — idempotent, so a restart never clobbers
  a rotated credential. The previous default now returns `401`.
- **`body-parser` 2.3.0 → 2.4.0** (GHSA-27r3-jxmh-p828, high): DoS via trailing bytes
  after a compressed request body. The API is an Express 5 app, so this was reachable on
  every JSON route. `npm audit` is now clean on both lockfiles.
- **AI sidecar runs unprivileged** — the image had no `USER`, so a model-parsing bug was
  a root container compromise (Trivy DS-0002). Now `uid 10001` with `/app` chowned.

### Fixed

- `scripts/rotate-admin.js` no longer echoes the plaintext password (CodeQL
  `js/clear-text-logging`); it prints the hash and a redacted instruction instead.
- **Footer no longer floats mid-viewport** on short pages. The shell is now a full-height
  column (`body` flex, `main { flex: 1 }`), so `/faults` and friends keep the footer at
  the bottom of the screen instead of leaving dead space under it.
- `video/record.mjs` hardcoded the published `Admin@123` for the operator segment, so
  SEC-050 broke the recorder. It now reads `STAFF_PASSWORD` (or
  `ADMIN_BOOTSTRAP_PASSWORD`), matching the seed.
- `scripts/migrate.sh` waits (up to 2 min) for `freepdb1` to register with the listener
  before applying V001…, instead of racing it with ORA-12514 on a fast runner — the
  Docker healthcheck can already read `healthy` while the PDB is still closed.
- **Relay queue: head-of-line blocking, silent state loss and NaN telemetry.** One bad
  row used to roll back the batch, and the whole relay then stopped behind it; the batch
  is now retried row-by-row so the writable events land and only the offender is
  dead-lettered to `/ops/dead-letters` (`POST /internal/outbox/quarantine`). A systemic
  sink failure (transport 08/53/57/58/40, schema drift 42xx) is _never_ mass-quarantined —
  the queue keeps its events and backs off. `connector_state_event` keyed only on
  `(connector_ref, ts)` silently deleted two genuine transitions inside the same second
  (`ON CONFLICT DO NOTHING` on a second-truncated timestamp); `dedupe_key` joins the key
  (T001 + idempotent T004 upgrade, `DEFAULT ''` so an un-upgraded relay keeps writing).
  An unparsable `SampledValue.value` was stored as `meter_kwh = NaN`, where Postgres says
  `NaN = NaN` is true so nothing detects it and every SUM above it becomes NaN — the
  gateway answers `TypeMismatch`, the store and the Oracle bind guard both refuse the tick,
  and the relay dead-letters such events that were already queued. The queue is bounded
  (retention + soft/hard cap) without ever dropping unacked events, shares one Timescale
  pool instead of one per poll, and reports measured lag:
  `volthub_outbox_oldest_age_seconds`, `volthub_relay_last_poll_seconds`,
  `volthub_dead_letter_depth` replace the self-reported `lag_probe=ok` log line.
- **`gateway-close.js` could park the whole 16-suite CI chain with zero output.** Two
  harness defects stacked: the 120 s watchdog was disarmed _before_ `await server.close()`
  in the `finally`, so a failed assertion that left a WS client open hung the close
  callback forever and nothing printed; and the CALL helpers polled only for CALLRESULT
  (3), so a legitimate CALLERROR looked identical to a dead socket and the timeout message
  named no evidence. The `finally` now forces `server.closeAllConnections()` and keeps the
  watchdog armed until exit, the helpers quote every answer received for the uid, and they
  pace to the gateway's documented 10 CALL/s per-identity limit (SEC-042) that the
  metering burst was silently tripping.
- **The live-session route could not mount at all in a production build.** `/session/[id]`
  called `useCountUp` _below_ its `if (!d)` skeleton return, so render 1 (no data yet)
  registered fewer hooks than render 2 (first `/sessions/:id/live` response) and React
  aborted the tree with "rendered more hooks than during the previous render" — the driver
  and operator live view was a blank error page, not a slow one. It survived because no
  browser test had ever visited the route. The count-up is now unconditional (animating
  from the skeleton's zero), the E2E staff tour opens a real session and asserts the meter
  frames render, and `react-hooks/rules-of-hooks` fails the lint on the pattern in ~1 s
  instead of waiting for a browser.
- **The console signed every user out 15 minutes after login**, and on the pages that fan
  out to several endpoints at once it could also revoke the whole refresh-token family
  (SEC-050/061: a refresh token is single-use, and reuse is treated as theft). `api()` now
  refreshes on a 401 through one _shared_ in-flight promise, retries the original request
  exactly once, and clears the token only when the refresh genuinely fails.
- **Five hand-rolled pollers, none of which respected each other.** `/dashboard`,
  `/telemetry`, `/session/[id]`, `/live` and `/discover` each kept their own `setInterval`,
  so a slow endpoint stacked another request behind it every tick, hidden tabs kept
  polling and burning battery on a phone, unmounting did not abort the request in flight,
  and any failed poll swapped live data for an error card. They now share `usePoll`
  (serialised ticks, `AbortController` per tick, pause on `visibilitychange` + catch-up on
  reveal, and a `stale` state distinct from `error` so the last good numbers stay on
  screen under a `reconnecting` chip).
- **Analytics "Retry" retried nothing.** It called `setSel((s) => s)`, which React bails
  out on, and every failure path was `catch(() => {})` — so a 500 left the page blank
  forever with a button that did not work. It now owns an `attempt` counter, real loading
  and error states, and an abort on unmount.
- **Chart and map controls were invisible to assistive tech.** `Heatmap` and `CorridorMap`
  carried `role="img"`, which makes the whole SVG subtree presentational: the focusable
  station pins stayed in the tab order but announced nothing, and the per-cell `<title>`s
  never reached a screen reader. They are `role="group"` now, with each cell/pin a
  `role="graphics-symbol"` carrying its own label, plus a computed peak instead of a
  hard-coded scale legend.
- **Notch and home-indicator overlap on phones.** `viewportFit: 'cover'` was declared in
  the manifest but the layout ignored it, so the topbar sat under the notch and the bottom
  nav under the home indicator. `.wrap` and `.topbar` now add `env(safe-area-inset-*)` to
  their padding, which is a no-op on every browser that reports zero insets.
- **The AI proxy fell back to a published credential in production.** `AI.token` was
  `process.env.AI_TOKEN || 'dev-internal'`, so an operator who forgot the secret in a prod
  deploy kept a working-looking advisory surface authenticated by a string printed in
  `.env.example` and `infra/docker-compose.yml` — while the sidecar itself had already
  refused to boot on that value (`apps/ai/service.py:_resolve_token`). The getter now throws
  `AI_MISCONFIGURED` in production for an unset, <24-byte, `dev-internal` or `replace_with_*`
  token and `aiDown` answers `503 AI_UNAVAILABLE` naming `AI_TOKEN`, so a missing secret is a
  diagnosable outage instead of a well-known credential on an internal endpoint. Demo boots
  keep the fallback (`TEST-AI-11` pins both halves, and the gate was mutation-checked: with
  the condition removed the suite fails with "unset AI_TOKEN must be 503, got 200").

### Added

- **E2E staff tour for the polled pages.** The authenticated suite only ever proved that
  four driver pages rendered _something_. It now walks `/`, `/dashboard`, `/telemetry`,
  `/analytics`, `/history` and a real `/session/[id]` and waits for text that can only
  come from a resolved first poll (KPI labels, the load-curve statband, the announced
  meter), so a poller that silently fails fails the build instead of showing a skeleton.
  Matched case-insensitively because the console upper-cases those labels in CSS.
- **`react-hooks` in the lint config** (plugin added at the root): `rules-of-hooks` as an
  error on `apps/web/src` and `exhaustive-deps` as a warning. Verified against a
  deliberate violation, and the whole repo is clean with it on.
- **`apps/web/test/preflight.mjs`** — both browser suites now fail in under a second with
  the exact command to start the console, instead of a 45 s Playwright timeout that looked
  like a broken app. `playwright` is a declared `devDependency` of `@volthub/web`; it had
  been installed with `--no-save`, so a fresh `npm ci` could not run the browser suites at
  all.

### Fixed

- **Repicking a station left the previous station's numbers on screen.** The audit's
  Critical finding (#1) survived the `usePoll` migration because the loop was keyed only
  on `[intervalMs, enabled]`: changing the selection neither aborted the request in flight
  nor cleared the payload, so station B's label sat over station A's KPIs for up to a full
  15 s interval — and if the new station then failed, the hook's `hadData` was already
  true, so the wrong numbers were dressed up as "last good data" and could sit there
  indefinitely. `usePoll` takes a `scope` (the id the poll is about) and a `reset` now:
  the effect tears down on a scope change, the in-flight batch is aborted, the page drops
  the old payload, and the state goes back to `loading`. Wired in `/dashboard`,
  `/telemetry` and `/session/[id]`. The E2E tour captures the KPI block, repicks, and
  asserts the old block disappears; validated by mutation — with `scope` removed the check
  fails red quoting the exact stale string (`REVENUE ₹8,454.03 …`).
- **Failed mutations still looked finished.** The fault dialogs closed from their own
  `catch` (`setTarget(null)` inside the error path), so a rejected `PATCH
/maintenance/:id/complete` left a closed dialog and an unchanged queue; reservation
  cancel did the same; the live-session stop dialog closed _before_ awaiting, and
  Suspend/Resume/Invoice/"Plug in" had no in-flight guard at all. Mutations now own a
  `busy` state — `ConfirmDialog` gained `busy`/`busyLabel`, which disables both actions
  and refuses Esc, backdrop and Cancel while a call is in flight — the dialog stays open
  on failure with the error rendered **inside** it (not behind the modal, and not
  announced twice by two live regions), and a successful reservation re-reads the station
  so the connector tile stops claiming AVAILABLE after its window was booked.
- **The first toast of every visit was silent.** `Toasts` returned `null` while empty, so
  the `aria-live` region and its first message arrived in the same commit — assistive tech
  does not watch a region it has never seen, which meant the error the user most needed to
  hear was the one that was never announced. The region is mounted always (an empty fixed
  grid has no box, is not tabbable, and intercepts nothing).
- **Charts had no numbers.** `Line` and `Heatmap` are pictures of series, and a picture is
  not a WCAG 1.1.1 text alternative. Each now ships a collapsed `<details>` data table
  (`ChartTable`, styled `.datatbl`) — the load curve samples ≤ 24 points plus the peak and
  both ends, the heatmap gives per-day busiest hour, peak and mean; every heatmap cell keeps
  its own `graphics-symbol` label.

## [1.8.1] — 2026-10-24

> Ships the 2026-10-24 security/money-path review fixes and the console polish pass, plus the
> 1.8.0 wallet-rail content below, which was built but never tagged. Everything in this
> section landed with regression tests; the full chain (16 suites) is green.

### Added

- **Console motion + honesty layer (UI/UX polish pass).** Live-session hero number
  glides between polls (`useCountUp`, snaps under `prefers-reduced-motion`); charts
  draw in once on mount and the live power trace carries a pulsing last point; polled
  dashboards keep the last good charts when a poll fails and show a `reconnecting —
showing last good data` chip instead of wiping the view; route-level
  `error.js`/`global-error.js` boundaries replace Next's default white-screen crash.

### Fixed

- **Contrast:** `--tx3` raised #6b7681 → #8a94a0 (3.9:1 → 5.9:1 on the panel surface) —
  it was commented "decorative only" but used for real 11px content (`kv` labels,
  hints, placeholders) and chart axis labels; the heatmap "peak" label (1.9:1) now uses
  the same safe tone. Chart/heatmap time labels render in a **fixed** `Asia/Kolkata`
  zone, so the "IST" suffix is truthful for non-IST visitors (was browser-local time
  labelled IST).
- **Heatmap legend** renders the exported `HEAT_RAMP` (it had drifted from the actual
  render scale), and peak labels sit inside the AA threshold.
- **Session page:** polls sequence-guard every response (no stale overwrites) and stop
  once the session ends; the `aria-live` region is scoped to the hero number (the old
  whole-page region re-announced the entire view every 5 s).
- **Deep link `/invoices?id=`** actually opens the itemized panel (the param was dead);
  the itemized panel gained a close button; **Pay** has a busy state (double-POST
  guard); the invoices tab title no longer says "Wallet".
- **Reservations:** "Plug in" sends the **active** tariff plan from the public
  `/tariffs/active` preview instead of a hardcoded `planId: 2`; reservation windows
  render both endpoints with date + zone (midnight-crossing windows read correctly).
- **History "Load more"** guards against double clicks (duplicated rows).
- **Analytics / Notifications / Station detail** gained real loading and error states
  (previously: blank-forever page, empty-grid blink, and an eternal skeleton on fetch
  failure respectively).
- **Wallet signer picker** implements the ARIA radio pattern (arrow-key movement,
  roving tab index).

### Changed

- **OCPP gateway:** a `MeterValues` frame carrying only `Power.Active.Import` is now
  recorded (register carried forward from the start register / last reading) instead of
  being ACKed and dropped — the power trace keeps its cadence and billing is unchanged
  (BUG-061). A `NoError` StatusNotification now **clears open OCPP faults** on that
  connector; previously only the manual maintenance route ever set `cleared_at`
  (BUG-062). Regression: gateway-close t11.
- **Store mutex cleanup** actually releases keys now (the comparison ran against a
  never-stored promise, so every locked key leaked into the map for the process
  lifetime) (BUG-046). Regression: run.js drain assertion.
- **Legacy `$scrypt$` password verify** runs on the thread pool (`crypto.scrypt`
  async) — a pre-Argon2 user logging in no longer blocks the event loop, closing the
  gap the PERF-002 async path was built for.
- **Release verification is no longer lighter than a push:** `release.yml` now runs the
  npm audit gates (both lockfiles), the OpenAPI drift + snapshot checks, and the web
  build alongside the hermetic suites (B-59).
- Docs drift reconciled: ARCHITECTURE.md stats (72 paths · 35 tables · 8 packages),
  the worker README's `COPY … ON CONFLICT` claim (Postgres COPY has no ON CONFLICT;
  the sink is a multi-row INSERT), and the k6 smoke threshold comment (5 s, matching
  the assertion).

### Security

- **OCPP gateway refuses secretless charge points (SEC-041).** A CP row without an
  `auth_secret` was previously accepted with _no credentials at all_ in `per-cp` mode —
  on any seeded/hydrated deployment (identities are guessable), anyone could connect as
  any charger and fabricate `StartTransaction`/`MeterValues` billing input. Such
  connections now close with `4401`. Regression: gateway-close t9.
- **Control plane is operator station-scoped (BUG-059).** `/control/plan/:siteId`,
  `certify`, `enforcement`, `decisions`(+`/:id`), `certificates`(+`/:id`), grid-asset
  reads and `composite-schedule` enforced the role wall but not the station wall — an
  operator assigned to station A could actuate station B's chargers. Foreign sites are
  now `403 OUT_OF_SCOPE`; unfiltered reads return only the operator's own stations.
  ADMIN bypasses, mirroring every sibling surface. Regression: run.js scope block.
- **Unsigned wallet top-up is opt-in (SEC-043).** `POST /me/wallet/topup` contradicted
  ADR-0016's "the signature is the authorisation" story. It is now disabled in
  production (and in the public-demo preset; `WALLET_UNSIGNED_TOPUP=1` re-enables,
  `=0` force-disables everywhere). `scripts/share-demo.sh` sets the hardening flag.
  Regression: wallet W12.

### Fixed

- **Absolute-register overbilling (BUG-054).** `StartTransaction.meterStart` was
  ignored and `start_meter_kwh` hardcoded 0 while `meterStop` is an absolute register —
  every charger whose meter did not start at zero was overbilled by the register
  offset. The register base is now captured end-to-end (gateway → local store →
  Oracle `charge_session_pkg.start_session` via `V010__meter_start.sql`, default 0 for
  existing callers). Regression: gateway-close t10 (500 kWh base, 2.5 kWh delivered,
  invoice says 2.5).
- **Wallet double-credit race (W5 under concurrency).** `settleTopup` checked intent
  status synchronously, then awaited real mirror I/O before flipping to `SETTLED` —
  two concurrent settles of one intent both credited. Settle now runs under the
  intent's mutex and the receipt row is identified by its unique note, not array
  position. Regression: wallet W11 (`Promise.all` settles → exactly one 201 + one 409,
  balance rises by exactly the intent amount).
- **ADMIN locked out of remote-start (B-16).** The station-scope check ran for every
  role, so an ADMIN without an operator assignment always got `403 OUT_OF_SCOPE`.
  Scope now applies to OPERATOR only, matching all sibling surfaces.
- **NaN pagination emptied `/stations` (B-17)** — `?page=abc` now coerces to 1.
- **Unvalidated `planId` poisoned sessions (B-18)** — malformed or unknown plans are a
  `422 INVALID_PLAN` at the door instead of a `NO_TARIFF_BAND` failure at bill time.
- **`/auth/refresh` 500 for removed users (B-19)** — now a clean `401 BAD_REFRESH`.
- **Gateway send-window crashes (SEC-042)** — the pre-try rate-limit/FormationViolation
  sends and the catch block's own `InternalError` send could throw on a dying socket
  and reject the async listener (process-fatal). All guarded.
- **Wallet page toasts never rendered (B-32)** — the page called `toast()` but never
  mounted the `<Toasts/>` outlet; linked/credited/copied feedback silently vanished.

### Changed

- `.env.example` documents `WALLET_UNSIGNED_TOPUP` and the strict OCPP secretless-CP
  policy; `scripts/share-demo.sh` public preset prints the charger-secret caveat.

## [1.8.0] — 2026-10-23

### Added

- **Wallet signature rail (EIP-191 / EIP-4361).** Authorisation and settlement are now
  two separate ceremonies. A single-use, 5-minute-TTL challenge is signed with
  `personal_sign`; the amount is bound inside the signature (10-minute-TTL intent) so a
  quote cannot be reused for a different sum; the server recovers the signer and refuses
  replays with `409 ALREADY_SETTLED`. A function-based unique index keeps exactly one
  active wallet address per user. ADR-0016 records the decision (and the experiment that
  failed); `docs/wallet.md` is the operator/dev guide. A labelled demo key lives in
  `sessionStorage` so the flow is filmable without MetaMask.
- **Demo film pipeline + final cut.** `video/record.mjs` (Playwright staged scenes + live
  console tour) and `video/assemble.mjs` (ffmpeg normalise → concat → edge-tts narration →
  burned ASS captions) produce `video/out/volthub-demo.mp4` — 9 chapters, ~242 s, neural
  en-IN narration, 47 caption cues. `video/tts.py` is cache-aware over `narration.json`.
- **Simulator upgrades.** Physics-consistent metering (`energy = ∫power·dt`, draw capped at
  82% of connector nameplate); a `race` scenario that prints a transcript proving exactly
  one reservation wins under contention (`201 BOOKED` + `409 OVERLAP`); `--driver/--password`
  to drive an existing seed driver so the live session shows in the console.

### Changed

- **Session detail page** rebuilt: live energy big-number, "● receiving" badge, 4 KPI cards,
  power trace, a session-facts `<dl>`, and a meter-frames table.
- **Charts** (`lib/ui.js`): `Line` widened to 960px with a peak label; `Heatmap` normalised
  over the observed range (gamma 0.6) so quiet hours are visible instead of collapsing.
- **Stations reservation**: the `datetime-local` default now uses local wall-clock (was UTC,
  which put "start" in the past in IST and failed the future-start check).
- **Wallet page** keeps the signed-challenge evidence on screen after linking.
- **Invoices table** IDs switched to monospace `num` alignment.
- **Stats reconciled** across README, `docs/index.html`, and the film: **137 tests, 72 REST
  paths, 16 ADRs, 2 engines, 7 packages** (the film previously claimed 251 tests / 9 ADRs).

### Fixed

- **Metering physics:** a fixed-tick meter register implied ~12 MW at 0.7 s cadence and
  exceeded connector nameplate (49 kW on a 22 kW bay). Both now consistent with displayed
  power and capped at the connector rating.

## [1.7.0] — 2026-09-15

### Added

- **`scripts/share-demo.sh` — one command gives the running stack a public, shareable
  HTTPS link.** Boots the compose stack, runs two cloudflared quick tunnels **as Docker
  containers** (web `:3000`, API `:4000` — durable, `--restart unless-stopped`; plain
  background processes die with the session), repoints the web build at the public API
  origin (`NEXT_PUBLIC_API_BASE` is baked at build time), health-checks both URLs and
  prints the links. No VM, no DNS, no ports opened; `--stop` tears the tunnels down.
  `DEPLOY.md` §8 documents the flow and the named-tunnel/VM upgrade path for a permanent
  URL. Supporting change: compose interpolates `TRUST_PROXY` and `WEB_ORIGIN` (opt-in,
  defaults unchanged) so per-IP throttles keep working behind a proxy/tunnel (BUG-023)
  and CORS can be extended for prod origins from `.env`.

### Dependencies

- devDependency `c8` 10.1.3 → 12.0.0 (Dependabot #19; coverage suites unaffected).

### Fixed

- **BUG-053 (P1, durable): V006 silently reverted BUG-050, so a freshly migrated
  database had the unbookable-charger defect back.** `V006__fk_native.sql` replaces the
  `reservation_pkg` and `charge_session_pkg` bodies wholesale (packages have no partial
  replacement), so the expiry-hold release added to V003 never reached the object a
  fresh `migrate.sh` ends up with — V006 is applied last and wins. Reproduced on live
  Oracle: after applying V006, `expire_stale` flipped the window to `EXPIRED` and left
  the connector `RESERVED` (only V003's body released it). The release now exists in
  **both** bodies, V006's header states plainly that its sections 1–2 are the final
  definition, and the gate asserts the end state on a fully migrated database — so this
  class of "two copies drifted" bug fails the build instead of shipping.
- **BUG-052 (P1, live): the `trg_connector_guard` allow-list was open for the whole
  life of a pooled connection, so BR-07 (connector status only via the gateway/packages)
  was not actually enforced.** The guard accepts a write only while `CLIENT_IDENTIFIER`
  is `ocpp-gw` or `pkg:<owner>`, and the packages set that identity — but never cleared
  it, and it is _session_-scoped. Measured on live Oracle 23ai: a fresh session was
  correctly refused with `ORA-20801`, and the **same** session allowed a direct
  `UPDATE connector` immediately after `reservation_pkg.expire_stale` ran, because the
  identity was still `pkg:reservation_pkg.expire_stale`. Every package connector write
  now goes through one `guard_pkg.set_status()`, which opens the identity for exactly
  one statement and closes it on every exit path (including a raise out of the UPDATE),
  and the nine direct `UPDATE connector` statements plus nine `SET_IDENTIFIER` calls are
  down to one each. Two consequences: `reservation_pkg.cancel_reservation` had been
  passing the guard **only** because of that leak (a fresh session was refused — also
  reproduced), and the identity can no longer be inherited by unrelated later DML.
- **The rate-limit tier and the guard now have executable evidence, not comments.**
  `test/sql/run-invariants.js` gained behavioural probes that drive the real procedures
  and assert outcomes (a 0-rows SELECT cannot express either bug), on top of static
  source checks: `GUARD-META-1/2` (the guard identity is set only by `guard_pkg`, and
  `connector.status` is written only by `guard_pkg.set_status`) and `GUARD-META-3`
  (both `V003` and `V006` release the hold on expiry). Red-validated: against the
  pre-fix SQL the gate reports the 9 leaked identifier sites, the 9 direct writes, the
  missing release in both files, `GUARD-ORACLE-4` (hold leaked) and `INV-12`; green
  after the fix, idempotent across three consecutive runs with zero residue.
- **BUG-051 (P1, live): the worker's internal channel was throttled by the public
  per-IP ANON tier.** `throttle` is mounted at the app root, so its `/internal/*`
  exclusion — added precisely because "the relay starves on 429s" — tested
  `req.path`, which there is `/api/v1/internal/outbox` and never matched. The worker
  polls three internal endpoints every 2 s (~90 req/min, one IP, no JWT) and was
  capped at 60/min: **74 of 120** relays were rejected in a measured probe, the
  outbox stopped draining and Timescale telemetry went stale. Observed live on the
  compose stack as an endless `outbox poll 429 — backing off` log with **85 unacked
  events**. `isInternalPath()` now matches the full URL and exempts the channel from
  every tier (the global throttle _and_ the router barriers). After the fix the same
  stack drained the entire backlog on the next 2 s cycle (`relayed=85`, outbox lag
  **85 → 0**, `meter_tick` 59 → 71, zero 429s). Regression: `RL-7`
  (`apps/api/test/ratelimit.js`), red against the pre-fix check.
- **BUG-050 (P1, live): `reservation_pkg.expire_stale` never released the connector
  it held.** Expiry flipped only the reservation, while the local store also released
  the connector — so the two engines disagreed on bookability (ADR-0005) and, because
  `hydrate()` re-reads Oracle on boot, the charge point stayed **unbookable forever**:
  `start_session` on a `RESERVED` connector requires a `BOOKED` reservation for it,
  and the reservation is `EXPIRED`. Found live: connectors `1:1`, `2:1` and `9:1`
  stuck `RESERVED` with only `EXPIRED`/`CANCELLED` windows on them. The procedure now
  releases the hold exactly as `cancel_reservation` does (and sets the V004 guard
  identifier explicitly instead of relying on a session that happened to run another
  package call). Verified red→green on live Oracle, and gated by the new **INV-12**
  invariant (a `RESERVED` connector must be held by a `BOOKED` reservation) in
  `db/oracle/invariants.sql` + the local-store mirror in `test/sql/run-invariants.js`.
- **The web image could not be pointed at a non-localhost API.** `next.config.js`
  inlines `NEXT_PUBLIC_API_BASE` at **build** time, but `apps/web/Dockerfile` never
  set it and compose only set it at runtime — so every built image shipped pointing at
  `http://localhost:4000/api/v1` and the documented Caddy/TLS deployment
  (`app.example` + `api.example`) could not be built at all. The Dockerfile now takes
  `NEXT_PUBLIC_API_BASE` / `NEXT_PUBLIC_SITE_URL` as build args, compose passes them
  from the environment, and the value is verified to land in the client bundle
  (built with a sentinel origin and grepped out of `.next/static`).
- **A root `.env` was silently ignored by every compose command.** Compose's project
  directory is the compose file's directory (`infra/`), so the `cp .env.example .env`
  step DEPLOY.md §1 prescribes had no effect: the stack booted with the hardcoded dev
  `JWT_SECRET` and no overrides. Measured: `docker compose -f
infra/docker-compose.yml config` renders `JWT_SECRET: dev-only-32-byte-secret-…`
  with a root `.env` present, and the real value with `--env-file .env`. DEPLOY.md
  (all commands), README, CONTRIBUTING and a comment on the compose `api` service now
  say so. Note `--env-file` feeds interpolation only, which is what keeps the
  services' explicit `ORACLE_HOST: oracle` / `TS_HOST: timescale` wiring intact.
- **The simulator's two most likely failures were unreadable.** (1) The gateway
  upgrades the socket and then closes it with OCPP `4401`/`4404`, which the simulator
  never handled — an auth refusal surfaced 8 s later as a bare `ocpp timeout
BootNotification`, hiding the cause (the demo DB's admin-provisioned charge points
  carry random secrets, not the `dev-<identity>` the simulator assumes). It now names
  the close code, the likely cause and the two remedies. (2) Re-running `--provision`
  against a database that already had the fleet pushed nothing into `cps` and died
  with `Cannot read properties of undefined (reading 'connector_ref')`; an existing
  charge point is now reused (verified: a real session `tx=118` ran on the reused
  fleet).
- **The FastAPI sidecar booted through a deprecated hook.** `@app.on_event("startup")`
  is removed in current FastAPI and emitted a `DeprecationWarning` on every boot and
  every test that imported the app; it is now a lifespan handler (verified by running
  the lifespan directly: `model_loaded = True`). pytest warnings: 3 → 1 (the remaining
  one is the environment's own pynvml notice).
- **The Oracle-backed contract suite failed on any database that was not freshly
  seeded.** `test/run.js` looked for a free connector on `stations[0]` only, so on a
  used compose stack it aborted with `need an AVAILABLE connector` while 18 connectors
  sat free elsewhere. It now searches every station. Also: the bill/pay assertions
  carry the response body in their message, so a rare failure names its cause instead
  of printing a bare `500 == 201`.
- **The router barriers did not key on the identity they documented.** The
  barriers introduced by the CodeQL pass are mounted ahead of `authRequired`, so
  `req.user` was always `undefined` when the key generator ran: every caller on one
  host shared a single `…:ip:<addr>` bucket while the comment claimed "30/min per
  user". Bucket identity now comes from `verifiedClaims()` — the signature-verified
  `sub` (the same SEC-006 rule the global throttle uses), falling back to the
  IPv6-safe `ipKeyGenerator` — so minting extra tokens no longer buys extra budget.
  Pinned red→green by `RL-2` (`apps/api/test/ratelimit.js`), which fails against the
  pre-fix `req.user?.id ?? ip` key.
- **The same barrier config was copy-pasted into three routers.** It is now one
  `routerBarrier({ key, limit, message })` in `middleware/security.js`, and the
  token verification inside `throttle()` collapsed into the same `verifiedClaims()`
  helper — one definition of "who is this caller", which is what the two must agree
  on.
- **Removed the dead `getStore()` boot path** (`db/index.js`: never called, 0%
  covered, and a duplicate of the hydrate/seed/fallback logic `server.js` now runs
  through `upgradeStore()`) — a second truth that could only rot silently. ADR-0005's
  seam line names the real one.
- **Corrected the barrier comments to match Express semantics.** A mounted router's
  middleware runs _before_ route matching, so the `routes.js` barrier is a
  whole-`/api/v1` envelope that counts `extended.js` and `control-routes.js` paths
  too; the per-router "separate budget" wording was wrong (pinned by `RL-3`).

### Added

- **`guard_pkg` (V003) — the only place a package writes `connector.status`.**
  `set_status(owner, cp, conn, to, from)` marks, writes, and clears, on every exit path;
  `mark`/`clear` are the only remaining `DBMS_SESSION.SET_IDENTIFIER` calls in
  `db/oracle/`. This is what makes the V004 allow-list a real gate rather than a
  formality (BUG-052).
- **Oracle behaviour probes in the invariants gate** (run in the `db-tests` job against
  a migrated, seeded database): the guard refuses a direct connector write on a fresh
  session _and_ immediately after a procedure that wrote one; booking + cancellation
  still pass on a session with no leaked identity; and expiry releases the hold. The
  probe provisions its own `vehicle` (the seed ships none) and deletes its own rows, so
  it is self-sufficient and leaves no drift.
- **A local-store mirror of the expiry probe**, so ADR-0005's "the two engines agree"
  claim is checked on the fast path too, plus the static guard checks above — all in
  `node test/sql/run-invariants.js` (local mode, no database needed).
- **INV-12: a `RESERVED` connector must be held by a `BOOKED` reservation**
  (`db/oracle/invariants.sql` + the local-store mirror in `test/sql/run-invariants.js`,
  so the count of CI-gated checks is now **12**). This is the invariant BUG-050
  violated; it is the only check that can catch an engine _disagreement_, because the
  local store was always correct — which is exactly why the Oracle mode of the runner
  matters.
- **`.env.example` now documents every deployment-relevant variable the first-party
  code reads** (14 were missing, including `TRUST_PROXY` — which DEPLOY.md requires
  behind Caddy — plus the OCPP, AI-sidecar, pool-cap and control-loop knobs), with the
  real defaults taken from the code rather than guessed.
- **DEPLOY.md §5 documents the AI sidecar** (how to run it, that it is optional, and
  that the API degrades to `503 AI_UNAVAILABLE` rather than fabricating a forecast),
  and §3's migration range is corrected to the globbed reality (V001–V007,
  T001–T003).
- **CONTRIBUTING's testing ladder gains a rate-limit rung**, with a note that it is the
  only suite that runs with limiting on, plus the rule to mount `routerBarrier()` on a
  new authorizing router instead of copying a limiter config.
- **`apps/api/test/ratelimit.js` — the rate-limit tier's first executable evidence
  (8 pins, run with limiting ON).** Every other suite sets `RATE_LIMIT_OFF=1`, so the
  throttles and barriers were the only security controls in the repo that no test
  could show firing. It pins: the barrier trips at its tier with a typed 429 +
  `Retry-After` + draft-7 headers; **buckets are per user, not per IP** (the bug
  above); the whole-API envelope is shared across routers; the control plane is the
  one strictly stricter tier (30/min, and it runs _ahead_ of authorization);
  `RATE_LIMIT_OFF` is read per request; bucket identity is the verified subject
  (tampered/absent tokens fall to the IP key, never a caller-chosen one); the login
  tier trips at 10/min per IP; and the internal worker channel is exempt from every
  tier while the public tier on the same IP still fires (BUG-051). Wired into
  `npm test` and both CI jobs.
- **Control-plane HTTP contract tests** (`test/run.js`): dead-letter triage
  (list + `resolve` — 422 on a bad action, 404 on an unknown letter, lowercase action
  accepted) and the profile diagnostics (`clear-profile`, `composite-schedule` — 404
  for an unknown charge point, the typed 409 `CP_OFFLINE` for a disconnected one,
  never a 500). These routes had no HTTP-level test at all.
- **Observability contract tests** (`test/run.js`): `/metrics` must be well-formed
  Prometheus text (HELP + TYPE + numeric sample per metric), its gauges must equal the
  live store (outbox depth, sessions, connected charge points, pool) and its counter
  must advance between scrapes; `/health` and `/health/deep` must report the real
  engine verdict and a `process_started_at` that is never in the future.

### Changed

- Instrumented coverage: **65.66% → 69.18% lines** — `observability.js` 22.6% →
  93.5%, `middleware/security.js` 67.9% → 93.4%, `control-routes.js` 56.9% → 71.0%.
  A side effect of testing claims that were already being made, not a target: the
  DB-backed modules (`oracle.js`, worker loop) stay where they are, because their
  evidence is the `db-tests`/compose jobs, not a unit-test percentage.
- **`db/oracle/README.md` object inventory corrected**: V003 now reads 8 packages
  (it lists `guard_pkg`) and `invariants.sql` is 12 CI-gated checks, not 11.
- **SECURITY.md documents how BR-07 is actually enforced** — the V004 allow-list, the
  per-statement identity, and what it deliberately does not cover (a database owner can
  still set an identity and write directly; this guards the application paths).

## [1.6.0] — 2026-09-15

### Added

- **ADR-0015 acceptance-envelope scheduling (E6).** The allocator consumes the
  same acceptance curve as the certifier and the twin (`acceptanceFactor` — one
  definition, three consumers), so plan-time and realised feasibility cannot
  disagree. Measured (100 paired seeds/level): charging shortfall **42.6% →
  2.36%**, deadline miss **56.6% → 15.7%**, plan-honesty gap **1,280 kWh →
  0.011 kWh**, with bit-identical schedules below the knee (H0). Receipts in
  `bench/results/e6-taper.json`; protocol in `docs/perf.md`.
- **Acceptance-envelope contract test** (`apps/api/test/control-aes.js`, wired
  into `npm test`): AES is unit-identical to the power-based allocator below
  the knee, honest above it, and every certificate promise is deliverable by
  an AES schedule.
- **Grid Current web redesign** (all 17 routes): server-rendered editorial home
  with a live `/health` island; driver/operator navigation split with a
  keyboard-friendly mobile drawer; native `<dialog>` replaces every
  `window.confirm`/`prompt`; new `PageHead`/`Section`/`Statband`/`EmptyState`/
  `StationPicker` primitives; keyboard-accessible map pins and connector
  tiles; responsive table wrappers; per-route metadata titles; expanded design
  tokens (spacing, motion, z-index, tinted elevation) with full
  `prefers-reduced-motion` coverage. Zero new frontend dependencies; API
  contracts, CSP, and polling cadences unchanged. Home page is now statically
  prerendered (fast LCP).
- **Submission documentation sets** under `docs/`: startup product thesis,
  research paper, patent invention disclosure, recruitment portfolio.

### Fixed

- **Worker drain failsafe armed at boot (restart loop).** The relay's 10 s
  drain failsafe was armed unconditionally at process start, force-exiting the
  worker ~10 s after every boot; compose restarted it and each boot relayed a
  batch, masking the bug while inflating restart counts. The failsafe is now
  armed only when a shutdown signal arrives.
- **Control-plane rate limiting (CodeQL ×15).** The whole control surface now
  sits behind a canonical `express-rate-limit` router barrier (30/min per
  user, per-IP backstop, `RATE_LIMIT_OFF` honored) — every authorizing route,
  reads included, carries an explicit recognized limiter.
- **User-controlled allocation bounds (CodeQL ×2).** Untrusted plan/certify
  `horizon`/`dtMin` values are clamped to the documented allow-list
  (`model.clampHorizon`/`clampDtMin`) before they can size solver allocations;
  benchmark direct-call contracts unchanged.
- **Log injection in the profile probe (CodeQL ×1).** The closed-loop probe
  logs a boolean shape verdict only — no wire-derived values reach the log.
- **Screenshot capture hardening.** Boot-probes candidates and skips charge
  points whose secrets were admin-generated (`dev-<identity>` no longer
  assumed); compose `WEB_ORIGIN` now also allows the documented capture
  console port (`:3120`).

### Security

- CodeQL alert count on `main`: **0** (down from 18). All 12 required checks
  green; durable control-plane E2E passes on the compose stack.

### Docs

- README + docs-site screenshot strip re-recorded against the Grid Current
  console (real stack, real OCPP session, `home.png` + `discover.png` added).

### Added (control loop closed end-to-end — the actuate/verify stages are now real)

- **The plan cycle now CERTIFIES before it schedules.** `control/controller.js` resolves
  admission facts from the store instead of test hooks: energy requirement from the
  connected vehicle's battery + target SoC (`vehicleStateFor`), deadline from the
  reservation that owns the connector, floors from ACTIVE `feasibility_certificate`
  rows, and it issues/reuses one certificate per active session via
  `model.certifyVehicle`. Contention is computed over **overlapping charging windows**,
  not over every vehicle ever admitted. New route
  `POST /control/sessions/{id}/certify` shares the same code path (a promise must not
  depend on who asked for it); the plan response carries `certifications`.
- **Certificates are taper-aware.** `model.acceptanceFactor` (CC-CV knee at 80% SoC,
  decaying to 15%) is now part of the worst-case simulation, so a promise made at 20%
  SoC is not silently reused at 95%. The flat floor is the rate still guaranteed at the
  END of the simulated window — conservative by construction.
- **The loop's missing edge: CSMS→CP ack correlation.** The gateway previously handled
  only inbound CALLs and dropped every CALLRESULT (`if (msg.kind !== 'CALL') return`),
  which made actuation fire-and-forget. It now correlates results against a bounded
  pending-call registry: `SetChargingProfile` acks land on the `charging_profile_push`
  row, CALLERRORs are dead-lettered, and an unanswered call is swept to an explicit
  `ACK_TIMEOUT` instead of being assumed successful. `RemoteStop`/`RemoteStart` share
  the same plumbing.
- **The verify stage now consumes real telemetry.** `MeterValues` records an enforcement
  tick (scheduled kW from the profile **in force** vs the metered kW) whenever a profile
  is in force — a push is "in force" only after dispatch (`markPushSent`) and before any
  rejection (`Rejected`/`CALLERROR` disqualify the row). No profile in force means no
  comparison, never a fabricated zero. New route `GET /control/enforcement`.
- **Solver: feasibility-first, then price-aware, and honest about windows.** The shipped
  `solveSchedule` now runs certified floors → EDF feasibility fill → a cost-shift pass
  that moves energy only into cheaper slots _inside each vehicle's own
  [arrival, deadline) window_; it is deterministic (ties break on sessionId). The
  previous dead code (`rank`/`price` computed and then `void`ed) is gone. `arrivalAt` is
  a hard lower bound, which is what makes future-arrival experiments valid.
- **Digital twin + offline harness** (`apps/simulator/src/twin.js`,
  `baselines.js`, `offline.js`): deterministic Poisson-ish arrivals with commute peaks,
  battery/SoC/deadlines, ToU tariffs, CC-CV acceptance (imported from the certificate
  implementation so promise and experiment cannot disagree), non-compliant chargers, a
  shared evaluator, and a percentile bootstrap for CIs.
- **Experiments E1b and E3** (`bench/e1b-cost.js`, `bench/e3-deadline.js`) with
  pre-registered hypotheses, paired seeds, identical populations and 95% CIs, run by
  `npm run bench:e1b` / `npm run bench:e3`.
- **OpenAPI snapshot is generated and drift-gated** (`scripts/gen-openapi.js`,
  `npm run openapi:gen`, `--check` in CI): `docs/openapi.json` had silently fallen 14
  paths behind the live spec (52 vs 66) while the README called it a verified snapshot.

### Added (durable-path verification — the loop is now proven through the DB engine)

- **Control-plane E2E suite** (`test/e2e/control-plane.js`, `npm run test:e2e:control`,
  wired into the CI `e2e` job): drives certify → plan → actuate → typed outcome → durable
  audit over HTTP against the compose stack, refusing to run unless the API reports the
  durable engine (`mode: oracle`). It asserts the electrical invariant holds through
  Oracle's triggers (child cap above parent → `GRID_CAP_MONOTONIC`), that ADVISORY never
  touches the wire, that every ENFORCED actuation is either dispatched or a **typed**
  error (never a 500), that the promise is explicit (an admission commits real power; a
  refusal states why), and that no write-through mirror failure was recorded. Re-runnable:
  it reuses an existing site root, walks a ladder of booking offsets to find a genuinely
  free reservation window, and stops its own session so no active vehicle is left behind.
- **`/health.process_started_at`**: monitoring needs it to tell "restarted just now" from
  "degraded for an hour", and it lets the durability test prove an endpoint serves
  evidence that predates the running process.

### Fixed

- **Experiment receipts were not reproducible, despite the protocol saying they were.** The
  twin anchored each scenario to `Date.now()` and read diurnal quantities with
  `getHours()`, so the horizon slid across ToU bands and commute peaks between runs (the
  same command produced different numbers minutes apart) and the results depended on the
  runner's timezone. Scenarios are now generated at a fixed UTC epoch
  (`twin.SCENARIO_EPOCH`, recorded in every receipt as `args.scenario_epoch`), `touPrice`
  and `arrivalIntensity` use UTC, and two new twin tests pin the anchor and the timezone
  independence. `bench/results/e1b-cost.json` and `e3-deadline.json` were regenerated and
  every figure in `docs/perf.md`, `README.md` and ADR-0014 updated to match — including a
  **softer E3 taper-family claim** (at ρ = 0.9 the deadline delta is now indistinguishable
  from static-cap rather than significantly worse; the honest statement is the softer one).
  Receipts are also compacted (`offline.compactRow`): the per-slot schedule matrices and
  the per-session arrival/deadline slot maps are scenario inputs, not results — dropping
  them took the two receipts from 14 MB of debug detail to ~5 MB of per-seed evidence,
  with every retained number byte-identical.
- **Station and charge-point provisioning returned 500 on the durable engine.** Both
  write-through wrappers `return await withMirrorRetry(...)` — the mirror's return value,
  which is `undefined` — instead of the local method's result, so the routes that
  destructure `{ station, provisioned }` blew up with `PROVISION_FAILED: Cannot destructure
property 'station' of undefined`. `POST /admin/stations` and `POST /admin/charge-points`
  therefore worked on the local store and failed on Oracle, which is why the `db-tests`
  `STORE=oracle` suite was red. (The neighbouring `updateStation` wrapper already returned
  the right shape — the comment there even says so.) Both now return the local result.
- **A reservation could be advertised with an id Oracle had never issued.** Oracle's
  identity sequence caches values, so a container restart hands out ids well above the
  local counter (hydrated from `MAX(id)`). The write-through path created the row in
  Oracle and then returned the **local** id — unlike sessions, which remap. The result:
  the API answered 201 with a reservation that could not be started
  (`-20505 RESERVATION_MISMATCH` on the very next call) and a cancel would have targeted
  the wrong row, until the next restart re-synced the counters. Found by
  `test/e2e/control-plane.js` on its first re-run after a restart; the path now remaps
  local ids, audit rows, notifications and the outbox payload to the durable id, and the
  fallback branch caches the durable row instead of returning one the read-cache cannot
  resolve.
- **Control-plane audit rows never reached Oracle.** `GRID_ASSET` / `CONTROL_MODE` writes
  were audited in the read-cache only, and the control-mode mirror inserted into
  `control_audit_note` — a table that exists in no migration — inside a `.catch()` that
  swallowed the failure. Actuation could therefore be enabled on a site with no durable
  record of who enabled it. Both now write `audit_log`, the table the PL/SQL packages
  already use (ADR-0011/0014).
- **`/admin/audit-logs` served a process-local buffer that was never hydrated.** Every
  audit row written before a restart vanished from the endpoint the audit claim rests on.
  `hydrate()` now restores the newest 200 rows, with timestamps emitted as explicit UTC.
- **`shouldReplan` treated `hysteresisMin: 0` as "unset"** (`hysteresisMin || 5`), so an
  explicitly immediate replan was impossible and the property test asserting it was
  unreachable.
- **CI did not run the flagship suites**: `apps/api/test/control.js` and
  `apps/api/test/ai.js` were in the root `npm test` chain but absent from the CI `quality`
  and `db-tests` jobs, so the FC-HCC properties and the AI advisory contract were ungated.
- **CI was red on `main`**: `bench/results/e1-cost.json` (a committed receipt) failed
  `prettier --check .`, which the `lint` job runs — and every other job `needs: lint`.
  Generated receipts are now excluded from formatting by policy (`.prettierignore`).
- **Docs were understating the repo** (52 routes / 9 ADRs while the spec had 66 paths and
  13 ADRs; `ARCHITECTURE.md` said 49 routes) and the README never mentioned the control
  loop at all — the flagship mechanism was invisible on the front page.

### Added (FC-HCC control loop — ADR-0010..0013)

- **OCPP 1.6 Smart Charging actuation path** (`apps/api/src/ocpp/smart-charging.js`):
  `SetChargingProfile` / `ClearChargingProfile` / `GetCompositeSchedule` dispatch
  with an **optimizer-independent safety envelope** — hard caps derive from the
  certified `grid_asset` hierarchy, never from the optimizer's output; a push that
  would violate a cap is rejected with a new error band **-20903
  ENVELOPE_REJECTED**, dead-lettered, and pinned by tests. Profile pushes are
  idempotent per (cp_id, decision_id), rate-governed at 6/min per charge point
  (429), and ack-correlated into an append-only audit table.
- **Grid electrical model (Oracle V007 + Timescale T003)**: `grid_asset`
  (SITE→PANEL/FEEDER hierarchy with enforced cap monotonicity toward the root,
  band -20902), `control_decision` (append-only, solver + bounds-hash provenance),
  `feasibility_certificate` (ISSUED/ACTIVE/ERODED/FAILED/MET state machine),
  `charging_profile_push` (idempotent audit), `dead_letter` (operator triage), and
  `meter_tick_enforcement` hypertable (scheduled vs actual kW per CP, 5-minute
  compliance cagg). Local store implements the identical contract (ADR-0005);
  Oracle mirrors write through with local-id authority.
- **FC-HCC control module** (`apps/api/src/control/`): estimator (per-vehicle
  energy/acceptance state from sessions + readings), worst-case certifier,
  deterministic merit-order LP surrogate (site/CP caps, deadlines, certified-floor
  priority), OCPP profile compiler, and margin-erosion replan trigger with
  hysteresis. Per-site control mode OFF/ADVISORY/ENFORCED (default OFF; ENFORCED
  requires an ACTIVE site cap). Control REST surface under `/api/v1/control/*`,
  `/stations/{id}/grid-assets`, `/ops/dead-letters` — covered by the OpenAPI drift
  gate.
- **Two-person rule on cap reductions**: a grid-asset cap REDUCTION starts PENDING
  and requires a second, distinct ADMIN approval (self-approval rejected, -20901).
- **Simulator profile compliance (ADR-0012)**: simulated charge points honor
  `SetChargingProfile` (metered kW = min(natural, profile limit)) and can be
  impaired (`--impair noncompliant`) so the compliance verifier has an honest
  adversarial case.
- **Bench E1/E2 with pre-registered protocol (ADR-0013)** (`bench/e1-cost.js`):
  FC-HCC vs uncontrolled vs static-cap over 20 seeds with paired arrival streams;
  total cost = ToU energy + β·peak (β=10 $/kW, stated assumption). First receipt:
  mean total cost 104.25 (FC-HCC) vs 104.83 (static-cap) vs 373.59 (uncontrolled),
  peak 10 kW capped on all seeds, 20/20 + 20/20 acceptance. Results committed to
  `bench/results/e1-cost.json` with environment block.
- **Control-loop test suite** (`apps/api/test/control.js`, 9 pins): envelope never
  exceeded by compiled profiles; cap monotonicity; worst-case certificate refusal
  - legal lifecycle; ENFORCED actuation frames vs ADVISORY silence; push
    idempotency; rate governance; dead-letter dedupe/resolve; compliance-driven
    certificate erosion + replan.

### Fixed

- **BUG-049 tests shipped red: `MIRROR_SEQ_TABLES` was not exported.** The
  BUG-049/049b regression tests import `MIRROR_SEQ_TABLES` from
  `src/db/oracle.js`, but the new export line only carried
  `fromMirrorInsertError` + `realignMirrorSeq` — the suite crashed with
  `TypeError: Cannot read properties of undefined (reading 'app_user')` before
  BUG-049b could run. Export added; both tests now pass against the real site
  config (counter clamp + wallet/audit re-key exercised as production runs
  them). Formatting of `apps/api/test/run.js` restored to pass the
  `format:check` gate.

### Changed (apps/web — pre-redesign accessibility/SEO pass, folded into the 1.6.0 redesign)

- **Fonts self-hosted via `next/font`** (Inter, Space Grotesk 500/700,
  IBM Plex Mono 400/500 — same faces/weights as before). Removes the
  render-blocking fonts.googleapis.com CSS round-trip and the second
  fonts.gstatic.com fetch; fonts are now preloaded same-origin woff2 with
  metric-compatible fallbacks. CSP tightened accordingly: `style-src` and
  `font-src` no longer allow the Google font origins.
- **Accessibility (WCAG 2.4.1/2.4.7/1.3.1):** skip-to-content link, primary
  nav gets `aria-label="Primary"` + `aria-current="page"` on the active link,
  brand is a real link, and the five invalid `<a><button>` nestings (home
  CTAs, discover cards, AuthGate login CTA) became `Link className="btn"` —
  one tab stop each, client-side navigation preserved. `Line`/`Heatmap`/
  `CorridorMap` SVGs expose `role="img"` + programmatic labels.
- **SEO:** `metadataBase` (+ `NEXT_PUBLIC_SITE_URL`), canonical, Open Graph
  site/url, plus generated `/robots.txt` and `/sitemap.xml` routes (static
  routes only — dynamic auth-scoped views excluded by design).

## [1.5.1] — 2026-09-08

### Fixed

- **BUG-048 (durable engine, latent crash): interleaved Oracle mirror failures
  could GROW an undo array back and crash the ack route.** The write-through
  adapter's undo paths rolled back appended rows with `arr.length = savedLen`;
  if two mirrors failed around a shared snapshot (A appends 2 → B captures → A
  fails and truncates to its snapshot → B fails and sets the length back to its
  own later snapshot), the array was left with sparse holes. Every later
  `outbox.find(...)` visited `undefined` and `/internal/outbox/ack` 500'd
  forever — observed live on the compose stack (worker acks failing, outbox lag
  stuck). All rollback sites now use `truncateTo`, which only ever shrinks
  (clamps to the saved length, never resurrects a hole; rows appended by other
  writers after the snapshot are kept — the correct at-least-once behaviour).
  Regression: `apps/api/test/run.js` BUG-048 drives two interleaved failing
  mirrors through the REAL exported `truncateTo` and asserts zero sparse holes
  (red against the pre-fix assignment), plus BUG-048b pins `/internal/outbox/ack`
  as 200 + idempotent for unknown/replayed/empty id batches.

### Added

- **compose forwards `RATE_LIMIT_OFF`** so DB-backed k6 load runs
  (`bench/README.md` experiments 1/2/5) can disable the 60 req/min throttle
  without editing compose (the middleware toggle already existed; the env was
  not plumbed through the `api` service).

## [1.5.0] — 2026-09-07

### Added

- **AI advisory platform (`apps/ai`, ADR-0008) on the 8× A100 host.** A FastAPI
  sidecar with a GPU-batched fleet demand simulator (15× vs CPU), a trained
  per-station demand forecaster evaluated against seasonal-naive + ridge baselines
  on a held-out tail (MLP 56.4 < ridge 63.1 < naive 73.8 MAE; the first honest run
  shipped `beats_naive: false` before a target-normalization fix), a deterministic
  smart-charging LP (measured: stays on CPU at CSMS scale), and a measured GPU
  allocator (least-loaded pick + file-lock quota + utilization receipts; no K8s by
  design). API surface: `/ai/forecast`, `/ai/anomalies`, `/ai/optimize` — RBAC +
  operator station scope enforced BEFORE the sidecar, `advisory: true` on every
  response, audit-logged, `503 AI_UNAVAILABLE` degradation (6 JS contract tests +
  8 pytest; GPU smoke opt-in). Docs: `docs/ai-platform.md`.

### Fixed

- **BUG-039 (B2G-013b, authz): starting WITHOUT reservationId hijacked RESERVED
  connectors.** `startSession` allowed `RESERVED` with no reservation id — omitting
  the field converted another driver's window (OCPP `StartTransaction` and REST
  `/sessions/start` both). Rule now: a RESERVED connector converts only for the
  owner of a BOOKED window on it (explicit id or owner-adoption for the OCPP idTag
  flow); everyone else gets 409 `RESERVATION_MISMATCH` and the window is untouched.
- **BUG-040 (robustness): an oversized OCPP frame crashed the whole API.** The
  gateway had no socket `error` handler; a >maxPayload frame emitted an unhandled
  `error` event and took the process down. Frames are now capped at 256 KB (ws
  default was 100 MiB ⇒ ~1 GB/s parse load per malicious CP) and socket errors
  clean up via the close path. Regression: `gateway-close.js` t4.
- **BUG-041 (durable engine, latent P1): register published `pub(Promise)` under
  `STORE=oracle`.** `routes.js` never awaited `store.createUser`, whose Oracle
  mirror wrapper (BUG-038) is promise-shaped — the durable register response was a
  garbage user + a `sub: undefined` JWT. All `createUser` call sites now await;
  regression test 27 pins promise-shape parity.
- **GAP-002 (provisioning): `POST /admin/charge-points` created NO connector.** A
  standalone-provisioned CP could never charge (reservations 404'd "unknown
  connector"), diverging from `provisionStation`'s default. Same default now: one
  TYPE2/22 kW connector unless `connectors[]` is given.
- **BUG-043 (contract parity): the Oracle packages raised `ORA_20503`-style codes
  while the local store throws `OVERLAP`/`TICK_REJECTED`/… — callers, routes and
  tests key on the canonical names, so the durable engine and the local profile
  disagreed on the error contract.** `fromDriver` now restores the canonical code
  from the package number via an explicit `ORA_CODE_BY_NUM` table (mirror of the
  store's own ORA table; both keyed to the `RAISE_APPLICATION_ERROR` numbers in
  V003, with a comment demanding they stay in sync). Unknown numbers keep the
  `ORA_XXXXX` fallback; already-normalized errors pass through untouched.
  Regression test in `apps/api/test/run.js`.
- **BUG-044 (boot race, P1): the Oracle upgrade ran while the socket was ALREADY
  accepting.** Requests in the hydration window wrote local-only ghost rows
  (register → user missing in Oracle, invoice → `billing_pkg` later 500'd) and the
  STORE=oracle CI step attached the adapter MID-SUITE at a nondeterministic test
  boundary. `server.listen` now awaits the store upgrade (attached or
  local-fallback) before binding the port — the durable engine is armed before the
  first request can arrive, in tests and in compose. Regression test in
  `apps/api/test/run.js`; the ordering itself is exercised by the STORE=oracle
  suite against a live Oracle.
- **BUG-045 (durable engine, exposed by BUG-044): session STARTS were local-only.**
  REST `/sessions/start` and OCPP `StartTransaction` never reached Oracle — the
  first wrapped call on a fresh session 500'd `ORA-01403` (no data found).
  `db/oracle.js` now wraps `startSession` with `charge_session_pkg.start_session`
  (local-first validation incl. B2G-013b owner-adoption; the package only sees
  validated starts) and remaps the read-cache to the durable id when the counters
  diverge (a failed mirror consumes an Oracle IDENTITY value — the remap makes it
  harmless). Red→green against a live Oracle.
- **BUG-046 (durable engine, exposed by BUG-044): the demo pre-seed poisoned the
  Oracle-hydrated read-cache.** `seedStore` ran before the upgrade and `hydrate()`
  is additive, so 60 ghost demo sessions + their meter readings survived — every
  real tick on a fresh session read `{deduped:true}` and never flipped
  PREPARING→CHARGING. With `ORACLE_HOST` set the store now starts empty, hydrates
  to exactly what Oracle owns, and seeds only when the DB is genuinely empty (the
  rule `getStore` already documented).
- **BUG-047 (durable engine, exposed by BUG-044): admin hardware writes were
  local-only.** `POST /admin/stations`, `POST /admin/charge-points` and
  `PATCH /admin/stations/:id` never reached Oracle — the first reservation on a
  provisioned connector 500'd `ORA-01403` (no connector row). All three are now
  store methods mirrored with explicit local ids (BUG-038 pattern); the routes
  await them (BUG-041-class promise-shape) and the mirror preserves the local
  return shape. `station.address_line` now defaults to a non-empty sentinel
  (`''` is NULL in Oracle, violating NOT NULL).
- **Seed + invariants-runner honesty fixes.** The Oracle seed funded two wallets
  with no `wallet_ledger` rows (INV-2 failed on a fresh DB) — ledger rows added.
  `test/sql/run-invariants.js` split its SQL on ALL `;` — the header comment
  carries one, so the oracle gate silently fell back to local checks on every run;
  it now strips full-line comments first and resolves `oracledb` from the hoisted
  root or `apps/api/node_modules`. The real SQL runs and gates CI.

### Changed

- **PERF-002: Argon2id moved off the event loop for HTTP auth.** Login verifies and
  register hashes via the sidecar's async (thread-pool) API; the sync forms remain
  for seeds/store-internal use. Motivation: the 100-charger connect-storm soak
  showed synchronous ~29 ms KDF burns freezing OCPP frame handling.
- **PERF-004: METER_REGRESSION check is O(1) per tick.** `recordTick` scanned ALL
  readings per tick (quadratic across a concurrent fleet); a per-session max-meter
  index seeded lazily from hydrated rows replaces it. Measured: ingest 21,739 →
  **42,553 ticks/s** on the same bench.
- **PROTO-002/003 (OCPP correctness):** the 10 msg/s rate-limit CALLERROR now
  carries the offending message's uid (was `'0'`), and `StopTransaction` on a
  never-charged (PREPARING) session ends `CANCELLED` with a normal CALLRESULT
  (was: `InternalError` from an ILLEGAL_TRANSITION). Regression: `gateway-close.js`
  t5/t6.
- **Simulator fleet mode:** `--provision` builds N real charge points via the admin
  API (a burst of N must mean N connectors — the old flow mapped N flows onto 16
  seeded connectors and the one-socket-per-CP guard rightly killed duplicates), and
  the sim's OCPP tag is the sim driver's own `TAG-<uid>` (hardcoded `TAG-1` was
  user 1). `--ramp-ms` staggers cold connects. Receipt: **100/100 provisioned
  fleet, 0 timeouts, 0 errors** (was 7+ timeouts at 100 simultaneous).- **RESIL chaos tests (relay):** API-down accumulate/backoff, ack-failure replay
  dedupe (crash-after-append never duplicates), and recovery drain are pinned by
  three new worker tests using injected failure seams (`relayOnce({fetchImpl,
outFile})`); the real mirror is never touched by tests.
- **Deps: `pg` promoted to a direct dependency of `@volthub/api`** (was optional /
  transitive). The worker's Timescale relay (`relay-timescale.js`) loads `pg` and
  ships in the api image (`apps/api/Dockerfile`), so `npm ci` must install it — the
  compose worker failed on a missing `pg` after a clean `npm ci`.

- **SEC-013: Argon2id password hashing implemented (the documented production target).**
  `hashPassword` now emits standard Argon2id PHC strings (m=19456 KiB, t=2, p=1 — the
  OWASP-recommended baseline) via `@node-rs/argon2` (prebuilt binaries, no node-gyp,
  Node ≥10 so the 20/22 CI matrix stays honest). `verifyPassword` accepts both the new
  format and the legacy `$scrypt$…` shape, so hydrated durable rows and old seeds keep
  logging in — no data reset. Malformed/garbage stored hashes fail closed without throwing.
  The Oracle seed's demo hashes were regenerated as Argon2id; the SEC-011 dummy pad uses
  the same parameters, so unknown-email timing parity holds (re-measured ≈20 ms both paths).
  Regression-gated by `TEST-SEC-ARGON2-1` (16 security tests, all green).

### Fixed

- **BUG-031 (authz): operator cancel + remote-start ignored station scope.**
  `POST /reservations/:id/cancel` accepted any operator for any booking, and
  `POST /sessions/remote-start` gated on role only — an operator assigned to station A
  could cancel bookings and drive chargers on station B. Both now enforce the same
  `stationScope` contract as `PATCH /sessions/:id/state` and `requireOwned` (scope
  checked in the route, re-asserted in `cancelReservation` for direct store callers).
  Regression tests 20/21 assert 403 `OUT_OF_SCOPE` out of scope and success/`CP_OFFLINE`
  in scope.
- **BUG-032 (input): `/me/wallet/topup` crashed on non-numeric bodies.**
  `Number(req.body.amount)` on `"lots"`/`undefined` is `NaN`, which slipped past the
  store's `amount > 0` guard as a 500. The route now returns 422 `INVALID_AMOUNT` for
  non-finite/non-positive amounts (per-transaction cap unchanged, still enforced in the
  store). Regression test 23.
- **BUG-033 (input): admin user + charge-point creation accepted garbage.**
  `POST /admin/users` took any `role` string (Oracle CHECK allows DRIVER/OPERATOR/ADMIN)
  and any email; `POST /admin/charge-points` took any `ocpp_identity` (which is embedded
  in the gateway's `/ocpp/:identity` URL routing) and any `auth_secret`. All four fields
  now validate and fail as 422 with the same codes `@volthub/shared` uses. Note: this
  also makes `full_name` required on admin user creation, matching Oracle's NOT NULL.
  Regression tests 24 + provision-flow assertions.
- **BUG-034 (parity): `PATCH /admin/stations/:id` accepted any status string.**
  Oracle's `station.status` is CHECK-constrained to ACTIVE/INACTIVE and the web console
  flips exactly those two; the local store accepted anything. The route now mirrors the
  schema (422 `INVALID_STATUS` otherwise). Regression test 25.
- **BUG-035 (info-leak): logout revealed token validity.**
  `POST /auth/logout` answered 200 `{ok:true}` for a valid token (revoking the family)
  but 401 `BAD_REFRESH` for an unknown one — an oracle for which refresh tokens exist.
  Logout is now uniformly 200 `{ok:true}` regardless of token validity (idempotent,
  uninformative); the security suite gained TEST-SEC-LOGOUT-1.
- **BUG-038 (coherence): the Oracle adapter mirrored only 6 of the money-path writes.**
  `db/oracle.js` wrapped `createReservation`/`transition`/`recordTick`/`billSession`/
  `payInvoice`/`expireStale` — but NOT `createUser`, `topup` or `cancelReservation`. A user
  who registered after boot existed only in the local Map, so their first reservation hit
  Oracle's FK (`reservation.user_id → app_user`) and 500'd; wallet top-ups never reached
  Oracle (so `billing_pkg.pay_invoice` would later 402 on an empty durable balance); a
  cancelled booking resurrected as BOOKED after restart+rehydrate. All three writes are
  now write-through with explicit local ids (V001 uses IDENTITY BY DEFAULT ON NULL so
  mirrored rows carry the local id) and undo-on-failure — a failed mirror leaves no ghost
  identity, balance or booking. The compose demo path (register → reserve) and CI's
  STORE=oracle step now exercise this directly. Exposed by new regression test 20.
- **BUG-036 (drift): the request throttle kept its own copy of the dev JWT secret.**
  `middleware/security.js` hardcoded `'dev-only-32-byte-secret-0123456789'` as the
  verify fallback instead of importing `secret()` from `middleware/auth.js` — a future
  change to the dev default would silently desync the two verifiers. Now imports the
  single source of truth.
- **BUG-037 (data-minimization): station active-session feeds over-shared.**
  `GET /stations/:id/sessions/active` returned every active session (with `user_id` and
  `id_tag`) to any authenticated caller, and `GET /sessions/active/:ref` did the same for
  a single connector — despite docs saying "driver sees own scope". Drivers now see only
  their own sessions in the station feed; the connector probe returns a minimized payload
  (state + timing only) to non-owners; operators are station-scoped. Regression test 22.
- **BUG-030 (authz): station analytics ignored operator station scope.**
  `GET /stations/:id/analytics` was `roles('OPERATOR','ADMIN')` only — an operator
  assigned to station A could read station B's revenue, energy and fault counts, while
  every other operator path (`PATCH /sessions/:id/state`, `requireOwned`) enforces
  `stationScope`. Revenue is exactly the data the scope exists to protect. Regression
  test 19 asserts 200 on the assigned station and 403 `OUT_OF_SCOPE` elsewhere.
- **BUG-029 (integrity): reviews could target nonexistent or foreign sessions.**
  `POST /sessions/:id/review` accepted any session id — a driver could rate a session
  that does not exist (404 now) or belongs to someone else (403 for drivers now;
  Oracle's FK already enforced existence, ownership is app-level in both engines).
  Station ratings can no longer be skewed by fabricating sessions. Regression
  test 15 covers both paths.
- **BUG-028 (authz): `POST /invoices/:id/pay` skipped the ownership guard.**
  `GET /invoices/:id` enforces `requireOwned(store, 'invoice')`, but the pay route did
  not — any driver could settle (and flip the state of) another driver's invoice with
  their own wallet. The pay route now runs the same guard (ADMIN bypasses; OPERATOR
  must be in station scope). Regression-gated in `apps/api/test/run.js` test 9.
- **BUG-027 (web): Discover's 15 s live-poll ran on a stale closure.** The `setInterval`
  callback captured the first render's `q`/`std`/`sel` state, so polling always replayed
  the initial search filter and — worse — re-selected the first station on every tick,
  undoing whatever the operator had clicked. The poll now reads the latest values through
  refs; initial-load-only auto-select behaviour preserved.
- **BUG-026 (provisioning): newly provisioned charge points reported ONLINE before ever
  connecting.** Both provisioning paths (`provisionStation` and `POST /admin/charge-points`)
  seeded `status: 'ONLINE'`, so `volthub_ocpp_online`, the operator dashboard and the
  CorridorMap dots counted chargers that had never opened an OCPP socket. New CPs now
  start `OFFLINE`; the gateway flips them on the first accepted socket (the one already
  documented contract). Regression-gated in `apps/api/test/run.js` test 16.
- **BUG-025 (security middleware): the login-throttle bucket map leaked.** The
  BUG-015 idle sweep evicted stale buckets from the per-user/per-IP throttle map
  but never from the per-IP login map (`loginWindows`), so buckets for one-shot
  or scanner IPs accumulated forever on a long-lived process. The sweep now
  trims both maps. Regression-gated by `TEST-SEC-SWEEP-1` in
  `apps/api/test/security.js` (stale buckets in BOTH maps must be evicted).
- **BUG-024 (OCPP): a CSMS restart silently swallowed in-flight sessions' meter data.**
  The gateway's per-session MeterValues sequence counter (`seqByTx`) was memory-only
  while sessions are durable (Oracle + hydrate on boot). After a restart, the counter
  restarted at 1 and every replayed `seq_no` hit the store's idempotent dedupe
  (`{deduped:true}`) — ticks were dropped without error until the counter caught up
  with the pre-restart max, understating kWh and billing on stale meters. The gateway
  now recovers the cursor from the persisted readings on first sight of a session
  (logs `ocpp tick cursor recovered after restart`). Regression-gated by
  `gateway-close.js` test 3 (cursor cleared + socket recycled mid-session; validates
  all three ticks persist and the post-restart tick lands at the recovered seq).
- **Docs truth pass** — every count in prose now matches what the code ships:
  REST surface is **49 paths / 53 operations** (was written as 48/52 in the
  README, docs map, docs site and web KPI), the Oracle schema is
  **29 relations** (25 was stale since `refresh_token` + `idempotency_key`
  joined `V001`; masterplan §10.1 arithmetic reconciled), `V001` carries
  **12 indexes** (+2 FK-pair indexes from V006, now also listed in §10.5),
  `invariants.sql` defines **11 CI-gated checks** (was "7"), and the docs-site
  stat counts CI correctly at **6 jobs**. Masterplan §10.2 now documents the
  two previously missing relations (`IDEMPOTENCY_KEY`, `REFRESH_TOKEN`) in the
  same notation as the rest. `CITATION.cff` points at v1.4.0 (tag + commit)
  instead of v1.3.0. Note: `docs/architecture-hero.png` still renders the
  previous 25-relation diagram — re-render it from `diagrams/architecture.mmd`
  when an image toolchain is available.
- Web console homepage KPI now reads 29 relations / 7 PL/SQL packages (the
  "25 rel / 6 packages" card predates the SEC-012/B2G-014 schema additions).
- CHANGELOG: `[1.3.0]` date corrected to 2026-09-05 (the tag's actual date).

## [1.4.0] — 2026-09-05

### Added

- **httpOnly refresh cookie + logout (SEC-012, closes the tracked P2)**: login/register/
  refresh set `vh_rt` as an **httpOnly, SameSite=Lax cookie scoped to `/api/v1/auth`**
  (`Secure` in production); `POST /auth/logout` revokes the refresh **family** server-side
  and clears the cookie (audited as `LOGOUT`). The JSON body field remains for non-browser
  clients. CORS upgraded to explicit-origin allow-list + `credentials: true`. Web logout now
  calls the API (best-effort) before dropping the local token. Regression-gated by
  `TEST-SEC-COOKIE-1..4` (13 security tests total, all green).
- **Flagship cross-link**: README footer now points to [Q-Trust](https://github.com/humoge7502/q-trust)
  — the two projects share one receipts-first discipline.
- Benchmarks re-run post-SEC-012 (same hardware): race invariant intact (exactly 1×201 +
  19×409), auth-path overhead unchanged. Raw: `bench/results-local.json`; tables in `docs/perf.md`.

## [1.3.1] — 2026-09-05

### Added

- **Publishable REST contract**: `docs/openapi.json` — the full OpenAPI 3.0 spec
  (48 paths / 52 operations) captured from the live `/api/v1/docs` endpoint and
  committed as a static artifact, so the API surface is reviewable without
  booting the stack; the CI drift gate keeps it honest against routes.js.
- **Community-health complete**: `CODE_OF_CONDUCT.md` (precise, honest, useful —
  receipts bar applies to conduct too), `SUPPORT.md` (routing table with honest
  response expectations), `CITATION.cff` (repo is now citable; GitHub renders a
  **Cite this repository** button), and `.vscode/extensions.json` recommending
  the actual toolchain (eslint/prettier/mermaid/Oracle dev tools/rest-client).
- README docs map + `docs/README.md` index the new contract artifact.

## [1.3.0] — 2026-09-05

### Added

- **Coverage receipts**: `npm run coverage` (c8, V8 instrumentation, `--all`
  over `apps/*/src` + `packages/*/src`) and a 6th CI job publishing line
  coverage to Codecov. Informational by policy (`codecov.yml`) — the badge is
  a receipt, not a target; DB-backed suites stay in `db-tests` on purpose.
  Local: `npm install` then `npm run coverage` (text + lcov + json-summary).
- **Pages via Actions**: `pages.yml` deploys `docs/` as a Pages artifact
  (Settings → Pages → Source: GitHub Actions), with a lean-site budget check.
- **Community kit**: full `CONTRIBUTING.md` (project map, two dev profiles,
  the 10-rung testing ladder, ground rules, ADR-first changes, release path);
  `greetings.yml` first-contact replies routed to the docs that matter;
  Discussions templates for `ideas` (trade-off required) and `q&a`
  (what-you-already-read required).
- **Visual identity refresh** (electric indigo): README header banner,
  re-rendered `architecture-hero.png` (now shows the 6-job CI pipeline) and
  `social-preview.png` — all real renders, no third-party banner services.

### Changed

- **oracledb 6.10.0 → 7.0.1** (the last deliberately-deferred upgrade): merged
  after a fully-green db-tests run against real Oracle 23ai — the exact gate the
  hardening report set (no blind driver bumps without DB-backed CI).
- `ci.yml` push trigger scoped to `main` so `v*` tag pushes don't re-run the
  whole 6-job matrix (the tag-driven `release.yml` already re-verifies).
- README: image-first header, Codecov badge, stats row and CI row updated to
  6 jobs; Quickstart gains the coverage rung.

## [1.2.0] — 2026-09-05

### Repo / presentation (GitHub pack)

- **README v2**: badge row (ci · release · OpenSSF Scorecard · Ask DeepWiki ·
  node 20|22 · Oracle · TimescaleDB · license · docs site), "New here?" reading
  paths, route/engine/package/ADR/CI/CVE stats row, "Stack, and why" trade-off
  table, mermaid system diagram, and a docs map.
- **GitHub Pages one-pager** at `docs/index.html` (deploys from `main` + `/docs`)
  and a 1280×640 **social preview** `docs/social-preview.png`.
- **YAML issue forms** (bug / feature / security-routing `config.yml`) replace the
  old markdown templates; `.gitattributes` keeps the language bar honest.
- **Tag-driven `release.yml`** (verify → GitHub Release with CHANGELOG notes) and
  **OpenSSF `scorecard.yml`** (weekly + on push, SARIF → Code Scanning).
- Profile README published at `humoge7502/humoge7502`.

### Security (HARDEN-2026-09)

- **Zero known CVEs across both lockfiles**: express 4.19 → 5.2.1 (DoS CVE
  chain GHSA-4mjr-xmp4-gh2g closed), Next 14.2.5 → 16.3.4 + React 19 (framework
  CVE cluster + postcss chain closed). `npm audit` is now a CI gate on both
  lockfiles (`security` job, 5-job pipeline).
- SEC-011: login no longer leaks account existence by timing — unknown emails
  are verified against a fixed dummy scrypt hash (measured ≈42 ms both paths,
  gap 0 ms across 3 sample pairs). Regression-gated in `apps/api/test/security.js`.
- SEC-010: `x-powered-by` framework fingerprint removed; proxy trust is now
  opt-in via `TRUST_PROXY` (BUG-023) so the documented Caddy deploy profile
  cannot collapse the per-IP login throttle into a platform-wide outage.

### Changed

- **Platform toolchain**: eslint 8 `.eslintrc` → eslint 10 flat config
  (`eslint.config.js`; stricter gate immediately caught an unused catch binding
  and a never-read assignment); pino 9 → 10.3.1; Node 22 LTS images with a
  Node 20/22 CI matrix keeping `engines >=20` honest; checkout/setup-node v7;
  concurrency `cancel-in-progress`.
- **Web**: Next 16 + React 19 — dynamic-route pages migrated from sync `params`
  props to `useParams()` (the `/stations/:id` + `/session/:id` routes were
  verified in a real browser, zero page errors).
- `scripts/check-openapi.js` uses the `app.router` getter (Express 5 removed
  `app._router`) — the OpenAPI drift gate would otherwise have silently zeroed.
  Re-verified: spec=48 routes~52, no missing paths.

### Fixed

- BUG-021: a reconnecting charge point's stale socket deregistered its live
  successor and marked the charger OFFLINE — the gateway close handler now only
  clears the registration it owns. Regression suite `apps/api/test/gateway-close.js`
  was validated to catch the bug (unguarded handler → red, re-applied → green).
- BUG-022: worker/relay HTTP calls were unbounded — a hung API could freeze the
  telemetry pipeline. Every call now carries `AbortSignal.timeout(5s)`.
- No graceful shutdown anywhere: the API now drains on SIGTERM/SIGINT (stop
  accepting, close OCPP sockets, 10 s failsafe) and the worker stops between 2 s
  cycles; compose services gained `stop_grace_period` above the failsafes and
  `restart: unless-stopped`.

### Added

- Worker now syncs Timescale `station_map` from `GET /internal/station-map` on
  every loop (masterplan §26.5, previously unimplemented): Oracle-owned station
  metadata denormalized for query-time cagg enrichment, so `v_tick_1m_enriched` /
  `v_tick_1h_enriched` and the Grafana per-station dashboard have data in prod.
  Relay unit tests (`apps/worker/test/relay.test.js`) wired into `npm test` and
  CI; e2e verifies `station_map` is populated by the live worker.
- The API Dockerfile never copied `apps/worker` (compose runs the worker from the
  same image), so the worker silently exited in the compose stack — B2G-001's
  relay was never live in e2e. The image now ships `apps/worker`.
- (Superseded in HARDEN-2026-09 below: actions are now at v7 with a Node 20/22
  matrix — see the Security/Changed sections above.)

### Fixed (migrations were never run end-to-end — "CI partly theater" closed)

- `db/oracle`: V001 now owns the `cp_id`/`connector_no` FK pair so V002/V003
  compile on a fresh DB (V005's guarded ALTERs no-op for fresh runs, still
  repair legacy DBs).
- `db/oracle`: `audit_log.old_value/new_value` dropped their `CHECK (IS JSON)`
  — `audit_pkg.log` writes plain text/NULL diffs, so the seed's tariff and
  package audits raised ORA-02290; V006 drops the constraint on legacy DBs.
- `db/oracle`: `maintenance_pkg` now sets the `pkg:` `CLIENT_IDENTIFIER` the
  V004 connector guard allow-list requires (seed fault story raised ORA-20801).
- `db/oracle/seed`: COMMIT per story (autonomous audits self-deadlocked a
  single giant transaction with ORA-00060); fixed an illegal scalar subquery
  in the fault story's procedure argument.
- `db/oracle/V004`: least-privilege role bootstrap now guards for the missing
  `CREATE ROLE` privilege on the schema-owner migrate account — one note
  instead of 90 ORA lines when skipped; full grants when run privileged.
- `db/timescale/T002`: continuous aggregates can only query one hypertable —
  rewritten join-free (P2V-01) with `MODE()` replaced by per-state `FILTER`
  counts + `v_state_1m` (P2V-02); enrichment moved to query-time views
  `v_tick_1m_enriched`/`v_tick_1h_enriched`.
- `scripts/migrate.sh`: Oracle migrations exec sqlplus inside the running
  container (never a silent skip via `docker run`), and both Oracle and
  Timescale paths now fail loudly when a migration errors.
- CI: the local-store suites (contract/race/security/xlayer) blank
  `ORACLE_HOST` so they can't nondeterministically attach the Oracle adapter
  mid-run; `db-tests` adds a Timescale cagg-refresh smoke (closes P2V-01/02 on
  every push); the e2e job provisions DBs via `scripts/migrate.sh` (initdb
  mounts hid the Timescale image's setup scripts and ran `queries.sql`) and
  waits for stable Oracle connects before migrating.

## [1.1.0] — 2026-09-05

### Added & fixed (Audit Round 3 — B3G register + verification kit)

- ADR-0006 implemented via `V006__fk_native.sql`: connector linkage is now
  FK-native (`cp_id`, `connector_no` pair written by the packages, trigger
  derivation retired); D-02 `start_minute`/`end_minute` VIRTUAL columns +
  `uq_band_slot_minute`; invariant 11 gates the pair (NULL/dangling) on both
  engines; local store + Oracle hydrate write the pair natively.
- B3G-001: operator `RemoteStartTransaction` (allow-listed `TAG-<uid>`) with
  RemoteStop parity; gateway pino log call fixed (method-bound `this`).
- B3G-005: orphaned-invoice total guard — non-admins get 403 when an invoice's
  session no longer exists.
- OCPP remote-command contract suite (`apps/api/test/ocpp-remote.js`, 2 tests)
  wired into `npm test` and CI `quality` + `db-tests` jobs.
- Bench harness (`bench/run-local.js`, k6 contention/discovery scripts) + measured
  tables in `docs/perf.md`; `docs/verification.md` receipt discipline added.
- Fix (web): CSP hydration bug — `default-src 'self'` blocked Next's inline RSC
  bootstrap so the console never hydrated in dev **or** prod (verified via
  Playwright, React #423). `script-src` is now env-aware: `'unsafe-inline'`
  always, `'unsafe-eval'` dev-only.
- Evidence: real-pixel README strip + live OCPP GIF under `docs/screenshots/`
  with re-recordable tooling in `scripts/screenshots/` (self-contained deps).
- OpenAPI: service index `/` documented — drift gate reports zero notes.

### Fixed (Audit Round 2 — B2G register)

- B2G-001 (P0): full-stack compose demo now actually relays outbox events into TimescaleDB (worker `TS_HOST` env + `pg` in image + pinned Timescale tag).
- B2G-002 (P0): object-level authorization on `GET /invoices/:id`, `POST /sessions/:id/bill`, `POST /sessions/:id/remote-stop` (OWASP API1:2023).
- B2G-003 (P0): role gate on station analytics; manual fault reports no longer flip connector state.
- B2G-004 (P1): pay-parity — a failed wallet payment leaves the invoice DUE on BOTH engines (was: local mode bricked the invoice as FAILED).
- B2G-005 (P1): Oracle hydrate covers transactional tables; outbox acks now durable in Oracle.
- B2G-006 (P1): Timescale sink dedupe key aligned with the outbox (same-second ticks no longer dropped).
- B2G-013 (P1): session start verifies reservation ownership + connector match.
- B2G-010 (P1): JWT algorithm pinned; login-tier rate limit; scope-check NaN fixed.
- B2G-014 (P1): Idempotency-Key backed by the `idempotency_key` table under `STORE=oracle`.
- B2G-007/008/011/012 (P2): dead code removed; docs truth pass (SECURITY/README/ADR-0003); sargable view joins; band resolver determinism; lint + community files.

## [1.0.0] — initial two-engine build

- Oracle 23ai OLTP: 25-relation schema, 7 PL/SQL packages, connector guard, least-privilege role.
- OCPP 1.6J gateway (Security Profile 1) + 5-scenario simulator fleet.
- TimescaleDB telemetry: hypertables, hierarchical caggs, compression, retention; outbox relay.
- Next.js "Grid Current" console; 3-job CI with Oracle + Timescale service containers.
