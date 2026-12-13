import type {
  AccessObligation,
  AccessRequestContext,
  PolicyDecision,
  PolicyEvaluationTrace,
  PolicyPredicate,
  PolicyRule,
  PredicateEvaluation,
} from './types.ts';

function resolvePath(context: AccessRequestContext, path: string): unknown {
  const parts = path.split('.');
  let current: unknown = context;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function evaluatePredicate(
  context: AccessRequestContext,
  predicate: PolicyPredicate
): PredicateEvaluation {
  const actualValue = resolvePath(context, predicate.attributePath);
  const expectedValue = predicate.compareToPath
    ? resolvePath(context, predicate.compareToPath)
    : predicate.value;

  let passed = false;

  switch (predicate.operator) {
    case 'eq':
    case 'eqAttr':
      passed = actualValue === expectedValue;
      break;
    case 'neq':
    case 'neqAttr':
      passed = actualValue !== expectedValue;
      break;
    case 'in':
      passed = Array.isArray(expectedValue) && expectedValue.includes(actualValue as never);
      break;
    case 'notIn':
      passed = Array.isArray(expectedValue) && !expectedValue.includes(actualValue as never);
      break;
    case 'gte':
    case 'gteAttr':
      passed =
        typeof actualValue === 'number' &&
        typeof expectedValue === 'number' &&
        actualValue >= expectedValue;
      break;
    case 'lte':
      passed =
        typeof actualValue === 'number' &&
        typeof expectedValue === 'number' &&
        actualValue <= expectedValue;
      break;
    case 'lt':
    case 'ltAttr':
      passed =
        typeof actualValue === 'number' &&
        typeof expectedValue === 'number' &&
        actualValue < expectedValue;
      break;
    case 'gt':
      passed =
        typeof actualValue === 'number' &&
        typeof expectedValue === 'number' &&
        actualValue > expectedValue;
      break;
    case 'containsAttr':
      passed = Array.isArray(actualValue) && actualValue.includes(expectedValue as never);
      break;
    case 'notContainsAttr':
      passed = Array.isArray(actualValue) && !actualValue.includes(expectedValue as never);
      break;
    default:
      passed = false;
  }

  return {
    predicateId: predicate.id,
    description: predicate.description,
    attributePath: predicate.attributePath,
    operator: predicate.operator,
    actualValue,
    expectedValue,
    passed,
  };
}

function computeObligations(context: AccessRequestContext): AccessObligation[] {
  const obligations: AccessObligation[] = [];
  const { subject, resource, action } = context;

  const piiCols = resource.columns
    .filter((c) => c.sensitivity === 'pii')
    .map((c) => c.name);

  if (piiCols.length > 0 && (!subject.piiAuthorized || !action.includePiiColumns)) {
    obligations.push({
      type: 'MASK_PII_COLUMNS',
      detail: subject.piiAuthorized
        ? 'Masked PII columns per request includePiiColumns=false minimization.'
        : 'Redacted PII columns because subject lacks piiAuthorized attribute.',
      maskedColumns: piiCols,
    });
  }

  const secretCols = resource.columns
    .filter((c) => c.sensitivity === 'financial_secret')
    .map((c) => c.name);

  if (secretCols.length > 0 && subject.department !== 'executive' && subject.clearanceLevel < 4) {
    obligations.push({
      type: 'MASK_FINANCIAL_SECRET',
      detail: 'Redacted executive financial columns below clearance level 4.',
      maskedColumns: secretCols,
    });
  }

  if (action.type === 'query_aggregate') {
    obligations.push({
      type: 'AGGREGATE_ONLY',
      detail: 'Enforced aggregate-only summarization with individual row suppression.',
    });
  }

  const maxRows =
    subject.employmentType === 'contractor'
      ? Math.min(action.requestedRowLimit || 5, 5)
      : Math.min(action.requestedRowLimit || 50, 50);

  obligations.push({
    type: 'ROW_LIMIT',
    detail: `Capped result set to ${maxRows} rows for ${subject.employmentType} policy tier.`,
    maxRows,
  });

  return obligations;
}

export class PolicyDecisionPoint {
  private policies: PolicyRule[];

  constructor(policies: PolicyRule[]) {
    this.policies = [...policies].sort((a, b) => a.priority - b.priority);
  }

  public getPolicies(): PolicyRule[] {
    return this.policies;
  }

  public setPolicies(policies: PolicyRule[]): void {
    this.policies = [...policies].sort((a, b) => a.priority - b.priority);
  }

  public evaluate(context: AccessRequestContext, requestId: string): PolicyDecision {
    const start = performance.now();
    const traces: PolicyEvaluationTrace[] = [];

    let firstMatchedDeny: PolicyRule | null = null;
    let firstMatchedAllow: PolicyRule | null = null;

    for (const policy of this.policies) {
      if (!policy.enabled) {
        traces.push({
          policyId: policy.id,
          policyName: policy.name,
          effect: policy.effect,
          priority: policy.priority,
          enabled: false,
          matched: false,
          predicateResults: [],
        });
        continue;
      }

      const predicateResults = policy.predicates.map((predicate) =>
        evaluatePredicate(context, predicate)
      );

      const matched =
        policy.matchMode === 'all'
          ? predicateResults.every((r) => r.passed)
          : predicateResults.some((r) => r.passed);

      traces.push({
        policyId: policy.id,
        policyName: policy.name,
        effect: policy.effect,
        priority: policy.priority,
        enabled: true,
        matched,
        predicateResults,
      });

      if (matched) {
        if (policy.effect === 'deny' && !firstMatchedDeny) {
          firstMatchedDeny = policy;
        }
        if (policy.effect === 'allow' && !firstMatchedAllow) {
          firstMatchedAllow = policy;
        }
      }
    }

    const elapsedMs = Number((performance.now() - start).toFixed(3));
    const timestamp = new Date().toISOString();

    if (firstMatchedDeny) {
      return {
        requestId,
        timestamp,
        decision: 'DENY',
        reason: `Explicit deny policy triggered: ${firstMatchedDeny.name} (${firstMatchedDeny.id}). ${firstMatchedDeny.description}`,
        combiningAlgorithm: 'deny-overrides',
        decidingPolicyId: firstMatchedDeny.id,
        decidingPolicyName: firstMatchedDeny.name,
        obligations: [],
        evaluationTimeMs: elapsedMs,
        traces,
      };
    }

    if (firstMatchedAllow) {
      return {
        requestId,
        timestamp,
        decision: 'ALLOW',
        reason: `Permitted by policy ${firstMatchedAllow.name} (${firstMatchedAllow.id}) with zero deny overrides.`,
        combiningAlgorithm: 'deny-overrides',
        decidingPolicyId: firstMatchedAllow.id,
        decidingPolicyName: firstMatchedAllow.name,
        obligations: computeObligations(context),
        evaluationTimeMs: elapsedMs,
        traces,
      };
    }

    return {
      requestId,
      timestamp,
      decision: 'DENY',
      reason: 'Implicit default-deny: no active allow policy matched all required attribute predicates.',
      combiningAlgorithm: 'deny-overrides',
      decidingPolicyId: null,
      decidingPolicyName: 'Implicit Default-Deny',
      obligations: [],
      evaluationTimeMs: elapsedMs,
      traces,
    };
  }
}
