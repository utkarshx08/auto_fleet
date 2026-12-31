/**
 * AUTRAIL OAuth 2.1 / OIDC JWT Verifier
 * Verifies Supabase Auth OAuth 2.1 JWT access tokens & ID tokens against
 * the live project's JWKS public keys (ES256 / RS256) using Node crypto.
 */
import crypto from 'crypto';

const DEFAULT_SUPABASE_URL = 'https://lwanxveuxcgnsedoragt.supabase.co';
let jwksCache = { keys: [], fetchedAt: 0 };
const JWKS_TTL_MS = 10 * 60 * 1000;

function getIssuerBase() {
  const base = (process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  return `${base}/auth/v1`;
}

export async function fetchJwks(forceRefresh = false) {
  if (!forceRefresh && jwksCache.keys.length > 0 && Date.now() - jwksCache.fetchedAt < JWKS_TTL_MS) {
    return jwksCache.keys;
  }

  const jwksUrl = `${getIssuerBase()}/.well-known/jwks.json`;
  const res = await fetch(jwksUrl);
  if (!res.ok) {
    throw new Error(`Failed to fetch JWKS (${res.status})`);
  }
  const data = await res.json();
  const keys = Array.isArray(data?.keys) ? data.keys : [];
  jwksCache = { keys, fetchedAt: Date.now() };
  return keys;
}

function decodeBase64UrlJson(segment) {
  const raw = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(raw);
}

export async function verifySupabaseOAuthJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const [headerB64, payloadB64, sigB64] = parts;
    const header = decodeBase64UrlJson(headerB64);
    const payload = decodeBase64UrlJson(payloadB64);

    if (!header?.alg || !['ES256', 'RS256'].includes(header.alg)) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || nowSec >= payload.exp) return null;
    if (payload.nbf && nowSec < payload.nbf) return null;
    if (payload.iss !== getIssuerBase()) return null;

    let keys = await fetchJwks(false);
    let jwk = keys.find((k) => !header.kid || k.kid === header.kid);
    if (!jwk) {
      keys = await fetchJwks(true);
      jwk = keys.find((k) => !header.kid || k.kid === header.kid);
    }
    if (!jwk) return null;

    const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    const signingInput = Buffer.from(`${headerB64}.${payloadB64}`);
    const signature = Buffer.from(sigB64, 'base64url');

    const verified =
      header.alg === 'ES256'
        ? crypto.verify('sha256', signingInput, { key: publicKey, dsaEncoding: 'ieee-p1363' }, signature)
        : crypto.verify('sha256', signingInput, publicKey, signature);

    if (!verified) return null;

    const scopes = Array.isArray(payload.scope)
      ? payload.scope
      : String(payload.scope || '')
          .split(/\s+/)
          .filter(Boolean);

    return {
      sub: payload.sub,
      email: payload.email || null,
      clientId: payload.client_id || null,
      scopes,
      claims: payload,
    };
  } catch {
    return null;
  }
}

export function isOAuthScopePermitted(scopes, permissionCode) {
  if (!Array.isArray(scopes) || scopes.length === 0) return false;
  const scopeMap = {
    'vehicles.view': ['vehicles:read', 'vehicles:write'],
    'vehicles.create': ['vehicles:write'],
    'vehicles.edit': ['vehicles:write'],
    'vehicles.delete': ['vehicles:write'],
    'maintenance.view': ['maintenance:read', 'maintenance:write'],
    'maintenance.create': ['maintenance:write'],
    'maintenance.edit': ['maintenance:write'],
    'fuel.view': ['fuel:read'],
    'gps.view': ['tracking:read'],
    'geofencing.view': ['tracking:read'],
    'trips.view': ['tracking:read', 'analytics:read'],
    'reports.view': ['analytics:read'],
  };
  const allowedScopes = scopeMap[permissionCode];
  if (!allowedScopes) return false;
  return allowedScopes.some((s) => scopes.includes(s));
}
