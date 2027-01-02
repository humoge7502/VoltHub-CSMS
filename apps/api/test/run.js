// API test suite: boots ephemeral server, exercises register -> discover ->
// reserve -> session lifecycle -> bill -> pay, plus RBAC + state machine guards.
'use strict';
process.env.RATE_LIMIT_OFF = '1';
const assert = require('assert');

async function main() {
  process.env.PORT = '4101';
  // SEC-050: CI provisions the admin fixture password. A long-lived durable dev DB may
  // have been rotated, so allow an override instead of assuming the fixture everywhere.
  const ADMIN_PASSWORD = process.env.ADMIN_TEST_PASSWORD || 'Admin@123';
  const { server, store } = require('../src/server');
  await new Promise((r) => server.listen(4101, r));
  const B = 'http://localhost:4101/api/v1';
  const api = async (p, o = {}) => {
    const { headers, ...rest } = o;
    const r = await fetch(B + p, { ...rest, headers: { 'content-type': 'application/json', ...(headers || {}) } });
    const j = await r.json().catch(() => ({}));
    return { status: r.status, j };
  };
  let pass = 0;
  const t = async (name, fn) => {
    await fn();
    pass++;
    console.log(`  ok ${pass} - ${name}`);
  };

  const email = `t${Date.now()}@example.in`;
  let tok;
  await t('register driver + welcome credit', async () => {
    const { status, j } = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password: 'Driver@123', full_name: 'Test Driver' }),
    });
    assert.equal(status, 201);
    tok = j.accessToken;
    assert.ok((await api('/me', { headers: { Authorization: `Bearer ${tok}` } })).j.wallet.balance >= 500);
  });
  const H = () => ({ Authorization: `Bearer ${tok}` });
  await t('discover stations + bbox filter', async () => {
    const { status, j } = await api('/stations?lat=12.97&lng=80.06&radius=50');
    assert.equal(status, 200);
    assert.ok(j.stations.length >= 4);
    assert.ok(j.stations[0].distance_km !== undefined);
  });
  let res;
  await t('reserve connector (BOOKED)', async () => {
    const { j } = await api('/stations');
    // Search EVERY station, not just the first. The durable engine keeps real state
    // across runs (reservations, sessions, faults, holds), so "stations[0] has a free
    // connector" is only true on a freshly seeded database — the `db-tests` job
    // provisions fresh, a developer's compose stack does not, and the suite failed
    // with `need an AVAILABLE connector` on a used Oracle while 18 connectors sat
    // free on other sites.
    const c = j.stations.flatMap((s) => s.connectors || []).find((x) => x.status === 'AVAILABLE');
    assert.ok(c, 'need at least one AVAILABLE connector across all stations');
    global.__c = c;
    const s = new Date(Date.now() + 20 * 60000).toISOString(),
      e = new Date(Date.now() + 60 * 60000).toISOString();
    const r = await api('/reservations', {
      method: 'POST',
      headers: { ...H(), 'Idempotency-Key': 't1' },
      body: JSON.stringify({
        cpId: Number(c.connector_ref.split(':')[0]),
        connectorNo: Number(c.connector_ref.split(':')[1]),
        startAt: s,
        endAt: e,
      }),
    });
    assert.equal(r.status, 201);
    res = r.j.reservation;
  });
  await t('overlap rejected 409 (BR-05)', async () => {
    const [cp, no] = global.__c.connector_ref.split(':').map(Number);
    const s = new Date(Date.now() + 30 * 60000).toISOString(),
      e = new Date(Date.now() + 70 * 60000).toISOString();
    const r = await api('/reservations', {
      method: 'POST',
      headers: H(),
      body: JSON.stringify({ cpId: cp, connectorNo: no, startAt: s, endAt: e }),
    });
    assert.equal(r.status, 409);
    assert.match(r.j.error.code, /OVERLAP/);
  });
  let idemRes;
  await t('idempotent replay returns same 201', async () => {
    const [cp, no] = global.__c.connector_ref.split(':').map(Number);
    const s = new Date(Date.now() + 90 * 60000).toISOString(),
      e = new Date(Date.now() + 110 * 60000).toISOString();
    const b = JSON.stringify({ cpId: cp, connectorNo: no, startAt: s, endAt: e });
    const a = await api('/reservations', { method: 'POST', headers: { ...H(), 'Idempotency-Key': 'idem-x' }, body: b });
    const c2 = await api('/reservations', {
      method: 'POST',
      headers: { ...H(), 'Idempotency-Key': 'idem-x' },
      body: b,
    });
    assert.equal(a.status, 201);
    assert.deepEqual(a.j, c2.j);
    idemRes = a.j.reservation;
  });
  await t('F-05: a second BOOKED window keeps the connector RESERVED', async () => {
    // Two non-overlapping windows may share a connector. Cancelling the first must not
    // hand the charger to someone else while the second is still BOOKED.
    const { j } = await api('/stations');
    const candidates = j.stations.flatMap((s) => s.connectors || []).filter((x) => x.status === 'AVAILABLE');
    const book = async (c, startMin, endMin) =>
      api('/reservations', {
        method: 'POST',
        headers: H(),
        body: JSON.stringify({
          cpId: Number(c.connector_ref.split(':')[0]),
          connectorNo: Number(c.connector_ref.split(':')[1]),
          startAt: new Date(Date.now() + startMin * 60000).toISOString(),
          endAt: new Date(Date.now() + endMin * 60000).toISOString(),
        }),
      });
    let first, second, cp, no;
    for (const c of candidates) {
      const [a, b] = c.connector_ref.split(':').map(Number);
      const r1 = await book(c, 200, 220);
      if (r1.status !== 201) continue;
      const r2 = await book(c, 240, 260);
      if (r2.status !== 201) {
        await api(`/reservations/${r1.j.reservation.reservation_id}/cancel`, { method: 'POST', headers: H() });
        continue;
      }
      first = r1.j.reservation;
      second = r2.j.reservation;
      cp = a;
      no = b;
      break;
    }
    assert.ok(first && second, 'need an AVAILABLE connector with two free future windows');
    assert.equal(store.getConnector(cp, no).status, 'RESERVED');
    assert.equal(
      (await api(`/reservations/${first.reservation_id}/cancel`, { method: 'POST', headers: H() })).status,
      200
    );
    assert.equal(store.getConnector(cp, no).status, 'RESERVED', 'the second window still owns the hold');
    assert.equal(
      (await api(`/reservations/${second.reservation_id}/cancel`, { method: 'POST', headers: H() })).status,
      200
    );
    assert.equal(store.getConnector(cp, no).status, 'AVAILABLE');
  });
  let sess;
  await t('session lifecycle PREPARING->CHARGING->COMPLETED', async () => {
    const [cp, no] = global.__c.connector_ref.split(':').map(Number);
    // cancel the earlier holds so the connector is free for the session start path
    await api(`/reservations/${res.reservation_id}/cancel`, { method: 'POST', headers: H() });
    await api(`/reservations/${idemRes.reservation_id}/cancel`, { method: 'POST', headers: H() });
    const st = await api('/sessions/start', {
      method: 'POST',
      headers: H(),
      body: JSON.stringify({ cpId: cp, connectorNo: no, planId: 2 }),
    });
    assert.equal(st.status, 201);
    sess = st.j.session;
    assert.equal(sess.state, 'PREPARING');
    // direct store tick (OCPP path covered in gateway; same package fn)
    await store.recordTick(sess.session_id, 1, new Date().toISOString(), 2.5, 30, 400, 75);
    await store.recordTick(sess.session_id, 2, new Date().toISOString(), 5.0, 32, 400, 80);
    assert.equal(store.sessions.get(sess.session_id).state, 'CHARGING');
    const live = await api(`/sessions/${sess.session_id}/live`, { headers: H() });
    assert.ok(live.j.live.energy_kwh >= 5);
    await api(`/sessions/${sess.session_id}/remote-stop`, { method: 'POST', headers: H() });
    assert.equal(store.sessions.get(sess.session_id).state, 'COMPLETED');
  });
  await t('meter regression rejected (BR-11)', async () => {
    const r = await store
      .recordTick(sess.session_id, 99, new Date().toISOString(), 0.001, 1, 1, 1)
      .then(() => 'ok')
      .catch((e) => e.code);
    assert.equal(r, 'TICK_REJECTED'); // terminal session rejects ticks
  });
  await t('AUD-16: a stop register below the measured peak cannot discard energy', async () => {
    const [cp, no] = global.__c.connector_ref.split(':').map(Number);
    const st = await api('/sessions/start', {
      method: 'POST',
      headers: H(),
      body: JSON.stringify({ cpId: cp, connectorNo: no, planId: 2 }),
    });
    assert.equal(st.status, 201, JSON.stringify(st.j));
    const sid = st.j.session.session_id;
    await store.recordTick(sid, 1, new Date().toISOString(), 12.5, 30, null, null);
    await store.stopSession(sid, 'REMOTE_STOP', 5); // charger claims less than it metered
    const done = store.sessions.get(sid);
    assert.equal(done.state, 'COMPLETED');
    assert.ok(
      done.end_meter_kwh >= 12.5,
      `end register ${done.end_meter_kwh} must not fall below the recorded peak (12.5)`
    );
  });
  await t('TELEM-01: non-finite meter register refused, NaN channels nulled', async () => {
    const [cp, no] = global.__c.connector_ref.split(':').map(Number);
    const st = await api('/sessions/start', {
      method: 'POST',
      headers: H(),
      body: JSON.stringify({ cpId: cp, connectorNo: no, planId: 2 }),
    });
    assert.equal(st.status, 201, JSON.stringify(st.j));
    const sid = st.j.session.session_id;
    const at = () => new Date().toISOString();
    // A charge point sends MeterValue.value as a STRING, so Number('abc') is NaN — and
    // Postgres float8 stores NaN as if it were a measurement (NaN = NaN is TRUE for
    // float8 there, so the usual x !== x detector never sees it) while Oracle rejects
    // the same bind. One NaN register also NaNs every SUM above it. Refuse at the port.
    const err = await store.recordTick(sid, 1, at(), Number('abc'), 30, null, null).catch((e) => e);
    assert.equal(err.code, 'TICK_REJECTED');
    assert.match(err.message, /finite/);
    assert.equal(err.status, 409);
    // The session must still take a real register afterwards, a string register must
    // land as a number, and a NaN auxiliary channel must become NULL — not NaN.
    await store.recordTick(sid, 2, at(), '3.5', Number('abc'), null, null);
    const r = store.readings.filter((x) => x.session_id === sid);
    assert.equal(r.length, 1, 'the refused tick stored nothing');
    assert.strictEqual(r[0].meter_kwh, 3.5, 'a string register is normalized to a number');
    assert.equal(r[0].power_kw, null, 'a NaN power channel lands as NULL');
    const queued = store.outbox.filter((e) => e.kind === 'METER_TICK' && e.payload.session_id === sid);
    assert.equal(queued.length, 1, 'the refused tick never entered the outbox');
    assert.ok(Number.isFinite(queued[0].payload.meter_kwh), 'the queue cannot carry a NaN register to the sink');
    await api(`/sessions/${sid}/remote-stop`, { method: 'POST', headers: H() });
  });
  await t('bill exactly once + wallet pay', async () => {
    // Assertion messages carry the response body: this is the durable path (bill_session
    // runs as an Oracle package) and a bare `500 == 201` tells you nothing about which
    // band/PK/mirror step failed. Observed once on a live Oracle and never reproduced in
    // 6 runs — if it recurs, the body names the cause.
    const b = await api(`/sessions/${sess.session_id}/bill`, { method: 'POST', headers: H() });
    assert.equal(b.status, 201, `bill failed: ${JSON.stringify(b.j)}`);
    const b2 = await api(`/sessions/${sess.session_id}/bill`, { method: 'POST', headers: H() });
    assert.equal(b2.status, 409, `double-bill guard: ${JSON.stringify(b2.j)}`); // no double-bill (BR-10)
    const inv = b.j.invoice.invoice_id;
    const p = await api(`/invoices/${inv}/pay`, { method: 'POST', headers: H() });
    assert.equal(p.status, 201, `pay failed: ${JSON.stringify(p.j)}`);
    const p2 = await api(`/invoices/${inv}/pay`, { method: 'POST', headers: H() });
    assert.equal(p2.status, 409, `double-pay guard: ${JSON.stringify(p2.j)}`); // no double-pay (R4)
  });
  await t("pay: foreign driver cannot pay someone else's invoice (BUG-028)", async () => {
    // Fresh driver with their own wallet; inv belongs to the first test user.
    const other = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: `foreign.${Date.now()}@example.in`,
        password: 'Driver@123',
        full_name: 'Foreign Driver',
      }),
    });
    const OH = { Authorization: `Bearer ${other.j.accessToken}` };
    const inv = store.invoices.get(store.seq.inv); // latest invoice (owner = first user)
    const denied = await api(`/invoices/${inv.invoice_id}/pay`, { method: 'POST', headers: OH });
    assert.equal(denied.status, 403);
    // Owner can still pay (state unchanged here — already PAID above; expect 409 not 403).
    const owner = await api(`/invoices/${inv.invoice_id}/pay`, { method: 'POST', headers: H() });
    assert.equal(owner.status, 409);
  });
  await t('AUD-13: staff cannot settle a driver invoice from their own wallet', async () => {
    const [cp, no] = global.__c.connector_ref.split(':').map(Number);
    const st = await api('/sessions/start', {
      method: 'POST',
      headers: H(),
      body: JSON.stringify({ cpId: cp, connectorNo: no, planId: 2 }),
    });
    assert.equal(st.status, 201, JSON.stringify(st.j));
    const sid = st.j.session.session_id;
    await store.recordTick(sid, 1, new Date().toISOString(), 4.0, 20, null, null);
    await api(`/sessions/${sid}/remote-stop`, { method: 'POST', headers: H() });
    const b = await api(`/sessions/${sid}/bill`, { method: 'POST', headers: H() });
    assert.equal(b.status, 201, JSON.stringify(b.j));
    const invId = b.j.invoice.invoice_id;
    const adm = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@volthub.in', password: ADMIN_PASSWORD }),
    });
    const AH = { Authorization: `Bearer ${adm.j.accessToken}` };
    const staffPay = await api(`/invoices/${invId}/pay`, { method: 'POST', headers: AH });
    assert.equal(staffPay.status, 403, `staff payment must be refused, got ${staffPay.status}`);
    assert.equal(staffPay.j.error.code, 'PAYER_NOT_OWNER');
    await api('/me/wallet/topup', { method: 'POST', headers: H(), body: JSON.stringify({ amount: 2000 }) });
    const ownerPay = await api(`/invoices/${invId}/pay`, { method: 'POST', headers: H() });
    assert.equal(ownerPay.status, 201, JSON.stringify(ownerPay.j));
  });
  await t('RBAC: driver cannot list audit log', async () => {
    const r = await api('/admin/audit-logs', { headers: H() });
    assert.equal(r.status, 403);
  });
  await t('health reports outbox lag', async () => {
    const { j } = await api('/health');
    assert.equal(j.status, 'ok');
  });
  await t('openapi docs + public tariffs', async () => {
    const d = await api('/docs');
    assert.ok(d.j.openapi.startsWith('3.0'));
    assert.ok(Object.keys(d.j.paths).length >= 30);
    const { j } = await api('/tariffs/active');
    assert.ok(j.plans.length >= 2 && j.plans[0].bands.length >= 3);
  });
  await t('operator session control is staff-only and matrix-guarded', async () => {
    // SEC-064: drivers may not mutate session state (they use remote-stop).
    const denied = await api(`/sessions/${sess.session_id}/state`, {
      method: 'PATCH',
      headers: H(),
      body: JSON.stringify({ to: 'CHARGING' }),
    });
    assert.equal(denied.status, 403);
    const adm = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@volthub.in', password: ADMIN_PASSWORD }),
    });
    // sess is COMPLETED+BILLED: any further staff transition must 409.
    const r = await api(`/sessions/${sess.session_id}/state`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adm.j.accessToken}` },
      body: JSON.stringify({ to: 'CHARGING' }),
    });
    assert.equal(r.status, 409);
  });
  await t('reviews: one per session + station feed', async () => {
    const a = await api(`/sessions/${sess.session_id}/review`, {
      method: 'POST',
      headers: H(),
      body: JSON.stringify({ rating: 5, comment: 'fast CCS2, clean stop' }),
    });
    assert.equal(a.status, 201);
    const b = await api(`/sessions/${sess.session_id}/review`, {
      method: 'POST',
      headers: H(),
      body: JSON.stringify({ rating: 4 }),
    });
    assert.equal(b.status, 409); // BR-13
    const { j: disc2 } = await api('/stations');
    const owner = disc2.stations.find((s) =>
      (s.connectors || []).some((c) => c.connector_ref === global.__c.connector_ref)
    );
    const { j } = await api(`/stations/${owner.station_id}/reviews`);
    assert.ok(j.reviews.some((x) => x.session_id === sess.session_id));
  });
  await t('review guards: nonexistent + foreign session rejected (BUG-029)', async () => {
    const nf = await api('/sessions/999999/review', {
      method: 'POST',
      headers: H(),
      body: JSON.stringify({ rating: 5 }),
    });
    assert.equal(nf.status, 404);
    // second driver cannot review the first driver's session
    const other = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: `nosy.${Date.now()}@example.in`,
        password: 'Driver@123',
        full_name: 'Nosy Driver',
      }),
    });
    const OH = { Authorization: `Bearer ${other.j.accessToken}` };
    const f = await api(`/sessions/${sess.session_id}/review`, {
      method: 'POST',
      headers: OH,
      body: JSON.stringify({ rating: 1, comment: 'not mine' }),
    });
    assert.equal(f.status, 403);
  });
  await t('notifications emitted + readable', async () => {
    const { j } = await api('/me/notifications', { headers: H() });
    assert.ok(j.notifications.length >= 2); // reservation + invoice
    const n0 = j.notifications[0];
    const r = await api(`/me/notifications/${n0.notification_id}/read`, { method: 'POST', headers: H() });
    assert.equal(r.j.notification.is_read, 'Y');
  });
  await t('vehicle default switch (DRV-02)', async () => {
    const v2 = await api('/me/vehicles', {
      method: 'POST',
      headers: H(),
      body: JSON.stringify({ make: 'MG', model: 'ZS EV', battery_kwh: 50.3 }),
    });
    assert.equal(v2.status, 201);
    const p = await api(`/me/vehicles/${v2.j.vehicle.vehicle_id}`, {
      method: 'PATCH',
      headers: H(),
      body: JSON.stringify({ is_default: true }),
    });
    assert.equal(p.j.vehicle.is_default, 'Y');
  });
  await t('admin: login + station CRUD + OCPP provision (RBAC)', async () => {
    const adm = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@volthub.in', password: ADMIN_PASSWORD }),
    });
    assert.ok(adm.j.accessToken);
    const AH = { Authorization: `Bearer ${adm.j.accessToken}` };
    const denied = await api('/admin/stations', { headers: H() });
    assert.equal(denied.status, 403); // driver cannot
    const created = await api('/admin/stations', {
      method: 'POST',
      headers: AH,
      body: JSON.stringify({
        name: 'Test Yard',
        latitude: 12.99,
        longitude: 80.21,
        city: 'Chennai',
        charge_points: [{ model: 'VH-AC22', connectors: [{ standard: 'TYPE2', max_power_kw: 22 }] }],
      }),
    });
    assert.equal(created.status, 201);
    assert.ok(created.j.provisioned[0].ocpp_identity.startsWith('VH-'));
    assert.ok(created.j.provisioned[0].auth_secret, 'provision response must carry the one-time secret');
    const cp = await api('/admin/charge-points', {
      method: 'POST',
      headers: AH,
      body: JSON.stringify({ station_id: created.j.station.station_id, model: 'VH-DC60' }),
    });
    assert.equal(cp.status, 201);
    assert.ok(cp.j.ws_url.startsWith('/ocpp/'));
    // Provisioned ≠ connected: a freshly provisioned CP must report OFFLINE until
    // its first OCPP socket (keeps volthub_ocpp_online honest).
    assert.equal(cp.j.charge_point.status, 'OFFLINE', 'newly provisioned CP must not be ONLINE before it connects');
  });
  await t('analytics: operator station scope enforced (BUG-030)', async () => {
    const adm = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@volthub.in', password: ADMIN_PASSWORD }),
    });
    const AH = { Authorization: `Bearer ${adm.j.accessToken}` };
    // Station created in the previous test is the highest id; assign an operator to it.
    const stations = await api('/admin/stations', { headers: AH });
    const stId = Math.max(...stations.j.stations.map((s) => s.station_id));
    const op = await api('/admin/users', {
      method: 'POST',
      headers: AH,
      body: JSON.stringify({
        email: `scoped.${Date.now()}@volthub.in`,
        role: 'OPERATOR',
        stationId: stId,
        full_name: 'Scoped Operator',
      }),
    });
    assert.equal(op.status, 201);
    // AUD-10: no shared default — an omitted password mints a unique one-time secret.
    assert.ok(op.j.temporary_password && op.j.temporary_password.length >= 12, 'one-time temporary password required');
    const opLogin = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: op.j.user.email, password: op.j.temporary_password }),
    });
    const OH = { Authorization: `Bearer ${opLogin.j.accessToken}` };
    const okScope = await api(`/stations/${stId}/analytics`, { headers: OH });
    assert.equal(okScope.status, 200, 'operator must read their assigned station');
    const other = stations.j.stations.find((s) => s.station_id !== stId);
    if (other) {
      const denied = await api(`/stations/${other.station_id}/analytics`, { headers: OH });
      assert.equal(denied.status, 403, "operator must not read another station's revenue");
      assert.equal(denied.j.error.code, 'OUT_OF_SCOPE');
    }
    // AUD-14: an operator cannot act on a session whose station cannot be resolved
    // (orphaned connector). The old guard skipped the scope check when it was undefined.
    const ghost = {
      session_id: 999001,
      user_id: 0,
      connector_ref: '999999:1',
      state: 'CHARGING',
    };
    store.sessions.set(ghost.session_id, ghost);
    const orphan = await api(`/sessions/${ghost.session_id}/state`, {
      method: 'PATCH',
      headers: OH,
      body: JSON.stringify({ to: 'SUSPENDED', reason: 'probe' }),
    });
    store.sessions.delete(ghost.session_id);
    assert.equal(orphan.status, 403, `orphaned session must be OUT_OF_SCOPE, got ${orphan.status}`);
    assert.equal(orphan.j.error.code, 'OUT_OF_SCOPE');
  });
  // ---- BUG-031..037 regression block (fresh-eyes audit round) ----
  await t('BUG-031: operator cancel is station-scoped', async () => {
    const adm = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@volthub.in', password: ADMIN_PASSWORD }),
    });
    const AH = { Authorization: `Bearer ${adm.j.accessToken}` };
    const stations = await api('/admin/stations', { headers: AH });
    const stId = Math.max(...stations.j.stations.map((s) => s.station_id));
    const op = await api('/admin/users', {
      method: 'POST',
      headers: AH,
      body: JSON.stringify({
        email: `cancelscope.${Date.now()}@volthub.in`,
        role: 'OPERATOR',
        stationId: stId,
        full_name: 'Cancel Scope Op',
      }),
    });
    assert.equal(op.status, 201);
    const opLogin = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: op.j.user.email, password: op.j.temporary_password }),
    });
    const OH = { Authorization: `Bearer ${opLogin.j.accessToken}` };
    // Driver reserves on a station the operator is NOT assigned to -> cancel must 403.
    const disc = await api('/stations');
    const foreign = disc.j.stations.find(
      (s) => s.station_id !== stId && s.connectors.some((c) => c.status === 'AVAILABLE')
    );
    assert.ok(foreign, 'need an available connector on a non-assigned station');
    const fc = foreign.connectors.find((c) => c.status === 'AVAILABLE');
    const d1 = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: `c1.${Date.now()}@example.in`,
        password: 'Driver@123',
        full_name: 'Cancel Target',
      }),
    });
    const H1 = { Authorization: `Bearer ${d1.j.accessToken}` };
    const win = (cp, no) => ({
      cpId: cp,
      connectorNo: no,
      startAt: new Date(Date.now() + 30 * 60000).toISOString(),
      endAt: new Date(Date.now() + 80 * 60000).toISOString(),
    });
    const r1 = await api('/reservations', {
      method: 'POST',
      headers: H1,
      body: JSON.stringify(win(Number(fc.connector_ref.split(':')[0]), Number(fc.connector_ref.split(':')[1]))),
    });
    assert.equal(r1.status, 201);
    const denied = await api(`/reservations/${r1.j.reservation.reservation_id}/cancel`, {
      method: 'POST',
      headers: OH,
    });
    assert.equal(denied.status, 403, 'operator must not cancel bookings outside their station scope');
    assert.equal(denied.j.error.code, 'OUT_OF_SCOPE');
    // Driver reserves on the operator's OWN station -> cancel must succeed.
    const own = await api(`/stations/${stId}`);
    const oc = own.j.station.charge_points.flatMap((c) => c.connectors).find((c) => c.status === 'AVAILABLE');
    assert.ok(oc, 'need an available connector on the assigned station');
    const d2 = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: `c2.${Date.now()}@example.in`, password: 'Driver@123', full_name: 'In Scope' }),
    });
    const H2 = { Authorization: `Bearer ${d2.j.accessToken}` };
    const r2 = await api('/reservations', {
      method: 'POST',
      headers: H2,
      body: JSON.stringify(win(Number(oc.connector_ref.split(':')[0]), Number(oc.connector_ref.split(':')[1]))),
    });
    assert.equal(r2.status, 201);
    const ok = await api(`/reservations/${r2.j.reservation.reservation_id}/cancel`, { method: 'POST', headers: OH });
    assert.equal(ok.status, 200, 'operator must cancel bookings inside their station scope');
    global.__H2 = H2;
    global.__ownRef = oc.connector_ref;
    global.__stId = stId;
  });
  await t('BUG-031: operator remote-start is station-scoped', async () => {
    const adm = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@volthub.in', password: ADMIN_PASSWORD }),
    });
    const AH = { Authorization: `Bearer ${adm.j.accessToken}` };
    const stations = await api('/admin/stations', { headers: AH });
    const stId = global.__stId ?? Math.max(...stations.j.stations.map((s) => s.station_id));
    const op = await api('/admin/users', {
      method: 'POST',
      headers: AH,
      body: JSON.stringify({
        email: `startscope.${Date.now()}@volthub.in`,
        role: 'OPERATOR',
        stationId: stId,
        full_name: 'Start Scope Op',
      }),
    });
    const opLogin = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: op.j.user.email, password: op.j.temporary_password }),
    });
    const OH = { Authorization: `Bearer ${opLogin.j.accessToken}` };
    const other = stations.j.stations.find((s) => s.station_id !== stId);
    assert.ok(other, 'need a second station for the out-of-scope probe');
    const otherCp = (await api(`/stations/${other.station_id}`)).j.station.charge_points[0];
    const denied = await api('/sessions/remote-start', {
      method: 'POST',
      headers: OH,
      body: JSON.stringify({ cpId: otherCp.cp_id, connectorNo: 1, idTag: 'TAG-1' }),
    });
    assert.equal(denied.status, 403, 'operator must not remote-start chargers outside their scope');
    assert.equal(denied.j.error.code, 'OUT_OF_SCOPE');
    // In-scope CP: scope passes, the command then fails on CP_OFFLINE (no socket in tests).
    const ownCp = (await api(`/stations/${stId}`)).j.station.charge_points[0];
    const ok = await api('/sessions/remote-start', {
      method: 'POST',
      headers: OH,
      body: JSON.stringify({ cpId: ownCp.cp_id, connectorNo: 1, idTag: 'TAG-1' }),
    });
    assert.equal(ok.status, 409, 'in-scope remote-start must pass the scope gate (CP_OFFLINE next)');
    assert.equal(ok.j.error.code, 'CP_OFFLINE');
  });
  await t('BUG-037: station active-sessions are scoped/minimized per role', async () => {
    const H2 = global.__H2;
    const stId = global.__stId;
    // Driver 2 starts a session on the operator's station (connector freed by the cancel above).
    const [cpId, no] = global.__ownRef.split(':').map(Number);
    const st = await api('/sessions/start', {
      method: 'POST',
      headers: H2,
      body: JSON.stringify({ cpId, connectorNo: no }),
    });
    assert.equal(st.status, 201);
    const sess = st.j.session;
    const d3 = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: `c3.${Date.now()}@example.in`, password: 'Driver@123', full_name: 'Peer Driver' }),
    });
    const H3 = { Authorization: `Bearer ${d3.j.accessToken}` };
    // Station active table: a peer driver must not see driver 2's session at all.
    const peer = await api(`/stations/${stId}/sessions/active`, { headers: H3 });
    assert.equal(peer.status, 200);
    assert.ok(
      !peer.j.sessions.some((x) => x.session_id === sess.session_id),
      'peer driver must not see another driver in the station active table'
    );
    // Owner sees their own session.
    const own = await api(`/stations/${stId}/sessions/active`, { headers: H2 });
    assert.ok(
      own.j.sessions.some((x) => x.session_id === sess.session_id),
      'owner must see their session'
    );
    // Connector active probe: peer gets a minimized payload (no user_id / id_tag).
    const probe = await api(`/sessions/active/${global.__ownRef}`, { headers: H3 });
    assert.equal(probe.status, 200);
    assert.ok(probe.j.session, 'presence (a session exists) must remain visible');
    assert.equal(probe.j.session.user_id, undefined, 'peer must not see the driver user_id');
    assert.equal(probe.j.session.id_tag, undefined, 'peer must not see the idTag');
    assert.equal(probe.j.session.session_id, sess.session_id);
    // Owner keeps the full row.
    const mine = await api(`/sessions/active/${global.__ownRef}`, { headers: H2 });
    assert.equal(mine.j.session.user_id, st.j.session.user_id, 'owner keeps the full row');
    await api(`/sessions/${sess.session_id}/remote-stop`, { method: 'POST', headers: H2 });
  });
  await t('BUG-032: wallet topup rejects non-numeric/negative/over-cap amounts', async () => {
    const bad = await api('/me/wallet/topup', {
      method: 'POST',
      headers: global.__H2,
      body: JSON.stringify({ amount: 'lots' }),
    });
    assert.equal(bad.status, 422);
    assert.equal(bad.j.error.code, 'INVALID_AMOUNT');
    const neg = await api('/me/wallet/topup', {
      method: 'POST',
      headers: global.__H2,
      body: JSON.stringify({ amount: -5 }),
    });
    assert.equal(neg.status, 422);
    const cap = await api('/me/wallet/topup', {
      method: 'POST',
      headers: global.__H2,
      body: JSON.stringify({ amount: 20000 }),
    });
    assert.equal(cap.status, 422);
    const ok = await api('/me/wallet/topup', {
      method: 'POST',
      headers: global.__H2,
      body: JSON.stringify({ amount: 100 }),
    });
    assert.equal(ok.status, 200);
  });
  await t('BUG-033: admin user creation validates role/email/password/name', async () => {
    const adm = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@volthub.in', password: ADMIN_PASSWORD }),
    });
    const AH = { Authorization: `Bearer ${adm.j.accessToken}` };
    const badRole = await api('/admin/users', {
      method: 'POST',
      headers: AH,
      body: JSON.stringify({ email: `x${Date.now()}@volthub.in`, role: 'SUPERADMIN' }),
    });
    assert.equal(badRole.status, 422);
    assert.equal(badRole.j.error.code, 'INVALID_ROLE');
    const badEmail = await api('/admin/users', {
      method: 'POST',
      headers: AH,
      body: JSON.stringify({ email: 'nope', role: 'OPERATOR' }),
    });
    assert.equal(badEmail.status, 422);
    assert.equal(badEmail.j.error.code, 'INVALID_EMAIL');
    const badPw = await api('/admin/users', {
      method: 'POST',
      headers: AH,
      body: JSON.stringify({ email: `y${Date.now()}@volthub.in`, role: 'OPERATOR', password: 'short' }),
    });
    assert.equal(badPw.status, 422);
    assert.equal(badPw.j.error.code, 'WEAK_PASSWORD');
  });
  await t('BUG-034: station status patch is constrained to ACTIVE/INACTIVE', async () => {
    const adm = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@volthub.in', password: ADMIN_PASSWORD }),
    });
    const AH = { Authorization: `Bearer ${adm.j.accessToken}` };
    const bad = await api(`/admin/stations/${global.__stId}`, {
      method: 'PATCH',
      headers: AH,
      body: JSON.stringify({ status: 'PAUSED' }),
    });
    assert.equal(bad.status, 422);
    assert.equal(bad.j.error.code, 'INVALID_STATUS');
    const off = await api(`/admin/stations/${global.__stId}`, {
      method: 'PATCH',
      headers: AH,
      body: JSON.stringify({ status: 'INACTIVE' }),
    });
    assert.equal(off.status, 200);
    const back = await api(`/admin/stations/${global.__stId}`, {
      method: 'PATCH',
      headers: AH,
      body: JSON.stringify({ status: 'ACTIVE' }),
    });
    assert.equal(back.status, 200);
    assert.equal(back.j.station.status, 'ACTIVE');
  });
  await t('BUG-035: logout with an unknown token stays 200 (no oracle for token validity)', async () => {
    const lo = await api('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: 'not-a-real-token' }),
    });
    assert.equal(lo.status, 200);
    assert.equal(lo.j.ok, true);
  });
  await t('PERF-002: register works when createUser is promise-shaped (durable-engine parity)', async () => {
    // The Oracle mirror wrapper makes store.createUser promise-shaped even though the
    // local one used to be sync. This pins the route to await it: without the await,
    // the durable register published pub(Promise) — a garbage user + sub:undefined JWT.
    const orig = store.createUser.bind(store);
    store.createUser = async (args) => {
      await new Promise((r) => setTimeout(r, 5)); // simulate any async backend
      return orig(args);
    };
    try {
      const r = await api('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email: `promiseshape${Date.now()}@example.in`,
          password: 'Driver@123',
          full_name: 'Promise Shape',
        }),
      });
      assert.equal(r.status, 201);
      assert.equal(r.j.user.role, 'DRIVER', 'register must publish the REAL user, not a promise');
      assert.ok(r.j.user.user_id >= 1, 'user_id must be present');
      assert.ok(String(r.j.accessToken).split('.').length === 3, 'a usable access token must be issued');
    } finally {
      store.createUser = orig;
    }
  });
  await t('BUG-043: fromDriver restores canonical store codes from ORA- messages', async () => {
    // The Oracle packages raise RAISE_APPLICATION_ERROR numbers; callers and tests key
    // on the canonical names ('OVERLAP', 'TICK_REJECTED', …) that the local store throws.
    // Before BUG-043, fromDriver left e.code as 'ORA_20503' — the durable engine and the
    // local profile disagreed on the error contract (routes mapped 409 on num, but route
    // error responses and client checks matched on code).
    const { fromDriver } = require('../src/errors');
    const overlap = fromDriver(new Error('ORA-20503: overlapping reservation window'));
    assert.equal(overlap.code, 'OVERLAP', 'ORA-20503 must restore the canonical OVERLAP code');
    assert.equal(overlap.num, -20503);
    assert.equal(overlap.status, 409, 'overlap stays a 409 conflict');
    const funds = fromDriver(new Error('ORA-20705: insufficient funds'));
    assert.equal(funds.code, 'INSUFFICIENT_FUNDS', 'ORA-20705 must restore INSUFFICIENT_FUNDS');
    assert.equal(funds.status, 402, 'insufficient funds stays a 402');
    const guard = fromDriver(new Error('ORA-20801: connector state guard'));
    assert.equal(guard.code, 'CONNECTOR_GUARD');
    // Unknown numbers keep the ORA_ fallback (never crash, never invent a name).
    const unknown = fromDriver(new Error('ORA-99999: mystery'));
    assert.equal(unknown.code, 'ORA_99999');
    assert.equal(unknown.status, 500);
    // Already-normalized errors pass through untouched (status filled, code preserved).
    const norm = fromDriver({ num: -20503, code: 'OVERLAP' });
    assert.equal(norm.code, 'OVERLAP');
    assert.equal(norm.status, 409);
  });

  await t('BUG-048: undo truncation never grows an array back (no sparse holes)', async () => {
    // Root cause: the Oracle adapter's undo paths did `arr.length = savedLen`.
    // Interleaving: A captures len 10 → A appends 2 outbox rows (len 12) → B captures
    // len 12 → A's mirror FAILS and truncates to 10 → B's mirror fails and truncates
    // to 12 — GROWING the array with sparse holes. Every later `outbox.find(...)`
    // visits `undefined` and crashed the internal /internal/outbox/ack route with
    // `Cannot read properties of undefined (reading 'event_id')` (observed live on
    // the compose stack: worker acks 500'd forever, outbox lag stuck at 26).
    // The fix (truncateTo) only ever shrinks. This test drives the store directly:
    // simulate two interleaved failed mirrors around a shared snapshot of outboxLen.
    const s = store;
    const before = s.outbox.length;
    const snapA = s.outbox.length; // A captures 10
    s.emitOutbox('test.kind', `t48a-${Date.now()}`, { session_id: 1 }); // A appends → 12
    const snapB = s.outbox.length; // B captures 12
    s.emitOutbox('test.kind', `t48b-${Date.now()}`, { session_id: 2 }); // B appends → 13
    // A fails first, truncating to ITS snapshot (10). B then fails and — pre-fix —
    // would set length back to 12, growing past the true tail (10 + A's 2 rows were
    // rolled back; B must roll back only to its own snapshot, never beyond it).
    // Post-fix both undos clamp: nothing grows, no holes.
    // Use the REAL implementation (module export) so this test goes red against
    // the pre-fix `arr.length = savedLen` and green against truncateTo.
    const { truncateTo } = require('../src/db/oracle');
    truncateTo(s.outbox, snapA); // A undo
    truncateTo(s.outbox, snapB); // B undo (pre-fix: length = 12 > current → holes)
    const holes = [...Array(s.outbox.length).keys()].filter((i) => !(i in s.outbox));
    assert.ok(holes.length === 0, `outbox has ${holes.length} sparse holes`);
    // The ack route's find() must not crash over the repaired array.
    const probed = s.outbox.find((x) => x.event_id === 999999);
    assert.equal(probed, undefined);
    assert.ok(s.outbox.length >= before, 'undo kept at least the pre-test rows');
  });

  await t('BUG-048b: /internal/outbox/ack tolerates unknown + replayed ids (500-free)', async () => {
    // At-least-once delivery: the worker re-acks events that may already be processed
    // or unknown to this boot. The ack route must stay 200 and idempotent.
    const ids = [999999, 999998, 999997];
    const r1 = await api('/internal/outbox/ack', {
      method: 'POST',
      headers: { 'x-internal': 'dev-internal' },
      body: JSON.stringify({ ids }),
    });
    assert.equal(r1.status, 200);
    const r2 = await api('/internal/outbox/ack', {
      method: 'POST',
      headers: { 'x-internal': 'dev-internal' },
      body: JSON.stringify({ ids }),
    });
    assert.equal(r2.status, 200);
    const r3 = await api('/internal/outbox/ack', {
      method: 'POST',
      headers: { 'x-internal': 'dev-internal' },
      body: JSON.stringify({ ids: [] }),
    });
    assert.equal(r3.status, 200);
  });

  await t('QUEUE-01: emitOutbox dedupes on key in O(1) and outboxLag measures the backlog', async () => {
    // The queue used to answer "is this key already in here?" with a full array scan
    // on every emit — O(n) per event, O(n^2) per process lifetime, and the simulator
    // pushes events every 700 ms per connector.
    const s = store;
    const key = `q1-${Date.now()}`;
    const before = s.outbox.length;
    s.emitOutbox('test.kind', key, { session_id: 1 });
    s.emitOutbox('test.kind', key, { session_id: 1 }); // replay of the same identity
    assert.equal(s.outbox.length, before + 1, 'a repeated dedupe_key must not append twice');
    assert.ok(s._outboxKeys.has(key), 'the dedupe index is the authority, not a scan');
    const lag = s.outboxLag();
    assert.ok(lag.pending >= 1, 'the fresh unacked event is pending');
    assert.equal(lag.depth, s.outbox.length);
    assert.ok(lag.oldest_age_s >= 0 && Number.isFinite(lag.oldest_age_s));
    assert.equal(lag.retention_hours, Math.max(1, Number(process.env.OUTBOX_RETENTION_HOURS || 24)));
  });

  await t('QUEUE-02: pruning ages out acked rows and NEVER drops an unacked one', async () => {
    // Retention is what keeps a long-running API from holding every tick since boot;
    // dropping an unacked row would be the relay's worst possible failure, so both
    // halves of that rule are pinned here.
    const s = store;
    const acked = `q2a-${Date.now()}`;
    const open = `q2b-${Date.now()}`;
    s.emitOutbox('test.kind', acked, { session_id: 2 });
    s.emitOutbox('test.kind', open, { session_id: 2 });
    const row = s.outbox.find((e) => e.dedupe_key === acked);
    // Acked eleven days ago, past the default 24 h retention window.
    row.processed_at = new Date(Date.now() - 11 * 24 * 3600 * 1000).toISOString();
    const removed = s.pruneOutbox();
    assert.deepEqual(
      removed.map((r) => r.dedupe_key),
      [acked],
      'only the stale ACKED row leaves'
    );
    assert.ok(!s.outbox.some((e) => e.dedupe_key === acked), 'the array is compacted in place');
    assert.ok(!s._outboxKeys.has(acked), 'its key is freed, so the identity can be reused');
    assert.ok(
      s.outbox.some((e) => e.dedupe_key === open),
      'an unacked event survives any prune — at-least-once depends on it'
    );
    assert.equal(
      [...Array(s.outbox.length).keys()].filter((i) => !(i in s.outbox)).length,
      0,
      'in-place compaction leaves no sparse holes'
    );
    assert.ok(s._outboxStats.pruned >= 1, 'pruning is countable');
    // A second prune over the same window is a no-op (idempotent housekeeping).
    assert.equal(s.pruneOutbox().length, 0);
    s.outbox.find((e) => e.dedupe_key === open).processed_at = new Date().toISOString();
  });

  await t('QUEUE-02b (PF-01): soft-cap housekeeping is debounced, not paid per emit', async () => {
    // Regression for the measured collapse: once the queue crossed 20k, every emit
    // re-sorted the whole outbox because young acked rows survived the retention
    // window. The queue must still be pruned, but on a clock.
    const { createStore } = require('../src/db/store');
    const s = createStore();
    let prunes = 0;
    const real = s.pruneOutbox;
    s.pruneOutbox = (now) => {
      prunes++;
      return real(now);
    };
    for (let i = 0; i < 20_050; i++) s.emitOutbox('test.kind', `pf01-${i}`, { session_id: 1 });
    assert.equal(prunes, 1, 'crossing the soft cap prunes once');
    for (let i = 20_050; i < 20_150; i++) s.emitOutbox('test.kind', `pf01-${i}`, { session_id: 1 });
    assert.equal(prunes, 1, 'later emits below the hard cap do not re-prune');
    assert.equal(s.pruneOutboxIfDue(Date.now() + 61_000).length, 0, 'the debounced sweep still runs');
    assert.equal(prunes, 2, 'the next interval performs exactly one sweep');
  });

  await t('QUEUE-03: /internal/outbox hands the worker its own lag, and the heartbeat lands', async () => {
    const s = store;
    const key = `q3-${Date.now()}`;
    s.emitOutbox('test.kind', key, { session_id: 3 });
    const seenAt = s._relayLastPollAt;
    const { status, j } = await api('/internal/outbox', { headers: { 'x-internal': 'dev-internal' } });
    assert.equal(status, 200);
    assert.ok(Array.isArray(j.events), 'the batch stays an array (the worker slices it)');
    assert.equal(typeof j.pending, 'number', 'the worker cannot log a backlog it was never told about');
    assert.equal(typeof j.oldest_age_s, 'number');
    assert.equal(j.pending, s.outbox.filter((e) => !e.processed_at).length);
    assert.ok(
      j.events.some((e) => e.dedupe_key === key),
      'the new event is served'
    );
    assert.ok(j.events.length <= 500, 'a poll is bounded (500/chunk, the rest waits)');
    assert.ok(s._relayLastPollAt >= seenAt, 'polling the queue IS the relay heartbeat');
    const h = await api('/health');
    assert.equal(h.j.outbox_depth, s.outbox.length);
    assert.equal(h.j.outbox_lag, j.pending);
    assert.equal(typeof h.j.relay_last_poll_age_s, 'number', 'null would mean nothing has ever drained the queue');
    assert.equal(typeof h.j.dead_letters_open, 'number');
  });

  await t('QUEUE-04: quarantine removes a poison event from the head of the queue and opens a letter', async () => {
    // Head-of-line blocking was the real outage: the sink refused ONE row, the relay
    // rolled the whole batch back, and every later event waited behind it forever.
    const s = store;
    const poisonKey = `q4-${Date.now()}`;
    s.emitOutbox('test.kind', poisonKey, { session_id: 4, meter_kwh: 'not-a-number' });
    const pendingBefore = s.outboxLag().pending;
    const lettersBefore = s.listDeadLetters('OPEN').length;
    const quarantineCounterBefore = s._outboxStats.quarantined;
    const q = await api('/internal/outbox/quarantine', {
      method: 'POST',
      headers: { 'x-internal': 'dev-internal' },
      body: JSON.stringify({ keys: [poisonKey], reason: 'meter_tick 22003: numeric field overflow' }),
    });
    assert.equal(q.status, 202, 'a real quarantine answers 202 (the worker retries on anything else)');
    assert.equal(q.j.quarantined, 1);
    assert.equal(s.outboxLag().pending, pendingBefore - 1, 'the queue drains instead of stalling');
    const row = s.outbox.find((e) => e.dedupe_key === poisonKey);
    assert.ok(row.processed_at, 'quarantine acks: the event must never be served again');
    assert.equal(row.quarantine_reason, 'meter_tick 22003: numeric field overflow');
    assert.ok(row.quarantined_at, 'the payload stays addressable for triage');
    assert.equal(s.listDeadLetters('OPEN').length, lettersBefore + 1, 'the payload lands in the triage inbox');
    assert.ok(q.j.letters[0].event_ref === poisonKey, 'the letter points back at the dedupe key');
    // Replaying the same quarantine is a no-op, not a second letter.
    const again = await api('/internal/outbox/quarantine', {
      method: 'POST',
      headers: { 'x-internal': 'dev-internal' },
      body: JSON.stringify({ keys: [poisonKey] }),
    });
    assert.equal(again.status, 200);
    assert.equal(again.j.quarantined, 0, 'already-acked events cannot be quarantined twice');
    assert.equal(s.listDeadLetters('OPEN').length, lettersBefore + 1);
    assert.equal(s.outboxLag().quarantined, quarantineCounterBefore + 1, 'the counter tracks real quarantine calls');
  });

  await t('QUEUE-05: a quarantined letter is replayable through the existing /ops triage', async () => {
    // The point of dead-lettering instead of dropping: an operator can see it, and
    // decide. Reuse of /ops/dead-letters means one triage surface, not two.
    const adm = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@volthub.in', password: ADMIN_PASSWORD }),
    });
    assert.ok(adm.j.accessToken, 'admin login is needed for the ops surface');
    const AH = { Authorization: `Bearer ${adm.j.accessToken}` };
    const listed = await api('/ops/dead-letters', { headers: AH });
    assert.equal(listed.status, 200);
    const letter = listed.j.letters.find((l) => /numeric field overflow/.test(l.reason_code || ''));
    assert.ok(letter, 'QUEUE-04 must be visible to operators');
    const openBefore = store.outboxLag().dead_letters_open;
    const resolved = await api(`/ops/dead-letters/${letter.letter_id}/resolve`, {
      method: 'POST',
      headers: AH,
      body: JSON.stringify({ action: 'DISMISSED' }),
    });
    assert.equal(resolved.status, 200);
    assert.equal(store.deadLetters.get(letter.letter_id).status, 'DISMISSED');
    assert.equal(
      store.outboxLag().dead_letters_open,
      openBefore - 1,
      'triage moves the gauge: a dismissed letter stops counting'
    );
  });

  await t('BUG-049: explicit-id mirror INSERT maps ORA-00001 to the canonical 409 DUPLICATE_ID', async () => {
    // Root cause (observed live on the compose stack): the local store owns id
    // authority, but Oracle's IDENTITY still auto-increments for any OTHER writer
    // (second API process, STORE=oracle suite, manual INSERT). The local counter
    // then sits permanently behind and EVERY register 500'd with
    // `ORA-00001 ... USER_ID 4543 already exists` until restart. Two-layer fix:
    //   1. withMirrorRetry re-baselines the counter from Oracle's MAX(id), re-keys
    //      the staged local row, and retries the INSERT once (self-healing);
    //   2. if the lost race reaches the client anyway, fromMirrorInsertError maps
    //      it to the local store's duplicate contract (409 DUPLICATE_ID) — never
    //      a raw 500. This test pins layer 2 via the REAL export, red against the
    //      pre-fix fromDriver passthrough (which left ORA-00001 as a 500).
    const { fromMirrorInsertError } = require('../src/db/oracle');
    const boom = new Error(
      'ORA-00001: unique constraint (VOLTHUB.SYS_C008744) violated on table VOLTHUB.APP_USER columns (USER_ID)\nORA-03301: (ORA-00001 details) row with column values (USER_ID:4543) already exists'
    );
    const mapped = fromMirrorInsertError(boom);
    assert.equal(mapped.code, 'DUPLICATE_ID');
    assert.equal(mapped.status, 409);
    // Non-1A errors keep the BUG-043 canonical mapping (e.g. package OVERLAP).
    const overlap = fromMirrorInsertError(new Error('ORA-20503: OVERLAP'));
    assert.equal(overlap.code, 'OVERLAP');
    assert.equal(overlap.status, 409);
  });

  await t('BUG-049b: realignMirrorSeq clamps the counter UP to Oracle MAX(id) + re-keys the staged row', async () => {
    // Drives the REAL realignMirrorSeq against a fake pool: seq.user=17 (the stale
    // boot state), Oracle says MAX(user_id)=4543, a staged local user 4543 already
    // exists locally (the colliding register). Post-fix: counter clamps to 4543,
    // the staged user re-keys to 4544 (wallet + audit trail follow), and the next
    // register takes 4545. Pre-fix there was no realign at all — red by absence.
    const { realignMirrorSeq, MIRROR_SEQ_TABLES } = require('../src/db/oracle');
    const fakePool = {
      getConnection: async () => ({
        execute: async () => ({ rows: [[4543]] }),
        close: async () => {},
      }),
    };
    const s = store;
    const staged = 4543;
    s.users.set(staged, { user_id: staged, email: 'staged@example.in', role: 'DRIVER' });
    s.wallets.set(staged, { user_id: staged, balance: 500, currency: 'INR' });
    s.audit.push({ entity_name: 'APP_USER', entity_id: String(staged), action: 'CREATE' });
    s.seq.user = 17;
    // Use the REAL site config (MIRROR_SEQ_TABLES.app_user) so the wallet/audit
    // re-key hooks are exercised exactly as production runs them.
    const next = await realignMirrorSeq(s, fakePool, { ...MIRROR_SEQ_TABLES.app_user, table: 'app_user' }, staged);
    assert.equal(next, 4544, 'staged row re-keyed to the first post-clamp id');
    assert.equal(s.seq.user, 4544, 'counter clamped UP to Oracle MAX then incremented');
    assert.ok(!s.users.has(staged) && s.users.has(4544), 'users map re-keyed');
    assert.ok(!s.wallets.has(staged) && s.wallets.has(4544), 'wallet followed the user');
    assert.ok(s.wallets.get(4544).user_id === 4544, 'wallet.user_id rewritten');
    assert.ok(
      s.audit.some((a) => a.entity_name === 'APP_USER' && a.entity_id === '4544'),
      'audit trail re-pointed'
    );
    // Counter must never move DOWN: a second realign against an older MAX is a no-op.
    const again = await realignMirrorSeq(s, fakePool, { ...MIRROR_SEQ_TABLES.app_user, table: 'app_user' }, null);
    assert.equal(again, null, 'no conflict → no re-key');
    assert.equal(s.seq.user, 4544, 'counter never regresses');
    // Cleanup so later suites don't inherit the synthetic rows.
    s.users.delete(4544);
    s.wallets.delete(4544);
  });

  await t('control-plane HTTP contract: triage + profile diagnostics are typed, scoped, 404-clean', async () => {
    // The control suite (test/control.js) pins the LOOP against the store directly;
    // these routes — dead-letter triage and the profile diagnostics (clear-profile,
    // composite-schedule) — had no HTTP-level test at all. Every branch here is an
    // error path a console can hit, so "typed, never a 500" is the claim under test.
    const adm = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@volthub.in', password: ADMIN_PASSWORD }),
    });
    assert.ok(adm.j.accessToken);
    const AH = { Authorization: `Bearer ${adm.j.accessToken}` };

    // RBAC first: the control surface is staff-only, reads included.
    assert.equal((await api('/control/decisions', { headers: H() })).status, 403);
    assert.equal((await api('/ops/dead-letters', { headers: H() })).status, 403);

    // History reads answer with arrays (empty is fine, `undefined` is not).
    const dec = await api('/control/decisions', { headers: AH });
    assert.equal(dec.status, 200);
    assert.ok(Array.isArray(dec.j.decisions));
    const certs = await api('/control/certificates', { headers: AH });
    assert.equal(certs.status, 200);
    assert.ok(Array.isArray(certs.j.certificates));
    // Unknown ids are 404 in the standard envelope, never a 500.
    assert.equal((await api('/control/decisions/999999', { headers: AH })).status, 404);
    assert.equal((await api('/control/certificates/999999', { headers: AH })).status, 404);

    // Dead-letter triage: create one the way the pipeline does, then walk the actions.
    const letter = store.deadLetter({
      eventRef: `http-contract-${Date.now()}`,
      kind: 'PROFILE_PUSH',
      reasonCode: 'ENVELOPE_REJECTED',
      detail: 'route contract test',
    });
    const listed = await api('/ops/dead-letters', { headers: AH });
    assert.ok(
      listed.j.letters.some((l) => l.letter_id === letter.letter_id),
      'an OPEN letter must be listed'
    );
    const badAction = await api(`/ops/dead-letters/${letter.letter_id}/resolve`, {
      method: 'POST',
      headers: AH,
      body: JSON.stringify({ action: 'NOPE' }),
    });
    assert.equal(badAction.status, 422);
    assert.equal(badAction.j.error.code, 'GRID_ASSET_INVALID');
    assert.equal(
      (
        await api('/ops/dead-letters/999999/resolve', {
          method: 'POST',
          headers: AH,
          body: JSON.stringify({ action: 'DISMISSED' }),
        })
      ).status,
      404,
      'resolving an unknown letter is 404, not a silent success'
    );
    // Lowercase is accepted deliberately (the route uppercases) — pin it so a future
    // "tighten validation" change cannot turn a working console call into a 422.
    const resolved = await api(`/ops/dead-letters/${letter.letter_id}/resolve`, {
      method: 'POST',
      headers: AH,
      body: JSON.stringify({ action: 'replayed' }),
    });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.j.letter.status, 'REPLAYED');

    // Profile diagnostics: unknown CP is 404 (an id problem), disconnected CP is the
    // typed 409 CP_OFFLINE (a transport problem) — conflating them hides real outages.
    assert.equal(
      (await api('/control/cp/999999/clear-profile', { method: 'POST', headers: AH, body: JSON.stringify({}) })).status,
      404
    );
    assert.equal((await api('/control/cp/999999/composite-schedule', { headers: AH })).status, 404);
    const cpId = [...store.cps.keys()][0];
    const clear = await api(`/control/cp/${cpId}/clear-profile`, {
      method: 'POST',
      headers: AH,
      body: JSON.stringify({}),
    });
    assert.equal(clear.status, 409);
    assert.equal(clear.j.error.code, 'CP_OFFLINE');
    const gcs = await api(`/control/cp/${cpId}/composite-schedule`, { headers: AH });
    assert.equal(gcs.status, 409);
    assert.equal(gcs.j.error.code, 'CP_OFFLINE');
  });

  await t('review 2026-10-24: control-plane operator scope (BUG-059) + input hardening (B-16..19)', async () => {
    const adm = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@volthub.in', password: ADMIN_PASSWORD }),
    });
    const AH = { Authorization: `Bearer ${adm.j.accessToken}` };
    const stations = await api('/admin/stations', { headers: AH });
    const stId = Math.max(...stations.j.stations.map((s) => s.station_id));
    const op = await api('/admin/users', {
      method: 'POST',
      headers: AH,
      body: JSON.stringify({
        email: `ctlscope.${Date.now()}@volthub.in`,
        role: 'OPERATOR',
        stationId: stId,
        full_name: 'Control Scope Op',
      }),
    });
    assert.equal(op.status, 201);
    const opLogin = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: op.j.user.email, password: op.j.temporary_password }),
    });
    const OH = { Authorization: `Bearer ${opLogin.j.accessToken}` };
    const other = stations.j.stations.find((s) => s.station_id !== stId);

    // BUG-059: the control plane had no operator scope checks — an operator could plan
    // (and in ENFORCED mode actuate) another station's chargers. Foreign = 403,
    // assigned = readable.
    if (other) {
      const plan = await api(`/control/plan/${other.station_id}`, {
        method: 'POST',
        headers: OH,
        body: JSON.stringify({}),
      });
      assert.equal(plan.status, 403, 'planning a foreign station must be OUT_OF_SCOPE');
      assert.equal(plan.j.error.code, 'OUT_OF_SCOPE');
      assert.equal((await api(`/control/decisions?siteId=${other.station_id}`, { headers: OH })).status, 403);
      assert.equal((await api(`/control/enforcement?siteId=${other.station_id}`, { headers: OH })).status, 403);
      const foreignCp = [...store.cps.values()].find((c) => c.station_id === other.station_id);
      if (foreignCp)
        assert.equal(
          (await api(`/control/cp/${foreignCp.cp_id}/composite-schedule`, { headers: OH })).status,
          403,
          'foreign CP diagnostics must be OUT_OF_SCOPE before any gateway call'
        );
    }
    assert.equal((await api(`/control/decisions?siteId=${stId}`, { headers: OH })).status, 200);

    // B-16: ADMIN is not station-scoped — remote-start fails on gateway grounds
    // (CP_OFFLINE here), never 403 OUT_OF_SCOPE.
    const anyCp = [...store.cps.values()][0];
    const rs = await api('/sessions/remote-start', {
      method: 'POST',
      headers: AH,
      body: JSON.stringify({ cpId: anyCp.cp_id, connectorNo: 1, idTag: 'TAG-1' }),
    });
    assert.notEqual(rs.status, 403, 'ADMIN must not be scope-blocked on remote-start');
    assert.equal(rs.j.error?.code, 'CP_OFFLINE');

    // B-17: ?page=abc coerces to 1 instead of NaN-emptying the list.
    const pg = await api('/stations?page=abc');
    assert.equal(pg.status, 200);
    assert.equal(pg.j.page, 1);

    // B-18: malformed/unknown planId is a 422 at the door, not a NaN tariff at bill time.
    const badPlan = await api('/sessions/start', {
      method: 'POST',
      headers: H(),
      body: JSON.stringify({ planId: 'x', cpId: anyCp.cp_id, connectorNo: 1 }),
    });
    assert.equal(badPlan.status, 422);
    assert.equal(badPlan.j.error.code, 'INVALID_PLAN');
    assert.equal(
      (
        await api('/sessions/start', {
          method: 'POST',
          headers: H(),
          body: JSON.stringify({ planId: 999999, cpId: anyCp.cp_id, connectorNo: 1 }),
        })
      ).status,
      422,
      'unknown plan must 422 before the session exists'
    );
    // AUD-09: a superseded tariff version is not billable even when its id exists.
    const oldPlan = [...store.plans.values()].find((p) => p.active_to);
    assert.ok(oldPlan, 'seed must keep a superseded plan for this probe');
    const historical = await api('/sessions/start', {
      method: 'POST',
      headers: H(),
      body: JSON.stringify({ planId: oldPlan.plan_id, cpId: anyCp.cp_id, connectorNo: 1 }),
    });
    assert.equal(historical.status, 422, `superseded plan must 422, got ${historical.status}`);
    assert.equal(historical.j.error.code, 'INACTIVE_PLAN');

    // B-19: refresh for a removed user is a 401, never a 500 TypeError.
    const gone = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: `gone.${Date.now()}@example.in`, password: 'Driver@123', full_name: 'Gone Soon' }),
    });
    assert.equal(gone.status, 201);
    store.users.delete(gone.j.user.user_id);
    const rr = await api('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: gone.j.refreshToken }),
    });
    assert.equal(rr.status, 401, `removed user's refresh must 401, got ${rr.status}`);
    assert.equal(rr.j.error.code, 'BAD_REFRESH');

    // B-46: the mutex's cleanup compared against the wrong promise, so every key ever
    // locked leaked into the Map forever. After these runs, every drain:* key must be
    // gone from the queue map.
    for (let i = 0; i < 50; i++) await store.mutex.run(`drain:${i % 7}`, async () => {});
    await new Promise((r) => setImmediate(r));
    const leaked = [...store.mutex.q.keys()].filter((k) => k.startsWith('drain:'));
    assert.equal(leaked.length, 0, `mutex keys must drain after release, leaked: ${leaked.join(',')}`);
  });

  await t('observability: /metrics exposes a well-formed, live Prometheus exposition', async () => {
    // observability.js is the one surface Grafana scrapes and the README advertises as
    // a real metrics endpoint, yet nothing asserted it. A scraper that silently gets
    // malformed text (or a frozen counter) is worse than no dashboard: it looks healthy.
    const first = await fetch(`${B}/metrics`);
    assert.equal(first.status, 200);
    // Express can order its appended charset BEFORE the version parameter in
    // oracle mode ('text/plain; charset=utf-8; version=0.0.4'), so match the
    // version parameter wherever it lands rather than pinning the header shape.
    assert.match(first.headers.get('content-type') || '', /^text\/plain;.*version=0\.0\.4/);
    const body = await first.text();
    // Every metric must carry both HELP and TYPE, and a numeric sample line.
    for (const name of [
      'volthub_requests_total',
      'volthub_errors_total',
      'volthub_latency_p95_ms',
      'volthub_outbox_depth',
      // Queue age and poison depth: the two signals that turn "the relay is slow" into
      // an alert, and the reason the worker's old `lag_probe=ok` line was worthless.
      'volthub_outbox_oldest_age_seconds',
      'volthub_dead_letter_depth',
      'volthub_relay_last_poll_seconds',
      'volthub_ocpp_online',
      'volthub_sessions_total',
      'volthub_oracle_connected',
    ]) {
      assert.match(body, new RegExp(`# HELP ${name} `), `${name} needs a HELP line`);
      assert.match(body, new RegExp(`# TYPE ${name} (counter|gauge)`), `${name} needs a TYPE line`);
      // -1 is a real sample: it means no relay has polled this process since boot.
      assert.match(body, new RegExp(`^${name} -?\\d+$`, 'm'), `${name} needs a numeric sample`);
    }
    // Gauges must reflect the live store, not a static template.
    const sample = (n) => Number((body.match(new RegExp(`^${n} (-?\\d+)$`, 'm')) || [])[1]);
    assert.equal(sample('volthub_outbox_depth'), store.outbox.filter((e) => !e.processed_at).length);
    assert.equal(
      sample('volthub_dead_letter_depth'),
      [...store.deadLetters.values()].filter((d) => d.status === 'OPEN').length
    );
    assert.ok(sample('volthub_relay_last_poll_seconds') >= 0, 'QUEUE-03 polled the queue, so the heartbeat is set');
    assert.equal(sample('volthub_sessions_total'), store.sessions.size);
    assert.equal(
      sample('volthub_ocpp_online'),
      [...store.cps.values()].filter((c) => c.status === 'ONLINE').length,
      'ocpp_online must count connected charge points'
    );
    assert.equal(sample('volthub_oracle_connected'), store._pool ? 1 : 0);
    // The counter advances between scrapes (res.on('finish') → observe()).
    const before = sample('volthub_requests_total');
    assert.ok(before > 0, 'traffic from this suite must be counted');
    const second = await (await fetch(`${B}/metrics`)).text();
    assert.ok(
      Number((second.match(/^volthub_requests_total (\d+)$/m) || [])[1]) > before,
      'the request counter must advance between scrapes'
    );
  });

  await t('observability: /health + /health/deep report the real engine verdict, not a claim', async () => {
    const live = await api('/health');
    assert.equal(live.status, 200);
    assert.equal(live.j.status, 'ok');
    assert.equal(live.j.mode, store._mode || 'local');
    assert.equal(live.j.outbox_lag, store.outbox.filter((e) => !e.processed_at).length);
    // Monitoring distinguishes "restarted just now" from "degraded for an hour" only
    // if this timestamp is real and not in the future.
    const started = Date.parse(live.j.process_started_at);
    assert.ok(Number.isFinite(started), 'process_started_at must parse');
    assert.ok(started <= Date.now(), 'process_started_at cannot be in the future');

    const deep = await api('/health/deep');
    assert.equal(deep.status, 200, 'a local profile is not degraded');
    assert.equal(deep.j.checks.oracle, store._pool ? 'connected' : 'local-store');
    assert.equal(
      deep.j.checks.timescale,
      process.env.TS_HOST ? 'configured (see worker relay-timescale)' : 'local-rollup'
    );
    assert.equal(typeof deep.j.checks.outbox_lag, 'number');
  });

  await t('BUG-044: listen defers to the store-upgrade promise but still binds + fires the callback', async () => {
    // Before BUG-044 the Oracle upgrade ran while the socket was ALREADY accepting
    // (ghost local-only rows in the hydration window; STORE=oracle tests raced the
    // adapter attach). The listen wrapper must: return the server (chainable), fire
    // the bind callback, and — on the no-Oracle path — bind without hanging. This
    // pins the wrapper contract; the durable ordering itself is exercised by the
    // STORE=oracle suite against a live Oracle. We re-bind after a full close:
    // close() alone waits on the suite's keep-alive sockets, so drop them first.
    server.closeAllConnections && server.closeAllConnections();
    await new Promise((r) => server.close(r));
    const ret = await new Promise((resolve, reject) => {
      const t0 = setTimeout(() => reject(new Error('listen never fired the bind callback')), 8000);
      const s = server.listen(4108, () => {
        clearTimeout(t0);
        resolve(s);
      });
    });
    assert.equal(ret, server, 'listen must return the server object (chainable)');
    await new Promise((r) => server.close(r));
  });

  console.log(`\nAPI tests: ${pass} passed`);
  server.close();
  process.exit(0);
}
main().catch((e) => {
  console.error('FAIL', e);
  process.exit(1);
});
