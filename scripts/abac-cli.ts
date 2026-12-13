import { DataAccessLayer } from '../src/abac/pep.ts';
import { getPersonaById, PERSONAS } from '../src/abac/personas.ts';
import { DATA_TABLES, getTableById } from '../src/abac/tables.ts';
import type { ActionType, DeviceTrust, NetworkZone, RiskScore } from '../src/abac/types.ts';

function printHelp(): void {
  console.log(`
Meridian ABAC Data Access CLI
=============================
Usage:
  npx tsx scripts/abac-cli.ts verify
  npx tsx scripts/abac-cli.ts query --persona <id> --table <id> [--action read|query_aggregate|export_csv|write_annotation] [--pii] [--hour 0-23] [--net corporate_vpn|trusted_cloud|public_internet] [--device managed|unmanaged] [--risk low|medium|high]
  npx tsx scripts/abac-cli.ts list

Personas: ${PERSONAS.map((p) => p.id).join(', ')}
Tables:   ${DATA_TABLES.map((t) => t.resource.id).join(', ')}
`);
}

function getArg(args: string[], flag: string, fallback?: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1 || index + 1 >= args.length) return fallback;
  return args[index + 1];
}

const args = process.argv.slice(2);
const command = args[0] ?? 'verify';
const dal = new DataAccessLayer();

if (command === 'help' || command === '--help' || command === '-h') {
  printHelp();
  process.exit(0);
}

if (command === 'list') {
  console.log('\nPersonas:');
  for (const p of PERSONAS) {
    console.log(
      `  - ${p.id} | ${p.name} (${p.title}) | tenant=${p.tenantId} | clearance=${p.clearanceLevel} | type=${p.employmentType} | region=${p.region} | mfa=${p.mfaVerified} | pii=${p.piiAuthorized}`
    );
  }
  console.log('\nTables:');
  for (const t of DATA_TABLES) {
    console.log(
      `  - ${t.resource.id} | tenant=${t.resource.tenantId} | class=${t.resource.classification} (L${t.resource.requiredClearance}) | regions=${t.resource.allowedRegions.join(',')} | pii=${t.resource.containsPii}`
    );
  }
  process.exit(0);
}

if (command === 'verify') {
  const results = dal.runVerificationSuite();
  console.log('\nABAC Multi-Persona Verification Suite\n-------------------------------------');
  let passedCount = 0;
  for (const r of results) {
    if (r.passed) passedCount++;
    const status = r.passed ? 'PASS' : 'FAIL';
    console.log(
      `[${status}] ${r.scenario.id} | ${r.scenario.title}\n` +
        `       Decision: ${r.actualDecision} (Expected: ${r.scenario.expectedDecision}) | Policy: ${r.decidingPolicyId ?? 'DEFAULT-DENY'} | Rows: ${r.rowsReturned} | Masked: [${r.maskedColumns.join(', ')}] | ${r.evaluationTimeMs}ms`
    );
  }
  console.log(`\nSummary: ${passedCount}/${results.length} scenarios passed.`);
  process.exit(passedCount === results.length ? 0 : 1);
}

if (command === 'query') {
  const personaId = getArg(args, '--persona', 'usr_jonas_weber')!;
  const tableId = getArg(args, '--table', 'acme_revenue_ledger')!;
  const actionType = (getArg(args, '--action', 'read') ?? 'read') as ActionType;
  const includePii = args.includes('--pii');
  const hourUtc = Number(getArg(args, '--hour', '14'));
  const networkZone = (getArg(args, '--net', 'corporate_vpn') ?? 'corporate_vpn') as NetworkZone;
  const deviceTrust = (getArg(args, '--device', 'managed') ?? 'managed') as DeviceTrust;
  const riskScore = (getArg(args, '--risk', 'low') ?? 'low') as RiskScore;

  const persona = getPersonaById(personaId);
  const table = getTableById(tableId);

  if (!persona) {
    console.error(`Unknown persona: ${personaId}`);
    process.exit(1);
  }
  if (!table) {
    console.error(`Unknown table: ${tableId}`);
    process.exit(1);
  }

  const response = dal.query(
    persona,
    table,
    { type: actionType, includePiiColumns: includePii, requestedRowLimit: 20 },
    { hourUtc, networkZone, deviceTrust, ipAddress: '10.24.0.10', riskScore }
  );

  console.log(JSON.stringify(response, null, 2));
  process.exit(0);
}

printHelp();
process.exit(1);
