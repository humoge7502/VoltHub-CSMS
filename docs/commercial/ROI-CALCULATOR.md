# VoltHub ROI Measurement Engine — methodology & calculator

**API:** `POST /api/v1/roi` (enterprise layer, `roi:read` permission) ·
**Implementation:** `apps/api/src/enterprise/engines.js` → `computeRoi` ·
**Status:** deterministic calculator over operator-supplied inputs. It reports
`verified: false` and never claims a customer result.

## 1. Why a transparent model

VoltHub's claim is _provable correctness_, so ROI must be verifiable too. The engine
takes **your** baseline and post-deployment numbers and computes only what they support.
Every assumption is an explicit input and appears in the response (`assumptions`).

## 2. What the engine computes (implemented fields)

Request fields (all optional; defaults in brackets):

| Field                               | Meaning                                                 |
| ----------------------------------- | ------------------------------------------------------- |
| `baseline_kwh` [0]                  | energy consumed before optimisation (or counterfactual) |
| `optimised_kwh` [0]                 | energy consumed after                                   |
| `tariff_inr_per_kwh` [9]            | blended tariff used to cost both sides                  |
| `baseline_cost_inr` [kWh × tariff]  | override if you have actual bills                       |
| `optimised_cost_inr` [kWh × tariff] | override if you have actual bills                       |
| `hardware_cost_inr` [0]             | implementation/hardware cost for payback & ROI          |
| `discount_rate` [0%]                | annual discount rate for NPV                            |
| `period_months` [12]                | 1–120                                                   |

Outputs:

```
energy_cost_savings_inr = max(0, baseline_cost − optimised_cost)   ← the ONLY benefit counted
monthly_net_inr         = energy_cost_savings_inr + 0              ← extraBenefit fixed at 0
total_period_net_inr    = monthly_net_inr × period_months
simple payback (months) = hardware_cost_inr / monthly_net_inr      (null if monthly_net ≤ 0)
roi_percent             = (total_period_net − capex) / capex × 100 (null if capex = 0)
npv_inr                 = −capex + Σ monthly_net / (1 + r/12)^m
```

**Double-counting guard (in code):** only a single energy-cost delta is summed;
`extraBenefit` is fixed at `0` and documented in `assumptions.double_counting_guard`.
Downtime, labour and carbon savings are deliberately **not** auto-added — if an operator
wants to present them, they must come from separately measured inputs (below) and be
declared, not folded into the same kWh delta.

## 3. Worked example (hypothetical inputs, INR)

Baseline 12,000 kWh at ₹9/kWh = ₹1,08,000; after optimisation 10,200 kWh = ₹91,800;
hardware/implementation ₹50,000; period 12 months.

| Line                | Value                                             |
| ------------------- | ------------------------------------------------- |
| Energy cost savings | ₹16,200 / year                                    |
| Total period net    | ₹16,200                                           |
| Simple payback      | 50,000 / 16,200 ≈ **3.1 months**                  |
| ROI %               | (16,200 − 50,000) / 50,000 ≈ **−67.6%** in year 1 |
| NPV (0% discount)   | −₹33,800 year-1                                   |

Year-1 ROI is negative because the implementation cost is charged in full; on a 3-year
view the cumulative net is ₹48,600 before adding any separately measured downtime or
labour benefit. This is why payback and period must both be shown.

## 4. Extended benefit lines (measured separately, never double-counted)

If the operator wants the fuller customer-benefit equation:

```
Annual customer benefit =
    Verified energy cost savings          (the engine above — or actual bills)
  + Verified avoided downtime cost        (hours × cost/hour, from fault/session records)
  + Verified labour savings               (hours × loaded rate, from timesheets)
  − VoltHub subscription + implementation cost
```

Rules:

1. **No overlap** — downtime cost must exclude energy already in line 1; labour savings
   must exclude hours priced in downtime.
2. **Baseline first** — 8–12 weeks of pre-deployment data captured before go-live.
3. **Same-period comparison** — if tariffs changed, show raw and tariff-adjusted.
4. **Attribute only what VoltHub controls** (schedule optimisation, earlier fault
   detection, fewer manual steps) — not charger firmware fixes or driver behaviour.
5. **Evidence** — control decisions/certificates, enforcement ticks
   (`GET /control/enforcement`), invoice lines, fault log.
6. **Insufficient data → say so**; never extrapolate one good week into a year.
7. **Report confidence** — sample size, period, excluded sessions.

## 5. What the product records for evidence

- Session energy, cost, meter readings (Oracle + TimescaleDB), invoice lines.
- Control decisions, feasibility certificates, planned vs actual kW (`/control/*`).
- Fault events and cleared-at (downtime proxy), maintenance records.
- Carbon receipts (hashed) per session (`/carbon/receipt/:sessionId`).

## 6. Customer-facing report structure

1. Scope (sites, connectors, dates, control mode) · 2. Baseline method & sources ·
2. Measured results per benefit line · 4. Costs · 5. Net benefit, payback, ROI and NPV ·
3. Caveats & excluded effects · 7. Evidence appendix.
