/**
 * AUTRAIL OAuth 2.1 Authorization Server & OIDC Service
 * Uses official @supabase/supabase-js v2.118+ supabase.auth.oauth methods
 * and live Supabase project discovery endpoints.
 */
import { supabase, isSupabaseConfigured, getSupabaseProjectUrl } from './supabaseClient';

export const OAUTH_SCOPE_CATALOG = {
  openid: {
    label: 'OpenID Connect Identity',
    description: 'Verify your AUTRAIL identity (subject ID & signed ID token).',
    category: 'OIDC',
  },
  email: {
    label: 'Email Address',
    description: 'Read your primary AUTRAIL email address and verification status.',
    category: 'OIDC',
  },
  profile: {
    label: 'Operator Profile',
    description: 'Read your display name, role metadata, and avatar URL.',
    category: 'OIDC',
  },
  phone: {
    label: 'Phone Number',
    description: 'Read your registered operator contact phone number.',
    category: 'OIDC',
  },
  'vehicles:read': {
    label: 'Read Fleet Vehicles',
    description: 'View vehicle registry, status, odometer, and assigned drivers.',
    category: 'Fleet',
  },
  'vehicles:write': {
    label: 'Manage Fleet Vehicles',
    description: 'Create, update, or decommission fleet vehicle records.',
    category: 'Fleet',
  },
  'maintenance:read': {
    label: 'Read Maintenance',
    description: 'View preventive maintenance schedules and service history.',
    category: 'Fleet',
  },
  'maintenance:write': {
    label: 'Manage Maintenance',
    description: 'Create or complete maintenance work orders and schedules.',
    category: 'Fleet',
  },
  'fuel:read': {
    label: 'Read Fuel Logs',
    description: 'View fuel purchase records, costs, and anomaly flags.',
    category: 'Fleet',
  },
  'tracking:read': {
    label: 'Read Live Tracking',
    description: 'View vehicle GPS coordinates, routes, and geofence alerts.',
    category: 'Fleet',
  },
  'analytics:read': {
    label: 'Read Fleet Analytics',
    description: 'View aggregated fleet utilization and operational reports.',
    category: 'Fleet',
  },
};

export function describeScope(scope) {
  return (
    OAUTH_SCOPE_CATALOG[scope] || {
      label: scope,
      description: `Access scoped permission "${scope}" (enforced via verified JWT & Supabase RLS).`,
      category: 'Custom',
    }
  );
}

export function getOAuthEndpoints() {
  const base = getSupabaseProjectUrl().replace(/\/+$/, '');
  return {
    baseUrl: base,
    authorization: `${base}/auth/v1/oauth/authorize`,
    token: `${base}/auth/v1/oauth/token`,
    jwks: `${base}/auth/v1/.well-known/jwks.json`,
    oauthDiscovery: `${base}/.well-known/oauth-authorization-server/auth/v1`,
    oidcDiscovery: `${base}/auth/v1/.well-known/openid-configuration`,
    userinfo: `${base}/auth/v1/oauth/userinfo`,
  };
}

function ensureOAuthSdk() {
  if (!isSupabaseConfigured() || !supabase || !supabase.auth?.oauth) {
    throw new Error('Supabase OAuth 2.1 Server SDK is unavailable.');
  }
  return supabase.auth.oauth;
}

export async function fetchAuthorizationDetails(authorizationId) {
  const oauth = ensureOAuthSdk();
  const { data, error } = await oauth.getAuthorizationDetails(authorizationId);
  if (error) throw new Error(error.message || 'Failed to load authorization request details.');
  return data;
}

export async function approveOAuthRequest(authorizationId) {
  const oauth = ensureOAuthSdk();
  const { data, error } = await oauth.approveAuthorization(authorizationId);
  if (error) throw new Error(error.message || 'Failed to approve authorization request.');
  return data;
}

export async function denyOAuthRequest(authorizationId) {
  const oauth = ensureOAuthSdk();
  const { data, error } = await oauth.denyAuthorization(authorizationId);
  if (error) throw new Error(error.message || 'Failed to deny authorization request.');
  return data;
}

export async function listUserOAuthGrants() {
  const oauth = ensureOAuthSdk();
  const { data, error } = await oauth.listGrants();
  if (error) throw new Error(error.message || 'Failed to list OAuth grants.');
  return Array.isArray(data) ? data : data?.grants || [];
}

export async function revokeUserOAuthGrant(clientId) {
  const oauth = ensureOAuthSdk();
  const { data, error } = await oauth.revokeGrant(clientId);
  if (error) throw new Error(error.message || 'Failed to revoke OAuth grant.');
  return data;
}

