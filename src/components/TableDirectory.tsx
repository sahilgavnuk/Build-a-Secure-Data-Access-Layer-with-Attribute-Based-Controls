import { ArrowRight } from 'lucide-react';
import type { ResourceAttributes } from '../abac/types.ts';

interface ManagedTableSummary extends ResourceAttributes {
  rowCount: number;
}

interface TableDirectoryProps {
  tables: ManagedTableSummary[];
  onOpenInSimulator: (tableId: string) => void;
}

export function TableDirectory({ tables, onOpenInSimulator }: TableDirectoryProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 font-display">
          Multi-Tenant Analytics Tables
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Resource attribute metadata governing tenant ownership, clearance tiers, regional data
          residency, and column-level PII masking.
        </p>
      </div>

      <div className="space-y-5">
        {tables.map((table) => (
          <section
            key={table.id}
            className="border border-slate-200 bg-white rounded-lg overflow-hidden"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 p-5 border-b border-slate-200">
              <div className="space-y-1 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
                  <span className="text-slate-900 font-medium">{table.tenantId}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      table.classification === 'restricted'
                        ? 'text-red-700 font-medium'
                        : table.classification === 'confidential'
                          ? 'text-amber-700 font-medium'
                          : 'text-slate-700'
                    }
                  >
                    {table.classification} (L{table.requiredClearance})
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>regions: {table.allowedRegions.join(', ')}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{table.rowCount} rows</span>
                </div>
                <h2 className="text-base font-semibold font-mono text-slate-900">
                  {table.tableName}
                </h2>
                <p className="text-sm text-slate-600">{table.description}</p>
              </div>

              <button
                type="button"
                onClick={() => onOpenInSimulator(table.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 hover:text-blue-900 border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Query in Simulator
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2 px-5">Column</th>
                    <th className="py-2 px-5">Data Type</th>
                    <th className="py-2 px-5">ABAC Sensitivity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs font-mono">
                  {table.columns.map((col) => (
                    <tr key={col.name}>
                      <td className="py-2 px-5 text-slate-900 font-medium">{col.name}</td>
                      <td className="py-2 px-5 text-slate-500">{col.type}</td>
                      <td
                        className={`py-2 px-5 ${
                          col.sensitivity === 'pii'
                            ? 'text-amber-700'
                            : col.sensitivity === 'financial_secret'
                              ? 'text-red-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {col.sensitivity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
