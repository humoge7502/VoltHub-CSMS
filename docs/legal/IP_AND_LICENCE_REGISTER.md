# VoltHub IP Ownership, Licence Inventory & Legal Readiness Register

**Important disclaimer:** This register is an engineering inventory, not legal advice. All legal templates require qualified legal counsel review before execution. Do not incorporate a company, issue shares, transfer assets, or make legal representations without authorised human execution.

## 1. Repository Licensing Audit

- Existing repository licence: **MIT** (`LICENSE`). Preserve MIT rights for all existing code; do not retroactively restrict existing open-source rights.
- Contributions: audit git contributors and confirm employment/contractor/university/competition IP assignments before asserting exclusive ownership.
- Clean separation strategy: future proprietary modules (e.g., proprietary optimisation tuning, enterprise connectors, hosted SaaS control plane) must be separated lawfully without violating MIT obligations on existing public code.

## 2. Third-Party Dependencies & SBOM

- Node workspace dependencies (lockfiles): `express`, `ws`, `pino`, `pg`, `oracledb` (optional), `@node-rs/argon2`, `ethers`, `cors`, `express-rate-limit`, `jsonwebtoken`; web: `next`, `react`, `react-dom`, `lucide-react`; dev: `eslint`, `prettier`, `c8`, `playwright`.
- AI sidecar Python dependencies: `apps/ai/requirements.txt` (pinned).
- Run `node scripts/generate-sbom.js` to emit CycloneDX-style inventory `docs/legal/sbom.json`.
- Dataset provenance: `docs/ai-platform.md` (three public datasets: Tennessee, Norway, Korea — document upstream dataset licences before commercial redistribution).

## 3. IP Register

| Asset                                            | Type             | Owner status                   | Action required                                                      |
| ------------------------------------------------ | ---------------- | ------------------------------ | -------------------------------------------------------------------- |
| VoltHub CSMS source (MIT repo)                   | Copyright / code | Repository contributor history | Confirm contributor IP assignments                                   |
| FC-HCC acceptance-envelope scheduling (ADR-0015) | Technical method | Published in repo              | Counsel patentability review (`docs/patent/invention-disclosure.md`) |
| VoltHub name / logo                              | Trademark        | Unverified                     | Trademark search & filing by counsel                                 |
| Domain names                                     | Domain           | Owner-managed                  | Verify registrar ownership                                           |
| AI trained model weights                         | Model artifact   | Trained on public datasets     | Confirm dataset licence compatibility                                |

## 4. Legal Templates Required (HUMAN/LEGAL REVIEW)

- Founder IP assignment, Employee invention assignment, Contractor IP assignment
- Mutual NDA, Confidentiality policy, Contributor Licence Agreement
- Data Processing Agreement (DPA), Privacy Policy (`/legal/privacy` draft), Terms of Service (`/legal/terms` draft)
- Customer contract checklist, Software licence strategy
  All templates below are explicitly marked **DRAFT — LEGAL REVIEW REQUIRED**.
