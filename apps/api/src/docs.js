// OpenAPI 3.0 spec for /api/v1/docs (hand-maintained, mirrors routes.js).
// Replaces codegen: every path below is implemented + covered by tests.
'use strict';
const spec = {
  openapi: '3.0.3',
  info: {
    title: 'VoltHub CSMS API',
    version: '1.0.0',
    description: 'Two-engine EV charging management. Oracle error bands (-205xx..-208xx) map to HTTP in `error.ora`.',
  },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              ora: { type: 'integer', nullable: true },
              requestId: { type: 'string' },
            },
          },
        },
      },
    },
  },
  security: [{ bearer: [] }],
  paths: {},
};
// NOTE: keep this hand-maintained spec in lockstep with routes (drift gate fails CI
// otherwise). AI endpoints (ADR-0008) are advisory-only reads/LP consultations.
const P = (summary, extra = {}) => ({
  ...extra,
  summary,
  responses: { 200: { description: 'ok' }, '4xx': { description: 'client error' } },
});
Object.assign(spec.paths, {
  '/': { get: P('Service index: name + pointers to /api/v1/health and this document', { security: [] }) },
  '/health': { get: P('Liveness + mode/outbox lag (see /health/deep for engine probes)', { security: [] }) },
  '/health/deep': { get: P('Deep probes: SELECT 1 FROM DUAL + pool + Timescale reachability', { security: [] }) },
  '/metrics': { get: P('Prometheus text: req rate, p95 ring, outbox depth, pool, OCPP, sessions', { security: [] }) },
  '/docs': { get: P('This OpenAPI document', { security: [] }) },
  '/auth/register': { post: P('Driver register (welcome ₹500 credit)', { security: [] }) },
  '/auth/login': {
    post: P('Login → 15-min JWT + rotating refresh (httpOnly cookie `vh_rt` + body field)', { security: [] }),
  },
  '/auth/refresh': { post: P('Rotate refresh (httpOnly cookie or body; family revocation on reuse)') },
  '/auth/logout': { post: P('Revoke the refresh family + clear the cookie (cookie or body)') },
  '/me': {
    get: P('Profile + wallet'),
    delete: P('Erase (anonymise) the caller account — requires body.password (DPDP/GDPR erasure)'),
  },
  '/me/export': { get: P('Machine-readable export of the caller data (DPDP/GDPR portability)') },
  '/me/wallet/topup': { post: P('Prepaid top-up (append-only ledger)') },
  // ---- ADR-0016: signed wallet rail (EIP-191 authorisation, ledger settlement) ----
  '/me/wallet': { get: P('Wallet: balance, active wallet links, recent intents, ledger tail + rail parameters') },
  '/me/wallet/challenge': {
    post: P('Single-use EIP-4361 challenge for an address (5-min TTL, bound to the requesting origin)', {
      responses: { 201: { description: 'challenge' }, '4xx': { description: 'client error' } },
    }),
  },
  '/me/wallet/link': {
    post: P('Link an address whose EIP-191 signature verifies (409 WALLET_TAKEN, 401 SIGNATURE_MISMATCH)', {
      responses: { 201: { description: 'linked' }, '4xx': { description: 'client error' } },
    }),
  },
  '/me/wallet/link/{address}': { delete: P('Revoke a link (Oracle stamps revoked_at — the role has no DELETE)') },
  '/me/wallet/intent': {
    post: P('Create an amount-bearing top-up authorisation to sign (10-min TTL)', {
      responses: { 201: { description: 'intent' }, '4xx': { description: 'client error' } },
    }),
  },
  '/me/wallet/settle': {
    post: P('Verify the signature, then credit the ledger exactly once (409 ALREADY_SETTLED)', {
      responses: { 201: { description: 'receipt' }, '4xx': { description: 'client error' } },
    }),
  },
  '/me/vehicles': { get: P('My EVs'), post: P('Register EV (battery 5..250 kWh)') },
  '/me/vehicles/{id}': { patch: P('Rename / set default EV') },
  '/me/notifications': { get: P('In-app events (reservation/session/invoice)') },
  '/me/notifications/{id}/read': { post: P('Mark notification read') },
  '/stations': { get: P('Search: q/std/minKw/lat/lng/radius/page (RSC, 15s revalidate)', { security: [] }) },
  '/stations/{id}': { get: P('Detail: charge points, live connectors, amenities, rating', { security: [] }) },
  '/stations/{id}/connectors/live': { get: P('Live connector feed (15s poll)', { security: [] }) },
  '/stations/{id}/sessions/active': {
    get: P('Active sessions on this station (auth: driver sees own scope, staff scoped)'),
  },
  '/stations/{id}/analytics': { get: P('Revenue/energy/util/active/faults (operator)') },
  '/stations/{id}/faults': { post: P('Manual fault report (connector → FAULTED)') },
  '/stations/{id}/reviews': { get: P('Station reviews', { security: [] }) },
  '/tariffs/active': { get: P('Current tariff versions + ToU bands (public preview)', { security: [] }) },
  '/reservations': {
    get: P('My bookings (driver) / all (staff)'),
    post: P('Reserve 15–120 min. 409 OVERLAP / NOT_BOOKABLE, Idempotency-Key replay'),
  },
  '/reservations/{id}/cancel': { post: P('Optimistic cancel pre-start (operator: station-scoped)') },
  '/sessions/start': { post: P('Plug-in: RESERVED→PREPARING (converts reservation)') },
  '/sessions': { get: P('History, keyset cursor pagination') },
  '/sessions/active/{ref}': { get: P('Active session on connector (auth required)') },
  '/sessions/{id}/live': { get: P('Live kWh/kW/elapsed/est-cost + 60-pt trace, 5s poll (auth: owner or staff)') },
  '/sessions/{id}/state': { patch: P('Operator transition: SUSPENDED↔CHARGING (matrix-enforced)') },
  '/sessions/{id}/remote-stop': { post: P('Remote stop → COMPLETED + RemoteStopTransaction to CP') },
  '/sessions/remote-start': { post: P('Operator RemoteStartTransaction to CP (allow-list idTag, station-scoped)') },
  '/sessions/{id}/bill': { post: P('Bill exactly once → DUE invoice (409 if already billed)') },
  '/sessions/{id}/review': { post: P('One 1–5 review per session') },
  '/invoices': { get: P('Due worklist + history') },
  '/invoices/{id}': { get: P('Invoice + itemized lines + payments') },
  '/invoices/{id}/pay': { post: P('Wallet pay. 402 INSUFFICIENT_FUNDS, 409 if not DUE') },
  '/faults': { get: P('Fault queue (?open=1, ?station=)') },
  '/faults/{id}/maintenance': { post: P('Open maintenance record (operator)') },
  '/maintenance/{id}/complete': { patch: P('Resolve → connector back to AVAILABLE') },
  '/telemetry/load-curve': {
    get: P(
      'Gap-filled load curve (?station&from&to&bucket). Timescale cagg when TS_HOST set, else local rollup (auth required)'
    ),
  },
  '/telemetry/utilization-heatmap': { get: P('7×24 utilization matrix (auth required)') },
  '/admin/users': { post: P('Create operator (admin)') },
  '/admin/users/{id}': { patch: P('Suspend / assign station (admin)') },
  '/admin/stations': {
    get: P('All stations incl. inactive (staff)'),
    post: P('Create station + charge points + connectors (admin)'),
  },
  '/admin/stations/{id}': { patch: P('Activate/deactivate (ACTIVE|INACTIVE), reassign operator (admin)') },
  '/admin/charge-points': {
    get: P('Charge-point inventory with online status (admin; never returns secrets)'),
    post: P('Provision charge point → OCPP identity (admin)'),
  },
  '/admin/tariff-plans': {
    get: P('Version timeline (staff)'),
    post: P('New immutable version, supersedes active (admin)'),
  },
  '/admin/audit-logs': { get: P('Mutation trail with old/new JSON (admin)') },
  '/ai/forecast': {
    get: P('AI advisory: per-station hourly demand forecast (operator in scope / admin; 503 when the sidecar is down)'),
  },
  '/ai/anomalies': {
    get: P('AI advisory: robust z-score anomalies over recent station ticks (operator in scope / admin)'),
  },
  '/ai/optimize': {
    post: P(
      'AI advisory: deterministic LP smart-charging schedule under hard station/connector constraints (operator in scope / admin)'
    ),
  },
  '/ai/model-card': {
    get: P(
      'Model card: dataset provenance, backtest receipt, conformal coverage, intended use and limitations (staff)'
    ),
  },
  '/ai/drift': {
    get: P('Data-drift monitor from hourly demand: PSI, KS, mean/zero/volatility shifts (operator in scope / admin)'),
  },
  '/ai/explain': {
    post: P('Feature-group occlusion explanation in kWh for the next hourly forecast (operator in scope / admin)'),
  },
  // ---- ADR-0010: FC-HCC control plane ----
  '/stations/{id}/grid-assets': {
    get: P('Electrical hierarchy (SITE/PANEL/FEEDER) + effective site cap + control mode (staff)'),
    post: P('Upsert grid asset — cap monotonicity enforced, cap reductions start PENDING (admin)'),
  },
  '/grid-assets/{id}/approve': { post: P('Second-person approval of a PENDING cap reduction (admin, four-eyes)') },
  '/control/mode': {
    post: P('Per-site control mode OFF|ADVISORY|ENFORCED (admin; ENFORCED needs an ACTIVE site cap)'),
  },
  '/control/plan/{siteId}': {
    post: P(
      'One FC-HCC cycle: estimate → certify (admission) → optimize → persist decision; actuates OCPP SetChargingProfile only in ENFORCED mode (operator+)'
    ),
  },
  '/control/sessions/{id}/certify': {
    post: P('Issue/reuse a feasibility certificate for one active session (operator+)'),
  },
  '/control/enforcement': {
    get: P('Enforcement telemetry: scheduled vs actual kW per charge point, newest first (operator+, ?siteId=&limit=)'),
  },
  '/control/decisions': { get: P('Decision history with solver/bounds provenance (operator+, ?siteId=)') },
  '/control/decisions/{id}': { get: P('Decision detail incl. full x[v][t] payload (operator+)') },
  '/control/certificates': { get: P('Feasibility certificates with lifecycle state (operator+, ?siteId=)') },
  '/control/certificates/{id}': { get: P('Certificate detail: floor_kw, margin, worst-case energy (operator+)') },
  '/ops/dead-letters': { get: P('Poison events + rejected pushes triage queue (admin, ?status=)') },
  '/ops/dead-letters/{id}/resolve': { post: P('Resolve a dead letter: REPLAYED|DISMISSED (admin)') },
  '/control/commands': {
    get: P('OCPP 1.6 management command catalog with accepted statuses and payload shapes (operator+)'),
  },
  '/control/cp/{cpId}/commands/{action}': {
    post: P(
      'Await one OCPP 1.6 command: reset|unlockConnector|changeAvailability|getConfiguration|changeConfiguration|triggerMessage|reserveNow|cancelReservation|clearCache|dataTransfer (admin)'
    ),
  },
  '/control/cp/{cpId}/clear-profile': { post: P('ClearChargingProfile to a charge point (admin)') },
  '/control/cp/{cpId}/composite-schedule': { get: P('GetCompositeSchedule probe for a charge point (operator+)') },
  // ---- ADR-0017: CarbonPilot (model-backed regional carbon signal) ----
  '/carbon/regions': { get: P('Known grid regions with current intensity, annual average and renewable share') },
  '/carbon/forecast': {
    get: P('Deterministic carbon-intensity forecast (?region= or ?stationId=, 1..168 h, 15/30/60 min steps)'),
  },
  '/stations/{id}/carbon': {
    get: P('Station carbon card: current intensity, 48 h forecast and 30-day measured emissions (auth required)'),
  },
  '/carbon/receipt/{sessionId}': {
    get: P('Per-session carbon receipt from the meter trail, hashed (owner or scoped staff)'),
  },
  '/carbon/summary': {
    get: P('Site/portfolio carbon summary over a window (?siteId=&from=&to=, operator+)'),
  },
  // ---- Enterprise tenancy, RBAC, API keys, webhooks, billing, ROI, analytics ----
  '/organisations': {
    get: P('Current organisation, caller role and effective permissions (X-API-Key or bearer)'),
    post: P('Create organisation (admin); owner becomes OWNER member'),
  },
  '/organisations/{id}': { get: P('Organisation detail; cross-organisation access returns 404') },
  '/sites': {
    get: P('List sites for the caller organisation'),
    post: P('Create site with hard site power cap (kW)'),
  },
  '/sites/{id}': { get: P('Site detail; cross-organisation access returns 404') },
  '/invitations': {
    get: P('List organisation invitations'),
    post: P('Create invitation (hashed token, role)'),
  },
  '/rbac/matrix': { get: P('Permission matrix: permissions × roles') },
  '/rbac/me': { get: P('Caller effective enterprise role and permissions') },
  '/api-keys': {
    get: P('List API keys (hash never returned, prefix shown)'),
    post: P('Create API key (sha256 hash at rest, prefix shown, raw key returned once)'),
  },
  '/api-keys/{id}': { delete: P('Revoke an API key') },
  '/service-accounts': {
    get: P('List service accounts (secret hash never returned)'),
    post: P('Create service account credential'),
  },
  '/subscriptions': {
    get: P('Organisation subscription plan and limits'),
    post: P('Update subscription plan/status'),
  },
  '/usage': {
    get: P('Usage metering events for the organisation'),
    post: P('Record usage metric event'),
  },
  '/billing/invoices': {
    get: P('Organisation billing invoices'),
    post: P('Create billing invoice record'),
  },
  '/webhooks': {
    get: P('List webhooks and recent signed event log'),
    post: P('Register webhook (HMAC-SHA256 signing secret)'),
  },
  '/webhooks/{id}/test': { post: P('Emit signed test event to a webhook (HMAC-SHA256)') },
  '/integrations': {
    get: P('List integration registry entries for the organisation'),
    post: P('Register integration (tariff/utility/meter/BMS/FMS)'),
  },
  '/exports': {
    get: P('List data export jobs'),
    post: P('Create export job (audit:export permission)'),
  },
  '/roi': { post: P('ROI calculation with transparent assumptions and no double-counting') },
  '/analytics/product': { get: P('Product analytics with explicit demo/test/production separation') },
  '/optimise/what-if': { post: P('Optimise what-if simulation clamped to site power cap') },
  '/optimise/override': {
    post: P('Manual optimise override, validated against site power cap with deterministic explanation'),
  },
});
module.exports = spec;
