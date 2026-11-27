'use client';
import { useState, useCallback, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import BirthForm, { type BirthFormState } from '@/components/BirthForm';
import ThemeSwitcher from '@/components/ThemeSwitcher';
import AiContent from '@/components/AiContent';
import { formToBirthInfo } from '@/lib/ziwei/share';
import { generateChart as buildChart } from '@/lib/ziwei/algorithm';
import { BRANCHES } from '@/lib/ziwei/constants';
import type { BirthInfo, ZiweiChart } from '@/lib/ziwei/types';

type HemingMode = 'free' | 'pro';
type RelationType = 'love' | 'partner' | 'hierarchy' | 'friend';

const RELATIONS: {
  key: RelationType;
  label: string;
  palaces: string;
  questions: string[];
}[] = [
  {
    key: 'love',
    label: '感情',
    palaces: '夫妻宫 + 福德宫联参',
    questions: [
      '感情匹配度如何？',
      '长期相处最容易在哪里产生摩擦？',
      '彼此在情绪价值上能否互补？',
      '如果考虑步入婚姻，最需要注意什么？',
    ],
  },
  {
    key: 'partner',
    label: '合伙',
    palaces: '兄弟宫 + 交友宫 + 财帛宫联参',
    questions: [
      '适合一起合伙创业吗？',
      '两人在分工与决策上谁更适合主导？',
      '财运与资源上是否互补？',
      '利益分配上最需要注意哪些边界？',
    ],
  },
  {
    key: 'hierarchy',
    label: '上下级',
    palaces: '官禄宫 + 交友宫联参',
    questions: [
      '职场上下级协作顺畅吗？',
      '沟通方式与汇报节奏如何配合更高效？',
      '双方在执行力与规划上如何互补？',
      '共事中最容易产生误解的点是什么？',
    ],
  },
  {
    key: 'friend',
    label: '朋友',
    palaces: '交友宫 + 福德宫互看',
    questions: [
      '两人做深交朋友合适吗？',
      '相处时如何保持舒服的边界感？',
      '彼此最容易在哪些事情上互相帮扶？',
      '什么话题或情境容易产生隔阂？',
    ],
  },
];

function countMissing(f: BirthFormState | null): number {
  if (!f) return 4;
  let miss = 0;
  if (!f.year) miss++;
  if (!f.month) miss++;
  if (!f.day) miss++;
  if (!f.unknownTime && (f.clockHour === '' || f.clockMinute === '')) miss++;
  return miss;
}

function LockIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="10" width="16" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

export default function HemingPage() {
  const router = useRouter();

  // ─── 双方命盘状态 ─────────────────────────────────────────
  const [chartA, setChartA] = useState<ZiweiChart | null>(null);
  const [chartB, setChartB] = useState<ZiweiChart | null>(null);
  const [formA, setFormA] = useState<BirthFormState | null>(null);
  const [formB, setFormB] = useState<BirthFormState | null>(null);

  // ─── 合盘配置与付费权限状态 ───────────────────────────────
  const [relation, setRelation] = useState<RelationType>('love');
  const [analysisMode, setAnalysisMode] = useState<HemingMode>('free');
  const [consentChecked, setConsentChecked] = useState(true);
  const [pro, setPro] = useState(false);
  const [devProAllowed, setDevProAllowed] = useState(false);
  const [devBusy, setDevBusy] = useState(false);
  const [upsellOpen, setUpsellOpen] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeMsg, setCodeMsg] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);

  // ─── AI 合盘分析状态 ─────────────────────────────────────
  const [analysis, setAnalysis] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [question, setQuestion] = useState('');
  const [analysisError, setAnalysisError] = useState(false);
  const [apiMissing, setApiMissing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastMode, setLastMode] = useState<HemingMode>('free');
  const analysisRef = useRef<HTMLDivElement>(null);

  const refreshPro = useCallback(async () => {
    try {
      const res = (await fetch('/api/auth/me', { cache: 'no-store' }).then(r => r.json())) as {
        pro?: boolean;
        devProAllowed?: boolean;
      };
      setPro(!!res.pro);
      setDevProAllowed(!!res.devProAllowed);
    } catch { /* ignore */ }
  }, []);

  const toggleDevPro = async () => {
    if (devBusy) return;
    setDevBusy(true);
    try {
      const nextEnable = !pro;
      const res = await fetch('/api/dev/pro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enable: nextEnable }),
      });
      if (res.ok) {
        await refreshPro();
        setAnalysisMode(nextEnable ? 'pro' : 'free');
        if (nextEnable) setUpsellOpen(false);
      }
    } finally {
      setDevBusy(false);
    }
  };

  useEffect(() => { void refreshPro(); }, [refreshPro]);

  const submitCode = async () => {
    const code = codeInput.trim();
    if (!code || codeBusy) return;
    setCodeBusy(true);
    setCodeMsg('');
    try {
      const res = await fetch('/api/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (data.ok) {
        await refreshPro();
        setCodeInput('');
        setAnalysisMode('pro');
        setCodeMsg('已解锁专业版，可点击「开始合盘分析」生成深度解读');
        setTimeout(() => { setUpsellOpen(false); setCodeMsg(''); }, 1000);
      } else {
        setCodeMsg(data.error ?? '核销失败，请稍后重试');
      }
    } catch {
      setCodeMsg('网络异常，请稍后重试');
    } finally {
      setCodeBusy(false);
    }
  };

  // ─── 起盘（单次调用，返回 chart 给统一流程使用）──────────
  const generateChart = useCallback(async (info: BirthInfo): Promise<ZiweiChart | null> => {
    try {
      return buildChart(info);
    } catch {
      return null;
    }
  }, []);

  const activeRel = RELATIONS.find(r => r.key === relation) ?? RELATIONS[0];
  const missA = countMissing(formA);
  const missB = countMissing(formB);

  // 表单是否填齐
  const isFormReady = (f: BirthFormState | null): boolean =>
    !!(f && f.year && f.month && f.day && f.gender && (f.unknownTime || (f.clockHour !== '' && f.clockMinute !== '')));

  const readyBoth = isFormReady(formA) && isFormReady(formB);

  // ─── 统一入口：起盘 + 合盘分析 ─────────────────────────────
  const runAnalysis = useCallback(async (q?: string, opts?: { mode?: 'free' | 'pro'; relation?: string }) => {
    setFormError(null);
    if (!isFormReady(formA) || !isFormReady(formB)) {
      setFormError('请先填写双方完整出生信息');
      return;
    }
    setAnalyzing(true);
    setAnalysis('');
    setAnalysisError(false);

    try {
      // 每次按当前表单起盘，避免编辑出生信息后复用旧盘。
      const [cA, cB] = await Promise.all([
        generateChart(formToBirthInfo(formA!)),
        generateChart(formToBirthInfo(formB!)),
      ]);
      if (!cA || !cB) {
        setAnalysisError(true);
        setAnalyzing(false);
        return;
      }
      setChartA(cA);
      setChartB(cB);

      const res = await fetch('/api/heming', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chartA: cA,
          chartB: cB,
          question: q ?? undefined,
          mode: opts?.mode ?? 'free',
          relation: opts?.relation ?? 'love',
        }),
      });
      if (res.status === 404) { setApiMissing(true); throw new Error('api-missing'); }
      if (!res.ok || !res.body) throw new Error();

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let text = '';
      let pendingLine = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        pendingLine += decoder.decode(value, { stream: true });
        const lines = pendingLine.split('\n');
        pendingLine = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6);
          if (data === '[DONE]') break;
          try {
            const delta = JSON.parse(data).delta?.text ?? '';
            text += delta;
            setAnalysis(text);
          } catch { /* skip */ }
        }
      }
      setTimeout(() => analysisRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
    } catch {
      setAnalysisError(true);
    } finally {
      setAnalyzing(false);
    }
  }, [formA, formB, generateChart]);

  const triggerAnalysis = (q?: string, requestedMode: HemingMode = analysisMode) => {
    if (!consentChecked) {
      setFormError('请先勾选确认已取得对方出生信息使用同意');
      return;
    }
    if (requestedMode === 'pro' && !pro) {
      setUpsellOpen(true);
      return;
    }
    setLastMode(requestedMode);
    void runAnalysis(q, { mode: requestedMode, relation });
  };

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg-0)' }}>
      {/* 顶栏 */}
      <header className="glass-nav sticky top-0 z-40">
        <div className="container-page flex h-14 items-center gap-3">
          <button
            type="button"
            onClick={() => router.push('/')}
            className="btn-glass !py-1.5 !px-3"
          >
            ← 首页
          </button>
          <div style={{ width: '1px', height: '20px', background: 'var(--bdr-med)' }} />
          <span className="text-[14px] font-bold tracking-[0.14em]" style={{ color: 'var(--tx-0)' }}>
            紫微<span style={{ color: 'var(--ac)' }}>合盘</span>
          </span>
          <div className="flex-1" />
          {devProAllowed && (
            <button
              type="button"
              disabled={devBusy}
              onClick={() => void toggleDevPro()}
              className="chip cursor-pointer font-semibold"
              style={
                pro
                  ? { color: 'var(--lu)', borderColor: 'var(--lu)', background: 'color-mix(in srgb, var(--lu) 10%, transparent)' }
                  : { color: 'var(--ac)', borderColor: 'var(--ac-bdr)', background: 'var(--ac-bg)' }
              }
              title="本地开发调试专用：一键切换专业版与免费版权限"
            >
              {devBusy ? '切换中…' : pro ? '调试: 切回免费版' : '调试: 体验专业版'}
            </button>
          )}
          <button
            type="button"
            onClick={() => { if (!pro) setUpsellOpen(true); }}
            className={`chip ${pro ? 'chip-ac' : ''} cursor-pointer`}
            title={pro ? '专业版已解锁' : '点击解锁专业深度合盘'}
          >
            {pro ? '✓ 专业版已解锁' : '普通版 · 解锁专业版'}
          </button>
          <div className="hidden sm:block">
            <ThemeSwitcher compact />
          </div>
        </div>
      </header>

      <main className="container-page flex-1 py-8 lg:py-10">
        {/* 标题 + 关系类型选择栏（参考 ouranic.cn/heming 顶部关系维度条） */}
        <div className="mb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="eyebrow mb-1.5">HEMING · 双人命盘比对</div>
            <h1 className="text-[28px] sm:text-[32px] font-bold" style={{ color: 'var(--tx-0)' }}>
              紫微合盘分析
            </h1>
            <p className="mt-1.5 text-[14.5px]" style={{ color: 'var(--tx-1)' }}>
              输入双方生辰信息，按关系维度交叉比对主星、宫位与四化飞星；支持免费简版与专业深度版。
            </p>
          </div>

          <div className="flex flex-col items-start md:items-end gap-1.5">
            <div
              role="group"
              aria-label="选择合盘关系类型"
              className="inline-flex rounded-xl p-1 gap-1"
              style={{ background: 'var(--bg-1)', border: '1px solid var(--bdr-med)' }}
            >
              {RELATIONS.map(rel => {
                const active = relation === rel.key;
                return (
                  <button
                    key={rel.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRelation(rel.key)}
                    title={rel.palaces}
                    className="rounded-lg px-4 py-1.5 text-[14px] transition-all"
                    style={{
                      background: active ? 'var(--bg-card)' : 'transparent',
                      color: active ? 'var(--ac)' : 'var(--tx-1)',
                      fontWeight: active ? 600 : 500,
                      boxShadow: active ? 'var(--sh-xs)' : 'none',
                      border: active ? '1px solid var(--bdr-med)' : '1px solid transparent',
                    }}
                  >
                    {rel.label}
                  </button>
                );
              })}
            </div>
            <span className="text-[12px]" style={{ color: 'var(--tx-2)' }}>
              当前重点：{activeRel.palaces}
            </span>
          </div>
        </div>

        {/* 双栏对称表单卡片：甲方 / 乙方 */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 mb-5">
          {/* 甲方 */}
          <div className="card-glass p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4 pb-3" style={{ borderBottom: '1px solid var(--bdr)' }}>
              <span className="text-[16px] font-bold" style={{ color: 'var(--tx-0)' }}>甲方（A）</span>
              <span className={`chip ${missA === 0 ? 'chip-ac' : ''}`}>
                {missA === 0 ? '✓ 信息已齐' : `还差 ${missA} 项`}
              </span>
            </div>
            <BirthForm
              hideSubmit
              onSubmit={() => {}}
              onFormSave={setFormA}
            />
          </div>

          {/* 乙方 */}
          <div className="card-glass p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4 pb-3" style={{ borderBottom: '1px solid var(--bdr)' }}>
              <span className="text-[16px] font-bold" style={{ color: 'var(--tx-0)' }}>乙方（B）</span>
              <span className={`chip ${missB === 0 ? 'chip-ac' : ''}`}>
                {missB === 0 ? '✓ 信息已齐' : `还差 ${missB} 项`}
              </span>
            </div>
            <BirthForm
              hideSubmit
              onSubmit={() => {}}
              onFormSave={setFormB}
            />
          </div>
        </div>

        {/* ═══ 双版本选择 + 操作条 ═══════════════════════════════ */}
        <div className="card-glass p-5 sm:p-6 mb-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-5">
            {/* 免费版 */}
            <button
              type="button"
              onClick={() => setAnalysisMode('free')}
              className="text-left rounded-xl p-4 transition-all"
              style={{
                background: analysisMode === 'free' ? 'var(--ac-bg)' : 'var(--bg-1)',
                border: `1.5px solid ${analysisMode === 'free' ? 'var(--ac)' : 'var(--bdr-med)'}`,
              }}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[15px] font-bold" style={{ color: 'var(--tx-0)' }}>
                  免费版 · 简短核心分析
                </span>
                <span className="chip chip-ac">免费</span>
              </div>
              <p className="text-[13px] leading-relaxed" style={{ color: 'var(--tx-1)' }}>
                快速给出总体契合度、优势互补、主要摩擦点与 1 条核心相处建议（300 字内精简结论）。
              </p>
            </button>

            {/* 专业版 */}
            <button
              type="button"
              onClick={() => {
                if (!pro) {
                  setUpsellOpen(true);
                } else {
                  setAnalysisMode('pro');
                }
              }}
              className="text-left rounded-xl p-4 transition-all"
              style={{
                background: analysisMode === 'pro' ? 'var(--ac-bg)' : 'var(--bg-1)',
                border: `1.5px solid ${analysisMode === 'pro' ? 'var(--ac)' : 'var(--bdr-med)'}`,
              }}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[15px] font-bold flex items-center gap-1.5" style={{ color: 'var(--tx-0)' }}>
                  专业版 · 深度详批合盘
                  {!pro && <LockIcon size={13} />}
                </span>
                <span
                  className="chip"
                  style={pro ? { color: 'var(--lu)', borderColor: 'var(--lu)' } : { color: 'var(--ac)', borderColor: 'var(--ac-bdr)' }}
                >
                  {pro ? '✓ 已解锁' : '点击解锁'}
                </span>
              </div>
              <p className="text-[13px] leading-relaxed" style={{ color: 'var(--tx-1)' }}>
                900 字+ 完整比对：主星五行生克、{activeRel.palaces}深度拆解、四化飞星落宫路径与可落地磨合方案。
              </p>
            </button>
          </div>

          {/* 操作行 + 同意确认 */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4" style={{ borderTop: '1px solid var(--bdr)' }}>
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 cursor-pointer text-[13px]" style={{ color: 'var(--tx-1)' }}>
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={e => setConsentChecked(e.target.checked)}
                  style={{ width: '16px', height: '16px', accentColor: 'var(--ac)', cursor: 'pointer' }}
                />
                <span>合盘会用到对方的出生信息，我已确认取得对方同意</span>
              </label>
              <p className="text-[12px]" style={{ color: 'var(--tx-2)' }}>
                不评价品行与私生活；合盘仅为传统文化参考，不构成婚姻、投资、法律或人事建议。
              </p>
            </div>

            <button
              type="button"
              onClick={() => triggerAnalysis()}
              disabled={analyzing}
              className="btn-accent !px-8 !py-3 !text-[15px] whitespace-nowrap self-start sm:self-center disabled:opacity-50"
            >
              {analyzing
                ? '正在合盘推演…'
                : analysisMode === 'pro'
                  ? '开始专业深度合盘'
                  : readyBoth
                    ? '开始免费简短合盘'
                    : '填写信息后开始合盘'}
            </button>
          </div>

          {formError && (
            <div className="mt-3 text-[13.5px] font-medium" style={{ color: 'var(--ji)' }}>
              ✕ {formError}
            </div>
          )}
        </div>

        {/* ═══ 合盘分析结果框 ════════════════════════════════════ */}
        <div
          ref={analysisRef}
          className="card-glass flex min-h-[260px] flex-col p-5 sm:p-8"
          style={{ justifyContent: (!analysis && !analyzing) ? 'center' : 'flex-start' }}
        >
          <div className="flex flex-wrap items-center gap-2.5 mb-5">
            <span className="text-[13px] font-bold tracking-[0.14em]" style={{ color: 'var(--ac)' }}>
              合盘报告 · {activeRel.label}
            </span>
            {(analysis || analyzing) && (
              <span className={`chip ${lastMode === 'pro' ? 'chip-ac' : ''}`}>
                {lastMode === 'pro' ? '专业深度版' : '免费简短版'}
              </span>
            )}
            {chartA && chartB && (
              <div className="ml-auto flex flex-wrap gap-2 text-[12px]">
                <span className="chip">
                  甲：{chartA.birthInfo.name || `${chartA.birthInfo.year}年`} · 命宫{BRANCHES[chartA.mingGongBranch]}
                </span>
                <span className="chip">
                  乙：{chartB.birthInfo.name || `${chartB.birthInfo.year}年`} · 命宫{BRANCHES[chartB.mingGongBranch]}
                </span>
              </div>
            )}
          </div>

          {!analysis && !analyzing && (
            <div className="py-8 text-center">
              <div className="text-[15px] mb-2 font-medium" style={{ color: 'var(--tx-1)' }}>
                填好上方甲方与乙方出生信息，选择「免费版」或「专业版」后点击开始合盘
              </div>
              <div className="text-[13px]" style={{ color: 'var(--tx-2)' }}>
                排盘计算在本地完成，支持随时切换「感情 / 合伙 / 上下级 / 朋友」不同关系维度重新对比
              </div>
            </div>
          )}

          {analyzing && !analysis && (
            <div className="flex items-center justify-center gap-3 py-12 text-[15px]" style={{ color: 'var(--tx-1)' }}>
              <div
                className="animate-spin"
                style={{
                  width: '16px', height: '16px',
                  border: '2px solid var(--bdr-med)', borderTopColor: 'var(--ac)',
                  borderRadius: '50%',
                }}
              />
              正在比对双方命盘宫位与四化飞星…
            </div>
          )}

          {analysis && <AiContent text={analysis} streaming={analyzing} size="md" />}

          {/* 免费版完成后引导升级专业版 */}
          {analysis && !analyzing && lastMode === 'free' && !pro && (
            <div
              className="mt-6 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{ background: 'var(--ac-bg)', border: '1px solid var(--ac-bdr)' }}
            >
              <div>
                <div className="text-[14px] font-bold" style={{ color: 'var(--tx-0)' }}>
                  想看双方四化飞星路径与 900 字+ 完整合盘详批？
                </div>
                <div className="text-[13px] mt-0.5" style={{ color: 'var(--tx-1)' }}>
                  专业版包含主星五行生克、{activeRel.palaces}深度互参、摩擦情境拆解与可执行建议。
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUpsellOpen(true)}
                className="btn-accent !px-5 !py-2 !text-[13.5px] whitespace-nowrap"
              >
                解锁专业深度合盘
              </button>
            </div>
          )}

          {analysisError && (
            <div className="mt-4 rounded-xl px-4 py-3 text-[13.5px]" style={{ background: 'var(--bg-1)', border: '1px solid var(--bdr-med)', color: 'var(--tx-1)' }}>
              {apiMissing
                ? '当前环境未配置 AI 解盘接口（/api/heming），请确认已配置模型 Key。双人单盘排盘可前往 /chart 查看。'
                : '分析暂时不可用（可能是未解锁专业版或今日额度已用完），请稍后重试。'}
            </div>
          )}
        </div>

        {/* ═══ 追问聊天框 ════════════════════════════════════════ */}
        {analysis && (
          <div className="mt-5 flex flex-col gap-3">
            <div className="text-[13px] font-semibold" style={{ color: 'var(--tx-1)' }}>
              针对此次「{activeRel.label}」合盘继续追问
            </div>

            <div className="flex flex-wrap gap-2">
              {activeRel.questions.map(q => (
                <button
                  key={q}
                  type="button"
                  onClick={() => { setQuestion(q); triggerAnalysis(q, lastMode); }}
                  disabled={analyzing}
                  className="btn-glass"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={question}
                onChange={e => setQuestion(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !analyzing) triggerAnalysis(question || undefined, lastMode); }}
                placeholder={`就「${activeRel.label}」合盘继续追问，例如：未来三年关系走向如何？`}
                disabled={analyzing}
                className="input-base flex-1"
              />
              <button
                type="button"
                onClick={() => triggerAnalysis(question || undefined, lastMode)}
                disabled={analyzing}
                className="btn-accent whitespace-nowrap !px-6 !py-2.5 !text-[14px] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {analyzing ? '分析中…' : '继续追问'}
              </button>
            </div>
          </div>
        )}
      </main>

      {/* ═══ 专业版解锁弹窗 ════════════════════════════════════ */}
      {upsellOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(15,23,42,0.5)', backdropFilter: 'blur(4px)' }}
          onClick={() => setUpsellOpen(false)}
        >
          <div
            className="card-glass w-full max-w-sm p-6"
            onClick={e => e.stopPropagation()}
          >
            <div className="mb-1.5 text-[18px] font-bold" style={{ color: 'var(--tx-0)' }}>
              解锁专业深度合盘
            </div>
            <p className="mb-4 text-[13.5px] leading-6" style={{ color: 'var(--tx-1)' }}>
              解锁后可使用专业深度合盘（900 字+ 宫位互参与四化飞星详批），同时解锁单盘十二宫位、大限流年与四化深度解读。
            </p>
            {devProAllowed && (
              <div
                className="mb-3.5 rounded-xl p-3 flex items-center justify-between gap-2"
                style={{ background: 'var(--ac-bg)', border: '1px solid var(--ac-bdr)' }}
              >
                <span className="text-[12.5px] font-medium" style={{ color: 'var(--tx-0)' }}>
                  本地调试：一键体验专业版
                </span>
                <button
                  type="button"
                  disabled={devBusy}
                  onClick={() => void toggleDevPro()}
                  className="btn-accent !px-3 !py-1.5 !text-[12px] whitespace-nowrap"
                >
                  {devBusy ? '解锁中…' : '立即体验'}
                </button>
              </div>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/redeem-qr-v2.png"
              alt="微信收款码"
              className="mx-auto mb-3.5 w-44 rounded-lg"
              style={{ border: '1px solid var(--bdr)' }}
            />
            <div className="mb-2.5 space-y-1.5 text-[13px]" style={{ color: 'var(--tx-1)' }}>
              <div className="flex justify-between"><span>包月 · 30 天</span><span className="font-semibold" style={{ color: 'var(--tx-0)' }}>¥9.9</span></div>
              <div className="flex justify-between"><span>包季 · 90 天</span><span className="font-semibold" style={{ color: 'var(--tx-0)' }}>¥19.9</span></div>
              <div className="flex justify-between"><span>永久 · 一次买断（最划算）</span><span className="font-semibold" style={{ color: 'var(--tx-0)' }}>¥39.9</span></div>
            </div>
            <p className="mb-3 text-[12px] leading-5" style={{ color: 'var(--tx-2)' }}>
              扫码付款后备注「你的微信名 + 套餐」，核对领取兑换码并填入下方即可立即解锁（不刷新当前已填生辰）。
            </p>
            <input
              value={codeInput}
              onChange={e => setCodeInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && submitCode()}
              placeholder="输入兑换码，如 ZW-7K3F9"
              className="input-base mb-2.5 !py-2 !text-[13.5px]"
            />
            {codeMsg && (
              <p className="mb-2 text-[12.5px] font-medium" style={{ color: 'var(--ac)' }}>{codeMsg}</p>
            )}
            <div className="mb-3 text-center text-[12px]" style={{ color: 'var(--tx-2)' }}>
              <a href="/pricing" className="underline">查看套餐详情</a> · <a href="/claim" className="underline">已付款，去领取兑换码</a>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-accent flex-1 !py-2.5 !text-[13.5px]"
                disabled={codeBusy}
                onClick={submitCode}
              >
                {codeBusy ? '核销中…' : '立即解锁'}
              </button>
              <button
                type="button"
                className="btn-glass !py-2.5 !text-[13.5px]"
                onClick={() => setUpsellOpen(false)}
              >
                先用免费版
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
