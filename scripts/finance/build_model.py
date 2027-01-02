#!/usr/bin/env python3
"""Build VoltHub's editable financial model workbook and print the planning numbers.

Output: docs/company/VoltHub-Financial-Model.xlsx  (7 sheets, formula-driven)
Requires: openpyxl (pip install openpyxl) — only needed to regenerate the workbook.

THE MODEL IS A PLANNING TOOL, NOT A FORECAST, VALUATION OR INVESTMENT ADVICE.
Every input is an editable assumption (yellow cells). Blue = input; black = formula.
Run: python scripts/finance/build_model.py
"""
from __future__ import annotations

import json
import os
import sys

try:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter
except Exception as exc:  # pragma: no cover
    print("openpyxl is required: pip install openpyxl", exc)
    sys.exit(1)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "docs", "company")
os.makedirs(OUT_DIR, exist_ok=True)
OUT = os.path.join(OUT_DIR, "VoltHub-Financial-Model.xlsx")

YEARS = [2027, 2028, 2029, 2030, 2031]
SCENARIOS = ["Conservative", "Base", "Aggressive"]

# ---- Inputs (all editable assumptions; update here or directly in the workbook) ----
ASSUMP = {
    "connectors_end": {
        "Conservative": [120, 300, 650, 1300, 2200],
        "Base": [350, 900, 2100, 4200, 7500],
        "Aggressive": [1000, 3000, 8000, 18000, 35000],
    },
    "grid_share": {"Conservative": 0.10, "Base": 0.25, "Aggressive": 0.35},
    "price_network": 12.0,  # $/connector/month (published)
    "price_grid": 29.0,
    "services_pct": {"Conservative": 0.05, "Base": 0.08, "Aggressive": 0.12},
    "infra_pct": {"Conservative": 0.04, "Base": 0.04, "Aggressive": 0.04},
    "infra_fixed": {"Conservative": 3000, "Base": 3000, "Aggressive": 5000},
    "payment_support_pct": {"Conservative": 0.02, "Base": 0.02, "Aggressive": 0.025},
    "fte": {
        "Conservative": [1, 2, 3.5, 6, 8],
        "Base": [2, 4, 7, 12, 18],
        "Aggressive": [3, 7, 14, 24, 36],
    },
    "cost_per_fte": {"Conservative": 20000, "Base": 28000, "Aggressive": 35000},
    "sm_pct": {"Conservative": 0.12, "Base": 0.18, "Aggressive": 0.25},
    "ga_pct": {"Conservative": 0.06, "Base": 0.08, "Aggressive": 0.08},
    "ga_fixed": {"Conservative": 4000, "Base": 6000, "Aggressive": 8000},
    "tooling_fixed": {"Conservative": 3000, "Base": 5000, "Aggressive": 8000},
    "tooling_pct": {"Conservative": 0.02, "Base": 0.03, "Aggressive": 0.03},
    "legal_2027": {"Conservative": 8000, "Base": 15000, "Aggressive": 25000},
    "legal_annual": {"Conservative": 3000, "Base": 5000, "Aggressive": 8000},
    "starting_cash": {"Conservative": 40000, "Base": 250000, "Aggressive": 600000},
}

# ---- Cap table / exit inputs ----
CAP = {
    "founder_shares": 9_000_000,
    "esop_shares": 1_000_000,
    "pre_seed": {"name": "Pre-seed", "raise": 250_000, "pre_money": 2_000_000},
    "seed": {"name": "Seed", "raise": 1_500_000, "pre_money": 6_000_000},
    "series_a": {"name": "Series A (optional)", "raise": 5_000_000, "pre_money": 20_000_000, "include": False},
    "exit_values": [1_000_000, 1_500_000, 2_000_000, 2_500_000, 3_000_000, 5_000_000, 7_500_000, 10_000_000, 15_000_000, 25_000_000, 50_000_000],
}
TARGET_FOUNDER_PROCEEDS = 1_000_000

# ---- Styles ----
INPUT_FILL = PatternFill("solid", fgColor="FFF6CC")
INPUT_FONT = Font(color="1F4E9E")
BOLD = Font(bold=True)
TITLE = Font(bold=True, size=14)
HEAD_FILL = PatternFill("solid", fgColor="E8EEF7")
NOTE_FONT = Font(italic=True, size=9, color="666666")


def header(ws, row, values, bold=True):
    for i, v in enumerate(values):
        c = ws.cell(row=row, column=1 + i, value=v)
        if bold:
            c.font = BOLD
            c.fill = HEAD_FILL
        c.alignment = Alignment(vertical="top", wrap_text=True)


def input_cell(ws, row, col, value, fmt=None):
    c = ws.cell(row=row, column=col, value=value)
    c.fill = INPUT_FILL
    c.font = INPUT_FONT
    if fmt:
        c.number_format = fmt
    return c


def build():
    wb = Workbook()

    # ---------------- README ----------------
    ws = wb.active
    ws.title = "README"
    ws["A1"] = "VoltHub CSMS — Financial Model (editable planning workbook)"
    ws["A1"].font = TITLE
    lines = [
        "Generated: 2027-01-01 · Currency: USD · Horizon: 2027–2031 (5 planning years).",
        "",
        "PURPOSE: a transparent, editable planning model for the business described in docs/business-model.md.",
        "It is NOT a forecast, NOT a valuation, NOT investment advice, and contains no customer commitments.",
        "",
        "HOW TO EDIT: yellow cells with blue text are inputs. Change them in the Assumptions sheet",
        "(connector ramp, pricing mix, FTE, cost ratios) and the Model / UnitEconomics / CapTable sheets recalculate.",
        "All other cells are formulas or written values.",
        "",
        "SCENARIOS: Conservative / Base / Aggressive are three independent input sets for the same model.",
        "",
        "KEY SOURCES:",
        " - Published pricing: docs/business-model.md (Network $12, Grid $29 per connector / month; Garage free ≤10 connectors).",
        " - Cost anchors: infra < 4% of revenue at launch scale (docs/business-model.md §6); India-loaded FTE cost assumptions.",
        " - Measured product evidence: docs/perf.md (E1b, E3, E6 benchmarks), docs/verification.md.",
        "",
        "WHAT THIS MODEL DOES NOT DO: no taxes, no working-capital timing, no FX, no churn modelling",
        "(retention is assumed via net connector growth), no customer-level CAC by channel.",
        "",
        "COLOUR LEGEND: yellow+blue = input · black = calculation/value · grey italic = note.",
    ]
    for i, t in enumerate(lines, start=3):
        ws.cell(row=i, column=1, value=t)
    ws.column_dimensions["A"].width = 120

    # ---------------- Assumptions ----------------
    wa = wb.create_sheet("Assumptions")
    wa["A1"] = "Assumptions — edit yellow cells"
    wa["A1"].font = TITLE
    header(wa, 2, ["Assumption", "Unit", "Conservative", "Base", "Aggressive", "Notes"])
    r = 3
    # scenario-level inputs
    wa.cell(row=r, column=1, value="Grid tier share of connectors (mix)")
    wa.cell(row=r, column=2, value="share")
    for j, s in enumerate(SCENARIOS):
        input_cell(wa, r, 3 + j, ASSUMP["grid_share"][s], "0%")
    wa.cell(row=r, column=6, value="Network $12 vs Grid $29 per connector/month").font = NOTE_FONT
    grid_share_row = r
    r += 1

    wa.cell(row=r, column=1, value="Fully-loaded cost per FTE")
    wa.cell(row=r, column=2, value="$/yr")
    for j, s in enumerate(SCENARIOS):
        input_cell(wa, r, 3 + j, ASSUMP["cost_per_fte"][s], "#,##0")
    wa.cell(row=r, column=6, value="India-loaded blended (founder + engineers + support)").font = NOTE_FONT
    cost_fte_row = r
    r += 1

    single_rows = {
        "Services revenue (% of subscription)": ("services_pct", "share", "0%"),
        "Infrastructure COGS (% of subscription)": ("infra_pct", "share", "0%"),
        "Infrastructure fixed ($/yr)": ("infra_fixed", "$/yr", "#,##0"),
        "Payment & support (% of revenue)": ("payment_support_pct", "share", "0.0%"),
        "Sales & marketing (% of revenue)": ("sm_pct", "share", "0%"),
        "G&A (% of revenue)": ("ga_pct", "share", "0%"),
        "G&A fixed ($/yr)": ("ga_fixed", "$/yr", "#,##0"),
        "Tooling & R&D fixed ($/yr)": ("tooling_fixed", "$/yr", "#,##0"),
        "Tooling & R&D (% of revenue)": ("tooling_pct", "share", "0%"),
        "Legal/compliance 2027 one-off": ("legal_2027", "$", "#,##0"),
        "Legal/compliance annual": ("legal_annual", "$/yr", "#,##0"),
        "Starting cash (2027-01-01)": ("starting_cash", "$", "#,##0"),
    }
    row_of = {"grid_share": grid_share_row, "cost_per_fte": cost_fte_row}
    for label, (key, unit, fmt) in single_rows.items():
        wa.cell(row=r, column=1, value=label)
        wa.cell(row=r, column=2, value=unit)
        for j, s in enumerate(SCENARIOS):
            input_cell(wa, r, 3 + j, ASSUMP[key][s], fmt)
        row_of[key] = r
        r += 1

    wa.cell(row=r, column=1, value="Price — Network tier").font = BOLD
    wa.cell(row=r, column=2, value="$/connector/month")
    for j in range(3):
        input_cell(wa, r, 3 + j, ASSUMP["price_network"], "#,##0.00")
    row_of["price_network"] = r
    r += 1
    wa.cell(row=r, column=1, value="Price — Grid tier").font = BOLD
    wa.cell(row=r, column=2, value="$/connector/month")
    for j in range(3):
        input_cell(wa, r, 3 + j, ASSUMP["price_grid"], "#,##0.00")
    row_of["price_grid"] = r
    r += 1

    # Blended ARPU formula row
    wa.cell(row=r, column=1, value="Blended ARPU (computed)").font = BOLD
    wa.cell(row=r, column=2, value="$/connector/month")
    for j in range(3):
        col = 3 + j
        wa.cell(
            row=r,
            column=col,
            value=f"=ROUND({get_column_letter(col)}{row_of['price_network']}*(1-{get_column_letter(col)}{grid_share_row})"
            f"+{get_column_letter(col)}{row_of['price_grid']}*{get_column_letter(col)}{grid_share_row},2)",
        ).number_format = "#,##0.00"
    row_of["arpu"] = r
    r += 2

    # per-year tables: connectors, FTE
    wa.cell(row=r, column=1, value="Paying connectors — end of year (the ramp)").font = BOLD
    r += 1
    header(wa, r, ["Scenario"] + [str(y) for y in YEARS])
    r += 1
    conn_start = {}
    for s in SCENARIOS:
        wa.cell(row=r, column=1, value=s).font = BOLD
        for j, v in enumerate(ASSUMP["connectors_end"][s]):
            input_cell(wa, r, 2 + j, v, "#,##0")
        conn_start[s] = r
        r += 1
    r += 1

    wa.cell(row=r, column=1, value="FTE — average headcount").font = BOLD
    r += 1
    header(wa, r, ["Scenario"] + [str(y) for y in YEARS])
    r += 1
    fte_start = {}
    for s in SCENARIOS:
        wa.cell(row=r, column=1, value=s).font = BOLD
        for j, v in enumerate(ASSUMP["fte"][s]):
            input_cell(wa, r, 2 + j, v, "0.0")
        fte_start[s] = r
        r += 1

    # ---------------- Model ----------------
    wm = wb.create_sheet("Model")
    wm["A1"] = "5-year P&L by scenario (USD) — formulas reference the Assumptions sheet"
    wm["A1"].font = TITLE
    blocks = {}
    row = 3
    for s in SCENARIOS:
        col_assum = 3 + SCENARIOS.index(s)  # C, D, E on Assumptions
        L = get_column_letter(col_assum)
        wm.cell(row=row, column=1, value=f"Scenario: {s}").font = Font(bold=True, size=12)
        row += 1
        header(wm, row, ["Line item"] + [str(y) for y in YEARS])
        row += 1
        b = {"start": row}
        # rows: connectors end, avg connectors, subscription, services, total rev, infra, payment/support, gross profit,
        # personnel, S&M, G&A, tooling, legal, total opex, EBITDA, cumulative, cash, funding gap (min)
        wm.cell(row=row, column=1, value="Paying connectors (end of year)")
        for j in range(5):
            wm.cell(row=row, column=2 + j, value=f"=Assumptions!{get_column_letter(2 + j)}{conn_start[s]}")
        b["conn"] = row
        row += 1
        wm.cell(row=row, column=1, value="Average paying connectors")
        for j in range(5):
            c = get_column_letter(2 + j)
            prev = f"0" if j == 0 else f"{get_column_letter(1 + j)}{b['conn']}"
            wm.cell(row=row, column=2 + j, value=f"=ROUND(({prev}+{c}{b['conn']})/2,0)")
        b["avgconn"] = row
        row += 1
        wm.cell(row=row, column=1, value="Subscription revenue")
        for j in range(5):
            c = get_column_letter(2 + j)
            wm.cell(row=row, column=2 + j, value=f"={c}{b['avgconn']}*Assumptions!${L}${row_of['arpu']}*12")
            wm.cell(row=row, column=2 + j).number_format = "#,##0"
        b["sub"] = row
        row += 1
        wm.cell(row=row, column=1, value="Services / implementation revenue")
        for j in range(5):
            c = get_column_letter(2 + j)
            wm.cell(row=row, column=2 + j, value=f"={c}{b['sub']}*Assumptions!${L}${row_of['services_pct']}")
        b["svc"] = row
        row += 1
        wm.cell(row=row, column=1, value="Total revenue").font = BOLD
        for j in range(5):
            c = get_column_letter(2 + j)
            wm.cell(row=row, column=2 + j, value=f"={c}{b['sub']}+{c}{b['svc']}")
        b["rev"] = row
        row += 1
        wm.cell(row=row, column=1, value="Infrastructure COGS")
        for j in range(5):
            c = get_column_letter(2 + j)
            wm.cell(row=row, column=2 + j, value=f"={c}{b['sub']}*Assumptions!${L}${row_of['infra_pct']}+Assumptions!${L}${row_of['infra_fixed']}")
        b["infra"] = row
        row += 1
        wm.cell(row=row, column=1, value="Payment & support COGS")
        for j in range(5):
            c = get_column_letter(2 + j)
            wm.cell(row=row, column=2 + j, value=f"={c}{b['rev']}*Assumptions!${L}${row_of['payment_support_pct']}")
        b["pay"] = row
        row += 1
        wm.cell(row=row, column=1, value="Gross profit").font = BOLD
        for j in range(5):
            c = get_column_letter(2 + j)
            wm.cell(row=row, column=2 + j, value=f"={c}{b['rev']}-{c}{b['infra']}-{c}{b['pay']}")
        b["gp"] = row
        row += 1
        wm.cell(row=row, column=1, value="Personnel")
        for j in range(5):
            c = get_column_letter(2 + j)
            wm.cell(row=row, column=2 + j, value=f"=Assumptions!{get_column_letter(2 + j)}{fte_start[s]}*Assumptions!${L}${row_of['cost_per_fte']}")
        b["pers"] = row
        row += 1
        wm.cell(row=row, column=1, value="Sales & marketing")
        for j in range(5):
            c = get_column_letter(2 + j)
            wm.cell(row=row, column=2 + j, value=f"={c}{b['rev']}*Assumptions!${L}${row_of['sm_pct']}")
        b["sm"] = row
        row += 1
        wm.cell(row=row, column=1, value="G&A")
        for j in range(5):
            c = get_column_letter(2 + j)
            wm.cell(row=row, column=2 + j, value=f"={c}{b['rev']}*Assumptions!${L}${row_of['ga_pct']}+Assumptions!${L}${row_of['ga_fixed']}")
        b["ga"] = row
        row += 1
        wm.cell(row=row, column=1, value="Tooling, cloud & R&D")
        for j in range(5):
            c = get_column_letter(2 + j)
            wm.cell(row=row, column=2 + j, value=f"={c}{b['rev']}*Assumptions!${L}${row_of['tooling_pct']}+Assumptions!${L}${row_of['tooling_fixed']}")
        b["tool"] = row
        row += 1
        wm.cell(row=row, column=1, value="Legal & compliance")
        for j in range(5):
            c = get_column_letter(2 + j)
            if j == 0:
                wm.cell(row=row, column=2 + j, value=f"=Assumptions!${L}${row_of['legal_2027']}")
            else:
                wm.cell(row=row, column=2 + j, value=f"=Assumptions!${L}${row_of['legal_annual']}")
        b["legal"] = row
        row += 1
        wm.cell(row=row, column=1, value="Total operating expenses").font = BOLD
        for j in range(5):
            c = get_column_letter(2 + j)
            wm.cell(row=row, column=2 + j, value=f"={c}{b['pers']}+{c}{b['sm']}+{c}{b['ga']}+{c}{b['tool']}+{c}{b['legal']}")
        b["opex"] = row
        row += 1
        wm.cell(row=row, column=1, value="EBITDA").font = BOLD
        for j in range(5):
            c = get_column_letter(2 + j)
            wm.cell(row=row, column=2 + j, value=f"={c}{b['gp']}-{c}{b['opex']}")
        b["ebitda"] = row
        row += 1
        wm.cell(row=row, column=1, value="Cash at year end (before new funding)")
        b["cash"] = row
        for j in range(5):
            c = get_column_letter(2 + j)
            prev = f"Assumptions!${L}${row_of['starting_cash']}" if j == 0 else f"{get_column_letter(1 + j)}{row}"
            wm.cell(row=row, column=2 + j, value=f"={prev}+{c}{b['ebitda']}")
        row += 1
        wm.cell(row=row, column=1, value="Minimum additional funding needed (if negative)").font = BOLD
        wm.cell(row=row, column=2, value=f"=MAX(0,-MIN({get_column_letter(2)}{b['cash']}:{get_column_letter(6)}{b['cash']}))")
        wm.cell(row=row, column=2).number_format = "#,##0"
        b["funding"] = row
        row += 3
        blocks[s] = b

    for col in range(1, 7):
        wm.column_dimensions[get_column_letter(col)].width = 42 if col == 1 else 14

    # ---------------- Unit economics ----------------
    wu = wb.create_sheet("UnitEconomics")
    wu["A1"] = "Unit economics (Year 5 snapshot, computed from Model)"
    wu["A1"].font = TITLE
    header(wu, 2, ["Metric", "Conservative", "Base", "Aggressive", "Definition"])
    rows = [
        ("Blended ARPU", "=Assumptions!{L}arpu", "$/connector/month"),
        ("Gross margin (Y5)", None, "gross profit / total revenue in 2031"),
        ("New connectors added in 2031", None, "end-2031 minus end-2030"),
        ("S&M spend 2031", None, "from Model"),
        ("CAC (S&M / new connectors)", None, "fully-loaded S&M / net adds"),
        ("LTV (3-year, gross margin)", None, "ARPU×12×gross margin×3 years"),
        ("LTV : CAC", None, "rule-of-thumb sanity ratio"),
    ]
    # fill formulas explicitly to avoid string templates errors
    for i, (label, _, definition) in enumerate(rows):
        wu.cell(row=3 + i, column=1, value=label).font = BOLD
        wu.cell(row=3 + i, column=5, value=definition)
    for si, s in enumerate(SCENARIOS):
        col = 2 + si
        L = get_column_letter(2 + si)
        b = blocks[s]
        arpu_cell = f"Assumptions!{get_column_letter(3 + si)}{row_of['arpu']}"
        wu.cell(row=3, column=col, value=f"={arpu_cell}").number_format = "#,##0.00"
        wu.cell(row=4, column=col, value=f"=Model!F{b['gp']}/Model!F{b['rev']}").number_format = "0.0%"
        wu.cell(row=5, column=col, value=f"=Model!F{b['conn']}-Model!E{b['conn']}").number_format = "#,##0"
        wu.cell(row=6, column=col, value=f"=Model!F{b['sm']}").number_format = "#,##0"
        wu.cell(row=7, column=col, value=f"=IF({get_column_letter(col)}{5}<=0,0,{get_column_letter(col)}{6}/{get_column_letter(col)}{5})").number_format = "#,##0"
        wu.cell(row=8, column=col, value=f"={get_column_letter(col)}{3}*12*{get_column_letter(col)}{4}*3").number_format = "#,##0"
        wu.cell(row=9, column=col, value=f"=IFERROR({get_column_letter(col)}{8}/{get_column_letter(col)}{7},0)").number_format = "0.0"
    wu.cell(row=11, column=1, value="Note: CAC here is fully-loaded S&M divided by net connector adds — a planning proxy, not a channel-level CAC.").font = NOTE_FONT
    wu.column_dimensions["A"].width = 34
    wu.column_dimensions["E"].width = 46

    # ---------------- Cap table ----------------
    wc = wb.create_sheet("CapTable")
    wc["A1"] = "Fully diluted cap table (illustrative) — edit yellow inputs"
    wc["A1"].font = TITLE
    header(wc, 2, ["Round", "Shares issued", "Cumulative shares", "Price / share", "Raised ($)", "Pre-money ($)", "Post-money ($)", "Investor % (post)"])
    r = 3
    wc.cell(row=r, column=1, value="Founders (common)").font = BOLD
    input_cell(wc, r, 2, CAP["founder_shares"], "#,##0")
    wc.cell(row=r, column=3, value=f"=B{r}")
    r += 1
    wc.cell(row=r, column=1, value="ESOP pool (reserved)").font = BOLD
    input_cell(wc, r, 2, CAP["esop_shares"], "#,##0")
    wc.cell(row=r, column=3, value=f"=C{r - 1}+B{r}")
    r += 1
    wc.cell(row=r, column=1, value="Opening fully diluted").font = BOLD
    wc.cell(row=r, column=3, value=f"=C{r - 1}")
    r += 1
    opening_row = r - 1
    round_rows = {}
    for key in ("pre_seed", "seed", "series_a"):
        info = CAP[key]
        wc.cell(row=r, column=1, value=info["name"])
        input_cell(wc, r, 5, info["raise"], "#,##0")
        input_cell(wc, r, 6, info["pre_money"], "#,##0")
        wc.cell(row=r, column=7, value=f"=E{r}+F{r}").number_format = "#,##0"
        wc.cell(row=r, column=4, value=f"=IF(C{r - 1}=0,0,F{r}/C{r - 1})").number_format = "#,##0.00"
        wc.cell(row=r, column=2, value=f"=IF(D{r}=0,0,E{r}/D{r})").number_format = "#,##0"
        wc.cell(row=r, column=3, value=f"=C{r - 1}+B{r}").number_format = "#,##0"
        wc.cell(row=r, column=8, value=f"=IF(G{r}=0,0,E{r}/G{r})").number_format = "0.0%"
        round_rows[key] = r
        r += 1
    if not CAP["series_a"]["include"]:
        wc.cell(row=round_rows["series_a"], column=1, value=f"{CAP['series_a']['name']} — NOT included in base cap table (toggle: add raise to include)").font = NOTE_FONT
    wc.cell(row=r + 1, column=1, value="Founder ownership computed on the rows below (with / without optional Series A).").font = NOTE_FONT
    # ownership summary (without Series A / with Series A)
    r2 = r + 3
    header(wc, r2, ["Holder", "After pre-seed", "After seed", "After optional Series A", "Basis"])
    rows = [
        ("Founders", "founder_shares"),
        ("ESOP pool (unallocated)", "esop_shares"),
    ]
    # compute using formulas: holding / total at each stage
    totals = {
        "after pre": f"C{round_rows['pre_seed']}",
        "after seed": f"C{round_rows['seed']}",
        "after A": f"C{round_rows['series_a']}",
    }
    r3 = r2 + 1
    for label, cellname in rows:
        wc.cell(row=r3, column=1, value=label)
        src = f"$B${3 if cellname == 'founder_shares' else 4}"
        wc.cell(row=r3, column=2, value=f"={src}/{totals['after pre']}").number_format = "0.0%"
        wc.cell(row=r3, column=3, value=f"={src}/{totals['after seed']}").number_format = "0.0%"
        wc.cell(row=r3, column=4, value=f"={src}/{totals['after A']}").number_format = "0.0%"
        r3 += 1
    wc.cell(row=r3, column=1, value="Investors (all preferred)")
    for cidx, tkey in ((2, "after pre"), (3, "after seed"), (4, "after A")):
        wc.cell(row=r3, column=cidx, value=f"=1-B{r3 - 2}-B{r3 - 1}" if cidx == 2 else f"=1-{get_column_letter(cidx)}{r3 - 2}-{get_column_letter(cidx)}{r3 - 1}").number_format = "0.0%"
    r3 += 2

    # ---- exit waterfall ----
    wc.cell(row=r3, column=1, value="Exit waterfall — 1x non-participating preference, as-converted vs preference (greater-of)").font = BOLD
    r3 += 1
    header(
        wc,
        r3,
        [
            "Exit equity value ($)",
            "Preferred invested ($)",
            "As-converted preferred ($)",
            "Preference taken?",
            "Preferred payout ($)",
            "Common pool ($)",
            "Founder gross proceeds ($)",
            "Founder net proceeds (~20% tax) ($)",
        ],
    )
    r3 += 1
    # inputs: invested = sum raises used (pre-seed + seed + optional Series A if included)
    incl_a_cell = "G1"  # placeholder; we compute invested with formula below using included flag cell
    wc.cell(row=r3 - 1, column=1).alignment = Alignment(wrap_text=True)
    # put invested directly as formula of raises (include optional series A via a toggle cell K1)
    wc["K1"] = "Include Series A in exit? (1 = yes, 0 = no)"
    wc["K2"] = 1 if CAP["series_a"]["include"] else 0
    input_cell(wc, 2, 11, 1 if CAP["series_a"]["include"] else 0, "0")
    prefs_total = f"(E{round_rows['pre_seed']}+E{round_rows['seed']}+$K$2*E{round_rows['series_a']})"
    pref_pct = f"((E{round_rows['pre_seed']}/G{round_rows['pre_seed']})+((E{round_rows['seed']}/G{round_rows['seed']})*0)+0)"
    # Preferred % post-seed = investor shares / total = (B_pre+B_seed)/C_seed ; include A if K2
    pref_shares = f"(B{round_rows['pre_seed']}+B{round_rows['seed']}+$K$2*B{round_rows['series_a']})"
    total_shares = f"($C${opening_row}+{pref_shares})"
    founder_shares_abs = "$B$3"
    esop_abs = "$B$4"
    common_shares = f"({founder_shares_abs}+{esop_abs})"
    for v in CAP["exit_values"]:
        input_cell(wc, r3, 1, v, "#,##0")
        wc.cell(row=r3, column=2, value=f"=IFERROR({prefs_total},0)").number_format = "#,##0"
        wc.cell(row=r3, column=3, value=f"=A{r3}*{pref_shares}/{total_shares}").number_format = "#,##0"
        wc.cell(row=r3, column=4, value=f'=IF(C{r3}>B{r3},"as-converted","preference")')
        wc.cell(row=r3, column=5, value=f"=MAX(B{r3},C{r3})").number_format = "#,##0"
        wc.cell(row=r3, column=6, value=f"=MAX(0,A{r3}-E{r3})").number_format = "#,##0"
        wc.cell(row=r3, column=7, value=f"=F{r3}*{founder_shares_abs}/{common_shares}").number_format = "#,##0"
        wc.cell(row=r3, column=8, value=f"=G{r3}*0.8").number_format = "#,##0"
        r3 += 1
    wc.cell(row=r3 + 1, column=1, value="Founder proceeds are gross, before tax and transaction costs; net shown at an illustrative 20% effective tax only.").font = NOTE_FONT
    wc.cell(row=r3 + 2, column=1, value="Preference assumes 1x non-participating with no liquidation stack seniority differences; real term sheets vary.").font = NOTE_FONT
    for col, w in (("A", 46), ("B", 20), ("C", 22), ("D", 14), ("E", 18), ("F", 18), ("G", 22), ("H", 26)):
        wc.column_dimensions[col].width = w

    # ---------------- Sensitivity ----------------
    wsv = wb.create_sheet("Sensitivity")
    wsv["A1"] = "Founder gross proceeds sensitivity — exit value × founder ownership (USD)"
    wsv["A1"].font = TITLE
    wsv["A3"] = "Rows: exit equity value · Columns: founder fully-diluted ownership %"
    header(wsv, 5, ["Exit value ($)"] + [f"{int(p*100)}%" for p in (0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8)])
    r = 6
    for v in [1_000_000, 2_000_000, 3_000_000, 5_000_000, 7_500_000, 10_000_000, 20_000_000, 50_000_000]:
        wsv.cell(row=r, column=1, value=v).number_format = "#,##0"
        for j, p in enumerate((0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8)):
            c = wsv.cell(row=r, column=2 + j, value=f"=$A{r}*{p}")
            c.number_format = "#,##0"
        r += 1
    wsv.cell(row=r + 1, column=1, value="Simplified view: assumes common-only economics (no preference). The CapTable waterfall is the authoritative model.").font = NOTE_FONT
    wsv.column_dimensions["A"].width = 16

    wb.save(OUT)
    return blocks, row_of, conn_start, fte_start


def compute_planning_numbers():
    """Mirror of the spreadsheet arithmetic — used for the markdown summary and sanity checks."""
    def calc(s):
        conns = ASSUMP["connectors_end"][s]
        arpu = ASSUMP["price_network"] * (1 - ASSUMP["grid_share"][s]) + ASSUMP["price_grid"] * ASSUMP["grid_share"][s]
        out = []
        prev = 0
        for i, y in enumerate(YEARS):
            avg = (prev + conns[i]) / 2
            sub = avg * arpu * 12
            svc = sub * ASSUMP["services_pct"][s]
            rev = sub + svc
            infra = sub * ASSUMP["infra_pct"][s] + ASSUMP["infra_fixed"][s]
            pay = rev * ASSUMP["payment_support_pct"][s]
            gp = rev - infra - pay
            pers = ASSUMP["fte"][s][i] * ASSUMP["cost_per_fte"][s]
            sm = rev * ASSUMP["sm_pct"][s]
            ga = rev * ASSUMP["ga_pct"][s] + ASSUMP["ga_fixed"][s]
            tool = rev * ASSUMP["tooling_pct"][s] + ASSUMP["tooling_fixed"][s]
            legal = ASSUMP["legal_2027"][s] if i == 0 else ASSUMP["legal_annual"][s]
            opex = pers + sm + ga + tool + legal
            ebitda = gp - opex
            out.append({"year": y, "connectors": conns[i], "avg": avg, "arpu": arpu, "revenue": rev, "gross_profit": gp,
                        "gross_margin": gp / rev if rev else 0, "opex": opex, "ebitda": ebitda})
            prev = conns[i]
        cash = ASSUMP["starting_cash"][s]
        min_cash = cash
        for row in out:
            cash += row["ebitda"]
            row["cash"] = cash
            min_cash = min(min_cash, cash)
        return {"rows": out, "min_cash": min_cash, "funding_needed": max(0, -min_cash)}

    return {s: calc(s) for s in SCENARIOS}


def cap_table_numbers():
    """Mirror of the cap table (without optional Series A by default)."""
    founder = CAP["founder_shares"]
    esop = CAP["esop_shares"]
    total = founder + esop
    holders = {"founder": founder, "esop": esop}
    rounds = []
    for key in ("pre_seed", "seed"):
        info = CAP[key]
        pre = info["pre_money"]
        raise_ = info["raise"]
        post = pre + raise_
        new_shares = total * raise_ / pre
        total += new_shares
        holders[f"investor_{key}"] = new_shares
        rounds.append({"name": info["name"], "raise": raise_, "pre_money": pre, "post_money": post,
                       "new_shares": new_shares, "total": total, "investor_pct": new_shares / total})
    return {**holders, "total": total, "rounds": rounds}


def founder_waterfall(exit_value, include_series_a=False):
    cap = cap_table_numbers()
    # add optional A
    total = cap["total"]
    if include_series_a:
        info = CAP["series_a"]
        total = total + total * info["raise"] / info["pre_money"]
    # pref shares = all investor shares
    pref_shares = 0
    for k, v in cap.items():
        if k.startswith("investor_"):
            pref_shares += v
    if include_series_a:
        pref_shares += total * (CAP["series_a"]["raise"] / (CAP["series_a"]["pre_money"] + CAP["series_a"]["raise"]))
    invested = CAP["pre_seed"]["raise"] + CAP["seed"]["raise"] + (CAP["series_a"]["raise"] if include_series_a else 0)
    as_conv = exit_value * pref_shares / total
    pref_taken = max(invested, as_conv)
    common = max(0, exit_value - pref_taken)
    common_shares = CAP["founder_shares"] + CAP["esop_shares"]
    founder = common * CAP["founder_shares"] / common_shares
    return {"exit": exit_value, "invested": invested, "as_converted": as_conv, "pref_taken": pref_taken,
            "founder": founder, "founder_pct": CAP["founder_shares"] / total, "mode": "as-converted" if as_conv > invested else "preference"}


def breakeven_exit(include_series_a=False):
    lo, hi = 0.0, 100_000_000.0
    for _ in range(80):
        mid = (lo + hi) / 2
        if founder_waterfall(mid, include_series_a)["founder"] >= TARGET_FOUNDER_PROCEEDS:
            hi = mid
        else:
            lo = mid
    return hi


if __name__ == "__main__":
    blocks, row_of, conn_start, fte_start = build()
    plan = compute_planning_numbers()
    summary = {
        "workbook": OUT,
        "plans": {s: {k: v for k, v in plan[s].items() if k != "rows"} | {
            "revenue_by_year": [round(r["revenue"]) for r in plan[s]["rows"]],
            "ebitda_by_year": [round(r["ebitda"]) for r in plan[s]["rows"]],
            "gross_margin_y5": round(plan[s]["rows"][-1]["gross_margin"], 4),
            "y5_revenue": round(plan[s]["rows"][-1]["revenue"]),
            "y5_ebitda": round(plan[s]["rows"][-1]["ebitda"]),
        } for s in SCENARIOS},
        "cap": cap_table_numbers(),
        "breakeven_exit_no_A": breakeven_exit(False),
        "breakeven_exit_with_A": breakeven_exit(True),
        "waterfall_samples": [founder_waterfall(v, False) for v in (1_500_000, 3_000_000, 5_000_000, 10_000_000)],
    }
    print(json.dumps(summary, indent=2, default=str))
    print(f"workbook written: {OUT}")
