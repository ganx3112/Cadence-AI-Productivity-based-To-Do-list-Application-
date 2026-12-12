import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={i}
          className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-xs text-[var(--accent)]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return <strong key={i} className="font-semibold text-[var(--text-primary)]">{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return <em key={i}>{tok.slice(1, -1)}</em>;
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

type MarkdownBlock =
  | { kind: 'code'; language: string; code: string }
  | { kind: 'text'; lines: string[] };

function splitMarkdownBlocks(content: string): MarkdownBlock[] {
  const rawLines = content.split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];
  let textLines: string[] = [];
  let inCode = false;
  let codeLang = '';
  let codeLines: string[] = [];

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!inCode && trimmed.startsWith('```')) {
      if (textLines.length > 0) {
        blocks.push({ kind: 'text', lines: textLines });
        textLines = [];
      }
      inCode = true;
      codeLang = trimmed.slice(3).trim();
      codeLines = [];
    } else if (inCode && trimmed === '```') {
      blocks.push({ kind: 'code', language: codeLang, code: codeLines.join('\n') });
      inCode = false;
      codeLang = '';
      codeLines = [];
    } else if (inCode) {
      codeLines.push(line);
    } else {
      textLines.push(line);
    }
  }

  if (inCode) {
    // Gracefully close unclosed fenced code block
    blocks.push({ kind: 'code', language: codeLang, code: codeLines.join('\n') });
  } else if (textLines.length > 0) {
    blocks.push({ kind: 'text', lines: textLines });
  }

  return blocks;
}

export const MarkdownPreview: React.FC<{ content: string; className?: string }> = ({
  content,
  className = '',
}) => {
  if (!content.trim()) {
    return <p className="text-xs italic text-[var(--text-muted)]">No notes yet.</p>;
  }

  const blocks = splitMarkdownBlocks(content);

  return (
    <div className={`space-y-1.5 text-sm leading-relaxed text-[var(--text-secondary)] ${className}`}>
      {blocks.map((block, blockIdx) => {
        if (block.kind === 'code') {
          return (
            <div
              key={`code-${blockIdx}`}
              className="my-2 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-slate-950 text-slate-100"
            >
              {block.language && (
                <div className="border-b border-slate-800 bg-slate-900/90 px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-wide text-slate-400">
                  {block.language}
                </div>
              )}
              <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed">
                <code>{block.code}</code>
              </pre>
            </div>
          );
        }

        return (
          <React.Fragment key={`text-${blockIdx}`}>
            {block.lines.map((line, idx) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={idx} className="h-1" />;
              if (trimmed.startsWith('### ')) {
                return (
                  <h4 key={idx} className="text-sm font-semibold text-[var(--text-primary)]">
                    {renderInline(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
                return (
                  <h3 key={idx} className="text-base font-semibold text-[var(--text-primary)]">
                    {renderInline(trimmed.replace(/^#{1,2}\s+/, ''))}
                  </h3>
                );
              }
              if (/^[-*•]\s+/.test(trimmed)) {
                return (
                  <div key={idx} className="flex items-start gap-2 pl-1">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>{renderInline(trimmed.replace(/^[-*•]\s+/, ''))}</span>
                  </div>
                );
              }
              const numberedMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
              if (numberedMatch) {
                return (
                  <div key={idx} className="flex items-start gap-2 pl-1">
                    <span className="shrink-0 font-semibold text-[var(--accent)]">
                      {numberedMatch[1]}.
                    </span>
                    <span>{renderInline(numberedMatch[2])}</span>
                  </div>
                );
              }
              return <p key={idx}>{renderInline(line)}</p>;
            })}
          </React.Fragment>
        );
      })}
    </div>
  );
};
