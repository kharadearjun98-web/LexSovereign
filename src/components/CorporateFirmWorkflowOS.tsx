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
  Building2,
  CheckCircle2,
  CreditCard,
  Globe2,
  Link2,
  ShieldCheck,
  Sparkles,
  Workflow,
  XCircle,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  formatCurrencyUsd,
  GLOBAL_JURISDICTION_MODULES,
  JURISDICTIONS,
  type LegalCase,
  type LegalWorkflowRun,
  type WorkflowType,
} from '../types/legal';
import { MarkdownRenderer } from './MarkdownRenderer';

interface CorporateFirmWorkflowOSProps {
  user: User;
  cases: LegalCase[];
  verifiedLawyerCount: number;
  initialSubTab?: 'corporate_firm' | 'workflows' | 'jurisdictions' | 'pricing';
}

const PRICING_PLANS = [
  {
    name: 'Individual Client OS',
    price: '$0 / Free Intake',
    target: 'Individuals & Pro Se Clarity',
    highlights: [
      'Plain-language dispute structuring',
      'Bar-verified lawyer marketplace access',
      'Interactive Digital Twin summary',
    ],
  },
  {
    name: 'Pro Counsel (Lawyer OS)',
    price: '$149 / seat / mo',
    target: 'Independent Advocates & Litigators',
    highlights: [
      'Full 6-Stage Hybrid RAG Vault + Tabular Review',
      'Oral Argument Podium & BSA/FRE Objections',
      'Contract Superengine & Bar-Verified Badge',
    ],
  },
  {
    name: 'Law Firm OS Enterprise',
    price: '$299 / seat / mo',
    target: 'Multi-Partner Chambers & Firms',
    highlights: [
      'Ethical-wall matter workspaces & analytics',
      'Autonomous Workflows with Partner Approval Gates',
      'iManage / NetDocuments / SharePoint connector blueprint',
    ],
  },
  {
    name: 'Corporate Legal & Sovereign',
    price: 'Custom VPC / Zero-Retention',
    target: 'General Counsel & Multi-Nationals',
    highlights: [
      'Tier-3 Local Ollama / Isolated VPC inference routing',
      'AI Chief Corporate Legal Officer & M&A Diligence',
      'SOC 2 II / ISO 27001 / GDPR / DPDP compliance controls',
    ],
  },
];

export function CorporateFirmWorkflowOS({
  user,
  cases,
  verifiedLawyerCount,
  initialSubTab = 'corporate_firm',
}: CorporateFirmWorkflowOSProps) {
  const [subTab, setSubTab] = useState(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Corporate Legal Officer (CCLO) State
  const [focusArea, setFocusArea] = useState('M&A Due Diligence & Governance');
  const [companyJurisdictions, setCompanyJurisdictions] = useState('USA, India, EU, UK, Singapore');
  const [ccloQuery, setCcloQuery] = useState('');
  const [runningCclo, setRunningCclo] = useState(false);
  const [ccloReport, setCcloReport] = useState('');

  // Autonomous Workflow Engine State
  const [workflows, setWorkflows] = useState<LegalWorkflowRun[]>([]);
  const [wfTitle, setWfTitle] = useState('');
  const [wfType, setWfType] = useState<WorkflowType>('multi_agent_research');
  const [wfJurisdiction, setWfJurisdiction] = useState(JURISDICTIONS[0]);
  const [wfInput, setWfInput] = useState('');
  const [runningWf, setRunningWf] = useState(false);
  const [approvalNotes, setApprovalNotes] = useState<Record<string, string>>({});

  // Global Jurisdiction Translator & Comparison State
  const [sourceJur, setSourceJur] = useState('India (BNS / BNSS / BSA 2023)');
  const [targetJur, setTargetJur] = useState('United States (Federal / Delaware)');
  const [jurConcept, setJurConcept] = useState('');
  const [runningJur, setRunningJur] = useState(false);
  const [jurResult, setJurResult] = useState('');

  const [errorMsg, setErrorMsg] = useState('');

  async function loadWorkflows() {
    try {
      const snap = await getDocs(
        query(
          collection(db, 'workflows'),
          where('ownerId', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(25)
        )
      );
      setWorkflows(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LegalWorkflowRun, 'id'>),
        }))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'workflows');
    }
  }

  useEffect(() => {
    void loadWorkflows();
  }, [user.uid]);

  async function handleRunCclo(e: React.FormEvent) {
    e.preventDefault();
    if (!ccloQuery.trim()) return;
    setRunningCclo(true);
    setErrorMsg('');
    try {
      const resp = await fetch('/api/corporate/cclo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          focusArea,
          companyJurisdictions,
          queryText: ccloQuery.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || 'CCLO query failed.');
      setCcloReport(data.brief || '');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'CCLO briefing failed.');
    } finally {
      setRunningCclo(false);
    }
  }

  async function handleLaunchWorkflow(e: React.FormEvent) {
    e.preventDefault();
    if (!wfTitle.trim() || wfInput.trim().length < 15) {
      setErrorMsg('Provide a workflow title and at least 15 characters of matter instructions.');
      return;
    }
    setRunningWf(true);
    setErrorMsg('');
    try {
      const resp = await fetch('/api/agents/collaborate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          disputeText: wfInput.trim(),
          jurisdiction: wfJurisdiction,
          selectedAgents: [
            'Legal Research Agent',
            'Evidence Investigation Agent',
            'Compliance Monitoring Agent',
            'Litigation Strategy Agent',
            'Legal Citation Verification Agent',
          ],
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || 'Workflow run failed.');

      const summary = String(data.structuredReportMarkdown || 'Workflow completed').slice(0, 11800);
      await addDoc(collection(db, 'workflows'), {
        ownerId: user.uid,
        title: wfTitle.trim().slice(0, 200),
        workflowType: wfType,
        jurisdiction: wfJurisdiction.slice(0, 80),
        status: 'awaiting_lawyer_approval',
        agentSummary: summary,
        humanApprovalNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setWfTitle('');
      setWfInput('');
      await loadWorkflows();
    } catch (err) {
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.CREATE, 'workflows');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Workflow launch failed.');
      }
    } finally {
      setRunningWf(false);
    }
  }

  async function handleWorkflowDecision(
    wf: LegalWorkflowRun,
    decision: 'approved' | 'rejected'
  ) {
    try {
      await updateDoc(doc(db, 'workflows', wf.id), {
        status: decision,
        humanApprovalNote: (
          approvalNotes[wf.id] ||
          `Reviewed by counsel (${user.email || user.uid}) on ${new Date().toISOString().slice(0, 10)}`
        ).slice(0, 1000),
        updatedAt: serverTimestamp(),
      });
      await loadWorkflows();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workflows/${wf.id}`);
    }
  }

  async function handleRunJurisdiction(e: React.FormEvent) {
    e.preventDefault();
    if (!jurConcept.trim()) return;
    setRunningJur(true);
    setErrorMsg('');
    try {
      const resp = await fetch('/api/jurisdictions/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceJurisdiction: sourceJur,
          targetJurisdiction: targetJur,
          legalConcept: jurConcept.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || 'Jurisdiction comparison failed.');
      setJurResult(data.comparison || '');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Jurisdiction analysis error.');
    } finally {
      setRunningJur(false);
    }
  }

  const totalPortfolioExposure = cases.reduce((s, c) => s + (c.claimAmountUsd || 0), 0);

  return (
    <div className="space-y-6">
      {/* Navigation Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'corporate_firm' as const, label: 'Law Firm & Corporate CCLO OS', icon: Building2 },
            { id: 'workflows' as const, label: 'Autonomous Workflow Autopilot', icon: Workflow },
            { id: 'jurisdictions' as const, label: 'Global Jurisdictions (10+)', icon: Globe2 },
            { id: 'pricing' as const, label: 'SaaS Architecture & Connectors', icon: CreditCard },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                  subTab === t.id
                    ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-400'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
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

      {/* SUBTAB 1: LAW FIRM & CORPORATE LEGAL OS */}
      {subTab === 'corporate_firm' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Active Portfolio Matters</div>
              <div className="text-2xl font-mono font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                {cases.length}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Aggregate Dispute Value</div>
              <div className="text-2xl font-mono font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                {formatCurrencyUsd(totalPortfolioExposure)}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Verified Panel Counsel</div>
              <div className="text-2xl font-mono font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                {verifiedLawyerCount}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Workflows Awaiting Sign-Off</div>
              <div className="text-2xl font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums mt-1">
                {workflows.filter((w) => w.status === 'awaiting_lawyer_approval').length}
              </div>
            </div>
          </div>

          <form
            onSubmit={handleRunCclo}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div>
              <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                AI Chief Corporate Legal Officer (CCLO) &amp; Board Governance Console
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Analyze M&amp;A diligence, board fiduciary duties, subsidiary compliance, and legal spend controls across jurisdictions.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <select
                value={focusArea}
                onChange={(e) => setFocusArea(e.target.value)}
                className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              >
                <option>M&amp;A Due Diligence &amp; Governance</option>
                <option>Board &amp; Shareholder Fiduciary Obligations</option>
                <option>Cross-Border Regulatory &amp; Privacy (GDPR / DPDP / AI Act)</option>
                <option>Outside Counsel Spend &amp; Litigation Reserve Policy</option>
              </select>
              <input
                type="text"
                value={companyJurisdictions}
                onChange={(e) => setCompanyJurisdictions(e.target.value)}
                placeholder="Operating jurisdictions..."
                className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
            </div>

            <textarea
              required
              rows={3}
              value={ccloQuery}
              onChange={(e) => setCcloQuery(e.target.value)}
              placeholder="Ask the AI CCLO about regulatory exposure, board resolution compliance, or cross-border M&A risks..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={runningCclo}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {runningCclo ? 'Generating Board Briefing...' : 'Generate Corporate Legal Briefing'}
              </button>
            </div>
          </form>

          {ccloReport && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <MarkdownRenderer content={ccloReport} />
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: AUTONOMOUS LEGAL WORKFLOW ENGINE */}
      {subTab === 'workflows' && (
        <div className="space-y-6">
          <form
            onSubmit={handleLaunchWorkflow}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div>
              <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Autonomous Legal Workflow Engine (Human-Approval Gated)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Multi-agent execution runs automatically to prepare deliverables, pausing at mandatory human lawyer verification before external reliance.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={wfTitle}
                onChange={(e) => setWfTitle(e.target.value)}
                placeholder="Workflow Title (e.g., Series B Target Diligence)"
                className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
              <select
                value={wfType}
                onChange={(e) => setWfType(e.target.value as WorkflowType)}
                className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              >
                <option value="case_intake_triage">Case Intake &amp; Triage</option>
                <option value="multi_agent_research">Multi-Agent Deep Research</option>
                <option value="discovery_audit">Discovery &amp; Evidence Audit</option>
                <option value="contract_diligence">Contract Portfolio Diligence</option>
                <option value="hearing_pack">Hearing &amp; Bench Pack</option>
              </select>
              <select
                value={wfJurisdiction}
                onChange={(e) => setWfJurisdiction(e.target.value)}
                className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              >
                {JURISDICTIONS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              required
              rows={3}
              value={wfInput}
              onChange={(e) => setWfInput(e.target.value)}
              placeholder="Describe the workflow objective, documents, or legal triage target..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={runningWf}
                className="px-5 py-2 text-xs font-medium bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {runningWf ? 'Executing Agent Pipeline...' : 'Run & Queue for Lawyer Approval'}
              </button>
            </div>
          </form>

          <div className="space-y-4">
            {workflows.map((wf) => (
              <div
                key={wf.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                      {wf.title}
                    </h4>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {wf.workflowType.replace(/_/g, ' ')} · {wf.jurisdiction}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold capitalize ${
                      wf.status === 'approved'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : wf.status === 'rejected'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {wf.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <MarkdownRenderer content={wf.agentSummary} />

                {wf.humanApprovalNote && (
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                    <span className="font-semibold">Human Counsel Gate Note:</span>{' '}
                    {wf.humanApprovalNote}
                  </div>
                )}

                {wf.status === 'awaiting_lawyer_approval' && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <input
                      type="text"
                      value={approvalNotes[wf.id] || ''}
                      onChange={(e) =>
                        setApprovalNotes((prev) => ({ ...prev, [wf.id]: e.target.value }))
                      }
                      placeholder="Add lawyer verification / cite-check note..."
                      className="flex-1 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => void handleWorkflowDecision(wf, 'approved')}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-lg cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve Deliverable
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleWorkflowDecision(wf, 'rejected')}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-medium bg-red-700 text-white rounded-lg cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject / Revise
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBTAB 3: GLOBAL JURISDICTIONS */}
      {subTab === 'jurisdictions' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {GLOBAL_JURISDICTION_MODULES.map((m) => (
              <div
                key={m.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 text-xs"
              >
                <div className="font-semibold text-sm text-slate-900 dark:text-white">
                  {m.country}
                </div>
                <div className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {m.statutes}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  <strong>Forums:</strong> {m.courts}
                </div>
                <div className="text-[11px] text-amber-700 dark:text-amber-300 pt-1 border-t border-slate-100 dark:border-slate-800">
                  {m.plannedConnectors}
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleRunJurisdiction}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Cross-Border Legal System Comparator &amp; Procedure Translator
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                value={sourceJur}
                onChange={(e) => setSourceJur(e.target.value)}
                className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={targetJur}
                onChange={(e) => setTargetJur(e.target.value)}
                className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
            </div>
            <textarea
              required
              rows={3}
              value={jurConcept}
              onChange={(e) => setJurConcept(e.target.value)}
              placeholder="Compare an injunctive standard, non-compete enforceability, electronic evidence certification, or arbitral award recognition..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={runningJur}
                className="px-5 py-2 text-xs font-medium bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {runningJur ? 'Comparing Statutes...' : 'Compare Global Jurisdictions'}
              </button>
            </div>
          </form>

          {jurResult && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <MarkdownRenderer content={jurResult} />
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 4: TRANSPARENT SAAS PRICING & CONFIGURABLE CONNECTORS */}
      {subTab === 'pricing' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {PRICING_PLANS.map((plan) => (
              <div
                key={plan.name}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400">{plan.target}</div>
                  <div className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                    {plan.name}
                  </div>
                  <div className="text-lg font-mono font-semibold text-amber-700 dark:text-amber-400">
                    {plan.price}
                  </div>
                  <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-300 pt-2">
                    {plan.highlights.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                </div>
                <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Transparent Pricing (No Contact-Sales Lock)
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Link2 className="w-4 h-4" />
              Enterprise DMS &amp; Court Ecosystem Connectors (Configurable External Integrations)
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Official court dockets and firm DMS folders require explicit tenant authorization &amp; OAuth credentials. These integration slots are surfaced transparently without fabricating third-party connections:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {[
                { name: 'Document Management (iManage / NetDocuments / SharePoint / Drive)', status: 'OAuth / Live Folder Sync Ready' },
                { name: 'Office Productivity (MS Word Redline & Outlook Attachment Scan)', status: 'Client Add-In API Surface' },
                { name: 'Court & Corporate Registries (PACER / e-Courts India / MCA21 / EUR-Lex)', status: 'Configurable External Connector' },
              ].map((conn) => (
                <div
                  key={conn.name}
                  className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                >
                  <div className="font-semibold text-slate-900 dark:text-white">{conn.name}</div>
                  <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-1">
                    {conn.status}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
