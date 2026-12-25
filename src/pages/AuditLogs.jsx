import React, { useState, useMemo } from 'react';
import { RefreshCw, ShieldAlert, CheckCircle2, XCircle } from 'lucide-react';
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
          <span className="font-mono text-[10px] tracking-[1.2px] text-[#858894] uppercase block mb-1">
            Security & Compliance Trail
          </span>
          <h1 className="text-[28px] tracking-[-1px] font-bold text-[#f0f0f4] m-0">
            Audit Logs<span className="text-[#ad91ff]">.</span>
          </h1>
          <p className="text-xs text-[#898c98] mt-1 mb-0">
            Immutable log of role assignments, permission matrix updates, account changes, and denied access attempts.
          </p>
        </div>

        <Button variant="quiet" icon={RefreshCw} onClick={() => setRefreshTick((t) => t + 1)}>
          Refresh
        </Button>
      </section>

      {/* Toolbar */}
      <div className="bg-[#17191f] border border-[#292c35] rounded-[10px] p-4 flex items-center justify-between gap-3 flex-wrap">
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
            className="h-9 px-3 rounded-lg bg-[#20222a] border border-[#30333d] text-xs font-medium text-[#e0e0e7] outline-none focus:border-[#b49aff]"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUCCESS">Success</option>
            <option value="DENIED">Denied</option>
            <option value="FAILED">Failed</option>
          </select>
        </div>

        <span className="text-xs font-mono font-semibold text-[#858894] tabular-nums">
          {logs.length} event{logs.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Audit Log Table */}
      <div className="bg-[#17191f] border border-[#292c35] rounded-[10px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-[#121319] border-b border-[#292c35] font-mono text-[10px] font-semibold text-[#858894] uppercase tracking-wider">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Target</th>
                <th className="py-3 px-4">Details</th>
                <th className="py-3 px-4">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252730] text-xs">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#858894]">
                    No matching audit events found.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#1c1e25] transition-colors">
                    <td className="py-2.5 px-4 text-[#858894] font-mono text-[11px] whitespace-nowrap tabular-nums">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#e0e0e7]">{log.actorEmail}</td>
                    <td className="py-2.5 px-4">
                      <code className="px-2 py-0.5 rounded bg-[#24212f] text-[#c4b3ff] border border-[#3b3353] font-mono text-[11px] font-semibold">
                        {log.action}
                      </code>
                    </td>
                    <td className="py-2.5 px-4 text-[#d1d1da]">
                      <span className="font-medium">{log.entityType}</span>
                      {log.entityId && <span className="text-[#858894]"> · {log.entityId}</span>}
                    </td>
                    <td className="py-2.5 px-4 text-[#858894] font-mono text-[11px] max-w-[260px] truncate">
                      {JSON.stringify(log.details || {})}
                    </td>
                    <td className="py-2.5 px-4">
                      {log.status === 'SUCCESS' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#122822] text-[#8be0b3] border border-[#1d4c3e]">
                          <CheckCircle2 className="w-3 h-3" /> SUCCESS
                        </span>
                      ) : log.status === 'DENIED' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#2a2117] text-[#fbbf24] border border-[#523d20]">
                          <ShieldAlert className="w-3 h-3" /> DENIED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#2a161b] text-[#f87171] border border-[#522931]">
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
