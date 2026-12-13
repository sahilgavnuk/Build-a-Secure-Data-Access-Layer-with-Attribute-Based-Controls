import crypto from 'node:crypto';
import { PolicyDecisionPoint } from './pdp.ts';
import { getPersonaById } from './personas.ts';
import { DEFAULT_POLICIES } from './policies.ts';
import { getTableById, type ManagedTable } from './tables.ts';
import type {
  AccessRequestContext,
  ActionAttributes,
  AuditLogEntry,
  ColumnSchema,
  DataTableRecord,
  EnforcedQueryResponse,
  EnvironmentAttributes,
  PolicyRule,
  SubjectAttributes,
  VerificationScenario,
  VerificationScenarioResult,
} from './types.ts';

function maskFieldValue(value: string | number | boolean, sensitivity: ColumnSchema['sensitivity']): string {
  const str = String(value);
  if (sensitivity === 'pii') {
    if (str.includes('@')) {
      const [local, domain] = str.split('@');
      return `${local.slice(0, 1)}***@${domain}`;
    }
    if (str.length <= 4) {
      return '****';
    }
    return `${str.slice(0, 2)}***${str.slice(-2)}`;
  }
  if (sensitivity === 'financial_secret') {
    return '[REDACTED_COMPENSATION]';
  }
  return '[MASKED]';
}

function buildAggregateSummary(
  table: ManagedTable
): { rowCount: number; tenantScope: string; metrics: Record<string, number | string> } {
  const metrics: Record<string, number | string> = {};
  const numericCols = table.resource.columns.filter(
    (col) =>
      (col.type === 'number' || col.type === 'currency') &&
      col.sensitivity === 'standard'
  );

  for (const col of numericCols) {
    const values = table.rows
      .map((row) => row[col.name])
      .filter((v): v is number => typeof v === 'number');

    if (values.length > 0) {
      const sum = values.reduce((acc, n) => acc + n, 0);
      const avg = sum / values.length;
      metrics[`sum_${col.name}`] = Number(sum.toFixed(2));
      metrics[`avg_${col.name}`] = Number(avg.toFixed(2));
    }
  }

  return {
    rowCount: table.rows.length,
    tenantScope: table.resource.tenantId,
    metrics,
  };
}

export const VERIFICATION_SCENARIOS: VerificationScenario[] = [
  {
    id: 'SCN-01',
    title: 'Internal Staff Queries Restricted Compensation with MFA',
    description: 'Maya Lin (platform_internal, clearance 4, US-EAST, MFA verified) reads platform_hr_compensation on Corporate VPN.',
    personaId: 'usr_maya_lin',
    tableId: 'platform_hr_compensation',
    action: { type: 'read', includePiiColumns: true, requestedRowLimit: 25 },
    environment: {
      hourUtc: 14,
      networkZone: 'corporate_vpn',
      deviceTrust: 'managed',
      ipAddress: '10.24.18.9',
      riskScore: 'low',
    },
    expectedDecision: 'ALLOW',
    expectedMaskedPii: false,
  },
  {
    id: 'SCN-02',
    title: 'EU Controller Reads Tenant Revenue with Auto PII Masking',
    description: 'Jonas Weber (tenant_acme, EU-WEST, piiAuthorized=false) reads acme_revenue_ledger with includePiiColumns=false; PII emails are masked.',
    personaId: 'usr_jonas_weber',
    tableId: 'acme_revenue_ledger',
    action: { type: 'read', includePiiColumns: false, requestedRowLimit: 25 },
    environment: {
      hourUtc: 11,
      networkZone: 'trusted_cloud',
      deviceTrust: 'managed',
      ipAddress: '172.18.42.14',
      riskScore: 'low',
    },
    expectedDecision: 'ALLOW',
    expectedMaskedPii: true,
  },
  {
    id: 'SCN-03',
    title: 'Tenant Isolation Blocks Cross-Tenant Access',
    description: 'Jonas Weber (tenant_acme) attempts to read Globex partner metrics (tenant_globex).',
    personaId: 'usr_jonas_weber',
    tableId: 'globex_partner_metrics',
    action: { type: 'read', includePiiColumns: false, requestedRowLimit: 25 },
    environment: {
      hourUtc: 11,
      networkZone: 'corporate_vpn',
      deviceTrust: 'managed',
      ipAddress: '172.18.42.14',
      riskScore: 'low',
    },
    expectedDecision: 'DENY',
  },
  {
    id: 'SCN-04',
    title: 'External Partner Permitted Aggregate KPI Query',
    description: 'Priya Nair (external_partner, tenant_globex, clearance 2) runs query_aggregate on globex_partner_metrics.',
    personaId: 'usr_priya_nair',
    tableId: 'globex_partner_metrics',
    action: { type: 'query_aggregate', includePiiColumns: false, requestedRowLimit: 25 },
    environment: {
      hourUtc: 9,
      networkZone: 'trusted_cloud',
      deviceTrust: 'managed',
      ipAddress: '203.116.44.8',
      riskScore: 'low',
    },
    expectedDecision: 'ALLOW',
  },
  {
    id: 'SCN-05',
    title: 'External Partner Blocked from CSV Export',
    description: 'Priya Nair (external_partner) attempts export_csv on globex_partner_metrics.',
    personaId: 'usr_priya_nair',
    tableId: 'globex_partner_metrics',
    action: { type: 'export_csv', includePiiColumns: false, requestedRowLimit: 25 },
    environment: {
      hourUtc: 9,
      networkZone: 'trusted_cloud',
      deviceTrust: 'managed',
      ipAddress: '203.116.44.8',
      riskScore: 'low',
    },
    expectedDecision: 'DENY',
  },
  {
    id: 'SCN-06',
    title: 'Contractor Allowed During Business Hours on Corporate VPN',
    description: 'Marcus Vance (contractor, tenant_acme) audits acme_revenue_ledger at 15:00 UTC via corporate_vpn.',
    personaId: 'usr_marcus_vance',
    tableId: 'acme_revenue_ledger',
    action: { type: 'read', includePiiColumns: true, requestedRowLimit: 10 },
    environment: {
      hourUtc: 15,
      networkZone: 'corporate_vpn',
      deviceTrust: 'managed',
      ipAddress: '10.24.91.102',
      riskScore: 'low',
    },
    expectedDecision: 'ALLOW',
    expectedMaskedPii: false,
  },
  {
    id: 'SCN-07',
    title: 'Contractor Blocked Outside Business Hours',
    description: 'Marcus Vance (contractor) attempts access at 22:00 UTC, violating contractor business hours guardrail.',
    personaId: 'usr_marcus_vance',
    tableId: 'acme_revenue_ledger',
    action: { type: 'read', includePiiColumns: false, requestedRowLimit: 10 },
    environment: {
      hourUtc: 22,
      networkZone: 'corporate_vpn',
      deviceTrust: 'managed',
      ipAddress: '10.24.91.102',
      riskScore: 'low',
    },
    expectedDecision: 'DENY',
  },
  {
    id: 'SCN-08',
    title: 'Data Residency Blocks US Read of EU-Only GDPR Events',
    description: 'Maya Lin (US-EAST) attempts raw row read on eu_customer_gdpr_events (allowedRegions: [EU-WEST]).',
    personaId: 'usr_maya_lin',
    tableId: 'eu_customer_gdpr_events',
    action: { type: 'read', includePiiColumns: false, requestedRowLimit: 25 },
    environment: {
      hourUtc: 13,
      networkZone: 'corporate_vpn',
      deviceTrust: 'managed',
      ipAddress: '10.24.18.9',
      riskScore: 'low',
    },
    expectedDecision: 'DENY',
  },
];

export class DataAccessLayer {
  private pdp: PolicyDecisionPoint;
  private auditLogs: AuditLogEntry[] = [];

  constructor(initialPolicies: PolicyRule[] = DEFAULT_POLICIES) {
    this.pdp = new PolicyDecisionPoint(initialPolicies);
  }

  public getPolicies(): PolicyRule[] {
    return this.pdp.getPolicies();
  }

  public togglePolicy(policyId: string, enabled: boolean): PolicyRule | undefined {
    const policies = this.pdp.getPolicies().map((policy) =>
      policy.id === policyId ? { ...policy, enabled } : policy
    );
    this.pdp.setPolicies(policies);
    return policies.find((p) => p.id === policyId);
  }

  public resetPolicies(): PolicyRule[] {
    this.pdp.setPolicies(DEFAULT_POLICIES);
    return this.pdp.getPolicies();
  }

  public getAuditLogs(): AuditLogEntry[] {
    return this.auditLogs;
  }

  public clearAuditLogs(): void {
    this.auditLogs = [];
  }

  public query(
    subject: SubjectAttributes,
    table: ManagedTable,
    action: ActionAttributes,
    environment: EnvironmentAttributes
  ): EnforcedQueryResponse {
    const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
    const context: AccessRequestContext = {
      subject,
      resource: table.resource,
      action,
      environment,
    };

    const decision = this.pdp.evaluate(context, requestId);

    let mode: 'rows' | 'aggregate' | 'blocked' = 'blocked';
    let rows: DataTableRecord[] = [];
    let maskedColumns: string[] = [];
    let totalMatchingRows = 0;
    let aggregateSummary:
      | { rowCount: number; tenantScope: string; metrics: Record<string, number | string> }
      | undefined;

    if (decision.decision === 'ALLOW') {
      const aggregateOnly = decision.obligations.some((o) => o.type === 'AGGREGATE_ONLY');
      const maskObligations = decision.obligations.filter(
        (o) => o.type === 'MASK_PII_COLUMNS' || o.type === 'MASK_FINANCIAL_SECRET'
      );
      maskedColumns = Array.from(
        new Set(maskObligations.flatMap((o) => o.maskedColumns ?? []))
      );

      if (aggregateOnly) {
        mode = 'aggregate';
        totalMatchingRows = table.rows.length;
        aggregateSummary = buildAggregateSummary(table);
      } else {
        mode = 'rows';
        totalMatchingRows = table.rows.length;
        const rowLimitObligation = decision.obligations.find((o) => o.type === 'ROW_LIMIT');
        const limit = rowLimitObligation?.maxRows ?? 50;

        rows = table.rows.slice(0, limit).map((row) => {
          if (maskedColumns.length === 0) {
            return { ...row };
          }
          const sanitized: DataTableRecord = { ...row };
          for (const colName of maskedColumns) {
            const colSchema = table.resource.columns.find((c) => c.name === colName);
            if (colSchema && sanitized[colName] !== undefined) {
              sanitized[colName] = maskFieldValue(sanitized[colName], colSchema.sensitivity);
            }
          }
          return sanitized;
        });
      }
    }

    const auditEntry: AuditLogEntry = {
      id: `aud_${crypto.randomUUID().slice(0, 8)}`,
      timestamp: decision.timestamp,
      requestId,
      decision: decision.decision,
      reason: decision.reason,
      decidingPolicyId: decision.decidingPolicyId,
      subjectId: subject.id,
      subjectName: subject.name,
      subjectTenant: subject.tenantId,
      resourceId: table.resource.id,
      resourceTenant: table.resource.tenantId,
      classification: table.resource.classification,
      actionType: action.type,
      networkZone: environment.networkZone,
      hourUtc: environment.hourUtc,
      mfaVerified: subject.mfaVerified,
      deviceTrust: environment.deviceTrust,
      riskScore: environment.riskScore,
      obligationsApplied: decision.obligations.map((o) => o.type),
      rowsReturned: rows.length,
      evaluationTimeMs: decision.evaluationTimeMs,
      contextSnapshot: context,
      traces: decision.traces,
    };

    this.auditLogs = [auditEntry, ...this.auditLogs].slice(0, 250);

    return {
      decision,
      auditEntry,
      data: {
        mode,
        totalMatchingRows,
        returnedRows: rows.length,
        maskedColumns,
        columns: table.resource.columns,
        rows,
        aggregateSummary,
      },
    };
  }

  public runVerificationSuite(): VerificationScenarioResult[] {
    const results: VerificationScenarioResult[] = [];

    for (const scenario of VERIFICATION_SCENARIOS) {
      const persona = getPersonaById(scenario.personaId);
      const table = getTableById(scenario.tableId);
      if (!persona || !table) {
        continue;
      }

      const response = this.query(persona, table, scenario.action, scenario.environment);
      const decisionMatches = response.decision.decision === scenario.expectedDecision;
      const piiMatches =
        scenario.expectedMaskedPii === undefined
          ? true
          : scenario.expectedMaskedPii ===
            response.decision.obligations.some((o) => o.type === 'MASK_PII_COLUMNS');

      results.push({
        scenario,
        passed: decisionMatches && piiMatches,
        actualDecision: response.decision.decision,
        decidingPolicyId: response.decision.decidingPolicyId,
        reason: response.decision.reason,
        maskedColumns: response.data.maskedColumns,
        rowsReturned: response.data.returnedRows,
        evaluationTimeMs: response.decision.evaluationTimeMs,
      });
    }

    return results;
  }
}
