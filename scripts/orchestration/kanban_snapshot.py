#!/usr/bin/env python3
"""Regenerate the VoltHub agent-Kanban control pane from the Hermes kanban DB.

Reads the durable board (sqlite) and writes docs/orchestration/AGENT-KANBAN.md.
The live board is the source of truth; this file is a committed snapshot for reviewers.

Usage:
  python scripts/orchestration/kanban_snapshot.py \
      [--db "%LOCALAPPDATA%/hermes/kanban/boards/volthub/kanban.db"] \
      [--out docs/orchestration/AGENT-KANBAN.md]

Mapping (Hermes status -> team-orchestration column):
  ready -> Ready | running -> Running | review -> Review | blocked -> Blocked
  done -> Merged | todo/triage/scheduled -> Backlog | archived -> Archived
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "hermes" / "kanban" / "boards" / "volthub" / "kanban.db"
DEFAULT_OUT = ROOT / "docs" / "orchestration" / "AGENT-KANBAN.md"

STATUS_COLUMN = {
    "ready": "Ready",
    "running": "Running",
    "review": "Review",
    "blocked": "Blocked",
    "done": "Merged",
    "todo": "Backlog",
    "triage": "Backlog",
    "scheduled": "Backlog",
    "archived": "Archived",
}
ORDER = {"Running": 0, "Ready": 1, "Review": 2, "Backlog": 3, "Blocked": 4, "Merged": 5, "Archived": 6}
CARD_JSON = re.compile(r"```json\s*(\{.*?\})\s*```", re.DOTALL)


def card_meta(body: str) -> dict:
    m = CARD_JSON.search(body or "")
    if not m:
        return {}
    try:
        return json.loads(m.group(1))
    except Exception:
        return {}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=str(DEFAULT_DB))
    ap.add_argument("--out", default=str(DEFAULT_OUT))
    args = ap.parse_args()
    if not Path(args.db).exists():
        print(f"kanban db not found: {args.db}", file=sys.stderr)
        return 1
    con = sqlite3.connect(f"file:{args.db}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    rows = con.execute(
        "SELECT id,title,body,status,priority,assignee,branch_name,workspace_kind,"
        "substr(workspace_path,1,200) workspace_path,last_heartbeat_at,block_kind,current_run_id "
        "FROM tasks WHERE status != 'archived' ORDER BY priority DESC, id"
    ).fetchall()
    now = dt.datetime.now()
    cards = []
    for r in rows:
        meta = card_meta(r["body"])
        cards.append(
            {
                "id": (meta.get("id") or r["id"]),
                "task": r["id"],
                "title": r["title"],
                "column": STATUS_COLUMN.get(r["status"], r["status"]),
                "status": r["status"],
                "owner": r["assignee"] or "unassigned (human)",
                "branch": r["branch_name"] or meta.get("branch") or "—",
                "workspace": r["workspace_kind"] + (f":{r['workspace_path']}" if r["workspace_path"] else ""),
                "priority": r["priority"],
                "heartbeat": (
                    dt.datetime.fromtimestamp(r["last_heartbeat_at"]).strftime("%H:%M:%S")
                    if r["last_heartbeat_at"]
                    else "—"
                ),
                "gate": meta.get("merge_gate") or "—",
                "handoff": meta.get("handoff") or "—",
                "block_kind": r["block_kind"] or "",
            }
        )
    cards.sort(key=lambda c: (ORDER.get(c["column"], 9), -c["priority"], c["id"]))
    counts = {}
    for c in cards:
        counts[c["column"]] = counts.get(c["column"], 0) + 1
    lines = []
    lines.append("# VoltHub Agent Kanban — control pane")
    lines.append("")
    lines.append(
        "**Snapshot:** " + now.strftime("%Y-%m-%d %H:%M:%S")
        + " · **Board:** `volthub` (Hermes kanban, durable sqlite) · **Source of truth:** the live board, not this file"
    )
    lines.append("")
    lines.append(
        "Regenerate: `python scripts/orchestration/kanban_snapshot.py` · "
        "Inspect: `hermes kanban boards switch volthub` then `hermes kanban ls` / `hermes kanban show <id>`"
    )
    lines.append("")
    lines.append("## State counts")
    lines.append("")
    lines.append("| " + " | ".join(ORDER.keys()) + " |")
    lines.append("| " + " | ".join("---" for _ in ORDER) + " |")
    lines.append("| " + " | ".join(str(counts.get(k, 0)) for k in ORDER) + " |")
    lines.append("")
    lines.append("## Cards")
    lines.append("")
    lines.append("| ID | Title | State | Owner | Branch | ↔ heartbeat | Merge gate | Handoff |")
    lines.append("| --- | --- | --- | --- | --- | --- | --- | --- |")
    for c in cards:
        title = c["title"].replace("|", "/")
        gate = c["gate"].replace("|", "/")
        handoff = c["handoff"].replace("|", "/")
        lines.append(
            f"| {c['id']} | {title} | **{c['column']}** | {c['owner']} | `{c['branch']}` | {c['heartbeat']} | {gate} | {handoff} |"
        )
    lines.append("")
    lines.append("## Blockers and next actions")
    lines.append("")
    lines.append("| Card | Blocker | Owner | Next action |")
    lines.append("| --- | --- | --- | --- |")
    blocked = [c for c in cards if c["column"] == "Blocked"]
    if not blocked:
        lines.append("| — | no blocked cards | — | — |")
    for c in blocked:
        if c["id"] == "VH-04":
            lines.append("| VH-04 | push/PR needs founder approval | founder | `git push -u origin fix/audit-remediation-enterprise-layer` then `gh pr create --fill --base main` (or tell the agent to) |")
        elif c["id"] == "VH-05":
            lines.append("| VH-05 | interviews, pilots, hardware, OCert, pen-test, counsel, contributor IP assignments | founder | run the validation package; book pen-test; get IP assignments signed |")
        elif c["id"] == "VH-06":
            lines.append("| VH-06 | domain/VM/TLS/credentials | founder | provision host + DNS + Caddy prod profile, set prod secrets |")
        elif c["id"] == "VH-00":
            lines.append("| VH-00 | integrator gate: batch 1 must merge before batch 2 promotes | integrator/founder | review+merge VH-11/VH-15/VH-16, then `hermes kanban complete " + c["task"] + "` |")
        elif c["id"] == "VH-07":
            lines.append("| VH-07 | review worker crashed twice (managed_worker_hello_timeout) while host was loaded | orchestrator | retry when load drops; set workspace to dir:C:/Users/shubh/Volthub, then `hermes kanban unblock " + c["task"] + "` |")
        else:
            lines.append(f"| {c['id']} | {c['block_kind'] or 'blocked'} | {c['owner']} | inspect with `hermes kanban show {c['task']}` |")
    lines.append("")
    lines.append("## Dispatch batches")
    lines.append("")
    lines.append("- **Batch 1 (dispatchable):** VH-11 webhook delivery worker — currently **Running** in its own worktree; VH-15 and VH-16 were parked behind the integrator gate after the first dispatch round to avoid concurrent worker startup timeouts.")
    lines.append("- **Gate VH-00:** completing it auto-promotes the parked batch (VH-08, 09, 10, 12, 13, 14, 15, 16) to Ready, one wave at a time.")
    lines.append("- **Batch 2 (parked behind VH-00):** VH-08 id-tag registry (AUD-04), VH-09 audit hash chain (AUD-19), VH-10 enterprise Oracle persistence, VH-12 SSO OIDC, VH-13 residual AUD quick fixes, VH-14 OCPP 2.0.1 gateway slice (also waits on VH-07), VH-15 scale bench, VH-16 enterprise console UI.")
    lines.append("")
    lines.append("## Orchestration notes (this host)")
    lines.append("")
    lines.append("- **Worktree creation via the dispatcher fails on this machine:** `git filter discovery failed` — Hermes hardens `git worktree add` with a 2 s config-discovery probe, while `git config` takes ~4.6 s on this host. Workaround used: pre-create the worktree at `.worktrees/<task-id>` on the task's branch; the dispatcher then reuses it and spawns normally (verified: VH-11 spawned and is running).")
    lines.append("- **Worker hello timeout:** a review worker on VH-07 crashed twice with `managed_worker_hello_timeout` during a heavily loaded period; retry when the host is quieter and use a `dir:` workspace for the uncommitted working-tree review.")
    lines.append("- **No overlapping writes:** every implementation card has its own worktree + branch (`wt/<card>`); the integrator merges them into `fix/audit-remediation-enterprise-layer` sequentially after tests.")
    lines.append("")
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"wrote {args.out} ({len(cards)} cards)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
