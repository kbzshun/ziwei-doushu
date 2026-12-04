'use client';
import { motion } from 'framer-motion';
import type { Palace, Star } from '@/lib/ziwei/types';
import { STEMS, BRANCHES } from '@/lib/ziwei/constants';
import clsx from 'clsx';

interface ShierShenDisplay {
  boshi: string;
  jiangQian: string;
  suiQian: string;
}

interface PalaceCellProps {
  palace: Palace;
  shierShen?: ShierShenDisplay;
  onClick?: () => void;
  onStarClick?: (star: Star) => void;
  isSelected?: boolean;
  isSanFang?: boolean;
  /** 当前运限命宫：画在格子自身边框上，避免绝对定位错位 */
  isYunxian?: boolean;
  /** 运限宫名覆盖，如「大限官禄宫」；有值时替代本命宫名显示 */
  nameOverride?: string;
  delay?: number;
  /** 叠加四化：星名 → 四化类型（'禄'/'权'/'科'/'忌'） */
  overlayStarSiHua?: Record<string, string>;
  /** 叠加标签：'年'（流年）或 '限'（大限） */
  overlayLabel?: string;
  /** 点击叠加四化 badge 回调 */
  onSiHuaClick?: (starName: string, siHua: string) => void;
}

const SIHUA_CLASS: Record<string, string> = {
  '禄': 'badge-lu',
  '权': 'badge-quan',
  '科': 'badge-ke',
  '忌': 'badge-ji',
};

const SiHuaBadge = ({
  siHua,
  overlay,
  label,
  onClick,
}: {
  siHua: string;
  overlay?: boolean;
  label?: string;
  onClick?: (e: React.MouseEvent) => void;
}) => (
  <span
    className={clsx(
      'mt-0.5 inline-flex items-center rounded-sm px-1 py-0.5 text-[10px] font-bold leading-none',
      SIHUA_CLASS[siHua],
      overlay && '!border-dashed',
      onClick && 'cursor-pointer hover:brightness-95',
    )}
    onClick={onClick}
  >
    {overlay && label && <span className="mr-0.5 opacity-85">{label}</span>}
    {siHua}
  </span>
);

/** 单颗星：竖排名 + 下方亮度 */
function StarColumn({
  star,
  overlaySiHua,
  overlayLabel,
  onStarClick,
  onSiHuaClick,
}: {
  star: Star;
  overlaySiHua?: string;
  overlayLabel?: string;
  onStarClick?: (star: Star) => void;
  onSiHuaClick?: (starName: string, siHua: string) => void;
}) {
  const isMajor = star.type === 'major';
  const color = isMajor ? 'var(--tx-0)' : 'var(--tx-1)';
  return (
    <div className="flex flex-col items-center">
      <div
        className={clsx(
          'flex cursor-pointer items-center leading-[1.08] tracking-tight transition-opacity hover:opacity-75',
          isMajor ? 'text-[15px] font-bold' : 'text-[13.5px] font-semibold',
        )}
        style={{ color }}
        onClick={(e) => { e.stopPropagation(); onStarClick?.(star); }}
      >
        {/* 竖排用 writing-mode，保持星名是单个文本节点，便于朗读与检索 */}
        <span style={{ writingMode: 'vertical-rl' }}>{star.name}</span>
      </div>
      {star.brightnessRaw && (
        <span
          className="mt-0.5 text-[10.5px] font-medium leading-none"
          style={{
            color: star.brightness === 'bright'
              ? 'var(--ac)'
              : 'var(--tx-2)',
          }}
        >
          {star.brightnessRaw}
        </span>
      )}
      {star.siHua && <SiHuaBadge siHua={star.siHua} />}
      {overlaySiHua && (
        <SiHuaBadge
          siHua={overlaySiHua}
          overlay
          label={overlayLabel}
          onClick={(e) => { e.stopPropagation(); onSiHuaClick?.(star.name, overlaySiHua); }}
        />
      )}
    </div>
  );
}

export default function PalaceCell({
  palace, onClick, onStarClick, isSelected, isSanFang, isYunxian, delay = 0,
  overlayStarSiHua, overlayLabel, onSiHuaClick, nameOverride, shierShen,
}: PalaceCellProps) {
  const { branch, stem, name, stars, daXianAge, isCurrentDaXian, isMingGong, isShenGong } = palace;
  const ganzhi = `${STEMS[stem]}${BRANCHES[branch]}`;

  // 主星 / 六吉 / 六煞 竖排在格子上部
  const shown = stars.filter(s => s.type === 'major' || s.type === 'lucky' || s.type === 'sha');
  // 其余杂曜排在左下
  const tiny = stars.filter(s => s.type === 'minor');

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3, delay, ease: 'easeOut' }}
      onClick={onClick}
      className="palace-cell relative flex h-full cursor-pointer flex-col p-2 transition-colors duration-150"
      style={{
        minHeight: '118px',
        background: isSelected ? 'var(--ac-bg)' : 'var(--bg-card)',
        boxShadow: [
          isYunxian ? 'inset 0 0 0 2px var(--yx-daxian)' : '',
          isCurrentDaXian ? 'inset 3px 0 0 var(--ac)' : '',
          isSelected ? 'inset 0 0 0 2px var(--ac)' : '',
          isSanFang ? 'inset 0 0 0 1.5px var(--ac-bdr)' : '',
        ].filter(Boolean).join(', ') || 'none',
      }}
    >
      {/* 星曜区 */}
      <div className="flex flex-1 flex-wrap content-start gap-x-2 gap-y-1.5">
        {shown.length === 0 && (
          <span className="text-[12px] italic" style={{ color: 'var(--tx-2)' }}>空宫</span>
        )}
        {shown.map(star => (
          <StarColumn
            key={star.name}
            star={star}
            overlaySiHua={overlayStarSiHua?.[star.name]}
            overlayLabel={overlayLabel}
            onStarClick={onStarClick}
            onSiHuaClick={onSiHuaClick}
          />
        ))}
      </div>

      {/* 底部：左侧杂曜，右侧干支 / 大限 / 宫名 */}
      <div className="mt-1.5 flex items-end justify-between gap-1.5">
        <div
          className="flex max-w-[56%] flex-wrap gap-x-1.5 gap-y-0.5 text-[10.5px] leading-[1.3]"
          style={{ color: 'var(--tx-2)' }}
        >
          {tiny.map(s => (
            <span key={s.name} className="inline-flex items-center">
              {s.name}{s.brightnessRaw ? `[${s.brightnessRaw}]` : ''}
              {s.siHua && <SiHuaBadge siHua={s.siHua} />}
            </span>
          ))}
        </div>

        <div className="shrink-0 text-right leading-[1.3]">
          <div className="font-mono text-[11.5px] font-semibold" style={{ color: 'var(--tx-0)' }}>
            {ganzhi}
          </div>
          {daXianAge && (
            <div
              className="font-mono text-[10.5px] font-medium tabular-nums"
              style={{ color: isCurrentDaXian ? 'var(--ac)' : 'var(--tx-2)' }}
            >
              {daXianAge[0]}-{daXianAge[1]}
            </div>
          )}
          <div className="flex items-center justify-end gap-1 mt-0.5">
            {isMingGong && (
              <span
                className="rounded-sm px-1 text-[10px] font-bold leading-tight"
                style={{ color: 'var(--ji)', border: '1px solid var(--ji)' }}
              >
                命
              </span>
            )}
            {isShenGong && (
              <span
                className="rounded-sm px-1 text-[10px] font-semibold leading-tight"
                style={{ color: 'var(--tx-1)', border: '1px solid var(--bdr-heavy)' }}
              >
                身
              </span>
            )}
            <span
              className="palace-cell-name text-[12.5px] font-bold"
              style={{ color: isMingGong ? 'var(--ac)' : 'var(--tx-0)' }}
            >
              {nameOverride ?? name}
            </span>
          </div>
        </div>
      </div>

      {/* 宫底左下角竖排：博士、将前、岁前；三组数据均由 ChartBoard 按当前视图计算。 */}
      {shierShen && (
        <div
          className="flex flex-col items-start mt-1 pt-0.5 text-[8px] leading-tight"
          style={{ borderTop: '1px dashed var(--t-border)', color: 'var(--t-faint)' }}
        >
          <span data-shier-shen="boshi" className="text-violet-500/70">{shierShen.boshi}</span>
          <span data-shier-shen="jiangQian">{shierShen.jiangQian}</span>
          <span data-shier-shen="suiQian">{shierShen.suiQian}</span>
        </div>
      )}

    </motion.div>
  );
}
