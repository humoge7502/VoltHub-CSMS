# VoltHub — IP Register (audit of ownership and third-party rights)

**Date:** 2027-01-01 · **Scope:** repository `humoge7502/VoltHub-CSMS` (MIT), its history,
datasets, models, brand assets. **This is an audit, not a legal opinion.** Ownership of
the whole repository is **not asserted** — the gaps below must be closed by counsel and
by the contributors named.

## 1. Repository licence

| Item             | Finding                                                                                                                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LICENSE`        | MIT (Copyright `2025` / see file). Permissive; allows commercial reuse with attribution.                                                                                                                                  |
| Implication      | MIT grants a licence to everyone; it does **not** assign copyright. A company owning the code exclusively would need assignments from every copyright holder, and cannot revoke the MIT grant for code already published. |
| Open-core option | A future proprietary module must be authored separately (clean-room boundary) and clearly excluded from the MIT repository — cannot retroactively close existing MIT code.                                                |

## 2. Contributors (from `git shortlog -sne --all`)

| Author identity                                                                                              | Commits | Identity resolved?                                                       | IP status                                      |
| ------------------------------------------------------------------------------------------------------------ | ------- | ------------------------------------------------------------------------ | ---------------------------------------------- |
| `humoge7502 <humoge7502@users.noreply.github.com>` / `<318696825+…>` / `Krishna Puri <orayan1267@gmail.com>` | 85      | Three identities, all the founder (confirm email ownership)              | Assignment to company by founder — **to sign** |
| `Devesh Tiwari <deveshtiwari1025@gmail.com>`                                                                 | 15      | External contributor (major v1.8.1 commit, security pass, console layer) | **No assignment on file — action required**    |
| `KanimozhiL16 <KanimozhiL16@users.noreply.github.com>`                                                       | 3       | External contributor                                                     | **No assignment on file — action required**    |
| `dependabot[bot]`                                                                                            | 12      | Automated dependency bumps                                               | No copyright interest                          |

**Finding:** the repository has at least two human contributors beyond the founder.
Before any sale or exclusive licence, obtain a signed IP assignment / contributor licence
(either `docs/legal/IP-ASSIGNMENT-CONTRACTOR.md` or a DCO-style agreement with a
licence-back) from Devesh Tiwari and KanimozhiL16. Their prior contributions are
already licensed to all under MIT, so a buyer would need to accept that. Alternatively
record a written confirmation that those contributions were made as work-for-hire for
the founder — only if that is factually true.

## 3. Third-party code

- Full npm inventory: `docs/ip/THIRD-PARTY-LICENSES.md` + `docs/ip/SBOM.json`
  (356 components, 12 licence families; MIT dominant; notable: **LGPL-3.0-or-later**
  `@img/sharp-libvips-*` pulled by Next.js image tooling, **BlueOak-1.0.0** (glob/minimatch),
  **Apache-2.0/UPL-1.0** `oracledb`, **MPL-2.0?** — verify in the generated table).
- LGPL note: sharp/libvips is used as a separate dynamically-linked library by Next.js
  image optimisation; confirm compliance strategy (attribution + relink rights) or
  avoid the image optimiser in distributed builds.
- SQL schema, PL/SQL packages and OpenAPI spec are original to the repository (no copied
  vendor DDL). No GPL/AGPL code is vendored.
- OCPP specification texts belong to the Open Charge Alliance; the implementation is
  original; no OCA certification/testing tool licence is held.

## 4. Datasets & models

| Source                                             | Licence                                    | Receipt                        |
| -------------------------------------------------- | ------------------------------------------ | ------------------------------ |
| Tennessee charging dataset                         | recorded in `apps/ai/reports/dataset.json` | SHA-256 + provenance           |
| Norway charging dataset                            | recorded in `apps/ai/reports/dataset.json` | SHA-256 + provenance           |
| Korea (figshare `10.6084/m9.figshare.22495141.v1`) | CC-BY-4.0                                  | `apps/ai/reports/dataset.json` |

Action: confirm each dataset's terms permit commercial model training and that model
weights derived from CC-BY data carry required attribution. No customer data was used.

## 5. AI-assisted code provenance

The repository contains code committed after AI-assisted development (including this
session). Under Indian copyright law, authorship of AI-generated works is unsettled;
the practical protections are the human contributions (design, review, tests, commits)
and the IP assignments above. Record the tools used (Hermes/Claude-class assistants) in
the data room if a buyer's diligence asks. No third-party code was knowingly copied.

## 6. Brand, domains, accounts

| Asset           | Status                                                                                                                             |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| "VoltHub" name  | No trademark search or filing done. Clearance search (India classes 9, 42; EU/US) **required**.                                    |
| Domains         | No production domain owned by the project (public demo runs on quick tunnels). **Action:** register a domain.                      |
| GitHub org/repo | `humoge7502/VoltHub-CSMS` (personal account). **Action:** transfer to a company/org owned by the founder; consider repo ownership. |
| Design assets   | `docs/readme-header.png`, `docs/card-volthub.svg`, `docs/social-preview.png` — original; some generated.                           |
| Inventions      | `docs/patent/invention-disclosure.md` exists; no patent filed.                                                                     |

## 7. Prior agreements to check (founder answers needed)

- University / college IP policy (if work began as coursework or on university
  infrastructure).
- Hackathon / competition terms (ownership, publicity, sponsor rights).
- Any employer agreement (invention assignment clauses).
- Any freelance/contract agreements with the contributors.

## 8. Ownership verdict

**UNVERIFIED / NOT READY FOR TRANSACTION.** MIT licence is clean; the founder is the
primary author; two external contributors need assignments; brand and domain are not
secured; dataset redistribution terms for models need confirmation. Until these close,
do not claim the company owns the entire codebase; describe it as "MIT-licensed, founder
maintained, with assignments in progress".
