# VoltHub Agent Kanban — control pane

**Snapshot:** 2027-01-01 19:54:09 · **Board:** `volthub` (Hermes kanban, durable sqlite) · **Source of truth:** the live board, not this file

Regenerate: `python scripts/orchestration/kanban_snapshot.py` · Inspect: `hermes kanban boards switch volthub` then `hermes kanban ls` / `hermes kanban show <id>`

## State counts

| Running | Ready | Review | Backlog | Blocked | Merged | Archived |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 0 | 0 | 8 | 5 | 3 | 0 |

## Cards

| ID | Title | State | Owner | Branch | ↔ heartbeat | Merge gate | Handoff |
| --- | --- | --- | --- | --- | --- | --- | --- |
| VH-11 | VH-11 Webhook delivery worker — retries/backoff, HMAC signature, delivery log, DLQ | **Running** | default | `wt/vh-11-webhook-delivery` | 19:53:09 | new tests for retry/backoff/signature; npm test exit 0; worker suite green | docs/orchestration/handoffs/VH-11.md |
| VH-08 | VH-08 AUD-04 id-tag registry — replace TAG-<uid> OCPP identity with provisioned id_tags | **Backlog** | default | `wt/vh-08-aud04-id-tag-registry` | — | npm test exit 0; new tests fail without the change; security.js still 22+; OpenAPI snapshot in sync | docs/orchestration/handoffs/VH-08.md |
| VH-09 | VH-09 AUD-19 audit-log tamper evidence — hash chain + verification endpoint | **Backlog** | default | `wt/vh-09-aud19-audit-hash-chain` | — | npm test exit 0; verification detects tampering in a test; Oracle migration idempotent | docs/orchestration/handoffs/VH-09.md |
| VH-10 | VH-10 Durable enterprise persistence — wire V013/T005 to the Oracle adapter + DB-isolation test | **Backlog** | default | `wt/vh-10-enterprise-oracle-persistence` | — | oracle-adapter tests + db-tests job pass (STORE=oracle); npm test exit 0 | docs/orchestration/handoffs/VH-10.md |
| VH-12 | VH-12 SSO (OIDC) — architecture + implementation for enterprise organisations | **Backlog** | default | `wt/vh-12-sso-oidc` | — | unit+contract tests with a mock IdP; npm test exit 0; docs | docs/orchestration/handoffs/VH-12.md |
| VH-13 | VH-13 Residual AUD quick fixes — AUD-11 TZ, AUD-15 ack match, AUD-17 bounds, AUD-20 token, AUD-21 measurand | **Backlog** | default | `wt/vh-13-aud-quickfixes` | — | npm test exit 0; each fix has a test; prettier+eslint | docs/orchestration/handoffs/VH-13.md |
| VH-14 | VH-14 OCPP 2.0.1 gateway slice (after VH-07 helpers) — BootNotification, TransactionEvent, security profiles | **Backlog** | default | `wt/vh-14-ocpp201-gateway` | — | new protocol tests; existing 1.6J tests unchanged and green; conformance doc updated | docs/orchestration/handoffs/VH-14.md |
| VH-15 | VH-15 Scale benchmark suite — 100 / 1,000 / 5,000 / 10,000 simulated chargers | **Backlog** | default | `wt/vh-15-scale-benchmark` | — | bench runs reproducibly; report p50/p95/p99 + throughput; npm test unaffected | docs/orchestration/handoffs/VH-15.md |
| VH-16 | VH-16 Enterprise console pages — sites, billing, API keys, webhooks, ROI, product analytics | **Backlog** | default | `wt/vh-16-enterprise-ui` | — | next build; smoke/e2e in CI; a11y floor (labels, names, one h1); prettier/eslint | docs/orchestration/handoffs/VH-16.md |
| VH-04 | VH-04 Push branch + open PR for review (founder approval required) | **Blocked** | unassigned (human) | `fix/audit-remediation-enterprise-layer` | — | founder approval; CI green; PR description carries evidence + rollback | docs/FINAL-REPORT-2027-01-01.md section K |
| VH-05 | VH-05 External validation programme — interviews, pilots, hardware interop, pen-test, OCA, legal, IP assignments | **Blocked** | unassigned (human) | `—` | — | signed pilot / paid invoice / pen-test report / signed IP assignments / counsel sign-off | docs/commercial/CUSTOMER-VALIDATION-PACKAGE.md |
| VH-06 | VH-06 Production deployment — domain, TLS (wss), VM, backups | **Blocked** | unassigned (human) | `—` | — | https/wss reachable; prod overlay boots with secrets; backups tested | DEPLOY.md |
| VH-07 | VH-07 Review OCPP 2.0.1 message helpers (v201.js) — concurrent WIP in working tree | **Blocked** | default | `(uncommitted in C:/Users/shubh/Volthub)` | — | node --check + new unit tests + prettier + npm test exit 0; commit on isolated branch | docs/orchestration/handoffs/VH-07.md |
| VH-00 | VH-00 Integrator gate — release parked batch after batch 1 is reviewed and merged | **Blocked** | unassigned (human) | `—` | — | batch 1 reviewed + merged (or explicitly deferred); npm test exit 0 | docs/orchestration/AGENT-KANBAN.md |
| VH-01 | VH-01 Security remediation — AUD-01/05/07/09/10/13/14/16/24 + ws advisory | **Merged** | default | `fix/audit-remediation-enterprise-layer` | — | npm test exit 0 + eslint + prettier + npm audit 0/0 | docs/verification.md (2027-01-01) + docs/compliance/THREAT-MODEL.md |
| VH-02 | VH-02 Enterprise layer verified — orgs, RBAC, API keys, webhooks, ROI, analytics, Optimise override | **Merged** | default | `fix/audit-remediation-enterprise-layer` | — | enterprise.js 7/7 + npm test exit 0 + OpenAPI 104 paths in sync | apps/api/src/enterprise/* + docs/EXECUTION_REGISTER.md REG-02..07 |
| VH-03 | VH-03 Company-readiness pack — threat model, legal, IP/SBOM, financial model, investor/acquisition, register, final report | **Merged** | default | `fix/audit-remediation-enterprise-layer` | — | prettier clean; generated artefacts reproducible (scripts/sbom.js, scripts/finance/build_model.py) | docs/FINAL-REPORT-2027-01-01.md |

## Blockers and next actions

| Card | Blocker | Owner | Next action |
| --- | --- | --- | --- |
| VH-04 | push/PR needs founder approval | founder | `git push -u origin fix/audit-remediation-enterprise-layer` then `gh pr create --fill --base main` (or tell the agent to) |
| VH-05 | interviews, pilots, hardware, OCert, pen-test, counsel, contributor IP assignments | founder | run the validation package; book pen-test; get IP assignments signed |
| VH-06 | domain/VM/TLS/credentials | founder | provision host + DNS + Caddy prod profile, set prod secrets |
| VH-07 | review worker crashed twice (managed_worker_hello_timeout) while host was loaded | orchestrator | retry when load drops; set workspace to dir:C:/Users/shubh/Volthub, then `hermes kanban unblock t_d76c6c29` |
| VH-00 | integrator gate: batch 1 must merge before batch 2 promotes | integrator/founder | review+merge VH-11/VH-15/VH-16, then `hermes kanban complete t_de16e20a` |

## Dispatch batches

- **Batch 1 (dispatchable):** VH-11 webhook delivery worker — currently **Running** in its own worktree; VH-15 and VH-16 were parked behind the integrator gate after the first dispatch round to avoid concurrent worker startup timeouts.
- **Gate VH-00:** completing it auto-promotes the parked batch (VH-08, 09, 10, 12, 13, 14, 15, 16) to Ready, one wave at a time.
- **Batch 2 (parked behind VH-00):** VH-08 id-tag registry (AUD-04), VH-09 audit hash chain (AUD-19), VH-10 enterprise Oracle persistence, VH-12 SSO OIDC, VH-13 residual AUD quick fixes, VH-14 OCPP 2.0.1 gateway slice (also waits on VH-07), VH-15 scale bench, VH-16 enterprise console UI.

## Orchestration notes (this host)

- **Worktree creation via the dispatcher fails on this machine:** `git filter discovery failed` — Hermes hardens `git worktree add` with a 2 s config-discovery probe, while `git config` takes ~4.6 s on this host. Workaround used: pre-create the worktree at `.worktrees/<task-id>` on the task's branch; the dispatcher then reuses it and spawns normally (verified: VH-11 spawned and is running).
- **Worker hello timeout:** a review worker on VH-07 crashed twice with `managed_worker_hello_timeout` during a heavily loaded period; retry when the host is quieter and use a `dir:` workspace for the uncommitted working-tree review.
- **No overlapping writes:** every implementation card has its own worktree + branch (`wt/<card>`); the integrator merges them into `fix/audit-remediation-enterprise-layer` sequentially after tests.

