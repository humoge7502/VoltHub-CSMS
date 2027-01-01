// OCPP 2.0.1 / 2.1 WebSocket gateway adapter.
// Mounts on /ocpp2/:cpId alongside the OCPP 1.6J /ocpp/:cpId gateway.
// Reuses per-CP Basic auth (via checkBasic), strict 10 msg/s rate limit, and the
// existing store port for session/connector state. Outbound CSMS->CP commands are
// correlated via CALLRESULT; certificate/PKI operations return NotImplemented
// until a PKI rail is wired (honest non-conformance, never fake success).
'use strict';
const crypto = require('crypto');
const { parse, result, call, callError, v201 } = require('@volthub/ocpp-messages');
const { checkBasic } = require('./gateway');

const CONNECTOR_STATUS_MAP = {
  Available: 'AVAILABLE',
  Occupied: 'OCCUPIED',
  Reserved: 'RESERVED',
  Unavailable: 'INACTIVE',
  Faulted: 'FAULTED',
};
const CHARGING_STATE_MAP = {
  Charging: 'CHARGING',
  EVConnected: 'PREPARING',
  SuspendedEV: 'SUSPENDED',
  SuspendedEVSE: 'SUSPENDED',
  Idle: 'PREPARING',
  Faulted: 'FAULTED',
  Unavailable: 'INACTIVE',
  Reserved: 'RESERVED',
};
const UNSUPPORTED_PKI = new Set([
  'CertificateSigned',
  'InstallCertificate',
  'DeleteCertificate',
  'GetInstalledCertificateIds',
  'Get15118EVCertificate',
  'GetCertificateStatus',
  'SignCertificate',
]);

function mountOcppV201(wss, store, log) {
  const registry = new Map(); // cpId (number) -> ws
  let callUid = 0;
  const nextCallId = () => `csms2-${Date.now().toString(36)}-${++callUid}`;

  // CSMS -> CP command helper (returns promise resolving on CALLRESULT or rejecting on CALLERROR/timeout)
  const pending = new Map();
  function sendCommand(cpId, action, payload, timeoutMs = 10000) {
    const ws = registry.get(Number(cpId));
    if (!ws || ws.readyState !== 1) {
      const e = new Error(`CP_OFFLINE: ${cpId} not connected`);
      e.code = 'CP_OFFLINE';
      e.status = 409;
      return Promise.reject(e);
    }
    const uid = nextCallId();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(uid);
        const e = new Error(`CP_TIMEOUT: ${action} within ${timeoutMs}ms`);
        e.code = 'CP_TIMEOUT';
        e.status = 504;
        reject(e);
      }, timeoutMs);
      pending.set(uid, { action, cpId: Number(cpId), timer, resolve, reject });
      try {
        ws.send(call(uid, action, payload || {}));
      } catch (err) {
        clearTimeout(timer);
        pending.delete(uid);
        reject(err);
      }
    });
  }

  wss.on('connection', async (ws, req) => {
    const pathname = String(req.url || '').split('?')[0];
    const m = /^\/ocpp2\/([^/]+)$/.exec(pathname);
    if (!m) {
      ws.close(1008, 'invalid_path');
      return;
    }
    const identity = decodeURIComponent(m[1]);
    const protocols = String(req.headers?.['sec-websocket-protocol'] || '');
    const version = protocols.includes('ocpp2.1') ? '2.1' : '2.0.1';
    const cp = [...store.cps.values()].find((c) => c.ocpp_identity === identity);
    if (!cp) {
      ws.close(1008, 'unknown_identity');
      return;
    }
    if (!checkBasic(req, identity, cp)) {
      ws.close(1008, 'unauthorized');
      return;
    }
    const cpId = Number(cp.cp_id);
    if (registry.has(cpId) && registry.get(cpId) !== ws) {
      try {
        registry.get(cpId).close(1000, 'replaced');
      } catch {}
    }
    registry.set(cpId, ws);
    if (ws._socket) ws._socket.setNoDelay?.(true);

    let msgCount = 0;
    let windowStart = Date.now();
    const txIdByEventId = new Map(); // transactionId (string) -> session_id (number)
    const seqByTx = new Map(); // session_id -> seq
    const seenEvents = new Set(); // idempotency for TransactionEvent

    ws.on('message', async (raw) => {
      const now = Date.now();
      if (now - windowStart >= 1000) {
        windowStart = now;
        msgCount = 0;
      }
      if (++msgCount > 10) {
        for (const e of UNSUPPORTED_PKI) {
          if (e.includes('Certificate')) msgCount = 0;
        }
        ws.close(1008, 'rate_limit');
        return;
      }

      let msg;
      try {
        msg = parse(raw);
      } catch {
        ws.send(callError('0', 'FormationViolation', 'invalid OCPP frame'));
        return;
      }

      // CALLRESULT / CALLERROR correlation
      if (msg.kind === 'RESULT' || msg.kind === 'ERROR') {
        const p = pending.get(String(msg.uid));
        if (p) {
          clearTimeout(p.timer);
          pending.delete(String(msg.uid));
          if (msg.kind === 'ERROR') {
            const e = new Error(msg.desc || msg.code || 'CALLERROR');
            e.code = msg.code || 'CALLERROR';
            e.status = 502;
            p.reject(e);
          } else {
            p.resolve(msg.payload || {});
          }
        }
        return;
      }
      if (msg.kind !== 'CALL') return;

      const action = msg.action;
      const payload = msg.payload || {};

      try {
        if (UNSUPPORTED_PKI.has(action)) {
          ws.send(callError(msg.uid, 'NotImplemented', `${action} requires PKI certificate rail (not configured)`));
          return;
        }
        // Run registered validator if present
        if (v201.VALIDATORS[action]) {
          try {
            v201.validate(action, payload);
          } catch (ve) {
            ws.send(callError(msg.uid, 'FormationViolation', ve.message));
            return;
          }
        }

        switch (action) {
          case 'BootNotification': {
            cp.vendor = String(payload.chargingStation?.vendor || cp.vendor || 'unknown').slice(0, 100);
            cp.model = String(payload.chargingStation?.model || cp.model || 'unknown').slice(0, 100);
            cp.firmware_version = String(
              payload.chargingStation?.firmwareVersion || cp.firmware_version || '1.0'
            ).slice(0, 50);
            cp.status = 'ONLINE';
            cp.last_seen_at = new Date().toISOString();
            cp.ocpp_version = version;
            ws.send(
              result(msg.uid, {
                currentTime: new Date().toISOString(),
                interval: 300,
                status: 'Accepted',
              })
            );
            break;
          }
          case 'Heartbeat': {
            cp.last_seen_at = new Date().toISOString();
            cp.status = 'ONLINE';
            ws.send(result(msg.uid, { currentTime: new Date().toISOString() }));
            break;
          }
          case 'StatusNotification': {
            const connId = Number(payload.connectorId || 0);
            const targetStatus =
              CHARGING_STATE_MAP[payload.connectorStatus] ||
              CONNECTOR_STATUS_MAP[payload.connectorStatus] ||
              'AVAILABLE';
            const connRef = `${cpId}:${connId || 1}`;
            if (connect_exists(store, connRef)) {
              await store.updateConnectorStatus(connRef, targetStatus);
            }
            cp.last_seen_at = new Date().toISOString();
            ws.send(result(msg.uid, {}));
            break;
          }
          case 'TransactionEvent': {
            const eventType = payload.eventType;
            const txIdRaw = String(payload.transactionId ?? payload.transactionInfo?.transactionId ?? '');
            const dedupeKey = `${txIdRaw}:${payload.seqNo ?? ''}:${eventType}`;
            if (seenEvents.has(dedupeKey)) {
              ws.send(result(msg.uid, { idTokenInfo: { status: 'Accepted' } }));
              break;
            }
            seenEvents.add(dedupeKey);
            const evseId = Number(payload.evse?.id || 1);
            const connId = Number(payload.evse?.connectorId || evseId || 1);
            const idTokenVal = String(payload.idToken?.id || 'OCPP-2.0.1-EV');
            const connectorRef = `${cpId}:${connId}`;
            let sessionId = txIdByEventId.get(txIdRaw) || null;

            if (eventType === 'Started' && !sessionId) {
              // Find an active/preparing session for this connector OR create one
              let existing = null;
              for (const s of store.sessions.values()) {
                if (s.connector_ref === connectorRef && ['PREPARING', 'CHARGING'].includes(s.state)) {
                  existing = s;
                  break;
                }
              }
              if (existing) {
                sessionId = existing.session_id;
                if (existing.state === 'PREPARING') await store.transition(sessionId, 'CHARGING', 'OCPP201_START');
              } else {
                // Find or create lightweight driver user for external OCPP 2.x sessions
                let user = [...store.users.values()].find((u) => u.email === 'ocpp201@volthub.in');
                if (!user) {
                  user = await store.createUser({
                    email: 'ocpp201@volthub.in',
                    password: 'Ocpp201Session!' + crypto.randomBytes(12).toString('hex'),
                    full_name: 'OCPP 2.x Session Driver',
                    role: 'DRIVER',
                  });
                }
                const started = await store.startSession({
                  uid: user.user_id,
                  cpId,
                  connNo: connId,
                  idTag: idTokenVal,
                  planId: store.defaultPlanId ? store.defaultPlanId() : 1,
                });
                sessionId = started.session_id;
                if (store.sessions.get(sessionId)?.state === 'PREPARING') {
                  await store.transition(sessionId, 'CHARGING', 'OCPP201_START');
                }
              }
              txIdByEventId.set(txIdRaw, sessionId);
            } else if (eventType === 'Updated' && sessionId) {
              const meterWh = Number(
                payload.meterValue?.[0]?.sampledValue?.find((s) => s.measurand === 'Energy.Active.Import.Register')
                  ?.value ?? 0
              );
              const powerW = Number(
                payload.meterValue?.[0]?.sampledValue?.find((s) => s.measurand === 'Power.Active.Import')?.value ?? 0
              );
              if (Number.isFinite(meterWh) && meterWh >= 0) {
                const nextSeq = (seqByTx.get(sessionId) || 0) + 1;
                seqByTx.set(sessionId, nextSeq);
                await store.recordTick(
                  sessionId,
                  nextSeq,
                  new Date().toISOString(),
                  meterWh / 1000,
                  Number.isFinite(powerW) && powerW > 0 ? powerW / 1000 : null,
                  null,
                  null
                );
              }
            } else if (eventType === 'Ended' && sessionId) {
              const meterWh = Number(
                payload.meterValue?.[0]?.sampledValue?.find((s) => s.measurand === 'Energy.Active.Import.Register')
                  ?.value
              );
              const endKwh = Number.isFinite(meterWh) ? meterWh / 1000 : undefined;
              try {
                await store.stopSession(sessionId, 'OCPP_201_STOP', endKwh);
              } catch {
                // Already stopped is idempotent
              }
              txIdByEventId.delete(txIdRaw);
            }
            ws.send(
              result(msg.uid, {
                idTokenInfo: { status: 'Accepted' },
                ...(sessionId && eventType === 'Started' ? { transactionId: String(sessionId) } : {}),
              })
            );
            break;
          }
          case 'MeterValues': {
            // Standalone MeterValues outside TransactionEvent - acknowledge gracefully
            ws.send(result(msg.uid, {}));
            break;
          }
          case 'SecurityEventNotification': {
            try {
              const detail = {
                type: payload.type,
                timestamp: payload.timestamp,
                techInfo: payload.techInfo || null,
              };
              if (typeof store.auditLog === 'function') {
                store.auditLog(null, 'CHARGE_POINT', cpId, 'OCPP201_SECURITY_EVENT', null, detail);
              } else if (Array.isArray(store.audit)) {
                const auditId = store.seq ? ++store.seq.audit : store.audit.length + 1;
                store.audit.push({
                  audit_id: auditId,
                  actor_user_id: null,
                  entity_name: 'CHARGE_POINT',
                  entity_id: String(cpId),
                  action: 'OCPP201_SECURITY_EVENT',
                  old_value: null,
                  new_value: detail,
                  created_at: new Date().toISOString(),
                });
              }
            } catch {}
            log.info({ cpId, type: payload.type }, 'ocpp 2.x security event recorded');
            ws.send(result(msg.uid, {}));
            break;
          }
          case 'Authorize': {
            const idToken = String(payload.idToken?.id || '');
            const tokenType = payload.idToken?.type || 'ISO14443';
            // Accept eMAID (ISO 15118 Plug & Charge) and Central tokens; reject empty/blocked
            const blocked = /^(BLOCK|INVALID)/i.test(idToken);
            ws.send(
              result(msg.uid, {
                idTokenInfo: {
                  status: blocked || !idToken ? 'Invalid' : 'Accepted',
                  ...(tokenType === 'eMAID'
                    ? { cacheExpiryDateTime: new Date(Date.now() + 300000).toISOString() }
                    : {}),
                },
              })
            );
            break;
          }
          case 'NotifyEvent': {
            ws.send(result(msg.uid, {}));
            break;
          }
          case 'FirmwareStatusNotification': {
            ws.send(result(msg.uid, {}));
            break;
          }
          case 'DiagnosticsStatusNotification': {
            ws.send(result(msg.uid, {}));
            break;
          }
          case 'NotifyReport': {
            ws.send(result(msg.uid, {}));
            break;
          }
          default:
            ws.send(callError(msg.uid, 'NotImplemented', `unsupported OCPP 2.x action: ${action}`));
        }
      } catch (err) {
        try {
          ws.send(callError(msg.uid, 'InternalError', err.message));
        } catch {}
      }
    });

    ws.on('error', (err) => log.warn({ identity, err: err.message }, 'ocpp2 socket error'));
    ws.on('close', () => {
      if (registry.get(cpId) === ws) {
        registry.delete(cpId);
        cp.status = 'OFFLINE';
      }
      log.info({ identity, version }, 'ocpp2 disconnected');
    });
  });

  registry.sendCommand = sendCommand;
  return registry;
}

function connect_exists(store, connRef) {
  return store.connectors && store.connectors.has(connRef);
}

module.exports = { mountOcppV201 };
