'use client';
import { useEffect, useState } from 'react';
import { PageHead } from '../../lib/ui';
import { entApi, errText, downloadFile, toCsv } from '../../lib/enterprise';

export default function IntegrationsPage() {
  const [hooks, setHooks] = useState([]);
  const [keys, setKeys] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [hookUrl, setHookUrl] = useState('');
  const [keyName, setKeyName] = useState('');
  const [createdKey, setCreatedKey] = useState(null);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    setErr('');
    try {
      const [h, k, s] = await Promise.all([
        entApi('/webhooks').catch(() => ({ webhooks: [] })),
        entApi('/api-keys').catch(() => ({ api_keys: [] })),
        entApi('/service-accounts').catch(() => ({ service_accounts: [] })),
      ]);
      setHooks(h.webhooks || []);
      setKeys(k.api_keys || []);
      setAccounts(s.service_accounts || []);
    } catch (e) {
      setErr(errText(e));
    }
  };
  useEffect(() => {
    refresh();
  }, []);

  const addHook = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      await entApi('/webhooks', {
        method: 'POST',
        body: JSON.stringify({ url: hookUrl, events: ['session.completed', 'invoice.paid'] }),
      });
      setHookUrl('');
      setMsg('Webhook subscription created (HMAC-SHA256 signed).');
      await refresh();
    } catch (ex) {
      setErr(errText(ex));
    } finally {
      setBusy(false);
    }
  };

  const createKey = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const j = await entApi('/api-keys', {
        method: 'POST',
        body: JSON.stringify({ name: keyName || 'integration-key', role: 'OPERATOR' }),
      });
      setCreatedKey(j);
      setKeyName('');
      setMsg('API key created. Copy the secret now — it is shown once.');
      await refresh();
    } catch (ex) {
      setErr(errText(ex));
    } finally {
      setBusy(false);
    }
  };

  const revokeKey = async (id) => {
    try {
      await entApi(`/api-keys/${id}`, { method: 'DELETE' });
      await refresh();
    } catch (ex) {
      setErr(errText(ex));
    }
  };

  const exportHooks = () => {
    const rows = [
      ['id', 'url', 'secret_prefix', 'active'],
      ...hooks.map((h) => [h.id, h.url, h.secret_prefix || '', h.active]),
    ];
    downloadFile('volthub-webhooks.csv', toCsv(rows), 'text/csv');
  };

  return (
    <div className="wrap">
      <PageHead
        eyebrow="ENTERPRISE · INTEGRATIONS · SIGNED WEBHOOKS & CREDENTIALS"
        title="API & Integrations"
        lede="Manage HMAC-signed webhook subscriptions, tenant API keys (hashed at rest), and service accounts. Seeded demo data is labelled in the local profile."
      />
      {err && (
        <div className="card" role="alert" style={{ borderColor: 'var(--danger, #c44)', marginBottom: 12 }}>
          {err}
        </div>
      )}
      {msg && (
        <div className="card" role="status" style={{ marginBottom: 12 }}>
          {msg}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        <section className="card">
          <h2 className="sec-h">Webhooks</h2>
          <form onSubmit={addHook} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0' }}>
            <input
              aria-label="Webhook URL"
              placeholder="https://your-erp.example/hooks/volthub"
              value={hookUrl}
              onChange={(e) => setHookUrl(e.target.value)}
              required
              style={{ flex: '1 1 220px' }}
            />
            <button type="submit" disabled={busy}>
              Add Webhook
            </button>
          </form>
          <button type="button" onClick={exportHooks} disabled={!hooks.length} style={{ marginBottom: 12 }}>
            Export CSV
          </button>
          {hooks.length === 0 ? (
            <p className="micro">No webhook subscriptions yet.</p>
          ) : (
            <table style={{ width: '100%', fontSize: 13 }}>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>URL</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {hooks.map((h) => (
                  <tr key={h.id}>
                    <td>{h.id}</td>
                    <td>{h.url}</td>
                    <td>{h.active ? 'ACTIVE' : 'DISABLED'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card">
          <h2 className="sec-h">API Keys & Service Accounts</h2>
          <form onSubmit={createKey} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0' }}>
            <input
              aria-label="API key name"
              placeholder="Key name (e.g., billing-sync)"
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              style={{ flex: '1 1 200px' }}
            />
            <button type="submit" disabled={busy}>
              Create Key
            </button>
          </form>
          {createdKey && (
            <div className="card" style={{ marginBottom: 12, fontSize: 13 }}>
              <strong>Secret shown once:</strong>{' '}
              <code>{createdKey.secret || createdKey.api_key?.secret || '(see response)'}</code>
            </div>
          )}
          {keys.length === 0 ? (
            <p className="micro">No API keys provisioned.</p>
          ) : (
            <table style={{ width: '100%', fontSize: 13 }}>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Prefix</th>
                  <th>Role</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {keys.map((k) => (
                  <tr key={k.id}>
                    <td>{k.id}</td>
                    <td>{k.name}</td>
                    <td>
                      <code>{k.prefix}</code>
                    </td>
                    <td>{k.role}</td>
                    <td>
                      <button type="button" onClick={() => revokeKey(k.id)}>
                        Revoke
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <h3 style={{ marginTop: 16, fontSize: 14 }}>Service Accounts ({accounts.length})</h3>
          {accounts.length === 0 ? (
            <p className="micro">No service accounts.</p>
          ) : (
            <ul style={{ fontSize: 13 }}>
              {accounts.map((a) => (
                <li key={a.id}>
                  {a.name} ({a.role})
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
