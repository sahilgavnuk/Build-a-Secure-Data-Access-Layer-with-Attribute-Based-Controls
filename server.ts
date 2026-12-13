import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DataAccessLayer } from './src/abac/pep.ts';
import { getPersonaById, PERSONAS } from './src/abac/personas.ts';
import { DATA_TABLES, getTableById } from './src/abac/tables.ts';
import type {
  ActionAttributes,
  ActionType,
  ClearanceLevel,
  Department,
  DeviceTrust,
  EmploymentType,
  EnvironmentAttributes,
  NetworkZone,
  Region,
  RiskScore,
  SubjectAttributes,
} from './src/abac/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const dal = new DataAccessLayer();
// Seed initial baseline audit entries by running the verification suite once on boot
dal.runVerificationSuite();

const VALID_ACTIONS: ActionType[] = ['read', 'query_aggregate', 'export_csv', 'write_annotation'];
const VALID_NETWORKS: NetworkZone[] = ['corporate_vpn', 'trusted_cloud', 'public_internet'];
const VALID_DEVICES: DeviceTrust[] = ['managed', 'unmanaged'];
const VALID_RISKS: RiskScore[] = ['low', 'medium', 'high'];
const VALID_REGIONS: Region[] = ['US-EAST', 'EU-WEST', 'APAC'];
const VALID_DEPARTMENTS: Department[] = ['analytics', 'finance', 'engineering', 'executive', 'partner_ops'];
const VALID_EMPLOYMENT: EmploymentType[] = ['full_time', 'contractor', 'external_partner'];

function sanitizeSubjectOverrides(
  base: SubjectAttributes,
  overrides: unknown
): SubjectAttributes {
  if (!overrides || typeof overrides !== 'object') {
    return base;
  }
  const raw = overrides as Record<string, unknown>;
  const clearance = Number(raw.clearanceLevel);
  return {
    ...base,
    tenantId: typeof raw.tenantId === 'string' && raw.tenantId.trim() ? raw.tenantId.trim() : base.tenantId,
    department: VALID_DEPARTMENTS.includes(raw.department as Department)
      ? (raw.department as Department)
      : base.department,
    clearanceLevel: [1, 2, 3, 4].includes(clearance)
      ? (clearance as ClearanceLevel)
      : base.clearanceLevel,
    employmentType: VALID_EMPLOYMENT.includes(raw.employmentType as EmploymentType)
      ? (raw.employmentType as EmploymentType)
      : base.employmentType,
    region: VALID_REGIONS.includes(raw.region as Region) ? (raw.region as Region) : base.region,
    mfaVerified: typeof raw.mfaVerified === 'boolean' ? raw.mfaVerified : base.mfaVerified,
    piiAuthorized: typeof raw.piiAuthorized === 'boolean' ? raw.piiAuthorized : base.piiAuthorized,
    exportAuthorized:
      typeof raw.exportAuthorized === 'boolean' ? raw.exportAuthorized : base.exportAuthorized,
  };
}

function parseAction(input: unknown): ActionAttributes {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const type = VALID_ACTIONS.includes(raw.type as ActionType)
    ? (raw.type as ActionType)
    : 'read';
  const includePiiColumns = Boolean(raw.includePiiColumns);
  const limitNum = Number(raw.requestedRowLimit);
  const requestedRowLimit =
    Number.isFinite(limitNum) && limitNum >= 1 && limitNum <= 100 ? Math.floor(limitNum) : 25;

  return { type, includePiiColumns, requestedRowLimit };
}

function parseEnvironment(input: unknown): EnvironmentAttributes {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const hourNum = Number(raw.hourUtc);
  const hourUtc =
    Number.isFinite(hourNum) && hourNum >= 0 && hourNum <= 23 ? Math.floor(hourNum) : 14;
  const networkZone = VALID_NETWORKS.includes(raw.networkZone as NetworkZone)
    ? (raw.networkZone as NetworkZone)
    : 'corporate_vpn';
  const deviceTrust = VALID_DEVICES.includes(raw.deviceTrust as DeviceTrust)
    ? (raw.deviceTrust as DeviceTrust)
    : 'managed';
  const riskScore = VALID_RISKS.includes(raw.riskScore as RiskScore)
    ? (raw.riskScore as RiskScore)
    : 'low';
  const ipAddress =
    typeof raw.ipAddress === 'string' && /^[\d.:a-fA-F]{3,45}$/.test(raw.ipAddress)
      ? raw.ipAddress
      : networkZone === 'corporate_vpn'
        ? '10.24.18.9'
        : networkZone === 'trusted_cloud'
          ? '172.18.42.14'
          : '198.51.100.42';

  return { hourUtc, networkZone, deviceTrust, ipAddress, riskScore };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/personas', (_req: Request, res: Response) => {
    res.json({ personas: PERSONAS });
  });

  app.get('/api/tables', (_req: Request, res: Response) => {
    res.json({
      tables: DATA_TABLES.map((t) => ({
        ...t.resource,
        rowCount: t.rows.length,
      })),
    });
  });

  app.get('/api/policies', (_req: Request, res: Response) => {
    res.json({ policies: dal.getPolicies() });
  });

  app.patch('/api/policies/:policyId', (req: Request, res: Response) => {
    const policyId = String(req.params.policyId || '');
    const enabled = Boolean(req.body?.enabled);
    const updated = dal.togglePolicy(policyId, enabled);
    if (!updated) {
      res.status(404).json({ error: 'Policy not found' });
      return;
    }
    res.json({ policy: updated, policies: dal.getPolicies() });
  });

  app.post('/api/policies/reset', (_req: Request, res: Response) => {
    res.json({ policies: dal.resetPolicies() });
  });

  app.post('/api/data/query', (req: Request, res: Response) => {
    const personaId = typeof req.body?.personaId === 'string' ? req.body.personaId : '';
    const tableId = typeof req.body?.tableId === 'string' ? req.body.tableId : '';

    const basePersona = getPersonaById(personaId);
    const table = getTableById(tableId);

    if (!basePersona || !table) {
      res.status(400).json({ error: 'Valid personaId and tableId are required' });
      return;
    }

    const subject = sanitizeSubjectOverrides(basePersona, req.body?.subjectOverrides);
    const action = parseAction(req.body?.action);
    const environment = parseEnvironment(req.body?.environment);

    const result = dal.query(subject, table, action, environment);
    const statusCode = result.decision.decision === 'ALLOW' ? 200 : 403;
    res.status(statusCode).json(result);
  });

  app.post('/api/scenarios/run', (_req: Request, res: Response) => {
    const results = dal.runVerificationSuite();
    res.json({
      results,
      auditLogs: dal.getAuditLogs(),
    });
  });

  app.get('/api/audit-logs', (_req: Request, res: Response) => {
    res.json({ auditLogs: dal.getAuditLogs() });
  });

  app.delete('/api/audit-logs', (_req: Request, res: Response) => {
    dal.clearAuditLogs();
    res.json({ auditLogs: [] });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian ABAC server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
