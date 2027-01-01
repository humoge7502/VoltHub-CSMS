# VoltHub Security Architecture, Threat Model & Residual Risks

## 1. Threat Model (STRIDE Summary)

- **Spoofing:** OCPP WebSocket Basic auth per-CP secret enforced (SEC-041); secretless CPs refused; dev- secrets refused in production; JWT signed tokens; httpOnly SameSite refresh cookie; API keys hashed at rest (sha256).
- **Tampering:** Oracle money path PL/SQL packages, row locks (`FOR UPDATE`), connector guard trigger, append-only ledger; tenant isolation returns 404 cross-org; RBAC grant-escalation blocked (caller cannot grant role/permissions exceeding own).
- **Repudiation:** Pino structured request logs with request-ID; append-only audit logs; enterprise audit export; OCPP 2.x `SecurityEventNotification` audited.
- **Information Disclosure:** `/stations` strips `auth_secret` (AUD-01); error envelopes hide internals; CSP/security headers; Origin allow-list for wallet challenges (AUD-24).
- **Denial of Service:** express-rate-limit, 256 KB OCPP maxPayload, 10 msg/s per CP, plan/horizon bounds, body size 256kb, unhandled rejection guards.
- **Elevation of Privilege:** Role containment check on invitations/keys/service-accounts; operator station-scope enforced on control plane; explicit `X-Org-Id` tenant wall.

## 2. OWASP ASVS / API Security Controls Implemented

- Secure password hashing (Argon2id), rotating refresh families, token TTL, request validation, idempotency keys, pagination bounds, CORS allow-list, Helmet-like headers, CI security workflows (CodeQL, gitleaks, Trivy, npm audit).

## 3. MFA & SSO Architecture

- Enterprise SSO architecture: OIDC/SAML identity provider federation mapping IdP groups to VoltHub roles (`OWNER`/`ADMIN`/`OPERATOR`/`VIEWER`); implemented as tenant configuration boundary with deployment-level IdP connector (not claiming turnkey IdP integration until configured).
- MFA: TOTP/WebAuthn recommended deployment layer / reverse-proxy IdP MFA; no false claim of built-in TOTP UI unless implemented.

## 4. Residual Risks & Blocked External Assurance

- No third-party penetration test yet (human/external engagement required).
- Enterprise SQL migrations `V013`/`T005` not executed against live Oracle/TimescaleDB in this environment (needs Docker/Oracle container run).
- Webhook delivery is queued/logged with HMAC signature, not a full retry-backed outbound delivery worker yet.
- Physical EVSE hardware safety and OCA certification remain externally blocked.
- Do not claim system is "fully secure"; document residual risks honestly.
