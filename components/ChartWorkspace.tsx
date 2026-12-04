'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import ChartBoard from '@/components/ChartBoard';
import TimeAxisPanel from '@/components/TimeAxisPanel';
import InsightPanel, { useInsight, TOPIC_KEYS, type SelectedSiHua, type InsightSection } from '@/components/InsightPanel';
import AnalysisReport from '@/components/AnalysisReport';
import ThemeSwitcher from '@/components/ThemeSwitcher';
import StarDetailPanel from '@/components/StarDetailPanel';
import {
  resolveYunxian,
  yunxianPalaceNames,
  yunxianLabel,
  type YunxianSelection,
  type YunxianView,
} from '@/lib/ziwei/yunxian';
import { BRANCHES } from '@/lib/ziwei/constants';
import type { SavedChart } from '@/lib/history';
import type { Palace, Star, ZiweiChart } from '@/lib/ziwei/types';

const VIEWS: { key: YunxianView; label: string }[] = [
  { key: 'mingpan', label: '本命' },
  { key: 'daxian', label: '大限' },
  { key: 'liunian', label: '流年' },
  { key: 'liuyue', label: '流月' },
  { key: 'liuri', label: '流日' },
  { key: 'liushi', label: '流时' },
];

const DEFAULT_LEFT_WIDTH = 590;
const MIN_LEFT_WIDTH = 440;
const MAX_LEFT_WIDTH = 780;

/**
 * 命盘工作台
 *
 * 顶栏（左对齐）：返回首页 + 历史命盘下拉日期 + 运限切换 tab；右侧：颜色主题切换
 * 左：命盘（运限命宫描边 + 四化叠加），时间轴
 * 右：命盘分析 / AI 对话 + 主题标签 + 宫位标签，内容区始终占满
 * 中间分隔条可拖拽调整宽度，双击复位
 */
export default function ChartWorkspace({
  chart,
  history = [],
  onSelectChart,
  onReset,
}: {
  chart: ZiweiChart;
  history?: SavedChart[];
  onSelectChart?: (item: SavedChart) => void;
  onReset: () => void;
}) {
  const [selectedPalace, setSelectedPalace] = useState<Palace | null>(null);
  const [selectedStar, setSelectedStar] = useState<{ star: Star; palace: Palace } | null>(null);
  const [selectedSiHua, setSelectedSiHua] = useState<SelectedSiHua | null>(null);
  const [historyMenuOpen, setHistoryMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const [selection, setSelection] = useState<YunxianSelection>(() => ({
    view: 'mingpan',
    year: new Date().getFullYear(),
    month: 1,
    day: 1,
    hour: 0,
    daXianIndex: chart.currentDaXianIndex,
  }));
  const [leftWidth, setLeftWidth] = useState(DEFAULT_LEFT_WIDTH);
  const dragging = useRef(false);

  /* 切换命盘时复位选中态与当前大限索引 */
  useEffect(() => {
    setSelectedPalace(null);
    setSelectedStar(null);
    setSelectedSiHua(null);
    setSelection(prev => ({
      ...prev,
      view: 'mingpan',
      daXianIndex: chart.currentDaXianIndex,
    }));
  }, [chart]);

  /* 点击外部或 Esc 关闭顶栏历史命盘下拉 */
  useEffect(() => {
    if (!historyMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setHistoryMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHistoryMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [historyMenuOpen]);

  const insight = useInsight(chart, selectedPalace, selectedSiHua);
  const update = (next: Partial<YunxianSelection>) => setSelection(prev => ({ ...prev, ...next }));
  const overlay = resolveYunxian(chart, selection);

  /* 运限宫名覆盖：大限官禄宫 / 流年财帛宫 … */
  const nameOverrides = (() => {
    if (selection.view === 'mingpan' || overlay.branch === null) return undefined;
    const map = yunxianPalaceNames(chart, overlay.branch);
    const prefix = yunxianLabel(selection.view);
    const out: Record<number, string> = {};
    Object.entries(map).forEach(([branch, name]) => {
      out[Number(branch)] = `${prefix}${name}`;
    });
    return out;
  })();

  /* 选中运限 → 右栏生成对应解读（同一运限只触发一次） */
  const periodKey = `${selection.view}:${selection.year}:${selection.month}:${selection.day}:${selection.hour}:${selection.daXianIndex}`;
  const lastPeriodKey = useRef('');
  useEffect(() => {
    if (selection.view === 'mingpan') {
      lastPeriodKey.current = '';
      return;
    }
    if (lastPeriodKey.current === periodKey) return;
    lastPeriodKey.current = periodKey;
    insight.openPeriod(selection, overlay);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodKey]);

  /* 点中宫：回到最初状态（清除选中 + 回到本命 + 命格总览） */
  const resetToNatal = () => {
    setSelectedPalace(null);
    setSelectedStar(null);
    setSelectedSiHua(null);
    update({ view: 'mingpan' });
    insight.openTopic('overview');
  };

  /* 拖拽分栏 */
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragging.current) return;
      setLeftWidth(Math.max(MIN_LEFT_WIDTH, Math.min(MAX_LEFT_WIDTH, e.clientX)));
    };
    const stop = () => {
      if (!dragging.current) return;
      dragging.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', stop);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', stop);
    };
  }, []);

  const startDrag = () => {
    dragging.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  const reportSections = [...TOPIC_KEYS, ...insight.dynamicKeys]
    .map(key => insight.sections[key])
    .filter((section): section is InsightSection => !!section);

  const info = chart.birthInfo;

  return (
    <div className="chart-page-root">
      {/* ── 简约顶栏：左侧（返回 + 历史日期下拉 + 运限切换），右侧（主题切换） ── */}
      <header className="chart-topbar no-print">
        <Link href="/" className="btn-glass flex-none !py-1.5 !px-3" style={{ textDecoration: 'none' }} title="返回首页">
          ← 返回
        </Link>
        <div className="chart-topbar-back-sep flex-none" />

        {/* 日期下拉：选择历史命盘，不额外拼接命格描述 */}
        <div ref={menuRef} className="relative flex-none">
          <button
            type="button"
            onClick={() => setHistoryMenuOpen(v => !v)}
            aria-expanded={historyMenuOpen}
            title="切换历史命盘或新建排盘"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[14.5px] font-semibold transition-colors hover:bg-[var(--bg-1)]"
            style={{ color: 'var(--tx-0)' }}
          >
            <span className="tabular-nums">
              {info.year}年{info.month}月{info.day}日
            </span>
            {info.name && (
              <span className="hidden sm:inline text-[13px] font-medium" style={{ color: 'var(--tx-2)' }}>
                · {info.name}
              </span>
            )}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ color: 'var(--tx-2)' }}>
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          {historyMenuOpen && (
            <div
              className="card-glass absolute left-0 top-full mt-1.5 w-72 overflow-hidden rounded-xl z-50"
              style={{ boxShadow: 'var(--sh-lg)' }}
            >
              <div className="px-3.5 py-2 text-[11.5px] font-semibold tracking-wider" style={{ color: 'var(--tx-2)', borderBottom: '1px solid var(--bdr)' }}>
                历史命盘（{history.length}）
              </div>
              {history.length === 0 ? (
                <div className="px-3.5 py-4 text-[13px] text-center" style={{ color: 'var(--tx-2)' }}>
                  暂无其他历史记录
                </div>
              ) : (
                <ul className="max-h-64 overflow-y-auto py-1">
                  {history.map(item => {
                    const b = item.birth;
                    const isCurrent =
                      b.year === info.year &&
                      b.month === info.month &&
                      b.day === info.day &&
                      b.hour === info.hour &&
                      b.gender === info.gender &&
                      (b.name || '') === (info.name || '');
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setHistoryMenuOpen(false);
                            onSelectChart?.(item);
                          }}
                          className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left transition-colors hover:bg-[var(--bg-1)]"
                          style={{
                            background: isCurrent ? 'var(--ac-bg)' : 'transparent',
                          }}
                        >
                          <div className="min-w-0">
                            <div className="truncate text-[13.5px] font-semibold" style={{ color: isCurrent ? 'var(--ac)' : 'var(--tx-0)' }}>
                              {item.name}
                            </div>
                            <div className="truncate text-[12px]" style={{ color: 'var(--tx-2)' }}>
                              {b.year}年{b.month}月{b.day}日 · {BRANCHES[b.hour]}时 · {b.gender === 'male' ? '男' : '女'}
                            </div>
                          </div>
                          {isCurrent && (
                            <span className="text-[12px] font-bold flex-none" style={{ color: 'var(--ac)' }}>当前</span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className="p-2" style={{ borderTop: '1px solid var(--bdr)', background: 'var(--bg-1)' }}>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryMenuOpen(false);
                    onReset();
                  }}
                  className="btn-glass w-full !py-1.5 !text-[13px]"
                >
                  ＋ 新建 / 重新排盘
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 运限时间维度切换（紧贴左侧日期下拉） */}
        <div className="chart-topbar-tabs">
          <div className="chart-left-tabs !mb-0">
            {VIEWS.map(v => {
              const isActive = selection.view === v.key;
              const isPaidLocked = !insight.pro && v.key !== 'mingpan';
              return (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => {
                    if (selection.view === v.key && v.key !== 'mingpan') {
                      insight.openPeriod(selection, overlay);
                    } else if (v.key === 'mingpan') {
                      update({ view: 'mingpan' });
                      insight.openTopic('overview');
                    } else {
                      update({ view: v.key });
                    }
                  }}
                  className="chart-left-tab"
                  data-active={isActive ? '1' : '0'}
                  style={
                    isPaidLocked && !isActive
                      ? { color: 'var(--tx-3)', opacity: 0.48 }
                      : undefined
                  }
                  title={isPaidLocked ? '专业版功能（点击查看解锁或调试开启）' : undefined}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="ml-auto flex-none hidden lg:block">
          <ThemeSwitcher compact />
        </div>
      </header>

      <div
        className="chart-workspace"
        style={{ gridTemplateColumns: `${leftWidth}px 6px minmax(0, 1fr)` }}
      >
        {/* ── 左：命盘 + 时间轴 ── */}
        <section className="chart-workspace-left no-print">
          <div className="mb-2 flex items-center justify-end lg:hidden">
            <ThemeSwitcher compact />
          </div>

          <ChartBoard
            chart={chart}
            view={selection.view}
            selectedBranch={selectedPalace?.branch ?? null}
            yunxianBranch={overlay.branch}
            overlayStarHua={overlay.starHua}
            overlayLabel={overlay.badge}
            nameOverrides={nameOverrides}
            shierShenAnchor={overlay.branch}
            onResetSelection={resetToNatal}
            onPalaceSelect={setSelectedPalace}
            onStarSelect={(star, palace) => setSelectedStar({ star, palace })}
            onSiHuaClick={(starName, siHua, view) => setSelectedSiHua({ starName, siHua, view })}
          />

          {overlay.caption && (
            <div className="mt-2 text-center text-[12px] font-medium" style={{ color: 'var(--ac)' }}>
              {overlay.caption}
            </div>
          )}

          <TimeAxisPanel chart={chart} selection={selection} onChange={update} />
        </section>

        {/* ── 分隔条 ── */}
        <div
          className="chart-splitter no-print"
          role="separator"
          aria-orientation="vertical"
          title="拖动调整命盘与分析的宽度 · 双击复位"
          onMouseDown={startDrag}
          onDoubleClick={() => setLeftWidth(DEFAULT_LEFT_WIDTH)}
        />

        {/* ── 右：分析面板（始终占满） ── */}
        <section className="chart-workspace-right no-print">
          <InsightPanel
            insight={insight}
            chart={chart}
            selectedPalace={selectedPalace}
            onExport={() => window.print()}
            onReset={onReset}
            exportHint={insight.anyLoading ? '仍有解读在生成，报告只含已完成的内容' : '调用浏览器打印，另存为 PDF'}
          />
        </section>
      </div>

      {/* 点击星曜弹出的星曜详情抽屉 */}
      {selectedStar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print"
          style={{ background: 'rgba(15,23,42,0.45)', backdropFilter: 'blur(4px)' }}
          onClick={() => setSelectedStar(null)}
        >
          <div className="w-full max-w-md" onClick={e => e.stopPropagation()}>
            <StarDetailPanel
              star={selectedStar.star}
              palaceName={selectedStar.palace.name}
              onClose={() => setSelectedStar(null)}
            />
          </div>
        </div>
      )}

      {/* 打印视图：屏幕隐藏，导出时由浏览器渲染 */}
      <AnalysisReport chart={chart} sections={reportSections} />
    </div>
  );
}
