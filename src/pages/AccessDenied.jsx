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
      <div className="max-w-md w-full bg-[#17191f] border border-[#292c35] rounded-2xl p-8 shadow-2xl text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#2a161b] border border-[#522931] text-[#f87171] flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#2a161b] text-[#f87171] border border-[#522931]">
            HTTP 403 · Access Denied
          </span>
          <h1 className="text-xl font-bold text-[#f0f0f4] tracking-tight m-0">
            Unauthorized Resource
          </h1>
          <p className="text-xs text-[#898c98] leading-relaxed m-0">
            Your current role (<span className="font-semibold text-[#f0f0f4]">{profile?.role || 'Viewer'}</span>) does not have permission to access this module.
          </p>
          {requiredPermission && (
            <p className="text-[11px] font-mono text-[#c4b3ff] bg-[#24212f] border border-[#3b3353] rounded-lg px-3 py-1.5 inline-block mt-2">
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
