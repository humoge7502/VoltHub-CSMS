// Enterprise engines: ROI (transparent, no double-counting), product analytics
// (explicit demo/test/production separation), and Optimise what-if + manual override
// (hard site power cap, deterministic explanation).
'use strict';

function round2(v) {
  return Math.round((Number(v) + Number.EPSILON) * 100) / 100;
}

function computeRoi({
  baseline_kwh = 0,
  optimised_kwh = 0,
  tariff_inr_per_kwh = 9,
  baseline_cost_inr = null,
  optimised_cost_inr = null,
  hardware_cost_inr = 0,
  discount_rate = 0,
  period_months = 12,
} = {}) {
  const baseKwh = Number(baseline_kwh) || 0;
  const optKwh = Number(optimised_kwh) || 0;
  const tariff = Number(tariff_inr_per_kwh) || 0;
  // A non-finite override must not poison every downstream figure into NaN.
  const numOr = (v, fallback) => (v != null && Number.isFinite(Number(v)) ? Number(v) : fallback);
  const baseCost = round2(numOr(baseline_cost_inr, baseKwh * tariff));
  const optCost = round2(numOr(optimised_cost_inr, optKwh * tariff));
  const energySavings = round2(Math.max(0, baseCost - optCost));
  // Explicitly: only ONE benefit stream is counted (energy arbitrage / efficiency).
  // No additional demand-charge, carbon, or uptime credit is added unless separately
  // provided — preventing double-counting the same kWh delta.
  const extraBenefit = 0;
  const monthlyNet = round2(energySavings + extraBenefit);
  const months = Math.max(1, Math.min(120, Number(period_months) || 12));
  const totalNet = round2(monthlyNet * months);
  const capex = numOr(hardware_cost_inr, 0);
  const simplePaybackMonths = monthlyNet > 0 ? round2(capex / monthlyNet) : null;
  const roiPercent = capex > 0 ? round2(((totalNet - capex) / capex) * 100) : null;
  const npv = (() => {
    const r = Number(discount_rate) / 100;
    if (!r) return round2(totalNet - capex);
    let v = -capex;
    for (let m = 1; m <= months; m++) v += monthlyNet / Math.pow(1 + r / 12, m);
    return round2(v);
  })();
  return {
    assumptions: {
      tariff_inr_per_kwh: tariff,
      period_months: months,
      hardware_cost_inr: capex,
      discount_rate_percent: Number(discount_rate) || 0,
      double_counting_guard: 'single energy-cost delta; extraBenefit fixed at 0',
    },
    inputs: {
      baseline_kwh: baseKwh,
      optimised_kwh: optKwh,
      baseline_cost_inr: round2(baseCost),
      optimised_cost_inr: round2(optCost),
    },
    savings: {
      energy_cost_savings_inr: energySavings,
      extra_benefit_inr: extraBenefit,
      monthly_net_inr: monthlyNet,
      total_period_net_inr: totalNet,
      npv_inr: npv,
    },
    payback_months: simplePaybackMonths,
    roi_percent: roiPercent,
    verified: false,
    note: 'Transparent planning estimate from supplied inputs; not a billed ledger value.',
  };
}

function productAnalytics(store, { orgSiteIds = [] } = {}) {
  // Explicit count buckets: never merge demo, test, and production into one number.
  // Tenant scoping is STRICT: an organisation with no sites sees zeros, never the
  // platform-wide totals. `orgSiteIds` is always an array (possibly empty); an
  // empty scope means "no stations belong to this org".
  const scoped = new Set((Array.isArray(orgSiteIds) ? orgSiteIds : []).map(Number).filter(Number.isFinite));
  const stationForSession = (s) => {
    const cp = store.cps?.get?.(Number(String(s.connector_ref || '').split(':')[0]));
    return cp ? Number(cp.station_id) : null;
  };
  const sessions = [...(store.sessions?.values?.() || [])].filter((s) => {
    const st = stationForSession(s);
    return st != null && scoped.has(st);
  });
  const demo = { sessions: 0, energy_kwh: 0, users: 0 };
  const test = { sessions: 0, energy_kwh: 0, users: 0 };
  const production = { sessions: 0, energy_kwh: 0, users: 0 };
  const seenUsers = { demo: new Set(), test: new Set(), production: new Set() };
  for (const s of sessions) {
    const env = String(s.environment || s.env || 'production').toLowerCase();
    const key = env.includes('demo') ? 'demo' : env.includes('test') ? 'test' : 'production';
    const bucket = { demo, test, production }[key];
    bucket.sessions++;
    const kwh = Math.max(0, (Number(s.end_meter_kwh) || 0) - (Number(s.start_meter_kwh) || 0));
    bucket.energy_kwh = round2(bucket.energy_kwh + kwh);
    // Users are counted from the scoped sessions themselves — never from a global
    // email scan, which would count other organisations' accounts.
    if (s.user_id != null) seenUsers[key].add(Number(s.user_id));
  }
  demo.users = seenUsers.demo.size;
  test.users = seenUsers.test.size;
  production.users = seenUsers.production.size;
  const stations = [...(store.stations?.values?.() || [])];
  return {
    separation: 'demo / test / production are reported independently and never summed',
    scoped_stations: stations.filter((st) => scoped.has(Number(st.station_id))).length,
    demo,
    test,
    production,
    totals_excluding_demo_and_test: { sessions: production.sessions, energy_kwh: production.energy_kwh },
  };
}

function siteCapFor(store, site) {
  const liveCap = store.siteCapKw ? store.siteCapKw(site.station_id) : Infinity;
  const cap = Math.min(Number(site.power_cap_kw) || Infinity, Number.isFinite(liveCap) ? liveCap : Infinity);
  return Number.isFinite(cap) ? cap : Number(site.power_cap_kw) || 100;
}

function whatIf(store, site, { requested_kw = 0, reason = 'simulation' } = {}) {
  const cap = siteCapFor(store, site);
  const requested = Number(requested_kw);
  if (!Number.isFinite(requested) || requested < 0) {
    return {
      allowed: false,
      cap_kw: cap,
      requested_kw: requested,
      applied_kw: 0,
      explanation: 'requested_kw must be a finite number >= 0',
    };
  }
  const applied = Math.min(requested, cap);
  const allowed = requested <= cap;
  return {
    allowed,
    cap_kw: cap,
    requested_kw: requested,
    applied_kw: applied,
    headroom_kw: round2(Math.max(0, cap - applied)),
    explanation: allowed
      ? `requested ${requested} kW fits within site cap ${cap} kW; applied ${applied} kW`
      : `requested ${requested} kW exceeds site cap ${cap} kW; clamped to ${applied} kW (cap never exceeded)`,
    reason: String(reason).slice(0, 120),
  };
}

function manualOverride(store, es, site, { requested_kw = 0, reason = 'manual override', actor = null } = {}) {
  const sim = whatIf(store, site, { requested_kw, reason });
  if (!Number.isFinite(Number(requested_kw)) || Number(requested_kw) < 0)
    return { ok: false, status: 422, error: sim.explanation, sim };
  const row = {
    override_id: ++es.seq.override,
    org_id: site.org_id,
    site_id: site.site_id,
    requested_kw: Number(requested_kw),
    cap_kw: sim.cap_kw,
    applied_kw: sim.applied_kw,
    allowed: sim.allowed,
    reason: String(reason).slice(0, 200),
    actor,
    explanation: sim.explanation,
    created_at: new Date().toISOString(),
  };
  es.overrides.push(row);
  if (es.overrides.length > 5000) es.overrides.splice(0, es.overrides.length - 5000);
  try {
    store?.auditLog?.(actor ?? null, 'OPTIMISE_OVERRIDE', row.override_id, 'CREATE', null, {
      org_id: row.org_id,
      site_id: row.site_id,
      requested_kw: row.requested_kw,
      applied_kw: row.applied_kw,
      cap_kw: row.cap_kw,
    });
  } catch {
    /* audit failures must not break the override */
  }
  return { ok: true, override: row };
}

module.exports = { computeRoi, productAnalytics, siteCapFor, whatIf, manualOverride, round2 };
