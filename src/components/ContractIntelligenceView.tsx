import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Calendar,
  FileDiff,
  FileText,
  Scale,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  type ContractDocument,
  type ContractType,
  JURISDICTIONS,
} from '../types/legal';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ContractIntelligenceViewProps {
  user: User;
}

const CONTRACT_TYPE_LABELS: Record<ContractType, string> = {
  nda: 'Non-Disclosure Agreement (NDA)',
  msa: 'Master Services Agreement (MSA)',
  sha: 'Shareholders Agreement (SHA)',
  investment: 'Investment / Term Sheet',
  employment: 'Executive Employment Contract',
  licensing: 'IP & Patent Licensing',
  saas: 'Enterprise SaaS Agreement',
  vendor: 'Vendor & Supply Contract',
  lease: 'Commercial Lease',
};

interface ContractAnalysisResult {
  executiveReviewMarkdown: string;
  riskScore: number;
  unusualClauses: string[];
  hiddenObligations: string[];
  missingProtections: string[];
  negotiationPlaybook: string[];
  keyDatesSummary: string;
}

export function ContractIntelligenceView({ user }: ContractIntelligenceViewProps) {
  const [contracts, setContracts] = useState<ContractDocument[]>([]);
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState<'review' | 'draft' | 'compare'>('review');
  const [title, setTitle] = useState('');
  const [contractType, setContractType] = useState<ContractType>('msa');
  const [jurisdiction, setJurisdiction] = useState(JURISDICTIONS[0]);
  const [counterparty, setCounterparty] = useState('');
  const [renewalDate, setRenewalDate] = useState('2027-06-30');
  const [contractText, setContractText] = useState('');
  const [compareText, setCompareText] = useState('');
  const [instructions, setInstructions] = useState('');

  const [running, setRunning] = useState(false);
  const [analysis, setAnalysis] = useState<ContractAnalysisResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  async function loadContracts() {
    setLoading(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'contracts'),
          where('ownerId', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(30)
        )
      );
      setContracts(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ContractDocument, 'id'>),
        }))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'contracts');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadContracts();
  }, [user.uid]);

  async function handleRunAndSave(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !counterparty.trim()) {
      setErrorMsg('Contract title and counterparty are required.');
      return;
    }
    if (mode !== 'draft' && contractText.trim().length < 15) {
      setErrorMsg('Paste the contract text to audit or compare.');
      return;
    }
    setRunning(true);
    setErrorMsg('');

    try {
      const resp = await fetch('/api/contracts/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          title: title.trim(),
          contractType,
          jurisdiction,
          parties: counterparty.trim(),
          sourceText: contractText.trim(),
          compareText: mode === 'compare' ? compareText.trim() : undefined,
          instructions: instructions.trim(),
        }),
      });
      const data = (await resp.json()) as ContractAnalysisResult & { error?: string };
      if (!resp.ok || data.error) throw new Error(data.error || 'Contract analysis failed.');

      setAnalysis(data);

      const safeText = (
        contractText.trim() ||
        data.executiveReviewMarkdown ||
        instructions.trim()
      )
        .padEnd(12, ' ')
        .slice(0, 17500);

      const formattedAudit = `RISK SCORE: ${data.riskScore}/100\nKEY DATES: ${data.keyDatesSummary}\n\n${data.executiveReviewMarkdown}`.slice(
        0,
        11800
      );

      await addDoc(collection(db, 'contracts'), {
        ownerId: user.uid,
        title: title.trim().slice(0, 200),
        contractType,
        jurisdiction: jurisdiction.slice(0, 80),
        counterparty: counterparty.trim().slice(0, 160),
        renewalDate: renewalDate.slice(0, 40),
        status: mode === 'draft' ? 'draft' : 'in_review',
        contractText: safeText,
        aiAuditReport: formattedAudit,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await loadContracts();
    } catch (err) {
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.CREATE, 'contracts');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Contract engine error.');
      }
    } finally {
      setRunning(false);
    }
  }

  async function handleStatusUpdate(
    c: ContractDocument,
    status: ContractDocument['status']
  ) {
    try {
      await updateDoc(doc(db, 'contracts', c.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      await loadContracts();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `contracts/${c.id}`);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Create · Audit · Redline Diff Compare · Hidden Obligations &amp; Renewal Tracker
          </div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-1">
            Contract Intelligence Superengine
          </h2>
        </div>

        <div className="flex gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
          {[
            { id: 'review' as const, label: 'Risk & Clause Audit', icon: FileText },
            { id: 'compare' as const, label: 'Compare Versions', icon: FileDiff },
            { id: 'draft' as const, label: 'Draft Agreement', icon: Scale },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  mode === m.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Intake & Comparison Form */}
      <form
        onSubmit={handleRunAndSave}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Agreement Title (e.g., Global Cloud MSA 2026)"
            className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
          />
          <select
            value={contractType}
            onChange={(e) => setContractType(e.target.value as ContractType)}
            className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
          >
            {Object.entries(CONTRACT_TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={jurisdiction}
            onChange={(e) => setJurisdiction(e.target.value)}
            className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
          >
            {JURISDICTIONS.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
            placeholder="Counterparty Legal Entity Name"
            className="md:col-span-2 px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
          />
          <input
            type="date"
            required
            value={renewalDate}
            onChange={(e) => setRenewalDate(e.target.value)}
            className="px-3.5 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
          />
        </div>

        {mode !== 'draft' && (
          <div className={`grid grid-cols-1 ${mode === 'compare' ? 'md:grid-cols-2' : ''} gap-4`}>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {mode === 'compare' ? 'Version A (Baseline Draft)' : 'Contract Text to Audit'}
              </label>
              <textarea
                rows={5}
                value={contractText}
                onChange={(e) => setContractText(e.target.value)}
                placeholder="Paste agreement text, liability, indemnity, IP, and termination clauses..."
                className="w-full px-3.5 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
            </div>

            {mode === 'compare' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Version B (Counterparty Redline)
                </label>
                <textarea
                  rows={5}
                  value={compareText}
                  onChange={(e) => setCompareText(e.target.value)}
                  placeholder="Paste counterparty revised draft to detect silent risk shifts..."
                  className="w-full px-3.5 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
            )}
          </div>
        )}

        <textarea
          rows={2}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="Specific negotiation posture, liability cap limits, or governing-law instructions..."
          className="w-full px-3.5 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
        />

        {errorMsg && (
          <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg p-3">
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={running}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {running
              ? 'Running Contract Superengine...'
              : mode === 'draft'
              ? 'Draft & Save Contract'
              : mode === 'compare'
              ? 'Compare Versions & Save'
              : 'Audit Clauses & Save'}
          </button>
        </div>
      </form>

      {/* Latest Structured Audit Output */}
      {analysis && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Key Dates &amp; Renewal Window
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                {analysis.keyDatesSummary}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500 dark:text-slate-400">Commercial Risk Score</div>
              <div
                className={`text-2xl font-mono font-semibold tabular-nums ${
                  analysis.riskScore >= 65
                    ? 'text-red-600 dark:text-red-400'
                    : analysis.riskScore >= 35
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {analysis.riskScore}/100
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-red-900 dark:text-red-300">
                <AlertTriangle className="w-3.5 h-3.5" />
                Unusual / Off-Market Clauses
              </div>
              <ul className="list-disc pl-4 space-y-1 text-red-800 dark:text-red-200">
                {analysis.unusualClauses.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-1.5">
              <div className="font-semibold text-amber-900 dark:text-amber-300">
                Hidden Obligations &amp; Auto-Renewals
              </div>
              <ul className="list-disc pl-4 space-y-1 text-amber-800 dark:text-amber-200">
                {analysis.hiddenObligations.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <ShieldCheck className="w-3.5 h-3.5" />
                Negotiation Fallbacks &amp; Missing Terms
              </div>
              <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                {analysis.negotiationPlaybook.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          </div>

          <MarkdownRenderer content={analysis.executiveReviewMarkdown} />
        </div>
      )}

      {/* Saved Contract Lifecycle Repository */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
          Persisted Contract Lifecycle Repository ({contracts.length})
        </h3>

        {loading ? (
          <div className="text-xs text-slate-500">Loading contracts...</div>
        ) : contracts.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No contracts saved yet. Run an audit, comparison, or draft above to persist it with renewal tracking.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
            {contracts.map((c) => (
              <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {c.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="uppercase font-mono">{c.contractType}</span>
                    <span>·</span>
                    <span>Counterparty: {c.counterparty}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Calendar className="w-3 h-3" />
                      Renewal: {c.renewalDate}
                    </span>
                  </div>
                </div>
                <select
                  value={c.status}
                  disabled={c.status === 'expired'}
                  onChange={(e) =>
                    void handleStatusUpdate(
                      c,
                      e.target.value as ContractDocument['status']
                    )
                  }
                  className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                >
                  <option value="draft">Draft</option>
                  <option value="in_review">In Review</option>
                  <option value="negotiating">Negotiating</option>
                  <option value="executed">Executed</option>
                  <option value="expired">Expired</option>
                </select>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
