import React, { useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import type { GroundingSource } from '../types/legal';
import { MarkdownRenderer } from './MarkdownRenderer';

const COMPARISON_ROWS = [
  {
    capability: '6-Stage Hybrid RAG & Stage 6 Gate',
    lexsovereign:
      'Structure-aware chunking, BM25 + gemini-embedding-2 RRF fusion, reranking, abstention, and automated Stage 6 Citation & Faithfulness Gate + Draft-Until-Verified.',
    harvey:
      'Strong Vault retrieval + Knowledge grounding (38.2/50), closed black-box pipeline without user-visible RRF provenance or open evaluation suite.',
    legora:
      'Strong source-linked Tabular Review + cite-verify (34.5/50); less transparent RAG stage telemetry.',
  },
  {
    capability: 'Signature Extraction & Living Twin',
    lexsovereign:
      'Combines Legora-style Tabular Review grids WITH a synchronized Legal Digital Twin ("What-If" simulation) and interactive GraphRAG Evidence Network.',
    harvey:
      'Vault tabular output & Shared Spaces; no interactive counterfactual Legal Digital Twin or visual entity contradiction graph.',
    legora:
      'Signature Tabular Review grid & Editor; lacks counterfactual litigation Digital Twin & SHA-256 custody evidence lab.',
  },
  {
    capability: 'Confidentiality & Model Routing',
    lexsovereign:
      '4-Tier Confidentiality Routing Layer (Tier 0 Free -> Tier 1 Volume -> Tier 2 Frontier -> Tier 3 Privileged Local-Only Ethical Wall).',
    harvey:
      'Single-vendor hosted SaaS ecosystem (OpenAI-backed); contact-sales lock-in without multi-tier local/frontier switching.',
    legora:
      'EU-hosted enterprise cloud focus; contact-sales lock-in without local in-tenant zero-retention routing control.',
  },
  {
    capability: 'Courtroom & Oral Hearing Simulator',
    lexsovereign:
      '3-Stage Podium Timer, cold-bench judicial interrogation drills, witness cross-exam, and live BSA 2023 Sec 63 / FRE 901 objections.',
    harvey:
      'General assistant & litigation workflows without an interactive oral podium timer or judicial bench drill.',
    legora:
      'Litigation document workflows without live oral argument timing or mock judicial cross-examination.',
  },
  {
    capability: '5 Connected OS + Verified Marketplace',
    lexsovereign:
      'Client OS, Lawyer OS, Law Firm/CCLO OS, Courtroom OS, and Legal Intelligence OS + Bar-verified zero-dummy-data counsel exchange.',
    harvey:
      'Law-firm-only seat model; no verified public client-to-lawyer marketplace or multi-persona Client OS.',
    legora:
      'Firm Portal for client file sharing; no open Bar-verified global counsel exchange or transparent SaaS pricing.',
  },
];

export function HarveyComparisonView() {
  const [benchmarkPrompt, setBenchmarkPrompt] = useState(
    'Compare enforcement of a $1.4B SIAC arbitral award in Delaware Federal Court versus the Bombay High Court under Section 48 of the Arbitration & Conciliation Act, 1996.'
  );
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState('');
  const [sources, setSources] = useState<GroundingSource[]>([]);
  const [error, setError] = useState('');

  async function handleRunBenchmark(e: React.FormEvent) {
    e.preventDefault();
    setRunning(true);
    setError('');
    try {
      const resp = await fetch('/api/legal/draft-research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'statute_crosswalk',
          jurisdiction: 'USA, India & International Arbitration',
          documentType: 'Comparative Cross-Border Litigation Benchmark',
          instructions: benchmarkPrompt,
        }),
      });
      const data = (await resp.json()) as {
        output?: string;
        sources?: GroundingSource[];
        error?: string;
      };
      if (!resp.ok || data.error) {
        throw new Error(data.error || 'Benchmark run failed.');
      }
      setResult(data.output || '');
      setSources(data.sources || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute benchmark.');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Architectural &amp; Functional Whitepaper Benchmark (2026)
          </div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-1">
            LexSovereign vs. Harvey AI &amp; Legora
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-3xl">
            Combines Harvey&apos;s Vault &amp; Reasoning breadth with Legora&apos;s Tabular Review
            extraction, surpassing both through 6-Stage Hybrid RAG verification, 4-Tier Confidentiality
            Routing, a living Legal Digital Twin, GraphRAG Evidence Intelligence, and 5 connected OS
            environments.
          </p>
        </div>

        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <th className="py-3.5 px-4 w-1/5">Capability</th>
                <th className="py-3.5 px-4 w-[30%] text-slate-900 dark:text-amber-300">
                  LexSovereign Legal OS
                </th>
                <th className="py-3.5 px-4 w-[25%] text-slate-500 dark:text-slate-400">
                  Harvey AI
                </th>
                <th className="py-3.5 px-4 w-[25%] text-slate-500 dark:text-slate-400">
                  Legora (Leya)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.capability} className="align-top">
                  <td className="py-4 px-4 font-semibold text-slate-900 dark:text-white">
                    {row.capability}
                  </td>
                  <td className="py-4 px-4 text-slate-800 dark:text-slate-100 bg-slate-50/40 dark:bg-slate-950/40">
                    <div className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{row.lexsovereign}</span>
                    </div>
                  </td>
                  <td className="py-4 px-4 text-slate-600 dark:text-slate-400">{row.harvey}</td>
                  <td className="py-4 px-4 text-slate-600 dark:text-slate-400">{row.legora}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Comparative Stress Test */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-slate-800" />
          <h3 className="font-display text-lg font-semibold text-slate-900">
            Live Multi-Jurisdictional Stress Test
          </h3>
        </div>
        <form onSubmit={handleRunBenchmark} className="space-y-3">
          <textarea
            rows={3}
            required
            value={benchmarkPrompt}
            onChange={(e) => setBenchmarkPrompt(e.target.value)}
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={running}
              className="px-5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {running ? 'Running Grounded Synthesis...' : 'Execute Grounded Comparison'}
            </button>
          </div>
        </form>

        {error && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {error}
          </div>
        )}

        {result && (
          <div className="pt-4 border-t border-slate-200">
            <MarkdownRenderer content={result} sources={sources} />
          </div>
        )}
      </div>
    </div>
  );
}
