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
 * AI 解读正文渲染（三级视觉层次清晰区分）：
 * 1. `**【小标题】**` → 章节大标题 + 底部细分割线
 * 2. `盘面依据：...` → 浅灰胶囊「盘面依据」+ 辅助说明文字
 * 3. `白话解读：...` → 独立圆角浅色卡片 + 实心主题胶囊「白话解读」+ 深色加粗正文
 */
export default function AiContent({ text, streaming, size = 'sm' }: AiContentProps) {
  const blocks = parseAiMarkdown(text);
  const body = size === 'md' ? 'text-[15.5px] leading-[1.85]' : 'text-[14.5px] leading-[1.8]';
  const basisBody = size === 'md' ? 'text-[14px] leading-[1.75]' : 'text-[13.5px] leading-[1.7]';

  return (
    <div className="space-y-1.5">
      {blocks.map((block, i) => {
        if (block.kind === 'blank') return <div key={i} className="h-1.5" />;

        if (block.kind === 'section') {
          return (
            <div
              key={i}
              className="mt-6 first:mt-0 mb-2 pb-1.5 flex items-center gap-2"
              style={{ borderBottom: '1px solid var(--bdr-med)' }}
            >
              <span className="text-[12px]" style={{ color: 'var(--ac)' }} aria-hidden>◆</span>
              <span className="text-[15.5px] font-bold tracking-wide" style={{ color: 'var(--tx-0)' }}>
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

        if (block.kind === 'basis') {
          return (
            <div key={i} className={`mt-2 ${basisBody}`} style={{ color: 'var(--tx-2)' }}>
              <span
                className="mr-2 inline-flex items-center rounded px-1.5 py-0.5 text-[11.5px] font-semibold align-baseline"
                style={{
                  background: 'var(--bg-1)',
                  border: '1px solid var(--bdr-med)',
                  color: 'var(--tx-1)',
                }}
              >
                盘面依据
              </span>
              {block.spans.map((s, j) =>
                s.bold
                  ? <strong key={j} className="font-semibold" style={{ color: 'var(--tx-0)' }}>{s.text}</strong>
                  : <span key={j}>{s.text}</span>,
              )}
            </div>
          );
        }

        if (block.kind === 'plain') {
          return (
            <div
              key={i}
              className={`mt-1.5 mb-3 rounded-xl px-4 py-3 ${body}`}
              style={{
                background: 'var(--ac-bg)',
                border: '1px solid var(--ac-bdr)',
                color: 'var(--tx-0)',
                fontWeight: 500,
              }}
            >
              <span
                className="mr-2 inline-flex items-center rounded-md px-2 py-0.5 text-[11.5px] font-bold tracking-wide align-baseline"
                style={{
                  background: 'var(--ac)',
                  color: '#FFFFFF',
                }}
              >
                白话解读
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
          <p key={i} className={body} style={{ color: 'var(--tx-1)' }}>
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
