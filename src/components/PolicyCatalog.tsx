import { RotateCcw, Search } from 'lucide-react';
import { useState } from 'react';
import type { PolicyRule } from '../abac/types.ts';

interface PolicyCatalogProps {
  policies: PolicyRule[];
  onTogglePolicy: (policyId: string, enabled: boolean) => void;
  onResetPolicies: () => void;
}

export function PolicyCatalog({
  policies,
  onTogglePolicy,
  onResetPolicies,
}: PolicyCatalogProps) {
  const [search, setSearch] = useState('');
  const [effectFilter, setEffectFilter] = useState<'all' | 'deny' | 'allow'>('all');

  const filtered = policies.filter((policy) => {
    if (effectFilter !== 'all' && policy.effect !== effectFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      policy.id.toLowerCase().includes(q) ||
      policy.name.toLowerCase().includes(q) ||
      policy.description.toLowerCase().includes(q) ||
      policy.predicates.some((p) => p.attributePath.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 font-display">
            Declarative ABAC Policy Catalog
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Evaluated in priority order using Deny-Overrides combining semantics. Toggle rules to
            observe live enforcement changes.
          </p>
        </div>

        <button
          type="button"
          onClick={onResetPolicies}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 border border-slate-200 bg-white hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset Default Policies
        </button>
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
            placeholder="Filter by policy ID, name, or attribute path..."
            className="w-full h-9 pl-9 pr-3 text-sm border border-slate-200 rounded-md bg-white text-slate-900 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          {(['all', 'deny', 'allow'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setEffectFilter(mode)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                effectFilter === mode
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {mode === 'all'
                ? `All Rules (${policies.length})`
                : mode === 'deny'
                  ? `Deny (${policies.filter((p) => p.effect === 'deny').length})`
                  : `Allow (${policies.filter((p) => p.effect === 'allow').length})`}
            </button>
          ))}
        </div>
      </div>

      <div className="border border-slate-200 bg-white rounded-lg divide-y divide-slate-200">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No policies match the current search filter.
          </div>
        ) : (
          filtered.map((policy) => (
            <div
              key={policy.id}
              className={`p-5 transition-colors ${!policy.enabled ? 'bg-slate-50/70 opacity-75' : ''}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
                    <span
                      className={`font-semibold ${
                        policy.effect === 'deny' ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {policy.effect.toUpperCase()}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-900 font-medium">{policy.id}</span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-500 tabular-nums">Priority {policy.priority}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{policy.name}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{policy.description}</p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={policy.enabled}
                    onChange={(e) => onTogglePolicy(policy.id, e.target.checked)}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  {policy.enabled ? 'Enabled' : 'Disabled'}
                </label>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-100 space-y-1">
                {policy.predicates.map((pred) => (
                  <div key={pred.id} className="text-xs font-mono text-slate-600">
                    <span className="text-slate-900">{pred.attributePath}</span>{' '}
                    <span className="text-blue-700">{pred.operator}</span>{' '}
                    <span className="text-slate-900">
                      {pred.compareToPath ? pred.compareToPath : JSON.stringify(pred.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
