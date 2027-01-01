# VoltHub Privacy Policy — DRAFT (counsel review; publish only after legal sign-off)

**Last updated:** `[date]` · **Applies to:** the VoltHub CSMS platform, website and console.

## 1. Who we are

`[Company legal name]` ("VoltHub", "we") operates an EV charging management platform.
Contact: `[address]` · `[email]` · Grievance Officer: `[name, email, address]`.

## 2. What we collect

| Category                | Examples                                                        | Why                                                    |
| ----------------------- | --------------------------------------------------------------- | ------------------------------------------------------ |
| Account data            | name, email, phone, role                                        | authenticate you; provide the service                  |
| Charging data           | reservations, sessions, meter readings, invoices, wallet ledger | deliver charging operations, billing, dispute handling |
| Vehicle data            | make/model, battery size, connector preference                  | plan charging sessions                                 |
| Wallet link data        | public wallet address (no private keys)                         | signed top-up authorisation                            |
| Support data            | messages you send us                                            | resolve issues                                         |
| Security/technical data | IP address, request logs, device info                           | protect the service, audit access                      |

We do **not** collect card numbers or CVVs. We do not sell personal data.

## 3. Lawful basis (DPDP / GDPR)

- **Consent** where required (e.g. marketing, optional cookies) — you may withdraw it.
- **Contract** — to provide the service you asked for.
- **Legal obligation** — invoicing, tax, security incident reporting.
- **Legitimate uses** permitted by applicable law.

## 4. Sharing

- With the charge-point operator / fleet you charge with (the service is theirs).
- With processors under written contracts: hosting, email, support.
- With authorities where required by law; on a merger/acquisition subject to safeguards.
- We do not disclose charger credentials, wallet keys, or your charging history to
  other drivers.

## 5. Retention

Account data: while your account is active; erased on request (anonymised in place).
Financial records: as required by Indian law (typically `[8]` years).
Charging telemetry: 90 days raw, aggregates longer (`[180]` days+).
See `docs/compliance/REGULATORY-APPLICABILITY.md` §3 for the working schedule.

## 6. Your rights

- Access and a copy of your data: `GET /api/v1/me/export` (machine-readable).
- Correction: via profile or `[support email]`.
- Erasure: `DELETE /api/v1/me` (requires your password) — we anonymise your account,
  revoke your sessions, and keep only the financial records the law requires.
- Withdraw consent; lodge a grievance with the Grievance Officer; escalate to the
  Data Protection Board of India / your supervisory authority (EU).
  We respond within the time required by applicable law.

## 7. Security

See `docs/compliance/THREAT-MODEL.md`: Argon2id passwords, TLS in production, role-based
access, audit logs, encrypted transport for charger connections in production.

## 8. Children

The service is not directed at children under `[18/13]`. We do not knowingly process
children's data.

## 9. International transfers

`[Describe hosting region and safeguards.]`

## 10. Changes

We will post updates here and, for material changes, notify account administrators.
