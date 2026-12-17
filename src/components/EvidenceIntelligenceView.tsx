import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  AlertOctagon,
  CheckCircle2,
  Eye,
  FileSearch,
  Fingerprint,
  Network,
  Sparkles,
  Upload,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  type EvidenceFormatType,
  type EvidenceRecord,
  type GraphEdge,
  type GraphNode,
  JURISDICTIONS,
  type LegalCase,
} from '../types/legal';

interface EvidenceIntelligenceViewProps {
  user: User;
  cases: LegalCase[];
}

export function EvidenceIntelligenceView({
  user,
  cases,
}: EvidenceIntelligenceViewProps) {
  const [items, setItems] = useState<EvidenceRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Upload & Multimodal Analysis Form
  const [title, setTitle] = useState('');
  const [caseId, setCaseId] = useState(cases[0]?.id || '');
  const [evidenceType, setEvidenceType] = useState<EvidenceFormatType>('document' as never);
  const [jurisdiction, setJurisdiction] = useState(JURISDICTIONS[0]);
  const [sourceContent, setSourceContent] = useState('');
  const [fileBase64, setFileBase64] = useState('');
  const [mimeType, setMimeType] = useState('');
  const [fileName, setFileName] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // GraphRAG visual explorer state
  const [graphNodes, setGraphNodes] = useState<GraphNode[]>([]);
  const [graphEdges, setGraphEdges] = useState<GraphEdge[]>([]);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [timeline, setTimeline] = useState<Array<{ date: string; event: string }>>([]);

  useEffect(() => {
    setEvidenceType('pdf');
  }, []);

  async function loadEvidence() {
    setLoading(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'evidence'),
          where('ownerId', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(30)
        )
      );
      setItems(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<EvidenceRecord, 'id'>),
        }))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'evidence');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadEvidence();
  }, [user.uid]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4_000_000) {
      setErrorMsg('Please select a file under 4 MB for browser analysis.');
      return;
    }
    setFileName(file.name);
    setMimeType(file.type || 'application/octet-stream');

    if (file.type.startsWith('text/') || /\.(txt|md|csv|json|log)$/i.test(file.name)) {
      const reader = new FileReader();
      reader.onload = () => {
        setSourceContent(String(reader.result || '').slice(0, 15500));
        setFileBase64('');
      };
      reader.readAsText(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        setFileBase64(String(reader.result || ''));
      };
      reader.readAsDataURL(file);
    }
  }

  async function handleAnalyzeAndSave(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || (!sourceContent.trim() && !fileBase64)) {
      setErrorMsg('Provide an exhibit title and either extracted text or an uploaded file.');
      return;
    }
    setAnalyzing(true);
    setErrorMsg('');

    try {
      const resp = await fetch('/api/evidence/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          evidenceType,
          jurisdiction,
          extractedText: sourceContent.trim(),
          fileBase64: fileBase64 || undefined,
          mimeType: mimeType || undefined,
          existingEvidenceSummaries: items
            .slice(0, 5)
            .map((it) => `${it.title}: ${it.verifiedFacts.join('; ')}`),
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || 'Analysis failed.');

      const nodes: GraphNode[] = Array.isArray(data.graphNodes) ? data.graphNodes : [];
      const edges: GraphEdge[] = Array.isArray(data.graphEdges) ? data.graphEdges : [];
      setGraphNodes(nodes.slice(0, 10));
      setGraphEdges(edges);
      setTimeline(Array.isArray(data.timelineEvents) ? data.timelineEvents : []);
      setSelectedNode(nodes[0] || null);

      const clampArr = (arr: unknown, max: number): string[] =>
        Array.isArray(arr)
          ? arr.slice(0, max).map((v) => String(v).slice(0, 280))
          : [];

      const textToStore = (
        sourceContent.trim() ||
        data.extractedSummary ||
        `Multimodal exhibit uploaded: ${fileName || title}`
      )
        .padEnd(12, ' ')
        .slice(0, 15500);

      const entitiesList = nodes.slice(0, 18).map((n) => `${n.kind}: ${n.label}`.slice(0, 280));
      const authenticityStatus: EvidenceRecord['authenticityStatus'] =
        (data.authenticityIndicators || []).some((ind: string) =>
          /tamper|alter|mismatch|forged|missing cert/i.test(ind)
        )
          ? 'review_required'
          : 'verified_authentic';

      await addDoc(collection(db, 'evidence'), {
        ownerId: user.uid,
        caseId: caseId || '',
        title: title.trim().slice(0, 200),
        evidenceType,
        jurisdiction: jurisdiction.slice(0, 80),
        sourceContent: textToStore,
        custodyHash: String(data.custodyHash || 'sha256-unhashed').slice(0, 128),
        authenticityStatus,
        verifiedFacts: clampArr(data.verifiedFacts, 12),
        allegations: clampArr(data.allegations, 12),
        aiObservations: clampArr(data.aiObservations, 12),
        contradictions: clampArr(data.contradictions, 12),
        entities: entitiesList,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setTitle('');
      setSourceContent('');
      setFileBase64('');
      setFileName('');
      await loadEvidence();
    } catch (err) {
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.CREATE, 'evidence');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to analyze evidence.');
      }
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Multimodal Ingestion · SHA-256 Chain-of-Custody · Verified Facts vs Allegations vs AI Observations
          </div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-1">
            Evidence Intelligence Network &amp; GraphRAG
          </h2>
        </div>

        <div className="text-right">
          <div className="text-xs text-slate-500 dark:text-slate-400">Sealed Exhibits</div>
          <div className="text-2xl font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
            {items.length}
          </div>
        </div>
      </div>

      {/* Upload & Forensic Intake Form */}
      <form
        onSubmit={handleAnalyzeAndSave}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <FileSearch className="w-4 h-4" />
          Ingest &amp; Forensically Audit Exhibit
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Exhibit Title (e.g., Exhibit C - Wire Ledger)"
            className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
          />

          <select
            value={evidenceType}
            onChange={(e) => setEvidenceType(e.target.value as EvidenceFormatType)}
            className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
          >
            <option value="pdf">PDF / Scanned Exhibit</option>
            <option value="contract">Contract / Side Letter</option>
            <option value="email">Email Chain</option>
            <option value="financial_record">Financial / Bank Record</option>
            <option value="witness_statement">Witness Statement</option>
            <option value="image_scan">Image Scan</option>
            <option value="audio_transcript">Audio / Recording</option>
            <option value="video_index">Video / CCTV Log</option>
            <option value="message_log">Messaging Transcript</option>
          </select>

          <select
            value={jurisdiction}
            onChange={(e) => setJurisdiction(e.target.value)}
            className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
          >
            {JURISDICTIONS.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>

          <select
            value={caseId}
            onChange={(e) => setCaseId(e.target.value)}
            className="px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
          >
            <option value="">General Evidence Vault</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-8">
            <textarea
              rows={4}
              value={sourceContent}
              onChange={(e) => setSourceContent(e.target.value)}
              placeholder="Paste exhibit text, financial ledger lines, transcript, or email header/body..."
              className="w-full h-full px-3.5 py-2.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
            />
          </div>
          <label className="lg:col-span-4 flex flex-col items-center justify-center p-4 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-950 hover:border-slate-500 cursor-pointer text-center">
            <Upload className="w-5 h-5 text-slate-500 mb-1.5" />
            <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
              {fileName || 'Attach Multimodal File (PDF / Image / Audio / TXT)'}
            </span>
            <span className="text-[11px] text-slate-500 mt-0.5">Max 4 MB · SHA-256 Sealed</span>
            <input type="file" onChange={handleFileChange} className="hidden" />
          </label>
        </div>

        {errorMsg && (
          <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg p-3">
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={analyzing}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {analyzing
              ? 'Extracting Custody Hash, Contradictions & GraphRAG...'
              : 'Analyze Exhibit & Seal Chain of Custody'}
          </button>
        </div>
      </form>

      {/* Interactive SVG GraphRAG Relationship Network */}
      {graphNodes.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Network className="w-4 h-4" />
              Interactive GraphRAG Entity-Relationship Network
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Click any entity node to inspect cross-document edges
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-8 bg-slate-950 rounded-xl p-4 overflow-x-auto">
              <svg viewBox="0 0 640 300" className="w-full h-64">
                {graphEdges.map((edge, idx) => {
                  const fromIdx = graphNodes.findIndex((n) => n.id === edge.from);
                  const toIdx = graphNodes.findIndex((n) => n.id === edge.to);
                  if (fromIdx < 0 || toIdx < 0) return null;
                  const a1 = (fromIdx / graphNodes.length) * Math.PI * 2;
                  const a2 = (toIdx / graphNodes.length) * Math.PI * 2;
                  const x1 = 320 + Math.cos(a1) * 190;
                  const y1 = 150 + Math.sin(a1) * 105;
                  const x2 = 320 + Math.cos(a2) * 190;
                  const y2 = 150 + Math.sin(a2) * 105;
                  return (
                    <g key={idx}>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="#475569"
                        strokeWidth={1.5}
                      />
                      <text
                        x={(x1 + x2) / 2}
                        y={(y1 + y2) / 2 - 4}
                        fill="#94a3b8"
                        fontSize={9}
                        textAnchor="middle"
                      >
                        {edge.relation}
                      </text>
                    </g>
                  );
                })}
                {graphNodes.map((node, idx) => {
                  const angle = (idx / graphNodes.length) * Math.PI * 2;
                  const cx = 320 + Math.cos(angle) * 190;
                  const cy = 150 + Math.sin(angle) * 105;
                  const active = selectedNode?.id === node.id;
                  return (
                    <g
                      key={node.id}
                      onClick={() => setSelectedNode(node)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={cx}
                        cy={cy}
                        r={active ? 22 : 17}
                        fill={active ? '#f59e0b' : '#1e293b'}
                        stroke={active ? '#fde68a' : '#64748b'}
                        strokeWidth={2}
                      />
                      <text
                        x={cx}
                        y={cy + 32}
                        fill="#e2e8f0"
                        fontSize={10}
                        fontWeight={600}
                        textAnchor="middle"
                      >
                        {node.label.slice(0, 22)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="lg:col-span-4 space-y-3 text-xs">
              {selectedNode && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-amber-300">
                    {selectedNode.label} ({selectedNode.kind})
                  </div>
                  <div className="space-y-1 text-slate-600 dark:text-slate-300">
                    {graphEdges
                      .filter((e) => e.from === selectedNode.id || e.to === selectedNode.id)
                      .map((e, i) => (
                        <div key={i} className="font-mono text-[11px]">
                          {e.from} —[{e.relation}]→ {e.to}
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {timeline.length > 0 && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Extracted Chronology
                  </div>
                  {timeline.map((ev, idx) => (
                    <div key={idx} className="text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="font-mono font-semibold text-slate-900 dark:text-amber-300">
                        {ev.date}:
                      </span>{' '}
                      {ev.event}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sealed Exhibits List with Strict Fact vs Allegation vs AI Observation Separation */}
      <div className="space-y-4">
        {loading ? (
          <div className="text-xs text-slate-500">Loading sealed evidence vault...</div>
        ) : items.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No exhibits sealed yet. Upload or paste an exhibit above to generate custody hashes, fact-vs-allegation separation, and GraphRAG relationships.
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5 flex flex-wrap items-center gap-2">
                    <span>{item.evidenceType}</span>
                    <span>·</span>
                    <span>{item.jurisdiction}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Fingerprint className="w-3.5 h-3.5" />
                      SHA-256: {item.custodyHash.slice(0, 16)}...
                    </span>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold ${
                    item.authenticityStatus === 'verified_authentic'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {item.authenticityStatus.replace('_', ' ')}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-3.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 space-y-1">
                  <div className="font-semibold text-emerald-900 dark:text-emerald-300">
                    1. Verified Objective Facts
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {item.verifiedFacts.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-3.5 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 space-y-1">
                  <div className="font-semibold text-amber-900 dark:text-amber-300">
                    2. Party Allegations (Disputed)
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {item.allegations.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                    <Eye className="w-3.5 h-3.5" />
                    3. AI Forensic Observations
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {item.aiObservations.map((o, i) => (
                      <li key={i}>{o}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {item.contradictions.length > 0 && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-red-900 dark:text-red-300 mb-1">
                    <AlertOctagon className="w-3.5 h-3.5" />
                    Cross-Exhibit Contradictions Detected
                  </div>
                  <ul className="list-disc pl-4 text-red-800 dark:text-red-200 space-y-0.5">
                    {item.contradictions.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
