import { useCallback, useEffect, useState } from 'react';
import type {
  ActionAttributes,
  AuditLogEntry,
  EnforcedQueryResponse,
  EnvironmentAttributes,
  PolicyRule,
  ResourceAttributes,
  SubjectAttributes,
  VerificationScenarioResult,
} from './abac/types.ts';
import { AccessSimulator } from './components/AccessSimulator.tsx';
import { AuditLogView } from './components/AuditLogView.tsx';
import { PolicyCatalog } from './components/PolicyCatalog.tsx';
import { TableDirectory } from './components/TableDirectory.tsx';

type ActiveTab = 'simulator' | 'policies' | 'tables' | 'audit';

interface ManagedTableSummary extends ResourceAttributes {
  rowCount: number;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('simulator');
  const [personas, setPersonas] = useState<SubjectAttributes[]>([]);
  const [tables, setTables] = useState<ManagedTableSummary[]>([]);
  const [policies, setPolicies] = useState<PolicyRule[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [selectedPersonaId, setSelectedPersonaId] = useState<string>('usr_jonas_weber');
  const [subjectOverrides, setSubjectOverrides] = useState<Partial<SubjectAttributes>>({});
  const [selectedTableId, setSelectedTableId] = useState<string>('acme_revenue_ledger');
  const [action, setAction] = useState<ActionAttributes>({
    type: 'read',
    includePiiColumns: false,
    requestedRowLimit: 25,
  });
  const [environment, setEnvironment] = useState<EnvironmentAttributes>({
    hourUtc: 14,
    networkZone: 'corporate_vpn',
    deviceTrust: 'managed',
    ipAddress: '10.24.18.9',
    riskScore: 'low',
  });

  const [queryResult, setQueryResult] = useState<EnforcedQueryResponse | null>(null);
  const [isQueryLoading, setIsQueryLoading] = useState<boolean>(false);
  const [queryError, setQueryError] = useState<string | null>(null);

  const [scenarioResults, setScenarioResults] = useState<VerificationScenarioResult[] | null>(
    null
  );
  const [isSuiteRunning, setIsSuiteRunning] = useState<boolean>(false);

  const executeQuery = useCallback(
    async (
      personaId: string,
      tableId: string,
      actionCfg: ActionAttributes,
      envCfg: EnvironmentAttributes,
      overrides: Partial<SubjectAttributes>
    ) => {
      setIsQueryLoading(true);
      setQueryError(null);
      try {
        const response = await fetch('/api/data/query', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personaId,
            tableId,
            action: actionCfg,
            environment: envCfg,
            subjectOverrides: overrides,
          }),
        });

        const payload = (await response.json()) as EnforcedQueryResponse & { error?: string };
        if (!response.ok && response.status !== 403) {
          throw new Error(payload.error || 'Failed to evaluate data access request');
        }

        setQueryResult(payload);
        setAuditLogs((prev) => [payload.auditEntry, ...prev].slice(0, 250));
      } catch (err) {
        setQueryError(err instanceof Error ? err.message : 'Unexpected query failure');
      } finally {
        setIsQueryLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const [pRes, tRes, polRes, audRes] = await Promise.all([
          fetch('/api/personas'),
          fetch('/api/tables'),
          fetch('/api/policies'),
          fetch('/api/audit-logs'),
        ]);

        const [pData, tData, polData, audData] = await Promise.all([
          pRes.json() as Promise<{ personas: SubjectAttributes[] }>,
          tRes.json() as Promise<{ tables: ManagedTableSummary[] }>,
          polRes.json() as Promise<{ policies: PolicyRule[] }>,
          audRes.json() as Promise<{ auditLogs: AuditLogEntry[] }>,
        ]);

        if (!active) return;
        setPersonas(pData.personas);
        setTables(tData.tables);
        setPolicies(polData.policies);
        setAuditLogs(audData.auditLogs);

        await executeQuery(
          'usr_jonas_weber',
          'acme_revenue_ledger',
          { type: 'read', includePiiColumns: false, requestedRowLimit: 25 },
          {
            hourUtc: 14,
            networkZone: 'corporate_vpn',
            deviceTrust: 'managed',
            ipAddress: '10.24.18.9',
            riskScore: 'low',
          },
          {}
        );
      } catch (err) {
        if (active) {
          setQueryError(err instanceof Error ? err.message : 'Failed to initialize platform data');
        }
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, [executeQuery]);

  const handleRunSuite = async () => {
    setIsSuiteRunning(true);
    try {
      const response = await fetch('/api/scenarios/run', { method: 'POST' });
      const data = (await response.json()) as {
        results: VerificationScenarioResult[];
        auditLogs: AuditLogEntry[];
      };
      setScenarioResults(data.results);
      setAuditLogs(data.auditLogs);
      setActiveTab('simulator');
    } catch (err) {
      setQueryError(err instanceof Error ? err.message : 'Failed to run verification suite');
    } finally {
      setIsSuiteRunning(false);
    }
  };

  const handleLoadScenario = (result: VerificationScenarioResult) => {
    const { scenario } = result;
    setSelectedPersonaId(scenario.personaId);
    setSubjectOverrides({});
    setSelectedTableId(scenario.tableId);
    setAction(scenario.action);
    setEnvironment(scenario.environment);
    executeQuery(
      scenario.personaId,
      scenario.tableId,
      scenario.action,
      scenario.environment,
      {}
    );
  };

  const handleTogglePolicy = async (policyId: string, enabled: boolean) => {
    const response = await fetch(`/api/policies/${encodeURIComponent(policyId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    if (response.ok) {
      const data = (await response.json()) as { policies: PolicyRule[] };
      setPolicies(data.policies);
      executeQuery(selectedPersonaId, selectedTableId, action, environment, subjectOverrides);
    }
  };

  const handleResetPolicies = async () => {
    const response = await fetch('/api/policies/reset', { method: 'POST' });
    if (response.ok) {
      const data = (await response.json()) as { policies: PolicyRule[] };
      setPolicies(data.policies);
      executeQuery(selectedPersonaId, selectedTableId, action, environment, subjectOverrides);
    }
  };

  const handleClearLogs = async () => {
    const response = await fetch('/api/audit-logs', { method: 'DELETE' });
    if (response.ok) {
      setAuditLogs([]);
    }
  };

  const handleOpenTableInSimulator = (tableId: string) => {
    setSelectedTableId(tableId);
    setActiveTab('simulator');
    executeQuery(selectedPersonaId, tableId, action, environment, subjectOverrides);
  };

  const navItems: { id: ActiveTab; label: string }[] = [
    { id: 'simulator', label: 'Access Simulator' },
    { id: 'policies', label: 'Policy Catalog' },
    { id: 'tables', label: 'Data Tables' },
    { id: 'audit', label: 'Audit Log' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('simulator');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Meridian
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-blue-700 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleRunSuite}
              disabled={isSuiteRunning}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {isSuiteRunning ? 'Running Suite...' : 'Run Test Suite'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-6 py-6 space-y-6">
        <nav className="flex md:hidden items-center gap-2 overflow-x-auto pb-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${
                activeTab === item.id
                  ? 'border-blue-700 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {activeTab === 'simulator' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <h1 className="text-xl font-semibold text-slate-900 font-display">
                  Attribute-Based Data Access Layer
                </h1>
                <p className="text-sm text-slate-500 mt-1">
                  Evaluate multi-tenant analytics queries against subject, resource, action, and
                  environment attributes in real time.
                </p>
              </div>
              <div className="text-xs font-mono text-slate-500 tabular-nums">
                {policies.filter((p) => p.enabled).length}/{policies.length} active policies ·{' '}
                {tables.length} governed tables · {auditLogs.length} audit events
              </div>
            </div>

            <AccessSimulator
              personas={personas}
              tables={tables}
              selectedPersonaId={selectedPersonaId}
              onSelectPersonaId={setSelectedPersonaId}
              subjectOverrides={subjectOverrides}
              onChangeSubjectOverrides={setSubjectOverrides}
              selectedTableId={selectedTableId}
              onSelectTableId={setSelectedTableId}
              action={action}
              onChangeAction={setAction}
              environment={environment}
              onChangeEnvironment={setEnvironment}
              queryResult={queryResult}
              isLoading={isQueryLoading}
              error={queryError}
              onExecuteQuery={() =>
                executeQuery(
                  selectedPersonaId,
                  selectedTableId,
                  action,
                  environment,
                  subjectOverrides
                )
              }
              scenarioResults={scenarioResults}
              onLoadScenario={handleLoadScenario}
              onDismissScenarios={() => setScenarioResults(null)}
            />
          </div>
        )}

        {activeTab === 'policies' && (
          <PolicyCatalog
            policies={policies}
            onTogglePolicy={handleTogglePolicy}
            onResetPolicies={handleResetPolicies}
          />
        )}

        {activeTab === 'tables' && (
          <TableDirectory
            tables={tables}
            onOpenInSimulator={handleOpenTableInSimulator}
          />
        )}

        {activeTab === 'audit' && (
          <AuditLogView logs={auditLogs} onClearLogs={handleClearLogs} />
        )}
      </main>
    </div>
  );
}
