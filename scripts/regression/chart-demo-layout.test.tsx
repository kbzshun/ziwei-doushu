/**
 * Regression for #90. Diagnosis and responsive-height proposal: @maryjeck.
 * Exercise the real generated-chart page and components without the private AI API.
 * SSR/CSS checks do not replace the multi-viewport browser scroll regression.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import ChartBoard from '../../components/ChartBoard';
import InsightPanel from '../../components/InsightPanel';
import TimeNav from '../../components/TimeNav';
import { generateChart } from '../../lib/ziwei/algorithm';

Object.assign(globalThis, { React });
const require = createRequire(import.meta.url);
const chart = generateChart({ year: 1990, month: 6, day: 15, hour: 4, gender: 'male' });
const source = readFileSync(new URL('../../app/chart/page.tsx', import.meta.url), 'utf8');
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const exports: { default?: () => React.ReactElement } = {};
let stateIndex = 0;
const state = [chart, null];
const noop = () => {};
const stubRequire = (name: string) => {
  if (name === 'react') return {
    ...React,
    useState: (initial: unknown) => {
      const i = stateIndex++;
      return [i < state.length ? state[i] : typeof initial === 'function' ? initial() : initial, noop];
    },
    useEffect: noop,
    useLayoutEffect: noop,
    useRef: (initial: unknown) => ({ current: initial }),
    useMemo: (factory: () => unknown) => factory(),
    useCallback: (fn: unknown) => fn,
  };
  if (name === '@/components/ChartBoard') return { default: ChartBoard };
  if (name === '@/components/InsightPanel') return { default: InsightPanel };
  // 页面已改为 ChartWorkspace 架构，时间导航由 ChartBoard 自己渲染，不再有独立 TimeNav 导入
  if (name === '@/components/TimeNav') return { default: TimeNav };
  if (name === '@/components/BirthForm') return { default: () => null };
  if (name === '@/lib/ziwei/algorithm') return { generateChart };
  return require(name);
};
new Function('require', 'exports', output)(stubRequire, exports);
assert.ok(exports.default);
function extractSubtree(html: string, start: number): string {
  const tag = html.slice(start).match(/^<([a-z]+)/)?.[1];
  if (!tag) return '';
  const token = new RegExp(`<${tag}\\b|</${tag}>`, 'g');
  token.lastIndex = start;
  let depth = 0;
  for (let m = token.exec(html); m; m = token.exec(html)) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return html.slice(start, m.index + m[0].length);
  }
  return html.slice(start);
}

const html = renderToStaticMarkup(exports.default());
assert.equal((html.match(/>本命<\/button>/g) ?? []).length, 1,
  'generated chart must expose exactly one natal/time navigation, owned by ChartBoard');
const panelMatch = [...html.matchAll(/class="([^"]*card-glass[^"]*)"/g)].find(m => m[1].includes('flex-col'));
const panelClass = panelMatch?.[1] ?? '';
// 高度约束由 app/globals.css 的 .chart-workspace-right 提供（display:flex + min-height:0 + 子元素 100%），
// 面板用 h-full 填满该网格单元格，等价于上游的 h-[min(44rem,80dvh)] 视口受限高度。
assert.match(html, /class="[^"]*chart-workspace-right[^"]*"/,
  'panel column must be the viewport-bounded workspace cell');
assert.ok(panelClass.includes('h-full'), 'panel must fill its bounded workspace cell');
assert.ok(panelClass.includes('min-h-0') && panelClass.includes('min-w-0'));
// class 顺序随 Tailwind 用法变化，按「同一元素的 class 集合」判定，不依赖书写顺序。
const classAttrs = [...html.matchAll(/class="([^"]*)"/g)].map(m => m[1]);
const scrollChild = classAttrs.find(c => c.includes('overflow-y-auto') && c.includes('overscroll-contain'));
assert.ok(scrollChild, 'history must remain the scrollable flex child');
assert.ok(scrollChild.split(' ').includes('min-h-0'),
  'history must keep min-h-0 so it can shrink inside the flex column');
// 面板内部：顶部（话题）与底部（输入）两条 bar 必须不随消息历史收缩。
// 本项目用 flex-none 表达 no-shrink；只在洞察面板子树内统计，避免把命盘宫格算进来。
const panelStart = (panelMatch?.index ?? 0) - '<div '.length;
const panel = extractSubtree(html, panelStart);
const panelRows = [...panel.matchAll(/<[a-z]+ class="([^"]*)" style="([^"]*)"/g)]
  .map(([, cls, style]) => ({ classes: cls.split(' '), style }));
const topBars = panelRows.filter(r => /border-top:1px solid/.test(r.style));
const bottomBars = panelRows.filter(r => /border-bottom:1px solid/.test(r.style));
assert.ok(topBars.length >= 1, 'panel must keep a bottom-anchored input bar (border-top)');
assert.ok(bottomBars.length >= 1, 'panel must keep a top-anchored bar (border-bottom)');
for (const bar of [...topBars, ...bottomBars]) {
  assert.ok(bar.classes.includes('flex-none'),
    `panel bars must not shrink with the message history: ${bar.classes.join(' ')}`);
}
console.log('Chart demo has one real time navigation and bounded-panel/scroll-child styles');
