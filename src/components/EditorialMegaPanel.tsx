import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowUpRight, X } from 'lucide-react';
import type { ActiveSection } from '../types/legal';

export type MegaMenuTab = 'platform' | 'jurisdictions' | 'counsel' | null;

interface EditorialMegaPanelProps {
  activeMenu: MegaMenuTab;
  onClose: () => void;
  onNavigate: (section: ActiveSection) => void;
  verifiedLawyerCount: number;
}

export function EditorialMegaPanel({
  activeMenu,
  onClose,
  onNavigate,
  verifiedLawyerCount,
}: EditorialMegaPanelProps) {
  function jump(section: ActiveSection) {
    onNavigate(section);
    onClose();
  }

  return (
    <AnimatePresence>
      {activeMenu && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="bg-stone-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-sm"
        >
          <div className="max-w-[1440px] mx-auto px-6 py-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            {/* Column 1 */}
            <div className="md:col-span-4 space-y-5 md:border-r md:border-slate-200 dark:md:border-slate-800 md:pr-8">
              <button
                type="button"
                onClick={() => jump('intelligence')}
                className="block text-left group cursor-pointer"
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-white group-hover:underline">
                  Legal Intelligence OS · 6-Stage Hybrid RAG
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Structure-aware chunking, BM25 + vector RRF, Stage 6 cite-verification gate,
                  Legora-style Tabular Review &amp; 20 Agents.
                </p>
              </button>

              <button
                type="button"
                onClick={() => jump('twin')}
                className="block text-left group cursor-pointer"
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-white group-hover:underline">
                  Legal Digital Twin &amp; Evidence Network
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Living case state synchronization, counterfactual What-If simulations, custody hashes,
                  and GraphRAG entity networks.
                </p>
              </button>

              <button
                type="button"
                onClick={() => jump('hearings')}
                className="block text-left group cursor-pointer"
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-white group-hover:underline">
                  Courtroom Intelligence OS &amp; Oral Podium
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Timed speech rehearsal, judicial bench drills, cross-examination &amp; BSA/FRE
                  objection checklists.
                </p>
              </button>
            </div>

            {/* Column 2 */}
            <div className="md:col-span-4 space-y-5 md:border-r md:border-slate-200 dark:md:border-slate-800 md:pr-8">
              <button
                type="button"
                onClick={() => jump('directory')}
                className="block text-left group cursor-pointer"
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-white group-hover:underline">
                  Verified Lawyer Exchange ({verifiedLawyerCount} Enrolled)
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Strict Bar verification gate with zero dummy profiles, audited client-counsel
                  messaging, and side-by-side comparison.
                </p>
              </button>

              <button
                type="button"
                onClick={() => jump('contracts')}
                className="block text-left group cursor-pointer"
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-white group-hover:underline">
                  Contract Superengine &amp; Corporate CCLO OS
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Contract risk audits, version diffs, hidden obligation alerts, and AI Chief
                  Corporate Legal Officer monitoring.
                </p>
              </button>

              <button
                type="button"
                onClick={() => jump('jurisdictions')}
                className="block text-left group cursor-pointer"
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-white group-hover:underline">
                  10+ Global Jurisdictions &amp; Workflows
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  India (BNS/BNSS/BSA 2023), USA, UK, Canada, EU, Singapore, Australia &amp;
                  human-gated autonomous workflows.
                </p>
              </button>
            </div>

            {/* Column 3: High-Contrast Featured Card */}
            <div className="md:col-span-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Featured Architecture
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close navigation panel"
                  className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => jump('comparison')}
                className="w-full text-left group cursor-pointer"
              >
                <div className="bg-neutral-950 text-white rounded-xl p-6 text-center space-y-2 border border-neutral-800 group-hover:bg-neutral-900 transition-colors">
                  <div className="text-[11px] text-neutral-400">LexSovereign OS</div>
                  <div className="font-display text-4xl font-semibold tracking-tight">
                    5 Connected OS
                  </div>
                  <div className="text-[11px] text-neutral-400 tracking-wide">
                    RAG CORE · DIGITAL TWIN · EVIDENCE GRAPH · 20 AGENTS
                  </div>
                </div>
                <div className="mt-3 flex items-start justify-between gap-2">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100 leading-snug group-hover:underline">
                    Engineered Beyond Harvey AI &amp; Legora with 4-Tier Confidentiality Routing &amp;
                    Draft-Until-Verified Citation Gate
                  </p>
                  <ArrowUpRight className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                </div>
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
