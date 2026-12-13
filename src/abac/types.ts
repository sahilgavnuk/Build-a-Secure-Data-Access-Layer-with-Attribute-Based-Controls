export type ClearanceLevel = 1 | 2 | 3 | 4;

export type EmploymentType = 'full_time' | 'contractor' | 'external_partner';

export type Department =
  | 'analytics'
  | 'finance'
  | 'engineering'
  | 'executive'
  | 'partner_ops';

export type Region = 'US-EAST' | 'EU-WEST' | 'APAC';

export type Classification = 'public' | 'internal' | 'confidential' | 'restricted';

export type DataDomain =
  | 'revenue'
  | 'telemetry'
  | 'hr_compensation'
  | 'compliance'
  | 'partner_kpis';

export type ActionType =
  | 'read'
  | 'query_aggregate'
  | 'export_csv'
  | 'write_annotation';

export type NetworkZone = 'corporate_vpn' | 'trusted_cloud' | 'public_internet';

export type DeviceTrust = 'managed' | 'unmanaged';

export type RiskScore = 'low' | 'medium' | 'high';

export interface SubjectAttributes {
  id: string;
  name: string;
  title: string;
  email: string;
  tenantId: string;
  department: Department;
  clearanceLevel: ClearanceLevel;
  employmentType: EmploymentType;
  region: Region;
  mfaVerified: boolean;
  piiAuthorized: boolean;
  exportAuthorized: boolean;
}

export interface ColumnSchema {
  name: string;
  type: 'string' | 'number' | 'date' | 'currency';
  sensitivity: 'standard' | 'pii' | 'financial_secret';
}

export interface ResourceAttributes {
  id: string;
  tableName: string;
  description: string;
  tenantId: string;
  classification: Classification;
  requiredClearance: ClearanceLevel;
  domain: DataDomain;
  allowedRegions: Region[];
  containsPii: boolean;
  columns: ColumnSchema[];
}

export interface ActionAttributes {
  type: ActionType;
  includePiiColumns: boolean;
  requestedRowLimit: number;
}

export interface EnvironmentAttributes {
  hourUtc: number;
  networkZone: NetworkZone;
  deviceTrust: DeviceTrust;
  ipAddress: string;
  riskScore: RiskScore;
}

export interface AccessRequestContext {
  subject: SubjectAttributes;
  resource: ResourceAttributes;
  action: ActionAttributes;
  environment: EnvironmentAttributes;
}

export type PredicateOperator =
  | 'eq'
  | 'neq'
  | 'in'
  | 'notIn'
  | 'gte'
  | 'lte'
  | 'lt'
  | 'gt'
  | 'containsAttr'
  | 'notContainsAttr'
  | 'eqAttr'
  | 'neqAttr'
  | 'ltAttr'
  | 'gteAttr';

export interface PolicyPredicate {
  id: string;
  description: string;
  attributePath: string;
  operator: PredicateOperator;
  value?: string | number | boolean | string[] | number[];
  compareToPath?: string;
}

export interface PolicyRule {
  id: string;
  name: string;
  description: string;
  effect: 'allow' | 'deny';
  priority: number;
  enabled: boolean;
  matchMode: 'all' | 'any';
  predicates: PolicyPredicate[];
}

export interface PredicateEvaluation {
  predicateId: string;
  description: string;
  attributePath: string;
  operator: PredicateOperator;
  actualValue: unknown;
  expectedValue: unknown;
  passed: boolean;
}

export interface PolicyEvaluationTrace {
  policyId: string;
  policyName: string;
  effect: 'allow' | 'deny';
  priority: number;
  enabled: boolean;
  matched: boolean;
  predicateResults: PredicateEvaluation[];
}

export type DecisionEffect = 'ALLOW' | 'DENY';

export interface AccessObligation {
  type: 'MASK_PII_COLUMNS' | 'MASK_FINANCIAL_SECRET' | 'AGGREGATE_ONLY' | 'ROW_LIMIT';
  detail: string;
  maskedColumns?: string[];
  maxRows?: number;
}

export interface PolicyDecision {
  requestId: string;
  timestamp: string;
  decision: DecisionEffect;
  reason: string;
  combiningAlgorithm: 'deny-overrides';
  decidingPolicyId: string | null;
  decidingPolicyName: string | null;
  obligations: AccessObligation[];
  evaluationTimeMs: number;
  traces: PolicyEvaluationTrace[];
}

export interface DataTableRecord {
  [key: string]: string | number | boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  requestId: string;
  decision: DecisionEffect;
  reason: string;
  decidingPolicyId: string | null;
  subjectId: string;
  subjectName: string;
  subjectTenant: string;
  resourceId: string;
  resourceTenant: string;
  classification: Classification;
  actionType: ActionType;
  networkZone: NetworkZone;
  hourUtc: number;
  mfaVerified: boolean;
  deviceTrust: DeviceTrust;
  riskScore: RiskScore;
  obligationsApplied: string[];
  rowsReturned: number;
  evaluationTimeMs: number;
  contextSnapshot: AccessRequestContext;
  traces: PolicyEvaluationTrace[];
}

export interface EnforcedQueryResponse {
  decision: PolicyDecision;
  auditEntry: AuditLogEntry;
  data: {
    mode: 'rows' | 'aggregate' | 'blocked';
    totalMatchingRows: number;
    returnedRows: number;
    maskedColumns: string[];
    columns: ColumnSchema[];
    rows: DataTableRecord[];
    aggregateSummary?: {
      rowCount: number;
      tenantScope: string;
      metrics: Record<string, number | string>;
    };
  };
}

export interface VerificationScenario {
  id: string;
  title: string;
  description: string;
  personaId: string;
  tableId: string;
  action: ActionAttributes;
  environment: EnvironmentAttributes;
  expectedDecision: DecisionEffect;
  expectedMaskedPii?: boolean;
}

export interface VerificationScenarioResult {
  scenario: VerificationScenario;
  passed: boolean;
  actualDecision: DecisionEffect;
  decidingPolicyId: string | null;
  reason: string;
  maskedColumns: string[];
  rowsReturned: number;
  evaluationTimeMs: number;
}
