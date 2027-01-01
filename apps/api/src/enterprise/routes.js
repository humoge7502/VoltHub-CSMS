// Enterprise tenancy, RBAC, API keys, webhooks, billing, ROI, analytics and
// Optimise what-if/override routes, mounted under /api/v1.
'use strict';
const express = require('express');
const { authRequired, roles } = require('../middleware/auth');
const { routerBarrier } = require('../middleware/security');
const perms = require('./permissions');
const { attachEnterpriseStore } = require('./store');
const { computeRoi, productAnalytics, whatIf, manualOverride } = require('./engines');

module.exports = function enterpriseRoutes(store) {
  const es = attachEnterpriseStore(store);
  const r = express.Router();
  const safe = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  r.use(routerBarrier({ key: 'ent', limit: 180 }));
  const notFound = (res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'resource not found' } });
  const deny = (res) => res.status(403).json({ error: { code: 'FORBIDDEN', message: 'permission required' } });

  // Tenant context: bearer JWT (platform user) or X-API-Key. Anything outside the
  // caller's organisation returns 404 (tenant isolation — no existence leak).
  const resolveTenant = async (req, res, next) => {
    const apiHeader = req.headers['x-api-key'];
    if (apiHeader) {
      const k = es.findApiKeyByRaw(String(apiHeader));
      if (!k) return res.status(401).json({ error: { code: 'BAD_API_KEY', message: 'invalid or revoked API key' } });
      k.last_used_at = new Date().toISOString();
      req.enterprise = {
        org_id: k.org_id,
        user_id: null,
        role: k.role,
        permissions: perms.effectivePermissions({ role: k.role, explicit: k.permissions }),
        via: 'api_key',
        key_id: k.key_id,
      };
      return next();
    }
    return authRequired(req, res, () => {
      // Distinguish "no organisation named" from "named but malformed": a malformed or
      // zero X-Org-Id used to fall through to the caller's first membership instead of
      // failing closed. Treat a named-but-invalid value as a client error.
      const rawOrg = req.headers['x-org-id'] ?? req.query.orgId;
      const orgNamed = rawOrg !== undefined && rawOrg !== null && String(rawOrg).trim() !== '';
      const orgId = orgNamed ? Number(rawOrg) : 0;
      if (orgNamed && (!Number.isInteger(orgId) || orgId < 1))
        return res
          .status(400)
          .json({ error: { code: 'INVALID_ORG_ID', message: 'X-Org-Id must be a positive integer' } });
      let member = null;
      if (orgNamed) {
        member = es.getMember(orgId, req.user.id);
        // An explicitly named organisation the caller does not belong to is a tenant
        // wall, not a re-bootstrap: 404 (no existence leak), never a silent new org.
        if (!member) return notFound(res);
      } else {
        // Default to the caller's first membership.
        for (const m of es.members.values())
          if (m.user_id === Number(req.user.id)) {
            member = m;
            break;
          }
      }
      if (!member) {
        // Bootstrap: an ADMIN without any org gets one automatically so the surface is usable.
        if (req.user.role === 'ADMIN') {
          let org = [...es.organisations.values()].find((o) => o.owner_user_id === Number(req.user.id));
          if (!org) org = es.createOrg({ name: 'Default Organisation', owner_user_id: req.user.id });
          member = es.getMember(org.org_id, req.user.id);
        } else {
          return res.status(403).json({ error: { code: 'NO_TENANT', message: 'no organisation membership' } });
        }
      }
      const role = member.role || perms.PLATFORM_ROLE_DEFAULT[req.user.role] || 'VIEWER';
      req.enterprise = {
        org_id: member.org_id,
        user_id: req.user.id,
        role,
        permissions: perms.effectivePermissions({ role, explicit: member.explicit }),
        via: 'jwt',
      };
      next();
    });
  };
  const need = (permission) => (req, res, next) => {
    if (!req.enterprise) return deny(res);
    const p = req.enterprise.permissions || perms.permissionsForRole(req.enterprise.role);
    if (!p.includes(permission)) return deny(res);
    next();
  };

  // ---- organisations ----
  r.post(
    '/organisations',
    authRequired,
    roles('ADMIN'),
    safe(async (req, res) => {
      const org = es.createOrg({ name: req.body?.name, slug: req.body?.slug, owner_user_id: req.user.id });
      res.status(201).json({ organisation: org });
    })
  );
  r.get('/organisations', resolveTenant, need('org:read'), (req, res) => {
    const org = es.organisations.get(req.enterprise.org_id);
    if (!org) return notFound(res);
    res.json({ organisation: org, role: req.enterprise.role, permissions: req.enterprise.permissions });
  });
  r.get('/organisations/:id', resolveTenant, need('org:read'), (req, res) => {
    const org = es.organisations.get(Number(req.params.id));
    if (!org || org.org_id !== req.enterprise.org_id) return notFound(res);
    res.json({ organisation: org });
  });

  // ---- sites ----
  r.post(
    '/sites',
    resolveTenant,
    need('sites:write'),
    safe(async (req, res) => {
      const { station_id, name, power_cap_kw } = req.body || {};
      try {
        const site = es.addSite({
          org_id: req.enterprise.org_id,
          station_id,
          name,
          power_cap_kw,
          actor: req.enterprise.user_id,
        });
        res.status(201).json({ site });
      } catch (e) {
        res.status(e.status || 422).json({ error: { code: e.code || 'INVALID_SITE', message: e.message } });
      }
    })
  );
  r.get('/sites', resolveTenant, need('sites:read'), (req, res) => {
    res.json({ sites: [...es.sites.values()].filter((s) => s.org_id === req.enterprise.org_id) });
  });
  r.get('/sites/:id', resolveTenant, need('sites:read'), (req, res) => {
    const s = es.getSite(req.enterprise.org_id, req.params.id);
    if (!s) return notFound(res);
    res.json({ site: s });
  });

  // Shared guard for every credential / invitation grant: the requested role must be
  // a known enterprise role and its permission set must be a subset of the caller's.
  const grantError = (req, role, explicit) => {
    const wantRole = String(role || '').toUpperCase();
    if (!perms.isKnownRole(wantRole)) return `unknown role ${wantRole || '(empty)'}`;
    if (explicit != null && !Array.isArray(explicit)) return 'permissions must be an array';
    return perms.grantEscalation({ callerPermissions: req.enterprise.permissions, role: wantRole, explicit });
  };

  // ---- invitations ----
  r.post(
    '/invitations',
    resolveTenant,
    need('org:invitations:manage'),
    safe(async (req, res) => {
      const role = String(req.body?.role || 'VIEWER').toUpperCase();
      const bad = grantError(req, role, null);
      if (bad) return res.status(403).json({ error: { code: 'ESCALATION', message: bad } });
      const inv = es.createInvitation({
        org_id: req.enterprise.org_id,
        email: req.body?.email,
        role,
        invited_by: req.enterprise.user_id,
      });
      res.status(201).json({ invitation: inv });
    })
  );
  r.get('/invitations', resolveTenant, need('org:invitations:manage'), (req, res) => {
    res.json({ invitations: [...es.invitations.values()].filter((i) => i.org_id === req.enterprise.org_id) });
  });

  // ---- RBAC ----
  r.get('/rbac/matrix', resolveTenant, need('rbac:read'), (req, res) => res.json(perms.matrix()));
  r.get('/rbac/me', resolveTenant, (req, res) =>
    res.json({ role: req.enterprise.role, permissions: req.enterprise.permissions, via: req.enterprise.via })
  );

  // ---- API keys ----
  r.post(
    '/api-keys',
    resolveTenant,
    need('api_keys:manage'),
    safe(async (req, res) => {
      const role = String(req.body?.role || req.enterprise.role).toUpperCase();
      const explicit = req.body?.permissions ?? null;
      const bad = grantError(req, role, explicit);
      if (bad) return res.status(403).json({ error: { code: 'ESCALATION', message: bad } });
      const k = es.createApiKey({
        org_id: req.enterprise.org_id,
        name: req.body?.name,
        role,
        permissions: explicit,
        created_by: req.enterprise.user_id,
      });
      res.status(201).json({
        api_key: {
          key_id: k.key_id,
          name: k.name,
          prefix: k.prefix,
          role: k.role,
          key: k.key,
          note: 'store this key now; only its hash is kept at rest',
        },
      });
    })
  );
  r.get('/api-keys', resolveTenant, need('api_keys:manage'), (req, res) => {
    res.json({
      api_keys: [...es.apiKeys.values()]
        .filter((k) => k.org_id === req.enterprise.org_id)
        .map(({ key_hash: _h, ...safe }) => safe),
    });
  });
  r.delete('/api-keys/:id', resolveTenant, need('api_keys:manage'), (req, res) => {
    const k = es.revokeApiKey(req.enterprise.org_id, req.params.id, req.enterprise.user_id);
    if (!k) return notFound(res);
    const { key_hash: _h, ...safe } = k;
    res.json({ api_key: safe, revoked: true });
  });

  // ---- service accounts ----
  r.post(
    '/service-accounts',
    resolveTenant,
    need('service_accounts:manage'),
    safe(async (req, res) => {
      const role = String(req.body?.role || 'VIEWER').toUpperCase();
      const explicit = req.body?.permissions ?? null;
      const bad = grantError(req, role, explicit);
      if (bad) return res.status(403).json({ error: { code: 'ESCALATION', message: bad } });
      const sa = es.createServiceAccount({
        org_id: req.enterprise.org_id,
        name: req.body?.name,
        role,
        permissions: explicit,
        created_by: req.enterprise.user_id,
      });
      res.status(201).json({ service_account: { ...sa, secret_hash: undefined } });
    })
  );
  r.get('/service-accounts', resolveTenant, need('service_accounts:manage'), (req, res) => {
    res.json({
      service_accounts: [...es.serviceAccounts.values()]
        .filter((s) => s.org_id === req.enterprise.org_id)
        .map(({ secret_hash: _h, ...s }) => s),
    });
  });

  // ---- subscriptions / usage / billing ----
  r.get('/subscriptions', resolveTenant, need('billing:read'), (req, res) => {
    const sub = es.subscriptions.get(req.enterprise.org_id);
    if (!sub) return notFound(res);
    res.json({ subscription: sub });
  });
  r.post('/subscriptions', resolveTenant, need('billing:manage'), (req, res) => {
    const sub = es.subscriptions.get(req.enterprise.org_id) || {
      org_id: req.enterprise.org_id,
      created_at: new Date().toISOString(),
    };
    const prev = { plan: sub.plan, status: sub.status };
    Object.assign(sub, {
      plan: String(req.body?.plan || sub.plan || 'STARTER').toUpperCase(),
      status: req.body?.status || sub.status || 'ACTIVE',
    });
    es.subscriptions.set(req.enterprise.org_id, sub);
    try {
      store.auditLog(req.enterprise.user_id, 'ORG_SUBSCRIPTION', req.enterprise.org_id, 'UPDATE', prev, {
        plan: sub.plan,
        status: sub.status,
      });
    } catch {
      /* audit must not break the request */
    }
    res.json({ subscription: sub });
  });
  r.post(
    '/usage',
    resolveTenant,
    need('billing:manage'),
    safe(async (req, res) => {
      const row = es.addUsage({
        org_id: req.enterprise.org_id,
        metric: req.body?.metric,
        quantity: req.body?.quantity,
      });
      res.status(201).json({ usage: row });
    })
  );
  r.get('/usage', resolveTenant, need('billing:read'), (req, res) => {
    res.json({ usage: es.usage.filter((u) => u.org_id === req.enterprise.org_id).slice(-200) });
  });
  r.get('/billing/invoices', resolveTenant, need('billing:read'), (req, res) => {
    res.json({ invoices: [...es.invoices.values()].filter((i) => i.org_id === req.enterprise.org_id) });
  });
  r.post(
    '/billing/invoices',
    resolveTenant,
    need('billing:manage'),
    safe(async (req, res) => {
      // Whitelist accepted fields: org_id is derived from the tenant context only. The
      // old `{ org_id, ...req.body }` spread let a body key override the tenant and
      // inject an invoice row into another organisation's ledger.
      const b = req.body || {};
      const inv = es.recordInvoice({
        period_start: b.period_start,
        period_end: b.period_end,
        subtotal_inr: b.subtotal_inr,
        tax_inr: b.tax_inr,
        currency: b.currency,
        org_id: req.enterprise.org_id,
        actor: req.enterprise.user_id,
      });
      res.status(201).json({ invoice: inv });
    })
  );

  // ---- webhooks ----
  r.post(
    '/webhooks',
    resolveTenant,
    need('webhooks:manage'),
    safe(async (req, res) => {
      const wh = es.createWebhook({
        org_id: req.enterprise.org_id,
        url: req.body?.url,
        events: req.body?.events,
        created_by: req.enterprise.user_id,
      });
      res.status(201).json({ webhook: wh });
    })
  );
  r.get('/webhooks', resolveTenant, need('webhooks:manage'), (req, res) => {
    res.json({
      webhooks: [...es.webhooks.values()]
        .filter((w) => w.org_id === req.enterprise.org_id)
        .map(({ secret: _s, ...w }) => w),
      events: es.webhookEvents.filter((e) => e.org_id === req.enterprise.org_id).slice(-100),
    });
  });
  r.post('/webhooks/:id/test', resolveTenant, need('webhooks:manage'), (req, res) => {
    const wh = es.webhooks.get(Number(req.params.id));
    if (!wh || wh.org_id !== req.enterprise.org_id) return notFound(res);
    const events = es.emitWebhookEvent(
      req.enterprise.org_id,
      'webhook.test',
      { message: 'test delivery' },
      wh.webhook_id
    );
    res.status(201).json({ delivered: events.filter((e) => e.webhook_id === wh.webhook_id) });
  });

  // ---- integrations & exports ----
  r.post(
    '/integrations',
    resolveTenant,
    need('integrations:manage'),
    safe(async (req, res) => {
      const it = es.createIntegration({
        org_id: req.enterprise.org_id,
        kind: req.body?.kind,
        name: req.body?.name,
        config: req.body?.config,
        actor: req.enterprise.user_id,
      });
      res.status(201).json({ integration: it });
    })
  );
  r.get('/integrations', resolveTenant, need('integrations:manage'), (req, res) => {
    res.json({ integrations: [...es.integrations.values()].filter((i) => i.org_id === req.enterprise.org_id) });
  });
  r.post(
    '/exports',
    resolveTenant,
    need('audit:export'),
    safe(async (req, res) => {
      const row = es.createExport({
        org_id: req.enterprise.org_id,
        kind: req.body?.kind,
        from: req.body?.from,
        to: req.body?.to,
        actor: req.enterprise.user_id,
      });
      res.status(201).json({ export: row });
    })
  );
  r.get('/exports', resolveTenant, need('exports:read'), (req, res) => {
    res.json({ exports: [...es.exports.values()].filter((e) => e.org_id === req.enterprise.org_id) });
  });

  // ---- ROI ----
  r.post('/roi', resolveTenant, need('roi:read'), (req, res) => {
    res.json({ roi: computeRoi(req.body || {}) });
  });

  // ---- product analytics (explicit demo/test/production separation) ----
  r.get('/analytics/product', resolveTenant, need('analytics:read'), (req, res) => {
    const siteIds = [...es.sites.values()].filter((s) => s.org_id === req.enterprise.org_id).map((s) => s.station_id);
    // Always pass the array: an organisation with no sites must see zeros, never the
    // platform-wide totals (the old `siteIds.length ? siteIds : null` leaked them).
    res.json({ analytics: productAnalytics(store, { orgSiteIds: siteIds }) });
  });

  // ---- Optimise what-if & manual override (site cap is a hard ceiling) ----
  r.post('/optimise/what-if', resolveTenant, need('optimise:simulate'), (req, res) => {
    const site = es.getSite(req.enterprise.org_id, req.body?.siteId ?? req.body?.site_id);
    if (!site) return notFound(res);
    res.json({
      what_if: whatIf(store, site, {
        requested_kw: req.body?.requested_kw ?? req.body?.requestedKw,
        reason: req.body?.reason,
      }),
    });
  });
  r.post('/optimise/override', resolveTenant, need('optimise:override'), (req, res) => {
    const site = es.getSite(req.enterprise.org_id, req.body?.siteId ?? req.body?.site_id);
    if (!site) return notFound(res);
    const out = manualOverride(store, es, site, {
      requested_kw: req.body?.requested_kw ?? req.body?.requestedKw,
      reason: req.body?.reason,
      actor: req.enterprise.user_id,
    });
    if (!out.ok)
      return res.status(422).json({ error: { code: 'INVALID_OVERRIDE', message: out.error }, what_if: out.sim });
    res.status(201).json({
      override: out.override,
      what_if: whatIf(store, site, {
        requested_kw: req.body?.requested_kw ?? req.body?.requestedKw,
        reason: req.body?.reason,
      }),
    });
  });

  return r;
};
