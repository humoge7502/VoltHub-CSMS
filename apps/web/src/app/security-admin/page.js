'use client';
import { useEffect, useState } from 'react';
import { PageHead } from '../../lib/ui';
import { entApi, errText, downloadFile, toCsv } from '../../lib/enterprise';

export default function SecurityAdminPage() {
  const [logs, setLogs] = useState([]);
  const [rbac, setRbac] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [a, r] = await Promise.all([
          entApi('/audit/export').catch(() => ({ logs: [] })),
          entApi('/rbac').catch(() => null),
        ]);
        setLogs(a.logs || []);
        setRbac(r);
      } catch (e) {
        setErr(errText(e));
      }
    })();
  }, []);

  const exportAudit = () => {
    const rows = [
      ['id', 'actor', 'role', 'action', 'entity', 'created_at'],
      ...logs.map((l) => [
        l.id || '',
        l.actor_id || '',
        l.actor_role || '',
        l.action || '',
        l.entity_type || '',
        l.created_at || '',
      ]),
    ];
    downloadFile('volthub-audit-export.csv', toCsv(rows), 'text/csv');
  };

  return (
    <div className="wrap">
      <PageHead
        eyebrow="ENTERPRISE · SECURITY & AUDIT ADMINISTRATION"
        title="Security & Audit"
        lede="Tenant-scoped audit trail, RBAC permission matrix, and security posture summary. Cross-tenant access is blocked at the API (404) and covered by automated tests."
      />
      {err && (
        <div className="card" role="alert" style={{ marginBottom: 12 }}>
          {err}
        </div>
      )}
      <section className="card" style={{ marginBottom: 16 }}>
        <h2 className="sec-h">RBAC Permission Matrix</h2>
        {!rbac ? (
          <p className="micro">Loading or insufficient permission (rbac:read required).</p>
        ) : (
          <pre style={{ fontSize: 12, overflow: 'auto' }}>{JSON.stringify(rbac, null, 2)}</pre>
        )}
      </section>
      <section className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 className="sec-h" style={{ margin: 0 }}>
            Enterprise Audit Log ({logs.length})
          </h2>
          <button type="button" onClick={exportAudit} disabled={!logs.length}>
            Export Audit CSV
          </button>
        </div>
        {logs.length === 0 ? (
          <p className="micro">No audit entries visible yet.</p>
        ) : (
          <table style={{ width: '100%', fontSize: 13 }}>
            <thead>
              <tr>
                <th>ID</th>
                <th>Actor</th>
                <th>Role</th>
                <th>Action</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {logs.slice(0, 100).map((l, i) => (
                <tr key={l.id || i}>
                  <td>{l.id}</td>
                  <td>{l.actor_id}</td>
                  <td>{l.actor_role}</td>
                  <td>{l.action}</td>
                  <td>{l.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
