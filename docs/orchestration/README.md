# VoltHub team orchestration (agent Kanban)

This directory is the **control pane** for running VoltHub work as a multi-agent team
per the `team-agent-orchestration` skill. The live board is Hermes Kanban (durable
sqlite, shared across Hermes profiles); `AGENT-KANBAN.md` is a committed snapshot.

## Where the board lives

- Board slug: `volthub` — `hermes kanban boards switch volthub`
- DB: `%LOCALAPPDATA%\hermes\kanban\boards\volthub\kanban.db`
- Snapshot (regenerate): `python scripts/orchestration/kanban_snapshot.py`

## Card contract

Every card body opens with a fenced JSON block matching the skill schema:
`id, title, owner, state, branch, worktree, acceptance, merge_gate, handoff`, followed by
scope, out-of-bounds files, acceptance checklist and evidence. See `AGENT-KANBAN.md`
for the current cards (VH-00 … VH-16).

## State mapping

| Hermes status | Skill column | Meaning                                                 |
| ------------- | ------------ | ------------------------------------------------------- |
| `ready`       | Ready        | shaped, owned, worktree + branch assigned, dispatchable |
| `running`     | Running      | a worker has claimed it                                 |
| `review`      | Review       | work complete, awaiting reviewer/integration            |
| `blocked`     | Blocked      | needs a human (needs_input) or a repair                 |
| `done`        | Merged       | reviewed / integrated into the delivery branch          |
| `todo`        | Backlog      | shaped but gated behind a parent (VH-00 gate or VH-07)  |
| `archived`    | Archived     | discarded / test rows                                   |

## Flow used here

1. **Shape** cards with one owner, file scope, acceptance, merge gate, handoff path.
2. **Isolate** implementation cards in git worktrees: branch `wt/vh-XX-...`, path
   `.worktrees/<kanban-task-id>` (ignored by git).
3. **Run** at most one dispatchable batch at a time. Batch 2 waits on the **VH-00
   integrator gate** (children of a non-done parent stay in `todo`; completing the gate
   auto-promotes them).
4. **Review** with evidence: `npm test`, targeted new tests, eslint, prettier, OpenAPI
   drift check; handoff note in `docs/orchestration/handoffs/VH-XX.md`.
5. **Merge** sequentially on the integration branch
   `fix/audit-remediation-enterprise-layer`, then complete the card.

## Host-specific workaround (important)

Hermes hardens `git worktree add` with a 2-second config-discovery probe. On this
Windows host `git config` takes ~4.6 s, so dispatcher-created worktrees fail with
`git filter discovery failed`. **Fix/usage:** pre-create the worktree before the card
becomes Ready:

```bash
git worktree add .worktrees/<kanban-task-id> -b wt/vh-XX-... HEAD
```

The dispatcher's `_ensure_git_worktree` sees the existing worktree on the right branch
and reuses it (verified with VH-11 running end-to-end). `.worktrees/` is git-ignored.

Known second issue: a spawned worker can die with `managed_worker_hello_timeout` when
the host is loaded — retry such cards when quiet; use a `dir:` workspace for the
uncommitted-worktree review card (VH-07).

## Blockers (who + next action)

See `AGENT-KANBAN.md` §"Blockers and next actions" — human items are VH-04 (push + PR),
VH-05 (external validation), VH-06 (production deployment); orchestrator items are
VH-00 (gate), VH-07 (review retry).
