import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { motion } from 'motion/react';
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
} from 'firebase/firestore';
import {
  Clock,
  Gavel,
  MessageSquare,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  type CourtHearing,
  FIELD_LIMITS,
  formatCurrencyUsd,
  type GroundingSource,
  HEARING_TYPE_LABELS,
  type HearingStatus,
  type HearingType,
  type LegalCase,
} from '../types/legal';
import { MarkdownRenderer } from './MarkdownRenderer';

interface CourtHearingsWorkspaceProps {
  user: User;
  cases: LegalCase[];
  onAskAssistant: (prompt: string, caseContext?: string) => void;
}

type HearingStage = 'docket' | 'podium' | 'consultation';

const COURTROOM_SCENES = [
  {
    id: 'appellate_bench',
    label: 'Appellate Bench Sitting',
    subtitle: 'Full Judicial Panel · Oral Submission & Bench Interrogation',
    src: '/assets/aistudio/Screenshot_2026-12-17_083327_5e1b8ad9.png',
  },
  {
    id: 'trial_gallery',
    label: 'Trial Bar & Gallery',
    subtitle: 'Evidentiary Hearing · Witness Cross-Examination & Objections',
    src: '/assets/aistudio/Screenshot_2026-12-17_083308_dfb02be9.png',
  },
] as const;

const WHY_HEARING_AI_SCENARIOS = [
  {
    id: 'bench_questions',
    label: '01. Cold-Bench Judicial Questions',
    challenge:
      'Judges frequently interrupt opening remarks within 90 seconds on threshold jurisdiction, standing, or statutory exceptions that were buried on page 42 of an opposing brief.',
    traditionalGap:
      'Manual binder flipping under strict courtroom clocks risks losing credibility or failing to preserve an appellate record.',
    aiSolution:
      'LexSovereign pre-simulates hard judicial interrogation from the exact forum and delivers crisp, 30-second oral answers anchored to controlling precedent.',
    samplePrompt:
      'Simulate 3 rapid-fire judicial questions from a Federal Circuit or Supreme Court of India bench challenging jurisdiction and interim relief, with 30-second winning oral responses.',
  },
  {
    id: 'record_recall',
    label: '02. Multi-Thousand-Page Record Recall',
    challenge:
      'Billion-dollar hearings involve tens of thousands of pages of depositions, board minutes, and financial exhibits where opposing counsel selectively quotes out of context.',
    traditionalGap:
      'Human teams cannot cross-index every contradicting statement live at the podium in real time.',
    aiSolution:
      'Structured contradiction matrices and instant hearing consultation queries surface exact rebuttal points and evidentiary grounds in seconds.',
    samplePrompt:
      'How do we structure a live courtroom contradiction rebuttal when opposing counsel cites a selective board-minute excerpt during an evidentiary hearing?',
  },
  {
    id: 'objections_procedure',
    label: '03. Split-Second Evidentiary Objections',
    challenge:
      'Failing to raise the exact evidentiary objection (such as electronic record certification under BSA 2023 Section 63 or hearsay exceptions under FRE 803) waives the point on appeal.',
    traditionalGap:
      'Junior associates scramble through statute books while the witness answer is already on the transcript.',
    aiSolution:
      'Live hearing AI supplies immediate statutory grounds across USA Federal/State rules and India BNS/BNSS/BSA 2023 so counsel preserves every objection cleanly.',
    samplePrompt:
      'Give me an instant courtroom objection checklist comparing US Federal Rules of Evidence 901/902 against India Bharatiya Sakshya Adhiniyam 2023 Section 63 for uncertified electronic records.',
  },
  {
    id: 'equal_justice',
    label: '04. Equal Preparation Parity for All',
    challenge:
      'Large corporate opponents deploy 30-lawyer war rooms to overwhelm smaller litigants or cross-border respondents with voluminous motions.',
    traditionalGap:
      'Resource asymmetry often determines courtroom outcomes before the merits are ever weighed fairly.',
    aiSolution:
      'Because law is blind and equal for all, Legal AI levels the courtroom—giving verified advocates and clients institutional-grade bench prep and procedural precision.',
    samplePrompt:
      'Outline an efficient, high-impact oral argument and dispositive motion strategy for a smaller litigant facing a multi-firm defense team in a high-value commercial court.',
  },
];

export function CourtHearingsWorkspace({
  user,
  cases,
  onAskAssistant,
}: CourtHearingsWorkspaceProps) {
  const [selectedCaseId, setSelectedCaseId] = useState<string>(cases[0]?.id || '');
  const [hearings, setHearings] = useState<CourtHearing[]>([]);
  const [loadingHearings, setLoadingHearings] = useState(false);
  const [selectedHearingId, setSelectedHearingId] = useState<string>('');
  const [activeStage, setActiveStage] = useState<HearingStage>('docket');
  const [courtroomSceneIdx, setCourtroomSceneIdx] = useState(0);
  const [whyAiIdx, setWhyAiIdx] = useState(0);
  const [showAddForm, setShowAddForm] = useState(false);

  // Add Hearing Form
  const [hearingType, setHearingType] = useState<HearingType>('oral_argument');
  const [courtroom, setCourtroom] = useState('');
  const [judgeName, setJudgeName] = useState('');
  const [scheduledDate, setScheduledDate] = useState('2026-12-18');
  const [consultationNotes, setConsultationNotes] = useState('');
  const [savingHearing, setSavingHearing] = useState(false);

  // Stage 2: Oral Argument Rehearsal Timer
  const [timerPresetSec, setTimerPresetSec] = useState(120);
  const [secondsLeft, setSecondsLeft] = useState(120);
  const [timerRunning, setTimerRunning] = useState(false);
  const [openQuestionIdx, setOpenQuestionIdx] = useState<number | null>(0);
  const [practiceNotes, setPracticeNotes] = useState<Record<number, string>>({});

  // Bench Prep & Live Hearing Consultation Q&A
  const [generatingPrep, setGeneratingPrep] = useState(false);
  const [liveQuestion, setLiveQuestion] = useState('');
  const [askingLive, setAskingLive] = useState(false);
  const [liveAnswer, setLiveAnswer] = useState<{
    text: string;
    sources: GroundingSource[];
  } | null>(null);
  const [prepSources, setPrepSources] = useState<Record<string, GroundingSource[]>>({});
  const [errorMsg, setErrorMsg] = useState('');

  const selectedCase = cases.find((c) => c.id === selectedCaseId) || cases[0] || null;
  const activeHearing = hearings.find((h) => h.id === selectedHearingId) || hearings[0] || null;

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const formattedClock = useMemo(() => {
    const mins = Math.floor(secondsLeft / 60);
    const secs = secondsLeft % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, [secondsLeft]);

  const benchDrillQuestions = useMemo(() => {
    if (!selectedCase || !activeHearing) return [];
    return [
      {
        q: `Threshold Jurisdiction: Why does ${selectedCase.courtName} retain subject-matter and personal jurisdiction over ${selectedCase.opposingParty}?`,
        cue: 'Anchor directly to statutory nexus, contractual forum selection, and absence of forum non conveniens hardship.',
      },
      {
        q: `Damages & Interim Relief: Why is ${formatCurrencyUsd(selectedCase.claimAmountUsd)} not speculative, and why wouldn't money damages at final judgment suffice?`,
        cue: 'Cite asset dissipation risk, irreparable harm to enterprise equity, and concrete valuation methodology.',
      },
      {
        q: `Controlling Authority: How do you distinguish opposing counsel's reliance on adverse ${selectedCase.jurisdiction} precedent?`,
        cue: 'Distinguish procedural posture, statutory amendment (e.g., BNS/BNSS/BSA 2023 or amended FRCP), and factual bad faith.',
      },
    ];
  }, [selectedCase, activeHearing]);

  async function loadHearings(caseId: string) {
    if (!caseId) {
      setHearings([]);
      return;
    }
    setLoadingHearings(true);
    try {
      const q = query(
        collection(db, 'cases', caseId, 'hearings'),
        orderBy('createdAt', 'desc'),
        limit(50)
      );
      const snap = await getDocs(q);
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CourtHearing, 'id'>),
      }));
      setHearings(rows);
      if (rows.length > 0) {
        setSelectedHearingId((prev) =>
          rows.some((r) => r.id === prev) ? prev : rows[0].id
        );
      } else {
        setSelectedHearingId('');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `cases/${caseId}/hearings`);
    } finally {
      setLoadingHearings(false);
    }
  }

  useEffect(() => {
    if (selectedCase?.id) {
      void loadHearings(selectedCase.id);
    }
  }, [selectedCase?.id]);

  async function handleCreateHearing(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCase) return;
    setSavingHearing(true);
    setErrorMsg('');

    try {
      const ref = await addDoc(collection(db, 'cases', selectedCase.id, 'hearings'), {
        caseId: selectedCase.id,
        ownerId: user.uid,
        hearingType,
        courtroom: courtroom.trim().slice(0, 140),
        judgeName: judgeName.trim().slice(0, 120),
        scheduledDate: scheduledDate.trim().slice(0, 40),
        status: 'scheduled',
        consultationNotes: consultationNotes
          .trim()
          .slice(0, FIELD_LIMITS.consultationNotesMax),
        aiBenchPrep: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setShowAddForm(false);
      setCourtroom('');
      setJudgeName('');
      setConsultationNotes('');
      setSelectedHearingId(ref.id);
      setActiveStage('podium');
      await loadHearings(selectedCase.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `cases/${selectedCase.id}/hearings`);
    } finally {
      setSavingHearing(false);
    }
  }

  async function handleGenerateBenchPrep(hearing: CourtHearing) {
    if (!selectedCase) return;
    setGeneratingPrep(true);
    setErrorMsg('');
    try {
      const resp = await fetch('/api/legal/hearing-prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseTitle: selectedCase.title,
          jurisdiction: selectedCase.jurisdiction,
          courtName: selectedCase.courtName,
          claimAmountUsd: selectedCase.claimAmountUsd,
          caseSummary: selectedCase.summary,
          hearingType: HEARING_TYPE_LABELS[hearing.hearingType],
          courtroom: hearing.courtroom,
          judgeName: hearing.judgeName,
          scheduledDate: hearing.scheduledDate,
          consultationNotes: hearing.consultationNotes,
        }),
      });
      const data = (await resp.json()) as {
        brief?: string;
        sources?: GroundingSource[];
        error?: string;
      };
      if (!resp.ok || data.error) {
        throw new Error(data.error || 'Failed to generate bench memorandum.');
      }

      await updateDoc(doc(db, 'cases', selectedCase.id, 'hearings', hearing.id), {
        aiBenchPrep: (data.brief || '').slice(0, FIELD_LIMITS.aiBriefMax),
        status: 'prep_in_progress',
        updatedAt: serverTimestamp(),
      });

      if (data.sources) {
        setPrepSources((prev) => ({ ...prev, [hearing.id]: data.sources || [] }));
      }
      await loadHearings(selectedCase.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate hearing prep.');
    } finally {
      setGeneratingPrep(false);
    }
  }

  async function handleAskConsultationQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCase || !activeHearing || !liveQuestion.trim()) return;
    setAskingLive(true);
    setErrorMsg('');
    try {
      const resp = await fetch('/api/legal/hearing-prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseTitle: selectedCase.title,
          jurisdiction: selectedCase.jurisdiction,
          courtName: selectedCase.courtName,
          claimAmountUsd: selectedCase.claimAmountUsd,
          caseSummary: selectedCase.summary,
          hearingType: HEARING_TYPE_LABELS[activeHearing.hearingType],
          courtroom: activeHearing.courtroom,
          judgeName: activeHearing.judgeName,
          scheduledDate: activeHearing.scheduledDate,
          consultationNotes: activeHearing.consultationNotes,
          question: liveQuestion.trim(),
        }),
      });
      const data = (await resp.json()) as {
        brief?: string;
        sources?: GroundingSource[];
        error?: string;
      };
      if (!resp.ok || data.error) {
        throw new Error(data.error || 'Consultation query failed.');
      }
      setLiveAnswer({
        text: data.brief || '',
        sources: data.sources || [],
      });
      setLiveQuestion('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Consultation query failed.');
    } finally {
      setAskingLive(false);
    }
  }

  async function handleHearingStatusChange(hearing: CourtHearing, nextStatus: HearingStatus) {
    if (!selectedCase) return;
    try {
      await updateDoc(doc(db, 'cases', selectedCase.id, 'hearings', hearing.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await loadHearings(selectedCase.id);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `cases/${selectedCase.id}/hearings/${hearing.id}`
      );
    }
  }

  const activeScene = COURTROOM_SCENES[courtroomSceneIdx];

  return (
    <div className="space-y-6">
      {/* Interactive Courtroom Visual Stage featuring both Courtroom Paintings */}
      <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 text-white">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 relative min-h-[220px] sm:min-h-[260px] overflow-hidden">
            <img
              src={activeScene.src}
              alt={activeScene.label}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />
            <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-amber-300 font-semibold">
                  Courtroom Intelligence Environment
                </div>
                <div className="font-display text-xl font-semibold text-white">
                  {activeScene.label}
                </div>
                <div className="text-xs text-slate-300">{activeScene.subtitle}</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 p-5 bg-slate-950 flex flex-col justify-between gap-4 border-t lg:border-t-0 lg:border-l border-slate-800">
            <div className="text-xs font-medium text-slate-300">
              Switch Courtroom Visual View
            </div>
            <div className="grid grid-cols-2 gap-3">
              {COURTROOM_SCENES.map((scene, idx) => {
                const selected = idx === courtroomSceneIdx;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => setCourtroomSceneIdx(idx)}
                    className={`group text-left rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                      selected
                        ? 'border-amber-400 ring-1 ring-amber-400 bg-slate-900'
                        : 'border-slate-800 bg-slate-900/60 hover:border-slate-600'
                    }`}
                  >
                    <div className="h-24 w-full overflow-hidden">
                      <img
                        src={scene.src}
                        alt={scene.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="px-2.5 py-2">
                      <div className="text-xs font-semibold text-white truncate">
                        {scene.label}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">
                        {idx === 0 ? 'Bench & Counsel Table' : 'Trial Bar & Gallery'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="text-[11px] text-slate-400 leading-relaxed">
              Paired with timed oral argument rehearsals, bench interrogation drills, and live BSA 2023 / FRE evidentiary objection support.
            </div>
          </div>
        </div>
      </div>

      {/* Courtroom Bench Header & 3-Stage Mode Switcher */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              3-Stage Courtroom Console · Docket · Oral Argument Podium · Live Bench Consultation
            </div>
            <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-1">
              Court Hearings &amp; Oral Argument Simulator
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {cases.length > 0 && (
              <select
                value={selectedCase?.id || ''}
                onChange={(e) => setSelectedCaseId(e.target.value)}
                className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white max-w-xs"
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
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                {showAddForm ? 'Close Form' : 'Schedule Hearing'}
              </button>
            )}
          </div>
        </div>

        {/* Distinct Stage-Adaptive Switcher */}
        {selectedCase && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200">
            {[
              {
                id: 'docket' as HearingStage,
                title: '01. Docket & Bench Memo',
                desc: 'Forum schedule & full judicial memo',
              },
              {
                id: 'podium' as HearingStage,
                title: '02. Oral Argument Podium',
                desc: 'Timed speech rehearsal & judge interrogation drill',
              },
              {
                id: 'consultation' as HearingStage,
                title: '03. Live Hearing Consultation',
                desc: 'Interactive courtroom Q&A & immediate rebuttals',
              },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setActiveStage(st.id)}
                className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                  activeStage === st.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-slate-400'
                }`}
              >
                <div className="text-xs font-semibold">{st.title}</div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    activeStage === st.id ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {st.desc}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {!selectedCase ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center space-y-2">
          <Gavel className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-base font-semibold text-slate-900">
            Create a Case First to Schedule Hearings
          </h3>
          <p className="text-sm text-slate-600">
            Court hearings and bench consultations are anchored to a parent case in Complex Cases.
          </p>
        </div>
      ) : (
        <>
          {showAddForm && (
            <form
              onSubmit={handleCreateHearing}
              className="bg-white border border-slate-200 rounded-xl p-6 grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Hearing Type
                </label>
                <select
                  value={hearingType}
                  onChange={(e) => setHearingType(e.target.value as HearingType)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {Object.entries(HEARING_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Hearing Date
                </label>
                <input
                  type="date"
                  required
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Courtroom / Bench Hall
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={140}
                  value={courtroom}
                  onChange={(e) => setCourtroom(e.target.value)}
                  placeholder="e.g., Courtroom 4, Supreme Court of India / SDNY Ctrm 14B"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Presiding Judge / Bench
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={judgeName}
                  onChange={(e) => setJudgeName(e.target.value)}
                  placeholder="e.g., Hon. Justice / Chief Judge..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Client &amp; Counsel Hearing Consultation Notes
                </label>
                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.consultationNotesMax}
                  value={consultationNotes}
                  onChange={(e) => setConsultationNotes(e.target.value)}
                  placeholder="Key points to press during oral argument, witness vulnerabilities, or interim relief targets..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingHearing}
                  className="px-5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  {savingHearing ? 'Scheduling...' : 'Add Hearing to Docket'}
                </button>
              </div>
            </form>
          )}

          {/* Horizontal Hearing Timeline Selector */}
          {loadingHearings ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
              Loading hearings for {selectedCase.title}...
            </div>
          ) : hearings.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center text-sm text-slate-600">
              No court hearings scheduled yet for{' '}
              <span className="font-semibold text-slate-900">{selectedCase.title}</span>. Click
              &ldquo;Schedule Hearing&rdquo; above to launch the Oral Argument Podium.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex gap-3 overflow-x-auto pb-1">
                {hearings.map((h) => {
                  const active = activeHearing?.id === h.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        setSelectedHearingId(h.id);
                        setLiveAnswer(null);
                      }}
                      className={`min-w-[260px] text-left p-4 rounded-xl border transition-colors shrink-0 cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-900 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <div className="text-xs font-mono tabular-nums opacity-75">
                        {h.scheduledDate} · {h.status.replace('_', ' ')}
                      </div>
                      <div className="text-sm font-semibold mt-1">
                        {HEARING_TYPE_LABELS[h.hearingType]}
                      </div>
                      <div className="text-xs opacity-75 mt-1 truncate">
                        {h.judgeName} · {h.courtroom}
                      </div>
                    </button>
                  );
                })}
              </div>

              {activeHearing && activeStage === 'docket' && (
                <motion.div
                  key="hearing-docket"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16 }}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
                    <div>
                      <div className="text-xs font-mono text-slate-500 tabular-nums">
                        {activeHearing.scheduledDate} · {activeHearing.courtroom}
                      </div>
                      <h3 className="font-display text-xl font-semibold text-slate-900 mt-1">
                        {HEARING_TYPE_LABELS[activeHearing.hearingType]}
                      </h3>
                      <div className="text-xs text-slate-600 mt-1">
                        Presiding: {activeHearing.judgeName} · Exposure{' '}
                        {formatCurrencyUsd(selectedCase.claimAmountUsd)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={activeHearing.status}
                        disabled={activeHearing.status === 'completed'}
                        onChange={(e) =>
                          handleHearingStatusChange(
                            activeHearing,
                            e.target.value as HearingStatus
                          )
                        }
                        className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="scheduled">Scheduled</option>
                        <option value="prep_in_progress">Prep in Progress</option>
                        <option value="adjourned">Adjourned</option>
                        <option value="completed">Completed (Locked)</option>
                      </select>
                      <button
                        type="button"
                        disabled={generatingPrep}
                        onClick={() => handleGenerateBenchPrep(activeHearing)}
                        className="px-4 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {generatingPrep ? 'Preparing Memo...' : 'Generate Bench Memo'}
                      </button>
                    </div>
                  </div>

                  {activeHearing.consultationNotes && (
                    <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                      <span className="font-semibold text-slate-900">Counsel Notes: </span>
                      {activeHearing.consultationNotes}
                    </div>
                  )}

                  {errorMsg && (
                    <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                      {errorMsg}
                    </div>
                  )}

                  {activeHearing.aiBenchPrep ? (
                    <MarkdownRenderer
                      content={activeHearing.aiBenchPrep}
                      sources={prepSources[activeHearing.id] || []}
                    />
                  ) : (
                    <p className="text-xs text-slate-500">
                      Click &ldquo;Generate Bench Memo&rdquo; for opening argument scripts,
                      anticipated judicial questions, and opposing counsel rebuttals.
                    </p>
                  )}
                </motion.div>
              )}

              {activeHearing && activeStage === 'podium' && (
                <motion.div
                  key="hearing-podium"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16 }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
                >
                  {/* Timed Oral Argument Clock */}
                  <div className="lg:col-span-5 bg-slate-950 text-white rounded-xl p-6 space-y-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs text-slate-300">
                        <Clock className="w-4 h-4" />
                        <span>Oral Argument Podium Timer</span>
                      </div>
                      <span className="text-xs font-mono text-slate-400">
                        {activeHearing.courtroom}
                      </span>
                    </div>

                    <div className="text-5xl font-mono font-semibold tabular-nums tracking-tight py-2">
                      {formattedClock}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {[
                        { label: '2m Opening', sec: 120 },
                        { label: '10m Argument', sec: 600 },
                        { label: '5m Rebuttal', sec: 300 },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setTimerRunning(false);
                            setTimerPresetSec(preset.sec);
                            setSecondsLeft(preset.sec);
                          }}
                          className={`px-3 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer ${
                            timerPresetSec === preset.sec
                              ? 'bg-white text-slate-950 border-white font-medium'
                              : 'border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => setTimerRunning((r) => !r)}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white text-slate-950 rounded-lg hover:bg-slate-100 cursor-pointer"
                      >
                        {timerRunning ? (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            Pause
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            Start Speech
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTimerRunning(false);
                          setSecondsLeft(timerPresetSec);
                        }}
                        className="inline-flex items-center gap-2 px-3 py-2 text-xs text-slate-300 border border-slate-700 rounded-lg hover:text-white cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset
                      </button>
                    </div>
                  </div>

                  {/* Interactive Judicial Interrogation Drill */}
                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-slate-900">
                        Judicial Interrogation Drill ({activeHearing.judgeName})
                      </h4>
                      <button
                        type="button"
                        onClick={() =>
                          onAskAssistant(
                            `Act as ${activeHearing.judgeName} in ${activeHearing.courtroom} for "${selectedCase.title}". Ask me one tough cold-bench question and critique my oral argument strategy.`,
                            selectedCase.summary
                          )
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-900 underline cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Mock Judge Session
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {benchDrillQuestions.map((item, idx) => {
                        const expanded = openQuestionIdx === idx;
                        return (
                          <div
                            key={idx}
                            className="border border-slate-200 rounded-xl overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() => setOpenQuestionIdx(expanded ? null : idx)}
                              className="w-full text-left p-4 bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer flex items-start justify-between gap-3"
                            >
                              <span className="text-xs font-semibold text-slate-900 leading-relaxed">
                                {item.q}
                              </span>
                              <span className="text-xs text-slate-500 shrink-0">
                                {expanded ? 'Hide' : 'Drill'}
                              </span>
                            </button>
                            {expanded && (
                              <div className="p-4 bg-white space-y-3 border-t border-slate-200">
                                <div className="text-xs text-slate-600">
                                  <span className="font-semibold text-slate-900">
                                    Winning Response Cue:{' '}
                                  </span>
                                  {item.cue}
                                </div>
                                <textarea
                                  rows={2}
                                  value={practiceNotes[idx] || ''}
                                  onChange={(e) =>
                                    setPracticeNotes((prev) => ({
                                      ...prev,
                                      [idx]: e.target.value,
                                    }))
                                  }
                                  placeholder="Rehearse your 30-second courtroom answer here..."
                                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}

              {activeHearing && activeStage === 'consultation' && (
                <motion.div
                  key="hearing-consultation"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16 }}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
                >
                  <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-slate-700" />
                      <h4 className="text-sm font-semibold text-slate-900">
                        Live Court Hearing Consultation Desk · {activeHearing.courtroom}
                      </h4>
                    </div>
                    <span className="text-xs text-slate-500">{activeHearing.judgeName}</span>
                  </div>

                  <form onSubmit={handleAskConsultationQuestion} className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={liveQuestion}
                      onChange={(e) => setLiveQuestion(e.target.value)}
                      placeholder="Ask about an oral submission, objection, jurisdiction hurdle, or bench question..."
                      className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                    <button
                      type="submit"
                      disabled={askingLive}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {askingLive ? 'Consulting...' : 'Consult Bench AI'}
                    </button>
                  </form>

                  {errorMsg && (
                    <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                      {errorMsg}
                    </div>
                  )}

                  {liveAnswer ? (
                    <div className="pt-3 border-t border-slate-200">
                      <MarkdownRenderer
                        content={liveAnswer.text}
                        sources={liveAnswer.sources}
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                      {[
                        'What immediate oral objection preserves the record if opposing counsel introduces unauthenticated documents under BSA 2023 Sec 63 or FRE 901?',
                        'Draft a 60-second rebuttal to opposing counsel claiming lack of irreparable harm.',
                        'Prepare a 6-question hostile witness cross-examination sequence exposing contradiction with the financial ledger.',
                        'Extract actionable court order deadlines, compliance obligations, and appellate preservation steps.',
                      ].map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => setLiveQuestion(suggestion)}
                          className="text-left p-3 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:border-slate-400 cursor-pointer"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  )}
                </motion.div>
              )}
            </div>
          )}
        </>
      )}

      {/* Interactive Panel: Why We Need Legal AI in Court Hearings */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="text-xs font-medium text-slate-500">
              Courtroom Advantage · Speed, Precision &amp; Equal Standing
            </div>
            <h3 className="font-display text-xl font-semibold text-slate-900 mt-1">
              Why Legal AI Is Essential in Court Hearings
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            Select a courtroom scenario to inspect the impact
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {WHY_HEARING_AI_SCENARIOS.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setWhyAiIdx(idx)}
              className={`text-left p-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                whyAiIdx === idx
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {(() => {
          const activeWhy = WHY_HEARING_AI_SCENARIOS[whyAiIdx];
          return (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-4 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="text-xs font-semibold text-slate-900">
                  Courtroom Pressure Point
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{activeWhy.challenge}</p>
              </div>

              <div className="lg:col-span-4 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="text-xs font-semibold text-red-700">
                  Without Legal AI (Traditional Risk)
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {activeWhy.traditionalGap}
                </p>
              </div>

              <div className="lg:col-span-4 p-4 rounded-xl bg-slate-950 text-white space-y-3 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-amber-300">
                    With LexSovereign Hearing AI
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {activeWhy.aiSolution}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onAskAssistant(
                      activeWhy.samplePrompt,
                      selectedCase ? `${selectedCase.title} (${selectedCase.jurisdiction})` : undefined
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-white text-slate-950 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Test This Scenario Live
                </button>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
