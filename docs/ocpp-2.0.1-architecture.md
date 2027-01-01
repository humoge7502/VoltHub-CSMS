# OCPP 2.0.1 / 2.1 Protocol Architecture

**Status:** Implemented backend WebSocket adapter (`apps/api/src/ocpp/v201.js`), message validators (`packages/ocpp-messages/src/v201.js`), wire-level tests (`apps/api/test/ocpp-v201.js`). **Not OCA-certified.** Certificate/PKI management endpoints return honest `NotImplemented` CALLERROR until a PKI rail is deployed.

## Transport & Security

- WebSocket upgrade at `GET /ocpp2/:cpId` with subprotocol `ocpp2.0.1` or `ocpp2.1` (separate `ws` server from `/ocpp/:cpId` 1.6J gateway).
- Authentication: HTTP Basic per charge point (`ocpp_identity:auth_secret`) reusing `checkBasic` (SEC-041 / SEC-003). Secretless CP rows are refused; `dev-` secrets refused in production.
- Rate limit: 10 msg/s per CP; 256 KB max frame size.
- Production transport requires `wss://` terminated at Caddy/reverse proxy (TLS 1.2+, Security Profile 2/3); mTLS and certificate signing are architectural targets, not yet implemented.

## ISO 15118 Plug & Charge Architecture

- eMAID idToken (`type: 'eMAID'`) accepted by `Authorize` and `TransactionEvent` (`idToken.type` validated by `ID_TOKEN_TYPES`).
- Certificate lifecycle messages (`InstallCertificate`, `CertificateSigned`, `DeleteCertificate`, `GetInstalledCertificateIds`, `Get15118EVCertificate`, `GetCertificateStatus`, `SignCertificate`) are recognized and explicitly return `NotImplemented` so chargers fail honestly instead of assuming success.
- PKI scope (CA hierarchy, OCSP, CSR signing) is documented as Phase 1 OCPP 2.1 backlog.

## Implemented Message Matrix

### CP → CSMS (inbound)

- `BootNotification`, `Heartbeat`, `StatusNotification`
- `TransactionEvent` (`Started`, `Updated`, `Ended`) with idempotent replay protection on `(transactionId, seqNo, eventType)`
- `MeterValues` (acknowledged; `TransactionEvent.Updated` persists ticks)
- `SecurityEventNotification` (audited)
- `Authorize`, `NotifyEvent`, `FirmwareStatusNotification`, `DiagnosticsStatusNotification`, `NotifyReport`
- Unknown actions return `CALLERROR NotImplemented`.

### CSMS → CP (outbound)

- `sendCommand(cpId, action, payload)` helper on `mountOcppV201` registry with CALLRESULT/CALLERROR timeout correlation.
- Supported command framing for `RequestStartTransaction`, `RequestStopTransaction`, `SetChargingProfile`, `ClearChargingProfile`, `Reset`, `UnlockConnector`, `TriggerMessage`, `GetBaseReport`, `SetVariables`, `GetVariables`.
- PKI commands explicitly `NotImplemented` until certificate rail exists.

## Verification

```bash
node apps/api/test/ocpp-v201.js
```

Passes 10 wire-level WebSocket checks (auth rejection, BootNotification, TransactionEvent lifecycle, idempotency, MeterValues persistence, SetChargingProfile correlation, PKI/unknown CALLERROR, SecurityEventNotification).
