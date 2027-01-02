# VoltHub Terms of Service — DRAFT (counsel review; publish only after legal sign-off)

**Effective:** `[date]` · **Provider:** `[Company legal name]` ("VoltHub", "we").
**Customer:** the organisation that accepts these terms ("Customer").

## 1. The service

VoltHub provides a charge-point management system (CSMS): charger connectivity over
OCPP, reservations, sessions, metering, invoicing, a signed prepaid wallet, a
deterministic charging-optimisation control plane (opt-in per site), advisory AI
insights, reporting and enterprise administration. The service is provided on a
`[SaaS / self-hosted licence / both]` basis as set out in an Order Form.

## 2. Plans and fees

Plans (indicative, configurable): Garage (free, ≤10 connectors, self-host), Network
($12/connector/month), Grid ($29/connector/month), Enterprise and OEM/white-label (per
order form). Fees are exclusive of taxes (incl. GST). Overdue amounts may suspend
service after notice. Pricing and limits are as published at `[URL]` or in the Order Form.

## 3. Customer responsibilities

1. Provide accurate account information and keep credentials secure.
2. Own and operate its chargers in compliance with electrical safety and metrology law;
   VoltHub software does not certify charger hardware.
3. Obtain all consents/notices needed for driver personal data it enters.
4. Use the control plane only after commissioning and an agreed safety procedure;
   acknowledge that automatic commands are capped by configured power envelopes and
   never override charger-native protections.
5. Do not attempt to breach, overload or reverse-engineer the service; do not resell
   except under a white-label/OEM agreement.

## 4. Acceptable use

No unlawful, harmful or fraudulent use; no unauthorised access to other tenants'
data; no probing beyond your own deployment without written permission.

## 5. Data and privacy

The Data Processing Agreement (`docs/legal/DPA-TEMPLATE.md`) and Privacy Policy apply.
Customer data belongs to the Customer. On termination the Customer may export data;
VoltHub deletes or anonymises it subject to legal retention.

## 6. Security and incidents

VoltHub maintains the controls described in `docs/compliance/THREAT-MODEL.md` and will
notify the Customer without undue delay of a personal-data breach. No system is
unconditionally secure; the Customer remains responsible for its own credentials and
network (TLS termination, firewall).

## 7. Service levels (template — numbers to be agreed per order)

Target availability `[99.5%]` per calendar month, excluding scheduled maintenance
announced `[48]` hours in advance and force majeure. Support `[email/chat]` business
hours `[…]`; P1 response `[4]` business hours. Service credits `[…]` as sole remedy.
Self-hosted deployments are excluded from availability SLAs; support terms apply.

## 8. Third-party components

The software includes open-source components under their licences (see
`docs/ip/THIRD-PARTY-LICENSES.md`). Payments, if enabled, are processed by the
Customer's or VoltHub's licensed payment provider.

## 9. Intellectual property

VoltHub owns the platform and documentation. The Customer receives a
non-exclusive, non-transferable right to use the service during the term. Feedback
may be used without restriction. MIT-licensed code remains under MIT.

## 10. Warranty disclaimer & limitation

Service provided "as is" to the extent permitted. VoltHub does not warrant charger
hardware, third-party networks, or that charging optimisation will achieve any
particular saving. Aggregate liability capped at `[12 months' fees]`; no indirect or
consequential loss; carve-outs for `[fraud, wilful misconduct, data protection breach]`.

## 11. Term, termination, suspension

Term per Order Form; either party may terminate for material breach after `[30]` days
cure. VoltHub may suspend for security or non-payment with notice where practicable.

## 12. Changes, governing law, disputes

Changes to these terms with `[30]` days' notice; continued use accepts them. Governing
law: India; courts at `[City]`. `[Escalation / arbitration clause if desired.]`
