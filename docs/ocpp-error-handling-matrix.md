# OCPP Error-Handling Matrix

| Condition                        | Gateway Behaviour                         | HTTP / OCPP Response                      | Evidence                                |
| -------------------------------- | ----------------------------------------- | ----------------------------------------- | --------------------------------------- |
| Unknown CP identity              | Upgrade rejected                          | Close 1008                                | `gateway.js`, `v201.js`                 |
| Missing or wrong Basic auth      | Upgrade rejected                          | Close 4401/4404                           | `gateway.js`, `v201.js`, `ocpp-v201.js` |
| Secretless CP in non-lab mode    | Upgrade rejected                          | Close 4401                                | `gateway.js`, SEC-041                   |
| Malformed JSON frame             | Never disconnects process                 | CALLERROR `FormationViolation` or close   | `gateway.js`, `v201.js`                 |
| Percent-encoding URIError        | Isolated socket close                     | Close 1008                                | `gateway.js` AUD-07                     |
| Oversized frame (>256 KB)        | WebSocket 1009                            | Socket error logged, no crash             | `gateway.js`, HARD-001                  |
| Rate limit (>10 msg/s/CP)        | Socket closed                             | Close 1008                                | `gateway.js`, `v201.js`, `ratelimit.js` |
| Unknown OCPP action              | Rejected cleanly                          | CALLERROR `NotImplemented`/`NotSupported` | `gateway.js`, `v201.js`, `ocpp-v201.js` |
| Invalid schema in OCPP 2.x       | Rejected before state write               | CALLERROR `FormationViolation`            | `v201.js`                               |
| Non-finite energy register       | Rejected before sequence spend            | CALLERROR `TypeMismatch`                  | `gateway.js`, `relay.test.js`           |
| Foreign transaction ID on socket | Security rejection                        | CALLERROR `SecurityError`                 | `gateway.js`                            |
| Duplicate TransactionEvent seqNo | Idempotent replay                         | Accepted without duplicate session        | `v201.js`, `ocpp-v201.js`               |
| CSMS->CP command timeout         | Dead-lettered + rejected                  | `504 CP_TIMEOUT`                          | `gateway.js`, `ocpp-commands.js`        |
| CSMS->CP CALLERROR / Rejected    | Dead-lettered                             | `502` + `ocpp` payload                    | `gateway.js`, `ocpp-commands.js`        |
| PKI command without PKI rail     | Honest refusal                            | CALLERROR `NotImplemented`                | `v201.js`, `ocpp-v201.js`               |
| Duplicate MeterValues / replay   | Deduplicated via outbox + sequence checks | Duplicate ignored, no double billing      | `store.js`, `relay.test.js`             |

## Troubleshooting Quick Reference

- Charger cannot connect: verify `ocpp_identity` matches provisioned CP record and `auth_secret` is set (never NULL). Check reverse proxy passes `Upgrade`/`Connection` headers and WebSocket subprotocol `ocpp1.6` or `ocpp2.0.1`.
- Session not billing: check `StartTransaction.meterStart` / `TransactionEvent` Started received, and outbox relay is running (`/api/v1/health`).
- Remote command times out: verify `/api/v1/health/deep` and check dead-letter queue `/api/v1/control/dead-letters`.
- OCPP 2.0.1 PKI failure: expected — certificate rail returns `NotImplemented`; do not claim OCPP 2.0.1 security profile 2/3 certification.
