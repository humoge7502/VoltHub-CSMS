'use client';
// Enterprise client helpers — thin wrappers over lib/ui.js `api` that attach the
// tenant header (X-Org-Id) and normalise enterprise error shapes.
import { useCallback, useEffect, useState } from 'react';
import { api } from './ui';

const ORG_KEY = 'vh_org_id';

export const getOrgId = () => {
  if (typeof window === 'undefined') return null;
  const v = Number(localStorage.getItem(ORG_KEY) || 0);
  return v > 0 ? v : null;
};
export const setOrgId = (id) => {
  if (typeof window === 'undefined') return;
  if (id) localStorage.setItem(ORG_KEY, String(id));
  else localStorage.removeItem(ORG_KEY);
};

export function entApi(path, opts = {}) {
  const { orgId, headers, ...rest } = opts;
  const oid = orgId ?? getOrgId();
  return api(path, {
    ...rest,
    headers: {
      ...(oid ? { 'X-Org-Id': String(oid) } : {}),
      ...(headers || {}),
    },
  });
}

// We surface API failures verbatim (code + message) so the operator can act on them
// rather than seeing a generic "something went wrong".
export function errText(e) {
  if (!e) return '';
  if (e.status === 403) return `${e.code || 'FORBIDDEN'}: ${e.message || 'permission required'}`;
  if (e.status === 401) return 'Login required — sign in to use enterprise surfaces.';
  if (e.status === 503) return `Unavailable (503): ${e.message || 'service not configured'}`;
  return e.code ? `${e.code}: ${e.message}` : e.message || String(e);
}

// useTenant loads the caller's organisation, role and effective permissions once.
// `granted(perm)` is used to disable mutation buttons that would 403 anyway.
export function useTenant() {
  const [state, setState] = useState({ loading: true, error: '', org: null, role: '', permissions: [] });
  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    entApi('/organisations')
      .then((j) =>
        setState({ loading: false, error: '', org: j.organisation, role: j.role, permissions: j.permissions || [] })
      )
      .catch((e) => setState((s) => ({ ...s, loading: false, error: errText(e) })));
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const granted = (perm) => (state.permissions || []).includes(perm);
  return { ...state, granted, reload: load };
}

// RFC 4180-ish CSV cell quoting.
export function csvCell(v) {
  if (v == null) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(rows) {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}
export function downloadFile(name, content, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
