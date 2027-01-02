# Cap Table, Dilution & Founder Proceeds Model

**Companion to:** `VoltHub-Financial-Model.xlsx` → `CapTable` + `Sensitivity` sheets.
**Status:** illustrative structure; no shares have been issued; a company may not even
exist yet. This is a planning tool, not legal or investment advice.

## 1. Illustrative fully-diluted cap table (before external rounds)

| Holder                            | Shares         | Fully diluted |
| --------------------------------- | -------------- | ------------- |
| Founders (common)                 | 9,000,000      | 90.0%         |
| ESOP pool (reserved, unallocated) | 1,000,000      | 10.0%         |
| **Total**                         | **10,000,000** | **100%**      |

## 2. Illustrative rounds (in the workbook, editable)

| Round               | Raise      | Pre-money   | Post-money  | New shares | Investor % post |
| ------------------- | ---------- | ----------- | ----------- | ---------- | --------------- |
| Pre-seed            | $250,000   | $2,000,000  | $2,250,000  | 1,250,000  | 11.1%           |
| Seed                | $1,500,000 | $6,000,000  | $7,500,000  | 2,812,500  | 20.0%           |
| _Optional_ Series A | $5,000,000 | $20,000,000 | $25,000,000 | 3,515,625  | 20.0%           |

Ownership evolution (fully diluted):

| Holder            | After pre-seed | After seed | After optional Series A |
| ----------------- | -------------- | ---------- | ----------------------- |
| Founders          | 80.0%          | **64.0%**  | 51.2%                   |
| ESOP pool         | 8.9%           | 7.1%       | 5.7%                    |
| Pre-seed investor | 11.1%          | 8.9%       | 7.1%                    |
| Seed investor     | —              | 20.0%      | 16.0%                   |
| Series A investor | —              | —          | 20.0%                   |

> ESOP pool: 10% is reserved at formation. Future hires usually require topping the pool
> up each round (dilutes everyone). The workbook keeps the pool fixed at 1,000,000 shares
> for clarity; a real plan should model top-ups.

## 3. Exit waterfall (1× non-participating preference)

Assumptions: preferred investors get the **greater of** 1× invested capital or their
as-converted ownership; the remainder (common pool = founders + ESOP) is split pro-rata
(90% founders / 10% ESOP of the common pool). No seniority stack, no participation, no
caps. Ignore taxes, transaction costs and escrow/earn-out.

**With pre-seed + seed only (founder 64.0%, invested $1.75M):**

| Exit equity value | Preferred takes       | Common pool | Founder gross (64%) |
| ----------------- | --------------------- | ----------- | ------------------- |
| $1.5M             | $1.5M (preference)    | $0          | $0                  |
| $2.0M             | $1.75M (preference)   | $250k       | $225k               |
| **$2.86M**        | $1.75M (preference)   | $1.11M      | **$1.0M** ← target  |
| $3.0M             | $1.75M (preference)   | $1.25M      | $1.125M             |
| $5.0M             | $1.75M (preference)   | $3.25M      | $2.925M             |
| $7.5M             | $2.17M (as-converted) | $5.33M      | $4.8M               |
| $10.0M            | $2.89M (as-converted) | $7.11M      | $6.4M               |

**With optional Series A (founder 51.2%, invested $6.75M):** founder reaches $1.0M gross
at an exit of **≈ $7.86M** — the Series A costs ~$5M of exit value before the founder
crosses the same personal objective. (At a $10M exit the founder gets the preference
first: $6.75M to investors, $3.25M common, founder $2.93M; at $25M the investors convert —
founder ≈ $12.8M.)

## 4. Founder's US$1M objective — the arithmetic

- **Gross founder proceeds** = founder % × common pool (after preference), i.e. not the
  same as founder % × enterprise value.
- **Net proceeds** = gross × (1 − effective tax) − transaction costs; the workbook shows
  a gross figure and an illustrative 80% net line (20% tax is a placeholder, not advice).
- **Enterprise value vs equity value**: an acquirer's enterprise value minus net debt
  equals equity value; the waterfall runs on equity value.
- **Cash at closing vs earn-out/escrow**: an earn-out can make up 10–30% of headline
  consideration and may not vest. Model cash-at-close separately before relying on it.

| Founder ownership at exit | Exit value for $1M gross (simplified, no preference) |
| ------------------------- | ---------------------------------------------------- |
| 80%                       | $1.25M                                               |
| 64%                       | $1.56M                                               |
| 51.2%                     | $1.95M                                               |
| 40%                       | $2.50M                                               |

The no-preference row is optimistic; the waterfall above is the honest view because a
1× preference means preferred capital is returned before common sees anything.

## 5. Transaction structures to evaluate (not advice)

| Structure                     | When it makes sense                      | Founder-proceeds shape                            |
| ----------------------------- | ---------------------------------------- | ------------------------------------------------- |
| Full acquisition (share sale) | strategic buyer wants the team + product | waterfall above; escrow/earn-out common           |
| Asset sale                    | clean IP, fewer liabilities              | proceeds to company then distributed; tax differs |
| Majority acquisition          | founder retains 20–40% and runs it       | partial cash + rollover equity                    |
| Strategic investment          | funding without exit                     | dilution only                                     |
| OEM / white-label licence     | no equity change                         | recurring licensing revenue                       |
| Secondary                     | founder liquidity without exit           | buyer-specific, usually at a discount             |

## 6. Ownership discipline rules

1. Do not raise at a valuation you cannot justify with receipts; a down round resets the
   waterfall badly.
2. Model the **preference stack** (liquidation preference, participation, anti-dilution,
   pro-rata, board seats) — term sheets matter more than headline valuation.
3. Reserve the ESOP pool _before_ each priced round and model the top-up dilution.
4. Keep the cap table in one authoritative workbook + a signed share register; never
   two versions.
5. Any founder-proceeds claim should state gross vs net, cash vs earn-out, and the
   equity-value basis.

**What would change the numbers most:** raising more capital before revenue (more
preference ahead of common), a higher ESOP pool, and a down round. Each should be
sensitised before any term sheet is signed.
