'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, PageHead, PageState, Pill } from '../../lib/ui';
import { entApi, errText, useTenant } from '../../lib/enterprise';

const SAMPLE_VEHICLES = [
  { id: 'V1', arriveHour: 18, deadlineHour: 23, energyKwh: 18, maxKw: 22 },
  { id: 'V2', arriveHour: 19, deadlineHour: 23, energyKwh: 12, maxKw: 11 },
];

export default function OptimisePage() {
  const tenant = useTenant();
  const [sites, setSites] = useState([]);
  const [siteId, setSiteId] = useState('');
  const [reqKw, setReqKw] = useState('40');
  const [reason, setReason] = useState('operator manual override');
  const [sim, setSim] = useState(null);
  const [overrideRow, setOverrideRow] = useState(null);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);

  // Advisory AI optimizer panel state (POST /ai/optimize — deterministic LP).
  const [stationId, setStationId] = useState('');
  const [stations, setStations] = useState([]);
  const [lpOut, setLpOut] = useState(null);
  const [lpErr, setLpErr] = useState('');
  const [lpBusy, setLpBusy] = useState(false);

  const loadSites = useCallback(async () => {
    if (tenant.loading) return;
    try {
      const j = await entApi('/sites');
      setSites(j.sites || []);
      setSiteId((cur) => cur || (j.sites?.[0] ? String(j.sites[0].site_id) : ''));
    } catch (e) {
      setErr(errText(e));
    }
  }, [tenant.loading]);

  useEffect(() => {
    if (!tenant.loading && !tenant.error) loadSites();
  }, [tenant.loading, tenant.error, loadSites]);

  useEffect(() => {
    api('/stations')
      .then((j) => {
        setStations(j.stations || []);
        setStationId((c) => c || (j.stations?.[0] ? String(j.stations[0].station_id) : ''));
      })
      .catch(() => {});
  }, []);

  const runWhatIf = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setOk('');
    setOverrideRow(null);
    try {
      const j = await entApi('/optimise/what-if', {
        method: 'POST',
        body: JSON.stringify({ siteId: Number(siteId), requested_kw: Number(reqKw), reason }),
      });
      setSim(j.what_if);
    } catch (ex) {
      setErr(errText(ex));
    } finally {
      setBusy(false);
    }
  };

  const applyOverride = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setOk('');
    try {
      const j = await entApi('/optimise/override', {
        method: 'POST',
        body: JSON.stringify({ siteId: Number(siteId), requested_kw: Number(reqKw), reason }),
      });
      setOverrideRow(j.override);
      setSim(j.what_if);
      setOk(
        `Override #${j.override.override_id} recorded — applied ${j.override.applied_kw} kW against cap ${j.override.cap_kw} kW.`
      );
    } catch (ex) {
      setErr(errText(ex));
      if (ex.what_if) setSim(ex.what_if);
    } finally {
      setBusy(false);
    }
  };

  const runLp = async (e) => {
    e.preventDefault();
    setLpBusy(true);
    setLpErr('');
    setLpOut(null);
    try {
      const j = await api('/ai/optimize', {
        method: 'POST',
        body: JSON.stringify({
          stationId: Number(stationId),
          windowHours: 24,
          vehicles: SAMPLE_VEHICLES,
        }),
      });
      setLpOut(j);
    } catch (ex) {
      setLpErr(errText(ex));
    } finally {
      setLpBusy(false);
    }
  };

  const canSimulate = tenant.granted('optimise:simulate');
  const canOverride = tenant.granted('optimise:override');

  return (
    <div className="wrap">
      <PageHead
        eyebrow="ENTERPRISE · OPTIMISE · SIMULATION VS LIVE"
        title="Optimise"
        lede="What-if power requests are simulations against the configured site cap. Manual overrides are recorded actions and can never exceed the cap — the engine clamps and explains why."
      />
      <div className="card" role="note" style={{ marginBottom: 'var(--sp-4)' }}>
        <div className="micro">SIMULATED VS LIVE</div>
        <p style={{ color: 'var(--tx2)', fontSize: 13, margin: '6px 0 0' }}>
          What-if runs are <b>simulated</b> (no state change). Manual override writes an override record (<b>audited</b>
          ) and applies the clamped kW value. The deterministic LP below is an <b>advisory plan</b> — it never actuates
          hardware.
        </p>
      </div>
      <PageState loading={tenant.loading} error={tenant.error} onRetry={tenant.reload}>
        {ok && (
          <p className="okmsg" role="status">
            {ok}
          </p>
        )}
        {err && (
          <p className="err" role="alert">
            {err}
          </p>
        )}
        {!sites.length ? (
          <div className="card" style={{ marginTop: 'var(--sp-3)' }}>
            <h2 style={{ fontSize: '1rem' }}>No sites yet</h2>
            <p style={{ color: 'var(--tx2)', fontSize: 13 }}>
              Optimise is scoped to an organisation site with a power cap. Add one on the Organisations page first — the
              API returns 404 for unknown sites by design.
            </p>
            <Link href="/orgs" className="btn" style={{ marginTop: 'var(--sp-2)' }}>
              Go to Organisations
            </Link>
          </div>
        ) : (
          <div className="two" style={{ marginTop: 'var(--sp-3)' }}>
            <section className="card">
              <div className="sec-h" style={{ marginBottom: 'var(--sp-3)' }}>
                <h2 style={{ fontSize: '1rem' }}>What-if simulation</h2>
                <p>POST /optimise/what-if · optimise:simulate</p>
              </div>
              <form className="fieldrow" onSubmit={runWhatIf} style={{ alignItems: 'end' }}>
                <label className="f" style={{ flex: '1 1 200px' }}>
                  Site
                  <select value={siteId} onChange={(e) => setSiteId(e.target.value)} required>
                    {sites.map((s) => (
                      <option key={s.site_id} value={s.site_id}>
                        #{s.site_id} · {s.name} · cap {s.power_cap_kw} kW
                      </option>
                    ))}
                  </select>
                </label>
                <label className="f" style={{ flex: '0 1 140px' }}>
                  Requested kW
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={reqKw}
                    onChange={(e) => setReqKw(e.target.value)}
                    required
                  />
                </label>
                <label className="f" style={{ flex: '1 1 200px' }}>
                  Reason
                  <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={120} />
                </label>
                <button className="btn pri" type="submit" disabled={busy || !canSimulate}>
                  Simulate
                </button>
              </form>
              {!canSimulate && <p className="micro">optimise:simulate permission required.</p>}
              {sim && (
                <div style={{ marginTop: 'var(--sp-3)' }}>
                  <dl className="kv">
                    <dt>Allowed</dt>
                    <dd>
                      <Pill s={sim.allowed ? 'AVAILABLE' : 'DUE'} />
                    </dd>
                    <dt>Requested</dt>
                    <dd className="num">{sim.requested_kw} kW</dd>
                    <dt>Site cap</dt>
                    <dd className="num">{sim.cap_kw} kW</dd>
                    <dt>Applied</dt>
                    <dd className="num">{sim.applied_kw} kW</dd>
                    <dt>Headroom</dt>
                    <dd className="num">{sim.headroom_kw != null ? `${sim.headroom_kw} kW` : '—'}</dd>
                    <dt>Explanation</dt>
                    <dd className="num" style={{ fontFamily: 'inherit' }}>
                      {sim.explanation}
                    </dd>
                  </dl>
                </div>
              )}
              <hr style={{ border: 0, borderTop: '1px solid var(--hair)', margin: 'var(--sp-4) 0' }} />
              <div className="sec-h" style={{ marginBottom: 'var(--sp-3)' }}>
                <h2 style={{ fontSize: '1rem' }}>Manual override (recorded)</h2>
                <p>POST /optimise/override · optimise:override</p>
              </div>
              <form className="fieldrow" onSubmit={applyOverride}>
                <div className="micro" style={{ flex: '1 1 100%' }}>
                  Applies the same clamp rules and writes an audited override row ({reqKw} kW against site cap).
                </div>
                <button className="btn" type="submit" disabled={busy || !canOverride || !siteId}>
                  Record manual override
                </button>
              </form>
              {!canOverride && <p className="micro">optimise:override permission required.</p>}
              {overrideRow && (
                <dl className="kv">
                  <dt>Override ID</dt>
                  <dd className="num">#{overrideRow.override_id}</dd>
                  <dt>Applied</dt>
                  <dd className="num">{overrideRow.applied_kw} kW</dd>
                  <dt>Cap</dt>
                  <dd className="num">{overrideRow.cap_kw} kW</dd>
                  <dt>Explanation</dt>
                  <dd style={{ fontFamily: 'inherit' }}>{overrideRow.explanation}</dd>
                </dl>
              )}
            </section>

            <section className="card hl">
              <div className="sec-h" style={{ marginBottom: 'var(--sp-3)' }}>
                <h2 style={{ fontSize: '1rem' }}>Schedule explanation (advisory LP)</h2>
                <p>POST /ai/optimize · deterministic solver, advisory only</p>
              </div>
              <form className="fieldrow" onSubmit={runLp}>
                <label className="f" style={{ flex: '1 1 100%' }}>
                  Station
                  <select value={stationId} onChange={(e) => setStationId(e.target.value)} required>
                    <option value="">Select a station…</option>
                    {stations.map((s) => (
                      <option key={s.station_id} value={s.station_id}>
                        #{s.station_id} · {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="btn pri" type="submit" disabled={lpBusy || !stationId}>
                  {lpBusy ? 'Solving…' : 'Run 24 h plan'}
                </button>
              </form>
              <p className="micro" style={{ marginTop: 'var(--sp-2)' }}>
                Uses 2 sample vehicles (
                {SAMPLE_VEHICLES.map((v) => `${v.id}: ${v.energyKwh} kWh by h${v.deadlineHour}`).join(', ')}). Advisory
                plan only — never actuates chargers.
              </p>
              {lpErr && (
                <p className="err" role="alert" style={{ marginTop: 'var(--sp-2)' }}>
                  {lpErr}
                </p>
              )}
              {lpOut && (
                <div style={{ marginTop: 'var(--sp-3)' }}>
                  {lpOut.feasible ? (
                    <>
                      <dl className="kv">
                        <dt>Feasible</dt>
                        <dd>
                          <Pill s="AVAILABLE" />
                        </dd>
                        <dt>Objective cost</dt>
                        <dd className="num">{lpOut.objective_cost}</dd>
                        <dt>Cap constraint</dt>
                        <dd className="num">
                          {lpOut.constraints?.station_power_cap_kw} kW over {lpOut.constraints?.window_hours} h
                        </dd>
                      </dl>
                      <div className="tscroll" style={{ marginTop: 'var(--sp-3)' }}>
                        <table className="t">
                          <caption className="micro" style={{ textAlign: 'left', paddingBottom: 8 }}>
                            Delivered energy per vehicle
                          </caption>
                          <thead>
                            <tr>
                              <th scope="col">Vehicle</th>
                              <th scope="col">Delivered kWh</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.entries(lpOut.delivered_kwh || {}).map(([k, v]) => (
                              <tr key={k}>
                                <td>{k}</td>
                                <td className="n">{v}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    <p className="err" role="alert">
                      Infeasible: {lpOut.reason || 'demand exceeds station power cap or time window'}
                    </p>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </PageState>
    </div>
  );
}
