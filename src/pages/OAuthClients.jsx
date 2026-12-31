import React, { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, Copy, Check, RefreshCw, Trash2, ExternalLink, Lock, AlertCircle } from 'lucide-react';
import Button from '../components/common/Button';
import {
  OAUTH_SCOPE_CATALOG,
  getOAuthEndpoints,
  listUserOAuthGrants,
  revokeUserOAuthGrant,
} from '../services/oauthServerService';

export default function OAuthClients() {
  const endpoints = getOAuthEndpoints();
  const [grants, setGrants] = useState([]);
  const [loadingGrants, setLoadingGrants] = useState(true);
  const [grantsError, setGrantsError] = useState('');
  const [oidcMeta, setOidcMeta] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');

  const loadData = async () => {
    setLoadingGrants(true);
    setGrantsError('');
    try {
      const list = await listUserOAuthGrants();
      setGrants(list);
    } catch (err) {
      setGrantsError(err.message || 'Sign in with Supabase Auth to view active OAuth grants.');
    } finally {
      setLoadingGrants(false);
    }

    try {
      const res = await fetch(endpoints.oidcDiscovery);
      if (res.ok) {
        setOidcMeta(await res.json());
      }
    } catch {
      // Ignore discovery fetch error
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCopy = (label, value) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const handleRevoke = async (clientId) => {
    try {
      await revokeUserOAuthGrant(clientId);
      setGrants((prev) => prev.filter((g) => (g.client?.id || g.client_id) !== clientId));
    } catch (err) {
      setGrantsError(err.message || 'Failed to revoke OAuth grant.');
    }
  };

  const endpointRows = [
    { label: 'Authorization Endpoint', url: endpoints.authorization },
    { label: 'Token Endpoint', url: endpoints.token },
    { label: 'JWKS Public Keys', url: endpoints.jwks },
    { label: 'OAuth 2.1 Discovery', url: endpoints.oauthDiscovery },
    { label: 'OpenID Connect Discovery', url: endpoints.oidcDiscovery },
  ];

  return (
    <div className="space-y-6 max-w-5xl pb-10">
      <div className="flex items-end justify-between border-b border-[#252730] pb-4 max-md:flex-col max-md:items-start max-md:gap-3">
        <div>
          <p className="font-mono text-[10px] tracking-[1.2px] text-[#858894] uppercase mb-1">
            Identity Provider & OAuth 2.1 Server
          </p>
          <h1 className="text-[28px] tracking-[-1px] font-bold text-[#f0f0f4] m-0">
            OAuth 2.1 Clients & OIDC<span className="text-[#ad91ff]">.</span>
          </h1>
          <p className="text-xs text-[#898c98] mt-1 m-0">
            Manage external application grants, inspect live OAuth 2.1 / OpenID Connect endpoints, and review supported scopes.
          </p>
        </div>
        <Button variant="quiet" onClick={loadData} icon={RefreshCw}>
          Refresh Discovery
        </Button>
      </div>

      {/* Live Discovery Status + Endpoints */}
      <div className="bg-[#17191f] border border-[#292c35] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#8be0b3]" />
            <h2 className="text-sm font-bold text-[#f0f0f4] m-0">
              Live Supabase OAuth 2.1 & OIDC Endpoints
            </h2>
          </div>
          <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-[#1c302a] text-[#8be0b3] border border-[#2c493d]">
            {oidcMeta?.issuer ? 'OIDC ACTIVE (PKCE S256 · ES256)' : 'CHECKING DISCOVERY'}
          </span>
        </div>

        <div className="space-y-2">
          {endpointRows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#121319] border border-[#252730] text-xs"
            >
              <div className="min-w-0">
                <span className="font-mono text-[10px] text-[#858894] uppercase block">{row.label}</span>
                <code className="text-[11px] font-mono text-[#e9e2ff] break-all">{row.url}</code>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(row.label, row.url)}
                className="p-1.5 rounded bg-[#20222a] hover:bg-[#2a2d38] border border-[#2b2e38] text-[#aeb0ba] shrink-0 cursor-pointer"
                title="Copy endpoint URL"
              >
                {copiedKey === row.label ? <Check className="w-3.5 h-3.5 text-[#8be0b3]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          ))}
        </div>

        <div className="p-3.5 rounded-lg bg-[#121319] border border-[#252730] text-[11px] text-[#aeb0ba] flex items-start gap-2.5">
          <ExternalLink className="w-4 h-4 text-[#b49aff] shrink-0 mt-0.5" />
          <div>
            <b className="text-[#f0f0f4]">Client Registration & Secrets:</b> Dynamic client registration is disabled by default. Register confidential or public PKCE clients in <b className="text-[#f0f0f4]">Supabase Dashboard → Authentication → OAuth Server</b> with Authorization URL set to <code className="text-[#8be0b3]">{window.location.origin}/oauth/consent</code>. Client secrets are never exposed in frontend code.
          </div>
        </div>
      </div>

      {/* Authorized Application Grants */}
      <div className="bg-[#17191f] border border-[#292c35] rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#b49aff]" />
          <h2 className="text-sm font-bold text-[#f0f0f4] m-0">Active Application Grants</h2>
        </div>

        {grantsError && (
          <div className="p-3 rounded-lg bg-[#20222a] border border-[#2b2e38] text-xs text-[#aeb0ba] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#edaa69] shrink-0" />
            <span>{grantsError}</span>
          </div>
        )}

        {!loadingGrants && grants.length === 0 && !grantsError && (
          <p className="text-xs text-[#858894] py-4 text-center">
            No external OAuth applications have been authorized for this account yet.
          </p>
        )}

        {grants.length > 0 && (
          <div className="space-y-2">
            {grants.map((grant) => {
              const cid = grant.client?.id || grant.client_id;
              const cname = grant.client?.name || cid;
              return (
                <div
                  key={cid}
                  className="p-3.5 rounded-lg bg-[#121319] border border-[#252730] flex items-center justify-between gap-3"
                >
                  <div>
                    <b className="text-xs text-[#f0f0f4] block">{cname}</b>
                    <span className="text-[10px] font-mono text-[#858894]">
                      Client ID: {cid} · Scopes: {(grant.scopes || []).join(', ') || 'openid'}
                    </span>
                  </div>
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={() => handleRevoke(cid)}
                    icon={Trash2}
                    className="text-red-400 hover:text-red-300"
                  >
                    Revoke
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Supported Scopes */}
      <div className="bg-[#17191f] border border-[#292c35] rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#8be0b3]" />
          <h2 className="text-sm font-bold text-[#f0f0f4] m-0">Supported OIDC & Fleet Scopes</h2>
        </div>
        <div className="grid grid-cols-2 max-md:grid-cols-1 gap-2.5">
          {Object.entries(OAUTH_SCOPE_CATALOG).map(([scope, info]) => (
            <div key={scope} className="p-3 rounded-lg bg-[#121319] border border-[#252730]">
              <div className="flex items-center justify-between gap-2">
                <code className="text-[11px] font-mono text-[#b49aff]">{scope}</code>
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#20222a] text-[#858894]">
                  {info.category}
                </span>
              </div>
              <p className="text-[11px] text-[#aeb0ba] mt-1 mb-0">{info.description}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

