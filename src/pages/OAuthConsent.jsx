import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldCheck, ExternalLink, AlertCircle, CheckCircle2, XCircle, Loader2, Lock, Info } from 'lucide-react';
import Button from '../components/common/Button';
import { useAuth } from '../context/AuthContext';
import {
  fetchAuthorizationDetails,
  approveOAuthRequest,
  denyOAuthRequest,
  describeScope,
} from '../services/oauthServerService';
import { auditLogService } from '../services/auditLogService';

export default function OAuthConsent() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading, user, profile } = useAuth();

  const authorizationId = searchParams.get('authorization_id') || '';

  const [details, setDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Redirect to email/password login if unauthenticated, preserving authorization_id
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      navigate('/login', { state: { from: location }, replace: true });
    }
  }, [isLoading, isAuthenticated, navigate, location]);

  // Fetch verified authorization details from Supabase OAuth 2.1 Server
  useEffect(() => {
    if (isLoading || !isAuthenticated) return;
    if (!authorizationId) {
      setError('Missing authorization_id parameter in OAuth request.');
      setLoadingDetails(false);
      return;
    }

    let active = true;
    (async () => {
      try {
        setLoadingDetails(true);
        setError('');
        const data = await fetchAuthorizationDetails(authorizationId);
        if (active) {
          setDetails(data);
          if (data?.redirect_url) {
            window.location.assign(data.redirect_url);
          }
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Invalid or expired OAuth authorization request.');
        }
      } finally {
        if (active) setLoadingDetails(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [isLoading, isAuthenticated, authorizationId]);

  const handleDecision = async (approved) => {
    if (!authorizationId || submitting) return;
    try {
      setSubmitting(true);
      setError('');
      const res = approved
        ? await approveOAuthRequest(authorizationId)
        : await denyOAuthRequest(authorizationId);

      auditLogService.record({
        actorId: user?.id,
        actorEmail: profile?.email || user?.email,
        action: approved ? 'OAUTH_CONSENT_APPROVED' : 'OAUTH_CONSENT_DENIED',
        entityType: 'oauth_client',
        entityId: details?.client?.id || details?.client_id || authorizationId,
        details: {
          clientName: details?.client?.name,
          scopes: details?.scope,
        },
        status: approved ? 'SUCCESS' : 'DENIED',
      });

      if (res?.redirect_url) {
        window.location.assign(res.redirect_url);
      } else {
        setError('Authorization server did not return a redirect URL.');
      }
    } catch (err) {
      setError(err.message || 'Failed to submit authorization decision.');
      setSubmitting(false);
    }
  };

  const scopes = String(details?.scope || '')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const clientName = details?.client?.name || details?.client_name || 'External Application';
  const redirectUri = details?.redirect_uri || details?.redirect_url || 'Verified Callback URI';

  return (
    <div className="min-h-screen bg-[#101116] flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#17191f] border border-[#2b2e38] rounded-xl p-7 shadow-2xl space-y-5">
        {/* AUTRAIL Header */}
        <div className="flex items-center justify-between border-b border-[#252730] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#b49aff] text-[#17131f] flex items-center justify-center font-extrabold text-base">
              A
            </div>
            <div>
              <p className="text-[10px] font-mono text-[#858894] uppercase tracking-wider m-0">
                AUTRAIL OAuth 2.1 Authorization
              </p>
              <h1 className="text-base font-bold text-[#f0f0f4] m-0">
                Application Access Request
              </h1>
            </div>
          </div>
          <ShieldCheck className="w-5 h-5 text-[#8be0b3]" />
        </div>

        {loadingDetails ? (
          <div className="py-10 text-center space-y-3">
            <Loader2 className="w-7 h-7 text-[#b49aff] animate-spin mx-auto" />
            <p className="text-xs text-[#858894]">Verifying OAuth 2.1 authorization request...</p>
          </div>
        ) : error ? (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-red-950/40 border border-red-800/60 flex items-start gap-3 text-xs text-red-200">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div>
                <b className="block text-red-300 mb-1">Authorization Error</b>
                <span>{error}</span>
              </div>
            </div>
            <Button variant="quiet" onClick={() => navigate('/overview')} className="w-full">
              Return to AUTRAIL Cockpit
            </Button>
          </div>
        ) : (
          <>
            {/* Requesting App Identity */}
            <div className="p-4 rounded-lg bg-[#121319] border border-[#252730] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#f0f0f4]">{clientName}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#24212f] text-[#c4b3ff] border border-[#40375b]">
                  PKCE OAuth 2.1
                </span>
              </div>
              <p className="text-[11px] text-[#aeb0ba] m-0">
                wants to access your AUTRAIL account (<b className="text-[#f0f0f4]">{profile?.email || user?.email}</b>).
              </p>
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#747783] pt-1 break-all">
                <ExternalLink className="w-3 h-3 shrink-0" />
                <span>Redirect: {redirectUri}</span>
              </div>
            </div>

            {/* Requested Scopes */}
            <div className="space-y-2">
              <p className="text-[10px] font-mono uppercase text-[#858894] tracking-wider m-0">
                Requested Permissions ({scopes.length || 1})
              </p>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {(scopes.length > 0 ? scopes : ['openid']).map((scope) => {
                  const info = describeScope(scope);
                  return (
                    <div
                      key={scope}
                      className="p-3 rounded-lg bg-[#121319] border border-[#252730] flex items-start gap-2.5"
                    >
                      <Lock className="w-3.5 h-3.5 text-[#b49aff] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#f0f0f4]">{info.label}</span>
                          <code className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-[#20222a] text-[#8be0b3]">
                            {scope}
                          </code>
                        </div>
                        <p className="text-[11px] text-[#858894] m-0 mt-0.5">{info.description}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Authorization Explanation */}
            <div className="p-3 rounded-lg bg-[#121319] border border-[#252730] flex items-start gap-2 text-[11px] text-[#858894]">
              <Info className="w-3.5 h-3.5 text-[#b49aff] shrink-0 mt-0.5" />
              <span>
                Approving grants <b className="text-[#f0f0f4]">{clientName}</b> scoped OAuth 2.1 access enforced by verified JWT claims and Row Level Security. You can revoke access anytime in OAuth 2.1 Clients.
              </span>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3 pt-2">
              <Button
                variant="quiet"
                disabled={submitting}
                onClick={() => handleDecision(false)}
                icon={XCircle}
                className="flex-1 border border-[#2b2e38]"
              >
                Deny Access
              </Button>
              <Button
                variant="primary"
                disabled={submitting}
                onClick={() => handleDecision(true)}
                icon={CheckCircle2}
                className="flex-1"
              >
                {submitting ? 'Authorizing...' : 'Approve & Continue'}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

