import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  FileText,
  Globe2,
  Scissors,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { type GroundingSource, JURISDICTIONS } from '../types/legal';
import { MarkdownRenderer } from './MarkdownRenderer';

type ToolMode = 'pleading_draft' | 'contract_redline' | 'statute_crosswalk' | 'precedent_search';
type StrategicPosture = 'Aggressive Plaintiff / Claimant' | 'Protective Defense / Respondent' | 'Neutral Arbitral / Advisory';

const MODES: Array<{
  id: ToolMode;
  label: string;
  docDefault: string;
  placeholder: string;
  presets: Array<{ label: string; jurisdiction: string; doc: string; prompt: string }>;
}> = [
  {
    id: 'pleading_draft',
    label: 'Pleading & Writ Drafter',
    docDefault: 'Special Leave Petition (Art. 136) / Rule 12(b)(6) Motion to Dismiss',
    placeholder:
      'Specify parties, relief sought, key factual grounds, and court rules to apply...',
    presets: [
      {
        label: 'India Supreme Court SLP (Art. 136)',
        jurisdiction: 'India (Supreme Court / High Courts)',
        doc: 'Special Leave Petition under Article 136 of the Constitution of India',
        prompt:
          'Draft a formal Special Leave Petition challenging a High Court commercial division order denying interim Section 9 Arbitration Act protection on a $250M infrastructure dispute.',
      },
      {
        label: 'US Federal Rule 12(b)(6) Motion',
        jurisdiction: 'United States (Federal / SCOTUS)',
        doc: 'Motion to Dismiss Under Fed. R. Civ. P. 12(b)(6)',
        prompt:
          'Draft a Rule 12(b)(6) Motion to Dismiss an antitrust and securities fraud complaint in SDNY for failure to plead plausible antitrust injury and scienter under Twombly/Iqbal and PSLRA.',
      },
    ],
  },
  {
    id: 'contract_redline',
    label: 'Billion-Dollar Contract Redline',
    docDefault: 'Cross-Border M&A Stock Purchase Agreement / Indemnity & MAC Clause',
    placeholder:
      'Describe your negotiation posture and what liability caps or governing law traps to eliminate...',
    presets: [
      {
        label: 'Delaware M&A MAC & Indemnity Redline',
        jurisdiction: 'United States (Delaware Chancery / State)',
        doc: 'Material Adverse Effect (MAE/MAC) & Indemnification Cap Clause',
        prompt:
          'Redline a buyer-favorable Material Adverse Effect definition and fraud carve-out for a $3.2B cross-border acquisition under Delaware law (Akorn v. Fresenius standards).',
      },
      {
        label: 'SIAC Cross-Border Arbitration Clause',
        jurisdiction: 'Singapore (SIAC / SICC)',
        doc: 'Multi-Tier Escalation & SIAC Arbitration Agreement',
        prompt:
          'Draft and audit an enforceable SIAC arbitration clause with Singapore seat, emergency arbitrator preservation, and express exclusion of Section 9 Indian Arbitration Act ambiguity where intended.',
      },
    ],
  },
  {
    id: 'statute_crosswalk',
    label: 'Statute & Code Crosswalk',
    docDefault: 'India BNS/BNSS/BSA 2023 vs IPC/CrPC/IEA & US Federal Comparison',
    placeholder:
      'Enter the legal doctrine, offense, or regulatory issue to map across USA, India, UK, or Singapore...',
    presets: [
      {
        label: 'BNS / BNSS / BSA 2023 Electronic Evidence',
        jurisdiction: 'India (Supreme Court / High Courts)',
        doc: 'Bharatiya Sakshya Adhiniyam (BSA) 2023 Section 63 vs IEA 65B',
        prompt:
          'Provide a complete statutory crosswalk of electronic record admissibility under Section 63 of the Bharatiya Sakshya Adhiniyam 2023 compared against Section 65B of the Indian Evidence Act and US Fed. R. Evid. 901/902.',
      },
      {
        label: 'US vs India Insolvency Moratorium',
        jurisdiction: 'Cross-Border / International Arbitration',
        doc: 'US Chapter 11 Automatic Stay vs India IBC Section 14 Moratorium',
        prompt:
          'Compare automatic stay scope, cross-border asset recognition (Chapter 15 vs IBC), and secured creditor rights across US Bankruptcy Code and India Insolvency & Bankruptcy Code.',
      },
    ],
  },
  {
    id: 'precedent_search',
    label: 'Grounded Precedent Search',
    docDefault: 'Binding Supreme Court & Appellate Precedents',
    placeholder:
      'Enter the exact legal question or split of authority across Federal Circuits, SCOTUS, or Supreme Court of India...',
    presets: [
      {
        label: 'Group of Companies Doctrine (India)',
        jurisdiction: 'India (Supreme Court / High Courts)',
        doc: 'Cox & Kings Ltd. v. SAP India Non-Signatory Arbitration Precedent',
        prompt:
          'Synthesize current Supreme Court of India Constitution Bench precedent on binding non-signatories under the Group of Companies doctrine and compare against US GE Energy v. Outokumpu.',
      },
      {
        label: 'Delaware Fiduciary Oversight (Caremark)',
        jurisdiction: 'United States (Delaware Chancery / State)',
        doc: 'Delaware Caremark & Officer Oversight Liability Precedents',
        prompt:
          'Research controlling Delaware Supreme Court and Court of Chancery decisions on board and officer oversight duties for mission-critical regulatory risk.',
      },
    ],
  },
];

interface DraftingResearchLabProps {
  onAskAssistant?: (prompt: string) => void;
}

export function DraftingResearchLab({ onAskAssistant }: DraftingResearchLabProps) {
  const [mode, setMode] = useState<ToolMode>('pleading_draft');
  const [jurisdiction, setJurisdiction] = useState(JURISDICTIONS[0]);
  const [documentType, setDocumentType] = useState(MODES[0].docDefault);
  const [posture, setPosture] = useState<StrategicPosture>('Aggressive Plaintiff / Claimant');
  const [instructions, setInstructions] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState('');
  const [sources, setSources] = useState<GroundingSource[]>([]);
  const [refinePrompt, setRefinePrompt] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const activeMode = MODES.find((m) => m.id === mode) || MODES[0];

  function handleModeSelect(next: ToolMode) {
    setMode(next);
    const meta = MODES.find((m) => m.id === next);
    if (meta) setDocumentType(meta.docDefault);
  }

  function applyPreset(preset: {
    jurisdiction: string;
    doc: string;
    prompt: string;
  }) {
    setJurisdiction(preset.jurisdiction);
    setDocumentType(preset.doc);
    setInstructions(preset.prompt);
  }

  async function executeDraft(customInstructions: string, baseText: string) {
    setRunning(true);
    setError('');
    try {
      const resp = await fetch('/api/legal/draft-research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          jurisdiction,
          documentType,
          instructions: `Strategic Posture: ${posture}\n\n${customInstructions}`,
          sourceText: baseText,
        }),
      });
      const data = (await resp.json()) as {
        output?: string;
        sources?: GroundingSource[];
        error?: string;
      };
      if (!resp.ok || data.error) {
        throw new Error(data.error || 'Legal drafting request failed.');
      }
      setOutput(data.output || '');
      setSources(data.sources || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete request.');
    } finally {
      setRunning(false);
    }
  }

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    await executeDraft(instructions, sourceText);
  }

  async function handleRefine(e: React.FormEvent) {
    e.preventDefault();
    if (!refinePrompt.trim() || !output) return;
    const promptToRun = refinePrompt.trim();
    setRefinePrompt('');
    await executeDraft(
      `Refine and strengthen the existing legal document based on this directive: ${promptToRun}`,
      output
    );
  }

  function handleCopyOutput() {
    if (!output) return;
    void navigator.clipboard?.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function handleDownloadOutput() {
    if (!output) return;
    const blob = new Blob([output], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${mode}_lexsovereign.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Top Mode Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Dual-Pane Legal Vault · Iterative AI Redline · Grounded Statutes
          </div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 mt-1">
            Counsel Drafting &amp; Redline Workbench
          </h2>
        </div>

        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => handleModeSelect(m.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === m.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Dual-Pane Split Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Pane: Vault Templates & Counsel Input */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700">
              Quick-Load Templates ({activeMode.label})
            </div>
            <div className="grid grid-cols-1 gap-2">
              {activeMode.presets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="text-left p-3 rounded-lg border border-slate-200 bg-slate-50 hover:border-slate-900 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-900">{preset.label}</div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    {preset.jurisdiction}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleRun} className="space-y-3.5 pt-2 border-t border-slate-200">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Target Jurisdiction
              </label>
              <select
                value={jurisdiction}
                onChange={(e) => setJurisdiction(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {JURISDICTIONS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Strategic Posture
              </label>
              <select
                value={posture}
                onChange={(e) => setPosture(e.target.value as StrategicPosture)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="Aggressive Plaintiff / Claimant">
                  Aggressive Plaintiff / Claimant
                </option>
                <option value="Protective Defense / Respondent">
                  Protective Defense / Respondent
                </option>
                <option value="Neutral Arbitral / Advisory">
                  Neutral Arbitral / Advisory
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Instrument / Research Focus
              </label>
              <input
                type="text"
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Counsel Instructions
              </label>
              <textarea
                required
                rows={4}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder={activeMode.placeholder}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Source Clause or Record Excerpt (Optional)
              </label>
              <textarea
                rows={4}
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder="Paste contract clause, order, or statutory text..."
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={running}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {mode === 'pleading_draft' && <FileText className="w-3.5 h-3.5" />}
              {mode === 'contract_redline' && <Scissors className="w-3.5 h-3.5" />}
              {mode === 'statute_crosswalk' && <Globe2 className="w-3.5 h-3.5" />}
              {mode === 'precedent_search' && <BookOpen className="w-3.5 h-3.5" />}
              {running ? 'Drafting & Grounding...' : `Generate ${activeMode.label}`}
            </button>
          </form>
        </div>

        {/* Right Pane: Live Document Canvas & Iterative Refiner */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5 min-h-[540px] flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Live Legal Document Canvas
                </div>
                <div className="text-[11px] text-slate-500">
                  {jurisdiction} · {posture}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {output && (
                  <>
                    <button
                      type="button"
                      onClick={handleCopyOutput}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadOutput}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export .md
                    </button>
                  </>
                )}
                {onAskAssistant && (
                  <button
                    type="button"
                    onClick={() =>
                      onAskAssistant(
                        `Help me solve a complex drafting challenge for ${documentType} in ${jurisdiction}: ${instructions || 'Review enforceability and hidden traps.'}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    AI Assistant
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {error}
              </div>
            )}

            {output ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.16 }}
              >
                <MarkdownRenderer content={output} sources={sources} />
              </motion.div>
            ) : (
              <div className="py-20 text-center space-y-2 text-slate-500">
                <FileText className="w-8 h-8 mx-auto text-slate-300" />
                <div className="text-sm font-medium text-slate-700">
                  Document Canvas Ready
                </div>
                <p className="text-xs max-w-md mx-auto">
                  Select a quick template or enter custom counsel instructions on the left to
                  generate court-ready pleadings, redlined clauses, or grounded statutory analysis.
                </p>
              </div>
            )}
          </div>

          {output && (
            <form
              onSubmit={handleRefine}
              className="pt-4 border-t border-slate-200 space-y-2.5"
            >
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Tighten indemnity & damages cap',
                  'Add emergency interim relief prayer',
                  'Strengthen binding precedent citations',
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setRefinePrompt(chip)}
                    className="px-2.5 py-1 text-[11px] text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={refinePrompt}
                  onChange={(e) => setRefinePrompt(e.target.value)}
                  placeholder="Instruct AI to redline, tighten, or expand this draft..."
                  className="flex-1 px-3.5 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={running || !refinePrompt.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Refine Draft
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
