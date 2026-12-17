export type ClientType = 'individual' | 'corporate' | 'institutional';

export type OSEnvironmentId =
  | 'client_os'
  | 'lawyer_os'
  | 'law_firm_os'
  | 'courtroom_os'
  | 'legal_intelligence_os';

export type ActiveSection =
  | 'intelligence'
  | 'twin'
  | 'cases'
  | 'hearings'
  | 'evidence'
  | 'directory'
  | 'contracts'
  | 'corporate'
  | 'workflows'
  | 'jurisdictions'
  | 'drafting'
  | 'comparison'
  | 'registry';

export type ConfidentialityTier =
  | 'tier0_free'
  | 'tier1_volume'
  | 'tier2_frontier'
  | 'tier3_zero_retention';

export type CaseCategory =
  | 'corporate_ma'
  | 'antitrust'
  | 'ip_patent'
  | 'constitutional_writ'
  | 'insolvency_ibc'
  | 'arbitration'
  | 'securities_fraud'
  | 'criminal_defense'
  | 'other';

export type CaseStatus =
  | 'intake'
  | 'active_litigation'
  | 'discovery'
  | 'hearing_scheduled'
  | 'appeal'
  | 'settled'
  | 'closed';

export type HearingType =
  | 'initial_appearance'
  | 'motion_hearing'
  | 'evidentiary_hearing'
  | 'oral_argument'
  | 'arbitration_tribunal'
  | 'bail_writ_hearing'
  | 'trial'
  | 'sentencing';

export type HearingStatus = 'scheduled' | 'prep_in_progress' | 'completed' | 'adjourned';

export type ConsultationType =
  | 'court_hearing_prep'
  | 'full_retainer'
  | 'case_merits_review'
  | 'cross_border_advisory';

export type ConsultationStatus = 'requested' | 'accepted' | 'declined' | 'completed';

export interface ClientProfile {
  uid: string;
  fullName: string;
  email: string;
  country: string;
  organization: string;
  clientType: ClientType;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VerifiedLawyer {
  uid: string;
  fullName: string;
  barNumber: string;
  barAssociation: string;
  jurisdiction: string;
  primaryCourt: string;
  practiceAreas: string[];
  languages?: string[];
  admissionYear: number;
  firmName: string;
  hourlyRateUsd: number;
  feeStructure?: 'hourly' | 'fixed' | 'retainer' | 'hybrid';
  availabilityStatus?: 'available' | 'limited' | 'urgent_only';
  bio: string;
  verificationStatus: 'verified';
  verificationToken: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LegalCase {
  id: string;
  ownerId: string;
  ownerRole: 'client' | 'lawyer';
  assignedLawyerId: string;
  title: string;
  docketNumber: string;
  jurisdiction: string;
  courtName: string;
  caseCategory: CaseCategory;
  claimAmountUsd: number;
  currencyDisplay: string;
  status: CaseStatus;
  opposingParty: string;
  summary: string;
  aiStrategyBrief: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CourtHearing {
  id: string;
  caseId: string;
  ownerId: string;
  hearingType: HearingType;
  courtroom: string;
  judgeName: string;
  scheduledDate: string;
  status: HearingStatus;
  consultationNotes: string;
  aiBenchPrep: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LawyerConsultation {
  id: string;
  clientId: string;
  clientName: string;
  lawyerId: string;
  lawyerName: string;
  caseId: string;
  jurisdiction: string;
  consultationType: ConsultationType;
  claimExposureUsd: number;
  preferredDate: string;
  matterSummary: string;
  status: ConsultationStatus;
  lawyerResponseNote: string;
  proposedFeeUsd?: number;
  clientRating?: number;
  clientReviewNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MatterMessage {
  id: string;
  consultationId: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt?: unknown;
}

export interface GraphNode {
  id: string;
  label: string;
  kind: string;
}

export interface GraphEdge {
  from: string;
  to: string;
  relation: string;
}

export type EvidenceFormatType =
  | 'pdf'
  | 'contract'
  | 'email'
  | 'financial_record'
  | 'witness_statement'
  | 'image_scan'
  | 'audio_transcript'
  | 'video_index'
  | 'message_log';

export interface EvidenceRecord {
  id: string;
  ownerId: string;
  caseId: string;
  title: string;
  evidenceType: EvidenceFormatType;
  jurisdiction: string;
  sourceContent: string;
  custodyHash: string;
  authenticityStatus: 'verified_authentic' | 'review_required' | 'tampering_flag';
  verifiedFacts: string[];
  allegations: string[];
  aiObservations: string[];
  contradictions: string[];
  entities: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LegalDigitalTwin {
  caseId: string;
  ownerId: string;
  factsSummary: string;
  legalIssues: string[];
  applicableLegislation: string[];
  riskFactors: string[];
  outstandingTasks: string[];
  latestScenarioAnalysis: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ContractType =
  | 'nda'
  | 'msa'
  | 'sha'
  | 'investment'
  | 'employment'
  | 'licensing'
  | 'saas'
  | 'vendor'
  | 'lease';

export interface ContractDocument {
  id: string;
  ownerId: string;
  title: string;
  contractType: ContractType;
  jurisdiction: string;
  counterparty: string;
  renewalDate: string;
  status: 'draft' | 'in_review' | 'negotiating' | 'executed' | 'expired';
  contractText: string;
  aiAuditReport: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type WorkflowType =
  | 'case_intake_triage'
  | 'multi_agent_research'
  | 'discovery_audit'
  | 'contract_diligence'
  | 'hearing_pack';

export interface LegalWorkflowRun {
  id: string;
  ownerId: string;
  title: string;
  workflowType: WorkflowType;
  jurisdiction: string;
  status: 'running' | 'awaiting_lawyer_approval' | 'approved' | 'rejected';
  agentSummary: string;
  humanApprovalNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export const OS_ENVIRONMENTS: Array<{
  id: OSEnvironmentId;
  name: string;
  audience: string;
  tagline: string;
  defaultSection: ActiveSection;
}> = [
  {
    id: 'legal_intelligence_os',
    name: 'Legal Intelligence OS',
    audience: 'Central 20-Agent & 6-Stage RAG Brain',
    tagline: 'Hybrid BM25+Vector RAG, Tabular Review, GraphRAG & Cite-Check Gate',
    defaultSection: 'intelligence',
  },
  {
    id: 'client_os',
    name: 'Client OS',
    audience: 'Individuals & Business Clients',
    tagline: 'Plain-language dispute diagnosis, Twin risk clarity & Bar-verified counsel',
    defaultSection: 'cases',
  },
  {
    id: 'lawyer_os',
    name: 'Lawyer OS',
    audience: 'Independent Verified Counsel',
    tagline: 'Digital Twin war room, Evidence Network, Contracts & Draft-Until-Verified',
    defaultSection: 'twin',
  },
  {
    id: 'law_firm_os',
    name: 'Law Firm & Corporate OS',
    audience: 'Managing Partners & General Counsel',
    tagline: 'Firm analytics, outside-counsel spend, CCLO governance & Workflow Autopilot',
    defaultSection: 'corporate',
  },
  {
    id: 'courtroom_os',
    name: 'Courtroom Intelligence OS',
    audience: 'Litigation, Bench Prep & Hearings',
    tagline: 'Timed oral podium, cold-bench drills, witness prep & BSA/FRE objections',
    defaultSection: 'hearings',
  },
];

export const LEGAL_AGENTS_20 = [
  'Legal Research Agent',
  'Case Law Discovery Agent',
  'Constitutional Law Agent',
  'Criminal Law Agent',
  'Civil Litigation Agent',
  'Corporate Law Agent',
  'Contract Intelligence Agent',
  'Intellectual Property Agent',
  'International Law Agent',
  'Tax Law Agent',
  'Employment Law Agent',
  'Immigration Law Agent',
  'Evidence Investigation Agent',
  'Litigation Strategy Agent',
  'Courtroom Preparation Agent',
  'Legal Risk Prediction Agent',
  'Compliance Monitoring Agent',
  'Negotiation Intelligence Agent',
  'Legal Document Verification Agent',
  'Legal Citation Verification Agent',
] as const;

export const CONFIDENTIALITY_TIERS: Array<{
  id: ConfidentialityTier;
  label: string;
  models: string;
  policy: string;
  privilegeSafe: boolean;
}> = [
  {
    id: 'tier0_free',
    label: 'Tier 0 · Casual / Launch',
    models: 'OpenRouter Free · NVIDIA NIM Dev',
    policy: 'Non-privileged exploratory Q&A & scratch drafting only',
    privilegeSafe: false,
  },
  {
    id: 'tier1_volume',
    label: 'Tier 1 · High-Volume Extraction',
    models: 'DeepSeek V4 · MiniMax M3 (1M) · GLM-5.2',
    policy: 'Redacted batch clause extraction & non-privileged corpus review',
    privilegeSafe: false,
  },
  {
    id: 'tier2_frontier',
    label: 'Tier 2 · High-Stakes Drafting',
    models: 'Gemini 4 Hydrogen · Claude Fable 5 · Opus 4.8 · GPT-5.5',
    policy: 'Zero-training enterprise policy; Stage 6 Cite-Check mandatory',
    privilegeSafe: true,
  },
  {
    id: 'tier3_zero_retention',
    label: 'Tier 3 · Privileged Zero-Retention',
    models: 'Ollama In-Tenant / Isolated VPC Mode',
    policy: 'External web search disabled; strict local-corpus-only ethical wall',
    privilegeSafe: true,
  },
];

export const GLOBAL_JURISDICTION_MODULES = [
  {
    id: 'india',
    country: 'India',
    statutes: 'BNS, BNSS, BSA 2023 · Constitution · CPC · IBC 2016 · Arbitration Act 1996',
    courts: 'Supreme Court of India, 25 High Courts, NCLT/NCLAT, Commercial Courts',
    plannedConnectors: 'e-Courts Services API & MCA21 (Configurable External Connector)',
  },
  {
    id: 'usa',
    country: 'United States',
    statutes: 'FRCP · FRE · US Constitution · Delaware DGCL · Sherman/Clayton · Exchange Act',
    courts: 'SCOTUS, Federal Circuit/District Courts, Delaware Court of Chancery',
    plannedConnectors: 'PACER / RECAP Docket Sync (Configurable External Connector)',
  },
  {
    id: 'uk',
    country: 'United Kingdom',
    statutes: 'Arbitration Act 1996 · Companies Act 2006 · CPR · UK GDPR',
    courts: 'UK Supreme Court, High Court Commercial Court, LCIA',
    plannedConnectors: 'CE-File & HMCTS Courts API (Configurable External Connector)',
  },
  {
    id: 'canada',
    country: 'Canada',
    statutes: 'Charter of Rights · Canada Business Corporations Act · Provincial Rules',
    courts: 'Supreme Court of Canada, Federal Court, Ontario Superior Commercial List',
    plannedConnectors: 'CanLII & Provincial e-Filing (Configurable External Connector)',
  },
  {
    id: 'eu',
    country: 'European Union (incl. Germany & France)',
    statutes: 'GDPR · EU AI Act · Brussels I Recast · BGB / HGB · Code Civil / Code de Commerce',
    courts: 'CJEU, Unified Patent Court, Landgericht, Tribunal de Commerce',
    plannedConnectors: 'EUR-Lex & National Handelsregister (Configurable External Connector)',
  },
  {
    id: 'singapore',
    country: 'Singapore',
    statutes: 'International Arbitration Act · Evidence Act · PDPA · Companies Act',
    courts: 'Singapore International Commercial Court (SICC), SIAC',
    plannedConnectors: 'LawNet & SIAC Portal Sync (Configurable External Connector)',
  },
  {
    id: 'australia',
    country: 'Australia',
    statutes: 'Corporations Act 2001 · Evidence Act 1995 · Australian Consumer Law',
    courts: 'High Court of Australia, Federal Court, NSW Supreme Commercial List',
    plannedConnectors: 'AustLII & Commonwealth Courts Portal (Configurable External Connector)',
  },
  {
    id: 'uae',
    country: 'UAE (DIFC / ADGM)',
    statutes: 'DIFC Contract & Arbitration Laws · ADGM Common Law Framework',
    courts: 'DIFC Courts, ADGM Courts, DIAC',
    plannedConnectors: 'DIFC eRegistry Sync (Configurable External Connector)',
  },
];

export const JURISDICTIONS = [
  'United States (Federal / SCOTUS)',
  'United States (Delaware Chancery / State)',
  'India (Supreme Court / High Courts)',
  'India (NCLT / IBC / Tribunals)',
  'United Kingdom (Commercial Court / Supreme Court)',
  'Canada (Federal / Ontario Commercial List)',
  'European Union (Germany / France / CJEU)',
  'Singapore (SIAC / SICC)',
  'Australia (Federal / High Court)',
  'United Arab Emirates (DIFC / ADGM)',
  'Cross-Border / International Arbitration',
];

export const CASE_CATEGORY_LABELS: Record<CaseCategory, string> = {
  corporate_ma: 'Corporate & M&A Disputes',
  antitrust: 'Antitrust & Competition',
  ip_patent: 'IP, Patent & Trade Secrets',
  constitutional_writ: 'Constitutional & Writ Petitions',
  insolvency_ibc: 'Insolvency, Restructuring & IBC',
  arbitration: 'International Commercial Arbitration',
  securities_fraud: 'Securities & Financial Fraud',
  criminal_defense: 'White-Collar & Criminal Defense',
  other: 'Complex Commercial & Other',
};

export const HEARING_TYPE_LABELS: Record<HearingType, string> = {
  initial_appearance: 'Initial Appearance / Mentioning',
  motion_hearing: 'Dispositive Motion Hearing',
  evidentiary_hearing: 'Evidentiary & Witness Hearing',
  oral_argument: 'Appellate / Supreme Court Oral Argument',
  arbitration_tribunal: 'Arbitral Tribunal Merits Hearing',
  bail_writ_hearing: 'Writ / Emergency Injunction Hearing',
  trial: 'Full Merits Trial',
  sentencing: 'Damages / Sentencing Phase',
};

export const CONSULTATION_TYPE_LABELS: Record<ConsultationType, string> = {
  court_hearing_prep: 'Court Hearing Consultation & Prep',
  full_retainer: 'Full Litigation Retainer',
  case_merits_review: 'Complex Case Merits Review',
  cross_border_advisory: 'Cross-Border Strategy Advisory',
};

// Synchronized with firebase-blueprint.json bounds
export const FIELD_LIMITS = {
  fullNameMax: 120,
  barNumberMax: 60,
  barNumberRegex: /^[A-Za-z0-9\-/.\s]+$/,
  barAssociationMax: 140,
  jurisdictionMax: 80,
  primaryCourtMax: 140,
  firmNameMax: 140,
  bioMax: 800,
  titleMax: 200,
  docketMax: 80,
  courtNameMax: 160,
  opposingPartyMax: 160,
  summaryMax: 4000,
  aiBriefMax: 12000,
  consultationNotesMax: 6000,
  matterSummaryMax: 2500,
  lawyerResponseNoteMax: 2000,
  messageBodyMax: 3000,
};

export function formatCurrencyUsd(amount: number): string {
  if (!Number.isFinite(amount)) return '$0';
  if (amount >= 1_000_000_000) {
    return `$${(amount / 1_000_000_000).toFixed(2)}B`;
  }
  if (amount >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(2)}M`;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}
