'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, useEffect, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { SessionLinks } from './session-links';

// Two experiences, one language (§31 of the masterplan): the six driver surfaces
// sit inline; the operator console lives in one sheet (Operate / Measure / Manage)
// so the topbar stays a single row instead of stacking fifteen links into a
// second header line.
const DRIVER = [
  ['/', 'Home'],
  ['/discover', 'Discover'],
  ['/reservations', 'Reservations'],
  ['/history', 'History'],
  ['/wallet', 'Wallet'],
  ['/invoices', 'Invoices'],
];
const CONSOLE = [
  {
    label: 'Operate',
    items: [
      ['/dashboard', 'Health grid', 'Revenue · connectors · faults'],
      ['/fleet', 'Fleet', 'Chargers and connectors'],
      ['/optimise', 'Optimise', 'Schedules and control'],
      ['/ai-insights', 'AI insights', 'Forecasts and anomalies'],
      ['/faults', 'Faults', 'Triage queue'],
    ],
  },
  {
    label: 'Measure',
    items: [
      ['/telemetry', 'Telemetry', 'Load curves and heatmaps'],
      ['/analytics', 'Analytics', 'Utilisation and revenue'],
      ['/carbon', 'Carbon', 'Avoided emissions'],
      ['/reports', 'Reports', 'Exports and digests'],
    ],
  },
  {
    label: 'Manage',
    items: [
      ['/orgs', 'Organisations', 'Tenants, members and sites'],
      ['/billing', 'Billing', 'Invoices and usage'],
      ['/integrations', 'API & integrations', 'Keys and webhooks'],
      ['/security-admin', 'Security & audit', 'Sessions and audit log'],
      ['/enterprise-settings', 'Enterprise settings', 'SSO, retention, defaults'],
      ['/admin', 'Control', 'OCPP command console'],
    ],
  },
];

function isActive(path, href) {
  if (href === '/') return path === '/';
  return path === href || path.startsWith(`${href}/`);
}

function NavLink({ href, label, path }) {
  const on = isActive(path, href);
  return (
    <Link href={href} className={on ? 'on' : undefined} aria-current={on ? 'page' : undefined}>
      {label}
    </Link>
  );
}

export function Nav() {
  const path = usePathname() || '/';
  const [open, setOpen] = useState(false); // mobile drawer
  const [menu, setMenu] = useState(false); // console sheet
  const btnRef = useRef(null);
  const drawerRef = useRef(null);
  const wasOpen = useRef(false);
  const menuRef = useRef(null);
  const menuBtnRef = useRef(null);

  // Route change closes both surfaces; Escape does too (WCAG 2.1.2).
  useEffect(() => {
    setOpen(false);
    setMenu(false);
  }, [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  useEffect(() => {
    if (!menu) return;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMenu(false);
        menuBtnRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  // Focus moves into the drawer when it opens and returns to the trigger when it
  // closes, so keyboard users are never dropped at the top of the document.
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      const t = setTimeout(() => drawerRef.current?.querySelector('a, button')?.focus(), 0);
      return () => clearTimeout(t);
    }
    if (wasOpen.current) {
      wasOpen.current = false;
      btnRef.current?.focus();
    }
  }, [open]);

  const consoleActive = CONSOLE.some((g) => g.items.some(([href]) => isActive(path, href)));

  return (
    <>
      <nav className="nav" aria-label="Driver">
        {DRIVER.map(([href, label]) => (
          <NavLink key={href} href={href} label={label} path={path} />
        ))}
      </nav>
      <div className="console-menu" ref={menuRef}>
        <button
          ref={menuBtnRef}
          type="button"
          className={`console-btn${consoleActive ? ' on' : ''}`}
          aria-expanded={menu}
          aria-haspopup="true"
          aria-controls="console-sheet"
          onClick={() => setMenu((v) => !v)}
        >
          Console
          <ChevronDown size={13} aria-hidden="true" />
        </button>
        {menu && (
          <div id="console-sheet" className="console-panel" role="menu" aria-label="Operator console">
            {CONSOLE.map((g) => (
              <div key={g.label} className="console-col">
                <span className="micro console-col-h">{g.label}</span>
                {g.items.map(([href, label, hint]) => (
                  <Link
                    key={href}
                    href={href}
                    role="menuitem"
                    className={isActive(path, href) ? 'on' : undefined}
                    onClick={() => setMenu(false)}
                  >
                    {label}
                    <span className="console-item-h">{hint}</span>
                  </Link>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="topbar-tools">
        <button
          type="button"
          className="cmdk-trigger"
          aria-label="Open command palette (Ctrl+K)"
          onClick={() => window.dispatchEvent(new Event('vh:cmdk'))}
        >
          <Search size={13} aria-hidden="true" />
          <span>Search or jump to…</span>
          <kbd>⌘K</kbd>
        </button>
        <SessionLinks className="end" />
      </div>
      <div className="topbar-mobile">
        <button
          type="button"
          className="menu-btn"
          aria-label="Open command palette (Ctrl+K)"
          title="Command palette — Ctrl/Cmd+K"
          onClick={() => window.dispatchEvent(new Event('vh:cmdk'))}
        >
          <Search size={13} aria-hidden="true" />
        </button>
        <button
          ref={btnRef}
          type="button"
          className="menu-btn"
          aria-expanded={open}
          aria-controls="mobile-drawer"
          aria-label={open ? 'Close navigation' : 'Open navigation'}
          onClick={() => setOpen((v) => !v)}
        >
          MENU {open ? '×' : '+'}
        </button>
      </div>
      {open && (
        <nav id="mobile-drawer" ref={drawerRef} className="drawer" aria-label="Primary">
          <span className="micro group">Drive</span>
          {DRIVER.map(([href, label]) => (
            <NavLink key={href} href={href} label={label} path={path} />
          ))}
          {CONSOLE.map((g) => (
            <Fragment key={g.label}>
              <span className="micro group">{g.label}</span>
              {g.items.map(([href, label]) => (
                <NavLink key={href} href={href} label={label} path={path} />
              ))}
            </Fragment>
          ))}
          <SessionLinks className="end" />
        </nav>
      )}
    </>
  );
}
