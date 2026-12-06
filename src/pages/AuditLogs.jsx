import React, { useState, useMemo } from 'react';
import { ScrollText, RefreshCw, ShieldAlert, CheckCircle2, XCircle } from 'lucide-react';
import SearchBar from '../components/common/SearchBar';
import Button from '../components/common/Button';
import { auditLogService } from '../services/auditLogService';

export default function AuditLogs() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [refreshTick, setRefreshTick] = useState(0);

  const logs = useMemo(
    () => auditLogService.getLogs({ search, status: statusFilter }),
    [search, statusFilter, refreshTick]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex items-end justify-between py-2 max-md:flex-col max-md:items-start max-md:gap-4">
        <div>
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-0.5">
            Security & Compliance Trail
          </span>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight m-0">
            Audit Logs
          </h1>
          <p className="text-xs text-slate-500 mt-1 mb-0">
            Immutable log of role assignments, permission matrix updates, account changes, and denied access attempts.
          </p>
        </div>

        <Button variant="quiet" icon={RefreshCw} onClick={() => setRefreshTick((t) => t + 1)}>
          Refresh
        </Button>
      </section>

      {/* Toolbar */}
      <div className="bg-white/95 border border-slate-200/90 rounded-2xl p-4 shadow-liquid-card flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap flex-1">
          <SearchBar
            value={search}
            onChange={setSearch}
            onClear={() => setSearch('')}
            placeholder="Search actor, action, target entity..."
            width="w-72 max-sm:w-full"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 outline-none focus:border-[#2879E8]"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUCCESS">Success</option>
            <option value="DENIED">Denied</option>
            <option value="FAILED">Failed</option>
          </select>
        </div>

        <span className="text-xs font-semibold text-slate-500 tabular-nums">
          {logs.length} event{logs.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white/95 border border-slate-200/90 rounded-2xl shadow-liquid-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Target</th>
                <th className="py-3 px-4">Details</th>
                <th className="py-3 px-4">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No matching audit events found.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-4 text-slate-500 font-mono text-[11px] whitespace-nowrap tabular-nums">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-800">{log.actorEmail}</td>
                    <td className="py-2.5 px-4">
                      <code className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[11px] font-semibold">
                        {log.action}
                      </code>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      <span className="font-medium">{log.entityType}</span>
                      {log.entityId && <span className="text-slate-400"> · {log.entityId}</span>}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 font-mono text-[11px] max-w-[260px] truncate">
                      {JSON.stringify(log.details || {})}
                    </td>
                    <td className="py-2.5 px-4">
                      {log.status === 'SUCCESS' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" /> SUCCESS
                        </span>
                      ) : log.status === 'DENIED' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          <ShieldAlert className="w-3 h-3" /> DENIED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          <XCircle className="w-3 h-3" /> FAILED
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
