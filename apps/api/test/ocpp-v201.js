'use strict';
const assert = require('node:assert/strict');
const WebSocket = require('ws');

async function main() {
  process.env.RATE_LIMIT_OFF = '1';
  process.env.PORT = '4123';
  const { server, store } = require('../src/server');
  await new Promise((r) => server.listen(4123, r));
  const cp = [...store.cps.values()][0];
  assert.ok(cp, 'seeded CP required');
  const cpId = cp.cp_id;
  const identity = cp.ocpp_identity;
  const secret = cp.auth_secret || `dev-${identity}`;
  cp.auth_secret = secret;

  // STORE=oracle hydrates connector state left behind by earlier suites in the same
  // database (run.js books a reservation on a connector), so connector 1 may be
  // RESERVED here and TransactionEvent Started would fail RESERVATION_MISMATCH.
  // Prefer an AVAILABLE connector; if none is free, release the BOOKED window on
  // connector 1 so the test starts from the AVAILABLE state the local profile seeds.
  let connNo = [...store.connectors.values()]
    .filter((c) => Number(c.cp_id) === Number(cpId) && c.status === 'AVAILABLE')
    .map((c) => c.connector_no)
    .sort((a, b) => a - b)[0];
  if (!connNo) {
    for (const r of [...store.reservations.values()]) {
      if (String(r.connector_ref) === `${cpId}:1` && r.status === 'BOOKED') {
        await store.cancelReservation(r.reservation_id, null, 'ADMIN', null);
      }
    }
    connNo = 1;
  }

  const ts = new Date().toISOString();
  const base = 'ws://localhost:4123/ocpp2/' + encodeURIComponent(identity);
  const authHeader = 'Basic ' + Buffer.from(`${identity}:${secret}`).toString('base64');

  // 1. Reject bad auth
  await new Promise((resolve, reject) => {
    const bad = new WebSocket(base, ['ocpp2.0.1'], { headers: { Authorization: 'Basic invalid' } });
    bad.on('close', (code) => {
      assert.ok([1008, 4401, 4404].includes(code), `unexpected close code ${code}`);
      resolve();
    });
    bad.on('error', () => {});
    setTimeout(() => reject(new Error('bad auth socket did not close')), 2000);
  });
  console.log('  ok 1 - rejects invalid Basic auth');

  // 2. Valid connect + BootNotification
  const ws = new WebSocket(base, ['ocpp2.0.1'], { headers: { Authorization: authHeader } });
  const inbox = [];
  const waiters = [];
  ws.on('message', (raw) => {
    const msg = JSON.parse(String(raw));
    const idx = waiters.findIndex((w) => w.pred(msg));
    if (idx >= 0) waiters.splice(idx, 1)[0].resolve(msg);
    else inbox.push(msg);
  });
  const nextMsg = (pred = () => true, timeout = 2000) => {
    const idx = inbox.findIndex(pred);
    if (idx >= 0) return Promise.resolve(inbox.splice(idx, 1)[0]);
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('timeout waiting for OCPP message')), timeout);
      waiters.push({
        pred,
        resolve: (m) => {
          clearTimeout(t);
          resolve(m);
        },
      });
    });
  };
  await new Promise((r, j) => {
    ws.on('open', r);
    ws.on('error', j);
  });

  ws.send(
    JSON.stringify([
      2,
      'b1',
      'BootNotification',
      {
        chargingStation: { model: 'VoltHub-Test', vendor: 'VoltHub', firmwareVersion: '2.0.1' },
        reason: 'PowerUp',
      },
    ])
  );
  const bootRes = await nextMsg((m) => m[1] === 'b1');
  assert.equal(bootRes[0], 3);
  assert.equal(bootRes[2].status, 'Accepted');
  console.log('  ok 2 - BootNotification Accepted');

  // 3. TransactionEvent Started
  const beforeSessions = store.sessions.size;
  ws.send(
    JSON.stringify([
      2,
      't1',
      'TransactionEvent',
      {
        eventType: 'Started',
        timestamp: ts,
        transactionId: 'tx-201-1',
        seqNo: 1,
        chargingState: 'Charging',
        idToken: { id: 'TAG-201', type: 'Central' },
        evse: { id: connNo, connectorId: connNo },
      },
    ])
  );
  const txStartRes = await nextMsg((m) => m[1] === 't1');
  assert.equal(txStartRes[0], 3, JSON.stringify(txStartRes));
  assert.equal(txStartRes[2].idTokenInfo.status, 'Accepted');
  assert.ok(txStartRes[2].transactionId, 'returns session id as transactionId');
  const sessionId = Number(txStartRes[2].transactionId);
  assert.ok(store.sessions.size >= beforeSessions);
  console.log('  ok 3 - TransactionEvent Started creates/opens session');

  // 4. Idempotent replay of same seqNo returns Accepted without new session
  ws.send(
    JSON.stringify([
      2,
      't1-dup',
      'TransactionEvent',
      {
        eventType: 'Started',
        timestamp: ts,
        transactionId: 'tx-201-1',
        seqNo: 1,
        chargingState: 'Charging',
        idToken: { id: 'TAG-201', type: 'Central' },
        evse: { id: connNo, connectorId: connNo },
      },
    ])
  );
  const dupRes = await nextMsg((m) => m[1] === 't1-dup');
  assert.equal(dupRes[2].transactionId, undefined, 'idempotent replay does not mint new tx');
  console.log('  ok 4 - TransactionEvent Started idempotent on duplicate seqNo');

  // 5. TransactionEvent Updated records meter tick
  const beforeReadings = store.readingsFor(sessionId).length;
  ws.send(
    JSON.stringify([
      2,
      't2',
      'TransactionEvent',
      {
        eventType: 'Updated',
        timestamp: ts,
        transactionId: 'tx-201-1',
        seqNo: 2,
        idToken: { id: 'TAG-201', type: 'Central' },
        evse: { id: connNo, connectorId: connNo },
        meterValue: [
          {
            timestamp: ts,
            sampledValue: [
              { value: 12500, measurand: 'Energy.Active.Import.Register' },
              { value: 7000, measurand: 'Power.Active.Import' },
            ],
          },
        ],
      },
    ])
  );
  const updRes = await nextMsg((m) => m[1] === 't2');
  assert.equal(updRes[0], 3, JSON.stringify(updRes));
  assert.ok(store.readingsFor(sessionId).length > beforeReadings, 'meter tick recorded');
  console.log('  ok 5 - TransactionEvent Updated records MeterValues');

  // 6. TransactionEvent Ended stops session
  ws.send(
    JSON.stringify([
      2,
      't3',
      'TransactionEvent',
      {
        eventType: 'Ended',
        timestamp: ts,
        transactionId: 'tx-201-1',
        seqNo: 3,
        stopReason: 'Local',
        idToken: { id: 'TAG-201', type: 'Central' },
        evse: { id: connNo, connectorId: connNo },
        meterValue: [
          {
            timestamp: ts,
            sampledValue: [{ value: 13500, measurand: 'Energy.Active.Import.Register' }],
          },
        ],
      },
    ])
  );
  const endRes = await nextMsg((m) => m[1] === 't3');
  assert.equal(endRes[0], 3, JSON.stringify(endRes));
  const sessAfter = store.sessions.get(sessionId);
  assert.ok(['COMPLETED', 'CANCELLED'].includes(sessAfter.state), `session state was ${sessAfter.state}`);
  console.log('  ok 6 - TransactionEvent Ended closes session');

  // 7. CSMS -> CP SetChargingProfile correlation
  const sendPromise = global.__ocppV201Registry.sendCommand(cpId, 'SetChargingProfile', {
    evseId: connNo,
    chargingProfile: {
      id: '1',
      stackLevel: 1,
      chargingProfilePurpose: 'TxDefaultProfile',
      chargingProfileKind: 'Absolute',
      chargingSchedule: [{ id: 1, chargingRateUnit: 'W', chargingSchedulePeriod: [{ startPeriod: 0, limit: 22000 }] }],
    },
  });
  const cmd = await nextMsg((m) => m[0] === 2 && m[2] === 'SetChargingProfile');
  ws.send(JSON.stringify([3, cmd[1], { status: 'Accepted' }]));
  const cmdRes = await sendPromise;
  assert.equal(cmdRes.status, 'Accepted');
  console.log('  ok 7 - CSMS->CP SetChargingProfile completes on CALLRESULT');

  // 8. Unsupported PKI command -> NotImplemented CALLERROR
  ws.send(
    JSON.stringify([
      2,
      'pki1',
      'InstallCertificate',
      { certificateType: 'CentralSystemRootCertificate', certificate: 'MIIB' },
    ])
  );
  const pkiRes = await nextMsg((m) => m[1] === 'pki1');
  assert.equal(pkiRes[0], 4);
  assert.equal(pkiRes[2], 'NotImplemented');
  console.log('  ok 8 - PKI InstallCertificate returns honest NotImplemented');

  // 9. Unknown action -> NotImplemented CALLERROR
  ws.send(JSON.stringify([2, 'u1', 'UnknownCustomAction', {}]));
  const unkRes = await nextMsg((m) => m[1] === 'u1');
  assert.equal(unkRes[0], 4);
  assert.equal(unkRes[2], 'NotImplemented');
  console.log('  ok 9 - unknown action returns NotImplemented');

  // 10. SecurityEventNotification persisted to audit log
  const auditBefore = store.audit.length;
  ws.send(
    JSON.stringify([
      2,
      'sec1',
      'SecurityEventNotification',
      {
        type: 'SettingSystemTime',
        timestamp: ts,
        techInfo: 'NTP sync',
      },
    ])
  );
  const secRes = await nextMsg((m) => m[1] === 'sec1');
  assert.equal(secRes[0], 3);
  const secRows = store.audit.slice(auditBefore);
  assert.ok(
    secRows.some(
      (r) =>
        r.entity_name === 'CHARGE_POINT' &&
        r.action === 'OCPP201_SECURITY_EVENT' &&
        r.entity_id === String(cpId) &&
        r.new_value?.type === 'SettingSystemTime'
    ),
    'SecurityEventNotification must persist an OCPP201_SECURITY_EVENT audit row'
  );
  console.log('  ok 10 - SecurityEventNotification acknowledged and audit row recorded');

  ws.close();
  await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => server.close(r));
  // STORE=oracle: close the oracledb pool too, otherwise the open pool keeps the
  // event loop alive after the suite finishes (same fix as race.js).
  try {
    await store._oracle?.pool?.close(0);
  } catch {
    /* local mode: no pool */
  }
  console.log('\nOCPP 2.0.1 tests: 10 passed');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
