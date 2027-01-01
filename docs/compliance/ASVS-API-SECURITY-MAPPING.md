# OWASP ASVS 4.0.3 / API Security Top 10 (2023) — control mapping

**Date:** 2027-01-01 · **Scope:** `/api/v1`, OCPP gateway, worker relay, web console.
**Legend:** ✅ implemented + gated by a test · 🟡 partial / deployment-dependent · ❌ open (see THREAT-MODEL residual register) · n/a.

## ASVS chapters (L1/L2 focus)

| Chapter            | Control area                                                      | Status | Evidence / note                                                                                                                           |
| ------------------ | ----------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| V1 Architecture    | Threat model, secure design, trust boundaries                     | 🟡     | `docs/compliance/THREAT-MODEL.md`, ADRs; no independent review                                                                            |
| V2 Authentication  | Password strength, storage, brute-force defence, session lifetime | ✅     | Argon2id PHC, dummy-hash timing pad, login throttle, 15-min JWT, rotating refresh + family revocation (`security.js`)                     |
| V2.8               | MFA                                                               | ❌     | Not implemented; architecture note only (enterprise roadmap)                                                                              |
| V3 Session         | Cookie flags, rotation, logout invalidation                       | ✅     | httpOnly + SameSite=Lax + Path `/api/v1/auth`; SEC-012 tests                                                                              |
| V4 Access control  | Least privilege, object-level authz, fail-closed                  | ✅/🟡  | `requireOwned`, station scope fail-closed (AUD-14), RBAC + permission matrix (`enterprise/permissions.js`); id-tag registry open (AUD-04) |
| V5 Validation      | Input validation, injection, mass assignment                      | 🟡     | Validators in `@volthub/shared`, parameterised SQL only; body cap 256 KB; no JSON-schema layer on every route                             |
| V6 Cryptography    | TLS, KDF, randomness                                              | 🟡     | Argon2id, SHA-256 hashing of API keys, HMAC-SHA256 webhooks; TLS depends on Caddy prod profile                                            |
| V7 Error handling  | No stack traces to clients, consistent envelope                   | ✅     | request-ID error envelope; 5xx logged with stack server-side only                                                                         |
| V8 Data protection | Sensitive data in responses, retention, erasure                   | ✅/🟡  | `auth_secret` stripped (AUD-01), export/erasure (AUD-22), ledger no-DELETE; retention schedule proposes values                            |
| V9 Communications  | Outbound TLS, webhook signing                                     | 🟡     | HMAC signatures; SSRF-safe design (no arbitrary server-side fetch); webhook URL allow-listing to confirm for production                   |
| V10 Malicious code | N/A                                                               | n/a    | No untrusted upload/exec                                                                                                                  |
| V11 Business logic | Anti-abuse, money invariants                                      | ✅     | Race suite (double-reserve, double-pay), signed wallet rail, AUD-09/13/16                                                                 |
| V12 Files          | Upload                                                            | n/a    | No file upload surface                                                                                                                    |
| V13 API            | REST, GraphQL                                                     | ✅/🟡  | REST only, OpenAPI drift gate, no GraphQL; per-route rate limits; versioning `/api/v1`                                                    |
| V14 Configuration  | Hardening, headers, secrets                                       | ✅/🟡  | CSP + security headers, `x-powered-by` off, boot secret assertions, prod overlay; base compose remains a demo profile                     |
| V15 Data layer     | Isolation, least-privilege DB roles                               | 🟡     | Two-engine store, no DELETE grant; Oracle connects as schema owner (AUD-19 open); no RLS/VPD yet                                          |

## API Security Top 10 (2023)

| Risk                                            | Status | Mitigation                                                                                                                          |
| ----------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| API1 Broken object-level authorization          | ✅     | `requireOwned` + `stationInScope`; BOLA/hijack probes in `security.js` / `run.js`                                                   |
| API2 Broken authentication                      | ✅     | JWT + refresh rotation; API keys hashed at rest, revocable; boot-time secret assertions                                             |
| API3 Broken object property-level authorization | 🟡     | Explicit serializers on public endpoints (AUD-01 fix); a shared allow-list serializer would be stronger                             |
| API4 Unrestricted resource consumption          | 🟡     | Token buckets (per IP/user), 256 KB body cap, OCPP 10 msg/s/CP, pagination on lists; in-process telemetry arrays unbounded (AUD-17) |
| API5 Broken function-level authorization        | ✅     | `roles()` gates + permission matrix; SEC-064 driver-state mutation blocked                                                          |
| API6 Unrestricted business-flow access          | ✅     | Reservation ownership, plan-version validation, payer = owner, signed wallet top-ups                                                |
| API7 SSRF                                       | ✅     | No user-supplied URL fetch server-side; CORS/Origin allow-list                                                                      |
| API8 Security misconfiguration                  | 🟡     | Prod overlay + fail-closed boot; base compose is a demo; Grafana password now env-driven                                            |
| API9 Improper inventory management              | ✅     | OpenAPI 104 paths drift-gated; `/docs` snapshot check; route inventory in tests                                                     |
| API10 Unsafe third-party consumption            | ✅     | `npm audit` gate on both lockfiles (0 findings after `ws` 8.23.4 override); CodeQL/gitleaks/Trivy in `security.yml`                 |
