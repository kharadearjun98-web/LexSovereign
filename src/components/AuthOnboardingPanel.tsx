import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  Scale,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
} from '../lib/firebase';
import {
  type ClientProfile,
  type ClientType,
  FIELD_LIMITS,
  JURISDICTIONS,
  type VerifiedLawyer,
} from '../types/legal';

interface AuthOnboardingPanelProps {
  user: User | null;
  clientProfile: ClientProfile | null;
  lawyerProfile: VerifiedLawyer | null;
  verifiedLawyerCount: number;
  onRegistered: () => void;
}

export function AuthOnboardingPanel({
  user,
  clientProfile,
  lawyerProfile,
  verifiedLawyerCount,
  onRegistered,
}: AuthOnboardingPanelProps) {
  const [selectedPortal, setSelectedPortal] = useState<'client' | 'lawyer'>(
    lawyerProfile ? 'lawyer' : 'client'
  );
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Client Registration State
  const [clientName, setClientName] = useState(user?.displayName || '');
  const [clientCountry, setClientCountry] = useState('United States');
  const [clientOrg, setClientOrg] = useState('');
  const [clientType, setClientType] = useState<ClientType>('corporate');
  const [clientSaving, setClientSaving] = useState(false);
  const [clientSuccess, setClientSuccess] = useState('');

  // Strict Lawyer Verification State
  const [lawyerName, setLawyerName] = useState(user?.displayName || '');
  const [barNumber, setBarNumber] = useState('');
  const [barAssociation, setBarAssociation] = useState('');
  const [jurisdiction, setJurisdiction] = useState(JURISDICTIONS[0]);
  const [primaryCourt, setPrimaryCourt] = useState('');
  const [admissionYear, setAdmissionYear] = useState('2016');
  const [firmName, setFirmName] = useState('');
  const [chambersEmail, setChambersEmail] = useState(user?.email || '');
  const [hourlyRateUsd, setHourlyRateUsd] = useState('650');
  const [practiceAreasText, setPracticeAreasText] = useState(
    'Complex Commercial Litigation, Cross-Border Arbitration'
  );
  const [bio, setBio] = useState('');
  const [attestationConfirmed, setAttestationConfirmed] = useState(false);
  const [verifyingLawyer, setVerifyingLawyer] = useState(false);
  const [verificationResult, setVerificationResult] = useState<{
    verified: boolean;
    message: string;
    reasons?: string[];
  } | null>(null);

  async function handleGoogleLogin() {
    setAuthBusy(true);
    setAuthError('');
    try {
      const signedIn = await signInWithGoogle();
      if (signedIn.displayName) {
        setClientName((prev) => prev || signedIn.displayName || '');
        setLawyerName((prev) => prev || signedIn.displayName || '');
      }
      if (signedIn.email) {
        setChambersEmail((prev) => prev || signedIn.email || '');
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.'
      );
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleClientSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setClientSaving(true);
    setAuthError('');
    setClientSuccess('');

    const payload = {
      uid: user.uid,
      fullName: clientName.trim().slice(0, FIELD_LIMITS.fullNameMax),
      email: (user.email || chambersEmail).trim().slice(0, 160),
      country: clientCountry.trim().slice(0, FIELD_LIMITS.jurisdictionMax),
      organization: clientOrg.trim().slice(0, FIELD_LIMITS.firmNameMax),
      clientType,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'clients', user.uid), payload);
      setClientSuccess('Client account created in the Client Registry.');
      onRegistered();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `clients/${user.uid}`);
      } catch (wrapped) {
        setAuthError(wrapped instanceof Error ? wrapped.message : 'Failed to save client entry.');
      }
    } finally {
      setClientSaving(false);
    }
  }

  async function handleLawyerSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setVerifyingLawyer(true);
    setVerificationResult(null);
    setAuthError('');

    const practiceAreas = practiceAreasText
      .split(',')
      .map((s) => s.trim().slice(0, 80))
      .filter((s) => s.length >= 2)
      .slice(0, 8);

    const parsedYear = Number.parseInt(admissionYear, 10);
    const parsedRate = Number.parseFloat(hourlyRateUsd || '0');

    try {
      // Step 1: Server-side rigorous lawyer credential verification
      const resp = await fetch('/api/lawyers/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: user.uid,
          fullName: lawyerName.trim().slice(0, FIELD_LIMITS.fullNameMax),
          barNumber: barNumber.trim().slice(0, FIELD_LIMITS.barNumberMax),
          barAssociation: barAssociation.trim().slice(0, FIELD_LIMITS.barAssociationMax),
          jurisdiction: jurisdiction.trim().slice(0, FIELD_LIMITS.jurisdictionMax),
          primaryCourt: primaryCourt.trim().slice(0, FIELD_LIMITS.primaryCourtMax),
          admissionYear: parsedYear,
          firmName: firmName.trim().slice(0, FIELD_LIMITS.firmNameMax),
          chambersEmail: chambersEmail.trim().slice(0, 160),
          practiceAreas,
          bio: bio.trim().slice(0, FIELD_LIMITS.bioMax),
          attestationConfirmed,
        }),
      });

      const result = (await resp.json()) as {
        verified: boolean;
        confidenceScore?: number;
        recognizedBarAuthority?: string;
        verdictSummary?: string;
        credentialHash?: string;
        verificationToken?: string;
        reason?: string;
        rejectionReasons?: string[];
      };

      // CRITICAL REQUIREMENT: If user is NOT definitely a lawyer, DO NOT make an entry!
      if (!result.verified || !result.verificationToken || !result.credentialHash) {
        setVerificationResult({
          verified: false,
          message:
            result.reason ||
            'Verification denied: applicant could not be confirmed as a licensed lawyer. No directory entry was created.',
          reasons: result.rejectionReasons || [],
        });
        return;
      }

      // Step 2: Atomic Firestore batch write to lawyers/{uid} and lawyers/{uid}/private/credentials
      const batch = writeBatch(db);
      const lawyerRef = doc(db, 'lawyers', user.uid);
      const privateRef = doc(db, 'lawyers', user.uid, 'private', 'credentials');

      batch.set(lawyerRef, {
        uid: user.uid,
        fullName: lawyerName.trim().slice(0, FIELD_LIMITS.fullNameMax),
        barNumber: barNumber.trim().slice(0, FIELD_LIMITS.barNumberMax),
        barAssociation: barAssociation.trim().slice(0, FIELD_LIMITS.barAssociationMax),
        jurisdiction: jurisdiction.trim().slice(0, FIELD_LIMITS.jurisdictionMax),
        primaryCourt: primaryCourt.trim().slice(0, FIELD_LIMITS.primaryCourtMax),
        practiceAreas,
        admissionYear: parsedYear,
        firmName: firmName.trim().slice(0, FIELD_LIMITS.firmNameMax),
        hourlyRateUsd: Number.isFinite(parsedRate) && parsedRate >= 0 ? Math.min(parsedRate, 25000) : 0,
        bio: bio.trim().slice(0, FIELD_LIMITS.bioMax),
        verificationStatus: 'verified',
        verificationToken: result.verificationToken,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(privateRef, {
        uid: user.uid,
        chambersEmail: chambersEmail.trim().slice(0, 160),
        verificationVerdict: (result.verdictSummary || 'Verified licensed counsel').slice(0, 500),
        verificationConfidence: result.confidenceScore || 85,
        credentialHash: result.credentialHash,
        verifiedAt: serverTimestamp(),
      });

      await batch.commit();

      setVerificationResult({
        verified: true,
        message: `Verified & admitted to the Lawyer Directory (${result.recognizedBarAuthority || barAssociation}).`,
      });
      onRegistered();
    } catch (err) {
      setVerificationResult({
        verified: false,
        message:
          err instanceof Error
            ? err.message
            : 'Verification failed. No lawyer directory entry was created.',
      });
    } finally {
      setVerifyingLawyer(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Architectural Hero & Sign-in */}
      {!user && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-8 lg:p-10 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="text-xs font-medium text-slate-500">
                Multi-Jurisdictional Legal AI · USA · India · Global Courts
              </div>
              <h1 className="font-display text-3xl lg:text-4xl font-semibold text-slate-900 leading-tight text-balance">
                Sovereign Legal Intelligence for Complex Litigation and Verified Counsel
              </h1>
              <p className="text-sm lg:text-base text-slate-600 leading-relaxed max-w-2xl">
                Built to surpass Harvey AI with live grounded precedent search, deep reasoning for
                billion-dollar disputes, court hearing preparation, and strictly verified lawyer
                enrollment—with zero dummy profiles.
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={authBusy}
                  className="px-5 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {authBusy ? 'Connecting Google Account...' : 'Sign In with Google to Enter'}
                </button>
                <span className="text-xs text-slate-500 tabular-nums">
                  Verified Lawyers Enrolled: {verifiedLawyerCount} (Live Registry)
                </span>
              </div>
              {authError && (
                <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[260px] bg-slate-900">
            <img
              src="/src/assets/images/chambers_architecture_banner_1796465182611.jpg"
              alt="LexSovereign Law Library and Chambers"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-90"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent flex items-end p-6">
              <div className="text-xs text-slate-200 leading-relaxed">
                Separate registries for Clients and Bar-Verified Lawyers. Non-lawyer applicants are
                rejected prior to directory entry.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Separate Registration Portals once signed in */}
      {user && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <h2 className="font-display text-2xl font-semibold text-slate-900">
                Separate Client &amp; Lawyer Registration
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Customers/clients and practicing lawyers maintain completely separate entries. Lawyer
                entries are created only after strict Bar credential verification.
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setSelectedPortal('client')}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  selectedPortal === 'client'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Client / Customer Entry
              </button>
              <button
                type="button"
                onClick={() => setSelectedPortal('lawyer')}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  selectedPortal === 'lawyer'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Verified Lawyer Application
              </button>
            </div>
          </div>

          {authError && (
            <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {selectedPortal === 'client' ? (
            <div className="space-y-5">
              {clientProfile ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-3">
                  <UserCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="text-sm text-emerald-950">
                    <div className="font-semibold">Client Entry Active</div>
                    <div className="text-xs text-emerald-800 mt-1">
                      {clientProfile.fullName} · {clientProfile.clientType} ·{' '}
                      {clientProfile.country}
                      {clientProfile.organization ? ` · ${clientProfile.organization}` : ''}
                    </div>
                  </div>
                </div>
              ) : null}

              <form onSubmit={handleClientSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Full Name / Authorized Representative
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={FIELD_LIMITS.fullNameMax}
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="e.g., Arjun Mehta"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Client Account Type
                  </label>
                  <select
                    value={clientType}
                    onChange={(e) => setClientType(e.target.value as ClientType)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="individual">Individual Litigant / Founder</option>
                    <option value="corporate">Corporate General Counsel / Enterprise</option>
                    <option value="institutional">Institutional / Sovereign Fund</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Primary Country / Jurisdiction
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={FIELD_LIMITS.jurisdictionMax}
                    value={clientCountry}
                    onChange={(e) => setClientCountry(e.target.value)}
                    placeholder="e.g., United States, India, Singapore"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Organization / Entity (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.firmNameMax}
                    value={clientOrg}
                    onChange={(e) => setClientOrg(e.target.value)}
                    placeholder="Company or Trust Name"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div className="md:col-span-2 flex items-center justify-between gap-4 pt-2">
                  <span className="text-xs text-slate-500">
                    Stored in separate <code className="font-mono">clients</code> collection. Does
                    not list you as a lawyer.
                  </span>
                  <button
                    type="submit"
                    disabled={clientSaving}
                    className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    {clientSaving
                      ? 'Saving Client Entry...'
                      : clientProfile
                        ? 'Update Client Entry'
                        : 'Create Client Entry'}
                  </button>
                </div>

                {clientSuccess && (
                  <div className="md:col-span-2 flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{clientSuccess}</span>
                  </div>
                )}
              </form>
            </div>
          ) : (
            <div className="space-y-5">
              {lawyerProfile ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="text-sm text-emerald-950">
                    <div className="font-semibold">
                      Verified Lawyer Directory Entry Active
                    </div>
                    <div className="text-xs text-emerald-800 mt-1">
                      {lawyerProfile.fullName} · Bar #{lawyerProfile.barNumber} ·{' '}
                      {lawyerProfile.barAssociation} · {lawyerProfile.jurisdiction}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex items-start gap-3">
                  <Scale className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
                  <div className="text-xs text-slate-600 leading-relaxed">
                    <span className="font-semibold text-slate-900">
                      Strict Lawyer Verification Gate:
                    </span>{' '}
                    Every applicant is audited against Bar Council / State Bar syntax, court
                    practice credentials, and licensed status. If the audit determines you are not a
                    licensed lawyer, no entry will be created in the directory.
                  </div>
                </div>
              )}

              <form onSubmit={handleLawyerSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Full Legal Name (as on Bar Roll)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={FIELD_LIMITS.fullNameMax}
                    value={lawyerName}
                    onChange={(e) => setLawyerName(e.target.value)}
                    placeholder="e.g., Senior Adv. Kavita Deshmukh"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Bar / Enrollment Number
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    maxLength={FIELD_LIMITS.barNumberMax}
                    value={barNumber}
                    onChange={(e) => setBarNumber(e.target.value)}
                    placeholder="e.g., MAH/2418/2014 or CA-312456 or NY-5432109"
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Bar Council / Licensing Authority
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={FIELD_LIMITS.barAssociationMax}
                    value={barAssociation}
                    onChange={(e) => setBarAssociation(e.target.value)}
                    placeholder="e.g., Bar Council of Maharashtra & Goa / State Bar of California"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Primary Jurisdiction
                  </label>
                  <select
                    value={jurisdiction}
                    onChange={(e) => setJurisdiction(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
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
                    Primary Court(s) of Admission
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={FIELD_LIMITS.primaryCourtMax}
                    value={primaryCourt}
                    onChange={(e) => setPrimaryCourt(e.target.value)}
                    placeholder="e.g., Supreme Court of India / U.S. District Court SDNY"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Admission Year
                    </label>
                    <input
                      type="number"
                      required
                      min={1950}
                      max={2026}
                      value={admissionYear}
                      onChange={(e) => setAdmissionYear(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Consultation Rate (USD/hr)
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      max={25000}
                      value={hourlyRateUsd}
                      onChange={(e) => setHourlyRateUsd(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Law Firm / Chambers Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={FIELD_LIMITS.firmNameMax}
                    value={firmName}
                    onChange={(e) => setFirmName(e.target.value)}
                    placeholder="e.g., Chambers of K. Deshmukh"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Chambers / Official Email (Isolated Private Record)
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={160}
                    value={chambersEmail}
                    onChange={(e) => setChambersEmail(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Practice Areas (comma-separated, up to 8)
                  </label>
                  <input
                    type="text"
                    required
                    value={practiceAreasText}
                    onChange={(e) => setPracticeAreasText(e.target.value)}
                    placeholder="Antitrust, Constitutional Writs, M&A Litigation, IBC Restructuring"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Substantive Litigation Bio &amp; Notable Courts / Tribunals
                  </label>
                  <textarea
                    required
                    rows={3}
                    minLength={10}
                    maxLength={FIELD_LIMITS.bioMax}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Summarize your active bar standing, appellate appearances, and complex litigation experience..."
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={attestationConfirmed}
                      onChange={(e) => setAttestationConfirmed(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <span>
                      I solemnly attest that I am an actively licensed, practicing lawyer in good
                      standing under the Bar authority named above. I understand non-lawyers are
                      strictly barred from creating a directory entry.
                    </span>
                  </label>
                </div>

                <div className="md:col-span-2 flex items-center justify-end pt-2">
                  <button
                    type="submit"
                    disabled={verifyingLawyer || Boolean(lawyerProfile)}
                    className="px-5 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {lawyerProfile
                      ? 'Already Verified in Directory'
                      : verifyingLawyer
                        ? 'Auditing Bar Credentials...'
                        : 'Verify Bar Credentials & Enroll'}
                  </button>
                </div>
              </form>

              {verificationResult && (
                <div
                  className={`p-4 rounded-lg border flex items-start gap-3 ${
                    verificationResult.verified
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : 'bg-red-50 border-red-200 text-red-950'
                  }`}
                >
                  {verificationResult.verified ? (
                    <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1.5 text-xs">
                    <div className="font-semibold text-sm">
                      {verificationResult.verified
                        ? 'Lawyer Verified & Enrolled'
                        : 'Verification Rejected — No Entry Created'}
                    </div>
                    <p>{verificationResult.message}</p>
                    {verificationResult.reasons && verificationResult.reasons.length > 0 && (
                      <ul className="list-disc pl-4 space-y-0.5">
                        {verificationResult.reasons.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
