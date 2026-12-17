import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Activity,
  AlertTriangle,
  Cpu,
  GitBranch,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CASE_CATEGORY_LABELS,
  formatCurrencyUsd,
  type LegalCase,
  type LegalDigitalTwin,
} from '../types/legal';

interface LegalDigitalTwinViewProps {
  user: User;
  cases: LegalCase[];
  onAskAssistant: (prompt: string, caseContext?: string) => void;
}

interface TwinSimOutput {
  scenarioSummary: string;
  affectedArguments: string[];
  evidentiaryShifts: string[];
  revisedStrategyActions: string[];
  riskShiftAssessment: string;
  confidenceAndAssumptions: string;
}

export function LegalDigitalTwinView({
  user,
  cases,
  onAskAssistant,
}: LegalDigitalTwinViewProps) {
  const [selectedCaseId, setSelectedCaseId] = useState(cases[0]?.id || '');
  const [twin, setTwin] = useState<LegalDigitalTwin | null>(null);
  const [loadingTwin, setLoadingTwin] = useState(false);
  const [savingTwin, setSavingTwin] = useState(false);

  // Editable Twin Fields
  const [factsSummary, setFactsSummary] = useState('');
  const [legalIssuesText, setLegalIssuesText] = useState('');
  const [legislationText, setLegislationText] = useState('');
  const [risksText, setRisksText] = useState('');
  const [tasksText, setTasksText] = useState('');

  // "What-If" Counterfactual Simulation State
  const [whatIfPrompt, setWhatIfPrompt] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [simResult, setSimResult] = useState<TwinSimOutput | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const selectedCase = cases.find((c) => c.id === selectedCaseId) || cases[0] || null;

  useEffect(() => {
    if (!selectedCase) {
      setTwin(null);
      return;
    }
    let cancelled = false;
    async function fetchTwin() {
      if (!selectedCase) return;
      setLoadingTwin(true);
      setErrorMsg('');
      setSimResult(null);
      try {
        const snap = await getDoc(doc(db, 'digital_twins', selectedCase.id));
        if (cancelled) return;
        if (snap.exists()) {
          const data = snap.data() as LegalDigitalTwin;
          setTwin(data);
          setFactsSummary(data.factsSummary);
          setLegalIssuesText((data.legalIssues || []).join('\n'));
          setLegislationText((data.applicableLegislation || []).join('\n'));
          setRisksText((data.riskFactors || []).join('\n'));
          setTasksText((data.outstandingTasks || []).join('\n'));
        } else {
          setTwin(null);
          setFactsSummary(selectedCase.summary);
          setLegalIssuesText(
            `Jurisdiction & Forum Standing (${selectedCase.courtName})\nDamages Quantum (${formatCurrencyUsd(selectedCase.claimAmountUsd)})`
          );
          setLegislationText(
            selectedCase.jurisdiction.toLowerCase().includes('india')
              ? 'BNS / BNSS / BSA 2023\nCivil Procedure Code / Arbitration & Conciliation Act 1996'
              : 'FRCP Rule 12(b)(6) & Rule 65\nFederal Rules of Evidence 901/902'
          );
          setRisksText('Opposing jurisdictional objection\nElectronic evidence authentication challenge');
          setTasksText('Verify primary statutory citations\nAudit exhibit chain-of-custody hashes');
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `digital_twins/${selectedCase.id}`);
      } finally {
        if (!cancelled) setLoadingTwin(false);
      }
    }
    void fetchTwin();
    return () => {
      cancelled = true;
    };
  }, [selectedCase?.id]);

  function splitBoundedList(raw: string, maxItems = 15): string[] {
    return raw
      .split('\n')
      .map((s) => s.trim().slice(0, 280))
      .filter(Boolean)
      .slice(0, maxItems);
  }

  async function handleSaveTwin(scenarioMarkdown?: string) {
    if (!selectedCase) return;
    setSavingTwin(true);
    setErrorMsg('');
    const payload = {
      factsSummary: factsSummary.trim().slice(0, 5000) || selectedCase.summary.slice(0, 5000),
      legalIssues: splitBoundedList(legalIssuesText),
      applicableLegislation: splitBoundedList(legislationText),
      riskFactors: splitBoundedList(risksText),
      outstandingTasks: splitBoundedList(tasksText),
      latestScenarioAnalysis: (
        scenarioMarkdown ??
        twin?.latestScenarioAnalysis ??
        ''
      ).slice(0, 12000),
      updatedAt: serverTimestamp(),
    };

    try {
      if (twin) {
        await updateDoc(doc(db, 'digital_twins', selectedCase.id), payload);
      } else {
        await setDoc(doc(db, 'digital_twins', selectedCase.id), {
          caseId: selectedCase.id,
          ownerId: user.uid,
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      const updatedSnap = await getDoc(doc(db, 'digital_twins', selectedCase.id));
      if (updatedSnap.exists()) {
        setTwin(updatedSnap.data() as LegalDigitalTwin);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `digital_twins/${selectedCase.id}`);
    } finally {
      setSavingTwin(false);
    }
  }

  async function handleRunWhatIf(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCase || !whatIfPrompt.trim()) return;
    setSimulating(true);
    setErrorMsg('');
    try {
      const resp = await fetch('/api/twin/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseTitle: selectedCase.title,
          jurisdiction: selectedCase.jurisdiction,
          whatIfPrompt: whatIfPrompt.trim(),
          twinState: {
            factsSummary,
            legalIssues: splitBoundedList(legalIssuesText),
            applicableLegislation: splitBoundedList(legislationText),
            riskFactors: splitBoundedList(risksText),
            outstandingTasks: splitBoundedList(tasksText),
            claimExposureUsd: selectedCase.claimAmountUsd,
          },
        }),
      });
      const data = (await resp.json()) as TwinSimOutput & { error?: string };
      if (!resp.ok || data.error) throw new Error(data.error || 'Simulation failed.');
      setSimResult(data);

      const summaryRecord = `WHAT-IF SCENARIO: ${whatIfPrompt.trim()}\n\nOUTCOME: ${data.scenarioSummary}\n\nRISK SHIFT: ${data.riskShiftAssessment}\n\nASSUMPTIONS & LIMITATIONS: ${data.confidenceAndAssumptions}`;
      await handleSaveTwin(summaryRecord);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to simulate scenario.');
    } finally {
      setSimulating(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Live Living Case Model · Counterfactual &ldquo;What-If&rdquo; Simulation · 1:1 Synchronized State
          </div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-1">
            Legal Digital Twin Engine
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {cases.length > 0 && (
            <select
              value={selectedCase?.id || ''}
              onChange={(e) => setSelectedCaseId(e.target.value)}
              className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white max-w-xs"
            >
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.docketNumber})
                </option>
              ))}
            </select>
          )}
          {selectedCase && (
            <button
              type="button"
              disabled={savingTwin}
              onClick={() => void handleSaveTwin()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${savingTwin ? 'animate-spin' : ''}`} />
              {savingTwin ? 'Syncing Twin...' : twin ? 'Sync Digital Twin' : 'Initialize Digital Twin'}
            </button>
          )}
        </div>
      </div>

      {!selectedCase ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-12 text-center space-y-2">
          <Cpu className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Create a Case to Spawn Its Legal Digital Twin
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Every matter in My Cases builds a synchronized living Legal Digital Twin tracking facts, issues, statutes, risks, and counterfactual scenarios.
          </p>
        </div>
      ) : (
        <>
          {/* Case Twin Telemetry Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Matter Exposure</div>
              <div className="text-xl font-mono font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                {formatCurrencyUsd(selectedCase.claimAmountUsd)}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Forum &amp; Category</div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white mt-1 truncate">
                {CASE_CATEGORY_LABELS[selectedCase.caseCategory]}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {selectedCase.jurisdiction}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Tracked Issues &amp; Risks</div>
              <div className="text-xl font-mono font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                {splitBoundedList(legalIssuesText).length} / {splitBoundedList(risksText).length}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Twin Persistence</div>
              <div
                className={`text-xs font-semibold mt-1.5 ${
                  twin
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {loadingTwin ? 'Loading...' : twin ? 'Synchronized in Firestore' : 'Draft Staging (Click Sync)'}
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg p-3">
              {errorMsg}
            </div>
          )}

          {/* Twin Parameters + Counterfactual Simulator Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Living State Model */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Activity className="w-4 h-4" />
                Live Case Model Parameters
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Core Fact Matrix
                </label>
                <textarea
                  rows={4}
                  value={factsSummary}
                  onChange={(e) => setFactsSummary(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Legal Issues (1 per line)
                  </label>
                  <textarea
                    rows={4}
                    value={legalIssuesText}
                    onChange={(e) => setLegalIssuesText(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Applicable Legislation (1 per line)
                  </label>
                  <textarea
                    rows={4}
                    value={legislationText}
                    onChange={(e) => setLegislationText(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Risk Factors (1 per line)
                  </label>
                  <textarea
                    rows={3}
                    value={risksText}
                    onChange={(e) => setRisksText(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Next Action Tasks (1 per line)
                  </label>
                  <textarea
                    rows={3}
                    value={tasksText}
                    onChange={(e) => setTasksText(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
            </div>

            {/* Right: Counterfactual "What-If" Simulation Engine */}
            <div className="lg:col-span-6 space-y-5">
              <form
                onSubmit={handleRunWhatIf}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <GitBranch className="w-4 h-4" />
                    &ldquo;What-If&rdquo; Counterfactual Scenario Lab
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onAskAssistant(
                        `Help stress-test the Legal Digital Twin for "${selectedCase.title}" against adverse evidentiary rulings.`,
                        selectedCase.summary
                      )
                    }
                    className="text-xs font-medium underline text-slate-700 dark:text-amber-300 cursor-pointer"
                  >
                    Ask Counsel AI
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    'What if key electronic evidence is excluded under BSA Sec 63 / FRE 901?',
                    'What if the primary witness alters testimony during cross-examination?',
                    'What if opposing counsel obtains an ex parte stay in a parallel forum?',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setWhatIfPrompt(preset)}
                      className="text-left px-2.5 py-1.5 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-slate-400 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 inline mr-1" />
                      {preset}
                    </button>
                  ))}
                </div>

                <textarea
                  required
                  rows={3}
                  value={whatIfPrompt}
                  onChange={(e) => setWhatIfPrompt(e.target.value)}
                  placeholder="Enter a litigation scenario shift to simulate..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />

                <button
                  type="submit"
                  disabled={simulating}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {simulating ? 'Simulating Digital Twin Impact...' : 'Simulate What-If Scenario & Sync'}
                </button>
              </form>

              {simResult && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white text-sm">
                      Simulated Outcome Summary
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                      {simResult.scenarioSummary}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <div className="font-semibold text-slate-900 dark:text-white mb-1">
                        Affected Arguments
                      </div>
                      <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                        {simResult.affectedArguments.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <div className="font-semibold text-slate-900 dark:text-white mb-1">
                        Revised Strategy Actions
                      </div>
                      <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                        {simResult.revisedStrategyActions.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-300">
                      <ShieldAlert className="w-4 h-4" />
                      Confidence Limitations &amp; Key Assumptions
                    </div>
                    <p className="text-amber-800 dark:text-amber-200 leading-relaxed">
                      {simResult.confidenceAndAssumptions}
                    </p>
                  </div>
                </div>
              )}

              {!simResult && twin?.latestScenarioAnalysis && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 text-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    Last Saved Digital Twin Scenario
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-slate-700 dark:text-slate-300 leading-relaxed">
                    {twin.latestScenarioAnalysis}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
