'use client';
import { parseAiMarkdown } from '@/lib/ai/markdown-lite';

interface AiContentProps {
  text: string;
  /** 流式输出中：末尾显示光标 */
  streaming?: boolean;
  /** 正文字号：sm 用于侧栏，md 用于整页阅读 */
  size?: 'sm' | 'md';
}

/**
 * AI 解读正文渲染。
 * - `**【小标题】**` → 主题色小标题
 * - `白话解读：...` → 独立换行、左侧强调线与深色加粗文字凸显
 * - `**加粗**` → 高亮文字
 */
export default function AiContent({ text, streaming, size = 'sm' }: AiContentProps) {
  const blocks = parseAiMarkdown(text);
  const body = size === 'md' ? 'text-[15.5px] leading-[1.85]' : 'text-[14.5px] leading-[1.8]';

  return (
    <div className="space-y-1.5">
      {blocks.map((block, i) => {
        if (block.kind === 'blank') return <div key={i} className="h-2" />;

        if (block.kind === 'section') {
          return (
            <div key={i} className="pt-5 pb-0.5 first:pt-0 flex items-center gap-2.5">
              <span
                className="h-4 w-[3px] rounded-full"
                style={{ background: 'linear-gradient(180deg, var(--ac-hi), var(--ac-dim))' }}
              />
              <span className="text-[14px] font-bold tracking-wide" style={{ color: 'var(--ac)' }}>
                {block.title}
              </span>
            </div>
          );
        }

        if (block.kind === 'heading') {
          return (
            <div
              key={i}
              className={
                block.level === 1
                  ? 'text-[17px] font-bold pt-3'
                  : block.level === 2
                    ? 'text-[15.5px] font-bold pt-2.5'
                    : 'text-[14.5px] font-semibold pt-2'
              }
              style={{ color: 'var(--tx-0)' }}
            >
              {block.text}
            </div>
          );
        }

        if (block.kind === 'plain') {
          return (
            <div
              key={i}
              className={`my-1.5 rounded-r-lg px-3.5 py-2 ${body}`}
              style={{
                background: 'var(--bg-1)',
                borderLeft: '3px solid var(--ac)',
                color: 'var(--tx-0)',
                fontWeight: 500,
              }}
            >
              <span className="mr-1.5 font-bold" style={{ color: 'var(--ac)' }}>
                白话解读：
              </span>
              {block.spans.map((s, j) =>
                s.bold
                  ? <strong key={j} className="font-bold" style={{ color: 'var(--tx-0)' }}>{s.text}</strong>
                  : <span key={j}>{s.text}</span>,
              )}
            </div>
          );
        }

        if (block.kind === 'bullet') {
          return (
            <div key={i} className={`flex gap-2.5 ${body}`} style={{ color: 'var(--tx-1)' }}>
              {block.num ? (
                <span
                  className="mt-0.5 inline-flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full text-[11.5px] font-bold"
                  style={{ background: 'var(--ac-bg)', color: 'var(--ac)', border: '1px solid var(--ac-bdr)' }}
                >
                  {block.num}
                </span>
              ) : (
                <span className="mt-[11px] h-1.5 w-1.5 flex-shrink-0 rounded-full" style={{ background: 'var(--ac)' }} />
              )}
              <span>
                {block.spans.map((s, j) =>
                  s.bold
                    ? <strong key={j} className="font-semibold" style={{ color: 'var(--tx-0)' }}>{s.text}</strong>
                    : <span key={j}>{s.text}</span>,
                )}
              </span>
            </div>
          );
        }

        return (
          <p key={i} className={body} style={{ color: 'var(--tx-2)' }}>
            {block.spans.map((s, j) =>
              s.bold
                ? <strong key={j} className="font-semibold" style={{ color: 'var(--tx-0)' }}>{s.text}</strong>
                : <span key={j}>{s.text}</span>,
            )}
          </p>
        );
      })}

      {streaming && (
        <span
          className="inline-block h-4 w-1.5 animate-pulse rounded-sm align-middle"
          style={{ background: 'var(--ac)', opacity: 0.75 }}
        />
      )}
    </div>
  );
}
