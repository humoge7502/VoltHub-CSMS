'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, PageHead, PageState, Pill, inr } from '../../lib/ui';
import { entApi, errText, useTenant } from '../../lib/enterprise';

const ROLES = ['OWNER', 'ADMIN', 'OPERATOR', 'VIEWER', 'DRIVER'];

export default function OrgsPage() {
  const tenant = useTenant();
  const [sites, setSites] = useState([]);
  const [invites, setInvites] = useState([]);
  const [stations, setStations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState('');

  const [siteForm, setSiteForm] = useState({ station_id: '', name: '', power_cap_kw: '60' });
  const [invForm, setInvForm] = useState({ email: '', role: 'VIEWER' });
  const [orgForm, setOrgForm] = useState({ name: '', slug: '' });
  const [busy, setBusy] = useState(false);

  const can = (p) => tenant.granted(p);

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const [s, i] = await Promise.all([
        can('sites:read') ? entApi('/sites').then((j) => setSites(j.sites || [])) : Promise.resolve(),
        can('org:invitations:manage')
          ? entApi('/invitations').then((j) => setInvites(j.invitations || []))
          : Promise.resolve(),
      ]);
      void s;
      void i;
      if (!stations.length)
        api('/stations')
          .then((j) => setStations(j.stations || []))
          .catch(() => {});
    } catch (e) {
      setErr(errText(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant.permissions.length]);

  useEffect(() => {
    if (!tenant.loading) load();
  }, [tenant.loading, load]);

  const addSite = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setOk('');
    try {
      await entApi('/sites', {
        method: 'POST',
        body: JSON.stringify({
          station_id: Number(siteForm.station_id),
          name: siteForm.name || undefined,
          power_cap_kw: Number(siteForm.power_cap_kw),
        }),
      });
      setOk('Site added to the organisation.');
      setSiteForm({ station_id: '', name: '', power_cap_kw: '60' });
      const j = await entApi('/sites');
      setSites(j.sites || []);
    } catch (ex) {
      setErr(errText(ex));
    } finally {
      setBusy(false);
    }
  };

  const invite = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setOk('');
    try {
      const j = await entApi('/invitations', { method: 'POST', body: JSON.stringify(invForm) });
      // The token is returned exactly once; make that unambiguous in the success line.
      setOk(
        `Invitation created for ${invForm.email} (${invForm.role}). Token (shown once): ${j.invitation?.token || 'n/a'}`
      );
      setInvForm({ email: '', role: 'VIEWER' });
      const j2 = await entApi('/invitations');
      setInvites(j2.invitations || []);
    } catch (ex) {
      setErr(errText(ex));
    } finally {
      setBusy(false);
    }
  };

  const createOrg = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setOk('');
    try {
      const j = await api('/organisations', {
        method: 'POST',
        body: JSON.stringify({ name: orgForm.name, slug: orgForm.slug || undefined }),
      });
      setOk(`Organisation "${j.organisation?.name}" created (org #${j.organisation?.org_id}).`);
      setOrgForm({ name: '', slug: '' });
      tenant.reload();
    } catch (ex) {
      setErr(errText(ex));
    } finally {
      setBusy(false);
    }
  };

  const stationName = (id) => stations.find((s) => s.station_id === Number(id))?.name || `Station #${id}`;

  return (
    <div className="wrap">
      <PageHead
        eyebrow="ENTERPRISE · TENANCY · SITES · INVITATIONS"
        title="Organisations"
        lede="The tenant boundary. Every enterprise read or write is scoped to your organisation; resources outside it return 404."
      />
      {msg && (
        <p className="err" role="alert">
          {msg}
        </p>
      )}
      <PageState
        loading={tenant.loading}
        error={tenant.error}
        onRetry={tenant.reload}
        empty={!tenant.loading && !tenant.org ? 'No organisation membership for this account.' : null}
      >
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

        <section className="card" style={{ marginTop: 'var(--sp-4)' }}>
          <div className="sec-h" style={{ marginBottom: 'var(--sp-3)' }}>
            <h2 style={{ fontSize: '1rem' }}>Current organisation</h2>
            <p>Resolved from your bearer token or X-API-Key. Role and permissions are effective, not nominal.</p>
          </div>
          {tenant.org ? (
            <dl className="kv">
              <dt>Org ID</dt>
              <dd className="num">#{tenant.org.org_id}</dd>
              <dt>Name</dt>
              <dd>{tenant.org.name}</dd>
              <dt>Slug</dt>
              <dd className="num">{tenant.org.slug}</dd>
              <dt>Your role</dt>
              <dd>{tenant.role || '—'}</dd>
              <dt>Permissions</dt>
              <dd className="num">{(tenant.permissions || []).length} granted</dd>
              <dt>Created</dt>
              <dd className="num">{tenant.org.created_at ? new Date(tenant.org.created_at).toLocaleString() : '—'}</dd>
            </dl>
          ) : (
            <p style={{ color: 'var(--tx2)' }}>No organisation loaded.</p>
          )}
        </section>

        <section className="sec">
          <div className="sec-h">
            <h2>Sites</h2>
            <p>
              Each site binds a station to a hard power cap (kW). The cap is a safety ceiling for Optimise overrides.
            </p>
          </div>
          {can('sites:write') ? (
            <form className="fieldrow" onSubmit={addSite} style={{ marginBottom: 'var(--sp-3)' }}>
              <label className="f" style={{ flex: '1 1 220px' }}>
                Station
                <select
                  value={siteForm.station_id}
                  onChange={(e) => setSiteForm({ ...siteForm, station_id: e.target.value })}
                  required
                >
                  <option value="">Select a station…</option>
                  {stations.map((s) => (
                    <option key={s.station_id} value={s.station_id}>
                      #{s.station_id} · {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="f" style={{ flex: '1 1 180px' }}>
                Site name
                <input
                  value={siteForm.name}
                  onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })}
                  placeholder="Optional label"
                />
              </label>
              <label className="f" style={{ flex: '0 1 160px' }}>
                Power cap (kW)
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={siteForm.power_cap_kw}
                  onChange={(e) => setSiteForm({ ...siteForm, power_cap_kw: e.target.value })}
                  required
                />
              </label>
              <button className="btn pri" type="submit" disabled={busy}>
                Add site
              </button>
            </form>
          ) : (
            <p className="micro">Read-only: sites:write is required to add sites.</p>
          )}
          {sites.length ? (
            <div className="tscroll">
              <table className="t">
                <caption className="micro" style={{ textAlign: 'left', paddingBottom: 8 }}>
                  Sites belonging to this organisation
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Site</th>
                    <th scope="col">Station</th>
                    <th scope="col">Power cap</th>
                    <th scope="col">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {sites.map((s) => (
                    <tr key={s.site_id}>
                      <td>
                        #{s.site_id} · {s.name}
                      </td>
                      <td className="n">{stationName(s.station_id)}</td>
                      <td className="n">{Number(s.power_cap_kw).toFixed(1)} kW</td>
                      <td className="num">{new Date(s.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p style={{ color: 'var(--tx2)' }}>No sites registered yet.</p>
          )}
        </section>

        <section className="sec">
          <div className="sec-h">
            <h2>Invitations</h2>
            <p>Grants can never exceed the inviter&apos;s own permission set — attempting escalation returns 403.</p>
          </div>
          {can('org:invitations:manage') ? (
            <form className="fieldrow" onSubmit={invite} style={{ marginBottom: 'var(--sp-3)' }}>
              <label className="f" style={{ flex: '1 1 260px' }}>
                Email
                <input
                  type="email"
                  value={invForm.email}
                  onChange={(e) => setInvForm({ ...invForm, email: e.target.value })}
                  required
                  placeholder="person@company.com"
                />
              </label>
              <label className="f" style={{ flex: '0 1 180px' }}>
                Role
                <select value={invForm.role} onChange={(e) => setInvForm({ ...invForm, role: e.target.value })}>
                  {ROLES.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <button className="btn pri" type="submit" disabled={busy}>
                Create invitation
              </button>
            </form>
          ) : (
            <p className="micro">Read-only: org:invitations:manage is required to invite members.</p>
          )}
          {invites.length ? (
            <div className="tscroll">
              <table className="t">
                <caption className="micro" style={{ textAlign: 'left', paddingBottom: 8 }}>
                  Pending and past invitations
                </caption>
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">Email</th>
                    <th scope="col">Role</th>
                    <th scope="col">Status</th>
                    <th scope="col">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {invites.map((i) => (
                    <tr key={i.invitation_id}>
                      <td className="n">#{i.invitation_id}</td>
                      <td>{i.email}</td>
                      <td>{i.role}</td>
                      <td>
                        <Pill s={i.status === 'PENDING' ? 'RESERVED' : 'AVAILABLE'} />
                      </td>
                      <td className="num">{new Date(i.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p style={{ color: 'var(--tx2)' }}>No invitations yet.</p>
          )}
        </section>

        <section className="sec">
          <div className="sec-h">
            <h2>Create another organisation</h2>
            <p>Platform ADMIN accounts only. A new org starts on STARTER with its own owner membership.</p>
          </div>
          <form className="fieldrow" onSubmit={createOrg}>
            <label className="f" style={{ flex: '1 1 220px' }}>
              Organisation name
              <input
                value={orgForm.name}
                onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })}
                required
                placeholder="Acme Mobility Pvt Ltd"
              />
            </label>
            <label className="f" style={{ flex: '0 1 200px' }}>
              Slug (optional)
              <input
                value={orgForm.slug}
                onChange={(e) => setOrgForm({ ...orgForm, slug: e.target.value })}
                placeholder="acme-mobility"
              />
            </label>
            <button className="btn" type="submit" disabled={busy}>
              Create org
            </button>
          </form>
          <p className="micro" style={{ marginTop: 'var(--sp-2)' }}>
            Overage note: this console shows the first organisation returned for your account; to switch, send X-Org-Id
            on API calls.
          </p>
        </section>
        <p className="micro" style={{ marginTop: 'var(--sp-4)' }}>
          Indicative charges in INR formatting only — no payment is taken from this page.
        </p>
      </PageState>
    </div>
  );
}
