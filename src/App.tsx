import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { motion } from 'motion/react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import {
  BookOpen,
  Briefcase,
  Building2,
  ChevronDown,
  Cpu,
  FileText,
  Gavel,
  Globe2,
  Layers,
  LogOut,
  MessageSquareText,
  Moon,
  Network,
  Scale,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  Workflow,
} from 'lucide-react';
import { AuthOnboardingPanel } from './components/AuthOnboardingPanel';
import { ComplexCasesWorkspace } from './components/ComplexCasesWorkspace';
import { ContractIntelligenceView } from './components/ContractIntelligenceView';
import { CorporateFirmWorkflowOS } from './components/CorporateFirmWorkflowOS';
import { CourtHearingsWorkspace } from './components/CourtHearingsWorkspace';
import { DraftingResearchLab } from './components/DraftingResearchLab';
import { EditorialMegaPanel, type MegaMenuTab } from './components/EditorialMegaPanel';
import { EvidenceIntelligenceView } from './components/EvidenceIntelligenceView';
import { HarveyComparisonView } from './components/HarveyComparisonView';
import {
  InteractiveJusticeStage,
  JUSTICE_WALLPAPERS,
  type JusticeWallpaper,
} from './components/InteractiveJusticeStage';
import { LawyerDirectoryView } from './components/LawyerDirectoryView';
import { LegalAssistantDrawer } from './components/LegalAssistantDrawer';
import { LegalDigitalTwinView } from './components/LegalDigitalTwinView';
import { LegalIntelligenceOS } from './components/LegalIntelligenceOS';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutAccount,
  testConnection,
} from './lib/firebase';
import {
  type ActiveSection,
  type ClientProfile,
  formatCurrencyUsd,
  type LawyerConsultation,
  type LegalCase,
  OS_ENVIRONMENTS,
  type OSEnvironmentId,
  type VerifiedLawyer,
} from './types/legal';

const SECTION_DEFAULT_WALLPAPER: Record<ActiveSection, JusticeWallpaper['id']> = {
  intelligence: 'obsidian',
  twin: 'chambers',
  cases: 'obsidian',
  hearings: 'appellate_bench',
  evidence: 'bronze',
  directory: 'bronze',
  contracts: 'chambers',
  corporate: 'obsidian',
  workflows: 'trial_chambers',
  jurisdictions: 'bronze',
  drafting: 'chambers',
  comparison: 'obsidian',
  registry: 'limestone',
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [activeOS, setActiveOS] = useState<OSEnvironmentId>('legal_intelligence_os');
  const [activeSection, setActiveSection] = useState<ActiveSection>('intelligence');
  const [darkTheme, setDarkTheme] = useState(false);

  // Interactive Wallpapers & Editorial Mega-Menu
  const [wallpaperOverride, setWallpaperOverride] =
    useState<JusticeWallpaper['id'] | null>(null);
  const [ambientEnabled, setAmbientEnabled] = useState(true);
  const [megaMenu, setMegaMenu] = useState<MegaMenuTab>(null);

  const [clientProfile, setClientProfile] = useState<ClientProfile | null>(null);
  const [lawyerProfile, setLawyerProfile] = useState<VerifiedLawyer | null>(null);
  const [lawyers, setLawyers] = useState<VerifiedLawyer[]>([]);
  const [cases, setCases] = useState<LegalCase[]>([]);
  const [consultations, setConsultations] = useState<LawyerConsultation[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Global Legal AI Assistant State
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantPrefill, setAssistantPrefill] = useState<string>('');
  const [assistantCaseContext, setAssistantCaseContext] = useState<string>('');

  useEffect(() => {
    const root = document.documentElement;
    if (darkTheme) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkTheme]);

  const activeWallpaperId =
    wallpaperOverride || SECTION_DEFAULT_WALLPAPER[activeSection];
  const activeWallpaper =
    JUSTICE_WALLPAPERS.find((w) => w.id === activeWallpaperId) ||
    JUSTICE_WALLPAPERS[0];

  function openAssistantWithPrompt(prompt: string, caseContext?: string) {
    setAssistantPrefill(prompt);
    if (caseContext !== undefined) {
      setAssistantCaseContext(caseContext);
    }
    setAssistantOpen(true);
  }

  function handleSelectOS(envId: OSEnvironmentId) {
    setActiveOS(envId);
    const match = OS_ENVIRONMENTS.find((o) => o.id === envId);
    if (match) {
      setActiveSection(match.defaultSection);
    }
  }

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    if (!authReady || !user) {
      setClientProfile(null);
      setLawyerProfile(null);
      setLawyers([]);
      setCases([]);
      setConsultations([]);
      return;
    }

    setLoadingData(true);
    try {
      const clientSnap = await getDoc(doc(db, 'clients', user.uid));
      setClientProfile(
        clientSnap.exists() ? (clientSnap.data() as ClientProfile) : null
      );

      const lawyerSnap = await getDoc(doc(db, 'lawyers', user.uid));
      setLawyerProfile(
        lawyerSnap.exists() ? (lawyerSnap.data() as VerifiedLawyer) : null
      );

      const lawyersQuery = query(
        collection(db, 'lawyers'),
        where('verificationStatus', '==', 'verified'),
        limit(100)
      );
      const lawyersResult = await getDocs(lawyersQuery);
      setLawyers(lawyersResult.docs.map((d) => d.data() as VerifiedLawyer));

      const ownedCasesSnap = await getDocs(
        query(collection(db, 'cases'), where('ownerId', '==', user.uid), limit(50))
      );
      const assignedCasesSnap = await getDocs(
        query(
          collection(db, 'cases'),
          where('assignedLawyerId', '==', user.uid),
          limit(50)
        )
      );
      const caseMap = new Map<string, LegalCase>();
      for (const d of ownedCasesSnap.docs) {
        caseMap.set(d.id, { id: d.id, ...(d.data() as Omit<LegalCase, 'id'>) });
      }
      for (const d of assignedCasesSnap.docs) {
        caseMap.set(d.id, { id: d.id, ...(d.data() as Omit<LegalCase, 'id'>) });
      }
      setCases(Array.from(caseMap.values()));

      const clientConsultSnap = await getDocs(
        query(
          collection(db, 'consultations'),
          where('clientId', '==', user.uid),
          limit(50)
        )
      );
      const lawyerConsultSnap = await getDocs(
        query(
          collection(db, 'consultations'),
          where('lawyerId', '==', user.uid),
          limit(50)
        )
      );
      const consultMap = new Map<string, LawyerConsultation>();
      for (const d of clientConsultSnap.docs) {
        consultMap.set(d.id, {
          id: d.id,
          ...(d.data() as Omit<LawyerConsultation, 'id'>),
        });
      }
      for (const d of lawyerConsultSnap.docs) {
        consultMap.set(d.id, {
          id: d.id,
          ...(d.data() as Omit<LawyerConsultation, 'id'>),
        });
      }
      setConsultations(Array.from(consultMap.values()));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'workspace');
    } finally {
      setLoadingData(false);
    }
  }, [authReady, user]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  const topNavItems: Array<{ id: ActiveSection; label: string }> = [
    { id: 'intelligence', label: 'Legal AI & RAG' },
    { id: 'twin', label: 'Digital Twin' },
    { id: 'cases', label: 'Cases' },
    { id: 'hearings', label: 'Courtroom' },
    { id: 'evidence', label: 'Evidence Lab' },
    { id: 'directory', label: 'Lawyers' },
  ];

  const sidebarItems: Array<{
    id: ActiveSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'intelligence', label: 'Legal Intelligence & RAG', icon: Layers },
    { id: 'twin', label: 'Legal Digital Twin', icon: Cpu },
    { id: 'cases', label: 'Complex Cases', icon: Scale },
    { id: 'hearings', label: 'Courtroom & Hearings', icon: Gavel },
    { id: 'evidence', label: 'Evidence Network', icon: Network },
    { id: 'directory', label: 'Lawyer Exchange', icon: Briefcase },
    { id: 'contracts', label: 'Contract Superengine', icon: FileText },
    { id: 'corporate', label: 'Firm & Corporate OS', icon: Building2 },
    { id: 'workflows', label: 'Autonomous Workflows', icon: Workflow },
    { id: 'jurisdictions', label: 'Global Jurisdictions', icon: Globe2 },
    { id: 'drafting', label: 'Drafting & Statute Lab', icon: BookOpen },
    { id: 'comparison', label: 'vs. Harvey & Legora', icon: Sparkles },
  ];

  const totalExposure = cases.reduce((sum, c) => sum + (c.claimAmountUsd || 0), 0);

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 relative overflow-x-hidden transition-colors">
      {/* Subtle Ambient Blind-Justice Wallpaper Layer */}
      {ambientEnabled && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
        >
          <img
            src={activeWallpaper.src}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-[0.055] dark:opacity-[0.08] grayscale"
          />
        </div>
      )}

      {/* Strict 3-Zone Editorial Top Bar + Mega Drawer */}
      <div className="sticky top-0 z-30">
        <header className="bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-6 py-3.5 flex items-center justify-between gap-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveSection('intelligence');
              setMegaMenu(null);
            }}
            className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            LexSovereign
          </a>

          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600 dark:text-slate-400">
            {topNavItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id);
                  setMegaMenu(null);
                }}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                  activeSection === item.id
                    ? 'text-slate-900 dark:text-white border-b-2 border-slate-900 dark:border-amber-400'
                    : 'hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setMegaMenu((m) => (m ? null : 'platform'))}
              className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                megaMenu
                  ? 'text-slate-900 dark:text-white border-b-2 border-slate-900 dark:border-amber-400'
                  : 'hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All Modules
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  megaMenu ? 'rotate-180' : ''
                }`}
              />
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDarkTheme((d) => !d)}
              aria-label="Toggle light and dark theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
            >
              {darkTheme ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => {
                  setActiveSection('registry');
                  setMegaMenu(null);
                }}
                className="px-4 py-2 text-xs font-medium bg-slate-950 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 dark:hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Client &amp; Lawyer Registry
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="px-4 py-2 text-xs font-medium bg-slate-950 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 dark:hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            )}
          </div>
        </header>

        <EditorialMegaPanel
          activeMenu={megaMenu}
          onClose={() => setMegaMenu(null)}
          onNavigate={(sec) => setActiveSection(sec)}
          verifiedLawyerCount={lawyers.length}
        />
      </div>

      {/* Main Layout */}
      <div className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto flex flex-col lg:flex-row">
        {user && (
          <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-5 space-y-5">
            <div className="space-y-1">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Signed-In Principal
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {user.displayName || user.email}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Client Entry</span>
                <span
                  className={`font-medium ${
                    clientProfile
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-400'
                  }`}
                >
                  {clientProfile ? 'Active' : 'Not Created'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Lawyer Entry</span>
                <span
                  className={`font-medium ${
                    lawyerProfile
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-400'
                  }`}
                >
                  {lawyerProfile ? 'Bar Verified' : 'Unenrolled'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Verified Lawyers</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {lawyers.length}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Portfolio Exposure</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrencyUsd(totalExposure)}
                </span>
              </div>
            </div>

            <div className="space-y-1 border-t border-slate-200 dark:border-slate-800 pt-4">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setActiveSection('registry')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  activeSection === 'registry'
                    ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {lawyerProfile ? (
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                ) : (
                  <UserCheck className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">Account &amp; Bar Verification</span>
              </button>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
              <button
                type="button"
                onClick={() => setAssistantOpen(true)}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-slate-900 dark:bg-white text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <MessageSquareText className="w-4 h-4" />
                Open Legal AI Assistant
              </button>

              <button
                type="button"
                onClick={() => void signOutAccount()}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </aside>
        )}

        <main className="flex-1 p-6 lg:p-8 space-y-6 min-w-0">
          {/* Interactive Blind Justice & Dual-Scale Wallpaper Stage */}
          <InteractiveJusticeStage
            activeWallpaperId={activeWallpaperId}
            onSelectWallpaper={(id) => setWallpaperOverride(id)}
            ambientEnabled={ambientEnabled}
            onToggleAmbient={() => setAmbientEnabled((v) => !v)}
            onConsultScale={(prompt) => openAssistantWithPrompt(prompt)}
          />

          {/* 5 Interconnected Legal OS Environments Bar */}
          {user && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              {OS_ENVIRONMENTS.map((env) => {
                const active = activeOS === env.id;
                return (
                  <button
                    key={env.id}
                    type="button"
                    onClick={() => handleSelectOS(env.id)}
                    className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-400'
                        : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{env.name}</div>
                    <div
                      className={`text-[11px] mt-0.5 truncate ${
                        active ? 'opacity-80' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {env.audience}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {!authReady ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-sm text-slate-500">
              Initializing encrypted LexSovereign Legal OS...
            </div>
          ) : !user ? (
            <>
              <AuthOnboardingPanel
                user={null}
                clientProfile={null}
                lawyerProfile={null}
                verifiedLawyerCount={lawyers.length}
                onRegistered={() => void loadWorkspaceData()}
              />
              {activeSection === 'comparison' && <HarveyComparisonView />}
              {activeSection === 'drafting' && (
                <DraftingResearchLab onAskAssistant={(p) => openAssistantWithPrompt(p)} />
              )}
            </>
          ) : (
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              {loadingData && cases.length === 0 && lawyers.length === 0 && (
                <div className="text-xs text-slate-500">Syncing live registry data...</div>
              )}

              {activeSection === 'registry' && (
                <AuthOnboardingPanel
                  user={user}
                  clientProfile={clientProfile}
                  lawyerProfile={lawyerProfile}
                  verifiedLawyerCount={lawyers.length}
                  onRegistered={() => void loadWorkspaceData()}
                />
              )}

              {activeSection === 'intelligence' && (
                <LegalIntelligenceOS
                  user={user}
                  onRunCustomAssistant={(p) => openAssistantWithPrompt(p)}
                />
              )}

              {activeSection === 'twin' && (
                <LegalDigitalTwinView
                  user={user}
                  cases={cases}
                  onAskAssistant={(p, ctx) => openAssistantWithPrompt(p, ctx)}
                />
              )}

              {activeSection === 'cases' && (
                <>
                  {!clientProfile && !lawyerProfile && (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="text-sm text-slate-700 dark:text-slate-300">
                        Complete your separate{' '}
                        <span className="font-semibold text-slate-900 dark:text-white">
                          Client Entry
                        </span>{' '}
                        or{' '}
                        <span className="font-semibold text-slate-900 dark:text-white">
                          Verified Lawyer Application
                        </span>{' '}
                        to enroll in the registry.
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSection('registry')}
                        className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        Open Registration
                      </button>
                    </div>
                  )}
                  <ComplexCasesWorkspace
                    user={user}
                    ownerRole={lawyerProfile ? 'lawyer' : 'client'}
                    cases={cases}
                    lawyers={lawyers}
                    onRefresh={() => void loadWorkspaceData()}
                    onAskAssistant={(p, ctx) => openAssistantWithPrompt(p, ctx)}
                    onJumpToHearings={() => setActiveSection('hearings')}
                  />
                </>
              )}

              {activeSection === 'hearings' && (
                <CourtHearingsWorkspace
                  user={user}
                  cases={cases}
                  onAskAssistant={(p, ctx) => openAssistantWithPrompt(p, ctx)}
                />
              )}

              {activeSection === 'evidence' && (
                <EvidenceIntelligenceView user={user} cases={cases} />
              )}

              {activeSection === 'directory' && (
                <LawyerDirectoryView
                  user={user}
                  clientProfile={clientProfile}
                  lawyerProfile={lawyerProfile}
                  lawyers={lawyers}
                  cases={cases}
                  consultations={consultations}
                  onGoToRegistration={() => setActiveSection('registry')}
                  onRefresh={() => void loadWorkspaceData()}
                  onAskAssistant={(p) => openAssistantWithPrompt(p)}
                />
              )}

              {activeSection === 'contracts' && <ContractIntelligenceView user={user} />}

              {(activeSection === 'corporate' ||
                activeSection === 'workflows' ||
                activeSection === 'jurisdictions') && (
                <CorporateFirmWorkflowOS
                  user={user}
                  cases={cases}
                  verifiedLawyerCount={lawyers.length}
                  initialSubTab={
                    activeSection === 'workflows'
                      ? 'workflows'
                      : activeSection === 'jurisdictions'
                      ? 'jurisdictions'
                      : 'corporate_firm'
                  }
                />
              )}

              {activeSection === 'drafting' && (
                <DraftingResearchLab onAskAssistant={(p) => openAssistantWithPrompt(p)} />
              )}

              {activeSection === 'comparison' && <HarveyComparisonView />}
            </motion.div>
          )}
        </main>
      </div>

      {/* Floating Global AI Assistant Trigger */}
      <button
        type="button"
        onClick={() => setAssistantOpen(true)}
        className="fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 px-4 py-3 text-xs font-semibold bg-slate-950 dark:bg-amber-400 text-white dark:text-slate-950 rounded-xl shadow-lg hover:bg-slate-800 dark:hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
      >
        <MessageSquareText className="w-4 h-4" />
        Ask Legal AI Assistant
      </button>

      {/* Global Multi-Turn AI Legal Assistant Drawer */}
      <LegalAssistantDrawer
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        prefillPrompt={assistantPrefill}
        workspaceContext={{
          activeSection,
          role: lawyerProfile ? 'verified_lawyer' : clientProfile ? 'client' : 'unregistered',
          caseCount: cases.length,
          lawyerCount: lawyers.length,
          activeCaseSummary:
            assistantCaseContext ||
            (cases[0] ? `${cases[0].title} (${cases[0].jurisdiction})` : undefined),
        }}
      />
    </div>
  );
}
