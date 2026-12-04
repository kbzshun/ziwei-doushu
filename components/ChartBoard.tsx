'use client';
import { motion, AnimatePresence } from 'framer-motion';
import type { ZiweiChart, Palace, Star } from '@/lib/ziwei/types';
import { BRANCHES, STEMS } from '@/lib/ziwei/constants';
import { boshiShenName, jiangQianShenName, suiQianShenName } from '@/lib/ziwei/shier-shen';
import PalaceCell from './PalaceCell';
import type { TimeView } from './TimeNav';

interface ChartBoardProps {
  chart: ZiweiChart;
  /** 仅用于四化点击回传当前视角 */
  view?: TimeView;
  /** 选中的宫位地支（三方四正连线） */
  selectedBranch?: number | null;
  /** 当前运限命宫地支（描边高亮） */
  yunxianBranch?: number | null;
  /** 星名 → 四化，叠加在盘面星曜上 */
  overlayStarHua?: Record<string, string>;
  /** 叠加角标：限 / 年 / 月 / 日 / 时 */
  overlayLabel?: string;
  /** 运限宫名覆盖：地支 → 「大限官禄宫」 */
  nameOverrides?: Record<number, string>;
  /** 十二神煞锚点地支（岁前 / 将前）；缺省按生年支 */
  shierShenAnchor?: number | null;
  /** 点中宫：清除选中、回到本命 */
  onResetSelection?: () => void;
  onStarSelect?: (star: Star, palace: Palace) => void;
  onPalaceSelect?: (palace: Palace) => void;
  onSiHuaClick?: (starName: string, siHua: string, view: TimeView) => void;
}

const BRANCH_GRID_POS: Record<number, [number, number]> = {
  5: [1, 1], 6: [1, 2], 7: [1, 3], 8: [1, 4],
  4: [2, 1], 9: [2, 4],
  3: [3, 1], 10: [3, 4],
  2: [4, 1], 1: [4, 2], 0: [4, 3], 11: [4, 4],
};

// 每个地支宫位在网格中的中心坐标（百分比）
const BRANCH_SVG_POS: Record<number, [number, number]> = {
  5: [12.5, 12.5], 6: [37.5, 12.5], 7: [62.5, 12.5], 8: [87.5, 12.5],
  4: [12.5, 37.5],                                      9: [87.5, 37.5],
  3: [12.5, 62.5],                                     10: [87.5, 62.5],
  2: [12.5, 87.5], 1: [37.5, 87.5], 0: [62.5, 87.5], 11: [87.5, 87.5],
};

// 十二地支对应方位：四正用「正X方」，其余用「A偏B」的国标表述
const BRANCH_DIRECTION = [
  '正北方', '北偏东', '东偏北', '正东方', '东偏南', '南偏东',
  '正南方', '南偏西', '西偏南', '正西方', '西偏北', '北偏西',
];

/** 三方四正：本宫 + 对宫 + 两个三合宫 */
function getSanFangSiZheng(branch: number): [number, number, number, number] {
  return [branch, (branch + 6) % 12, (branch + 4) % 12, (branch + 8) % 12];
}

const ANIMATION_ORDER = [5, 6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 4];

export default function ChartBoard({
  chart,
  view = 'mingpan',
  selectedBranch = null,
  yunxianBranch = null,
  overlayStarHua,
  overlayLabel,
  nameOverrides,
  shierShenAnchor,
  onResetSelection,
  onStarSelect,
  onPalaceSelect,
  onSiHuaClick,
}: ChartBoardProps) {
  const palaceMap: Record<number, Palace> = {};
  chart.palaces.forEach(p => { palaceMap[p.branch] = p; });

  const handlePalaceClick = (branch: number) => {
    const palace = palaceMap[branch];
    if (palace) onPalaceSelect?.(palace);
  };

  // 三方四正
  const sanFangBranches = selectedBranch !== null ? getSanFangSiZheng(selectedBranch) : null;
  const sanFangSet = sanFangBranches ? new Set(sanFangBranches) : null;

  // 中宫：点击等同于点命宫
  const mingPalace = palaceMap[chart.mingGongBranch];

  const overlayData = overlayStarHua && Object.keys(overlayStarHua).length > 0 ? overlayStarHua : undefined;

  // 十二神煞只在展示层计算：岁前 / 将前锚定当前运限命宫支，博士固定按生年干与性别。
  const shierShenAnchorBranch = shierShenAnchor ?? chart.lunarInfo.yearBranch;

  return (
    <div className="w-full select-none">
      <div className="chart-board-wrap">
        {/* 外圈方位标注 */}
        {ANIMATION_ORDER.map(branch => {
          const [row, col] = BRANCH_GRID_POS[branch];
          const style: React.CSSProperties = {
            position: 'absolute',
            fontSize: 11,
            fontWeight: 500,
            letterSpacing: '0.06em',
            color: 'var(--tx-2)',
            lineHeight: 1,
            whiteSpace: 'nowrap',
          };
          if (row === 1) {
            style.top = 5;
            style.left = `${(col - 0.5) * 25}%`;
            style.transform = 'translateX(-50%)';
          } else if (row === 4) {
            style.bottom = 5;
            style.left = `${(col - 0.5) * 25}%`;
            style.transform = 'translateX(-50%)';
          } else if (col === 1) {
            style.left = 0;
            style.top = `${(row - 0.5) * 25}%`;
            style.transform = 'translateY(-50%)';
          } else {
            style.right = 0;
            style.top = `${(row - 0.5) * 25}%`;
            style.transform = 'translateY(-50%)';
          }
          return (
            <span key={`dir-${branch}`} style={style} aria-hidden>
              {BRANCH_DIRECTION[branch]}
            </span>
          );
        })}

        {/* 4x4 命盘网格（含 SVG 叠加层） */}
        <div
          className="grid rounded-xl overflow-hidden relative"
          style={{
            gridTemplateColumns: 'repeat(4, 1fr)',
            gridTemplateRows: 'repeat(4, auto)',
            gap: '1px',
            background: 'var(--bdr-med)',
            border: '1px solid var(--bdr-med)',
            boxShadow: 'var(--sh-md)',
          }}
        >
          {ANIMATION_ORDER.map((branch, i) => {
            const [row, col] = BRANCH_GRID_POS[branch];
            const palace = palaceMap[branch];
            if (!palace) return null;
            return (
              <div key={branch} style={{ gridRow: row, gridColumn: col, background: 'var(--bg-card)' }}>
                <PalaceCell
                  palace={palace}
                  shierShen={{
                    boshi: boshiShenName(chart.lunarInfo.yearStem, chart.birthInfo.gender, branch),
                    jiangQian: jiangQianShenName(shierShenAnchorBranch, branch),
                    suiQian: suiQianShenName(shierShenAnchorBranch, branch),
                  }}
                  onClick={() => handlePalaceClick(branch)}
                  onStarClick={(star) => onStarSelect?.(star, palace)}
                  isSelected={selectedBranch === branch}
                  isSanFang={!!(sanFangSet?.has(branch) && selectedBranch !== branch)}
                  isYunxian={yunxianBranch === branch}
                  nameOverride={nameOverrides?.[branch]}
                  delay={i * 0.03}
                  overlayStarSiHua={overlayData}
                  overlayLabel={overlayLabel}
                  onSiHuaClick={(starName, siHua) => onSiHuaClick?.(starName, siHua, view)}
                />
              </div>
            );
          })}

          {/* 中央信息区（可点击 → 复位本命） */}
          <motion.button
            type="button"
            onClick={() => (onResetSelection ? onResetSelection() : mingPalace && onPalaceSelect?.(mingPalace))}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            title="点中宫复位：清除选中宫位与连线"
            aria-label="点中宫复位：清除选中宫位与连线"
            className="palace-center-tile flex flex-col items-center justify-center p-4 gap-3 cursor-pointer"
            style={{
              gridRow: '2 / 4',
              gridColumn: '2 / 4',
              background: 'var(--bg-card)',
              border: 'none',
              color: 'inherit',
              borderRadius: 0,
            }}
          >
            <div
              className="text-4xl select-none leading-none"
              style={{ color: 'var(--ac)', opacity: 0.25 }}
            >
              ☯
            </div>

            <div className="text-center space-y-1.5">
              <div className="text-[12px] tracking-[0.26em] font-semibold" style={{ color: 'var(--ac)' }}>
                紫微斗数
              </div>
              <div className="text-[13px] space-y-0.5" style={{ color: 'var(--tx-2)' }}>
                <div>
                  命宫 <span className="font-semibold" style={{ color: 'var(--tx-0)' }}>{BRANCHES[chart.mingGongBranch]}</span>
                </div>
                <div>
                  身宫 <span className="font-medium" style={{ color: 'var(--tx-1)' }}>{BRANCHES[chart.shenGongBranch]}</span>
                </div>
                <div className="text-[12px] font-medium" style={{ color: 'var(--tx-1)' }}>{chart.wuxingJuName}</div>
              </div>
            </div>

            {chart.currentDaXianIndex >= 0 && (() => {
              const dx = chart.daXians[chart.currentDaXianIndex];
              if (!dx) return null;
              return (
                <div
                  className="rounded-lg px-3.5 py-2 text-center"
                  style={{ background: 'var(--bg-1)', border: '1px solid var(--bdr-med)' }}
                >
                  <div className="text-[11px] font-medium" style={{ color: 'var(--tx-2)' }}>当前大限</div>
                  <div className="text-[15px] font-bold tabular-nums mt-0.5" style={{ color: 'var(--tx-0)' }}>
                    {dx.startAge}–{dx.endAge}岁
                  </div>
                  <div className="text-[12px] font-medium" style={{ color: 'var(--ac)' }}>{dx.palaceName}</div>
                </div>
              );
            })()}

            <div className="text-[11.5px] text-center leading-relaxed font-mono" style={{ color: 'var(--tx-2)' }}>
              {chart.lunarInfo.lunarYear}·{chart.lunarInfo.isLeapMonth ? '闰' : ''}
              {chart.lunarInfo.lunarMonth}·{chart.lunarInfo.lunarDay}
            </div>
          </motion.button>

          {/* ── 三方四正 SVG 连线 ── */}
          {yunxianBranch !== null && (
            <svg
              className="pointer-events-none"
              style={{ position: 'absolute', inset: 0, zIndex: 14 }}
              width="100%"
              height="100%"
              aria-hidden
            >
              {(() => {
                const P = BRANCH_SVG_POS;
                const [self, opposite, san1, san2] = getSanFangSiZheng(yunxianBranch);
                const quad = [self, san1, san2];
                const stroke = 'var(--yx-daxian)';
                return (
                  <>
                    {yunxianBranch !== chart.mingGongBranch && (
                      <line
                        x1={`${P[chart.mingGongBranch][0]}%`}
                        y1={`${P[chart.mingGongBranch][1]}%`}
                        x2={`${P[self][0]}%`}
                        y2={`${P[self][1]}%`}
                        stroke={stroke}
                        strokeWidth="1.4"
                        strokeDasharray="5,4"
                        opacity="0.55"
                      />
                    )}

                    <line
                      x1={`${P[self][0]}%`} y1={`${P[self][1]}%`}
                      x2={`${P[opposite][0]}%`} y2={`${P[opposite][1]}%`}
                      stroke={stroke} strokeWidth="1.2" strokeDasharray="4,4" opacity="0.45"
                    />

                    {[0, 1, 2].map(i => {
                      const a = P[quad[i]];
                      const b = P[quad[(i + 1) % 3]];
                      return (
                        <line
                          key={i}
                          x1={`${a[0]}%`} y1={`${a[1]}%`}
                          x2={`${b[0]}%`} y2={`${b[1]}%`}
                          stroke={stroke} strokeWidth="1.2" strokeDasharray="4,4" opacity="0.45"
                        />
                      );
                    })}

                    {[self, opposite, san1, san2].map((br, i) => (
                      <circle
                        key={br}
                        cx={`${P[br][0]}%`} cy={`${P[br][1]}%`} r={i === 0 ? 3.5 : 2.5}
                        fill={stroke} opacity={i === 0 ? 0.85 : 0.45}
                      />
                    ))}
                  </>
                );
              })()}
            </svg>
          )}

          <AnimatePresence>
            {sanFangBranches !== null && (
              <motion.div
                key={`sf-${selectedBranch}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="pointer-events-none"
                style={{ position: 'absolute', inset: 0, zIndex: 20 }}
              >
                <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" style={{ display: 'block' }}>
                  {(() => {
                    const p0 = BRANCH_SVG_POS[sanFangBranches[0]];
                    const p1 = BRANCH_SVG_POS[sanFangBranches[1]];
                    const p2 = BRANCH_SVG_POS[sanFangBranches[2]];
                    const p3 = BRANCH_SVG_POS[sanFangBranches[3]];
                    const dash = '6,5';
                    const stroke = 'var(--ac)';
                    const sw = '1.8';
                    return (
                      <>
                        <line x1={`${p0[0]}%`} y1={`${p0[1]}%`} x2={`${p1[0]}%`} y2={`${p1[1]}%`}
                          stroke={stroke} strokeWidth={sw} strokeDasharray={dash} strokeLinecap="round" opacity="0.65" />
                        <line x1={`${p0[0]}%`} y1={`${p0[1]}%`} x2={`${p2[0]}%`} y2={`${p2[1]}%`}
                          stroke={stroke} strokeWidth={sw} strokeDasharray={dash} strokeLinecap="round" opacity="0.65" />
                        <line x1={`${p2[0]}%`} y1={`${p2[1]}%`} x2={`${p3[0]}%`} y2={`${p3[1]}%`}
                          stroke={stroke} strokeWidth={sw} strokeDasharray={dash} strokeLinecap="round" opacity="0.65" />
                        <line x1={`${p3[0]}%`} y1={`${p3[1]}%`} x2={`${p0[0]}%`} y2={`${p0[1]}%`}
                          stroke={stroke} strokeWidth={sw} strokeDasharray={dash} strokeLinecap="round" opacity="0.65" />
                        {[p0, p1, p2, p3].map((p, i) => (
                          <circle key={i} cx={`${p[0]}%`} cy={`${p[1]}%`} r={i === 0 ? 4 : 3}
                            fill={stroke} opacity={i === 0 ? 0.9 : 0.55} />
                        ))}
                      </>
                    );
                  })()}
                </svg>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* 图例 */}
      <div className="mt-1.5 flex items-center justify-center gap-2 text-[12px] flex-wrap">
        {[
          { h: '化禄', cls: 'badge-lu' },
          { h: '化权', cls: 'badge-quan' },
          { h: '化科', cls: 'badge-ke' },
          { h: '化忌', cls: 'badge-ji' },
        ].map(({ h, cls }) => (
          <span key={h} className={`rounded-full px-2.5 py-0.5 font-semibold ${cls}`}>{h}</span>
        ))}
        <span
          className="px-2.5 py-0.5 rounded-full font-medium"
          style={{ color: 'var(--tx-2)', border: '1px solid var(--bdr-med)', background: 'var(--bg-card)' }}
        >
          点击宫位看三方四正 · 中宫复位
        </span>
      </div>
    </div>
  );
}
