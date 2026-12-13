import type { SubjectAttributes } from './types.ts';

export const PERSONAS: SubjectAttributes[] = [
  {
    id: 'usr_maya_lin',
    name: 'Maya Lin',
    title: 'Staff Analytics Engineer',
    email: 'maya.lin@meridian.internal',
    tenantId: 'platform_internal',
    department: 'analytics',
    clearanceLevel: 4,
    employmentType: 'full_time',
    region: 'US-EAST',
    mfaVerified: true,
    piiAuthorized: true,
    exportAuthorized: true,
  },
  {
    id: 'usr_jonas_weber',
    name: 'Jonas Weber',
    title: 'EU Finance Controller',
    email: 'j.weber@acmecorp.eu',
    tenantId: 'tenant_acme',
    department: 'finance',
    clearanceLevel: 3,
    employmentType: 'full_time',
    region: 'EU-WEST',
    mfaVerified: true,
    piiAuthorized: false,
    exportAuthorized: true,
  },
  {
    id: 'usr_priya_nair',
    name: 'Priya Nair',
    title: 'External BI Partner',
    email: 'priya.nair@globex-partners.sg',
    tenantId: 'tenant_globex',
    department: 'partner_ops',
    clearanceLevel: 2,
    employmentType: 'external_partner',
    region: 'APAC',
    mfaVerified: false,
    piiAuthorized: false,
    exportAuthorized: false,
  },
  {
    id: 'usr_marcus_vance',
    name: 'Marcus Vance',
    title: 'Compliance Audit Contractor',
    email: 'mvance@audit-external.io',
    tenantId: 'tenant_acme',
    department: 'engineering',
    clearanceLevel: 3,
    employmentType: 'contractor',
    region: 'US-EAST',
    mfaVerified: true,
    piiAuthorized: true,
    exportAuthorized: false,
  },
];

export function getPersonaById(id: string): SubjectAttributes | undefined {
  return PERSONAS.find((persona) => persona.id === id);
}
