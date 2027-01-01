'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, PageHead, PageState, Pill, ChartTable, Line } from '../../lib/ui';
import { errText } from '../../lib/enterprise';

// Graceful 503 state: the AI sidecar is optional infrastructure. When it is not
// reachable the page says exactly that and keeps the rest of the console usable.
function AiUnavailable({ detail }) {
  return (
    <div className="card" role="status" style={{ borderColor: 'var(--occ)' }}>
      <div className="micro" style={{ color: 'var(--occ)' }}>
        AI SIDECAR UNAVAILABLE · 503 AI_UNAVAILABLE
      </div>
      <p style={{ color: 'var(--tx2)', fontSize: 13, margin: 'var(--sp-2) 0 0' }}>
        The advisory AI service did not answer. Forecasts, drift, anomalies, explanations and the model card stay
        offline until <code className="num">AI_URL</code> and <code className="num">AI_TOKEN</code> are configured and
        the sidecar is running. This never blocks charging, billing or control.
      </p>
      {detail && (
        <p className="micro" style={{ marginTop: 'var(--sp-2)' }}>
          {detail}
        </p>
      )}
    </div>
  );
}

export default function AiInsightsPage() {
  const [stations, setStations] = useState([]);
  const [sid, setSid] = useState('');
  const [hours, setHours] = useState('24');
  const [forecast, setForecast] = useState(null);
  const [anomalies, setAnomalies] = useState(null);
  const [drift, setDrift] = useState(null);
  const [explain, setExplain] = useState(null);
  const [card, setCard] = useState(null);
  const [unavailable, setUnavailable] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/stations')
      .then((j) => {
        setStations(j.stations || []);
        if (j.stations?.[0]) setSid(String(j.stations[0].station_id));
      })
      .catch((e) => setErr(e.message || String(e)))
      .finally(() => setLoading(false));
    // Model card is staff-only and not station-scoped: fetch it once.
    api('/ai/model-card')
      .then(setCard)
      .catch((e) => {
        if (e.status === 503) setUnavailable(e.message || 'AI sidecar unavailable');
      });
  }, []);

  const run = useCallback(async () => {
    if (!sid) return;
    setBusy(true);
    setErr('');
    setUnavailable('');
    try {
      const [f, a, d] = await Promise.all([
        api(`/ai/forecast?stationId=${sid}&hours=${Number(hours) || 24}`),
        api(`/ai/anomalies?stationId=${sid}`),
        api(`/ai/drift?stationId=${sid}`),
      ]);
      setForecast(f);
      setAnomalies(a);
      setDrift(d);
    } catch (e) {
      if (e.status === 503) setUnavailable(e.message || 'AI sidecar unavailable');
      else setErr(errText(e));
    }
    try {
      const ex = await api('/ai/explain', {
        method: 'POST',
        body: JSON.stringify({ stationId: Number(sid), hours: Number(hours) || 24 }),
      });
      setExplain(ex);
    } catch (e) {
      // Explain needs the trained network; a 503 here is expected when uncalibrated.
      if (e.status === 503) setUnavailable((u) => u || e.message || 'explanation unavailable');
      else if (e.status !== 422) setErr((prev) => prev || errText(e));
    }
    setBusy(false);
  }, [sid, hours]);

  useEffect(() => {
    if (sid) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sid]);

  const stationEntry = forecast?.stations ? forecast.stations[String(sid)] : null;
  const pts = stationEntry?.hours ? stationEntry.hours.map((v, i) => ({ ts: `h${i + 1}`, avg_kw: v })) : [];

  return (
    <div className="wrap">
      <PageHead
        eyebrow="OPERATOR · ADVISORY AI · NEVER ACTUATES"
        title="AI insights"
        lede="Hourly demand forecasts with calibrated intervals, statistical anomaly flags, data-drift monitoring, model card and feature-occlusion explanations. Everything here is advisory — nothing can bill, settle or curtail."
      />
      {unavailable && (
        <div style={{ marginBottom: 'var(--sp-4)' }}>
          <AiUnavailable detail={unavailable} />
        </div>
      )}
      <PageState
        loading={loading}
        error={err}
        onRetry={() => {
          setLoading(true);
          setErr('');
          api('/stations')
            .then((j) => {
              setStations(j.stations || []);
              setLoading(false);
            })
            .catch((e) => {
              setErr(e.message);
              setLoading(false);
            });
        }}
      >
        <div className="fieldrow" style={{ marginBottom: 'var(--sp-4)' }}>
          <label className="f" style={{ flex: '1 1 240px' }}>
            Station
            <select value={sid} onChange={(e) => setSid(e.target.value)}>
              {stations.map((s) => (
                <option key={s.station_id} value={s.station_id}>
                  #{s.station_id} · {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="f" style={{ flex: '0 1 140px' }}>
            Horizon (h)
            <input type="number" min="1" max="24" value={hours} onChange={(e) => setHours(e.target.value)} />
          </label>
          <button className="btn pri" type="button" onClick={run} disabled={busy || !sid}>
            {busy ? 'Running…' : 'Refresh insights'}
          </button>
        </div>

        {forecast && stationEntry && (
          <section className="card">
            <div className="sec-h" style={{ marginBottom: 'var(--sp-3)' }}>
              <h2 style={{ fontSize: '1rem' }}>Demand forecast</h2>
              <p>
                model {stationEntry.model || (forecast.model_loaded ? 'mlp' : 'seasonal-naive')} ·{' '}
                {stationEntry.interval_level
                  ? `${Math.round(stationEntry.interval_level * 100)}% interval`
                  : 'uncalibrated'}
              </p>
            </div>
            {stationEntry.hours ? (
              <>
                <Line pts={pts} h={150} id="ai-fc" unit="kWh/h" />
                <ChartTable
                  summary="Forecast as a table (hourly kWh)"
                  head={['Lead hour', 'Forecast kWh', 'Lower', 'Upper']}
                  rows={stationEntry.hours.map((v, i) => [
                    `h${i + 1}`,
                    v,
                    stationEntry.lower?.[i] ?? '—',
                    stationEntry.upper?.[i] ?? '—',
                  ])}
                  note={
                    stationEntry.interval_note ||
                    'Intervals are marginal and assume exchangeability with the calibration window.'
                  }
                />
              </>
            ) : (
              <p style={{ color: 'var(--tx2)' }}>
                No forecast for this station: {stationEntry.reason || 'insufficient history'}.
              </p>
            )}
            {forecast.note && (
              <p className="micro" style={{ marginTop: 'var(--sp-2)' }}>
                {forecast.note}
              </p>
            )}
          </section>
        )}

        <div className="grid cards" style={{ marginTop: 'var(--sp-4)' }}>
          <section className="card">
            <div className="micro">DRIFT VERDICT</div>
            <div style={{ margin: 'var(--sp-2) 0' }}>
              {drift ? (
                <Pill s={drift.verdict === 'drift' ? 'FAILED' : drift.verdict === 'watch' ? 'DUE' : 'AVAILABLE'} />
              ) : (
                <span style={{ color: 'var(--tx2)' }}>—</span>
              )}
            </div>
            {drift && (
              <dl className="kv">
                <dt>Verdict</dt>
                <dd>{drift.verdict}</dd>
                <dt>PSI</dt>
                <dd className="num">{drift.psi}</dd>
                <dt>KS p-value</dt>
                <dd className="num">{drift.ks_pvalue}</dd>
                <dt>Mean shift</dt>
                <dd className="num">{drift.mean_shift_pct}%</dd>
                <dt>Retrain recommended</dt>
                <dd>{drift.retrain_recommended ? 'Yes' : 'No'}</dd>
              </dl>
            )}
            {drift?.reasons?.length ? (
              <ul className="micro" style={{ paddingLeft: 18, marginTop: 'var(--sp-2)' }}>
                {drift.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className="card">
            <div className="micro">ANOMALY SCAN</div>
            {anomalies ? (
              <>
                <div className="num" style={{ fontSize: '1.4rem', margin: 'var(--sp-2) 0' }}>
                  {anomalies.flagged?.length || 0} flagged
                </div>
                <p style={{ color: 'var(--tx2)', fontSize: 13 }}>
                  checked {anomalies.checked ?? 0} ticks · {anomalies.method}
                </p>
                {anomalies.flagged?.slice(0, 5).map((f, i) => (
                  <div key={i} style={{ borderTop: '1px solid var(--hair)', padding: '6px 0', fontSize: 12 }}>
                    <span className="num">
                      sess #{f.session_id} · {f.ts}
                    </span>{' '}
                    — {(f.reasons || []).join('; ')}
                  </div>
                ))}
              </>
            ) : (
              <p style={{ color: 'var(--tx2)' }}>No scan run yet.</p>
            )}
          </section>
        </div>

        {explain && (
          <section className="sec">
            <div className="sec-h">
              <h2 style={{ fontSize: '1rem' }}>Explanation ({explain.top_driver || 'n/a'})</h2>
              <p>{explain.method}</p>
            </div>
            <div className="tscroll">
              <table className="t">
                <caption className="micro" style={{ textAlign: 'left', paddingBottom: 8 }}>
                  Feature-group occlusion, top drivers first
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Group</th>
                    <th scope="col">Mean Δ kWh</th>
                    <th scope="col">|Δ| kWh</th>
                    <th scope="col">Direction</th>
                  </tr>
                </thead>
                <tbody>
                  {(explain.attributions || []).map((a) => (
                    <tr key={a.group}>
                      <td>{a.group}</td>
                      <td className="n">{a.mean_delta_kwh}</td>
                      <td className="n">{a.mean_abs_delta_kwh}</td>
                      <td>{a.direction}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="micro" style={{ marginTop: 'var(--sp-2)' }}>
              {explain.caveat}
            </p>
          </section>
        )}

        <section className="sec">
          <div className="sec-h">
            <h2 style={{ fontSize: '1rem' }}>Model card</h2>
            <p>
              {card?.model?.name || 'vh-demand-mlp'}
              {card?.model ? ` · loaded: ${String(card.model.loaded)}` : ''}
            </p>
          </div>
          {card ? (
            <div className="grid cards">
              <div className="card">
                <div className="micro">LIMITATIONS</div>
                <ul style={{ color: 'var(--tx2)', fontSize: 13, paddingLeft: 18, marginTop: 6 }}>
                  {(card.limitations || []).map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </div>
              <div className="card">
                <div className="micro">NOT INTENDED FOR</div>
                <ul style={{ color: 'var(--tx2)', fontSize: 13, paddingLeft: 18, marginTop: 6 }}>
                  {(card.not_intended_for || []).map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </div>
              <div className="card">
                <div className="micro">EVALUATION</div>
                <dl className="kv">
                  <dt>Protocol</dt>
                  <dd>{card.evaluation?.protocol || '—'}</dd>
                  <dt>Folds</dt>
                  <dd className="n">{card.evaluation?.folds ?? '—'}</dd>
                  <dt>Test points</dt>
                  <dd className="n">{card.evaluation?.test_points ?? '—'}</dd>
                  <dt>Beats naive</dt>
                  <dd>{String(card.evaluation?.beats_naive ?? '—')}</dd>
                </dl>
              </div>
            </div>
          ) : (
            <p style={{ color: 'var(--tx2)' }}>Model card not loaded (AI sidecar unavailable or missing metrics).</p>
          )}
        </section>
      </PageState>
    </div>
  );
}
