# Charger Manufacturer Compatibility Matrix

**Honesty rule:** No physical charger from any manufacturer has been tested against VoltHub in this environment. Every hardware manufacturer below is marked **UNTESTED**. Do not claim compatibility until interop testing against real hardware is completed and logged in `docs/verification.md`.

| Manufacturer / Model Family          | Protocol Claim                                 | Status                        | Required Validation                                              |
| ------------------------------------ | ---------------------------------------------- | ----------------------------- | ---------------------------------------------------------------- |
| Simulator fleet (`apps/simulator`)   | OCPP 1.6J / 2.0.1                              | VERIFIED (software simulator) | —                                                                |
| Exicom (India)                       | OCPP 1.6J (customer-reported industry support) | UNTESTED                      | Lab interop test: Boot/Start/Meter/Stop/SetChargingProfile/Reset |
| Delta Electronics                    | OCPP 1.6J / 2.0.1 (vendor public docs)         | UNTESTED                      | Lab interop test                                                 |
| Kazam / Statiq / ChargeZone networks | OCPP 1.6J                                      | UNTESTED                      | Pilot site validation                                            |
| ABB / Siemens / Alpitronic           | OCPP 1.6J / 2.0.1                              | UNTESTED                      | Certification-style test bench                                   |
| Generic OCPP 1.6J EVSEs              | OCPP 1.6J core                                 | UNTESTED                      | Test bench                                                       |

## Interop test harness (when hardware is available)

Use `apps/simulator/src/index.js` and `scripts/` procedures against real hardware only in an approved non-production test environment with an authorised operator. Never send control commands to live customer chargers without sign-off.
