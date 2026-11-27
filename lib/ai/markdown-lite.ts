/**
 * AI 输出的轻量排版解析。
 *
 * 模型按提示词返回的格式固定为：
 *   **【小标题】**
 *   盘面依据：...
 *   **白话解读**：...（若模型偶发写在同一行，这里也会自动拆成独立段落）
 *   - 列表项 / 1. 编号项
 */

export interface InlineSpan {
  text: string;
  bold: boolean;
}

export type AiBlock =
  | { kind: 'section'; title: string }
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'bullet'; spans: InlineSpan[]; num?: string }
  | { kind: 'basis'; spans: InlineSpan[] }
  | { kind: 'plain'; spans: InlineSpan[] }
  | { kind: 'text'; spans: InlineSpan[] }
  | { kind: 'blank' };

/** 把 `**加粗**` 切成普通片段与加粗片段，同时清理不成对的多余 `**` */
function splitInline(line: string): InlineSpan[] {
  const spans: InlineSpan[] = [];
  const parts = line.split(/\*\*(.+?)\*\*/g);
  parts.forEach((part, i) => {
    const cleaned = i % 2 === 1 ? part : part.replace(/\*\*/g, '');
    if (!cleaned) return;
    spans.push({ text: cleaned, bold: i % 2 === 1 });
  });
  return spans.length > 0 ? spans : [{ text: line.replace(/\*\*/g, ''), bold: false }];
}

const PLAIN_PREFIX_RE = /^(?:[-*·]\s+|\d+[.、]\s+)?(?:\*\*)?白话解读(?:\*\*)?[：:—–-]+\s*(.*)$/;
const BASIS_PREFIX_RE = /^(?:[-*·]\s+|\d+[.、]\s+)?(?:\*\*)?盘面依据(?:\*\*)?[：:—–-]+\s*(.*)$/;
const INLINE_PLAIN_SPLIT_RE = /\s*(?=(?:\*\*)?白话解读(?:\*\*)?[：:—–-]+)/;

function pushContentLine(trimmed: string, blocks: AiBlock[]): void {
  if (!trimmed) return;

  // 若一行中同时包含前面的依据与后面的「白话解读」，自动拆成两段，保证白话解读另起一行
  const segments = trimmed.split(INLINE_PLAIN_SPLIT_RE).map(s => s.trim()).filter(Boolean);
  if (segments.length > 1) {
    for (const seg of segments) {
      pushContentLine(seg, blocks);
    }
    return;
  }

  // 独立「白话解读」行
  const plainMatch = trimmed.match(PLAIN_PREFIX_RE);
  if (plainMatch) {
    const body = plainMatch[1]?.trim() ?? '';
    if (body) {
      blocks.push({ kind: 'plain', spans: splitInline(body) });
    }
    return;
  }

  // 独立「盘面依据」行
  const basisMatch = trimmed.match(BASIS_PREFIX_RE);
  if (basisMatch) {
    const body = basisMatch[1]?.trim() ?? '';
    if (body) {
      blocks.push({ kind: 'basis', spans: splitInline(body) });
    }
    return;
  }

  // ### 三级标题
  const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
  if (heading) {
    blocks.push({
      kind: 'heading',
      level: heading[1].length as 1 | 2 | 3,
      text: heading[2].trim(),
    });
    return;
  }

  // - 列表项 或 1. / 1、 有序列表项
  const bullet = trimmed.match(/^[-*·]\s+(.+)$/);
  if (bullet) {
    blocks.push({ kind: 'bullet', spans: splitInline(bullet[1]) });
    return;
  }

  const ordered = trimmed.match(/^(\d+)[.、]\s+(.+)$/);
  if (ordered) {
    blocks.push({ kind: 'bullet', num: ordered[1], spans: splitInline(ordered[2]) });
    return;
  }

  blocks.push({ kind: 'text', spans: splitInline(trimmed) });
}

export function parseAiMarkdown(raw: string): AiBlock[] {
  if (!raw) return [];
  const blocks: AiBlock[] = [];

  for (const line of raw.split('\n')) {
    const trimmed = line.trim();

    if (!trimmed) {
      blocks.push({ kind: 'blank' });
      continue;
    }

    // 过滤模型跨行加粗遗留的孤立 ** / *** 行
    if (/^\*{2,3}$/.test(trimmed)) {
      continue;
    }

    // 机器可读的评分行（{"综合":78,...}）不展示给用户
    if (/^\{.*\}$/.test(trimmed)) {
      continue;
    }

    // **【命格定性】** 或 **【命格定性】** 同行正文
    const section = trimmed.match(/^\*\*【(.+?)】\*\*(?:\s*(.+))?$/);
    if (section) {
      blocks.push({ kind: 'section', title: section[1] });
      if (section[2]?.trim()) {
        pushContentLine(section[2].trim(), blocks);
      }
      continue;
    }

    pushContentLine(trimmed, blocks);
  }

  return blocks;
}

/** 抽取纯文本块的小标题，用于生成报告目录 */
export function listSections(raw: string): string[] {
  return parseAiMarkdown(raw)
    .filter((b): b is Extract<AiBlock, { kind: 'section' }> => b.kind === 'section')
    .map(b => b.title);
}
