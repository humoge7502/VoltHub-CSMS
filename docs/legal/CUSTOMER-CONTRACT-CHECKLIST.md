# First Customer Contract — checklist (working document)

Before the first paid customer signs, confirm each item. `[owner]` and status are filled
by the founder; this is an internal checklist, not a contract.

| #   | Item                                                                                       | Status | Where                                       |
| --- | ------------------------------------------------------------------------------------------ | ------ | ------------------------------------------- |
| 1   | Entity incorporated; PAN, GSTIN ready                                                      | ☐      | founder                                     |
| 2   | Founder IP assignment executed (`IP-ASSIGNMENT-FOUNDER.md`)                                | ☐      | legal                                       |
| 3   | Contributor/contractor IP assignments for every commit author                              | ☐      | `docs/ip/IP-REGISTER.md`                    |
| 4   | Terms of Service finalised & signed per Order Form                                         | ☐      | `TERMS-OF-SERVICE-DRAFT.md`                 |
| 5   | DPA + Privacy Policy finalised; Grievance Officer named                                    | ☐      | `DPA-TEMPLATE.md`                           |
| 6   | Order Form: plan, connector count, price, term, SLA numbers                                | ☐      | `docs/business-model.md`                    |
| 7   | Deployment model confirmed (SaaS shared vs single-operator VM; data region)                | ☐      | `DEPLOY.md`                                 |
| 8   | TLS/wss and production overlay configured (`NODE_ENV=production`, secrets)                 | ☐      | `infra/docker-compose.prod.yml`             |
| 9   | Admin bootstrap password rotated; demo credentials disabled                                | ☐      | `DEPLOY.md` §8                              |
| 10  | Site power caps & OCPP commissioning verified; control mode starts OFF                     | ☐      | `docs/ocpp-1.6-conformance.md`              |
| 11  | Charger compatibility list limited to what was tested (simulator only until hardware test) | ☐      | `docs/ocpp-1.6-conformance.md`              |
| 12  | Backup/restore runbook tested on the customer's deployment                                 | ☐      | `DEPLOY.md`                                 |
| 13  | Support channels + hours + escalation contact agreed                                       | ☐      | `docs/commercial/ONBOARDING-AND-SUPPORT.md` |
| 14  | Security questionnaire answers prepared (use THREAT-MODEL + ASVS mapping)                  | ☐      | compliance docs                             |
| 15  | Invoice/GST fields agreed; payment route (bank/UPI/PSP) confirmed                          | ☐      | finance                                     |
| 16  | Data export path shown to customer (`GET /me/export`, station reports)                     | ☐      | API docs                                    |
| 17  | Pilot success criteria & ROI measurement baseline agreed                                   | ☐      | `docs/commercial/ROI-CALCULATOR.md`         |
| 18  | Legal review sign-off recorded (counsel name, date)                                        | ☐      | legal                                       |
