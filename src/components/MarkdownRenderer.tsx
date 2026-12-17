import React from 'react';
import { ExternalLink } from 'lucide-react';
import type { GroundingSource } from '../types/legal';

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MarkdownRenderer({
  content,
  sources = [],
}: {
  content: string;
  sources?: GroundingSource[];
}) {
  if (!content.trim()) return null;

  const lines = content.split('\n');

  return (
    <div className="space-y-3 text-sm leading-relaxed text-slate-700">
      {lines.map((rawLine, index) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={index} className="h-1" />;
        }
        if (line.startsWith('### ')) {
          return (
            <h4 key={index} className="text-sm font-semibold text-slate-900 pt-2">
              {renderInlineBold(line.slice(4))}
            </h4>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h3 key={index} className="text-base font-semibold text-slate-900 pt-3 border-t border-slate-100">
              {renderInlineBold(line.slice(3))}
            </h3>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h2 key={index} className="font-display text-lg font-semibold text-slate-900 pt-2">
              {renderInlineBold(line.slice(2))}
            </h2>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={index} className="flex items-start gap-2.5 pl-1">
              <span className="text-slate-400 select-none mt-0.5">•</span>
              <span className="flex-1">{renderInlineBold(line.slice(2))}</span>
            </div>
          );
        }
        const numberedMatch = line.match(/^(\d+\.)\s+(.*)$/);
        if (numberedMatch) {
          return (
            <div key={index} className="flex items-start gap-2.5 pl-1">
              <span className="font-mono text-xs font-medium text-slate-500 mt-0.5 tabular-nums">
                {numberedMatch[1]}
              </span>
              <span className="flex-1">{renderInlineBold(numberedMatch[2])}</span>
            </div>
          );
        }
        return <p key={index}>{renderInlineBold(line)}</p>;
      })}

      {sources.length > 0 && (
        <div className="pt-4 mt-4 border-t border-slate-200">
          <div className="text-xs font-semibold text-slate-900 mb-2">
            Verified Grounding Authorities & Sources
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {sources.map((src, idx) =>
              isSafeHttpUrl(src.uri) ? (
                <a
                  key={idx}
                  href={src.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  <span className="truncate">{src.title}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </a>
              ) : null
            )}
          </div>
        </div>
      )}
    </div>
  );
}
