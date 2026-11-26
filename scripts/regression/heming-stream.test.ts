import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Feed real byte chunks through the page's original reader callback.
const source = readFileSync(new URL('../../app/heming/page.tsx', import.meta.url), 'utf8');
// 切片按结构定位：从 runAnalysis 前的注释起，到组件的 return 为止。
// 不要用某个样式变量名当锚点，页面重构改个变量名就会把测试悄悄弄红。
const start = source.indexOf('  // 表单是否填齐');
const end = source.indexOf('\n  return (', start);
assert.ok(start >= 0 && end > start, '在 app/heming/page.tsx 里定位不到 runAnalysis 片段，锚点需要更新');
const body = `export function makeRun(ctx) {
  const {chartA,chartB,formA,formB,generateChart,formToBirthInfo,setFormError,
    setAnalyzing,setAnalysis,setAnalysisError,setChartA,setChartB,fetch,
    setApiMissing,analysisRef} = ctx;
  const useCallback = (fn) => fn;
  ${source.slice(start, end)}
  return runAnalysis;
}`;
const moduleExports: Record<string, (ctx: object) => () => Promise<void>> = {};
new Function('exports', 'setTimeout', ts.transpileModule(body, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(moduleExports, () => {});
const noop = () => {};
const form = { year: '1990', month: '1', day: '1', gender: 'male', clockHour: '8', clockMinute: '0' };
async function consume(chunks: Uint8Array[]) {
  let text = '';
  let failed = false;
  await moduleExports.makeRun({
    chartA: {}, chartB: {}, formA: form, formB: form,
    generateChart: async () => ({}), formToBirthInfo: () => ({}),
    setChartA: noop, setChartB: noop, setFormError: noop, setAnalyzing: noop,
    setAnalysis: (value: string) => { text = value; },
    setAnalysisError: (value: boolean) => { failed = value; },
    setApiMissing: noop, analysisRef: { current: null },
    fetch: async () => ({ status: 200, ok: true, body: new ReadableStream({
      start(controller) { for (const chunk of chunks) controller.enqueue(chunk); controller.close(); },
    }) }),
  })();
  assert.equal(failed, false);
  return text;
}
async function main() {
  for (const ending of ['\n', '\r\n']) {
    const bytes = new TextEncoder().encode(
      `data: {"delta":{"text":"你好"}}${ending}${ending}` +
      `data: {"delta":{"text":"世界"}}${ending}${ending}data: [DONE]${ending}${ending}`,
    );
    assert.equal(await consume([bytes]), '你好世界');
    for (let cut = 1; cut < bytes.length; cut++) {
      assert.equal(await consume([bytes.slice(0, cut), bytes.slice(cut)]), '你好世界', `byte split ${cut}`);
    }
    assert.equal(await consume(Array.from(bytes, byte => Uint8Array.of(byte))), '你好世界');
  }
  console.log('Heming SSE byte-fragment regressions passed');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
