'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, PageHead, PageState, StaleChip, Pill, kwh } from '../../lib/ui';
import { usePoll } from '../../lib/ui';

// Fleet readiness is derived from real API reads only: /me/vehicles (the signed-in
// account), /sessions/active/* is per-connector so we read /sessions for the recent
// ledger and /stations for the network shape. Empty lists are reported honestly.
export default function FleetPage() {
  const [vehicles, setVehicles] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [stations, setStations] = useState([]);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    setErr('');
    Promise.all([api('/me/vehicles'), api('/sessions'), api('/stations')])
      .then(([v, s, st]) => {
        setVehicles(v.vehicles || []);
        setSessions(s.sessions || []);
        setStations(st.stations || []);
      })
      .catch((e) => setErr(e.message || String(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Poll sessions quietly; if the first load worked and a later tick fails, keep the
  // last good payload on screen under the stale chip rather than blanking the page.
  const { status, refresh } = usePoll(
    ({ signal }) => api('/sessions', { signal }).then((j) => setSessions(j.sessions || [])),
    {
      intervalMs: 20000,
      enabled: !loading && !err,
    }
  );

  const active = sessions.filter((s) => ['PREPARING', 'CHARGING', 'SUSPENDED'].includes(s.state));
  const completed = sessions.filter((s) => s.state === 'COMPLETED');
  const energy = sessions.reduce((a, s) => a + (Number(s.energy_kwh) || 0), 0);
  const connectors = stations.reduce((a, s) => a + (Number(s.connector_count) || 0), 0);
  const free = stations.reduce((a, s) => a + (Number(s.available_count) || 0), 0);
  const readyPct = connectors ? Math.round((free / connectors) * 100) : 0;

  return (
    <div className="wrap">
      <PageHead
        eyebrow="OPERATOR · FLEET READINESS · LIVE READS"
        title="Fleet"
        lede="Vehicles, recent sessions and network readiness derived from live API data. Nothing here is estimated when a list comes back empty."
      />
      {status === 'stale' && <StaleChip />}
      <PageState
        loading={loading}
        error={err}
        onRetry={() => {
          load();
          refresh();
        }}
      >
        <div className="grid cards" style={{ marginTop: 'var(--sp-4)' }}>
          <div className="card kpi">
            <div className="micro">Vehicles on file</div>
            <div className="v num">{vehicles.length}</div>
            <div className="micro">GET /me/vehicles</div>
          </div>
          <div className="card kpi">
            <div className="micro">Sessions loaded</div>
            <div className="v num">{sessions.length}</div>
            <div className="micro">
              {active.length} active · {completed.length} completed
            </div>
          </div>
          <div className="card kpi">
            <div className="micro">Energy recorded</div>
            <div className="v num">{kwh(energy).replace(' kWh', '')}</div>
            <div className="micro">kWh across loaded sessions</div>
          </div>
          <div className="card kpi">
            <div className="micro">Network readiness</div>
            <div className="v num">{readyPct}%</div>
            <div className="micro">
              {free}/{connectors} connectors free
            </div>
          </div>
        </div>

        <section className="sec">
          <div className="sec-h">
            <h2>Vehicles</h2>
            <p>Registered on the signed-in account. Fleet depots assign drivers via organisation invitations.</p>
          </div>
          {vehicles.length ? (
            <div className="tscroll">
              <table className="t">
                <caption className="micro" style={{ textAlign: 'left', paddingBottom: 8 }}>
                  Vehicles registered to this account
                </caption>
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">Make / model</th>
                    <th scope="col">Battery</th>
                    <th scope="col">Connector</th>
                  </tr>
                </thead>
                <tbody>
                  {vehicles.map((v) => (
                    <tr key={v.vehicle_id}>
                      <td className="n">#{v.vehicle_id}</td>
                      <td>
                        {v.make} {v.model}
                      </td>
                      <td className="n">{v.battery_kwh != null ? `${v.battery_kwh} kWh` : '—'}</td>
                      <td>{v.connector_type || v.connector_standard || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p style={{ color: 'var(--tx2)' }}>No vehicles registered on this account.</p>
          )}
        </section>

        <section className="sec">
          <div className="sec-h">
            <h2>Recent sessions</h2>
            <p>The newest 20 sessions visible to your role.</p>
          </div>
          {sessions.length ? (
            <div className="tscroll">
              <table className="t">
                <caption className="micro" style={{ textAlign: 'left', paddingBottom: 8 }}>
                  Recent sessions
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Session</th>
                    <th scope="col">Connector</th>
                    <th scope="col">State</th>
                    <th scope="col">Energy</th>
                    <th scope="col">Started</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s.session_id}>
                      <td className="n">#{s.session_id}</td>
                      <td className="n">{s.connector_ref}</td>
                      <td>
                        <Pill s={s.state} />
                      </td>
                      <td className="n">{kwh(s.energy_kwh)}</td>
                      <td className="num">{s.started_at ? new Date(s.started_at).toLocaleString() : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p style={{ color: 'var(--tx2)' }}>No sessions visible to this account yet.</p>
          )}
        </section>

        <section className="sec" style={{ paddingBottom: 0 }}>
          <div className="sec-h">
            <h2>Readiness by station</h2>
            <p>Live availability counts from the stations endpoint.</p>
          </div>
          {stations.length ? (
            <div className="tscroll">
              <table className="t">
                <caption className="micro" style={{ textAlign: 'left', paddingBottom: 8 }}>
                  Stations and free connector share
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Station</th>
                    <th scope="col">City</th>
                    <th scope="col">Free / total</th>
                    <th scope="col">Readiness</th>
                  </tr>
                </thead>
                <tbody>
                  {stations.map((s) => (
                    <tr key={s.station_id}>
                      <td>{s.name}</td>
                      <td>{s.city}</td>
                      <td className="n">
                        {s.available_count}/{s.connector_count}
                      </td>
                      <td className="n">
                        {s.connector_count ? Math.round((s.available_count / s.connector_count) * 100) : 0}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p style={{ color: 'var(--tx2)' }}>No stations returned.</p>
          )}
        </section>
      </PageState>
    </div>
  );
}
