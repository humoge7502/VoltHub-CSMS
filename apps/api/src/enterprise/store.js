// Enterprise in-memory store attached to the global VoltHub store (local mode).
// Production persistence uses db/oracle/V013__enterprise_tenancy.sql and
// db/timescale/T005__enterprise_analytics.sql through the adapter hooks below.
'use strict';
const crypto = require('crypto');

function sha256(v) {
  return crypto.createHash('sha256').update(String(v)).digest('hex');
}

function createEnterpriseStore(coreStore) {
  const es = {
    _adapter: coreStore?.enterpriseAdapter || null, // { persist?(collection, row), load?(collection) }
    seq: {
      org: 0,
      member: 0,
      site: 0,
      invitation: 0,
      apiKey: 0,
      serviceAccount: 0,
      webhook: 0,
      event: 0,
      invoice: 0,
      export: 0,
      override: 0,
      integration: 0,
    },
    organisations: new Map(),
    members: new Map(), // `${orgId}:${userId}` -> member
    sites: new Map(), // siteId -> { site_id, org_id, station_id, name, power_cap_kw }
    invitations: new Map(),
    apiKeys: new Map(), // key_id -> { key_id, org_id, name, prefix, key_hash, role, permissions, status, ... }
    serviceAccounts: new Map(),
    subscriptions: new Map(), // org_id -> subscription
    usage: [], // { org_id, metric, quantity, ts }
    invoices: new Map(),
    webhooks: new Map(), // webhook_id -> { webhook_id, org_id, url, secret, events, active }
    webhookEvents: [], // { event_id, org_id, webhook_id, event, payload, signature, status, ts }
    integrations: new Map(),
    exports: new Map(),
    overrides: [], // { override_id, org_id, site_id, requested_kw, applied_kw, allowed, reason, ts }
    demoProductionSeparated: true,
  };
  const persist = (collection, row) => {
    try {
      es._adapter?.persist?.(collection, row);
    } catch {
      /* adapter failures must not break local request path */
    }
  };
  // Every enterprise mutation lands in the platform audit trail (the module exposes
  // audit:read / audit:export and THREAT-MODEL §2 says admin actions are audited).
  // The principal is the platform user id; API-key callers have no user id, so those
  // rows carry actor_user_id NULL (documented residual — the key's last_used_at and
  // created_by remain attributable; a key-tagged actor is a follow-up).
  const audit = (actor, entity, id, action, prev, next) => {
    try {
      coreStore?.auditLog?.(actor ?? null, entity, id, action, prev ?? null, next ?? null);
    } catch {
      /* audit failures must not break the request path */
    }
  };

  es.createOrg = ({ name, slug, owner_user_id }) => {
    const org_id = ++es.seq.org;
    const base = String(slug || `org-${org_id}`)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .slice(0, 60);
    // slug is UNIQUE in V013; the local store must agree, otherwise a duplicate
    // that Oracle rejects would look like a successful create in local mode.
    let unique = base;
    for (let n = 2; [...es.organisations.values()].some((o) => o.slug === unique); n++) unique = `${base}-${n}`;
    const row = {
      org_id,
      name: String(name || 'Organisation').slice(0, 120),
      slug: unique,
      owner_user_id: owner_user_id != null ? Number(owner_user_id) : null,
      created_at: new Date().toISOString(),
    };
    es.organisations.set(org_id, row);
    es.subscriptions.set(org_id, {
      org_id,
      plan: 'STARTER',
      status: 'ACTIVE',
      sites_limit: 1,
      seats_limit: 5,
      created_at: row.created_at,
    });
    if (row.owner_user_id != null) {
      es.upsertMember({ org_id, user_id: row.owner_user_id, role: 'OWNER' });
    }
    persist('organisations', row);
    audit(row.owner_user_id, 'ORGANISATION', org_id, 'CREATE', null, { name: row.name, slug: row.slug });
    return row;
  };

  es.upsertMember = ({ org_id, user_id, role = 'VIEWER', explicit = null, invited_by = null }) => {
    const key = `${Number(org_id)}:${Number(user_id)}`;
    const row = {
      member_id: ++es.seq.member,
      org_id: Number(org_id),
      user_id: Number(user_id),
      role: String(role).toUpperCase(),
      explicit: Array.isArray(explicit) ? explicit : null,
      invited_by: invited_by != null ? Number(invited_by) : null,
      status: 'ACTIVE',
      created_at: new Date().toISOString(),
    };
    es.members.set(key, row);
    persist('members', row);
    return row;
  };

  es.getMember = (org_id, user_id) => es.members.get(`${Number(org_id)}:${Number(user_id)}`) || null;

  es.addSite = ({ org_id, station_id, name, power_cap_kw, actor = null }) => {
    const site_id = ++es.seq.site;
    const cap = Number(power_cap_kw);
    const stId = Number(station_id);
    if (!Number.isInteger(stId) || stId < 1) {
      const e = new Error('station_id is required and must be a positive integer');
      e.code = 'INVALID_STATION';
      e.status = 422;
      throw e;
    }
    // V013 has fk_site_station + ck_site_cap; the local store must reject the same
    // inputs Oracle would, otherwise a site that cannot exist durably is accepted.
    if (coreStore?.stations && coreStore.stations.size && !coreStore.stations.has(stId)) {
      const e = new Error(`unknown station ${stId}`);
      e.code = 'STATION_NOT_FOUND';
      e.status = 422;
      throw e;
    }
    if (!Number.isFinite(cap) || cap <= 0) {
      const e = new Error('power_cap_kw must be a finite number > 0');
      e.code = 'INVALID_CAP';
      e.status = 422;
      throw e;
    }
    // One station belongs to one site (V013/V014 unique constraint on org_site.station_id).
    // Without this check a second tenant could bind someone else's station and read its
    // analytics (productAnalytics scopes by the site table).
    const claimed = [...es.sites.values()].find((s) => Number(s.station_id) === stId);
    if (claimed) {
      const e = new Error(
        Number(claimed.org_id) === Number(org_id)
          ? `station ${stId} already has a site in this organisation`
          : `station ${stId} is already bound to another organisation`
      );
      e.code = 'STATION_CLAIMED';
      e.status = 409;
      throw e;
    }
    const row = {
      site_id,
      org_id: Number(org_id),
      station_id: stId,
      name: String(name || `Site ${site_id}`),
      power_cap_kw: cap,
      created_at: new Date().toISOString(),
    };
    es.sites.set(site_id, row);
    persist('sites', row);
    audit(actor, 'ORG_SITE', site_id, 'CREATE', null, { station_id: stId, power_cap_kw: cap });
    return row;
  };

  es.getSite = (org_id, site_id) => {
    const s = es.sites.get(Number(site_id));
    return s && s.org_id === Number(org_id) ? s : null;
  };

  es.createInvitation = ({ org_id, email, role = 'VIEWER', invited_by }) => {
    const inv_id = ++es.seq.invitation;
    const token = crypto.randomBytes(16).toString('hex');
    const row = {
      invitation_id: inv_id,
      org_id: Number(org_id),
      email: String(email || '').toLowerCase(),
      role: String(role).toUpperCase(),
      token_hash: sha256(token),
      status: 'PENDING',
      invited_by: invited_by ?? null,
      created_at: new Date().toISOString(),
    };
    es.invitations.set(inv_id, row);
    persist('invitations', row);
    audit(invited_by, 'ORG_INVITATION', inv_id, 'CREATE', null, { email: row.email, role: row.role });
    return { ...row, token };
  };

  es.createApiKey = ({ org_id, name, role = 'VIEWER', permissions = null, created_by }) => {
    const key_id = ++es.seq.apiKey;
    const raw = `vh_live_${crypto.randomBytes(24).toString('hex')}`;
    const prefix = raw.slice(0, 14);
    const row = {
      key_id,
      org_id: Number(org_id),
      name: String(name || `Key ${key_id}`).slice(0, 80),
      prefix,
      key_hash: sha256(raw),
      role: String(role).toUpperCase(),
      permissions: Array.isArray(permissions) ? permissions : null,
      status: 'ACTIVE',
      created_by: created_by ?? null,
      created_at: new Date().toISOString(),
      last_used_at: null,
      revoked_at: null,
    };
    es.apiKeys.set(key_id, row);
    persist('api_keys', row);
    audit(created_by, 'API_KEY', key_id, 'CREATE', null, { name: row.name, role: row.role, prefix });
    return { ...row, key: raw };
  };

  es.findApiKeyByRaw = (raw) => {
    const h = sha256(raw);
    for (const k of es.apiKeys.values()) {
      if (k.status === 'ACTIVE' && k.key_hash === h) return k;
    }
    return null;
  };

  es.revokeApiKey = (org_id, key_id, actor = null) => {
    const k = es.apiKeys.get(Number(key_id));
    if (!k || k.org_id !== Number(org_id)) return null;
    k.status = 'REVOKED';
    k.revoked_at = new Date().toISOString();
    persist('api_keys', k);
    audit(actor, 'API_KEY', k.key_id, 'REVOKE', null, { prefix: k.prefix });
    return k;
  };

  es.createServiceAccount = ({ org_id, name, role = 'VIEWER', permissions = null, created_by }) => {
    const sa_id = ++es.seq.serviceAccount;
    const raw = `vh_sa_${crypto.randomBytes(24).toString('hex')}`;
    const row = {
      service_account_id: sa_id,
      org_id: Number(org_id),
      name: String(name || `SA ${sa_id}`).slice(0, 80),
      client_id: `sa_${sa_id}_${crypto.randomBytes(4).toString('hex')}`,
      secret_hash: sha256(raw),
      prefix: raw.slice(0, 10),
      role: String(role).toUpperCase(),
      permissions: Array.isArray(permissions) ? permissions : null,
      status: 'ACTIVE',
      created_by: created_by ?? null,
      created_at: new Date().toISOString(),
    };
    es.serviceAccounts.set(sa_id, row);
    persist('service_accounts', row);
    audit(created_by, 'SERVICE_ACCOUNT', sa_id, 'CREATE', null, { name: row.name, role: row.role });
    return { ...row, secret: raw };
  };

  es.createWebhook = ({ org_id, url, events = ['*'], secret = null, created_by = null }) => {
    const webhook_id = ++es.seq.webhook;
    const row = {
      webhook_id,
      org_id: Number(org_id),
      url: String(url || '').slice(0, 500),
      events: Array.isArray(events) && events.length ? events : ['*'],
      secret: secret || `whsec_${crypto.randomBytes(24).toString('hex')}`,
      active: true,
      created_at: new Date().toISOString(),
    };
    es.webhooks.set(webhook_id, row);
    persist('webhooks', row);
    audit(created_by, 'WEBHOOK', webhook_id, 'CREATE', null, { url: row.url, events: row.events });
    return row;
  };

  es.signWebhook = (secret, body) =>
    `sha256=${crypto
      .createHmac('sha256', String(secret))
      .update(typeof body === 'string' ? body : JSON.stringify(body))
      .digest('hex')}`;

  es.emitWebhookEvent = (org_id, event, payload, onlyWebhookId = null) => {
    const ts = new Date().toISOString();
    const out = [];
    for (const wh of es.webhooks.values()) {
      if (wh.org_id !== Number(org_id) || !wh.active) continue;
      if (onlyWebhookId != null && wh.webhook_id !== Number(onlyWebhookId)) continue;
      if (!wh.events.includes('*') && !wh.events.includes(event)) continue;
      const body = { event, org_id: Number(org_id), payload, ts };
      const raw = JSON.stringify(body);
      const row = {
        event_id: ++es.seq.event,
        org_id: Number(org_id),
        webhook_id: wh.webhook_id,
        event,
        payload,
        body_sha256: sha256(raw),
        signature: es.signWebhook(wh.secret, raw),
        status: 'QUEUED',
        created_at: ts,
      };
      es.webhookEvents.push(row);
      // Bounded log: /webhooks/:id/test used to grow this without limit (memory DoS).
      if (es.webhookEvents.length > 5000) es.webhookEvents.splice(0, es.webhookEvents.length - 5000);
      out.push(row);
    }
    return out;
  };

  es.addUsage = ({ org_id, metric, quantity, ts }) => {
    const m = typeof metric === 'string' ? metric.trim() : '';
    const q = Number(quantity);
    if (!m || m.length > 64) {
      const e = new Error('metric must be a non-empty string of at most 64 chars');
      e.code = 'INVALID_METRIC';
      e.status = 422;
      throw e;
    }
    if (!Number.isFinite(q) || q < 0) {
      const e = new Error('quantity must be a finite number >= 0');
      e.code = 'INVALID_QUANTITY';
      e.status = 422;
      throw e;
    }
    const row = {
      org_id: Number(org_id),
      metric: m,
      quantity: q,
      ts: ts || new Date().toISOString(),
    };
    es.usage.push(row);
    if (es.usage.length > 10000) es.usage.shift();
    return row;
  };

  es.recordInvoice = ({
    org_id,
    period_start,
    period_end,
    subtotal_inr,
    tax_inr = 0,
    currency = 'INR',
    actor = null,
  }) => {
    const sub = Number(subtotal_inr);
    const tax = Number(tax_inr);
    if (!Number.isFinite(sub) || sub < 0 || !Number.isFinite(tax) || tax < 0) {
      const e = new Error('subtotal_inr and tax_inr must be finite numbers >= 0');
      e.code = 'INVALID_AMOUNT';
      e.status = 422;
      throw e;
    }
    const invoice_id = ++es.seq.invoice;
    const row = {
      invoice_id,
      org_id: Number(org_id),
      period_start,
      period_end,
      subtotal_inr: sub,
      tax_inr: tax,
      total_inr: Math.round((sub + tax) * 100) / 100,
      currency,
      status: 'DUE',
      created_at: new Date().toISOString(),
    };
    es.invoices.set(invoice_id, row);
    persist('invoices', row);
    audit(actor, 'INVOICE', invoice_id, 'CREATE', null, { total_inr: row.total_inr, currency });
    return row;
  };

  es.createIntegration = ({ org_id, kind, name, config, actor = null }) => {
    const id = ++es.seq.integration;
    const row = {
      integration_id: `int_${id}`,
      org_id: Number(org_id),
      kind: String(kind || 'tariff'),
      name: String(name || 'Integration'),
      config: config || {},
      status: 'CONNECTED',
      created_at: new Date().toISOString(),
    };
    es.integrations.set(row.integration_id, row);
    persist('integrations', row);
    audit(actor, 'INTEGRATION', row.integration_id, 'CREATE', null, { kind: row.kind, name: row.name });
    return row;
  };

  es.createExport = ({ org_id, kind, from, to, actor = null }) => {
    const id = ++es.seq.export;
    const row = {
      export_id: `exp_${id}`,
      org_id: Number(org_id),
      kind: kind || 'audit',
      from: from || null,
      to: to || null,
      status: 'READY',
      format: 'json',
      created_at: new Date().toISOString(),
    };
    es.exports.set(row.export_id, row);
    persist('exports', row);
    audit(actor, 'EXPORT', row.export_id, 'CREATE', null, { kind: row.kind });
    return row;
  };

  return es;
}

function attachEnterpriseStore(coreStore) {
  if (!coreStore.enterprise) coreStore.enterprise = createEnterpriseStore(coreStore);
  return coreStore.enterprise;
}

module.exports = { createEnterpriseStore, attachEnterpriseStore, sha256 };
