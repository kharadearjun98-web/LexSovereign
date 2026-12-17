import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { motion } from 'motion/react';
import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  ArrowRight,
  BrainCircuit,
  Calculator,
  FileSearch,
  Gavel,
  Plus,
  Scale,
  Sparkles,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CASE_CATEGORY_LABELS,
  type CaseCategory,
  type CaseStatus,
  FIELD_LIMITS,
  formatCurrencyUsd,
  type GroundingSource,
  JURISDICTIONS,
  type LegalCase,
  type VerifiedLawyer,
} from '../types/legal';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ComplexCasesWorkspaceProps {
  user: User;
  ownerRole: 'client' | 'lawyer';
  cases: LegalCase[];
  lawyers: VerifiedLawyer[];
  onRefresh: () => void;
  onAskAssistant: (prompt: string, caseContext?: string) => void;
  onJumpToHearings: () => void;
}

const STAGE_PIPELINE: Array<{
  id: CaseStatus;
  label: string;
  subtitle: string;
}> = [
  { id: 'intake', label: '01. Intake', subtitle: 'Jurisdiction & Exposure' },
  { id: 'active_litigation', label: '02. Active Litigation', subtitle: 'Pleadings & Damages' },
  { id: 'discovery', label: '03. Discovery', subtitle: 'Evidence & Contradictions' },
  { id: 'hearing_scheduled', label: '04. Hearing Prep', subtitle: 'Dispositive & Oral' },
  { id: 'appeal', label: '05. Appeal', subtitle: 'Appellate Preservation' },
  { id: 'settled', label: '06. Resolved', subtitle: 'Settlement / Judgment' },
];

interface DiscoveryEntry {
  id: string;
  title: string;
  classification: 'Hot Document' | 'Privilege Risk' | 'Opposing Contradiction';
  note: string;
}

export function ComplexCasesWorkspace({
  user,
  ownerRole,
  cases,
  lawyers,
  onRefresh,
  onAskAssistant,
  onJumpToHearings,
}: ComplexCasesWorkspaceProps) {
  const [selectedCaseId, setSelectedCaseId] = useState<string>(cases[0]?.id || '');
  const [showCreateForm, setShowCreateForm] = useState(cases.length === 0);

  // Create Case Form
  const [title, setTitle] = useState('');
  const [docketNumber, setDocketNumber] = useState('');
  const [jurisdiction, setJurisdiction] = useState(JURISDICTIONS[0]);
  const [courtName, setCourtName] = useState('');
  const [caseCategory, setCaseCategory] = useState<CaseCategory>('corporate_ma');
  const [claimAmountUsd, setClaimAmountUsd] = useState('1500000000');
  const [currencyDisplay, setCurrencyDisplay] = useState('USD');
  const [opposingParty, setOpposingParty] = useState('');
  const [assignedLawyerId, setAssignedLawyerId] = useState('');
  const [summary, setSummary] = useState('');
  const [creating, setCreating] = useState(false);

  // Stage-Interactive State: Exposure Simulator (Intake / Active Litigation)
  const [winProbPct, setWinProbPct] = useState(64);
  const [statutoryMultiplier, setStatutoryMultiplier] = useState(1.5);
  const [litigationCostM, setLitigationCostM] = useState(12);

  // Stage-Interactive State: Discovery Matrix
  const [discoveryMap, setDiscoveryMap] = useState<Record<string, DiscoveryEntry[]>>({});
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocType, setNewDocType] =
    useState<DiscoveryEntry['classification']>('Hot Document');
  const [newDocNote, setNewDocNote] = useState('');

  // Stage-Interactive State: Dispositive Motions Checklist (Hearing / Appeal)
  const [checkedMotions, setCheckedMotions] = useState<Record<string, boolean>>({});

  // AI Strategy Engine
  const [reasoningDepth, setReasoningDepth] = useState<'xhigh' | 'standard'>('xhigh');
  const [useSearchGrounding, setUseSearchGrounding] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');
  const [groundingSources, setGroundingSources] = useState<Record<string, GroundingSource[]>>({});

  const selectedCase = cases.find((c) => c.id === selectedCaseId) || cases[0] || null;
  const activeStage: CaseStatus = selectedCase?.status || 'active_litigation';

  const exposureMetrics = useMemo(() => {
    const base = selectedCase?.claimAmountUsd || 0;
    const maxExposure = base * statutoryMultiplier;
    const expectedValue = maxExposure * (winProbPct / 100) - litigationCostM * 1_000_000;
    const settlementFloor = Math.max(0, expectedValue * 0.78);
    return { base, maxExposure, expectedValue, settlementFloor };
  }, [selectedCase?.claimAmountUsd, statutoryMultiplier, winProbPct, litigationCostM]);

  async function handleCreateCase(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setAnalysisError('');

    const parsedAmount = Number.parseFloat(claimAmountUsd || '0');
    const boundedAmount =
      Number.isFinite(parsedAmount) && parsedAmount >= 0
        ? Math.min(parsedAmount, 1_000_000_000_000)
        : 0;

    try {
      const ref = await addDoc(collection(db, 'cases'), {
        ownerId: user.uid,
        ownerRole,
        assignedLawyerId: assignedLawyerId.trim().slice(0, 128),
        title: title.trim().slice(0, FIELD_LIMITS.titleMax),
        docketNumber: docketNumber.trim().slice(0, FIELD_LIMITS.docketMax),
        jurisdiction: jurisdiction.trim().slice(0, FIELD_LIMITS.jurisdictionMax),
        courtName: courtName.trim().slice(0, FIELD_LIMITS.courtNameMax),
        caseCategory,
        claimAmountUsd: boundedAmount,
        currencyDisplay: currencyDisplay.trim().slice(0, 20) || 'USD',
        status: 'active_litigation',
        opposingParty: opposingParty.trim().slice(0, FIELD_LIMITS.opposingPartyMax),
        summary: summary.trim().slice(0, FIELD_LIMITS.summaryMax),
        aiStrategyBrief: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setSelectedCaseId(ref.id);
      setShowCreateForm(false);
      setTitle('');
      setDocketNumber('');
      setCourtName('');
      setOpposingParty('');
      setSummary('');
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'cases');
    } finally {
      setCreating(false);
    }
  }

  async function handleRunAiStrategy(targetCase: LegalCase) {
    setAnalyzing(true);
    setAnalysisError('');
    try {
      const resp = await fetch('/api/legal/analyze-case', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: targetCase.title,
          docketNumber: targetCase.docketNumber,
          jurisdiction: targetCase.jurisdiction,
          courtName: targetCase.courtName,
          caseCategory: CASE_CATEGORY_LABELS[targetCase.caseCategory],
          claimAmountUsd: targetCase.claimAmountUsd,
          currencyDisplay: targetCase.currencyDisplay,
          opposingParty: targetCase.opposingParty,
          summary: targetCase.summary,
          reasoningDepth,
          useSearchGrounding,
        }),
      });

      const data = (await resp.json()) as {
        analysis?: string;
        sources?: GroundingSource[];
        error?: string;
      };

      if (!resp.ok || data.error) {
        throw new Error(data.error || 'Failed to generate litigation strategy.');
      }

      const brief = (data.analysis || '').slice(0, FIELD_LIMITS.aiBriefMax);
      await updateDoc(doc(db, 'cases', targetCase.id), {
        aiStrategyBrief: brief,
        updatedAt: serverTimestamp(),
      });

      if (data.sources) {
        setGroundingSources((prev) => ({ ...prev, [targetCase.id]: data.sources || [] }));
      }
      onRefresh();
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Case analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleStatusChange(targetCase: LegalCase, nextStatus: CaseStatus) {
    if (targetCase.status === 'settled' || targetCase.status === 'closed') return;
    try {
      await updateDoc(doc(db, 'cases', targetCase.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cases/${targetCase.id}`);
    }
  }

  function handleAddDiscoveryItem(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCase || !newDocTitle.trim()) return;
    const item: DiscoveryEntry = {
      id: `${Date.now()}`,
      title: newDocTitle.trim(),
      classification: newDocType,
      note: newDocNote.trim(),
    };
    setDiscoveryMap((prev) => ({
      ...prev,
      [selectedCase.id]: [item, ...(prev[selectedCase.id] || [])],
    }));
    setNewDocTitle('');
    setNewDocNote('');
  }

  const totalPortfolioExposure = cases.reduce((acc, c) => acc + (c.claimAmountUsd || 0), 0);
  const currentDiscovery = selectedCase ? discoveryMap[selectedCase.id] || [] : [];

  return (
    <div className="space-y-6">
      {/* War-Room Command Bar */}
      <div className="bg-slate-950 text-white rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400">
            Stage-Adaptive Litigation Pipeline · USA · India · Cross-Border
          </div>
          <h2 className="font-display text-2xl font-semibold mt-1">
            Complex &amp; Billion-Dollar Litigation War Room
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-5">
          <div className="text-right">
            <div className="text-xs text-slate-400">Active Matter Exposure</div>
            <div className="text-xl font-mono font-semibold text-white tabular-nums">
              {formatCurrencyUsd(totalPortfolioExposure)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white text-slate-950 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showCreateForm ? 'Close Intake' : 'New Complex Case'}
          </button>
        </div>
      </div>

      {/* Create Case Form */}
      {showCreateForm && (
        <motion.form
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          onSubmit={handleCreateCase}
          className="bg-white border border-slate-200 rounded-xl p-6 grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="md:col-span-2 border-b border-slate-200 pb-3">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              File New Complex Litigation / Court Case
            </h3>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Case Title</label>
            <input
              type="text"
              required
              minLength={4}
              maxLength={FIELD_LIMITS.titleMax}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Meridian Energy Holdings v. Apex Sovereign Infra"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Docket / Case Number
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={FIELD_LIMITS.docketMax}
              value={docketNumber}
              onChange={(e) => setDocketNumber(e.target.value)}
              placeholder="e.g., 1:26-cv-04812 (SDNY) or SLP(C) No. 14920/2026"
              className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Jurisdiction / Country
            </label>
            <select
              value={jurisdiction}
              onChange={(e) => setJurisdiction(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {JURISDICTIONS.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Court / Tribunal Forum
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={FIELD_LIMITS.courtNameMax}
              value={courtName}
              onChange={(e) => setCourtName(e.target.value)}
              placeholder="e.g., Supreme Court of India / Delaware Court of Chancery"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Practice Category
            </label>
            <select
              value={caseCategory}
              onChange={(e) => setCaseCategory(e.target.value as CaseCategory)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {Object.entries(CASE_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Dispute Value (USD)
              </label>
              <input
                type="number"
                required
                min={0}
                max={1000000000000}
                value={claimAmountUsd}
                onChange={(e) => setClaimAmountUsd(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Currency</label>
              <input
                type="text"
                maxLength={20}
                value={currencyDisplay}
                onChange={(e) => setCurrencyDisplay(e.target.value)}
                placeholder="USD / INR"
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Opposing Party
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={FIELD_LIMITS.opposingPartyMax}
              value={opposingParty}
              onChange={(e) => setOpposingParty(e.target.value)}
              placeholder="Opposing corporation, state entity, or litigant"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Assign Verified Lawyer (Optional)
            </label>
            <select
              value={assignedLawyerId}
              onChange={(e) => setAssignedLawyerId(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Unassigned (Self / Internal)</option>
              {lawyers.map((l) => (
                <option key={l.uid} value={l.uid}>
                  {l.fullName} ({l.barNumber} · {l.jurisdiction})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Substantive Facts, Claims &amp; Procedural Posture
            </label>
            <textarea
              required
              rows={4}
              minLength={10}
              maxLength={FIELD_LIMITS.summaryMax}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Provide key contractual clauses, statutory violations, damages theory, and relief sought..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="px-5 py-2.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {creating ? 'Creating Case Record...' : 'Save Complex Case'}
            </button>
          </div>
        </motion.form>
      )}

      {cases.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center space-y-3">
          <Scale className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-base font-semibold text-slate-900">No Active Cases Filed</h3>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Create your first original lawsuit or arbitration matter above to unlock the
            stage-adaptive exposure simulator, discovery matrix, and AI litigation strategy.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Rail: Matter Ledger */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 text-xs font-semibold text-slate-700">
              Active Litigation Docket ({cases.length})
            </div>
            {cases.map((item) => {
              const active = selectedCase?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedCaseId(item.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    active ? 'bg-slate-900 text-white' : 'bg-white hover:bg-slate-50 text-slate-900'
                  }`}
                >
                  <div className="text-sm font-semibold truncate">{item.title}</div>
                  <div
                    className={`text-xs mt-1 font-mono tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {item.docketNumber} · {formatCurrencyUsd(item.claimAmountUsd)}
                  </div>
                  <div
                    className={`text-xs mt-1 capitalize ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {item.jurisdiction} · {item.status.replace('_', ' ')}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Canvas: Stage-Adaptive War Room */}
          {selectedCase && (
            <div className="lg:col-span-8 space-y-5">
              {/* Interactive Stage Pipeline Stepper */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="text-xs font-mono text-slate-500 tabular-nums">
                      {selectedCase.docketNumber} · {selectedCase.courtName}
                    </div>
                    <h3 className="font-display text-2xl font-semibold text-slate-900 mt-0.5">
                      {selectedCase.title}
                    </h3>
                    <div className="text-xs text-slate-600 mt-1">
                      {selectedCase.jurisdiction} · vs. {selectedCase.opposingParty}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onAskAssistant(
                        `Analyze the biggest strategic risks and winning dispositive moves for "${selectedCase.title}" (${selectedCase.jurisdiction}, exposure ${formatCurrencyUsd(selectedCase.claimAmountUsd)}).`,
                        `${selectedCase.title} | ${selectedCase.jurisdiction} | ${selectedCase.summary}`
                      )
                    }
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Ask AI Copilot on Case
                  </button>
                </div>

                {/* Clickable Pipeline Stages */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 pt-2">
                  {STAGE_PIPELINE.map((stage) => {
                    const isCurrent =
                      activeStage === stage.id ||
                      (activeStage === 'closed' && stage.id === 'settled');
                    const locked =
                      selectedCase.status === 'settled' || selectedCase.status === 'closed';
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        disabled={locked}
                        onClick={() => void handleStatusChange(selectedCase, stage.id)}
                        className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer disabled:cursor-default ${
                          isCurrent
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        <div className="text-xs font-semibold truncate">{stage.label}</div>
                        <div
                          className={`text-[11px] truncate mt-0.5 ${
                            isCurrent ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {stage.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* STAGE-SPECIFIC INTERACTIVE UI & UX */}
              {(activeStage === 'intake' || activeStage === 'active_litigation') && (
                <motion.div
                  key="stage-exposure"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16 }}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
                >
                  <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-slate-800" />
                      <h4 className="text-sm font-semibold text-slate-900">
                        Billion-Dollar Damages &amp; Settlement Leverage Simulator
                      </h4>
                    </div>
                    <span className="text-xs font-mono text-slate-500">
                      Stage: {activeStage === 'intake' ? 'Intake' : 'Active Litigation'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-600">Win Probability</span>
                        <span className="font-mono font-semibold tabular-nums">{winProbPct}%</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={95}
                        value={winProbPct}
                        onChange={(e) => setWinProbPct(Number(e.target.value))}
                        className="w-full accent-slate-900"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-600">Treble / Statutory Multiplier</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {statutoryMultiplier.toFixed(1)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={3}
                        step={0.5}
                        value={statutoryMultiplier}
                        onChange={(e) => setStatutoryMultiplier(Number(e.target.value))}
                        className="w-full accent-slate-900"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-600">Projected Fee Burn</span>
                        <span className="font-mono font-semibold tabular-nums">
                          ${litigationCostM}M
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={100}
                        value={litigationCostM}
                        onChange={(e) => setLitigationCostM(Number(e.target.value))}
                        className="w-full accent-slate-900"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                      <div className="text-[11px] text-slate-500">Base Claim</div>
                      <div className="text-base font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                        {formatCurrencyUsd(exposureMetrics.base)}
                      </div>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                      <div className="text-[11px] text-slate-500">Max Statutory Ceiling</div>
                      <div className="text-base font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                        {formatCurrencyUsd(exposureMetrics.maxExposure)}
                      </div>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                      <div className="text-[11px] text-slate-500">Risk-Adjusted EV</div>
                      <div className="text-base font-mono font-semibold text-emerald-700 tabular-nums mt-0.5">
                        {formatCurrencyUsd(exposureMetrics.expectedValue)}
                      </div>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                      <div className="text-[11px] text-slate-500">Recommended Settlement Floor</div>
                      <div className="text-base font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                        {formatCurrencyUsd(exposureMetrics.settlementFloor)}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {activeStage === 'discovery' && (
                <motion.div
                  key="stage-discovery"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16 }}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <FileSearch className="w-4 h-4 text-slate-800" />
                      <h4 className="text-sm font-semibold text-slate-900">
                        Discovery &amp; Contradiction Matrix
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onAskAssistant(
                          `Build a targeted discovery, e-discovery, and deposition contradiction checklist for "${selectedCase.title}" under ${selectedCase.jurisdiction} evidence rules.`,
                          selectedCase.summary
                        )
                      }
                      className="text-xs font-medium text-slate-900 underline cursor-pointer"
                    >
                      Generate AI Discovery Plan
                    </button>
                  </div>

                  <form onSubmit={handleAddDiscoveryItem} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      required
                      value={newDocTitle}
                      onChange={(e) => setNewDocTitle(e.target.value)}
                      placeholder="Exhibit / Witness / Email thread..."
                      className="sm:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                    <select
                      value={newDocType}
                      onChange={(e) =>
                        setNewDocType(e.target.value as DiscoveryEntry['classification'])
                      }
                      className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Hot Document">Hot Document</option>
                      <option value="Privilege Risk">Privilege Risk</option>
                      <option value="Opposing Contradiction">Opposing Contradiction</option>
                    </select>
                    <button
                      type="submit"
                      className="px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                    >
                      Log Exhibit
                    </button>
                    <input
                      type="text"
                      value={newDocNote}
                      onChange={(e) => setNewDocNote(e.target.value)}
                      placeholder="Key evidentiary significance or impeachment point..."
                      className="sm:col-span-4 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </form>

                  {currentDiscovery.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No exhibits logged in this Discovery session yet. Add key exhibits or witness
                      contradictions above.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                      {currentDiscovery.map((entry) => (
                        <div key={entry.id} className="p-3 flex items-start justify-between gap-3">
                          <div>
                            <div className="text-xs font-semibold text-slate-900">
                              {entry.title}
                            </div>
                            {entry.note && (
                              <div className="text-xs text-slate-600 mt-0.5">{entry.note}</div>
                            )}
                          </div>
                          <span className="text-[11px] font-medium text-slate-700 shrink-0">
                            {entry.classification}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </motion.div>
              )}

              {(activeStage === 'hearing_scheduled' || activeStage === 'appeal') && (
                <motion.div
                  key="stage-hearing"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16 }}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Gavel className="w-4 h-4 text-slate-800" />
                      <h4 className="text-sm font-semibold text-slate-900">
                        {activeStage === 'appeal'
                          ? 'Appellate Preservation & Writ Checklist'
                          : 'Hearing Readiness & Dispositive Gateways'}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={onJumpToHearings}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                    >
                      Open Hearing Podium
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {[
                      'Threshold Jurisdiction & Standing Briefed',
                      'Authorities Bundle & Statutory Crosswalk Verified',
                      'Interim Asset-Freeze / Stay Relief Preserved',
                      'Evidentiary Objections & Record Citations Indexed',
                    ].map((label) => {
                      const key = `${selectedCase.id}:${label}`;
                      const checked = Boolean(checkedMotions[key]);
                      return (
                        <label
                          key={label}
                          className={`flex items-center gap-2.5 p-3 rounded-lg border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setCheckedMotions((prev) => ({ ...prev, [key]: e.target.checked }))
                            }
                            className="rounded border-slate-300"
                          />
                          <span>{label}</span>
                        </label>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {/* Strategy Brief & AI Grounding Panel */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {selectedCase.summary}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="flex items-center gap-2 text-slate-700">
                      <span>Reasoning:</span>
                      <select
                        value={reasoningDepth}
                        onChange={(e) => setReasoningDepth(e.target.value as 'xhigh' | 'standard')}
                        className="px-2.5 py-1 border border-slate-300 rounded-md bg-white"
                      >
                        <option value="xhigh">Deep Litigation (XHIGH)</option>
                        <option value="standard">Standard Counsel (HIGH)</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useSearchGrounding}
                        onChange={(e) => setUseSearchGrounding(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Live Precedent Search Grounding</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => handleRunAiStrategy(selectedCase)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <BrainCircuit className="w-4 h-4" />
                    {analyzing ? 'Synthesizing Strategy...' : 'Generate Litigation Strategy'}
                  </button>
                </div>

                {analysisError && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                    {analysisError}
                  </div>
                )}

                {selectedCase.aiStrategyBrief ? (
                  <div className="pt-2 border-t border-slate-200">
                    <MarkdownRenderer
                      content={selectedCase.aiStrategyBrief}
                      sources={groundingSources[selectedCase.id] || []}
                    />
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">
                    Run &ldquo;Generate Litigation Strategy&rdquo; to produce a full statutory,
                    damages, and dispositive motion memorandum saved directly to this case.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
