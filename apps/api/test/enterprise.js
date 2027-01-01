// Enterprise module tests: tenant isolation (404), RBAC, API keys (sha256 at rest,
// prefix shown, revocable, X-API-Key auth), webhook HMAC-SHA256, ROI calc (no
// double-counting), product analytics separation, optimise override site cap check.
'use strict';
process.env.RATE_LIMIT_OFF = '1';
const assert = require('assert');
const crypto = require('crypto');

async function main() {
  const { server, store } = require('../src/server');
  await new Promise((r) => server.listen(4116, r));
  const B = 'http://localhost:4116/api/v1';
  const api = async (p, o = {}) => {
    const { headers, ...rest } = o;
    const r = await fetch(B + p, { ...rest, headers: { 'content-type': 'application/json', ...(headers || {}) } });
    return { status: r.status, j: await r.json().catch(() => ({})) };
  };
  let pass = 0;
  const t = async (name, fn) => {
    await fn();
    pass++;
    console.log(`  ok ${pass} - ${name}`);
  };
  try {
    const login = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@volthub.in', password: process.env.ADMIN_TEST_PASSWORD || 'Admin@123' }),
    });
    assert.equal(login.status, 200, 'admin login');
    const A = { Authorization: `Bearer ${login.j.accessToken}` };

    // Org A (admin bootstrap) and Org B (second admin user).
    const orgA = await api('/organisations', {
      method: 'POST',
      headers: A,
      body: JSON.stringify({ name: 'Org Alpha', slug: `alpha-${Date.now()}` }),
    });
    assert.equal(orgA.status, 201);
    const orgB = await api('/organisations', {
      method: 'POST',
      headers: A,
      body: JSON.stringify({ name: 'Org Beta', slug: `beta-${Date.now()}` }),
    });
    assert.equal(orgB.status, 201);
    const A_ORG = { ...A, 'X-Org-Id': String(orgA.j.organisation.org_id) };
    const B_ORG = { ...A, 'X-Org-Id': String(orgB.j.organisation.org_id) };

    await t('tenant isolation: cross-organisation reads return 404', async () => {
      const siteA = await api('/sites', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ station_id: 1, name: 'Alpha Site', power_cap_kw: 50 }),
      });
      assert.equal(siteA.status, 201);
      const foreign = await api(`/sites/${siteA.j.site.site_id}`, { headers: B_ORG });
      assert.equal(foreign.status, 404, 'org B must not see org A site');
      const foreignOrg = await api(`/organisations/${orgA.j.organisation.org_id}`, { headers: B_ORG });
      assert.equal(foreignOrg.status, 404);
      // Cross-org DELETEs and webhook actions are 404 too (no existence leak).
      const keyA = await api('/api-keys', { method: 'POST', headers: A_ORG, body: JSON.stringify({ name: 'iso' }) });
      assert.equal(keyA.status, 201);
      const crossKeyDel = await api(`/api-keys/${keyA.j.api_key.key_id}`, { method: 'DELETE', headers: B_ORG });
      assert.equal(crossKeyDel.status, 404);
      const whA = await api('/webhooks', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ url: 'https://x.in/h' }),
      });
      const crossWh = await api(`/webhooks/${whA.j.webhook.webhook_id}/test`, { method: 'POST', headers: B_ORG });
      assert.equal(crossWh.status, 404);
      // …and the foreign org's listings never carry org A's rows.
      const bWebhooks = await api('/webhooks', { headers: B_ORG });
      assert.equal(bWebhooks.j.webhooks.length, 0);
      assert.equal(bWebhooks.j.events.length, 0);
      // A site must name a real station with a positive cap (V013 FK + CHECK mirror).
      const noStation = await api('/sites', { method: 'POST', headers: A_ORG, body: JSON.stringify({ name: 'x' }) });
      assert.equal(noStation.status, 422);
      const badCap = await api('/sites', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ station_id: 1, power_cap_kw: -5 }),
      });
      assert.equal(badCap.status, 422);
      const ghostStation = await api('/sites', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ station_id: 999999, power_cap_kw: 10 }),
      });
      assert.equal(ghostStation.status, 422);
    });

    await t('RBAC: driver has no tenant context and cannot manage keys', async () => {
      const reg = await api('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email: `entdrv${Date.now()}@example.in`,
          password: 'Driver@123',
          full_name: 'Ent Driver',
        }),
      });
      const D = { Authorization: `Bearer ${reg.j.accessToken}` };
      const noTenant = await api('/organisations', { headers: D });
      assert.equal(noTenant.status, 403);
      // VIEWER member cannot create API keys (api_keys:manage missing).
      const viewer = await api('/api-keys', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ name: 'viewer-key', role: 'VIEWER' }),
      });
      assert.equal(viewer.status, 201);
      const vh = { 'X-API-Key': viewer.j.api_key.key };
      const denied = await api('/api-keys', { method: 'POST', headers: vh, body: JSON.stringify({ name: 'nope' }) });
      assert.equal(denied.status, 403, 'VIEWER key cannot create keys');
      const okRead = await api('/rbac/me', { headers: vh });
      assert.equal(okRead.status, 200);
      assert.equal(okRead.j.role, 'VIEWER');
      // VIEWER cannot write usage metering either (billing:manage required).
      const usageDenied = await api('/usage', {
        method: 'POST',
        headers: vh,
        body: JSON.stringify({ metric: 'kwh', quantity: 99999 }),
      });
      assert.equal(usageDenied.status, 403, 'VIEWER cannot record usage');
      // No privilege escalation: an enterprise ADMIN lacks org:write, so it must not be
      // able to mint an OWNER key, invite an OWNER, or invent a role that does not exist.
      const adminKey = await api('/api-keys', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ name: 'org-admin', role: 'ADMIN' }),
      });
      assert.equal(adminKey.status, 201, 'OWNER may create an ADMIN key');
      const ah = { 'X-API-Key': adminKey.j.api_key.key };
      const escalateKey = await api('/api-keys', {
        method: 'POST',
        headers: ah,
        body: JSON.stringify({ name: 'esc', role: 'OWNER' }),
      });
      assert.equal(escalateKey.status, 403, JSON.stringify(escalateKey.j));
      assert.equal(escalateKey.j.error.code, 'ESCALATION');
      const unknownRole = await api('/api-keys', {
        method: 'POST',
        headers: ah,
        body: JSON.stringify({ name: 'ghost', role: 'SUPERUSER' }),
      });
      assert.equal(unknownRole.status, 403);
      const escalateInvite = await api('/invitations', {
        method: 'POST',
        headers: ah,
        body: JSON.stringify({ email: 'owner@example.in', role: 'OWNER' }),
      });
      assert.equal(escalateInvite.status, 403);
      // An explicit permission array can only NARROW what the role already grants —
      // listing a permission the role lacks (org:write) must not confer it.
      const narrowed = await api('/api-keys', {
        method: 'POST',
        headers: ah,
        body: JSON.stringify({ name: 'explicit', role: 'OPERATOR', permissions: ['org:write', 'sites:read'] }),
      });
      assert.equal(narrowed.status, 201);
      const nh = { 'X-API-Key': narrowed.j.api_key.key };
      const nMe = await api('/rbac/me', { headers: nh });
      assert.deepEqual(nMe.j.permissions, ['sites:read'], 'explicit perms intersect, never widen');
      // A non-array permissions value is a validation error, not a silent no-op.
      const badPerms = await api('/api-keys', {
        method: 'POST',
        headers: ah,
        body: JSON.stringify({ name: 'bad', permissions: 'org:write' }),
      });
      assert.equal(badPerms.status, 403);
      // …but a contained grant still works (ADMIN holds sites:write).
      const contained = await api('/api-keys', {
        method: 'POST',
        headers: ah,
        body: JSON.stringify({ name: 'contained', role: 'OPERATOR' }),
      });
      assert.equal(contained.status, 201, JSON.stringify(contained.j));
      // A foreign X-Org-Id is a tenant wall, not a silent new-org bootstrap.
      const foreign = await api('/sites', { headers: { ...A_ORG, 'X-Org-Id': '999999' } });
      assert.equal(foreign.status, 404, 'unknown org id must 404, not auto-create');
    });

    await t('API keys: sha256 at rest, prefix shown, X-API-Key auth, revocable', async () => {
      const created = await api('/api-keys', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ name: 'ops-key', role: 'OPERATOR' }),
      });
      assert.equal(created.status, 201);
      const raw = created.j.api_key.key;
      const prefix = created.j.api_key.prefix;
      assert.ok(raw.startsWith(prefix));
      const stored = [...store.enterprise.apiKeys.values()].find((k) => k.key_id === created.j.api_key.key_id);
      assert.equal(stored.key_hash, crypto.createHash('sha256').update(raw).digest('hex'));
      assert.ok(!JSON.stringify(stored).includes(raw), 'raw key must not be stored');
      const viaKey = await api('/organisations', { headers: { 'X-API-Key': raw } });
      assert.equal(viaKey.status, 200);
      assert.equal(viaKey.j.role, 'OPERATOR');
      const list = await api('/api-keys', { headers: A_ORG });
      assert.ok(!JSON.stringify(list.j).includes(raw), 'list must not leak raw key');
      assert.ok(list.j.api_keys.some((k) => k.prefix === prefix && k.key_hash === undefined));
      const rev = await api(`/api-keys/${created.j.api_key.key_id}`, { method: 'DELETE', headers: A_ORG });
      assert.equal(rev.status, 200);
      assert.equal(rev.j.api_key.status, 'REVOKED');
      const afterRevoke = await api('/organisations', { headers: { 'X-API-Key': raw } });
      assert.equal(afterRevoke.status, 401);
    });

    await t('webhooks: HMAC-SHA256 signature + event log', async () => {
      const wh = await api('/webhooks', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ url: 'https://example.in/hook', events: ['webhook.test'] }),
      });
      assert.equal(wh.status, 201);
      const secret = wh.j.webhook.secret;
      const test = await api(`/webhooks/${wh.j.webhook.webhook_id}/test`, { method: 'POST', headers: A_ORG });
      assert.equal(test.status, 201);
      const ev = test.j.delivered[0];
      assert.match(ev.signature, /^sha256=[a-f0-9]{64}$/);
      assert.ok(ev.signature.startsWith('sha256='));
      const expect =
        'sha256=' +
        crypto
          .createHmac('sha256', secret)
          .update(JSON.stringify({ event: ev.event, org_id: ev.org_id, payload: ev.payload, ts: ev.created_at }))
          .digest('hex');
      assert.equal(ev.signature, expect);
    });

    await t('ROI: transparent assumptions, no double-counting', async () => {
      const r = await api('/roi', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({
          baseline_kwh: 10000,
          optimised_kwh: 8000,
          tariff_inr_per_kwh: 10,
          hardware_cost_inr: 4000,
          period_months: 12,
        }),
      });
      assert.equal(r.status, 200);
      const roi = r.j.roi;
      assert.equal(roi.inputs.baseline_cost_inr, 100000);
      assert.equal(roi.inputs.optimised_cost_inr, 80000);
      assert.equal(roi.savings.energy_cost_savings_inr, 20000);
      assert.equal(roi.savings.extra_benefit_inr, 0);
      assert.equal(roi.savings.monthly_net_inr, 20000, 'no extra benefit double-counted');
      assert.equal(roi.savings.total_period_net_inr, 240000);
      assert.equal(roi.payback_months, 0.2);
      assert.ok(roi.assumptions.double_counting_guard);
      const zero = await api('/roi', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ baseline_kwh: 0, optimised_kwh: 0, hardware_cost_inr: 1000 }),
      });
      assert.equal(zero.j.roi.payback_months, null);
    });

    await t('product analytics: explicit demo/test/production separation', async () => {
      // Add one session per environment bucket directly to the store.
      const id = store.seq.sess + 1;
      store.sessions.set(id, {
        session_id: id,
        state: 'COMPLETED',
        environment: 'demo',
        start_meter_kwh: 0,
        end_meter_kwh: 5,
        connector_ref: '1:1',
      });
      store.sessions.set(id + 1, {
        session_id: id + 1,
        state: 'COMPLETED',
        environment: 'test',
        start_meter_kwh: 0,
        end_meter_kwh: 3,
        connector_ref: '1:1',
      });
      store.sessions.set(id + 2, {
        session_id: id + 2,
        state: 'COMPLETED',
        environment: 'production',
        start_meter_kwh: 0,
        end_meter_kwh: 7,
        connector_ref: '1:1',
      });
      store.seq.sess += 3;
      const a = await api('/analytics/product', { headers: A_ORG });
      assert.equal(a.status, 200);
      assert.equal(a.j.analytics.separation.includes('demo'), true);
      assert.ok(
        a.j.analytics.demo.sessions >= 1 && a.j.analytics.test.sessions >= 1 && a.j.analytics.production.sessions >= 1
      );
      assert.equal(a.j.analytics.totals_excluding_demo_and_test.sessions, a.j.analytics.production.sessions);
      assert.ok(!Object.keys(a.j.analytics).includes('total_sessions'), 'no merged total');
      // An organisation with no sites sees zeros — never the platform-wide totals.
      const emptyOrg = await api('/organisations', {
        method: 'POST',
        headers: A,
        body: JSON.stringify({ name: 'Org Gamma', slug: `gamma-${Date.now()}` }),
      });
      assert.equal(emptyOrg.status, 201);
      const G = { ...A, 'X-Org-Id': String(emptyOrg.j.organisation.org_id) };
      const g = await api('/analytics/product', { headers: G });
      assert.equal(g.status, 200);
      assert.deepEqual(g.j.analytics.production, { sessions: 0, energy_kwh: 0, users: 0 });
      assert.deepEqual(g.j.analytics.demo, { sessions: 0, energy_kwh: 0, users: 0 });
      assert.equal(g.j.analytics.scoped_stations, 0);
    });

    await t('optimise override: never exceeds site power cap, deterministic explanation', async () => {
      const site = await api('/sites', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ station_id: 2, name: 'Capped Site', power_cap_kw: 40 }),
      });
      assert.equal(site.status, 201);
      const sid = site.j.site.site_id;
      const within = await api('/optimise/what-if', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ siteId: sid, requested_kw: 30 }),
      });
      assert.equal(within.status, 200);
      assert.equal(within.j.what_if.allowed, true);
      assert.equal(within.j.what_if.applied_kw, 30);
      const over = await api('/optimise/what-if', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ siteId: sid, requested_kw: 100 }),
      });
      assert.equal(over.status, 200);
      assert.equal(over.j.what_if.allowed, false);
      assert.equal(over.j.what_if.applied_kw, 40, 'clamped to cap');
      const ovr = await api('/optimise/override', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ siteId: sid, requested_kw: 100, reason: 'peak test' }),
      });
      assert.equal(ovr.status, 201);
      assert.equal(ovr.j.override.applied_kw, 40);
      assert.ok(ovr.j.override.applied_kw <= ovr.j.override.cap_kw, 'applied must never exceed cap');
      assert.equal(ovr.j.override.allowed, false);
      assert.match(ovr.j.override.explanation, /exceeds site cap 40 kW; clamped to 40 kW/);
      const bad = await api('/optimise/override', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ siteId: sid, requested_kw: -1 }),
      });
      assert.equal(bad.status, 422);
      // Cross-org site is invisible -> 404.
      const cross = await api('/optimise/what-if', {
        method: 'POST',
        headers: B_ORG,
        body: JSON.stringify({ siteId: sid, requested_kw: 10 }),
      });
      assert.equal(cross.status, 404);
    });

    await t('tenant isolation: invoice body cannot override the tenant org_id', async () => {
      const orgBId = orgB.j.organisation.org_id;
      const inv = await api('/billing/invoices', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({
          org_id: orgBId,
          period_start: '2027-01-01',
          period_end: '2027-01-31',
          subtotal_inr: 1000,
          tax_inr: 180,
        }),
      });
      assert.equal(inv.status, 201);
      assert.equal(inv.j.invoice.org_id, orgA.j.organisation.org_id, 'org_id must come from tenant context');
      const bInvoices = await api('/billing/invoices', { headers: B_ORG });
      assert.ok(
        !bInvoices.j.invoices.some((i) => i.invoice_id === inv.j.invoice.invoice_id),
        'org B must not see an injected invoice row'
      );
      const bad = await api('/billing/invoices', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ subtotal_inr: -5 }),
      });
      assert.equal(bad.status, 422, 'negative amounts are rejected');
    });

    await t('tenant isolation: malformed X-Org-Id is rejected, not silently defaulted', async () => {
      const bad = await api('/sites', { headers: { ...A_ORG, 'X-Org-Id': 'abc' } });
      assert.equal(bad.status, 400);
      assert.equal(bad.j.error.code, 'INVALID_ORG_ID');
      const zero = await api('/sites', { headers: { ...A_ORG, 'X-Org-Id': '0' } });
      assert.equal(zero.status, 400);
    });

    await t('tenant isolation: a station can be bound to only one organisation', async () => {
      const claim = await api('/sites', {
        method: 'POST',
        headers: B_ORG,
        body: JSON.stringify({ station_id: 1, power_cap_kw: 30 }),
      });
      assert.equal(claim.status, 409);
      assert.equal(claim.j.error.code, 'STATION_CLAIMED');
      const dup = await api('/sites', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ station_id: 1, power_cap_kw: 30 }),
      });
      assert.equal(dup.status, 409, 'same-org duplicate mirrors the V013/V014 UNIQUE constraint');
    });

    await t('audit trail: enterprise mutations are recorded', async () => {
      const before = store.audit.length;
      const k = await api('/api-keys', {
        method: 'POST',
        headers: A_ORG,
        body: JSON.stringify({ name: 'audited-key' }),
      });
      assert.equal(k.status, 201);
      const rows = store.audit.slice(before);
      assert.ok(
        rows.some(
          (r) =>
            r.entity_name === 'API_KEY' &&
            r.action === 'CREATE' &&
            r.entity_id === String(k.j.api_key.key_id) &&
            r.actor_user_id === login.j.user.user_id
        ),
        'API key creation must be audit-logged with the acting user'
      );
    });

    console.log(`\nenterprise: ${pass} checks passed`);
  } finally {
    server.closeAllConnections && server.closeAllConnections();
    await new Promise((r) => server.close(r));
    // STORE=oracle: the oracledb pool keeps the event loop alive, so closing the HTTP
    // server alone left the db-tests DB-backed step sitting on "11 checks passed"
    // until cancelled. Close the pool too (same fix as race.js).
    try {
      await store._oracle?.pool?.close(0);
    } catch {
      /* local mode: no pool */
    }
  }
}
main().catch((e) => {
  console.error('ENTERPRISE TEST FAILED', e);
  process.exit(1);
});
