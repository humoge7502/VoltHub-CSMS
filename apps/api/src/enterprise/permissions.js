// Enterprise RBAC: granular permission matrix on top of the platform role triad.
// Roles: OWNER | ADMIN | OPERATOR | VIEWER | DRIVER. A role maps to a permission
// set; scoped tokens may also carry explicit per-key permissions for API keys and
// service accounts (intersection of role permissions and key permissions).
'use strict';

const PERMISSIONS = [
  'org:read',
  'org:write',
  'org:members:manage',
  'org:invitations:manage',
  'sites:read',
  'sites:write',
  'rbac:read',
  'api_keys:manage',
  'service_accounts:manage',
  'audit:read',
  'audit:export',
  'billing:read',
  'billing:manage',
  'entitlements:read',
  'webhooks:manage',
  'integrations:manage',
  'exports:read',
  'roi:read',
  'analytics:read',
  'optimise:simulate',
  'optimise:override',
];

const ROLE_PERMISSIONS = {
  OWNER: [...PERMISSIONS],
  ADMIN: PERMISSIONS.filter((p) => p !== 'org:write'),
  OPERATOR: [
    'org:read',
    'sites:read',
    'sites:write',
    'audit:read',
    'billing:read',
    'entitlements:read',
    'exports:read',
    'roi:read',
    'analytics:read',
    'optimise:simulate',
    'optimise:override',
  ],
  VIEWER: [
    'org:read',
    'sites:read',
    'audit:read',
    'billing:read',
    'entitlements:read',
    'exports:read',
    'roi:read',
    'analytics:read',
    'optimise:simulate',
  ],
  DRIVER: ['org:read', 'analytics:read'],
};

// Platform role -> enterprise role default when no membership row exists.
const PLATFORM_ROLE_DEFAULT = {
  ADMIN: 'OWNER',
  OPERATOR: 'OPERATOR',
  DRIVER: 'DRIVER',
};

function permissionsForRole(role) {
  return ROLE_PERMISSIONS[String(role || '').toUpperCase()] || [];
}

function hasPermission(role, permission) {
  return permissionsForRole(role).includes(permission);
}

function effectivePermissions({ role, explicit = null }) {
  const base = permissionsForRole(role);
  if (!Array.isArray(explicit)) return base;
  return base.filter((p) => explicit.includes(p));
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.enterprise) return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'no tenant context' } });
    const perms = req.enterprise.permissions || permissionsForRole(req.enterprise.role);
    if (!perms.includes(permission))
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: `permission ${permission} required` } });
    next();
  };
}

// The permission matrix exposed at GET /enterprise/rbac/matrix.
function matrix() {
  return {
    permissions: PERMISSIONS.map((p) => ({
      permission: p,
      roles: Object.keys(ROLE_PERMISSIONS).filter((r) => ROLE_PERMISSIONS[r].includes(p)),
    })),
    roles: Object.fromEntries(Object.entries(ROLE_PERMISSIONS).map(([r, ps]) => [r, [...ps]])),
  };
}

// Role names are a closed set. Without this guard an arbitrary string ("SUPERUSER")
// would be stored on an API key / invitation and evaluated later as zero-permission
// (or, worse, as a typo'd role that a future lookup treats as privileged).
function isKnownRole(role) {
  return Object.prototype.hasOwnProperty.call(ROLE_PERMISSIONS, String(role || '').toUpperCase());
}

// No grant path may hand out authority its granter does not hold. Every credential /
// invitation creation route calls this so an ADMIN (who has no `org:write`) cannot
// mint an OWNER API key or invite an OWNER, and an explicit `permissions` array can
// never exceed the caller's own effective set.
// Returns null when the grant is contained, or an error message when it escalates.
function grantEscalation({ callerPermissions = [], role, explicit = null }) {
  const caller = new Set(callerPermissions);
  const wanted = effectivePermissions({ role, explicit });
  const excess = wanted.filter((p) => !caller.has(p));
  if (excess.length) return `grant would exceed caller permissions: ${excess.join(', ')}`;
  return null;
}

module.exports = {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  PLATFORM_ROLE_DEFAULT,
  permissionsForRole,
  hasPermission,
  effectivePermissions,
  requirePermission,
  matrix,
  isKnownRole,
  grantEscalation,
};
