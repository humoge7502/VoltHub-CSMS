# Legal & corporate template pack — status

> **Everything in this folder is a DRAFT TEMPLATE for review by qualified counsel.**
> Nothing here is legal advice, executed, or binding. Do not send, sign, or publish
> without a lawyer's sign-off and the founder's explicit approval.

| File                             | Purpose                                                                    | Status            |
| -------------------------------- | -------------------------------------------------------------------------- | ----------------- |
| `IP-ASSIGNMENT-FOUNDER.md`       | Founder assignment of IP in the repository and related work to the company | draft — counsel   |
| `IP-ASSIGNMENT-CONTRACTOR.md`    | Contractor/consultant invention & IP assignment + confidentiality          | draft — counsel   |
| `NDA-MUTUAL.md`                  | Mutual NDA for customer/partner/investor conversations                     | draft — counsel   |
| `CONTRIBUTOR-AGREEMENT.md`       | Open-source contributor licence grant / DCO-style terms                    | draft — counsel   |
| `DPA-TEMPLATE.md`                | Data processing agreement (controller/processor) for customers             | draft — counsel   |
| `PRIVACY-POLICY-DRAFT.md`        | Public privacy policy (India DPDP + GDPR-shaped)                           | draft — counsel   |
| `TERMS-OF-SERVICE-DRAFT.md`      | SaaS/self-hosted terms, SLA reference, acceptable use                      | draft — counsel   |
| `CUSTOMER-CONTRACT-CHECKLIST.md` | Checklist for the first real customer contract                             | working checklist |

## Open ownership questions (must be answered before any transaction)

1. **Who wrote the existing repository?** Git history shows commits by multiple names
   (see `docs/ip/IP-REGISTER.md` §contributors). Each human contributor needs an IP
   assignment (or the repo is MIT-licensed, which grants a licence but does **not**
   assign copyright).
2. **University / competition / employer agreements.** Confirm no prior agreement
   (college IP policy, hackathon rules, employment contract) claims the work.
3. **MIT licence obligations.** The repository is MIT (LICENSE). Third-party
   obligations are inventoried in `docs/ip/THIRD-PARTY-LICENSES.md`. A future proprietary
   module cannot retro-license MIT code already published — an open-core split must be
   scoped to new, separately authored modules.
4. **Trademark.** "VoltHub" availability (India class 9/42; EU/US) not searched —
   counsel to run a clearance search before spend on brand.
5. **Datasets.** AI training uses public datasets (Tennessee, Norway, Korea) with
   licences recorded in `apps/ai/reports/dataset.json` — verify redistribution terms
   before shipping model weights in a commercial product.
