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

  es.addSite = ({ org_id, station_id, name, power_cap_kw }) => {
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
    return { ...row, key: raw };
  };

  es.findApiKeyByRaw = (raw) => {
    const h = sha256(raw);
    for (const k of es.apiKeys.values()) {
      if (k.status === 'ACTIVE' && k.key_hash === h) return k;
    }
    return null;
  };

  es.revokeApiKey = (org_id, key_id) => {
    const k = es.apiKeys.get(Number(key_id));
    if (!k || k.org_id !== Number(org_id)) return null;
    k.status = 'REVOKED';
    k.revoked_at = new Date().toISOString();
    persist('api_keys', k);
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
    return { ...row, secret: raw };
  };

  es.createWebhook = ({ org_id, url, events = ['*'], secret = null }) => {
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
    return row;
  };

  es.signWebhook = (secret, body) =>
    `sha256=${crypto
      .createHmac('sha256', String(secret))
      .update(typeof body === 'string' ? body : JSON.stringify(body))
      .digest('hex')}`;

  es.emitWebhookEvent = (org_id, event, payload) => {
    const ts = new Date().toISOString();
    const out = [];
    for (const wh of es.webhooks.values()) {
      if (wh.org_id !== Number(org_id) || !wh.active) continue;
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
      out.push(row);
    }
    return out;
  };

  es.addUsage = ({ org_id, metric, quantity, ts }) => {
    const row = {
      org_id: Number(org_id),
      metric: String(metric),
      quantity: Number(quantity) || 0,
      ts: ts || new Date().toISOString(),
    };
    es.usage.push(row);
    if (es.usage.length > 10000) es.usage.shift();
    return row;
  };

  es.recordInvoice = ({ org_id, period_start, period_end, subtotal_inr, tax_inr = 0, currency = 'INR' }) => {
    const invoice_id = ++es.seq.invoice;
    const row = {
      invoice_id,
      org_id: Number(org_id),
      period_start,
      period_end,
      subtotal_inr,
      tax_inr,
      total_inr: Math.round((Number(subtotal_inr) + Number(tax_inr)) * 100) / 100,
      currency,
      status: 'DUE',
      created_at: new Date().toISOString(),
    };
    es.invoices.set(invoice_id, row);
    persist('invoices', row);
    return row;
  };

  es.createIntegration = ({ org_id, kind, name, config }) => {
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
    return row;
  };

  es.createExport = ({ org_id, kind, from, to }) => {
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
    return row;
  };

  return es;
}

function attachEnterpriseStore(coreStore) {
  if (!coreStore.enterprise) coreStore.enterprise = createEnterpriseStore(coreStore);
  return coreStore.enterprise;
}

module.exports = { createEnterpriseStore, attachEnterpriseStore, sha256 };
