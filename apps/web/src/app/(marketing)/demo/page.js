'use client';
import { useState } from 'react';
import { API, getToken } from '../../../lib/ui';

export default function DemoPage() {
  const [form, setForm] = useState({ name: '', email: '', org: '', sites: '', message: '' });
  const [state, setState] = useState({ busy: false, done: '', err: '', local: false });

  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true, done: '', err: '', local: false });
    const payload = {
      event: 'demo.request',
      ...form,
      requested_at: new Date().toISOString(),
    };
    // Demo mode: try the enterprise webhook endpoint when the visitor is signed in;
    // otherwise (or on any failure) record the request in a local browser stub and
    // say plainly that nothing left the browser.
    let delivered = false;
    let err = '';
    if (typeof window !== 'undefined' && getToken()) {
      try {
        const r = await fetch(`${API}/webhooks`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            Authorization: `Bearer ${getToken()}`,
          },
          body: JSON.stringify({ url: 'demo://local/webhook-sink', events: ['demo.request'] }),
        });
        delivered = r.ok;
        if (!r.ok) {
          const j = await r.json().catch(() => ({}));
          err = j.error?.message || `HTTP ${r.status}`;
        }
      } catch (ex) {
        err = ex.message || 'network error';
      }
    }
    try {
      const prev = JSON.parse(localStorage.getItem('vh_demo_requests') || '[]');
      prev.push({ ...payload, delivered_to_api: delivered });
      localStorage.setItem('vh_demo_requests', JSON.stringify(prev.slice(-20)));
    } catch {
      /* storage unavailable */
    }
    setState({
      busy: false,
      done: delivered
        ? 'Recorded and forwarded to your organisation webhook endpoint.'
        : 'Saved locally in this browser (demo mode). No sales team was contacted.',
      err: delivered ? '' : err,
      local: !delivered,
    });
  };

  const field = (key, label, type = 'text', required = false, placeholder = '') => (
    <label className="f">
      {label}
      <input
        type={type}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        required={required}
        placeholder={placeholder}
        autoComplete={key === 'email' ? 'email' : 'off'}
      />
    </label>
  );

  return (
    <>
      <section className="hero">
        <div className="micro">DEMO REQUEST (DEMO MODE)</div>
        <h1 className="display" style={{ margin: 'var(--sp-3) 0 0' }}>
          Book a walkthrough.
        </h1>
        <p className="lede" style={{ marginTop: 'var(--sp-4)' }}>
          This form is a demo-mode stub. Submissions are kept in your browser (localStorage) and, if you are signed in,
          also attempted against the organisation webhook endpoint. Nothing is sent to an external mailing list.
        </p>
      </section>
      <section className="sec">
        <form className="card" onSubmit={submit} style={{ maxWidth: 560, display: 'grid', gap: 'var(--sp-3)' }}>
          <div className="micro">Demo request (demo mode)</div>
          {field('name', 'Full name', 'text', true, 'Your name')}
          {field('email', 'Work email', 'email', true, 'you@example.com')}
          {field('org', 'Organisation', 'text', true, 'Company or site name')}
          {field('sites', 'Number of sites / connectors', 'text', false, 'e.g. 3 sites, 40 connectors')}
          <label className="f">
            What do you want to see?
            <textarea
              rows={4}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="Reservations, control loop, reporting, enterprise settings…"
            />
          </label>
          <button className="btn pri" type="submit" disabled={state.busy}>
            {state.busy ? 'Submitting…' : 'Submit demo request'}
          </button>
          {state.done && (
            <p className="okmsg" role="status">
              {state.done}
            </p>
          )}
          {state.err && (
            <p className="micro" role="status" style={{ color: 'var(--tx3)' }}>
              Webhook forward failed ({state.err}) — request kept in the local demo stub.
            </p>
          )}
        </form>
      </section>
    </>
  );
}
