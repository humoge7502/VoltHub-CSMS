# Frontend design direction — 2027-01 premium pass

Scope: the Next.js console in `apps/web` (the root layout, navigation, design tokens in
`src/app/globals.css`, the landing page and the operator health grid). Nothing in this
pass changes the API contract or the data the pages show.

## 1. Direction

| Question             | Answer                                                                                                                                                                                                                                                                                          |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Purpose**          | An EV charging operations platform whose promise is _certainty_: money-path rows that cannot double-book, telemetry that lands on a five-second cadence. The UI should feel like a precision instrument, not a generic dark SaaS template.                                                      |
| **Audience**         | Two repeat users: the operator scanning revenue/connectors/faults for one station, and the driver picking a free connector. Evaluators (investors, engineers) read the landing page first.                                                                                                      |
| **Tone**             | Utilitarian-industrial, editorial: uppercase grotesk display (Bricolage Grotesque), IBM Plex Sans body, IBM Plex Mono numerals, hairline rules, carbon/cream/lime. Calm surfaces, loud hierarchy.                                                                                               |
| **Memorable detail** | The brand line _"every claim carries a receipt"_ made literal: the landing hero carries a sample settlement receipt drawn like a till slip (dashed rules, barcode, ONE LEDGER APPEND), labelled SAMPLE · SEEDED DEMO DATA. The engineering-grid motif behind it is the "Grid Current" namesake. |
| **Constraints**      | Next 16 App Router + React 19, plain CSS + inline styles (no CSS framework), `lucide-react`, `motion`. Dark-only ops surface. No new dependencies. `next build`, `eslint --max-warnings 0`, `prettier --check .`, the web smoke suite and `test:e2e` must keep passing.                         |

Reference observations (local, no external service used): the existing "Grid Current"
identity in `globals.css` (carbon/cream/lime, uppercase display, mono numerals) — this
pass keeps that identity and raises its craft rather than replacing it. Comparable
ops-console conventions: one-row top bar + grouped navigation, quiet translucent header,
tabular numerals, hairline-bordered panels with a lit top edge, status pills with a dot
and matching border.

## 2. Evidence contract

| Constraint                                                          | Check                                                                                                               |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Landing hero must communicate the product on first paint            | Hero headline + lede + two CTAs in the first viewport at 1440x900                                                   |
| Top navigation must be one row on desktop                           | `.topbar-in` height 58px, all desktop children on one baseline at 1440, 1366, 1280 and 1121                         |
| The 15 operator routes must stay reachable without a 15-link header | `Console` button opens a 3-column sheet (Operate / Measure / Manage) with 15 links; ≤1120px they live in the drawer |
| Search must be one click or Ctrl/Cmd+K from any page                | `.cmdk-trigger` pill in the top bar dispatches `vh:cmdk`; command palette listens                                   |
| Operator KPI row + connector grid must fill the content width       | `.grid.cards` 4 × 296px and `.tiles.wide` 4 × 299px at 1440x900 (measured)                                          |
| Narrow cards must keep chart axis labels legible                    | `Line` accepts `w`; dashboard rail draws a 340-unit viewBox (h 120) instead of scaling 960 → ~3px text              |
| No horizontal overflow at any contract viewport                     | `scrollWidth − clientWidth ≤ 1` at 1440x900, 390x844, 1280x800 and with the console sheet open at 1121              |
| Text contrast ≥ AA on the surfaces it sits on                       | token pairs: tx 15.5:1, tx2 8.5:1, tx3 6.1:1 on `--s1`; `--bad` 5.7:1 on `--s2`; carbon on cream 18.0:1             |
| Focus visible on keyboard                                           | first Tab → skip link with 2px outline; every `:focus-visible` uses the cream ring                                  |
| Reduced motion collapses entrance animations                        | `prefers-reduced-motion: reduce` → `.rise`, marquee, chart draw, pulse, stale blink all off                         |

**Target viewports:** `1440x900` (desktop console) and `390x844` (phone, the console is
installed as a PWA and used at the charger, `viewportFit=cover`).

### Content states

| State      | Trigger                                            | Visible feedback                                                            | Safe next action                            |
| ---------- | -------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------- |
| Loading    | first fetch in flight (`PageState`)                | `aria-busy` skeleton blocks, stable page shell                              | wait / navigation still works               |
| Empty      | search returns no stations                         | `EmptyState` card "No stations match" with guidance                         | broaden search or clear standard            |
| Error      | API unreachable before first payload               | `.err` role=alert "API unreachable — start it: npm run dev:api"             | retry via Refresh; start API                |
| Partial    | poll fails after data landed                       | last good charts stay + `StaleChip` "reconnecting — showing last good data" | keep reading, chip clears on next good poll |
| Success    | submitted mutation, e.g. add vehicle on `/profile` | `role=status` "EV added." and the row appears in the list                   | continue / undo by removing the row         |
| Permission | signed-out visit to an auth-gated page             | `AuthGate` card "LOGIN REQUIRED · This view needs a signed-in account."     | Go to login                                 |

## 3. What changed (before → after)

**Shell (`layout.js`, `nav.js`, `globals.css`).** The old topbar stacked three rows: six
driver links, a 15-link operator nav, then account links right-aligned on their own line —
~20% of a 900px viewport before any data. Now: brand · six driver links · `Console`
mega-menu · search pill · account links, one row, 58px tall, translucent with a blur
(`rgba(9,12,16,.78)` + `backdrop-filter`) so the page scrolls under it. The console sheet
is a 3-column panel (Operate / Measure / Manage) centred on its trigger with
`max-width: calc(100vw - 32px)`; Escape/outside-click closes it and returns focus. Below
1120px the bar collapses to a search button + `MENU` drawer whose sections carry the same
group headings. Screen-reader/ARIA: `aria-expanded`, `aria-controls`, `role=menu`,
`aria-current="page"` on the active route.

**Tokens (`:root`).** Surfaces moved to a single ramp — `--bg #090c10`, `--s1 #0e1319`,
`--s2 #141a22`, `--s3 #1b232e`, `--s4 #232e3b` — with `--hair` 7.5% / `--hair2` 15% /
`--hair3` 26% and a shared `--edge` inset highlight. `--bad` moved from `#e5484d` (4.47:1 on
`--s2`, below AA at the 11.5px pill size) to `#f2666b` (5.7:1). Body background carries one
low radial lime glow at the top-right. Display scale tightened: `.display` letter-spacing
−0.045em / line-height 0.92; h2 1.45rem max so page h1 and section h2 stop competing.

**Surfaces and controls.** `.card` is a tinted plate (top gradient + hairline + `--edge`
shadow); `.kpi` carries a lime hairline at its top edge; `.statband` shares the plate
treatment; `.pill` gained a matching 1px border (status now reads as `dot + label +
border`); `table.t` rows highlight on hover; inputs are `--s1` with a cream focus ring
(`border-color: var(--cream)` + 3px `rgba(255,253,208,.12)` halo) and strip hover to
`--hair3`; `.btn.pri` is a cream gradient with a lit inset edge; nav, buttons and inputs
share a 7px radius.

**Connector tiles.** `.tile` gained `data-status` (set on dashboard and discover) → a 2px
coloured left edge by state. The dashboard grid uses `.tiles.wide`
(`auto-fit, minmax(150px, 1fr)`), so four connectors stretch to 4 × 299px instead of
huddling in the left corner of an auto-fill grid.

**Landing hero (`page.js`).** Two columns (`.hero-split`, 1.1fr / 0.9fr, collapses at 980px):
copy left, the sample receipt right, with a masked 56px engineering grid behind the
receipt side. The receipt is a `<figure>` + `<figcaption>`; its numbers balance
(41.2 × ₹18.50 = ₹762.20, + ₹25, + 18% GST = ₹928.90) and it is labelled sample/demo data.
The existing `.hero` block (used by the six marketing pages) is untouched — the split is
the `.hero-split` modifier only.

**Charts (`ui.js`).** `Line` takes an optional `w` (default 960). The dashboard rail passes
`w={340}, h={120}`; the 9-unit axis labels now render at ~9px instead of being scaled to
~3px inside a 350px card.

**Copy.** The dashboard lede no longer says "deep-link with ?station=" — it says the
choice stays in the URL so a refresh or shared link reopens the same view; eyebrow
"STATION-SCOPED" → "STATION VIEW".

## 4. Verification

```bash
# with API on :4000 (local store) and web on :3000
node apps/web/test/design-evidence.mjs
node C:/Users/shubh/.hermes/skills/frontend-design-direction/scripts/check-evidence.js \
     docs/design/evidence-record.json
```

`apps/web/test/design-evidence.mjs` writes `docs/design/evidence/*.png` (two contract
viewports for `/` and `/dashboard`, plus one real capture per content state) and
`docs/design/evidence-record.json`, which records the DOM measurements cited above:
overflow, h1 count, topbar height, focus ring, reduced-motion computed styles and the
contrast ratios read from the live tokens. Screenshots are real captures; the observations
are what the measurements and the captures show. Anything not exercised here (a browser
without `backdrop-filter`, Safari `translate` support for the sheet centring) is
untested, not asserted.
