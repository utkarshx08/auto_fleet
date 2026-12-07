import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, LayoutGrid } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Button from '../components/common/Button';

export default function AccessDenied({ requiredPermission }) {
  const navigate = useNavigate();
  const { profile, roleSlug } = useAuth();

  const homePath = roleSlug === 'driver' ? '/driver' : '/overview';

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white/95 border border-slate-200/90 rounded-2xl p-8 shadow-liquid-card text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200/70 text-rose-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/70">
            HTTP 403 · Access Denied
          </span>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight m-0">
            Unauthorized Resource
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed m-0">
            Your current role (<span className="font-semibold text-slate-900">{profile?.role || 'Viewer'}</span>) does not have permission to access this module.
          </p>
          {requiredPermission && (
            <p className="text-[11px] font-mono text-slate-500 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-1.5 inline-block mt-2">
              Required: {requiredPermission}
            </p>
          )}
        </div>

        <div className="flex items-center justify-center gap-2.5 pt-2">
          <Button
            variant="quiet"
            icon={ArrowLeft}
            onClick={() => navigate(-1)}
          >
            Go Back
          </Button>
          <Button
            variant="primary"
            icon={LayoutGrid}
            onClick={() => navigate(homePath, { replace: true })}
          >
            Return to Workspace
          </Button>
        </div>
      </div>
    </div>
  );
}
