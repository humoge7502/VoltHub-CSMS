# Data Processing Agreement (DPA) — TEMPLATE (counsel review)

> For customers whose personal data is processed by VoltHub as a processor.
> Schedules and Annexes must be completed per customer.

**Between:** `[Customer]` (Controller) and `[Company name]` (Processor), dated `[date]`.

## 1. Definitions

"Personal Data", "Processing", "Data Subject", "Controller" and "Processor" have the
meanings given in the Digital Personal Data Protection Act, 2023 (India) and, where
applicable, Regulation (EU) 2016/679 (GDPR).

## 2. Scope and purpose

The Processor processes Personal Data only to provide the VoltHub CSMS service
described in `Annex 1` (Services), on documented instructions from the Controller,
and for no other purpose.

## 3. Categories of data and data subjects (Annex 2)

- Drivers: name, email, phone, wallet ledger, reservation/session records, EV details,
  linked wallet addresses, support tickets.
- Staff users: name, email, role, audit log entries.
- Technical data: logs, request IDs, IP addresses (security logs).

## 4. Processor obligations

1. Process only on documented instructions; notify the Controller if an instruction
   appears to violate applicable law.
2. Confidentiality: restrict access to personnel bound by confidentiality.
3. Security: implement appropriate technical and organisational measures — as
   documented in `docs/compliance/THREAT-MODEL.md` — including access control,
   encryption in transit (TLS), hashing of credentials, audit logging, and periodic
   review.
4. Sub-processors: list in Annex 3; notify the Controller of changes and impose
   equivalent obligations.
5. Assistance: assistance with data-subject requests, DPIAs and breach notifications.
   VoltHub provides self-service export (`GET /me/export`) and erasure (`DELETE /me`).
6. Breach notification: notify the Controller without undue delay (and within the
   time required by law — CERT-In directions require reporting to CERT-In within 6
   hours of noticing a cyber incident) with the information reasonably available.
7. Deletion/return: on termination, return or delete Personal Data except records the
   Processor must retain by law (e.g. financial records under a surrogate id).
8. Audit: make available information reasonably necessary to demonstrate compliance;
   allow audits on reasonable notice.

## 5. Controller obligations

The Controller is responsible for lawful basis/consent, privacy notices to Data
Subjects, accuracy of data, and lawful instructions.

## 6. International transfers

`[Describe: data hosting region, SCCs/adequacy mechanism if EU data is transferred]`.

## 7. Term and liability

Matches the main services agreement; liability capped at `[amount]` except for
security/data-protection breaches where `[amount]`.

## Annexes

1. Services and processing instructions
2. Categories of Personal Data and data subjects
3. Sub-processors (hosting provider, AI sidecar — self-hosted by default, support tools)
4. Technical and organisational measures (reference `THREAT-MODEL.md`)

**Signed:** `[Customer]` / `[Company]`
