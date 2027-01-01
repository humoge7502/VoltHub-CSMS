'use client';
import { useCallback, useEffect, useState } from 'react';
import { PageHead, PageState, Pill, inr } from '../../lib/ui';
import { entApi, errText, useTenant } from '../../lib/enterprise';

const PLANS = ['STARTER', 'GROWTH', 'ENTERPRISE', 'OEM'];

export default function BillingPage() {
  const tenant = useTenant();
  const [sub, setSub] = useState(null);
  const [usage, setUsage] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);
  const [metric, setMetric] = useState('sessions');
  const [qty, setQty] = useState('1');

  const canManage = tenant.granted('billing:manage');

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const [s, u, i] = await Promise.all([
        entApi('/subscriptions').catch((e) => {
          if (e.status === 404) return { subscription: null };
          throw e;
        }),
        entApi('/usage'),
        entApi('/billing/invoices'),
      ]);
      setSub(s.subscription);
      setUsage(u.usage || []);
      setInvoices(i.invoices || []);
    } catch (e) {
      setErr(errText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!tenant.loading && !tenant.error) load();
  }, [tenant.loading, tenant.error, load]);

  const changePlan = async (plan) => {
    setBusy(true);
    setErr('');
    setOk('');
    try {
      const j = await entApi('/subscriptions', { method: 'POST', body: JSON.stringify({ plan, status: 'ACTIVE' }) });
      setSub(j.subscription);
      setOk(`Subscription set to ${j.subscription.plan} (${j.subscription.status}).`);
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const addUsage = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setOk('');
    try {
      await entApi('/usage', { method: 'POST', body: JSON.stringify({ metric, quantity: Number(qty) }) });
      setOk(`Recorded ${qty} × ${metric}.`);
      setQty('1');
      const u = await entApi('/usage');
      setUsage(u.usage || []);
    } catch (ex) {
      setErr(errText(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="wrap">
      <PageHead
        eyebrow="ENTERPRISE · SUBSCRIPTION · USAGE · INVOICES"
        title="Billing"
        lede="Plan selection, metered usage rows and organisation invoices. Invoices here are enterprise records — they do not charge a card from this page."
      />
      <PageState
        loading={tenant.loading || loading}
        error={tenant.error || err}
        onRetry={() => {
          tenant.reload();
          load();
        }}
      >
        {ok && (
          <p className="okmsg" role="status">
            {ok}
          </p>
        )}

        <section className="card" style={{ marginTop: 'var(--sp-3)' }}>
          <div className="sec-h" style={{ marginBottom: 'var(--sp-3)' }}>
            <h2 style={{ fontSize: '1rem' }}>Subscription</h2>
            <p>Current plan: {sub?.plan || 'not set'}</p>
          </div>
          <div className="grid cards">
            {PLANS.map((p) => (
              <div
                key={p}
                className={`card ${sub?.plan === p ? 'hl' : ''}`}
                style={{ display: 'grid', gap: 'var(--sp-2)' }}
              >
                <div className="micro">{p}</div>
                {sub?.plan === p ? <Pill s="AVAILABLE" /> : <span className="micro">available</span>}
                <button
                  className="btn sm"
                  type="button"
                  disabled={busy || !canManage || sub?.plan === p}
                  onClick={() => changePlan(p)}
                >
                  {sub?.plan === p ? 'Current plan' : 'Switch to ' + p}
                </button>
              </div>
            ))}
          </div>
          {!canManage && (
            <p className="micro" style={{ marginTop: 'var(--sp-2)' }}>
              billing:manage permission required to change plan.
            </p>
          )}
          {sub && (
            <dl className="kv" style={{ maxWidth: 480 }}>
              <dt>Status</dt>
              <dd>{sub.status || '—'}</dd>
              <dt>Sites limit</dt>
              <dd className="n">{sub.sites_limit ?? '—'}</dd>
              <dt>Seats limit</dt>
              <dd className="n">{sub.seats_limit ?? '—'}</dd>
            </dl>
          )}
        </section>

        <div className="two" style={{ marginTop: 'var(--sp-4)' }}>
          <section className="card">
            <div className="sec-h" style={{ marginBottom: 'var(--sp-3)' }}>
              <h2 style={{ fontSize: '1rem' }}>Usage metering</h2>
              <p>Last 200 rows (GET /usage)</p>
            </div>
            {canManage && (
              <form className="fieldrow" onSubmit={addUsage} style={{ marginBottom: 'var(--sp-3)' }}>
                <label className="f" style={{ flex: '1 1 180px' }}>
                  Metric
                  <select value={metric} onChange={(e) => setMetric(e.target.value)}>
                    <option value="sessions">sessions</option>
                    <option value="connectors">connectors</option>
                    <option value="sites">sites</option>
                    <option value="api_calls">api_calls</option>
                  </select>
                </label>
                <label className="f" style={{ flex: '0 1 120px' }}>
                  Quantity
                  <input
                    type="number"
                    step="any"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    min="0"
                    required
                  />
                </label>
                <button className="btn pri" type="submit" disabled={busy}>
                  Record usage
                </button>
              </form>
            )}
            {usage.length ? (
              <div className="tscroll">
                <table className="t">
                  <caption className="micro" style={{ textAlign: 'left', paddingBottom: 8 }}>
                    Metered usage rows
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Metric</th>
                      <th scope="col">Quantity</th>
                      <th scope="col">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage
                      .slice()
                      .reverse()
                      .map((u, idx) => (
                        <tr key={`${u.ts}-${idx}`}>
                          <td>{u.metric}</td>
                          <td className="n">{u.quantity}</td>
                          <td className="num">{new Date(u.ts).toLocaleString()}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ color: 'var(--tx2)' }}>No usage rows recorded yet.</p>
            )}
          </section>

          <section className="card">
            <div className="sec-h" style={{ marginBottom: 'var(--sp-3)' }}>
              <h2 style={{ fontSize: '1rem' }}>Invoices</h2>
              <p>GET /billing/invoices</p>
            </div>
            {invoices.length ? (
              <div className="tscroll">
                <table className="t">
                  <caption className="micro" style={{ textAlign: 'left', paddingBottom: 8 }}>
                    Organisation invoices
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">ID</th>
                      <th scope="col">Period</th>
                      <th scope="col">Total</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((i) => (
                      <tr key={i.invoice_id}>
                        <td className="n">#{i.invoice_id}</td>
                        <td className="num">
                          {i.period_start || '—'} → {i.period_end || '—'}
                        </td>
                        <td className="n">{inr(i.total_inr)}</td>
                        <td>
                          <Pill s={i.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ color: 'var(--tx2)' }}>No invoices yet. Generate one via POST /api/v1/billing/invoices.</p>
            )}
          </section>
        </div>
      </PageState>
    </div>
  );
}
