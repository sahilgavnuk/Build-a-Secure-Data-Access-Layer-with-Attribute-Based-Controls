import {
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  EyeOff,
  Play,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { useState } from 'react';
import type {
  ActionAttributes,
  ActionType,
  ClearanceLevel,
  DeviceTrust,
  EnforcedQueryResponse,
  EnvironmentAttributes,
  NetworkZone,
  Region,
  ResourceAttributes,
  RiskScore,
  SubjectAttributes,
  VerificationScenarioResult,
} from '../abac/types.ts';

interface ManagedTableSummary extends ResourceAttributes {
  rowCount: number;
}

interface AccessSimulatorProps {
  personas: SubjectAttributes[];
  tables: ManagedTableSummary[];
  selectedPersonaId: string;
  onSelectPersonaId: (id: string) => void;
  subjectOverrides: Partial<SubjectAttributes>;
  onChangeSubjectOverrides: (overrides: Partial<SubjectAttributes>) => void;
  selectedTableId: string;
  onSelectTableId: (id: string) => void;
  action: ActionAttributes;
  onChangeAction: (action: ActionAttributes) => void;
  environment: EnvironmentAttributes;
  onChangeEnvironment: (env: EnvironmentAttributes) => void;
  queryResult: EnforcedQueryResponse | null;
  isLoading: boolean;
  error: string | null;
  onExecuteQuery: () => void;
  scenarioResults: VerificationScenarioResult[] | null;
  onLoadScenario: (result: VerificationScenarioResult) => void;
  onDismissScenarios: () => void;
}

function formatCellValue(val: string | number | boolean, type: string): string {
  if (typeof val === 'string') return val;
  if (type === 'currency' && typeof val === 'number') {
    return `$${val.toLocaleString('en-US')}`;
  }
  if (typeof val === 'number') {
    return val.toLocaleString('en-US');
  }
  return String(val);
}

export function AccessSimulator({
  personas,
  tables,
  selectedPersonaId,
  onSelectPersonaId,
  subjectOverrides,
  onChangeSubjectOverrides,
  selectedTableId,
  onSelectTableId,
  action,
  onChangeAction,
  environment,
  onChangeEnvironment,
  queryResult,
  isLoading,
  error,
  onExecuteQuery,
  scenarioResults,
  onLoadScenario,
  onDismissScenarios,
}: AccessSimulatorProps) {
  const [showOverrides, setShowOverrides] = useState(false);
  const [expandedPolicyIds, setExpandedPolicyIds] = useState<Record<string, boolean>>({});
  const [traceFilter, setTraceFilter] = useState<'all' | 'matched'>('matched');

  const basePersona = personas.find((p) => p.id === selectedPersonaId) ?? personas[0];
  const effectiveSubject: SubjectAttributes | undefined = basePersona
    ? { ...basePersona, ...subjectOverrides }
    : undefined;
  const activeTable = tables.find((t) => t.id === selectedTableId) ?? tables[0];

  const hasOverrides = Object.keys(subjectOverrides).length > 0;

  const toggleTrace = (policyId: string) => {
    setExpandedPolicyIds((prev) => ({ ...prev, [policyId]: !prev[policyId] }));
  };

  const handleDownloadCsv = () => {
    if (!queryResult || queryResult.data.mode !== 'rows' || queryResult.data.rows.length === 0) {
      return;
    }
    const headers = queryResult.data.columns.map((c) => c.name);
    const lines = [
      headers.join(','),
      ...queryResult.data.rows.map((row) =>
        headers.map((h) => JSON.stringify(row[h] ?? '')).join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedTableId}_authorized_export.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const decision = queryResult?.decision;
  const data = queryResult?.data;
  const isAllowed = decision?.decision === 'ALLOW';
  const hasMasking = (data?.maskedColumns.length ?? 0) > 0;

  const visibleTraces = (decision?.traces ?? []).filter((t) =>
    traceFilter === 'matched' ? t.matched || t.policyId === decision?.decidingPolicyId : true
  );

  return (
    <div className="space-y-6">
      {scenarioResults && (
        <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Multi-Persona Verification Suite
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {scenarioResults.filter((r) => r.passed).length} of {scenarioResults.length}{' '}
                scenarios matched expected PDP decision and masking rules
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissScenarios}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 bg-white rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Hide Results
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Scenario</th>
                  <th className="py-2.5 px-4">Expected</th>
                  <th className="py-2.5 px-4">Actual</th>
                  <th className="py-2.5 px-4">Deciding Policy</th>
                  <th className="py-2.5 px-4 text-right">Rows</th>
                  <th className="py-2.5 px-4 text-right">Latency</th>
                  <th className="py-2.5 px-4 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {scenarioResults.map((res) => (
                  <tr key={res.scenario.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">
                        <span className="font-mono text-slate-500 mr-2">{res.scenario.id}</span>
                        {res.scenario.title}
                      </div>
                      <div className="text-slate-500 mt-0.5">{res.scenario.description}</div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {res.scenario.expectedDecision}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono font-medium ${
                          res.passed ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {res.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {res.actualDecision}
                        {res.maskedColumns.length > 0 ? ' (MASKED)' : ''}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {res.decidingPolicyId ?? 'DEFAULT-DENY'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-right text-slate-700 tabular-nums">
                      {res.rowsReturned}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-right text-slate-500 tabular-nums">
                      {res.evaluationTimeMs.toFixed(2)} ms
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onLoadScenario(res)}
                        className="text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline"
                      >
                        Load Context
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        <aside className="w-full lg:w-[360px] shrink-0 border border-slate-200 bg-white rounded-lg divide-y divide-slate-200">
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">1. Subject Attributes</h2>
              {hasOverrides && (
                <button
                  type="button"
                  onClick={() => onChangeSubjectOverrides({})}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Reset
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {personas.map((persona) => {
                const selected = persona.id === selectedPersonaId;
                return (
                  <button
                    key={persona.id}
                    type="button"
                    onClick={() => {
                      onSelectPersonaId(persona.id);
                      onChangeSubjectOverrides({});
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-md border transition-colors ${
                      selected
                        ? 'border-blue-700 bg-blue-50/50 text-slate-900'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900 truncate">
                        {persona.name}
                      </span>
                      <span className="font-mono text-xs text-slate-500 shrink-0 tabular-nums">
                        L{persona.clearanceLevel}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate">
                      {persona.title} · {persona.tenantId}
                    </div>
                  </button>
                );
              })}
            </div>

            {effectiveSubject && (
              <div className="pt-2 space-y-2">
                <div className="text-xs text-slate-500 leading-relaxed font-mono">
                  <div>
                    tenant={effectiveSubject.tenantId} · type={effectiveSubject.employmentType}
                  </div>
                  <div>
                    region={effectiveSubject.region} · mfa={String(effectiveSubject.mfaVerified)} ·
                    pii={String(effectiveSubject.piiAuthorized)} · export=
                    {String(effectiveSubject.exportAuthorized)}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowOverrides((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  {showOverrides ? 'Hide Attribute Overrides' : 'Override Subject Attributes'}
                </button>

                {showOverrides && (
                  <div className="pt-2 space-y-3 border-t border-slate-100">
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block">
                        <span className="block text-xs text-slate-600 mb-1">Clearance</span>
                        <select
                          value={effectiveSubject.clearanceLevel}
                          onChange={(e) =>
                            onChangeSubjectOverrides({
                              ...subjectOverrides,
                              clearanceLevel: Number(e.target.value) as ClearanceLevel,
                            })
                          }
                          className="w-full h-9 px-2.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
                        >
                          <option value={1}>L1 Public</option>
                          <option value={2}>L2 Internal</option>
                          <option value={3}>L3 Confidential</option>
                          <option value={4}>L4 Restricted</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="block text-xs text-slate-600 mb-1">Region</span>
                        <select
                          value={effectiveSubject.region}
                          onChange={(e) =>
                            onChangeSubjectOverrides({
                              ...subjectOverrides,
                              region: e.target.value as Region,
                            })
                          }
                          className="w-full h-9 px-2.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
                        >
                          <option value="US-EAST">US-EAST</option>
                          <option value="EU-WEST">EU-WEST</option>
                          <option value="APAC">APAC</option>
                        </select>
                      </label>
                    </div>

                    <div className="flex flex-wrap gap-4 text-xs text-slate-700">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={effectiveSubject.mfaVerified}
                          onChange={(e) =>
                            onChangeSubjectOverrides({
                              ...subjectOverrides,
                              mfaVerified: e.target.checked,
                            })
                          }
                          className="rounded border-slate-300 text-blue-700"
                        />
                        MFA Verified
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={effectiveSubject.piiAuthorized}
                          onChange={(e) =>
                            onChangeSubjectOverrides({
                              ...subjectOverrides,
                              piiAuthorized: e.target.checked,
                            })
                          }
                          className="rounded border-slate-300 text-blue-700"
                        />
                        PII Authorized
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={effectiveSubject.exportAuthorized}
                          onChange={(e) =>
                            onChangeSubjectOverrides({
                              ...subjectOverrides,
                              exportAuthorized: e.target.checked,
                            })
                          }
                          className="rounded border-slate-300 text-blue-700"
                        />
                        Export Allowed
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">2. Resource & Action</h2>

            <label className="block">
              <span className="block text-xs text-slate-600 mb-1">Target Analytics Table</span>
              <select
                value={selectedTableId}
                onChange={(e) => onSelectTableId(e.target.value)}
                className="w-full h-9 px-2.5 text-xs font-mono border border-slate-200 rounded-md bg-white text-slate-900"
              >
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.tableName} ({t.classification} · {t.tenantId})
                  </option>
                ))}
              </select>
            </label>

            {activeTable && (
              <div className="text-xs text-slate-500 font-mono">
                class={activeTable.classification} (L{activeTable.requiredClearance}) · regions=[
                {activeTable.allowedRegions.join(', ')}] · pii={String(activeTable.containsPii)}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="block text-xs text-slate-600 mb-1">Action Type</span>
                <select
                  value={action.type}
                  onChange={(e) =>
                    onChangeAction({ ...action, type: e.target.value as ActionType })
                  }
                  className="w-full h-9 px-2.5 text-xs font-mono border border-slate-200 rounded-md bg-white text-slate-900"
                >
                  <option value="read">read</option>
                  <option value="query_aggregate">query_aggregate</option>
                  <option value="export_csv">export_csv</option>
                  <option value="write_annotation">write_annotation</option>
                </select>
              </label>

              <label className="block">
                <span className="block text-xs text-slate-600 mb-1">Row Limit</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={action.requestedRowLimit}
                  onChange={(e) =>
                    onChangeAction({
                      ...action,
                      requestedRowLimit: Math.max(1, Math.min(100, Number(e.target.value) || 25)),
                    })
                  }
                  className="w-full h-9 px-2.5 text-xs font-mono border border-slate-200 rounded-md bg-white text-slate-900 tabular-nums"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={action.includePiiColumns}
                onChange={(e) =>
                  onChangeAction({ ...action, includePiiColumns: e.target.checked })
                }
                className="rounded border-slate-300 text-blue-700"
              />
              Request unmasked PII columns
            </label>
          </div>

          <div className="p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">3. Environment Context</h2>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="block text-xs text-slate-600 mb-1">Network Zone</span>
                <select
                  value={environment.networkZone}
                  onChange={(e) =>
                    onChangeEnvironment({
                      ...environment,
                      networkZone: e.target.value as NetworkZone,
                    })
                  }
                  className="w-full h-9 px-2.5 text-xs font-mono border border-slate-200 rounded-md bg-white text-slate-900"
                >
                  <option value="corporate_vpn">corporate_vpn</option>
                  <option value="trusted_cloud">trusted_cloud</option>
                  <option value="public_internet">public_internet</option>
                </select>
              </label>

              <label className="block">
                <span className="block text-xs text-slate-600 mb-1">Device Trust</span>
                <select
                  value={environment.deviceTrust}
                  onChange={(e) =>
                    onChangeEnvironment({
                      ...environment,
                      deviceTrust: e.target.value as DeviceTrust,
                    })
                  }
                  className="w-full h-9 px-2.5 text-xs font-mono border border-slate-200 rounded-md bg-white text-slate-900"
                >
                  <option value="managed">managed</option>
                  <option value="unmanaged">unmanaged</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="block text-xs text-slate-600 mb-1">
                  Request Hour ({String(environment.hourUtc).padStart(2, '0')}:00 UTC)
                </span>
                <input
                  type="range"
                  min={0}
                  max={23}
                  value={environment.hourUtc}
                  onChange={(e) =>
                    onChangeEnvironment({
                      ...environment,
                      hourUtc: Number(e.target.value),
                    })
                  }
                  className="w-full h-9 accent-blue-700"
                />
              </label>

              <label className="block">
                <span className="block text-xs text-slate-600 mb-1">Session Risk</span>
                <select
                  value={environment.riskScore}
                  onChange={(e) =>
                    onChangeEnvironment({
                      ...environment,
                      riskScore: e.target.value as RiskScore,
                    })
                  }
                  className="w-full h-9 px-2.5 text-xs font-mono border border-slate-200 rounded-md bg-white text-slate-900"
                >
                  <option value="low">low</option>
                  <option value="medium">medium</option>
                  <option value="high">high</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              onClick={onExecuteQuery}
              disabled={isLoading}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              {isLoading ? 'Evaluating Policy...' : 'Evaluate & Execute Query'}
            </button>
          </div>
        </aside>

        <div className="flex-1 min-w-0 space-y-6">
          {error && (
            <div className="p-4 border border-red-200 bg-red-50 text-red-800 rounded-lg text-sm">
              {error}
            </div>
          )}

          {decision && data ? (
            <>
              <section className="border border-slate-200 bg-white rounded-lg p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      {isAllowed ? (
                        hasMasking ? (
                          <EyeOff className="w-5 h-5 text-amber-700 shrink-0" aria-hidden="true" />
                        ) : (
                          <ShieldCheck
                            className="w-5 h-5 text-emerald-700 shrink-0"
                            aria-hidden="true"
                          />
                        )
                      ) : (
                        <Ban className="w-5 h-5 text-red-700 shrink-0" aria-hidden="true" />
                      )}
                      <h2
                        className={`text-lg font-semibold font-display ${
                          isAllowed
                            ? hasMasking
                              ? 'text-amber-800'
                              : 'text-emerald-800'
                            : 'text-red-800'
                        }`}
                      >
                        {isAllowed
                          ? hasMasking
                            ? 'Decision: ALLOW (Column Masking Enforced)'
                            : data.mode === 'aggregate'
                              ? 'Decision: ALLOW (Aggregate Only)'
                              : 'Decision: ALLOW'
                          : 'Decision: DENY (HTTP 403 Blocked)'}
                      </h2>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed max-w-3xl">
                      {decision.reason}
                    </p>
                  </div>

                  <div className="text-right font-mono text-xs text-slate-500 space-y-1 shrink-0 tabular-nums">
                    <div>{decision.requestId}</div>
                    <div>
                      {decision.evaluationTimeMs.toFixed(2)} ms · {decision.combiningAlgorithm}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
                  <div>
                    <span className="text-slate-400 mr-1.5">Deciding Policy:</span>
                    <span className="font-mono text-slate-900">
                      {decision.decidingPolicyId ?? 'DEFAULT-DENY'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 mr-1.5">Obligations:</span>
                    <span className="font-mono text-slate-900">
                      {decision.obligations.length > 0
                        ? decision.obligations.map((o) => o.type).join(', ')
                        : 'None'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 mr-1.5">Rows Served:</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {data.returnedRows}
                    </span>
                  </div>
                </div>
              </section>

              <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Data Enforcement Output
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono">
                      table={selectedTableId} · mode={data.mode}
                      {data.maskedColumns.length > 0
                        ? ` · masked=[${data.maskedColumns.join(', ')}]`
                        : ''}
                    </p>
                  </div>
                  {isAllowed && data.mode === 'rows' && action.type === 'export_csv' && (
                    <button
                      type="button"
                      onClick={handleDownloadCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 border border-slate-200 bg-white hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Download Authorized CSV
                    </button>
                  )}
                </div>

                {data.mode === 'blocked' && (
                  <div className="p-8 text-center space-y-2">
                    <p className="text-sm font-medium text-slate-900">
                      Query Blocked at Policy Enforcement Point
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Zero rows were serialized or returned by the server. Adjust subject, action,
                      or environment attributes on the left to test authorized access paths.
                    </p>
                  </div>
                )}

                {data.mode === 'aggregate' && data.aggregateSummary && (
                  <div className="p-5 space-y-4">
                    <p className="text-xs text-slate-600">
                      Individual rows suppressed by <span className="font-mono">AGGREGATE_ONLY</span>{' '}
                      obligation. Returning verified summary metrics across{' '}
                      <span className="font-mono font-medium text-slate-900 tabular-nums">
                        {data.aggregateSummary.rowCount}
                      </span>{' '}
                      records:
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-t border-slate-100 pt-4">
                      {Object.entries(data.aggregateSummary.metrics).map(([metricKey, val]) => (
                        <div key={metricKey} className="space-y-1">
                          <div className="text-xs font-mono text-slate-500 truncate">
                            {metricKey}
                          </div>
                          <div className="text-base font-semibold font-mono text-slate-900 tabular-nums">
                            {typeof val === 'number' ? val.toLocaleString('en-US') : val}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {data.mode === 'rows' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                          {data.columns.map((col) => {
                            const isNumeric = col.type === 'number' || col.type === 'currency';
                            const isMasked = data.maskedColumns.includes(col.name);
                            return (
                              <th
                                key={col.name}
                                className={`py-2.5 px-4 font-mono whitespace-nowrap ${
                                  isNumeric ? 'text-right' : 'text-left'
                                }`}
                              >
                                {col.name}
                                {isMasked && (
                                  <span className="ml-1.5 text-[11px] text-amber-700 font-normal">
                                    (masked)
                                  </span>
                                )}
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {data.rows.map((row, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                            {data.columns.map((col) => {
                              const isNumeric = col.type === 'number' || col.type === 'currency';
                              const isMasked = data.maskedColumns.includes(col.name);
                              const rawVal = row[col.name];
                              return (
                                <td
                                  key={col.name}
                                  className={`py-2.5 px-4 font-mono whitespace-nowrap tabular-nums ${
                                    isNumeric && !isMasked ? 'text-right' : 'text-left'
                                  } ${isMasked ? 'text-amber-700' : 'text-slate-800'}`}
                                >
                                  {formatCellValue(rawVal, col.type)}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      PDP Evaluation Trace
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {decision.traces.filter((t) => t.enabled).length} active rules evaluated
                      under deny-overrides combining logic
                    </p>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                    <button
                      type="button"
                      onClick={() => setTraceFilter('matched')}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        traceFilter === 'matched'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Matched Rules
                    </button>
                    <button
                      type="button"
                      onClick={() => setTraceFilter('all')}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        traceFilter === 'all'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All Rules ({decision.traces.length})
                    </button>
                  </div>
                </div>

                {visibleTraces.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500">
                    No policies matched all predicates for this request; implicit default-deny
                    applied. Switch to All Rules to inspect individual predicate failures.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {visibleTraces.map((trace) => {
                      const isExpanded =
                        expandedPolicyIds[trace.policyId] ??
                        (trace.policyId === decision.decidingPolicyId);
                      return (
                        <div key={trace.policyId} className="px-5 py-3">
                          <button
                            type="button"
                            onClick={() => toggleTrace(trace.policyId)}
                            className="w-full flex items-center justify-between gap-4 text-left"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {isExpanded ? (
                                <ChevronDown
                                  className="w-4 h-4 text-slate-400 shrink-0"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ChevronRight
                                  className="w-4 h-4 text-slate-400 shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="font-mono text-xs font-medium text-slate-900">
                                {trace.policyId}
                              </span>
                              <span className="text-xs text-slate-600 truncate">
                                {trace.policyName}
                              </span>
                            </div>
                            <div className="flex items-center gap-4 font-mono text-xs shrink-0">
                              <span
                                className={
                                  trace.effect === 'deny' ? 'text-red-700' : 'text-emerald-700'
                                }
                              >
                                {trace.effect.toUpperCase()}
                              </span>
                              <span
                                className={
                                  !trace.enabled
                                    ? 'text-slate-400'
                                    : trace.matched
                                      ? 'text-slate-900 font-medium'
                                      : 'text-slate-400'
                                }
                              >
                                {!trace.enabled
                                  ? 'DISABLED'
                                  : trace.matched
                                    ? 'MATCHED'
                                    : 'NO_MATCH'}
                              </span>
                            </div>
                          </button>

                          {isExpanded && trace.predicateResults.length > 0 && (
                            <div className="mt-2.5 ml-6 border-t border-slate-100 pt-2.5 space-y-1.5">
                              {trace.predicateResults.map((pred) => (
                                <div
                                  key={pred.predicateId}
                                  className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                                >
                                  <div className="text-slate-600">
                                    <span className="text-slate-900">{pred.attributePath}</span>{' '}
                                    <span className="text-slate-400">{pred.operator}</span>{' '}
                                    <span className="text-slate-900">
                                      {JSON.stringify(pred.expectedValue)}
                                    </span>
                                    <span className="text-slate-400 ml-2">
                                      (actual: {JSON.stringify(pred.actualValue)})
                                    </span>
                                  </div>
                                  <span
                                    className={
                                      pred.passed ? 'text-emerald-700' : 'text-slate-400'
                                    }
                                  >
                                    {pred.passed ? 'TRUE' : 'FALSE'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : (
            <div className="border border-slate-200 bg-white rounded-lg p-10 text-center text-sm text-slate-500">
              Loading policy decision engine...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
