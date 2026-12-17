import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Copy,
  Check,
  MessageSquareText,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type { GroundingSource } from '../types/legal';
import { MarkdownRenderer } from './MarkdownRenderer';

export interface AssistantMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  sources?: GroundingSource[];
}

interface LegalAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  prefillPrompt?: string;
  workspaceContext: {
    activeSection: string;
    role: string;
    caseCount: number;
    lawyerCount: number;
    activeCaseSummary?: string;
  };
}

const SOLVER_SHORTCUTS = [
  {
    label: 'Jurisdictional Conflict Solver',
    prompt:
      'Analyze parallel litigation risk between U.S. Federal Court and Indian High Court / NCLT, including anti-suit injunctions and New York Convention enforcement.',
  },
  {
    label: 'India BNS / BNSS / BSA 2023 Check',
    prompt:
      'Provide a precise statutory crosswalk between legacy IPC/CrPC/IEA provisions and BNS/BNSS/BSA 2023 for corporate fraud, electronic evidence admissibility, and white-collar bail.',
  },
  {
    label: 'Emergency Asset-Freeze Strategy',
    prompt:
      'Compare standards and immediate filing steps for an ex parte TRO / Rule 65 freeze in Delaware or SDNY versus Order XXXVIII Rule 5 CPC / Section 9 Arbitration Act interim relief in India.',
  },
  {
    label: 'Oral Argument Tough Questions',
    prompt:
      'Anticipate the 5 hardest questions an appellate bench will ask on standing, damages causation, and dispositive motions, and give crisp 30-second courtroom answers.',
  },
];

export function LegalAssistantDrawer({
  open,
  onClose,
  prefillPrompt,
  workspaceContext,
}: LegalAssistantDrawerProps) {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefillPrompt && open) {
      setInput(prefillPrompt);
    }
  }, [prefillPrompt, open]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  async function sendMessage(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    setError('');

    try {
      const resp = await fetch('/api/legal/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          workspaceContext,
        }),
      });
      const data = (await resp.json()) as {
        reply?: string;
        sources?: GroundingSource[];
        error?: string;
      };
      if (!resp.ok || data.error) {
        throw new Error(data.error || 'Assistant could not complete your request.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.reply || '',
          sources: data.sources || [],
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setLoading(false);
    }
  }

  function handleCopy(id: string, text: string) {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/35"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-2xl bg-white border-l border-slate-200 h-full flex flex-col shadow-xl"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-950 text-white">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-slate-300" />
                  <h2 className="font-display text-lg font-semibold">
                    LexSovereign AI Counsel Assistant
                  </h2>
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Context: {workspaceContext.activeSection} · Live Grounded XHIGH Reasoning
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setError('');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-300 hover:text-white border border-slate-700 rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close AI Legal Assistant"
                  className="p-2 text-slate-300 hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-slate-50">
              {messages.length === 0 ? (
                <div className="space-y-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <MessageSquareText className="w-4 h-4 text-slate-700" />
                      <span>Solve Any Legal, Procedural, or Courtroom Problem</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Ask about multi-billion-dollar disputes, U.S. Federal/State or Indian
                      Supreme Court &amp; BNS/BNSS/BSA 2023 rules, emergency injunctions, contract
                      redlines, hearing rebuttals, or lawyer verification requirements.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-700">
                      Instant Problem-Solving Workflows
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {SOLVER_SHORTCUTS.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => void sendMessage(item.prompt)}
                          className="text-left p-3.5 bg-white border border-slate-200 rounded-xl hover:border-slate-900 transition-colors cursor-pointer space-y-1"
                        >
                          <div className="text-xs font-semibold text-slate-900">
                            {item.label}
                          </div>
                          <div className="text-xs text-slate-500 line-clamp-2">
                            {item.prompt}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-xl border p-4 ${
                      msg.role === 'user'
                        ? 'bg-slate-900 text-white border-slate-900 ml-8'
                        : 'bg-white text-slate-900 border-slate-200 mr-4'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span
                        className={`text-xs font-semibold ${
                          msg.role === 'user' ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {msg.role === 'user' ? 'Counsel / Client Inquiry' : 'LexSovereign AI Counsel'}
                      </span>
                      {msg.role === 'model' && (
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.text)}
                          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          {copiedId === msg.id ? (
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
                      )}
                    </div>

                    {msg.role === 'user' ? (
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                    ) : (
                      <MarkdownRenderer content={msg.text} sources={msg.sources || []} />
                    )}
                  </div>
                ))
              )}

              {loading && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-600 mr-4">
                  Synthesizing multi-jurisdictional authorities and grounded solution...
                </div>
              )}

              {error && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="p-4 bg-white border-t border-slate-200 flex items-end gap-2"
            >
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage(input);
                  }
                }}
                placeholder="Describe any legal, procedural, contract, or courtroom issue..."
                className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                Solve
              </button>
            </form>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
