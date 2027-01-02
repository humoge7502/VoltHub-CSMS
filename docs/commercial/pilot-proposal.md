# Customer Discovery Questionnaire & Pilot Proposal

## Discovery Questionnaire (to be conducted by authorised human)

1. How many OCPP charge points and sites do you operate today, and which charger brands/protocols (1.6J vs 2.0.1)?
2. What is your monthly energy bill, tariff structure (ToU/demand charges), and peak kW ceiling per depot?
3. How do you guarantee vehicle departure readiness today, and how often do deadlines fail?
4. What is your current charger uptime %, fault-detection time, and manual ops workload?
5. Which existing systems (FMS, BMS, metering, ERP/accounting, payments) must VoltHub integrate with?
6. What prevents you from adopting a new CSMS (price, vendor lock-in, procurement, security/compliance)?
7. Scoring model: score pain (1–5) × frequency (1–5) × budget authority (1–5); proceed to pilot if total ≥ 60.

## Pilot Proposal (Draft for Legal Review)

- **Duration:** 6 weeks, single site, non-production sandbox or shadow-mode (ADVISORY) control loop first.
- **Scope:** register up to 10 chargers (or simulator + 2 approved test chargers), provision org/users, run baseline week 1–2, optimise ADVISORY week 3–4, evaluate ENFORCED only after written safety sign-off.
- **Success metrics:** charger availability, session completion, energy cost delta vs baseline, on-time departure readiness, fault resolution time.
- **Commercial terms:** fixed pilot fee or credited against annual GROWTH/ENTERPRISE plan; data ownership retained by customer; export guaranteed.
- **Safety rule:** no ENFORCED power control commands sent to live chargers until commissioning checklist and emergency-stop integration are signed off.
