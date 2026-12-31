/**
 * AUTRAIL Server-Side RBAC Authorization Middleware & Protected API Router
 * Enforces HTTP 401 (unauthenticated), HTTP 403 (insufficient permission / IDOR),
 * server-side role & permission resolution, input validation, and audit logging.
 */
import crypto from 'crypto';
import {
  INITIAL_ROLES,
  INITIAL_PERMISSIONS,
  INITIAL_ROLE_PERMISSIONS,
  normalizeRoleSlug
} from '../services/rbacConfig.js';
import { initialTrips } from '../data/tripMockData.js';
import {
  getCache,
  setCache,
  delCache,
  delCachePrefix,
  getCacheBackend,
  getCacheStats
} from './redisCache.js';
import { verifySupabaseOAuthJwt, isOAuthScopePermitted } from './oauthJwtVerifier.js';

const SERVER_SECRET = process.env.AUTRAIL_SESSION_SECRET || 'autrail-rbac-server-secret-key-v1';

// Authoritative server-side in-memory store (never trusts client-supplied role/permission claims)
const serverUsers = new Map([
  ['usr-admin-suryansh-001', { id: 'usr-admin-suryansh-001', email: 'suryansh.tyagi@autrail.io', password: 'Password123!', fullName: 'Suryansh Tyagi', role: 'Super Admin', roleSlug: 'super_admin', isActive: true }],
  ['usr-fleet-vikram-005', { id: 'usr-fleet-vikram-005', email: 'vikram.mehta@autrail.io', password: 'Password123!', fullName: 'Vikram Mehta', role: 'Fleet Manager', roleSlug: 'fleet_manager', isActive: true }],
  ['usr-op-aarav-002', { id: 'usr-op-aarav-002', email: 'aarav.sharma@autrail.io', password: 'Password123!', fullName: 'Aarav Sharma', role: 'Dispatcher', roleSlug: 'dispatcher', isActive: true }],
  ['usr-maint-priya-003', { id: 'usr-maint-priya-003', email: 'priya.patel@autrail.io', password: 'Password123!', fullName: 'Priya Patel', role: 'Maintenance Staff', roleSlug: 'maintenance_staff', isActive: true }],
  ['usr-driver-rohan-004', { id: 'usr-driver-rohan-004', email: 'rohan.verma@autrail.io', password: 'Password123!', fullName: 'Rohan Verma', role: 'Driver', roleSlug: 'driver', driverId: 'drv-4', isActive: true }],
  ['usr-acct-neha-006', { id: 'usr-acct-neha-006', email: 'neha.kapoor@autrail.io', password: 'Password123!', fullName: 'Neha Kapoor', role: 'Accountant / Finance', roleSlug: 'accountant_finance', isActive: true }],
  ['usr-viewer-kabir-007', { id: 'usr-viewer-kabir-007', email: 'kabir.singh@autrail.io', password: 'Password123!', fullName: 'Kabir Singh', role: 'Viewer', roleSlug: 'viewer', isActive: true }]
]);

let serverRoles = INITIAL_ROLES.map((r) => ({ ...r }));
let serverMatrix = JSON.parse(JSON.stringify(INITIAL_ROLE_PERMISSIONS));
let serverTrips = initialTrips.map((t) => ({ ...t }));
const serverAuditLogs = [];

function logAudit({ actorId = null, actorEmail = 'anonymous', action, entityType, entityId = null, details = {}, status = 'SUCCESS' }) {
  const sanitized = {};
  for (const [k, v] of Object.entries(details || {})) {
    if (/(password|token|secret|hash)/i.test(k)) {
      sanitized[k] = '[REDACTED]';
    } else {
      sanitized[k] = v;
    }
  }
  serverAuditLogs.unshift({
    id: `srv-audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorId,
    actorEmail,
    action,
    entityType,
    entityId,
    details: sanitized,
    status,
    createdAt: new Date().toISOString()
  });
  if (serverAuditLogs.length > 500) serverAuditLogs.length = 500;
  delCachePrefix('audit:').catch(() => {});
}

export function signServerToken(userId) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, iat: Date.now(), exp: Date.now() + 24 * 60 * 60 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', SERVER_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyServerToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SERVER_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed.uid || (parsed.exp && Date.now() > parsed.exp)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function resolveUserContext(user) {
  if (!user || user.isActive === false) return { role: null, permissions: {} };
  const role = serverRoles.find((r) => r.slug === normalizeRoleSlug(user.roleSlug || user.role) && r.isActive !== false);
  if (!role) return { role: null, permissions: {} };
  const permissions = serverMatrix[role.slug] || {};
  return { role, permissions };
}

function sanitizeUser(u) {
  if (!u) return null;
  const { password, passwordHash, ...safe } = u;
  return safe;
}

function sendJson(res, statusCode, body, cacheStatus = null) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  if (cacheStatus) {
    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('X-Cache-Backend', getCacheBackend());
  }
  res.end(JSON.stringify(body));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Malformed JSON payload'));
      }
    });
  });
}

async function authenticateRequest(req) {
  const auth = req.headers['authorization'] || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();

  // 1. Check AUTRAIL HMAC session token
  const decoded = verifyServerToken(token);
  if (decoded) {
    const user = serverUsers.get(decoded.uid);
    if (!user || user.isActive === false) return null;
    return user;
  }

  // 2. Check Supabase OAuth 2.1 JWT access token via JWKS
  if (token.split('.').length === 3) {
    const verified = await verifySupabaseOAuthJwt(token);
    if (!verified) return null;
    const matched = Array.from(serverUsers.values()).find(
      (u) => u.id === verified.sub || (verified.email && u.email.toLowerCase() === verified.email.toLowerCase())
    );
    const resolved = matched || {
      id: verified.sub,
      email: verified.email || 'oauth-client@autrail.io',
      fullName: verified.email || 'OAuth Client User',
      role: 'Viewer',
      roleSlug: 'viewer',
      isActive: true,
    };
    if (resolved.isActive === false) return null;
    return { ...resolved, oauthClientId: verified.clientId, oauthScopes: verified.scopes };
  }

  return null;
}

async function requirePermission(req, res, permissionCode) {
  const user = await authenticateRequest(req);
  if (!user) {
    sendJson(res, 401, { success: false, status: 401, error: 'Unauthorized: Valid authentication token required.' });
    return null;
  }
  const { role, permissions } = resolveUserContext(user);
  const scopeAllowed = !user.oauthClientId || isOAuthScopePermitted(user.oauthScopes, permissionCode);
  if (!role || !permissions[permissionCode] || !scopeAllowed) {
    logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'ACCESS_DENIED',
      entityType: 'api_endpoint',
      entityId: req.url,
      details: { requiredPermission: permissionCode, role: user.role },
      status: 'DENIED'
    });
    sendJson(res, 403, {
      success: false,
      status: 403,
      error: `Forbidden: Missing required permission "${permissionCode}".`
    });
    return null;
  }
  return { user, role, permissions, scope: permissions[permissionCode] };
}

export function rbacApiPlugin() {
  return {
    name: 'autrail-rbac-api',
    configureServer(server) {
      server.middlewares.use('/api', async (req, res, next) => {
        const urlPath = (req.url || '/').split('?')[0];

        // Allow /api/tracking/location to fall through to gpsIngestionEndpoint after auth check
        if (urlPath === '/tracking/location') {
          const apiKey = req.headers['x-telemetry-key'];
          const expectedKey = process.env.VITE_TELEMETRY_API_KEY || 'autrail-telemetry-demo-key-2025';
          const user = await authenticateRequest(req);
          if (!user && apiKey !== expectedKey) {
            return sendJson(res, 401, {
              success: false,
              status: 401,
              error: 'Unauthorized: Telemetry API key or authenticated session required.'
            });
          }
          if (user) {
            const { permissions } = resolveUserContext(user);
            if (!permissions['gps.view'] && !permissions['trips.update_status']) {
              return sendJson(res, 403, {
                success: false,
                status: 403,
                error: 'Forbidden: Insufficient permissions for GPS telemetry ingestion.'
              });
            }
          }
          return next();
        }

        try {
          // 1. POST /api/auth/session — Issue signed server token after credential verification
          if (urlPath === '/auth/session' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const email = String(body.email || '').trim().toLowerCase();
            const password = String(body.password || '');
            const matched = Array.from(serverUsers.values()).find((u) => u.email.toLowerCase() === email);
            if (!matched || matched.password !== password) {
              logAudit({ actorEmail: email || 'unknown', action: 'AUTH_LOGIN_FAILED', entityType: 'auth', status: 'FAILED' });
              return sendJson(res, 401, { success: false, status: 401, error: 'Invalid credentials.' });
            }
            if (matched.isActive === false) {
              logAudit({ actorId: matched.id, actorEmail: matched.email, action: 'AUTH_BLOCKED_INACTIVE', entityType: 'auth', status: 'DENIED' });
              return sendJson(res, 403, { success: false, status: 403, error: 'Account is deactivated.' });
            }
            const token = signServerToken(matched.id);
            const { permissions } = resolveUserContext(matched);
            return sendJson(res, 200, { success: true, token, user: sanitizeUser(matched), permissions });
          }

          // 2. GET /api/rbac/me — Current authenticated user's server-resolved permissions
          if (urlPath === '/rbac/me' && req.method === 'GET') {
            const user = await authenticateRequest(req);
            if (!user) return sendJson(res, 401, { success: false, status: 401, error: 'Unauthorized' });
            const cacheKey = `rbac:me:${user.id}`;
            const cached = await getCache(cacheKey);
            if (cached) return sendJson(res, 200, cached, 'HIT');
            const { role, permissions } = resolveUserContext(user);
            const payload = { success: true, user: sanitizeUser(user), role, permissions };
            await setCache(cacheKey, payload, 60);
            return sendJson(res, 200, payload, 'MISS');
          }

          // 3. GET /api/rbac/roles
          if (urlPath === '/rbac/roles' && req.method === 'GET') {
            const ctx = await requirePermission(req, res, 'permissions.manage');
            if (!ctx) return;
            const cacheKey = 'rbac:roles';
            const cached = await getCache(cacheKey);
            if (cached) return sendJson(res, 200, cached, 'HIT');
            const payload = { success: true, roles: serverRoles, permissions: INITIAL_PERMISSIONS, matrix: serverMatrix };
            await setCache(cacheKey, payload, 300);
            return sendJson(res, 200, payload, 'MISS');
          }

          // 4. POST /api/rbac/roles
          if (urlPath === '/rbac/roles' && req.method === 'POST') {
            const ctx = await requirePermission(req, res, 'permissions.manage');
            if (!ctx) return;
            const body = await readJsonBody(req);
            const name = String(body.name || '').trim();
            if (name.length < 2) return sendJson(res, 400, { success: false, error: 'Role name must be at least 2 characters.' });
            const slug = normalizeRoleSlug(name);
            if (serverRoles.some((r) => r.slug === slug)) {
              return sendJson(res, 409, { success: false, error: `Role "${name}" already exists.` });
            }
            const newRole = { id: `role-${Date.now()}`, slug, name, description: String(body.description || ''), isSystem: false, isActive: true, hierarchyLevel: 15 };
            serverRoles.push(newRole);
            serverMatrix[slug] = {};
            await delCache('rbac:roles');
            logAudit({ actorId: ctx.user.id, actorEmail: ctx.user.email, action: 'ROLE_CREATED', entityType: 'role', entityId: slug, details: { name }, status: 'SUCCESS' });
            return sendJson(res, 201, { success: true, role: newRole });
          }

          // 5. PUT /api/rbac/matrix
          if (urlPath === '/rbac/matrix' && req.method === 'PUT') {
            const ctx = await requirePermission(req, res, 'permissions.manage');
            if (!ctx) return;
            const body = await readJsonBody(req);
            if (!body.matrix || typeof body.matrix !== 'object') {
              return sendJson(res, 400, { success: false, error: 'Invalid permission matrix payload.' });
            }
            serverMatrix = {
              ...body.matrix,
              super_admin: {
                ...(body.matrix.super_admin || INITIAL_ROLE_PERMISSIONS.super_admin),
                'permissions.manage': 'all',
                'users.view': 'all',
                'users.assign_role': 'all',
                'audit_logs.view': 'all',
                'settings.manage': 'all'
              }
            };
            await delCache('rbac:roles');
            await delCachePrefix('rbac:me:');
            logAudit({ actorId: ctx.user.id, actorEmail: ctx.user.email, action: 'PERMISSIONS_MATRIX_UPDATED', entityType: 'role_permissions', status: 'SUCCESS' });
            return sendJson(res, 200, { success: true, matrix: serverMatrix });
          }

          // 6. GET /api/users
          if (urlPath === '/users' && req.method === 'GET') {
            const ctx = await requirePermission(req, res, 'users.view');
            if (!ctx) return;
            const cacheKey = 'users:list';
            const cached = await getCache(cacheKey);
            if (cached) return sendJson(res, 200, cached, 'HIT');
            const users = Array.from(serverUsers.values()).map(sanitizeUser);
            const payload = { success: true, users };
            await setCache(cacheKey, payload, 60);
            return sendJson(res, 200, payload, 'MISS');
          }

          // 7. PATCH /api/users/:id/role
          const roleMatch = urlPath.match(/^\/users\/([^/]+)\/role$/);
          if (roleMatch && req.method === 'PATCH') {
            const ctx = await requirePermission(req, res, 'users.assign_role');
            if (!ctx) return;
            const targetId = roleMatch[1];
            if (targetId === ctx.user.id) {
              logAudit({ actorId: ctx.user.id, actorEmail: ctx.user.email, action: 'SELF_ROLE_ESCALATION_BLOCKED', entityType: 'user', entityId: targetId, status: 'DENIED' });
              return sendJson(res, 403, { success: false, status: 403, error: 'Forbidden: Users cannot modify their own role.' });
            }
            const body = await readJsonBody(req);
            const nextSlug = normalizeRoleSlug(body.roleSlug);
            const nextRole = serverRoles.find((r) => r.slug === nextSlug && r.isActive);
            if (!nextRole) return sendJson(res, 400, { success: false, error: 'Invalid or inactive role.' });

            const targetUser = serverUsers.get(targetId);
            if (!targetUser) return sendJson(res, 404, { success: false, error: 'User not found.' });

            if (ctx.role.slug !== 'super_admin' && nextRole.hierarchyLevel >= ctx.role.hierarchyLevel) {
              return sendJson(res, 403, { success: false, status: 403, error: 'Forbidden: Cannot assign a role equal to or higher than your own.' });
            }
            if (targetUser.roleSlug === 'super_admin' && nextRole.slug !== 'super_admin') {
              const activeSupers = Array.from(serverUsers.values()).filter((u) => u.roleSlug === 'super_admin' && u.isActive);
              if (activeSupers.length <= 1) {
                return sendJson(res, 400, { success: false, error: 'Cannot demote the last active Super Admin.' });
              }
            }

            targetUser.role = nextRole.name;
            targetUser.roleSlug = nextRole.slug;
            await delCache('users:list');
            await delCache(`rbac:me:${targetId}`);
            logAudit({ actorId: ctx.user.id, actorEmail: ctx.user.email, action: 'USER_ROLE_CHANGED', entityType: 'user', entityId: targetId, details: { newRole: nextRole.name }, status: 'SUCCESS' });
            return sendJson(res, 200, { success: true, user: sanitizeUser(targetUser) });
          }

          // 8. PATCH /api/users/:id/status
          const statusMatch = urlPath.match(/^\/users\/([^/]+)\/status$/);
          if (statusMatch && req.method === 'PATCH') {
            const ctx = await requirePermission(req, res, 'users.edit');
            if (!ctx) return;
            const targetId = statusMatch[1];
            const body = await readJsonBody(req);
            const nextActive = Boolean(body.isActive);
            if (targetId === ctx.user.id && !nextActive) {
              return sendJson(res, 400, { success: false, error: 'Cannot deactivate your own account.' });
            }
            const targetUser = serverUsers.get(targetId);
            if (!targetUser) return sendJson(res, 404, { success: false, error: 'User not found.' });
            if (!nextActive && targetUser.roleSlug === 'super_admin') {
              const activeSupers = Array.from(serverUsers.values()).filter((u) => u.roleSlug === 'super_admin' && u.isActive);
              if (activeSupers.length <= 1) {
                return sendJson(res, 400, { success: false, error: 'Cannot deactivate the last active Super Admin.' });
              }
            }
            targetUser.isActive = nextActive;
            await delCache('users:list');
            await delCache(`rbac:me:${targetId}`);
            logAudit({ actorId: ctx.user.id, actorEmail: ctx.user.email, action: nextActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED', entityType: 'user', entityId: targetId, status: 'SUCCESS' });
            return sendJson(res, 200, { success: true, user: sanitizeUser(targetUser) });
          }

          // 9. GET /api/trips and GET /api/trips/:id (Record-level ownership enforcement for Drivers)
          if (urlPath === '/trips' && req.method === 'GET') {
            const ctx = await requirePermission(req, res, 'trips.view');
            if (!ctx) return;
            const scopeKey = ctx.scope === 'assigned' ? `driver:${ctx.user.driverId}` : 'all';
            const cacheKey = `trips:list:${scopeKey}`;
            const cached = await getCache(cacheKey);
            if (cached) return sendJson(res, 200, cached, 'HIT');
            const filtered = ctx.scope === 'assigned'
              ? serverTrips.filter((t) => t.assignedDriverId === ctx.user.driverId)
              : serverTrips;
            const payload = { success: true, trips: filtered };
            await setCache(cacheKey, payload, 60);
            return sendJson(res, 200, payload, 'MISS');
          }

          const tripMatch = urlPath.match(/^\/trips\/([^/]+)$/);
          if (tripMatch && req.method === 'GET') {
            const ctx = await requirePermission(req, res, 'trips.view');
            if (!ctx) return;
            const cacheKey = `trips:item:${tripMatch[1]}`;
            let trip = await getCache(cacheKey);
            const cacheHit = Boolean(trip);
            if (!trip) {
              trip = serverTrips.find((t) => t.id === tripMatch[1]);
              if (trip) await setCache(cacheKey, trip, 60);
            }
            if (!trip) return sendJson(res, 404, { success: false, error: 'Trip not found.' });
            if (ctx.scope === 'assigned' && trip.assignedDriverId !== ctx.user.driverId) {
              logAudit({ actorId: ctx.user.id, actorEmail: ctx.user.email, action: 'IDOR_TRIP_BLOCKED', entityType: 'trip', entityId: trip.id, status: 'DENIED' });
              return sendJson(res, 403, { success: false, status: 403, error: 'Forbidden: You may only access trips assigned to you.' });
            }
            return sendJson(res, 200, { success: true, trip }, cacheHit ? 'HIT' : 'MISS');
          }

          // 10. GET /api/audit-logs
          if (urlPath === '/audit-logs' && req.method === 'GET') {
            const ctx = await requirePermission(req, res, 'audit_logs.view');
            if (!ctx) return;
            const cacheKey = 'audit:logs';
            const cached = await getCache(cacheKey);
            if (cached) return sendJson(res, 200, cached, 'HIT');
            const payload = { success: true, logs: serverAuditLogs };
            await setCache(cacheKey, payload, 15);
            return sendJson(res, 200, payload, 'MISS');
          }

          // 11. GET /api/cache/status — Inspect Redis / fallback cache hit rate
          if (urlPath === '/cache/status' && req.method === 'GET') {
            const ctx = await requirePermission(req, res, 'settings.manage');
            if (!ctx) return;
            return sendJson(res, 200, { success: true, cache: getCacheStats() });
          }

          return next();
        } catch (err) {
          return sendJson(res, 400, { success: false, error: err.message || 'Bad Request' });
        }
      });
    }
  };
}
