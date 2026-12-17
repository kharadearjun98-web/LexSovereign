import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Database,
  FilePlus2,
  Grid3X3,
  Layers,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  CONFIDENTIALITY_TIERS,
  type ConfidentialityTier,
  JURISDICTIONS,
  LEGAL_AGENTS_20,
} from '../types/legal';
import { MarkdownRenderer } from './MarkdownRenderer';

interface LegalIntelligenceOSProps {
  user: User;
  onRunCustomAssistant?: (prompt: string) => void;
}

type RagSurfaceTab = 'rag_pipeline' | 'tabular_review' | 'multi_agent' | 'eval_bench';

interface IndexedDocSummary {
  docId: string;
  docTitle: string;
  jurisdiction: string;
  docType: string;
  chunkCount: number;
  isPublicCorpus: boolean;
}

interface RagQueryResult {
  confidentialityTier: string;
  stages: {
    stage2QueryTransform: {
      rewrittenQuery: string;
      subQueries: string[];
      stepBackDoctrine: string;
      hydePassage: string;
    };
    stage3RetrievedCount: number;
    stage4RerankedChunks: Array<{
      chunkId: string;
      docId: string;
      docTitle: string;
      jurisdiction: string;
      section: string;
      charStart: number;
      charEnd: number;
      text: string;
      denseScore: number;
      bm25Score: number;
      rrfScore: number;
      rerankScore: number;
    }>;
    stage5Answer: string;
    stage6Verification: {
      faithfulnessScore: number;
      verifiedClaims: string[];
      flaggedClaims: string[];
      citedChunkIds: string[];
      citationExistenceRate: number;
      cragWebFallbackUsed: boolean;
      abstentionTriggered: boolean;
      gateStatus: 'draft_until_human_verified';
    };
  };
}

interface TabularRow {
  docId: string;
  docTitle: string;
  cells: Array<{
    question: string;
    answer: string;
    sourceSection: string;
    sourceExcerpt: string;
    riskFlag: 'normal' | 'attention' | 'outlier';
    confidence: number;
  }>;
}

export function LegalIntelligenceOS({
  user,
  onRunCustomAssistant,
}: LegalIntelligenceOSProps) {
  const [surfaceTab, setSurfaceTab] = useState<RagSurfaceTab>('rag_pipeline');
  const [confidentialityTier, setConfidentialityTier] =
    useState<ConfidentialityTier>('tier2_frontier');
  const [jurisdiction, setJurisdiction] = useState('All');

  // Vault Document Indexer State
  const [docs, setDocs] = useState<IndexedDocSummary[]>([]);
  const [docTitle, setDocTitle] = useState('');
  const [docText, setDocText] = useState('');
  const [indexing, setIndexing] = useState(false);
  const [indexNote, setIndexNote] = useState('');

  // 6-Stage RAG Query State
  const [ragQuery, setRagQuery] = useState('');
  const [enableHyde, setEnableHyde] = useState(true);
  const [enableCrag, setEnableCrag] = useState(true);
  const [runningRag, setRunningRag] = useState(false);
  const [ragResult, setRagResult] = useState<RagQueryResult | null>(null);
  const [humanCiteChecked, setHumanCiteChecked] = useState(false);

  // Legora-Style Tabular Review Grid State
  const [gridDocs, setGridDocs] = useState<Array<{ title: string; text: string }>>([
    { title: '', text: '' },
  ]);
  const [gridQuestionsText, setGridQuestionsText] = useState(
    'Governing Law & Venue\nLiability Cap & Carve-outs\nChange-of-Control / Assignment Trigger\nTermination Notice & Auto-Renewal'
  );
  const [runningGrid, setRunningGrid] = useState(false);
  const [gridRows, setGridRows] = useState<TabularRow[]>([]);
  const [selectedCell, setSelectedCell] = useState<{
    docTitle: string;
    cell: TabularRow['cells'][number];
  } | null>(null);

  // 20-Agent Orchestrator State
  const [selectedAgents, setSelectedAgents] = useState<string[]>([
    'Legal Research Agent',
    'Case Law Discovery Agent',
    'Evidence Investigation Agent',
    'Litigation Strategy Agent',
    'Legal Risk Prediction Agent',
    'Legal Citation Verification Agent',
  ]);
  const [disputeInput, setDisputeInput] = useState('');
  const [runningAgents, setRunningAgents] = useState(false);
  const [agentResult, setAgentResult] = useState<{
    detectedJurisdiction: string;
    controllingStatutes: string[];
    extractedFacts: string[];
    legalIssues: string[];
    potentialArguments: string[];
    contradictoryPrecedentsOrRisks: string[];
    missingEvidenceGaps: string[];
    recommendedStrategies: Array<{
      strategyTitle: string;
      steps: string[];
      strengths: string;
      limitations: string;
    }>;
    recommendedLawyerSpecialization: string;
    agentTrace: Array<{ agentName: string; action: string; finding: string }>;
    structuredReportMarkdown: string;
    confidenceLimitations: string;
  } | null>(null);
  const [humanAgentApproved, setHumanAgentApproved] = useState(false);

  // RAG Eval State
  const [runningEval, setRunningEval] = useState(false);
  const [evalResult, setEvalResult] = useState<{
    contextRecall: number;
    contextPrecision: number;
    citationExistenceEnforcement: number;
    probeResults: Array<{
      query: string;
      expectedDocId: string;
      hitAtTop5: boolean;
      topChunkId: string;
      topRrfScore: number;
    }>;
  } | null>(null);

  const [errorMsg, setErrorMsg] = useState('');

  async function refreshDocs() {
    try {
      const resp = await fetch(`/api/rag/docs?ownerId=${encodeURIComponent(user.uid)}`);
      const data = (await resp.json()) as { documents?: IndexedDocSummary[] };
      if (data.documents) setDocs(data.documents);
    } catch {
      // Ignore transient poll errors
    }
  }

  useEffect(() => {
    void refreshDocs();
  }, [user.uid]);

  async function handleIndexDocument(e: React.FormEvent) {
    e.preventDefault();
    if (!docTitle.trim() || !docText.trim()) return;
    setIndexing(true);
    setErrorMsg('');
    setIndexNote('');
    try {
      const resp = await fetch('/api/rag/index-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          docTitle: docTitle.trim(),
          ownerId: user.uid,
          jurisdiction: jurisdiction === 'All' ? 'Cross-Border' : jurisdiction,
          docType: 'Matter Filing / Contract',
          content: docText.trim(),
        }),
      });
      const data = (await resp.json()) as {
        docId?: string;
        chunkCount?: number;
        embeddingModel?: string;
        error?: string;
      };
      if (!resp.ok || data.error) throw new Error(data.error || 'Indexing failed.');
      setIndexNote(
        `Indexed "${docTitle.trim()}" into ${data.chunkCount} structure-aware chunks (${data.embeddingModel}) inside your ethical-wall vault.`
      );
      setDocTitle('');
      setDocText('');
      await refreshDocs();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Document indexing failed.');
    } finally {
      setIndexing(false);
    }
  }

  async function handleRunRagQuery(e: React.FormEvent) {
    e.preventDefault();
    if (!ragQuery.trim()) return;
    setRunningRag(true);
    setErrorMsg('');
    setHumanCiteChecked(false);
    try {
      const resp = await fetch('/api/rag/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queryText: ragQuery.trim(),
          ownerId: user.uid,
          jurisdiction,
          enableHyde,
          enableCragWebFallback: enableCrag,
          confidentialityTier,
        }),
      });
      const data = (await resp.json()) as RagQueryResult & { error?: string };
      if (!resp.ok || data.error) throw new Error(data.error || 'RAG query failed.');
      setRagResult(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'RAG pipeline failed.');
    } finally {
      setRunningRag(false);
    }
  }

  async function handleRunTabularReview(e: React.FormEvent) {
    e.preventDefault();
    const validDocs = gridDocs.filter((d) => d.title.trim() && d.text.trim());
    const questions = gridQuestionsText
      .split('\n')
      .map((q) => q.trim())
      .filter(Boolean);
    if (validDocs.length === 0 || questions.length === 0) {
      setErrorMsg('Provide at least one document and one extraction column question.');
      return;
    }
    setRunningGrid(true);
    setErrorMsg('');
    setSelectedCell(null);
    try {
      const resp = await fetch('/api/rag/tabular-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documents: validDocs,
          questions,
          ownerId: user.uid,
        }),
      });
      const data = (await resp.json()) as { rows?: TabularRow[]; error?: string };
      if (!resp.ok || data.error) throw new Error(data.error || 'Tabular extraction failed.');
      setGridRows(data.rows || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Tabular review failed.');
    } finally {
      setRunningGrid(false);
    }
  }

  async function handleRunMultiAgent(e: React.FormEvent) {
    e.preventDefault();
    if (disputeInput.trim().length < 15) return;
    setRunningAgents(true);
    setErrorMsg('');
    setHumanAgentApproved(false);
    try {
      const resp = await fetch('/api/agents/collaborate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          disputeText: disputeInput.trim(),
          jurisdiction: jurisdiction === 'All' ? undefined : jurisdiction,
          selectedAgents,
          confidentialityTier,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || 'Multi-agent orchestration failed.');
      setAgentResult(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Agent orchestration error.');
    } finally {
      setRunningAgents(false);
    }
  }

  async function handleRunEvaluation() {
    setRunningEval(true);
    setErrorMsg('');
    try {
      const resp = await fetch('/api/rag/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerId: user.uid }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || 'Evaluation failed.');
      setEvalResult(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'RAG evaluation failed.');
    } finally {
      setRunningEval(false);
    }
  }

  function toggleAgent(agent: string) {
    setSelectedAgents((prev) =>
      prev.includes(agent) ? prev.filter((a) => a !== agent) : [...prev, agent]
    );
  }

  const activeTierMeta = CONFIDENTIALITY_TIERS.find((t) => t.id === confidentialityTier)!;

  return (
    <div className="space-y-6">
      {/* Architecture Header & Confidentiality Routing Policy Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              No Token Without a Retrieved, Cited Source · 6-Stage Hybrid RAG + 20 Legal Agents
            </div>
            <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-1">
              Legal Intelligence OS &amp; RAG Core
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={jurisdiction}
              onChange={(e) => setJurisdiction(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="All">All Jurisdictions (Ethical-Wall Scoped)</option>
              {JURISDICTIONS.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>

            {onRunCustomAssistant && (
              <button
                type="button"
                onClick={() =>
                  onRunCustomAssistant(
                    'Explain how a 6-stage Hybrid RAG pipeline with Stage 6 citation verification prevents the ~24% legal hallucination rate seen in ungrounded frontier models.'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Ask RAG Architect
              </button>
            )}
          </div>
        </div>

        {/* 4-Tier Confidentiality Routing Control */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          {CONFIDENTIALITY_TIERS.map((tier) => {
            const active = confidentialityTier === tier.id;
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => setConfidentialityTier(tier.id)}
                className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-400'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span>{tier.label}</span>
                  <Lock className="w-3.5 h-3.5 shrink-0 opacity-75" />
                </div>
                <div className="text-[11px] opacity-80 mt-0.5 truncate">{tier.models}</div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5">
          <div className="text-slate-700 dark:text-slate-300">
            <span className="font-semibold">Active Routing Policy:</span> {activeTierMeta.policy}
          </div>
          <span
            className={`font-medium ${
              activeTierMeta.privilegeSafe
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {activeTierMeta.privilegeSafe
              ? 'Privilege-Controlled Routing Active'
              : 'Non-Privileged Sandbox Only'}
          </span>
        </div>

        {/* 4 Workspace Surfaces Powered by RAG Core */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'rag_pipeline' as RagSurfaceTab, label: '6-Stage RAG & Vault', icon: Layers },
            { id: 'tabular_review' as RagSurfaceTab, label: 'Tabular Review Grid (Legora)', icon: Grid3X3 },
            { id: 'multi_agent' as RagSurfaceTab, label: '20-Agent Orchestrator', icon: Bot },
            { id: 'eval_bench' as RagSurfaceTab, label: 'RAG Eval & Quality Metrics', icon: Activity },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = surfaceTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSurfaceTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white'
                    : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg p-3">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: 6-STAGE HYBRID RAG PIPELINE & DOCUMENT INDEXER */}
      {surfaceTab === 'rag_pipeline' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Stage 1 Document Vault & Ethical Wall */}
          <div className="lg:col-span-5 space-y-5">
            <form
              onSubmit={handleIndexDocument}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <FilePlus2 className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 1: Index Matter Document into Vault
                </h3>
              </div>

              <input
                type="text"
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Document title (e.g., 2026 Vendor MSA / Writ Exhibit A)"
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />

              <textarea
                required
                rows={5}
                value={docText}
                onChange={(e) => setDocText(e.target.value)}
                placeholder="Paste contract clauses, pleadings, or regulatory sections. LexSovereign performs structure-aware section chunking, contextual header prepending, and gemini-embedding-2 vector + BM25 indexing..."
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />

              <button
                type="submit"
                disabled={indexing}
                className="w-full px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 dark:hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
              >
                {indexing ? 'Chunking & Embedding...' : 'Index into Scoped Hybrid Store'}
              </button>

              {indexNote && (
                <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg p-2.5">
                  {indexNote}
                </div>
              )}
            </form>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <Database className="w-4 h-4" />
                  Access-Scoped Indexed Corpus ({docs.length})
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Ethical Wall Enforced
                </span>
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {docs.map((d) => (
                  <div
                    key={d.docId}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                  >
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {d.docTitle}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex justify-between">
                      <span>
                        {d.jurisdiction} · {d.isPublicCorpus ? 'Verified Statute' : 'Private Vault'}
                      </span>
                      <span className="font-mono tabular-nums">{d.chunkCount} chunks</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Stages 2 -> 6 Query & Provenance Gate */}
          <div className="lg:col-span-7 space-y-5">
            <form
              onSubmit={handleRunRagQuery}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Stages 2–6: Hybrid RAG Query &amp; Citation Verification Gate
              </h3>
              <textarea
                required
                rows={3}
                value={ragQuery}
                onChange={(e) => setRagQuery(e.target.value)}
                placeholder="Ask a precise legal question (e.g., What certification is required under BSA 2023 Section 63, or analyze indemnity caps across my indexed contracts?)"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableHyde}
                      onChange={(e) => setEnableHyde(e.target.checked)}
                    />
                    Stage 2 HyDE + Step-Back
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableCrag}
                      onChange={(e) => setEnableCrag(e.target.checked)}
                      disabled={confidentialityTier === 'tier3_zero_retention'}
                    />
                    Corrective RAG Web Escalation
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={runningRag}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 dark:hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  {runningRag ? 'Running 6-Stage Pipeline...' : 'Execute Grounded RAG'}
                </button>
              </div>
            </form>

            {ragResult && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
                {/* Stage 6 Verification Telemetry */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Faithfulness
                    </div>
                    <div className="text-lg font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {ragResult.stages.stage6Verification.faithfulnessScore}%
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Citation Existence
                    </div>
                    <div className="text-lg font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {ragResult.stages.stage6Verification.citationExistenceRate}%
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Reranked Chunks
                    </div>
                    <div className="text-lg font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {ragResult.stages.stage4RerankedChunks.length} /{' '}
                      {ragResult.stages.stage3RetrievedCount}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Gate Status
                    </div>
                    <div
                      className={`text-xs font-semibold mt-1 ${
                        humanCiteChecked
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {humanCiteChecked ? 'Cite-Checked' : 'Draft Until Verified'}
                    </div>
                  </div>
                </div>

                {/* Stage 2 Query Rewrite Trace */}
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Stage 2 Query Transformation
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    <span className="font-medium">Rewritten:</span>{' '}
                    {ragResult.stages.stage2QueryTransform.rewrittenQuery}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    <span className="font-medium">Step-Back Doctrine:</span>{' '}
                    {ragResult.stages.stage2QueryTransform.stepBackDoctrine}
                  </div>
                </div>

                {/* Stage 5 Grounded Synthesis */}
                <MarkdownRenderer content={ragResult.stages.stage5Answer} />

                {/* Stage 6 Flagged Claims Warning if any */}
                {ragResult.stages.stage6Verification.flaggedClaims.length > 0 && (
                  <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-300">
                      <AlertTriangle className="w-4 h-4" />
                      Stage 6 Verification Flagged Claims Needing Counsel Check
                    </div>
                    <ul className="list-disc pl-5 text-amber-800 dark:text-amber-200 space-y-0.5">
                      {ragResult.stages.stage6Verification.flaggedClaims.map((fc, i) => (
                        <li key={i}>{fc}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Retrieved Provenance Chunks */}
                <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Stage 3 &amp; 4 Retrieved Chunk Provenance (Hybrid BM25 + Vector RRF)
                  </div>
                  <div className="space-y-2">
                    {ragResult.stages.stage4RerankedChunks.map((ch) => (
                      <div
                        key={ch.chunkId}
                        className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                          <span className="font-semibold text-slate-900 dark:text-amber-300">
                            [{ch.chunkId}] · {ch.docTitle} — {ch.section}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                            BM25 {ch.bm25Score} · Dense {ch.denseScore} · RRF {ch.rrfScore}
                          </span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                          {ch.text}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Mandatory Human Cite-Check Gate */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    Per Whitepaper §4.5: All AI legal outputs remain Draft-Only until verified against primary sources.
                  </span>
                  <button
                    type="button"
                    onClick={() => setHumanCiteChecked(true)}
                    disabled={humanCiteChecked}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg cursor-pointer ${
                      humanCiteChecked
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {humanCiteChecked
                      ? 'Human Cite-Check Completed'
                      : 'Sign Off Primary Source Cite-Check'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LEGORA-INSPIRED TABULAR REVIEW GRID */}
      {surfaceTab === 'tabular_review' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Source-Linked Tabular Review Grid
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              One row per document × one column per extraction question, with every cell linked back to its exact clause &amp; verbatim excerpt.
            </p>
          </div>

          <form onSubmit={handleRunTabularReview} className="space-y-4">
            <div className="space-y-3">
              {gridDocs.map((gd, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                >
                  <div className="md:col-span-4 space-y-2">
                    <input
                      type="text"
                      value={gd.title}
                      onChange={(e) =>
                        setGridDocs((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, title: e.target.value } : item
                          )
                        )
                      }
                      placeholder={`Document #${idx + 1} Title (e.g., Acme MSA 2026)`}
                      className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                    />
                    {gridDocs.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setGridDocs((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-[11px] text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                      >
                        Remove Document
                      </button>
                    )}
                  </div>
                  <div className="md:col-span-8">
                    <textarea
                      rows={3}
                      value={gd.text}
                      onChange={(e) =>
                        setGridDocs((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, text: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Paste contract or filing text for extraction..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>
              ))}
              {gridDocs.length < 6 && (
                <button
                  type="button"
                  onClick={() => setGridDocs((prev) => [...prev, { title: '', text: '' }])}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  + Add Document Row
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Extraction Column Questions (one per line)
              </label>
              <textarea
                rows={3}
                value={gridQuestionsText}
                onChange={(e) => setGridQuestionsText(e.target.value)}
                className="w-full px-3.5 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={runningGrid}
                className="px-5 py-2 text-xs font-medium bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {runningGrid ? 'Extracting Structured Grid...' : 'Run Source-Linked Tabular Review'}
              </button>
            </div>
          </form>

          {gridRows.length > 0 && (
            <div className="space-y-4">
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                      <th className="p-3 font-semibold text-slate-700 dark:text-slate-200">
                        Document
                      </th>
                      {gridRows[0].cells.map((c, idx) => (
                        <th
                          key={idx}
                          className="p-3 font-semibold text-slate-700 dark:text-slate-200 min-w-[200px]"
                        >
                          {c.question}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {gridRows.map((row) => (
                      <tr key={row.docId}>
                        <td className="p-3 font-semibold text-slate-900 dark:text-white align-top">
                          {row.docTitle}
                        </td>
                        {row.cells.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            onClick={() => setSelectedCell({ docTitle: row.docTitle, cell })}
                            className={`p-3 align-top cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                              cell.riskFlag === 'outlier'
                                ? 'bg-red-50/70 dark:bg-red-950/30'
                                : cell.riskFlag === 'attention'
                                ? 'bg-amber-50/70 dark:bg-amber-950/30'
                                : ''
                            }`}
                          >
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {cell.answer}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center justify-between gap-2">
                              <span className="truncate">{cell.sourceSection}</span>
                              <span className="font-mono tabular-nums">{cell.confidence}%</span>
                            </div>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selectedCell && (
                <div className="p-4 rounded-xl bg-slate-950 text-white space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-amber-300">
                      Cell Provenance: {selectedCell.docTitle} · {selectedCell.cell.question}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedCell(null)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <div className="text-slate-300">
                    <span className="font-semibold text-white">Section:</span>{' '}
                    {selectedCell.cell.sourceSection} · Flag:{' '}
                    <span className="uppercase font-mono">{selectedCell.cell.riskFlag}</span>
                  </div>
                  <blockquote className="p-3 rounded-lg bg-slate-900 border border-slate-800 font-mono text-[11px] text-slate-200">
                    &ldquo;{selectedCell.cell.sourceExcerpt}&rdquo;
                  </blockquote>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: 20-AGENT LEGAL SUPERINTELLIGENCE ORCHESTRATOR */}
      {surfaceTab === 'multi_agent' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              20-Agent Collaborative Legal Superintelligence
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Coordinate specialized legal agents end-to-end across jurisdiction detection, statutory mapping, contradictory precedents, evidence gaps, and human-approved strategy.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {LEGAL_AGENTS_20.map((agent) => {
              const active = selectedAgents.includes(agent);
              return (
                <button
                  key={agent}
                  type="button"
                  onClick={() => toggleAgent(agent)}
                  className={`text-left px-3 py-2 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-400'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                  }`}
                >
                  {agent}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleRunMultiAgent} className="space-y-3">
            <textarea
              required
              rows={4}
              value={disputeInput}
              onChange={(e) => setDisputeInput(e.target.value)}
              placeholder="Describe the dispute, transaction, corporate regulatory event, or cross-border claim in detail..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {selectedAgents.length} agents selected · Budget-capped ReAct + CRAG orchestration
              </span>
              <button
                type="submit"
                disabled={runningAgents}
                className="px-5 py-2 text-xs font-medium bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {runningAgents ? 'Coordinating Agents...' : 'Run Multi-Agent Collaboration'}
              </button>
            </div>
          </form>

          {agentResult && (
            <div className="space-y-5 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Detected Jurisdiction &amp; Counsel Fit
                  </div>
                  <div className="text-slate-700 dark:text-slate-300">
                    {agentResult.detectedJurisdiction}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 pt-1">
                    Recommended: {agentResult.recommendedLawyerSpecialization}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Controlling Statutes
                  </div>
                  <ul className="list-disc pl-4 text-slate-700 dark:text-slate-300 space-y-0.5">
                    {agentResult.controllingStatutes.slice(0, 5).map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-1.5">
                  <div className="font-semibold text-amber-900 dark:text-amber-300">
                    Missing Evidence Gaps
                  </div>
                  <ul className="list-disc pl-4 text-amber-800 dark:text-amber-200 space-y-0.5">
                    {agentResult.missingEvidenceGaps.slice(0, 5).map((g, i) => (
                      <li key={i}>{g}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Agent Execution Trace
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {agentResult.agentTrace.map((step, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                    >
                      <div className="font-semibold text-slate-900 dark:text-amber-300">
                        {i + 1}. {step.agentName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {step.action}
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 mt-1">{step.finding}</p>
                    </div>
                  ))}
                </div>
              </div>

              <MarkdownRenderer content={agentResult.structuredReportMarkdown} />

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="text-slate-600 dark:text-slate-400 max-w-2xl">
                  <strong className="text-slate-900 dark:text-white">Confidence &amp; Scope Disclosure:</strong>{' '}
                  {agentResult.confidenceLimitations}
                </div>
                <button
                  type="button"
                  onClick={() => setHumanAgentApproved(true)}
                  disabled={humanAgentApproved}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg cursor-pointer ${
                    humanAgentApproved
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {humanAgentApproved
                    ? 'Counsel Strategy Approved'
                    : 'Human Lawyer Approval Gate'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: RAG EVALUATION SUITE */}
      {surfaceTab === 'eval_bench' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                RAG Evaluation Console (&ldquo;You Cannot Ship What You Cannot Measure&rdquo;)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Measures Context Recall, Context Precision, RRF Rank Fusion, and Citation Existence Gate against a golden legal query suite.
              </p>
            </div>
            <button
              type="button"
              disabled={runningEval}
              onClick={handleRunEvaluation}
              className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {runningEval ? 'Running Golden Probes...' : 'Run Live RAG Evaluation'}
            </button>
          </div>

          {evalResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Context Recall @ Top-5
                  </div>
                  <div className="text-2xl font-mono font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                    {evalResult.contextRecall}%
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Context Precision
                  </div>
                  <div className="text-2xl font-mono font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                    {evalResult.contextPrecision}%
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Citation Gate Enforcement
                  </div>
                  <div className="text-2xl font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
                    {evalResult.citationExistenceEnforcement}%
                  </div>
                </div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {evalResult.probeResults.map((pr, idx) => (
                  <div key={idx} className="p-4 text-xs flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">{pr.query}</div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                        Expected {pr.expectedDocId} · Top Match {pr.topChunkId} (RRF {pr.topRrfScore})
                      </div>
                    </div>
                    <span
                      className={`font-semibold ${
                        pr.hitAtTop5
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {pr.hitAtTop5 ? 'HIT @ TOP-5' : 'MISS'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
