# VoltHub CSMS — Final Report (2027-01-01 session)

**Directive:** "VoltHub — Autonomous Company-Building Master Directive" (30 sections).
**Baseline:** `main` @ `5f83d0c` (v1.8.1). **Delivery branch:** `fix/audit-remediation-enterprise-layer`
(**code commit `60de64d`** + this documentation commit). Everything is committed on the
branch; **pushed to the branch only** — main is untouched and no PR was opened (needs the founder's
approval).

> Evidence rule: this report distinguishes what was **run** (with command + result),
> what is **written** (docs/models), and what is **blocked externally**. No customer,
> certification, deployment or transaction is claimed.
>
> **Superseded snapshot:** this is the earlier 2027-01-01 session report. Counts and
> scope have since moved (enterprise 11 checks, 10 OCPP 2.0.1 tests, 35 `page.js`
> routes / 39 routes built, 100–10k charger scale bench, OCPP 2.0.1 gateway live).
> `docs/FINAL_REPORT.md` is the current state of record.

---

## A. Executive summary

**What VoltHub is now.** An open CSMS whose claims are receipted: OCPP 1.6J gateway,
two-engine Oracle/TimescaleDB architecture with an in-transaction outbox, a deterministic
optimisation control loop (certify → plan → actuate → verify) with published benchmark
receipts, an advisory AI sidecar, and an 18-route Next.js operations console. On top of
that baseline this session added:

1. **Security remediation** — 10 of the 24 findings from the 2026-10-25 audit were still
   open in code and are now **fixed with regression tests** (AUD-01, 02 mitigation, 05,
   07, 09, 10, 13, 14, 16, 22, 24), plus a dependency advisory (`ws` → 8.23.4) that had
   turned both lockfiles red. Security suite 19 → 22 checks; API 45 → 47; gateway 12 →
   13; wallet 14 → 15; oracle-adapter 4 → 5.
2. **Enterprise layer** (`apps/api/src/enterprise/*`, already in the working tree at
   session start and verified here): organisations/sites/invitations, a 21-permission
   RBAC matrix, API keys (sha256 at rest, revocable, `X-API-Key`), service accounts,
   subscriptions/usage/billing records, HMAC-signed webhooks, integration registry,
   exports, ROI engine, product analytics (demo/test/prod separated), Optimise what-if
   and a site-cap-bounded manual override. 11-check suite wired into `npm test`; Oracle
   `V013` + Timescale `T005` schemas; OpenAPI 82 → **104 paths**.
3. **Company packages** — threat model + AUD remediation ledger, ASVS/API-security
   mapping, regulatory applicability matrix, 8 counsel-review legal templates, IP
   register + generated SBOM (356 components) + licence inventory, an **editable
   formula-driven financial model (.xlsx)**, cap-table/exit model, investor package,
   acquisition-readiness package, commercial validation + ROI + onboarding/SLA docs,
   this report and `docs/EXECUTION_REGISTER.md`.

**What materially improved:** exploitable security findings closed; public credential
leak gone; production fails closed; money-path integrity (plan selection, payer identity,
stop register) enforced; data-subject export/erasure exists; enterprise surface exists;
the company has a concrete IP/licensing/regulatory map and a defensible financial model.

**What remains blocked (external):** real customers/pilots, hardware interop, OCA
certification, external pen-test, legal sign-off, contributor IP assignments, investor
or buyer conversations, production domain/TLS, and 9 residual audit items (see §J).

---

## B. Technical audit

| Area         | State after this session                                                                                                                                                                                                                                                                                            | Receipt                           |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Architecture | modular monolith (Express + OCPP gateway on :4000) + relay worker; two engines behind a store port; in-transaction outbox                                                                                                                                                                                           | `ARCHITECTURE.md`, ADRs 0001–0018 |
| Apps         | api, worker, simulator, web (Next 16, 18+ routes), ai (Python sidecar), packages/shared + ocpp-messages                                                                                                                                                                                                             | `apps/*`                          |
| Databases    | Oracle 23ai: V001–V013 (12→13 migrations), PL/SQL packages, no-DELETE role; TimescaleDB: T001–T005 hypertables/caggs/control/enterprise analytics                                                                                                                                                                   | `db/oracle`, `db/timescale`       |
| OCPP         | 1.6J core + Smart Charging + 10 awaited management commands; conformance statement; **2.0.1/2.1 not implemented**                                                                                                                                                                                                   | `docs/ocpp-1.6-conformance.md`    |
| Integrations | OpenAPI 104 paths, webhooks HMAC, API keys, exports, wallet rail (EIP-191), CarbonPilot (ADR-0017)                                                                                                                                                                                                                  | `apps/api/src/*`                  |
| Security     | 22 security tests; AUD ledger: 14 fixed/mitigated, 9 open (AUD-04, 11, 15, 17, 18, 19, 20, 21, 23); boot fails closed on published secrets/unreachable Oracle; `npm audit` 0/0                                                                                                                                      | `docs/compliance/THREAT-MODEL.md` |
| Performance  | E1b/E3/E6 optimisation benchmarks documented; k6 nightly CI; **no 100–10k charger benchmark suite**                                                                                                                                                                                                                 | `docs/perf.md`                    |
| Testing      | `npm test` exit 0: relay 14, API 47, security 22, rate-limit, xlayer, OCPP remote/commands, gateway 13, control 17, control-AES 6, carbon 8, wallet 15, oracle-adapter 6, ai contract 11, twin 12, enterprise 11, ocpp-v201 10, race, SQL invariants, OpenAPI drift+snapshot; Python pytest + k6 + Playwright in CI | verification log 2027-01-01       |

**Known technical debt (unchanged/added):** enterprise data is in-process (not yet
persisted through the Oracle adapter despite V013); SSO/MFA absent; single API process
(AUD-18); unbounded in-process telemetry arrays (AUD-17); audit log not hash-chained
(AUD-19); `TAG-<uid>` OCPP identity (AUD-04); access token in localStorage (AUD-20);
ToU band resolution TZ-dependent (AUD-11); outbox ack `LIKE` prefix (AUD-15);
`/metrics` unauthenticated (AUD-23 accepted).

---

## C. Feature completion matrix

Full matrix: **`docs/EXECUTION_REGISTER.md`** (engineering register REG-01…REG-29 +
30-section coverage). Condensed:

| Directive requirement               | Status                                                                | Evidence                                                                                                 |
| ----------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 5.1 Core CSMS                       | COMPLETE                                                              | tests + 104 OpenAPI paths                                                                                |
| 5.2 Optimise                        | COMPLETE (core + what-if/override)                                    | control/AES/twin tests; E1b/E6                                                                           |
| 5.3 Intelligence                    | PARTIAL                                                               | AI contract 11; forecast/anomaly/model card/drift/explain; health-score & predictive maintenance missing |
| 5.4 Enterprise                      | PARTIAL                                                               | enterprise.js 11/11; in-memory, DB tenancy/SSO/PSP missing                                               |
| 5.5 Integrations                    | PARTIAL                                                               | webhooks/API keys/exports; real adapters missing                                                         |
| 6 OCPP 2.0.1/2.1                    | NOT STARTED / BLOCKED (certification)                                 | 1.6J conformance statement only                                                                          |
| 7 Hardware safety                   | PARTIAL                                                               | caps/envelope/commands/audit; no live hardware                                                           |
| 8 Database                          | PARTIAL                                                               | V013/T005 exist, adapter wiring pending                                                                  |
| 9 Backend/API quality               | COMPLETE                                                              | validation, tracing, OpenAPI, rate limits, idempotency                                                   |
| 10 Frontend                         | PARTIAL                                                               | 18 routes + landing; enterprise/legal pages missing                                                      |
| 11 Security                         | PARTIAL                                                               | 10 AUD fixed this session; 9 residual; external pen-test pending                                         |
| 12 Performance                      | PARTIAL                                                               | E1b/E3/E6 + k6; scale benchmark missing                                                                  |
| 13 Testing                          | COMPLETE (core)                                                       | `npm test` exit 0                                                                                        |
| 14 DevOps                           | PARTIAL                                                               | compose dev/prod, CI; staging/backups/DR missing                                                         |
| 15–17 Commercial                    | PARTIAL (docs)                                                        | validation package, onboarding/SLA, ROI                                                                  |
| 18–22 Investor/legal/IP/acquisition | PARTIAL (docs + model)                                                | see §F–H                                                                                                 |
| 24 Documentation                    | COMPLETE                                                              | README/ADR + new compliance/legal/company docs                                                           |
| 27 Definition of done               | Software: most; commercial: partial; external validation: **not met** | §J                                                                                                       |

---

## D. Business readiness

- **Target segment:** small/mid CPOs (5–500 connectors), fleet depots, campus/workplace
  charging; OEM/white-label second.
- **Positioning:** "the open CSMS you can audit" — provable correctness + published
  pricing; measured optimisation receipts.
- **Packaging/pricing (published):** Garage free ≤10 connectors self-host; Network
  $12/connector/month; Grid $29/connector/month; Enterprise/OEM by order form.
- **Customer validation assets:** ICP/personas/journeys, discovery questionnaire,
  problem scoring, pilot proposal, technical evaluation questionnaire, case-study
  template, partnership/OEM licensing outlines — `docs/commercial/CUSTOMER-VALIDATION-PACKAGE.md`.
- **ROI capability:** `POST /api/v1/roi` (deterministic, double-count guard) +
  methodology and measurement rules — `docs/commercial/ROI-CALCULATOR.md`.
- **Onboarding/support:** 10-step onboarding, readiness checks, P1–P4 support model,
  SLA template — `docs/commercial/ONBOARDING-AND-SUPPORT.md`.
- **Not achieved:** any interview, pilot, customer, reference or payment.

---

## E. Financial model

`docs/company/VoltHub-Financial-Model.xlsx` (generated by `scripts/finance/build_model.py`;
sheets: README, Assumptions, Model, UnitEconomics, CapTable, Sensitivity) + summaries
`FINANCIAL-MODEL.md`, `CAP-TABLE-AND-EXIT.md`.

| Scenario (assumptions!) | 2027 rev | 2031 rev | 2031 EBITDA | 2031 GM | Funding need            |
| ----------------------- | -------- | -------- | ----------- | ------- | ----------------------- |
| Conservative            | $10.4k   | $302k    | $51k        | 93.2%   | $46.7k                  |
| Base                    | $36.9k   | $1.23M   | $281k       | 94.1%   | $0 (cash trough +$135k) |
| Aggressive              | $120.6k  | $6.39M   | $2.41M      | 93.9%   | $0 (cash trough +$519k) |

**Founder economics (US$1M objective):** with pre-seed $250k and seed $1.5M at the
illustrative terms (founder 64% fully diluted), a ~**$2.86M** exit yields $1M gross to the
founder under a 1× non-participating preference; $5M → $2.93M; $10M → $6.4M. Adding an
optional Series A ($5M at $20M pre) raises the threshold to ~$7.86M. These are model
arithmetic, not a valuation.

---

## F. IP and legal

- **LICENSE:** MIT — grants a licence, not ownership; cannot be retro-closed.
- **Contributors:** founder (3 identities, 85 commits), **Devesh Tiwari (15)**, **KanimozhiL16
  (3)**, dependabot — the two external contributors need signed IP assignments before any
  transaction.
- **SBOM:** `docs/ip/SBOM.json` (CycloneDX 1.5 shape, 356 components) + licence inventory
  (MIT 262, Apache-2.0 32, ISC 27, LGPL-3.0-or-later 10 via sharp/libvips, BSD, BlueOak,
  CC-BY-4.0, 0BSD, oracledb Apache/UPL).
- **Datasets:** Tennessee, Norway, Korea (CC-BY-4.0) with SHA-256 receipts in
  `apps/ai/reports/dataset.json`; model-weights redistribution to confirm.
- **Trademark/domain:** not searched/registered; repo lives on a personal account.
- **Legal templates (counsel review, unsigned):** founder/contractor IP assignment, NDA,
  contributor agreement, DPA, privacy policy draft, ToS draft, customer contract
  checklist — `docs/legal/`.
- **Regulatory:** `docs/compliance/REGULATORY-APPLICABILITY.md` — DPDP Act 2023 + Rules,
  CERT-In 6-hour/180-day directions, IT Act/SPDI, RBI payment/PPI considerations, GDPR,
  PCI (out of scope by design), MoP/BIS/CEA EV-charging & safety, OCPP/OCA status.
  **No compliance or certification is claimed.**

---

## G. Investor package

`docs/company/INVESTOR-PACKAGE.md`: executive summary, product, technical
differentiation, market (sourced), business model/pricing, financial summary, use of
funds (illustrative $250k), milestones, risk register, FAQ, diligence index. No investor
contacted; no interest claimed; no deck file built beyond the package narrative.

---

## H. Acquisition package

`docs/company/ACQUISITION-READINESS.md`: buyer map (Exicom, Delta, Statiq, Kazam,
ChargeZone, AMPECO, Driivz, SolarEdge, WEG, Nayax, Epic Charging) with rationale,
overlap/conflict, route, evidence needed and fact-status labels **[F]/[C]/[E]/[U]**;
data-room index; due-diligence checklist; CIM skeleton; transaction structures; founder
proceeds sensitivity. **No buyer contacted; buyer facts need primary-source verification.**

---

## I. Deployment

- **Not deployed by this session.** No production host/domain; public demo previously ran
  on quick tunnels (not part of this session).
- Deployable artefacts: `infra/docker-compose.yml` (demo) + `docker-compose.prod.yml`
  (NODE_ENV=production, required JWT/INTERNAL/AI secrets, `SEED_PROFILE=empty`,
  `WELCOME_CREDIT=0`, `WALLET_UNSIGNED_TOPUP=0`, Grafana admin password required);
  both validated with `docker compose config` (with env supplied).
- **Verified in CI (existing):** compose e2e against real Oracle/Timescale, control-plane
  e2e, AI pytest, k6 nightly, UI smoke/E2E. **Not re-run locally this session.**
- Requires founder: domain + TLS (Caddy profile), VM, backups target, `BIND_ADDR`.

---

## J. Remaining blockers

**Residual security audit items (engineering, not external):**

| ID     | Item                          | What must happen                                                     |
| ------ | ----------------------------- | -------------------------------------------------------------------- |
| AUD-04 | OCPP `TAG-<uid>` identity     | id-tag registry + admin issuance; reject unknown tags in prod        |
| AUD-11 | ToU band TZ                   | pin `TZ=Asia/Kolkata` in images + explicit tariff timezone in schema |
| AUD-15 | outbox ack `LIKE` prefix      | match by session+state+timestamp or a stable id                      |
| AUD-17 | unbounded in-process arrays   | ring buffers for readings/ticks; stream worker JSONL                 |
| AUD-18 | single API process            | shared limiter/mutex state for multi-replica (design)                |
| AUD-19 | audit tamper evidence         | hash-chain + anchor migration (V014)                                 |
| AUD-20 | access token in localStorage  | in-memory token + cookie refresh bootstrap                           |
| AUD-21 | MeterValues without measurand | default measurand per OCPP spec + test                               |
| AUD-23 | public metrics/health         | restrict at proxy or accept for demo profile                         |

**Product/enterprise gaps:** Oracle adapter persistence for V013/T005 (tenant durability
and DB-level isolation), SSO/MFA, real webhook delivery with retries, PSP/billing
integration, OCPP 2.0.1/2.1, 100–10k charger benchmarks, enterprise UI pages, health
scoring/predictive maintenance.

**External (cannot be done from a repo):** customer interviews & paid pilots; hardware
interop; OCA certification; independent pen-test/ISO/SOC 2; legal counsel sign-off;
contributor IP assignments (Devesh Tiwari, KanimozhiL16); trademark/domain; investor and
buyer conversations; production deployment. **Owner: founder** (with counsel/electrician
where noted).

---

## K. Final repository state

| Item                      | Value                                                                                                                                                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Branch                    | `fix/audit-remediation-enterprise-layer` (created from `main` @ `5f83d0c`)                                                                                                                                                         |
| Commits                   | `60de64d` fix(security)/feat(enterprise) code+tests+schemas; docs commit = branch tip (this report, register, compliance/legal/ip/company/commercial docs, SBOM + financial-model scripts)                                         |
| Working tree              | clean at the docs commit. After it, a concurrently produced work-in-progress appeared untracked: `packages/ocpp-messages/src/v201.js` (OCPP 2.0.1 message validators) + an export line in `index.js` — left uncommitted for review |
| Pushed                    | Yes — `origin/fix/audit-remediation-enterprise-layer` (main untouched; no PR opened)                                                                                                                                               |
| Tests (local, 2027-01-01) | `npm test` exit 0 (all suites, 104 OpenAPI paths); security 22; run 47; wallet 15; gateway-close 13; oracle-adapter 6; enterprise 11; ocpp-v201 10; eslint clean; prettier clean                                                   |
| Dependency audit          | 0 root / 0 web (`ws` 8.23.4 override)                                                                                                                                                                                              |
| Compose                   | base OK; prod overlay OK with required env                                                                                                                                                                                         |
| Generated artefacts       | `docs/ip/SBOM.json`, `docs/company/VoltHub-Financial-Model.xlsx`, `docs/openapi.json` (104 paths)                                                                                                                                  |
| CI                        | branch pushed, so ci.yml runs on the branch (**no PR opened**). Expected: all jobs green on the local evidence; `db-tests`/`e2e` and `ai` jobs cannot be reproduced locally                                                        |
| Rollback                  | `git checkout main` (working tree clean, branch remains); or `git branch -D fix/audit-remediation-enterprise-layer` to discard — main untouched                                                                                    |

**How to push when approved:**

```bash
git push -u origin fix/audit-remediation-enterprise-layer
gh pr create --fill --base main   # description: CHANGELOG Unreleased + docs/verification.md
```
