import { Download, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { AuditLogEntry } from '../abac/types.ts';

interface AuditLogViewProps {
  logs: AuditLogEntry[];
  onClearLogs: () => void;
}

export function AuditLogView({ logs, onClearLogs }: AuditLogViewProps) {
  const [search, setSearch] = useState('');
  const [decisionFilter, setDecisionFilter] = useState<'ALL' | 'ALLOW' | 'DENY'>('ALL');
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);

  const filtered = logs.filter((entry) => {
    if (decisionFilter !== 'ALL' && entry.decision !== decisionFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      entry.subjectName.toLowerCase().includes(q) ||
      entry.resourceId.toLowerCase().includes(q) ||
      entry.requestId.toLowerCase().includes(q) ||
      (entry.decidingPolicyId ?? '').toLowerCase().includes(q) ||
      entry.reason.toLowerCase().includes(q)
    );
  });

  const selectedEntry =
    filtered.find((e) => e.id === selectedEntryId) ?? filtered[0] ?? null;

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meridian_abac_audit_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 font-display">
            Compliance Audit Log
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Immutable decision records capturing full subject, resource, action, and environment
            context for every PDP evaluation.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportJson}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={onClearLogs}
            disabled={logs.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 hover:text-red-900 border border-slate-200 bg-white hover:bg-red-50/60 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Clear Log
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="relative flex-1 min-w-[260px] max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by user, table, request ID, or policy..."
            className="w-full h-9 pl-9 pr-3 text-sm border border-slate-200 rounded-md bg-white text-slate-900 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          {(['ALL', 'ALLOW', 'DENY'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setDecisionFilter(status)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                decisionFilter === status
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {status === 'ALL'
                ? `All (${logs.length})`
                : status === 'ALLOW'
                  ? `Allow (${logs.filter((l) => l.decision === 'ALLOW').length})`
                  : `Deny (${logs.filter((l) => l.decision === 'DENY').length})`}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-slate-200 bg-white rounded-lg p-10 text-center text-sm text-slate-500">
          No audit entries recorded yet. Execute a query in the Access Simulator or run the
          verification suite to generate audit records.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          <div className="xl:col-span-2 border border-slate-200 bg-white rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Timestamp</th>
                    <th className="py-2.5 px-4">Decision</th>
                    <th className="py-2.5 px-4">Subject</th>
                    <th className="py-2.5 px-4">Resource & Action</th>
                    <th className="py-2.5 px-4">Policy</th>
                    <th className="py-2.5 px-4 text-right">Rows</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filtered.map((entry) => {
                    const isSelected = selectedEntry?.id === entry.id;
                    return (
                      <tr
                        key={entry.id}
                        onClick={() => setSelectedEntryId(entry.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                          {entry.timestamp.slice(11, 19)}Z
                        </td>
                        <td
                          className={`py-2.5 px-4 font-mono font-semibold whitespace-nowrap ${
                            entry.decision === 'ALLOW' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {entry.decision}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900">{entry.subjectName}</div>
                          <div className="font-mono text-slate-500">{entry.subjectTenant}</div>
                        </td>
                        <td className="py-2.5 px-4 font-mono">
                          <div className="text-slate-900">{entry.resourceId}</div>
                          <div className="text-slate-500">
                            {entry.actionType} · {entry.networkZone}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                          {entry.decidingPolicyId ?? 'DEFAULT-DENY'}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-right text-slate-700 tabular-nums">
                          {entry.rowsReturned}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {selectedEntry && (
            <aside className="border border-slate-200 bg-white rounded-lg p-5 space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="font-mono text-xs text-slate-500">{selectedEntry.requestId}</div>
                  <h2 className="text-sm font-semibold text-slate-900 mt-0.5">
                    Audit Context Snapshot
                  </h2>
                </div>
                <span
                  className={`font-mono text-xs font-semibold ${
                    selectedEntry.decision === 'ALLOW' ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {selectedEntry.decision}
                </span>
              </div>

              <p className="text-xs text-slate-700 leading-relaxed">{selectedEntry.reason}</p>

              <div className="space-y-3 text-xs font-mono border-t border-slate-100 pt-3">
                <div>
                  <div className="text-slate-400 mb-1">Subject Attributes</div>
                  <pre className="bg-slate-50 border border-slate-200 rounded p-2.5 overflow-x-auto text-[11px] text-slate-800">
                    {JSON.stringify(
                      {
                        id: selectedEntry.contextSnapshot.subject.id,
                        tenantId: selectedEntry.contextSnapshot.subject.tenantId,
                        clearanceLevel: selectedEntry.contextSnapshot.subject.clearanceLevel,
                        employmentType: selectedEntry.contextSnapshot.subject.employmentType,
                        region: selectedEntry.contextSnapshot.subject.region,
                        mfaVerified: selectedEntry.contextSnapshot.subject.mfaVerified,
                        piiAuthorized: selectedEntry.contextSnapshot.subject.piiAuthorized,
                        exportAuthorized: selectedEntry.contextSnapshot.subject.exportAuthorized,
                      },
                      null,
                      2
                    )}
                  </pre>
                </div>

                <div>
                  <div className="text-slate-400 mb-1">Environment & Action</div>
                  <pre className="bg-slate-50 border border-slate-200 rounded p-2.5 overflow-x-auto text-[11px] text-slate-800">
                    {JSON.stringify(
                      {
                        action: selectedEntry.contextSnapshot.action,
                        environment: selectedEntry.contextSnapshot.environment,
                        obligationsApplied: selectedEntry.obligationsApplied,
                        evaluationTimeMs: selectedEntry.evaluationTimeMs,
                      },
                      null,
                      2
                    )}
                  </pre>
                </div>
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
