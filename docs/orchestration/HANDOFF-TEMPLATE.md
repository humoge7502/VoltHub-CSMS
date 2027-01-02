# Agent handoff template

Copy to `docs/orchestration/handoffs/<CARD-ID>.md` when a card moves Running → Review.
The kanban card body links here; the reviewer reads this file first.

```markdown
# <CARD-ID> — handoff

- **Card / task id:** VH-XX (kanban `t_xxxxxxxx`)
- **Owner:** <profile / agent>
- **Branch / worktree:** `wt/vh-xx-...` · `.worktrees/t_xxxxxxxx`
- **State:** Review
- **What changed (files):** `apps/api/src/...`, `db/oracle/V0xx...`, tests
- **Tests / eval evidence:**
  - `npm test` → exit 0 (paste the tail)
  - `<new test>` → N passed
  - `npx eslint . --max-warnings 0` / `npx prettier --check .` → clean
  - `node scripts/gen-openapi.js --check` → in sync (if API changed)
- **Merge gate status:** PASS / FAIL / PENDING (name the exact failing gate)
- **Risks, follow-ups, open questions:**
- **Rollback:** `git checkout <base-branch>` / revert commit `<sha>`
```

Rules:

- Evidence is a command **and** its result, never "works".
- The reviewer is the one who calls `kanban_complete`; the implementer moves the card to
  Review with `request-review` (or `hermes kanban request-review`).
- Do not merge a card whose merge gate is FAIL or missing; send it back with
  `request-changes`.
