# @volthub/web — Next.js 16 + Grid Current design system

App Router, dark-only ops surfaces. Tokens in `src/app/globals.css`
(`#090C10` carbon, `#FFFDD0` cream, `#C6F24E` lime; Bricolage Grotesque display /
IBM Plex Sans body / IBM Plex Mono tabular numerals; spacing/type/motion scales).
Home and login are server-rendered; client islands poll: session live view 5s,
availability 15s, telemetry 10s; keyset pagination on history; inline-SVG charts +
schematic corridor map (zero paid tile keys); native `<dialog>` replaces
`window.confirm`/`prompt`.

Shell: a single 58px top bar — brand · six driver links · `Console` mega-menu
(Operate / Measure / Manage columns over the operator routes) · search pill
(Ctrl/Cmd+K) · account links. Below 1120px it collapses to search + `MENU` and a
drawer with the same groups. The landing hero is `.hero-split`: copy left, a
sample settlement receipt right; the plain `.hero` is the single-column block the
marketing pages use.

Design direction, evidence contract and the rendered-finish record:
`docs/design/DESIGN-DIRECTION.md` (+ `docs/design/evidence-record.json`).
Reproduce the record with both servers up (API :4000, web :3000):

```bash
node test/design-evidence.mjs   # writes docs/design/evidence/*.png + evidence-record.json
```

Routes: `/` `/login` `/signup` `/discover` `/stations/[id]` `/reservations`
`/session/[id]` `/history` `/invoices` `/profile` `/notifications`
`/dashboard` `/analytics` `/faults` `/telemetry` `/admin` `/fleet` `/optimise`
`/ai-insights` `/carbon` `/reports` `/billing` `/integrations` `/orgs`
`/security-admin` `/enterprise-settings` `/wallet` and the `(marketing)` group.

```bash
npm install && NEXT_PUBLIC_API_BASE=http://localhost:4000/api/v1 npm run dev
npm run build   # all routes prerender, must stay green
```
