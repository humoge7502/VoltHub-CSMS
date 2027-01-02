# OCPP Certification Readiness (OCA / Independent Testing)

**Status:** Preparation package only. VoltHub holds **no OCA certification** and does not claim conformance certification for OCPP 1.6J, 2.0.1, or 2.1.

## Requirements Checklist (OCA Certification)

- [ ] Official OCPP 1.6J / 2.0.1 specification compliance statement (in progress: `docs/ocpp-1.6-conformance.md`, `docs/ocpp-2.0.1-architecture.md`, `docs/ocpp-message-compatibility-matrix.md`)
- [ ] OCPP Compliance Test Tool (OCTT) execution against CSMS on an isolated test bench
- [ ] Complete Security Profile 2 (TLS) and Profile 3 (mTLS) deployment verification
- [ ] PKI certificate lifecycle implementation (InstallCertificate, CertificateSigned, etc.)
- [ ] `GetDiagnostics` / `UpdateFirmware` signed update rail (currently out of scope)
- [ ] OCA membership and test session booking (human/legal step — blocked externally)
- [ ] Independent test report archived in `docs/verification.md`

## Submission Package Contents

1. Protocol architecture docs (`docs/ocpp-2.0.1-architecture.md`)
2. Message compatibility matrix (`docs/ocpp-message-compatibility-matrix.md`)
3. Error handling matrix (`docs/ocpp-error-handling-matrix.md`)
4. Automated wire tests (`apps/api/test/ocpp-remote.js`, `ocpp-commands.js`, `ocpp-v201.js`)
5. Security threat model (`docs/security/threat-model.md`)

**Do not claim OCA certification until an actual certificate is issued.**
