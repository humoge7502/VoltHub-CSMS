// VoltHub REST API — /api/v1 (masterplan §18). Thin over store packages;
// Oracle error numbers mapped to HTTP: -20501->422, -20502/-20503->409,
// -20601->409, -20703/20704->409, -20705->402.
'use strict';
const express = require('express');
const crypto = require('crypto');

// Recorded once when this module is loaded (i.e. API boot). Exposed on /health.
const STARTED_AT = new Date().toISOString();

// SEC-012: minimal RFC 6265 cookie reader (parse-only; no cookie-parser dep —
// hand-rolled middlewares are a named trade-off in the README's stack table).
function readCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}
const { vEmail, vRegister, vReservation, vVehicle } = require('@volthub/shared');
const {
  signAccess,
  issueRefresh,
  authRequired,
  roles,
  scopeCheck,
  requireOwned,
  stationInScope,
  setRefreshCookie,
  clearRefreshCookie,
  REFRESH_COOKIE,
} = require('./middleware/auth');
const { checkLoginThrottle, makeLimiter, routerBarrier } = require('./middleware/security');
const { verifyPasswordAsync } = require('./db/store');
const { oraStatus } = require('./errors');
// Telemetry reads: Timescale when wired, in-process rollup otherwise (ADR-0002).
const ts = require('./db/timescale');

module.exports = function routes(store) {
  const r = express.Router();
  const safe = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  // Router-wide barrier (CodeQL hardening). Because this router is mounted first under
  // /api/v1 and Express runs a mounted router's middleware before route matching, this
  // is the WHOLE-API envelope: extended.js and control-routes.js paths are counted here
  // too (pinned by RL-3 in test/ratelimit.js). 120/min/user is the operator tier, so the
  // global per-role throttle in server.js stays the binding limit for drivers; see
  // middleware/security.js routerBarrier() for exactly what this does and does not cap.
  r.use(routerBarrier({ key: 'api', limit: 120 }));
  // SEC-063: signup is the one anonymous write that mints wallet value. Cap it per IP
  // (IPv6-normalized) so a script cannot farm the welcome credit.
  const registerLimiter = makeLimiter({ key: 'register', limit: 5 });

  // ---- auth ----
  r.post(
    '/auth/register',
    registerLimiter,
    safe(async (req, res) => {
      vRegister(req.body);
      // Await is REQUIRED: the durable engine's mirror wrapper is promise-shaped —
      // without it the durable register response published pub(promise) (latent P1).
      const u = await store.createUser({
        email: req.body.email,
        password: req.body.password,
        full_name: req.body.full_name,
        role: 'DRIVER',
      });
      // SEC-063: the welcome credit is a demo-economy affordance, not a production
      // entitlement. Default 500 in dev, 0 in production unless explicitly enabled.
      const welcome = Number(process.env.WELCOME_CREDIT ?? (process.env.NODE_ENV === 'production' ? 0 : 500));
      if (Number.isFinite(welcome) && welcome > 0) {
        // Awaited: the top-up is a write-through mirror too (BUG-042) — an unawaited
        // mirror raced the caller's very next request on the shared mirror connection.
        await store.topup(u.user_id, welcome);
        store.auditLog(u.user_id, 'WALLET', u.user_id, 'WELCOME_CREDIT', null, { amount: welcome });
      }
      store.auditLog(u.user_id, 'APP_USER', u.user_id, 'REGISTER', null, { email: u.email });
      const rt = issueRefresh(store, u, req.body.device);
      setRefreshCookie(res, rt); // SEC-012: register grants the same cookie as login
      res.status(201).json({
        user: pub(u),
        accessToken: signAccess(u, store),
        refreshToken: rt,
      });
    })
  );
  r.post(
    '/auth/login',
    safe(async (req, res) => {
      // B2G-010: login tier 10/min per IP with Retry-After.
      if (!checkLoginThrottle(req, res)) return;
      const loginEmail = String(req.body.email || '')
        .trim()
        .toLowerCase();
      const u = [...store.users.values()].find((x) => String(x.email).toLowerCase() === loginEmail);
      // SEC-011: verify against a fixed dummy hash when the email is unknown so the
      // Argon2id cost runs on BOTH paths — response timing must not reveal whether an
      // account exists (re-measured 26 ms vs 26 ms, 0 ms gap).
      // PERF-002: the ASYNC verify keeps the ~29 ms KDF off the event loop — a login
      // storm must not freeze OCPP frame handling (100-charger burst receipt).
      const { verifyPasswordAsync, DUMMY_PASSWORD_HASH } = require('./db/store');
      const pwOk = await verifyPasswordAsync(req.body.password || '', u ? u.password_hash : DUMMY_PASSWORD_HASH);
      if (!pwOk || !u) {
        store.auditLog(u?.user_id ?? null, 'APP_USER', u?.user_id ?? 0, 'LOGIN_FAIL', null, { email: req.body.email });
        return res.status(401).json({ error: { code: 'BAD_CREDENTIALS', message: 'invalid email/password' } });
      }
      if (u.status !== 'ACTIVE')
        return res.status(403).json({ error: { code: 'SUSPENDED', message: 'account suspended' } });
      store.auditLog(u.user_id, 'APP_USER', u.user_id, 'LOGIN_SUCCESS', null, { at: new Date().toISOString() });
      const rt = issueRefresh(store, u, req.body.device);
      // SEC-012: browser clients get the refresh token as an httpOnly cookie;
      // the JSON body field stays for non-browser clients (CLI, tests, SDKs).
      setRefreshCookie(res, rt);
      res.json({
        user: pub(u),
        accessToken: signAccess(u, store),
        refreshToken: rt,
      });
    })
  );
  r.post(
    '/auth/refresh',
    safe(async (req, res) => {
      const { consumeRefresh } = require('./middleware/auth');
      // SEC-012: accept the httpOnly cookie first, body field as fallback for
      // non-browser clients (CLI/tests). Same token, same rotation semantics.
      const raw = readCookie(req.headers.cookie, REFRESH_COOKIE) || req.body.refreshToken;
      const c = consumeRefresh(store, raw);
      if (!c.ok) {
        if (c.familyRevoked)
          store.auditLog(null, 'APP_USER', 0, 'REFRESH_REUSE', null, { at: new Date().toISOString() });
        return res.status(401).json({
          error: {
            code: 'BAD_REFRESH',
            message:
              c.reason === 'revoked-reuse' ? 'refresh reuse detected — family revoked' : 'refresh invalid/expired',
          },
        });
      }
      const t = c.token;
      t.revoked_at = new Date().toISOString(); // rotation
      const u = store.users.get(t.user_id);
      // BUG-055: a valid refresh token whose user was removed must 401, not 500 on
      // `u.user_id` below. The rotation above already burned the token either way.
      if (!u) return res.status(401).json({ error: { code: 'BAD_REFRESH', message: 'user no longer exists' } });
      // SEC-061: suspension must terminate the refresh chain, not merely the next login.
      if (u.status !== 'ACTIVE') {
        for (const sib of store.refresh.values()) {
          if (sib.family_id && sib.family_id === t.family_id)
            sib.revoked_at = sib.revoked_at || new Date().toISOString();
        }
        clearRefreshCookie(res);
        return res.status(403).json({ error: { code: 'SUSPENDED', message: 'account suspended' } });
      }
      const rt = issueRefresh(store, u, t.device_label, t.family_id);
      setRefreshCookie(res, rt);
      res.json({
        accessToken: signAccess(u, store),
        refreshToken: rt,
      });
    })
  );
  r.post(
    '/auth/logout',
    safe(async (req, res) => {
      // SEC-012: server-side revocation + cookie clear. Family-wide: a stolen
      // sibling cannot outlive an explicit logout on any device.
      const { consumeRefresh } = require('./middleware/auth');
      const raw = readCookie(req.headers.cookie, REFRESH_COOKIE) || req.body.refreshToken;
      if (raw) {
        const c = consumeRefresh(store, raw);
        if (c.ok) {
          const t = c.token;
          for (const sib of store.refresh.values())
            if (sib.family_id === t.family_id) sib.revoked_at = sib.revoked_at || new Date().toISOString();
          store.auditLog(t.user_id, 'APP_USER', t.user_id, 'LOGOUT', null, { at: new Date().toISOString() });
        }
        // BUG-035: an unknown/invalid refresh token in a logout call must not leak
        // that fact — logout always answers 200 {ok:true} (idempotent, uninformative).
      }
      clearRefreshCookie(res);
      res.json({ ok: true });
    })
  );
  r.get(
    '/me',
    authRequired,
    safe(async (req, res) => {
      const u = store.users.get(req.user.id);
      res.json({ user: pub(u), wallet: store.wallets.get(u.user_id) || null });
    })
  );
  // AUD-22 — DPDP §12–13 / GDPR Art. 15 & 17: self-service data export and erasure.
  r.get(
    '/me/export',
    authRequired,
    safe(async (req, res) => {
      // Machine-readable copy of the caller's own data (never anyone else's — the id
      // comes from the verified token, not from the request).
      res.setHeader('content-disposition', `attachment; filename="volthub-export-${req.user.id}.json"`);
      res.json(store.exportUser(req.user.id));
    })
  );
  r.delete(
    '/me',
    authRequired,
    safe(async (req, res) => {
      // Erasure requires re-authentication: a stolen short-lived token must not be
      // enough to destroy someone's account. Same 401 shape as login (no enumeration).
      // The password check counts against the login throttle: without it a stolen token
      // got ~120 Argon2id verifications/min (a guessing oracle + CPU burn).
      if (!checkLoginThrottle(req, res)) return;
      const u = store.users.get(req.user.id);
      if (!u) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'user' } });
      const pw = req.body && req.body.password;
      const ok = typeof pw === 'string' && (await verifyPasswordAsync(pw, u.password_hash));
      if (!ok)
        return res
          .status(401)
          .json({ error: { code: 'BAD_CREDENTIALS', message: 'password required to erase the account' } });
      const out = await store.deleteUser(u.user_id);
      clearRefreshCookie(res);
      res.json(out);
    })
  );
  r.post(
    '/me/wallet/topup',
    authRequired,
    safe(async (req, res) => {
      // SEC-043 (review 2026-10-24): ADR-0016's contract is "the signature is the
      // authorisation" — an always-on unsigned crediting route contradicted it. The
      // unsigned path is now opt-in: allowed for local/dev/test by default, and only
      // with WALLET_UNSIGNED_TOPUP=1 (or never with =0) in production deployments.
      const unsignedOk =
        process.env.WALLET_UNSIGNED_TOPUP === '1' ||
        (process.env.NODE_ENV !== 'production' && process.env.WALLET_UNSIGNED_TOPUP !== '0');
      if (!unsignedOk)
        return res.status(403).json({
          error: {
            code: 'SIGNED_RAIL_REQUIRED',
            message:
              'unsigned top-ups are disabled — credit via the signed wallet rail (ADR-0016), or set WALLET_UNSIGNED_TOPUP=1 for a demo',
          },
        });
      // BUG-032: the store caps per-transaction (<=10000) but `NaN`/non-numeric
      // bodies must fail as a client error, not 500. Guard before the store call.
      const amt = Number(req.body.amount);
      if (!Number.isFinite(amt) || amt <= 0)
        return res.status(422).json({ error: { code: 'INVALID_AMOUNT', message: 'amount must be a positive number' } });
      // Mirror write-through is promise-shaped under STORE=oracle — await it (BUG-042).
      res.json({ wallet: await store.topup(req.user.id, amt) });
    })
  );
  // vehicles
  r.get(
    '/me/vehicles',
    authRequired,
    safe(async (req, res) => {
      res.json({ vehicles: [...store.vehicles.values()].filter((v) => v.user_id === req.user.id) });
    })
  );
  r.post(
    '/me/vehicles',
    authRequired,
    safe(async (req, res) => {
      vVehicle(req.body);
      res.status(201).json({ vehicle: store.createVehicle(req.user.id, req.body) });
    })
  );

  // ---- stations / discovery ----
  r.get(
    '/stations',
    safe(async (req, res) => {
      const { q, std, minKw, lat, lng, radius, page = 1 } = req.query;
      let list = [...store.stations.values()].filter((s) => s.status === 'ACTIVE');
      if (q)
        list = list.filter((s) => (s.name + s.city + s.address_line).toLowerCase().includes(String(q).toLowerCase()));
      // PF-04: build read indexes once per request. The previous nested filters were
      // O(stations x cps + cps x connectors + connectors x standards) and crossed the
      // 300 ms NFR at 1k stations before pagination even ran.
      const cpsByStation = new Map();
      for (const c of store.cps.values()) {
        const arr = cpsByStation.get(Number(c.station_id));
        if (arr) arr.push(c);
        else cpsByStation.set(Number(c.station_id), [c]);
      }
      const connsByCp = new Map();
      for (const x of store.connectors.values()) {
        const key = Number(x.cp_id);
        const arr = connsByCp.get(key);
        if (arr) arr.push(x);
        else connsByCp.set(key, [x]);
      }
      const standardById = new Map(store.standards.map((t) => [t.standard_id, t]));
      let rows = list.map((s) => {
        const cps = cpsByStation.get(Number(s.station_id)) || [];
        const conns = cps.flatMap((c) =>
          (connsByCp.get(Number(c.cp_id)) || []).map((x) => ({
            ...x,
            ocpp_identity: c.ocpp_identity,
            connector_ref: `${x.cp_id}:${x.connector_no}`,
            standard_code: standardById.get(x.standard_id)?.code,
          }))
        );
        return {
          ...s,
          connectors: conns,
          available_count: conns.filter((c) => c.status === 'AVAILABLE').length,
          connector_count: conns.length,
        };
      });
      if (std)
        rows = rows
          .map((s) => ({ ...s, connectors: s.connectors.filter((c) => c.standard_code === std) }))
          .filter((s) => s.connectors.length);
      if (minKw)
        rows = rows
          .map((s) => ({ ...s, connectors: s.connectors.filter((c) => c.max_power_kw >= Number(minKw)) }))
          .filter((s) => s.connectors.length);
      if (lat && lng) {
        // haversine sort (km)
        const R = 6371,
          la = (Number(lat) * Math.PI) / 180,
          ln = (Number(lng) * Math.PI) / 180;
        rows.forEach((s) => {
          const dLa = (s.latitude * Math.PI) / 180 - la,
            dLn = (s.longitude * Math.PI) / 180 - ln;
          const a =
            Math.sin(dLa / 2) ** 2 + Math.cos(la) * Math.cos((s.latitude * Math.PI) / 180) * Math.sin(dLn / 2) ** 2;
          s.distance_km = +(2 * R * Math.asin(Math.sqrt(a))).toFixed(2);
        });
        if (radius) rows = rows.filter((s) => s.distance_km <= Number(radius));
        rows.sort((a, b) => a.distance_km - b.distance_km);
      }
      const per = 20,
        // BUG-056: Number('abc') is NaN and Math.max(1, NaN) is NaN — slice(NaN, NaN)
        // silently emptied the list. Coerce malformed page params to 1.
        p = Math.max(1, parseInt(page, 10) || 1);
      res.json({ stations: rows.slice((p - 1) * per, p * per), page: p, total: rows.length });
    })
  );
  r.get(
    '/stations/:id',
    safe(async (req, res) => {
      const s = store.stations.get(Number(req.params.id));
      if (!s) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'station' } });
      const cps = [...store.cps.values()]
        .filter((c) => c.station_id === s.station_id)
        .map((c) => {
          // AUD-01: /stations is anonymous. A charge point's Basic-auth credential
          // (auth_secret) is shown exactly once — in the ADMIN provisioning response —
          // and must never ride a public payload. Spread-then-strip keeps the public
          // shape intact while stopping the leak at the source.
          const { auth_secret: _authSecret, ...pub } = c;
          return {
            ...pub,
            connectors: [...store.connectors.values()]
              .filter((x) => x.cp_id === c.cp_id)
              .map((x) => ({
                ...x,
                connector_ref: `${x.cp_id}:${x.connector_no}`,
                standard_code: store.standards.find((t) => t.standard_id === x.standard_id)?.code,
              })),
          };
        });
      // per-station rating: reviews whose session ran on this station's connectors
      const stationCpIds = new Set(cps.map((c) => String(c.cp_id)));
      const stationRevs = [...store.reviews.values()].filter((r) => {
        const sess = store.sessions.get(r.session_id);
        return sess && stationCpIds.has(sess.connector_ref.split(':')[0]);
      });
      res.json({
        station: {
          ...s,
          charge_points: cps,
          amenities: store.amenities.filter((a) => a.station_id === s.station_id).map((a) => a.amenity),
          avg_rating: stationRevs.length
            ? +(stationRevs.reduce((a, x) => a + x.rating, 0) / stationRevs.length).toFixed(2)
            : null,
          review_count: stationRevs.length,
        },
      });
    })
  );
  r.get(
    '/stations/:id/connectors/live',
    safe(async (req, res) => {
      const sid = Number(req.params.id);
      const rows = [...store.connectors.values()]
        .filter((c) => store.cps.get(c.cp_id)?.station_id === sid)
        .map((c) => ({
          connector_ref: `${c.cp_id}:${c.connector_no}`,
          ...c,
          standard_code: store.standards.find((t) => t.standard_id === c.standard_id)?.code,
          ocpp_identity: store.cps.get(c.cp_id)?.ocpp_identity,
        }));
      res.json({ connectors: rows });
    })
  );

  // ---- reservations ----
  r.post(
    '/reservations',
    authRequired,
    safe(async (req, res) => {
      // Idempotency-Key replay (R5) — B2G-014: durable under STORE=oracle (table + Map).
      const ik = req.headers['idempotency-key'];
      const idemKey = ik ? `${req.user.id}:${ik}` : null;
      if (idemKey) {
        const hit = store.idem.get(idemKey);
        if (hit) return res.status(hit.status_code).json(JSON.parse(hit.response_body));
        // B2G-014: Oracle durable path — survives restart / multi-instance.
        if (store._pool) {
          try {
            const c = await store._pool.getConnection();
            try {
              const r2 = await c.execute(
                'SELECT status_code, response_body FROM idempotency_key WHERE key_value = :k',
                { k: idemKey },
                { outFormat: c.oracleDb?.OUT_FORMAT_OBJECT }
              );
              // oracledb thin: rows as arrays unless OUT_FORMAT_OBJECT; handle both.
              const row = r2.rows?.[0];
              if (row) {
                const sc = row.STATUS_CODE ?? row[0],
                  body = row.RESPONSE_BODY ?? row[1];
                const bodyStr =
                  typeof body === 'string' ? body : body?.getData ? await body.getData() : JSON.stringify(body);
                store.idem.set(idemKey, { status_code: Number(sc), response_body: bodyStr });
                return res.status(Number(sc)).json(JSON.parse(bodyStr));
              }
            } finally {
              try {
                await c.close();
              } catch {}
            }
          } catch {
            /* fall through to normal path */
          }
        }
      }
      vReservation(req.body);
      try {
        const reservation = await store.createReservation(
          req.user.id,
          req.body.vehicleId,
          req.body.cpId,
          req.body.connectorNo,
          req.body.startAt,
          req.body.endAt
        );
        const body = JSON.stringify({ reservation });
        if (idemKey) {
          store.idem.set(idemKey, { status_code: 201, response_body: body });
          // B2G-014: persist durable row (expires 24h); prune opportunistically.
          if (store._pool) {
            try {
              const c = await store._pool.getConnection();
              try {
                await c.execute(
                  `INSERT INTO idempotency_key (key_value, user_id, method, path, status_code, response_body, expires_at)
                VALUES (:k, :u, 'POST', '/reservations', 201, :b, SYSTIMESTAMP + INTERVAL '1' DAY)`,
                  { k: idemKey, u: req.user.id, b: body }
                );
                await c.commit();
                await c.execute(`DELETE FROM idempotency_key WHERE expires_at < SYSTIMESTAMP`).catch(() => {});
                await c.commit().catch(() => {});
              } finally {
                try {
                  await c.close();
                } catch {}
              }
            } catch {
              /* Map remains the fast path */
            }
          }
        }
        res.status(201).json({ reservation });
      } catch (e) {
        res
          .status(oraStatus(e))
          .json({ error: { code: e.code || 'RESERVE_FAILED', message: e.message, ora: e.num || null } });
      }
    })
  );
  r.get(
    '/reservations',
    authRequired,
    safe(async (req, res) => {
      let list = [...store.reservations.values()];
      if (req.user.role === 'DRIVER') list = list.filter((x) => x.user_id === req.user.id);
      // SEC-065: operators see only bookings on their assigned stations (the same
      // tenancy rule every mutation and station-scoped read already enforces).
      if (req.user.role === 'OPERATOR') list = list.filter((x) => stationInScope(store, req.user, x.connector_ref));
      if (req.query.status) list = list.filter((x) => x.status === req.query.status);
      list.sort((a, b) => b.reservation_id - a.reservation_id);
      res.json({ reservations: list });
    })
  );
  r.post(
    '/reservations/:id/cancel',
    authRequired,
    safe(async (req, res) => {
      try {
        // BUG-031: scope the cancel like every other operator path — an operator
        // assigned to station A must not cancel bookings on station B. Drivers are
        // ownership-checked inside cancelReservation; ADMIN always passes.
        let scopeStations;
        if (req.user.role === 'OPERATOR') {
          const resv = store.reservations.get(Number(req.params.id));
          if (!resv) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'reservation' } });
          const stationId = store.cps.get(Number(String(resv.connector_ref).split(':')[0]))?.station_id;
          // AUD-14: fail closed — an unresolvable station (orphaned connector) must
          // deny the operator, never skip the scope check.
          if (!stationId || !(req.user.stationScope || []).includes(stationId))
            return res.status(403).json({ error: { code: 'OUT_OF_SCOPE', message: 'station not assigned' } });
          scopeStations = req.user.stationScope;
        }
        res.json({
          reservation: await store.cancelReservation(req.params.id, req.user.id, req.user.role, scopeStations),
        });
      } catch (e) {
        res.status(oraStatus(e)).json({ error: { code: e.code, message: e.message } });
      }
    })
  );

  // ---- sessions ----
  r.post(
    '/sessions/start',
    authRequired,
    safe(async (req, res) => {
      try {
        // BUG-057: an unvalidated planId became tariff_plan_id: NaN — a 422 only at
        // bill time, far from the cause. Validate the number AND the plan's existence
        // here, where the client can still correct it.
        const rawPlan = req.body.planId;
        if (rawPlan !== undefined && rawPlan !== null && rawPlan !== '' && !Number.isFinite(Number(rawPlan)))
          return res.status(422).json({ error: { code: 'INVALID_PLAN', message: 'planId must be a number' } });
        const planId =
          rawPlan === undefined || rawPlan === null || rawPlan === ''
            ? store.defaultPlanId
              ? store.defaultPlanId()
              : 2
            : Number(rawPlan);
        if (!store.plans.has(Number(planId)))
          return res.status(422).json({ error: { code: 'INVALID_PLAN', message: `plan ${planId} not found` } });
        // AUD-09: a client-supplied planId is a *hint*, not an entitlement. Historical
        // (superseded) or not-yet-effective versions must never be billable — otherwise
        // enumerating old sequential ids locks in a cheaper legacy tariff forever.
        const chosenPlan = store.plans.get(Number(planId));
        const nowIso = new Date().toISOString();
        if (chosenPlan.active_to && chosenPlan.active_to <= nowIso)
          return res.status(422).json({
            error: { code: 'INACTIVE_PLAN', message: `plan ${planId} is superseded; pick the active version` },
          });
        if (chosenPlan.active_from && chosenPlan.active_from > nowIso)
          return res
            .status(422)
            .json({ error: { code: 'INACTIVE_PLAN', message: `plan ${planId} is not effective yet` } });
        const s = await store.startSession({
          uid: req.user.id,
          vehicleId: req.body.vehicleId,
          cpId: req.body.cpId,
          connNo: req.body.connectorNo,
          planId,
          reservationId: req.body.reservationId,
          idTag: req.body.idTag || `TAG-${req.user.id}`,
        });
        res.status(201).json({ session: s });
      } catch (e) {
        res.status(oraStatus(e)).json({ error: { code: e.code, message: e.message } });
      }
    })
  );
  // SEC-001: per-connector active session is auth-required; BUG-037: the payload is
  // also minimized — other roles get presence only (state + timing), never another
  // driver's user_id/id_tag. Owner and staff keep the full row.
  r.get(
    '/sessions/active/:ref',
    authRequired,
    safe(async (req, res) => {
      const s = [...store.sessions.values()].find(
        (x) => x.connector_ref === req.params.ref && ['PREPARING', 'CHARGING', 'SUSPENDED'].includes(x.state)
      );
      if (!s) return res.json({ session: null });
      const mine = s.user_id === req.user.id;
      const staff = req.user.role === 'OPERATOR' || req.user.role === 'ADMIN';
      res.json({
        session:
          mine || staff
            ? s
            : {
                session_id: s.session_id,
                connector_ref: s.connector_ref,
                state: s.state,
                started_at: s.started_at,
              },
      });
    })
  );
  // SEC-001: live session exposes energy profile + user_id — driver-own or staff only.
  r.get(
    '/sessions/:id/live',
    authRequired,
    safe(async (req, res) => {
      const s = store.sessions.get(Number(req.params.id));
      if (!s) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'session' } });
      if (req.user.role === 'DRIVER' && s.user_id !== req.user.id)
        return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'not your session' } });
      // SEC-065: live telemetry is station-scoped for operators (it exposes user_id).
      if (req.user.role === 'OPERATOR' && !stationInScope(store, req.user, s.connector_ref))
        return res.status(403).json({ error: { code: 'OUT_OF_SCOPE', message: 'station not assigned' } });
      // PF-05: use the store's per-session index instead of scanning all telemetry.
      const ticks = store.readingsFor(s.session_id);
      // BUG-016 fix: energy from session's stored start_meter_kwh (real chargers report absolute registers).
      const energy = ticks.length ? +(ticks[ticks.length - 1].meter_kwh - (s.start_meter_kwh ?? 0)).toFixed(3) : 0;
      const kw = ticks.length ? ticks[ticks.length - 1].power_kw : null;
      let price = 20,
        fee = 0;
      try {
        price = store.resolveBandPrice(s.tariff_plan_id, s.started_at);
      } catch {
        /* keep */
      }
      try {
        fee = Number(store.plans.get(Number(s.tariff_plan_id))?.session_fee || 0);
      } catch {
        /* keep */
      }
      const elapsed_s = Math.floor((new Date(s.ended_at || Date.now()) - new Date(s.started_at)) / 1000);
      res.json({
        session: s,
        live: {
          energy_kwh: energy,
          power_kw: kw,
          elapsed_s,
          est_cost: +(energy * price + fee).toFixed(2),
          ticks: ticks.slice(-60),
        },
      });
    })
  );
  r.post(
    '/sessions/:id/remote-stop',
    authRequired,
    requireOwned(store, 'session'),
    safe(async (req, res) => {
      try {
        const sess = await store.stopSession(req.params.id, 'REMOTE_STOP');
        // B2G-009: fire RemoteStopTransaction to the charger (fire-and-forget; failures logged).
        try {
          const { stopTransaction } = require('./ocpp/gateway');
          const registry = global.__ocppRegistry;
          if (registry && stopTransaction) {
            const cpId = Number(String(sess.connector_ref).split(':')[0]);
            const cp = store.cps.get(cpId);
            if (cp?.ocpp_identity)
              stopTransaction(registry, cp.ocpp_identity, sess.session_id, req.log || console).catch(() => {});
          }
        } catch {
          /* gateway not mounted in tests */
        }
        res.json({ session: sess });
      } catch (e) {
        res.status(oraStatus(e)).json({ error: { code: e.code, message: e.message } });
      }
    })
  );
  // B3G-001: operator RemoteStart — same plumbing as RemoteStop, allow-list gated.
  // Body: { cpId, connectorNo, idTag }. Fires RemoteStartTransaction to the CP.
  r.post(
    '/sessions/remote-start',
    authRequired,
    roles('OPERATOR', 'ADMIN'),
    safe(async (req, res) => {
      const cpId = Number(req.body.cpId);
      const connectorNo = Number(req.body.connectorNo);
      const idTag = String(req.body.idTag || '');
      const cp = store.cps.get(cpId);
      if (!cp) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'charge point' } });
      // BUG-031: same station-scope contract as the operator state transition —
      // remote commands are station mutations, so an operator assigned to station A
      // must not drive chargers on station B. ADMIN bypasses (BUG-058: the check ran
      // for every role, so an ADMIN without an explicit operator assignment was 403'd
      // out of remote-start entirely — inconsistent with every sibling surface).
      if (req.user.role === 'OPERATOR' && !(req.user.stationScope || []).includes(cp.station_id))
        return res.status(403).json({ error: { code: 'OUT_OF_SCOPE', message: 'station not assigned' } });
      const m = /^TAG-(\d+)$/.exec(idTag);
      if (!m || !store.users.has(Number(m[1])))
        return res.status(422).json({ error: { code: 'INVALID_IDTAG', message: 'allow-list only' } });
      try {
        const { startTransaction } = require('./ocpp/gateway');
        const registry = global.__ocppRegistry;
        const out = await startTransaction(registry, cp.ocpp_identity, idTag, connectorNo, req.log || console);
        res.status(202).json({ accepted: true, ...out });
      } catch (e) {
        res.status(e.status || 409).json({ error: { code: e.code || 'CP_OFFLINE', message: e.message } });
      }
    })
  );
  r.get(
    '/sessions',
    authRequired,
    safe(async (req, res) => {
      // keyset pagination (started_at, session_id) — OFFSET banned except admin<=1k
      let list = [...store.sessions.values()];
      if (req.user.role === 'DRIVER' || req.query.userId) {
        const uid = req.query.userId ? Number(req.query.userId) : req.user.id;
        if (req.user.role === 'DRIVER' && uid !== req.user.id)
          return res.status(403).json({ error: { code: 'FORBIDDEN', message: '' } });
        list = list.filter((x) => x.user_id === uid);
      }
      // PF-04: ISO-8601 timestamps compare lexicographically; localeCompare is
      // ~an order of magnitude slower and was the dominant cost at 1M sessions.
      list.sort((a, b) =>
        a.started_at < b.started_at ? 1 : a.started_at > b.started_at ? -1 : b.session_id - a.session_id
      );
      if (req.query.cursor) {
        try {
          const [cts, cid] = Buffer.from(String(req.query.cursor), 'base64').toString().split('|');
          list = list.filter((x) => x.started_at < cts || (x.started_at === cts && x.session_id < Number(cid)));
        } catch {
          /* ignore */
        }
      }
      const page = list.slice(0, 20);
      const last = page[page.length - 1];
      res.json({
        sessions: page,
        nextCursor: last ? Buffer.from(`${last.started_at}|${last.session_id}`).toString('base64') : null,
      });
    })
  );
  r.post(
    '/sessions/:id/bill',
    authRequired,
    requireOwned(store, 'session'),
    safe(async (req, res) => {
      try {
        res.status(201).json({ invoice: await store.billSession(req.params.id) });
      } catch (e) {
        res.status(oraStatus(e)).json({ error: { code: e.code, message: e.message } });
      }
    })
  );

  // ---- billing ----
  r.get(
    '/invoices',
    authRequired,
    safe(async (req, res) => {
      let list = [...store.invoices.values()];
      if (req.user.role === 'DRIVER') {
        const mine = new Set(
          [...store.sessions.values()].filter((s) => s.user_id === req.user.id).map((s) => s.session_id)
        );
        list = list.filter((i) => mine.has(i.session_id));
      }
      // SEC-065: revenue documents are station-scoped for operators.
      if (req.user.role === 'OPERATOR')
        list = list.filter((i) => {
          const sess = store.sessions.get(i.session_id);
          return sess ? stationInScope(store, req.user, sess.connector_ref) : false;
        });
      if (req.query.status) list = list.filter((i) => i.status === req.query.status);
      list.sort((a, b) => b.invoice_id - a.invoice_id);
      res.json({ invoices: list });
    })
  );
  r.get(
    '/invoices/:id',
    authRequired,
    requireOwned(store, 'invoice'),
    safe(async (req, res) => {
      const i = store.invoices.get(Number(req.params.id));
      if (!i) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'invoice' } });
      res.json({
        invoice: i,
        lines: store.lines.filter((l) => l.invoice_id === i.invoice_id),
        payments: [...store.payments.values()].filter((p) => p.invoice_id === i.invoice_id),
      });
    })
  );
  r.post(
    '/invoices/:id/pay',
    authRequired,
    // BUG-028: pay must obey the same ownership guard as GET /invoices/:id —
    // otherwise any driver could settle (and mutate the state of) another
    // driver's invoice. ADMIN always passes; OPERATOR must be in station scope.
    requireOwned(store, 'invoice'),
    safe(async (req, res) => {
      try {
        // AUD-13: the wallet that gets debited must be the invoice OWNER's — and a
        // staff account is not a payment rail. requireOwned lets ADMIN/operators read
        // the invoice; paying it is the driver's act (previously an operator in scope
        // could mark it PAID while their own wallet was debited).
        const inv = store.invoices.get(Number(req.params.id));
        const sess = inv ? store.sessions.get(inv.session_id) : null;
        if (!sess || sess.user_id !== req.user.id)
          return res
            .status(403)
            .json({ error: { code: 'PAYER_NOT_OWNER', message: 'only the invoice owner can pay it' } });
        res.status(201).json({ payment: await store.payInvoice(req.params.id, sess.user_id) });
      } catch (e) {
        res.status(oraStatus(e)).json({ error: { code: e.code || 'PAY_FAILED', message: e.message } });
      }
    })
  );

  // ---- faults / maintenance ----
  // B2G-003b: manual fault reports are staff-only; driver-originated reports must not
  // flip connector state without an operator ack (abuse vector otherwise).
  r.post(
    '/stations/:id/faults',
    authRequired,
    roles('OPERATOR', 'ADMIN'),
    safe(async (req, res) => {
      // Validate connector_ref belongs to this station when provided.
      if (req.body.connector_ref) {
        const cpId = Number(String(req.body.connector_ref).split(':')[0]);
        const cp = store.cps.get(cpId);
        if (!cp || cp.station_id !== Number(req.params.id))
          return res
            .status(422)
            .json({ error: { code: 'INVALID_CONNECTOR', message: 'connector_ref not in this station' } });
      }
      const fid = ++store.seq.fault;
      const f = {
        fault_id: fid,
        connector_ref: req.body.connector_ref || null,
        cp_id: req.body.cpId || null,
        error_code: req.body.error_code || 'ManualReport',
        severity: req.body.severity || 'WARN',
        source: 'MANUAL',
        description: req.body.description || null,
        reported_by: req.user.id,
        reported_at: new Date().toISOString(),
        cleared_at: null,
      };
      store.faults.set(fid, f);
      // B2G-003b: operator-originated reports create the fault row only; the connector flips
      // only via maintenance_pkg.report_fault in Oracle or an explicit operator state transition.
      store.auditLog(req.user.id, 'FAULT', fid, 'REPORT', null, f.error_code);
      res.status(201).json({ fault: f });
    })
  );
  r.get(
    '/faults',
    authRequired,
    safe(async (req, res) => {
      let list = [...store.faults.values()].sort((a, b) => b.fault_id - a.fault_id);
      if (req.query.open === '1') list = list.filter((f) => !f.cleared_at);
      // SEC-065: an operator's fault board is its stations only; a requested station
      // outside scope is a 403, not a silent full-fleet read.
      if (req.user.role === 'OPERATOR') {
        if (req.query.station && !(req.user.stationScope || []).includes(Number(req.query.station)))
          return res.status(403).json({ error: { code: 'OUT_OF_SCOPE', message: 'station not assigned' } });
        list = list.filter((f) => {
          const cpId = f.connector_ref ? f.connector_ref.split(':')[0] : f.cp_id;
          const stationId = cpId ? store.cps.get(Number(cpId))?.station_id : null;
          return stationId != null && (req.user.stationScope || []).includes(stationId);
        });
      }
      if (req.query.station) {
        const sid = String(req.query.station);
        list = list.filter((f) => {
          if (f.connector_ref) return String(store.cps.get(Number(f.connector_ref.split(':')[0]))?.station_id) === sid;
          if (f.cp_id) return String(store.cps.get(Number(f.cp_id))?.station_id) === sid;
          return false;
        });
      }
      res.json({ faults: list });
    })
  );
  r.post(
    '/faults/:id/maintenance',
    authRequired,
    roles('OPERATOR', 'ADMIN'),
    safe(async (req, res) => {
      // SEC-065: maintenance is a station mutation — scope it like the fault itself.
      const fault = store.faults.get(Number(req.params.id));
      if (!fault) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'fault' } });
      if (req.user.role === 'OPERATOR') {
        const cpId = fault.connector_ref ? fault.connector_ref.split(':')[0] : fault.cp_id;
        const stationId = cpId ? store.cps.get(Number(cpId))?.station_id : null;
        if (stationId == null || !(req.user.stationScope || []).includes(stationId))
          return res.status(403).json({ error: { code: 'OUT_OF_SCOPE', message: 'station not assigned' } });
      }
      const rid = ++store.seq.maint;
      const m = {
        record_id: rid,
        fault_id: Number(req.params.id),
        performed_by: req.user.id,
        work_type: req.body.work_type || 'INSPECT',
        description: req.body.description || '',
        cost: Number(req.body.cost || 0),
        started_at: new Date().toISOString(),
        resolved_at: null,
        resolution: null,
      };
      store.maint.set(rid, m);
      res.status(201).json({ record: m });
    })
  );
  r.patch(
    '/maintenance/:id/complete',
    authRequired,
    roles('OPERATOR', 'ADMIN'),
    safe(async (req, res) => {
      const m = store.maint.get(Number(req.params.id));
      if (!m) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'record' } });
      if (req.user.role === 'OPERATOR') {
        const fault = store.faults.get(m.fault_id);
        const cpId = fault?.connector_ref ? fault.connector_ref.split(':')[0] : fault?.cp_id;
        const stationId = cpId ? store.cps.get(Number(cpId))?.station_id : null;
        if (stationId == null || !(req.user.stationScope || []).includes(stationId))
          return res.status(403).json({ error: { code: 'OUT_OF_SCOPE', message: 'station not assigned' } });
      }
      m.resolved_at = new Date().toISOString();
      m.resolution = req.body.resolution || 'resolved';
      const f = store.faults.get(m.fault_id);
      if (f) {
        f.cleared_at = new Date().toISOString();
        if (f.connector_ref && store.connectors.get(f.connector_ref)?.status === 'FAULTED')
          store.connectors.get(f.connector_ref).status = 'AVAILABLE';
      }
      store.auditLog(req.user.id, 'MAINTENANCE_RECORD', m.record_id, 'RESOLVE', null, m.resolution);
      res.json({ record: m });
    })
  );

  // ---- analytics (operator) ----
  // B2G-003a: station revenue is sensitive business data — staff only (OWASP API5 BFLA).
  r.get(
    '/stations/:id/analytics',
    authRequired,
    roles('OPERATOR', 'ADMIN'),
    safe(async (req, res) => {
      // BUG-030: station scope — an operator assigned to station A must not read
      // station B's revenue (same contract as PATCH /sessions/:id/state + requireOwned).
      if (req.user.role === 'OPERATOR' && !(req.user.stationScope || []).includes(Number(req.params.id)))
        return res.status(403).json({ error: { code: 'OUT_OF_SCOPE', message: 'station not assigned' } });
      const sid = Number(req.params.id);
      const keys = new Set([...store.cps.values()].filter((c) => c.station_id === sid).map((c) => String(c.cp_id)));
      // PF-17: index invoices once (O(I)) instead of materialising every invoice for
      // every completed session (O(S x I); 6.8 s at 20k sessions).
      const invoiceBySession = new Map();
      for (const inv of store.invoices.values()) invoiceBySession.set(Number(inv.session_id), inv);
      const sess = [];
      let active = 0;
      for (const s of store.sessions.values()) {
        if (!keys.has(s.connector_ref.split(':')[0])) continue;
        if (s.state === 'COMPLETED') sess.push(s);
        else if (['PREPARING', 'CHARGING', 'SUSPENDED'].includes(s.state)) active++;
      }
      let revenue = 0;
      for (const s of sess) {
        const inv = invoiceBySession.get(Number(s.session_id));
        if (inv && ['PAID', 'DUE'].includes(inv.status)) revenue += inv.total;
      }
      res.json({
        revenue: +revenue.toFixed(2),
        energy_kwh: +sess.reduce((a, s) => a + (s.energy_kwh || 0), 0).toFixed(3),
        sessions: sess.length,
        active,
        open_faults: [...store.faults.values()].filter(
          (f) => !f.cleared_at && f.connector_ref && keys.has(f.connector_ref.split(':')[0])
        ).length,
      });
    })
  );

  // ---- telemetry (DA3 reads; prod hits TimescaleDB caggs) ----
  // SEC-001: station-aggregate telemetry is auth-gated (prevents longitudinal presence mining).
  r.get(
    '/telemetry/load-curve',
    authRequired,
    safe(async (req, res) => {
      const { station, from, to, bucket = '5m' } = req.query;
      // TS_HOST set => read the engine the response names. A restart must not empty the
      // chart: the durable telemetry lives in Timescale, not in this process's memory.
      // Any TS failure falls through to the in-process rollup, and `source` says which
      // one actually answered — the chart never claims a source it did not use.
      if (ts.available()) {
        try {
          const points = await ts.loadCurve({
            stationId: station ? Number(station) : null,
            from: from ? new Date(from) : new Date(Date.now() - 6 * 3600 * 1000),
            to: to ? new Date(to) : new Date(),
            bucket,
          });
          if (points.length) return res.json({ points, source: 'timescaledb' });
        } catch {
          /* fall through to the local rollup */
        }
      }
      let ticks = store.ticks;
      if (station) {
        const keys = new Set(
          [...store.cps.values()].filter((c) => c.station_id === Number(station)).map((c) => String(c.cp_id))
        );
        ticks = ticks.filter((t) => keys.has(t.connector_ref.split(':')[0]));
      }
      if (from) ticks = ticks.filter((t) => t.ts >= new Date(from).toISOString());
      if (to) ticks = ticks.filter((t) => t.ts <= new Date(to).toISOString());
      const mins = bucket === '1h' ? 60 : bucket === '1m' ? 1 : 5;
      const buckets = new Map();
      ticks.forEach((t) => {
        const b = new Date(Math.floor(new Date(t.ts).getTime() / (mins * 60000)) * mins * 60000).toISOString();
        if (!buckets.has(b)) buckets.set(b, { bucket: b, sum: 0, max: 0, n: 0 });
        const o = buckets.get(b);
        o.sum += t.power_kw || 0;
        o.max = Math.max(o.max, t.power_kw || 0);
        o.n++;
      });
      res.json({
        points: [...buckets.values()]
          .map((o) => ({
            bucket: o.bucket,
            avg_kw: +(o.sum / Math.max(o.n, 1)).toFixed(2),
            peak_kw: +o.max.toFixed(2),
          }))
          .sort((a, b) => a.bucket.localeCompare(b.bucket)),
        source: 'local-rollup',
      });
    })
  );
  r.get(
    '/telemetry/utilization-heatmap',
    authRequired,
    safe(async (req, res) => {
      // 7x24 matrix: distinct connectors drawing power per hour bucket. Timescale when
      // wired (a week of ticks), otherwise the transition log this process has seen.
      if (ts.available()) {
        try {
          const grid = await ts.heatmap({ stationId: req.query.station ? Number(req.query.station) : null });
          if (grid) return res.json({ heatmap: grid, source: 'timescaledb' });
        } catch {
          /* fall through */
        }
      }
      const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
      store.stateEvents.forEach((e) => {
        const d = new Date(e.ts);
        grid[d.getDay()][d.getHours()] += e.to_state === 'OCCUPIED' ? 1 : 0;
      });
      res.json({ heatmap: grid, source: 'local-rollup' });
    })
  );

  // ---- reviews ----
  r.post(
    '/sessions/:id/review',
    authRequired,
    safe(async (req, res) => {
      const sid = Number(req.params.id);
      // BUG-029: a review must reference a real session and (for drivers) their own —
      // the old route accepted any session id, so a driver could rate nonexistent or
      // foreign sessions and skew station ratings. Oracle's FK enforces existence;
      // ownership is app-level in both engines, so it is checked here.
      const sess = store.sessions.get(sid);
      if (!sess) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'session' } });
      if (req.user.role === 'DRIVER' && sess.user_id !== req.user.id)
        return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'not your session' } });
      if ([...store.reviews.values()].some((x) => x.session_id === sid))
        return res.status(409).json({ error: { code: 'DUPLICATE_REVIEW', message: 'one review per session' } });
      const rid = ++store.seq.review;
      const rev = {
        review_id: rid,
        session_id: sid,
        user_id: req.user.id,
        rating: Number(req.body.rating),
        comment_text: req.body.comment || null,
        created_at: new Date().toISOString(),
      };
      if (!(rev.rating >= 1 && rev.rating <= 5))
        return res.status(422).json({ error: { code: 'INVALID_RATING', message: '1..5' } });
      store.reviews.set(rid, rev);
      res.status(201).json({ review: rev });
    })
  );

  // ---- admin ----
  r.get(
    '/admin/audit-logs',
    authRequired,
    roles('ADMIN'),
    safe(async (req, res) => {
      res.json({ logs: store.audit.slice(-200).reverse() });
    })
  );
  r.post(
    '/admin/users',
    authRequired,
    roles('ADMIN'),
    safe(async (req, res) => {
      // BUG-033: admin-only route, but garbage must still fail as 422 — a bad
      // role enum would otherwise surface as a raw 500 from the store layer.
      const { ROLES } = require('@volthub/shared');
      const role = req.body.role || 'OPERATOR';
      if (!ROLES.includes(role))
        return res
          .status(422)
          .json({ error: { code: 'INVALID_ROLE', message: `role must be one of ${ROLES.join('/')}` } });
      if (!vEmail(req.body.email))
        return res.status(422).json({ error: { code: 'INVALID_EMAIL', message: 'valid email required' } });
      if (req.body.password != null && (typeof req.body.password !== 'string' || req.body.password.length < 8))
        return res.status(422).json({ error: { code: 'WEAK_PASSWORD', message: 'password >= 8 chars' } });
      if (typeof req.body.full_name !== 'string' || req.body.full_name.length < 2)
        return res.status(422).json({ error: { code: 'INVALID_NAME', message: 'full_name required' } });
      // AUD-10: no shared default password. An omitted password now mints a unique
      // one-time temporary secret (returned once to the ADMIN) instead of the old
      // 'Temp@1234' that every provisioned account shared.
      const generatedPassword = req.body.password == null ? crypto.randomBytes(12).toString('base64url') : null;
      const u = await store.createUser({
        email: req.body.email,
        password: req.body.password || generatedPassword,
        full_name: req.body.full_name,
        role,
      });
      if (req.body.stationId) {
        const s = store.stations.get(Number(req.body.stationId));
        if (s) await store.updateStation(s.station_id, { operator_id: u.user_id });
      }
      const body = { user: pub(u) };
      // The generated secret is returned exactly once, to the admin who created it.
      if (generatedPassword) body.temporary_password = generatedPassword;
      res.status(201).json(body);
    })
  );
  r.patch(
    '/admin/users/:id',
    authRequired,
    roles('ADMIN'),
    safe(async (req, res) => {
      const u = store.users.get(Number(req.params.id));
      if (!u) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'user' } });
      if (req.body.status) await store.setUserStatus(u.user_id, req.body.status, req.user.id);
      if (req.body.stationId) {
        const s = store.stations.get(Number(req.body.stationId));
        if (s) await store.updateStation(s.station_id, { operator_id: u.user_id });
      }
      res.json({ user: pub(u) });
    })
  );
  r.post(
    '/admin/tariff-plans',
    authRequired,
    roles('ADMIN'),
    scopeCheck,
    safe(async (req, res) => {
      // Store method, not inline map mutation: the Oracle adapter mirrors the plan
      // and its bands atomically, so a version survives a restart.
      const { plan } = await store.createTariffVersion({
        groupId: req.body.group_id || 1,
        name: req.body.name,
        sessionFee: req.body.session_fee,
        bands: req.body.bands,
        actor: req.user.id,
      });
      res.status(201).json({ plan });
    })
  );
  r.get(
    '/admin/tariff-plans',
    authRequired,
    roles('ADMIN', 'OPERATOR'),
    safe(async (req, res) => {
      res.json({ plans: [...store.plans.values()], bands: store.bands });
    })
  );

  // ---- internal (worker) ----
  // SEC-007: constant-time compare; fail-closed only in production (demo compose uses
  // the documented dev default pair, which logs a warning — see middleware/auth.js).
  function internalOk(req) {
    const want = process.env.INTERNAL_TOKEN;
    const prod = process.env.NODE_ENV === 'production';
    // SEC-069: .env.example / compose ship these values; length alone must not make a
    // published token acceptable in production.
    const published = /^(dev-internal|change_me|replace_with_)/.test(String(want || ''));
    if (!want || published || (prod && String(want).length < 24)) {
      if (prod) return false;
      return (req.headers['x-internal'] || '') === 'dev-internal';
    }
    const got = Buffer.from(String(req.headers['x-internal'] || ''));
    const exp = Buffer.from(String(want));
    if (got.length !== exp.length) return false;
    try {
      return crypto.timingSafeEqual(got, exp);
    } catch {
      return false;
    }
  }
  const requireInternal = (req, res, next) => {
    if (!internalOk(req)) return res.status(403).json({ error: { code: 'FORBIDDEN', message: '' } });
    next();
  };
  // Mark durable outbox rows processed in Oracle. Shared by /internal/outbox/ack and
  // /internal/outbox/quarantine — a poison event that is quarantined but left unacked
  // in the durable table would be re-served forever, which is the outage we are fixing.
  async function markDurableProcessed(ids, keys) {
    if (!store._pool || !(ids.length || keys.length)) return;
    const c = await store._pool.getConnection();
    try {
      if (ids.length) {
        await c.execute(
          `UPDATE outbox_event SET processed_at = SYSTIMESTAMP WHERE event_id IN (${ids.map((_, i) => `:id${i}`).join(',')})`,
          Object.fromEntries(ids.map((v, i) => [`id${i}`, v]))
        );
      }
      if (keys.length) {
        await c.execute(
          `UPDATE outbox_event SET processed_at = SYSTIMESTAMP WHERE processed_at IS NULL AND dedupe_key IN (${keys.map((_, i) => `:k${i}`).join(',')})`,
          Object.fromEntries(keys.map((v, i) => [`k${i}`, v]))
        );
      }
      // Session transitions carry a wall-clock suffix in the package's key
      // (sess:<sid>:<to>:<timestamp>) while the API's copy carries Date.now().
      // The stable prefix is the identity, so match it by LIKE as well; otherwise
      // those durable rows are only acknowledged on the next API boot, after the
      // sequence positions may have drifted apart.
      const sess = [];
      for (const k of keys) {
        const m = /^sess:(\d+):([A-Z_]+):/.exec(k);
        if (m) sess.push(`sess:${m[1]}:${m[2]}:%`);
      }
      if (sess.length) {
        const uniq = [...new Set(sess)].slice(0, 50);
        await c.execute(
          `UPDATE outbox_event SET processed_at = SYSTIMESTAMP WHERE processed_at IS NULL AND (${uniq.map((_, i) => `dedupe_key LIKE :p${i}`).join(' OR ')})`,
          Object.fromEntries(uniq.map((v, i) => [`p${i}`, v]))
        );
      }
      await c.commit();
    } finally {
      try {
        await c.close();
      } catch {}
    }
  }
  // Retention for the DURABLE queue. Acked rows have been written to Timescale, so
  // keeping them forever grows outbox_event and slows every boot hydration. Throttled
  // to once a minute: this is housekeeping, not part of the relay's critical path.
  let lastOutboxPrune = 0;
  async function pruneDurableOutbox(removed) {
    const now = Date.now();
    if (!store._pool || now - lastOutboxPrune < 60000) return;
    lastOutboxPrune = now;
    const c = await store._pool.getConnection();
    try {
      await c.execute(
        `DELETE FROM outbox_event
          WHERE processed_at IS NOT NULL
            AND created_at < SYSTIMESTAMP - NUMTODSINTERVAL(:h, 'HOUR')`,
        { h: Number(process.env.OUTBOX_RETENTION_HOURS || 24) }
      );
      await c.commit();
    } catch (e) {
      // Housekeeping must never fail the ack it follows.
      console.error('[outbox-prune]', e.message);
      try {
        await c.rollback();
      } catch {}
    } finally {
      try {
        await c.close();
      } catch {}
    }
    if (removed && removed.length) store._outboxStats.last_durable_prune = removed.length;
  }
  r.get(
    '/internal/outbox',
    requireInternal,
    safe(async (req, res) => {
      const pending = store.outbox.filter((e) => !e.processed_at);
      const limit = Math.min(500, Math.max(1, Number(req.query.limit || 500)));
      // Heartbeat: the queue can only be drained by something that polls it. Without
      // this, "outbox_lag = 4000" and "the worker is dead" are the same signal, and
      // the only way to tell them apart is to go look at the container.
      store._relayLastPollAt = Date.now();
      // The worker is HTTP-driven, so the API has to hand it the queue's shape:
      // without `pending` and `oldest_age_s` the relay can only log a made-up probe.
      res.json({
        events: pending.slice(0, limit),
        pending: pending.length,
        oldest_age_s: store.outboxLag().oldest_age_s,
      });
    })
  );
  // Masterplan §26.5: Oracle-owned station metadata denormalized into Timescale
  // station_map by the worker relay (caggs may not join it inside their definitions,
  // so enrichment happens at query time — v_tick_*_enriched, Grafana per-station).
  r.get(
    '/internal/station-map',
    requireInternal,
    safe(async (req, res) => {
      const rows = [];
      for (const [connector_ref, c] of store.connectors) {
        const cp = store.cps.get(c.cp_id);
        const st = cp ? store.stations.get(cp.station_id) : null;
        if (!cp || !st) continue;
        rows.push({
          connector_ref,
          station_id: st.station_id,
          station_name: st.name,
          standard_code: store.standards.find((t) => t.standard_id === c.standard_id)?.code || null,
          max_power_kw: Number(c.max_power_kw),
        });
      }
      res.json({ rows });
    })
  );
  r.post(
    '/internal/outbox/ack',
    requireInternal,
    safe(async (req, res) => {
      const ids = (req.body.ids || []).map(Number).filter(Number.isFinite);
      const keys = (req.body.keys || []).map(String).filter(Boolean).slice(0, 500);
      // One pass over the queue, not one scan per id: the relay acks up to 500
      // events every 2 s, and .find() per id was O(500 x depth) on the hot path.
      const want = new Set(ids);
      const wantKeys = new Set(keys);
      for (const e of store.outbox) {
        if (e.processed_at) continue;
        if (want.has(e.event_id) || wantKeys.has(e.dedupe_key)) e.processed_at = new Date().toISOString();
      }
      // B2G-005: also mark Oracle outbox_event processed (else that table grows unbounded).
      // In Oracle mode the durable outbox contains rows written by the PL/SQL packages
      // (tick:<sid>:<seq> etc.) that the JS store never emitted with the same id; the
      // dedupe_key is the shared identity, so match on it as well as on the id.
      await markDurableProcessed(ids, keys);
      // PF-01: retention is housekeeping. Pruning on every 2 s ack batch turned a
      // 50k-row queue into a repeated full sort; the store debounces it.
      const removed = store.pruneOutboxIfDue();
      pruneDurableOutbox(removed).catch(() => {});
      res.json({ ok: true });
    })
  );
  // Poison isolation for the relay: an event the sink cannot write is dead-lettered
  // AND acked, so one bad row can't freeze the queue behind it forever. The payload
  // lands in /ops/dead-letters for triage (replay or dismiss) instead of vanishing.
  r.post(
    '/internal/outbox/quarantine',
    requireInternal,
    safe(async (req, res) => {
      const ids = (req.body.ids || []).map(Number).filter(Number.isFinite).slice(0, 500);
      const keys = (req.body.keys || []).map(String).filter(Boolean).slice(0, 500);
      const reason = String(req.body.reason || 'RELAY_POISON').slice(0, 120);
      const out = store.quarantineOutbox({ ids, keys, reason });
      await markDurableProcessed(
        out.marked.map((m) => m.event_id),
        out.marked.map((m) => m.dedupe_key)
      );
      res.status(out.quarantined ? 202 : 200).json({
        quarantined: out.quarantined,
        letters: out.letters.map((l) => ({ letter_id: l.letter_id, event_ref: l.event_ref, kind: l.kind })),
        lag: store.outboxLag(),
      });
    })
  );
  r.post(
    '/internal/expire',
    requireInternal,
    safe(async (req, res) => {
      res.json({ expired: await store.expireStale() });
    })
  );

  // ---- health ----
  r.get(
    '/health',
    safe(async (req, res) => {
      const lag = store.outboxLag();
      res.json({
        status: 'ok',
        mode: store._mode || 'local',
        oracle: store._pool ? 'connected' : process.env.ORACLE_HOST ? store._mode || 'connecting' : 'local-store',
        timescale: process.env.TS_HOST ? 'configured' : 'local-rollup',
        outbox_lag: lag.pending,
        outbox_depth: lag.depth,
        outbox_oldest_age_s: lag.oldest_age_s,
        // Age of the last worker poll, or null when nothing has ever polled. This is
        // what separates a slow relay from a dead one — lag alone cannot tell them
        // apart, and the old `lag_probe=ok` line the worker printed was always "ok".
        relay_last_poll_age_s: store._relayLastPollAt ? Math.round((Date.now() - store._relayLastPollAt) / 1000) : null,
        // Poison events the relay could not write. Non-zero is a real bug in the
        // pipeline (or a sink that rejected a row), so it belongs next to lag.
        dead_letters_open: lag.dead_letters_open,
        // Mirror divergence counter (ADR-0005/0011): write-through failures are
        // fire-and-forget by design, so they must be observable. Non-zero means the
        // durable engine and the read cache have parted ways — page on it.
        mirror_errors: store._mirrorErrors || 0,
        last_mirror_error: store._lastMirrorError || null,
        // Process start time. Monitoring needs it to tell "restarted just now" from
        // "degraded for an hour", and the durability tests use it to prove an endpoint
        // serves evidence that predates this boot (e.g. the hydrated audit trail).
        process_started_at: STARTED_AT,
        now: new Date().toISOString(),
      });
    })
  );
  // /health/deep: real SELECT 1 FROM DUAL + pool presence + Timescale reachability when wired.
  r.get(
    '/health/deep',
    safe(async (req, res) => {
      const out = { status: 'ok', mode: store._mode || 'local', checks: {}, now: new Date().toISOString() };
      if (store._pool) {
        try {
          const c = await store._pool.getConnection();
          try {
            await c.execute('SELECT 1 FROM DUAL');
            out.checks.oracle = 'connected';
          } finally {
            try {
              await c.close();
            } catch {}
          }
        } catch (e) {
          out.status = 'degraded';
          out.checks.oracle = `error: ${e.message.slice(0, 120)}`;
        }
      } else {
        out.checks.oracle = process.env.ORACLE_HOST
          ? store._oracleError
            ? `unreachable: ${String(store._oracleError).slice(0, 120)}`
            : store._mode || 'connecting'
          : 'local-store';
      }
      out.checks.timescale = process.env.TS_HOST ? 'configured (see worker relay-timescale)' : 'local-rollup';
      const lag = store.outboxLag();
      out.checks.outbox_lag = lag.pending;
      out.checks.outbox_oldest_age_s = lag.oldest_age_s;
      out.checks.dead_letters_open = lag.dead_letters_open;
      // A queue that is only growing because nothing polls it is an outage, not a lag
      // problem, and /health/deep is the endpoint an operator actually reads.
      out.checks.relay_last_poll_age_s = store._relayLastPollAt
        ? Math.round((Date.now() - store._relayLastPollAt) / 1000)
        : null;
      res.status(out.status === 'ok' ? 200 : 503).json(out);
    })
  );
  // /metrics: Prometheus text (see observability.js) — Grafana scrapes this, no exporter zoo.
  r.get(
    '/metrics',
    safe(async (req, res) => {
      res.setHeader('content-type', 'text/plain; version=0.0.4');
      res.send(require('./observability').render(store));
    })
  );

  function pub(u) {
    const { password_hash: _password_hash, ...rest } = u;
    return rest;
  }
  return r;
};
