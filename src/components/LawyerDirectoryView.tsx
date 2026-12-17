import React, { useMemo, useState } from 'react';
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
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  GitCompare,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  type ClientProfile,
  CONSULTATION_TYPE_LABELS,
  type ConsultationStatus,
  type ConsultationType,
  FIELD_LIMITS,
  formatCurrencyUsd,
  type LawyerConsultation,
  type LegalCase,
  type MatterMessage,
  type VerifiedLawyer,
} from '../types/legal';

interface LawyerDirectoryViewProps {
  user: User;
  clientProfile: ClientProfile | null;
  lawyerProfile: VerifiedLawyer | null;
  lawyers: VerifiedLawyer[];
  cases: LegalCase[];
  consultations: LawyerConsultation[];
  onGoToRegistration: () => void;
  onRefresh: () => void;
  onAskAssistant: (prompt: string) => void;
}

const REGION_FILTERS = [
  { id: 'all', label: 'All Jurisdictions' },
  { id: 'united states', label: 'United States' },
  { id: 'india', label: 'India' },
  { id: 'united kingdom', label: 'United Kingdom' },
  { id: 'singapore', label: 'Singapore & Global' },
];

export function LawyerDirectoryView({
  user,
  clientProfile,
  lawyerProfile,
  lawyers,
  cases,
  consultations,
  onGoToRegistration,
  onRefresh,
  onAskAssistant,
}: LawyerDirectoryViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [regionFilter, setRegionFilter] = useState('all');
  const [maxRateUsd, setMaxRateUsd] = useState(5000);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // 3-Stage Hire / Consultation Stepper State
  const [hiringLawyer, setHiringLawyer] = useState<VerifiedLawyer | null>(null);
  const [hireStep, setHireStep] = useState<1 | 2 | 3>(1);
  const [consultationType, setConsultationType] =
    useState<ConsultationType>('court_hearing_prep');
  const [linkedCaseId, setLinkedCaseId] = useState('');
  const [claimExposureUsd, setClaimExposureUsd] = useState('25000000');
  const [preferredDate, setPreferredDate] = useState('2026-12-15');
  const [matterSummary, setMatterSummary] = useState('');
  const [submittingHire, setSubmittingHire] = useState(false);
  const [hireFeedback, setHireFeedback] = useState('');

  // Lawyer response state & Audited Matter Messaging
  const [responseNotes, setResponseNotes] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [openThreadId, setOpenThreadId] = useState<string | null>(null);
  const [messagesByConsult, setMessagesByConsult] = useState<Record<string, MatterMessage[]>>({});
  const [draftMsgByConsult, setDraftMsgByConsult] = useState<Record<string, string>>({});
  const [sendingMsgId, setSendingMsgId] = useState<string | null>(null);

  async function loadThreadMessages(consultationId: string) {
    try {
      const snap = await getDocs(
        query(
          collection(db, 'consultations', consultationId, 'messages'),
          orderBy('createdAt', 'asc'),
          limit(50)
        )
      );
      setMessagesByConsult((prev) => ({
        ...prev,
        [consultationId]: snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MatterMessage, 'id'>),
        })),
      }));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `consultations/${consultationId}/messages`);
    }
  }

  async function handleSendThreadMessage(e: React.FormEvent, item: LawyerConsultation) {
    e.preventDefault();
    const body = (draftMsgByConsult[item.id] || '').trim();
    if (!body) return;
    setSendingMsgId(item.id);
    const senderName =
      lawyerProfile?.fullName ||
      clientProfile?.fullName ||
      user.displayName ||
      user.email ||
      'Participant';
    try {
      await addDoc(collection(db, 'consultations', item.id, 'messages'), {
        consultationId: item.id,
        senderId: user.uid,
        senderName: senderName.slice(0, FIELD_LIMITS.fullNameMax),
        body: body.slice(0, FIELD_LIMITS.messageBodyMax),
        createdAt: serverTimestamp(),
      });
      setDraftMsgByConsult((prev) => ({ ...prev, [item.id]: '' }));
      await loadThreadMessages(item.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `consultations/${item.id}/messages`);
    } finally {
      setSendingMsgId(null);
    }
  }

  const filteredLawyers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return lawyers.filter((lawyer) => {
      if (regionFilter !== 'all') {
        const j = lawyer.jurisdiction.toLowerCase();
        if (regionFilter === 'singapore') {
          if (!j.includes('singapore') && !j.includes('cross-border') && !j.includes('emirates') && !j.includes('european')) {
            return false;
          }
        } else if (!j.includes(regionFilter)) {
          return false;
        }
      }
      if (lawyer.hourlyRateUsd > maxRateUsd) return false;
      if (!q) return true;
      return (
        lawyer.fullName.toLowerCase().includes(q) ||
        lawyer.barNumber.toLowerCase().includes(q) ||
        lawyer.barAssociation.toLowerCase().includes(q) ||
        lawyer.primaryCourt.toLowerCase().includes(q) ||
        lawyer.firmName.toLowerCase().includes(q) ||
        lawyer.practiceAreas.some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [lawyers, searchTerm, regionFilter, maxRateUsd]);

  const comparedLawyers = useMemo(
    () => lawyers.filter((l) => compareIds.includes(l.uid)),
    [lawyers, compareIds]
  );

  function toggleCompare(uid: string) {
    setCompareIds((prev) => {
      if (prev.includes(uid)) return prev.filter((id) => id !== uid);
      if (prev.length >= 3) return [...prev.slice(1), uid];
      return [...prev, uid];
    });
  }

  async function handleHireSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!hiringLawyer) return;
    setSubmittingHire(true);
    setHireFeedback('');

    const clientDisplayName =
      clientProfile?.fullName || user.displayName || user.email || 'Client User';
    const exposure = Number.parseFloat(claimExposureUsd || '0');

    try {
      await addDoc(collection(db, 'consultations'), {
        clientId: user.uid,
        clientName: clientDisplayName.slice(0, FIELD_LIMITS.fullNameMax),
        lawyerId: hiringLawyer.uid,
        lawyerName: hiringLawyer.fullName.slice(0, FIELD_LIMITS.fullNameMax),
        caseId: linkedCaseId.slice(0, 128),
        jurisdiction: hiringLawyer.jurisdiction.slice(0, FIELD_LIMITS.jurisdictionMax),
        consultationType,
        claimExposureUsd: Number.isFinite(exposure) && exposure >= 0 ? exposure : 0,
        preferredDate: preferredDate.slice(0, 40),
        matterSummary: matterSummary.trim().slice(0, FIELD_LIMITS.matterSummaryMax),
        status: 'requested',
        lawyerResponseNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setHiringLawyer(null);
      setHireStep(1);
      setMatterSummary('');
      setHireFeedback(`Consultation request sent to ${hiringLawyer.fullName}.`);
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'consultations');
    } finally {
      setSubmittingHire(false);
    }
  }

  async function handleConsultationStatusUpdate(
    item: LawyerConsultation,
    nextStatus: ConsultationStatus
  ) {
    setUpdatingId(item.id);
    const note = (responseNotes[item.id] ?? item.lawyerResponseNote ?? '').trim();
    try {
      await updateDoc(doc(db, 'consultations', item.id), {
        status: nextStatus,
        lawyerResponseNote: note.slice(0, FIELD_LIMITS.lawyerResponseNoteMax),
        updatedAt: serverTimestamp(),
      });
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `consultations/${item.id}`);
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Live Verified Count */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Bar-Verified Counsel Only · Zero Dummy Data · Side-by-Side Comparison
          </div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 mt-1">
            Global Verified Lawyer Directory &amp; Retainer Desk
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-5">
          <div className="text-right">
            <div className="text-xs text-slate-500">Verified Lawyers Enrolled</div>
            <div className="text-2xl font-mono font-semibold text-slate-900 tabular-nums">
              {lawyers.length}
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onAskAssistant(
                'What Bar credentials, court admissions, and conflict checks should a client require before retaining senior counsel for a cross-border USA/India dispute?'
              )
            }
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Counsel Selection Advisor
          </button>
          {!lawyerProfile && (
            <button
              type="button"
              onClick={onGoToRegistration}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              Enroll as Verified Lawyer
            </button>
          )}
        </div>
      </div>

      {hireFeedback && (
        <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{hireFeedback}</span>
        </div>
      )}

      {/* Interactive Split Filter & Directory Grid */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
            {REGION_FILTERS.map((rf) => (
              <button
                key={rf.id}
                type="button"
                onClick={() => setRegionFilter(rf.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  regionFilter === rf.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {rf.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-600 whitespace-nowrap">
              Rate Cap: <strong className="font-mono tabular-nums">${maxRateUsd}/hr</strong>
            </span>
            <input
              type="range"
              min={250}
              max={5000}
              step={250}
              value={maxRateUsd}
              onChange={(e) => setMaxRateUsd(Number(e.target.value))}
              className="w-32 accent-slate-900"
            />
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search verified counsel by name, bar enrollment #, court, chambers, or practice area..."
            className="w-full pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>

        {lawyers.length === 0 ? (
          <div className="py-12 px-6 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50/70 space-y-3">
            <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto" />
            <h3 className="text-base font-semibold text-slate-900">
              0 Verified Lawyers Enrolled Yet
            </h3>
            <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
              This directory contains zero dummy or synthetic profiles. Practicing lawyers are
              admitted one by one only after Bar credential verification confirms licensed status.
            </p>
            <button
              type="button"
              onClick={onGoToRegistration}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Submit Original Lawyer Credentials
            </button>
          </div>
        ) : filteredLawyers.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            No verified lawyers match your current jurisdiction or rate filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredLawyers.map((lawyer) => {
              const isSelf = lawyer.uid === user.uid;
              const isCompared = compareIds.includes(lawyer.uid);
              return (
                <div
                  key={lawyer.uid}
                  className="p-5 border border-slate-200 rounded-xl bg-white flex flex-col justify-between gap-4 hover:border-slate-400 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold text-slate-900">
                          {lawyer.fullName}
                        </h3>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {lawyer.firmName} · {lawyer.jurisdiction}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Bar Verified
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 font-mono">
                      {lawyer.barNumber} · {lawyer.barAssociation} · Admitted {lawyer.admissionYear}
                    </div>

                    <div className="text-xs text-slate-600">
                      Court: {lawyer.primaryCourt} · {lawyer.practiceAreas.join(' / ')}
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed pt-1">{lawyer.bio}</p>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                    <div>
                      <span className="text-xs text-slate-500">Rate: </span>
                      <span className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrencyUsd(lawyer.hourlyRateUsd)}/hr
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleCompare(lawyer.uid)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border cursor-pointer ${
                          isCompared
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <GitCompare className="w-3.5 h-3.5" />
                        {isCompared ? 'Comparing' : 'Compare'}
                      </button>

                      {isSelf ? (
                        <span className="text-xs font-medium text-slate-500 px-2">Your Entry</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setHiringLawyer(lawyer);
                            setHireStep(1);
                            setHireFeedback('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          <Briefcase className="w-3.5 h-3.5" />
                          Instruct
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Interactive Side-by-Side Counsel Comparison Matrix */}
      {comparedLawyers.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="bg-white border border-slate-300 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-slate-800" />
              <h3 className="text-sm font-semibold text-slate-900">
                Side-by-Side Verified Counsel Comparison ({comparedLawyers.length}/3)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Clear Comparison
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="p-3 font-semibold text-slate-600">Attribute</th>
                  {comparedLawyers.map((l) => (
                    <th key={l.uid} className="p-3 font-semibold text-slate-900">
                      {l.fullName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="p-3 text-slate-500">Bar Number</td>
                  {comparedLawyers.map((l) => (
                    <td key={l.uid} className="p-3 font-mono">
                      {l.barNumber}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 text-slate-500">Jurisdiction &amp; Court</td>
                  {comparedLawyers.map((l) => (
                    <td key={l.uid} className="p-3">
                      {l.jurisdiction} · {l.primaryCourt}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 text-slate-500">Admission Year</td>
                  {comparedLawyers.map((l) => (
                    <td key={l.uid} className="p-3 font-mono tabular-nums">
                      {l.admissionYear}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 text-slate-500">Consultation Rate</td>
                  {comparedLawyers.map((l) => (
                    <td key={l.uid} className="p-3 font-mono font-semibold tabular-nums">
                      {formatCurrencyUsd(l.hourlyRateUsd)}/hr
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </motion.div>
      )}

      {/* 3-Stage Interactive Retainer / Consultation Stepper */}
      {hiringLawyer && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="bg-white border border-slate-300 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="text-xs font-medium text-slate-500">
                Step {hireStep} of 3 · Verified Counsel Engagement
              </div>
              <h3 className="font-display text-xl font-semibold text-slate-900 mt-0.5">
                Instruct {hiringLawyer.fullName}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setHiringLawyer(null)}
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
              aria-label="Close consultation request"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            {[
              { step: 1 as const, label: '01. Engagement Scope' },
              { step: 2 as const, label: '02. Exposure & Matter Brief' },
              { step: 3 as const, label: '03. Confirm & Dispatch' },
            ].map((s) => (
              <div
                key={s.step}
                className={`p-2.5 rounded-lg border font-medium ${
                  hireStep === s.step
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                {s.label}
              </div>
            ))}
          </div>

          <form onSubmit={handleHireSubmit} className="space-y-4">
            {hireStep === 1 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Engagement Type
                  </label>
                  <select
                    value={consultationType}
                    onChange={(e) => setConsultationType(e.target.value as ConsultationType)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {Object.entries(CONSULTATION_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Link Existing Case (Optional)
                  </label>
                  <select
                    value={linkedCaseId}
                    onChange={(e) => setLinkedCaseId(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Standalone Consultation</option>
                    {cases.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.docketNumber})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setHireStep(2)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    Continue to Matter Brief
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {hireStep === 2 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Claim / Dispute Exposure (USD)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000000000000}
                    value={claimExposureUsd}
                    onChange={(e) => setClaimExposureUsd(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Preferred Hearing / Consultation Date
                  </label>
                  <input
                    type="date"
                    required
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Matter Summary &amp; Urgent Court Relief Needed
                  </label>
                  <textarea
                    required
                    rows={4}
                    minLength={10}
                    maxLength={FIELD_LIMITS.matterSummaryMax}
                    value={matterSummary}
                    onChange={(e) => setMatterSummary(e.target.value)}
                    placeholder="Describe the parties, court forum, upcoming hearing date, and legal relief sought..."
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="md:col-span-2 flex justify-between">
                  <button
                    type="button"
                    onClick={() => setHireStep(1)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={matterSummary.trim().length < 10}
                    onClick={() => setHireStep(3)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    Review &amp; Confirm
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {hireStep === 3 && (
              <div className="space-y-4">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5 text-slate-700">
                  <div>
                    <span className="font-semibold text-slate-900">Counsel:</span>{' '}
                    {hiringLawyer.fullName} ({hiringLawyer.barNumber})
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">Scope:</span>{' '}
                    {CONSULTATION_TYPE_LABELS[consultationType]} ·{' '}
                    {formatCurrencyUsd(Number(claimExposureUsd || 0))} exposure
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">Preferred Date:</span>{' '}
                    {preferredDate}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">Summary:</span> {matterSummary}
                  </div>
                </div>

                <div className="flex justify-between">
                  <button
                    type="button"
                    onClick={() => setHireStep(2)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Edit Brief
                  </button>
                  <button
                    type="submit"
                    disabled={submittingHire}
                    className="px-5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    {submittingHire ? 'Dispatching...' : 'Confirm & Send Retainer Request'}
                  </button>
                </div>
              </div>
            )}
          </form>
        </motion.div>
      )}

      {/* Active Consultations & Retainers */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="font-display text-xl font-semibold text-slate-900">
          Consultations &amp; Retainer Engagements
        </h3>

        {consultations.length === 0 ? (
          <p className="text-sm text-slate-500">
            No consultation requests recorded yet for your account.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
            {consultations.map((c) => {
              const isLawyerOnItem = c.lawyerId === user.uid;
              const isTerminal = c.status === 'declined' || c.status === 'completed';

              return (
                <div key={c.id} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {CONSULTATION_TYPE_LABELS[c.consultationType]} ·{' '}
                        {isLawyerOnItem ? `Client: ${c.clientName}` : `Counsel: ${c.lawyerName}`}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {c.jurisdiction} · Exposure {formatCurrencyUsd(c.claimExposureUsd)} ·
                        Preferred Date {c.preferredDate} · Status:{' '}
                        <span className="font-medium text-slate-800 capitalize">{c.status}</span>
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-slate-700">{c.matterSummary}</p>

                  {c.lawyerResponseNote && (
                    <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <span className="font-semibold">Counsel Chambers Note:</span>{' '}
                      {c.lawyerResponseNote}
                    </div>
                  )}

                  {isLawyerOnItem && !isTerminal && (
                    <div className="pt-2 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        placeholder="Add chambers response or hearing availability note..."
                        value={responseNotes[c.id] ?? ''}
                        onChange={(e) =>
                          setResponseNotes((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                        className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        {c.status === 'requested' && (
                          <>
                            <button
                              type="button"
                              disabled={updatingId === c.id}
                              onClick={() => handleConsultationStatusUpdate(c, 'accepted')}
                              className="px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 cursor-pointer"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={updatingId === c.id}
                              onClick={() => handleConsultationStatusUpdate(c, 'declined')}
                              className="px-3 py-1.5 text-xs font-medium bg-red-700 text-white rounded-lg hover:bg-red-800 cursor-pointer"
                            >
                              Decline
                            </button>
                          </>
                        )}
                        {c.status === 'accepted' && (
                          <button
                            type="button"
                            disabled={updatingId === c.id}
                            onClick={() => handleConsultationStatusUpdate(c, 'completed')}
                            className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                          >
                            Mark Completed
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  {/* Audited Client-Lawyer Matter Messaging Drawer */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (openThreadId === c.id) {
                          setOpenThreadId(null);
                        } else {
                          setOpenThreadId(c.id);
                          void loadThreadMessages(c.id);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 underline cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      {openThreadId === c.id
                        ? 'Hide Encrypted Matter Channel'
                        : 'Open Audited Matter Messaging'}
                    </button>

                    {openThreadId === c.id && (
                      <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {(messagesByConsult[c.id] || []).length === 0 ? (
                            <div className="text-xs text-slate-500">
                              No audited messages exchanged yet on this matter.
                            </div>
                          ) : (
                            (messagesByConsult[c.id] || []).map((m) => (
                              <div
                                key={m.id}
                                className={`p-2.5 rounded-lg text-xs ${
                                  m.senderId === user.uid
                                    ? 'bg-slate-900 text-white ml-6'
                                    : 'bg-white border border-slate-200 text-slate-800 mr-6'
                                }`}
                              >
                                <div className="font-semibold text-[11px] opacity-80">
                                  {m.senderName}
                                </div>
                                <div className="mt-0.5">{m.body}</div>
                              </div>
                            ))
                          )}
                        </div>

                        <form
                          onSubmit={(e) => void handleSendThreadMessage(e, c)}
                          className="flex gap-2"
                        >
                          <input
                            type="text"
                            required
                            value={draftMsgByConsult[c.id] || ''}
                            onChange={(e) =>
                              setDraftMsgByConsult((prev) => ({
                                ...prev,
                                [c.id]: e.target.value,
                              }))
                            }
                            placeholder="Send privilege-scoped counsel/client message..."
                            className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                          />
                          <button
                            type="submit"
                            disabled={sendingMsgId === c.id}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            Send
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
