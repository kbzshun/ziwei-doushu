import { BRANCHES, STEMS } from '@/lib/ziwei/constants';
import { detectPatterns } from '@/lib/ziwei/patterns';
import type { Star, ZiweiChart } from '@/lib/ziwei/types';

function formatStar(s: Star): string {
  const parts: string[] = [s.name];
  if (s.brightnessRaw) parts.push(`(${s.brightnessRaw})`);
  if (s.siHua) parts.push(`[化${s.siHua}]`);
  return parts.join('');
}

/**
 * 将 ZiweiChart 转为纯中文可读盘面摘要，避免向大模型暴露英文属性名（如 daXians / branch / startAge），
 * 从源头防止输出中混入代码字段名或数字索引。
 */
export function formatChartForAI(chart: ZiweiChart): string {
  const b = chart.birthInfo;
  const l = chart.lunarInfo;
  const birthYear = b.year;
  const currentDx = chart.daXians[chart.currentDaXianIndex];

  const lines: string[] = [];

  lines.push('【命主基本信息】');
  lines.push(
    `性别：${b.gender === 'male' ? '男' : '女'}${chart.yinYangGender ? `（${chart.yinYangGender}）` : ''}；` +
    `公历：${b.year}年${b.month}月${b.day}日 ${BRANCHES[b.hour]}时；` +
    `农历：${l.lunarYear}年${l.isLeapMonth ? '闰' : ''}${l.lunarMonth}月${l.lunarDay}日；` +
    `当前虚岁：${chart.currentAge}岁`,
  );
  if (l.fourPillars?.length) {
    lines.push(`四柱八字：${l.fourPillars.join(' ')}`);
  }
  lines.push(
    `命宫地支：${BRANCHES[chart.mingGongBranch]}宫；身宫地支：${BRANCHES[chart.shenGongBranch]}宫；` +
    `五行局：${chart.wuxingJuName}` +
    `${chart.mingZhu ? `；命主：${chart.mingZhu}` : ''}` +
    `${chart.shenZhu ? `；身主：${chart.shenZhu}` : ''}`,
  );
  if (currentDx) {
    const startCal = birthYear + currentDx.startAge - 1;
    const endCal = birthYear + currentDx.endAge - 1;
    lines.push(
      `当前所在大限：第${chart.currentDaXianIndex + 1}步大限（${currentDx.startAge}–${currentDx.endAge}虚岁，公历${startCal}–${endCal}年），行${currentDx.palaceName}（${BRANCHES[currentDx.palaceBranch]}位）`,
    );
  }

  lines.push('');
  lines.push('【十二宫位星曜分布】');
  for (const p of chart.palaces) {
    const ganzhi = `${STEMS[p.stem]}${BRANCHES[p.branch]}`;
    const tags: string[] = [];
    if (p.isMingGong) tags.push('命宫所在');
    if (p.isShenGong) tags.push('身宫所在');
    if (p.isCurrentDaXian) tags.push('当前大限所在');
    if (p.daXianAge) {
      const sCal = birthYear + p.daXianAge[0] - 1;
      const eCal = birthYear + p.daXianAge[1] - 1;
      tags.push(`大限${p.daXianAge[0]}–${p.daXianAge[1]}岁/${sCal}–${eCal}年`);
    }

    const majors = p.stars.filter(s => s.type === 'major').map(formatStar);
    const luckies = p.stars.filter(s => s.type === 'lucky').map(formatStar);
    const shas = p.stars.filter(s => s.type === 'sha').map(formatStar);
    const minors = p.stars.filter(s => s.type === 'minor').map(formatStar);

    const starSegments: string[] = [];
    if (majors.length > 0) {
      starSegments.push(`主星：${majors.join('、')}`);
    } else if (p.borrowedStars && p.borrowedStars.length > 0) {
      starSegments.push(`空宫（借对宫${p.borrowedFromName ?? ''}主星：${p.borrowedStars.join('、')}）`);
    } else {
      starSegments.push('空宫');
    }
    if (luckies.length > 0) starSegments.push(`吉星：${luckies.join('、')}`);
    if (shas.length > 0) starSegments.push(`煞星：${shas.join('、')}`);
    if (minors.length > 0) starSegments.push(`杂曜：${minors.join('、')}`);
    if (p.selfSihua && p.selfSihua.length > 0) {
      starSegments.push(`宫干自化：${p.selfSihua.map(x => `${x.starName}自化${x.siHua}`).join('、')}`);
    }

    lines.push(`- ${p.name}（${ganzhi}位${tags.length ? `，${tags.join('，')}` : ''}）：${starSegments.join('；')}`);
  }

  lines.push('');
  lines.push('【十二步大限时间轴】');
  chart.daXians.forEach((dx, idx) => {
    const sCal = birthYear + dx.startAge - 1;
    const eCal = birthYear + dx.endAge - 1;
    const mark = idx === chart.currentDaXianIndex ? '【当前大限】' : idx === chart.currentDaXianIndex + 1 ? '【下一大限】' : '';
    const hua = dx.siHua
      ? `；大限宫干(${dx.siHua.stemName})四化：${dx.siHua.lu}化禄、${dx.siHua.quan}化权、${dx.siHua.ke}化科、${dx.siHua.ji}化忌`
      : '';
    lines.push(
      `- 第${idx + 1}步大限${mark}：${dx.startAge}–${dx.endAge}虚岁（公历${sCal}–${eCal}年），行${dx.palaceName}（${BRANCHES[dx.palaceBranch]}位）${hua}`,
    );
  });

  const patterns = detectPatterns(chart);
  if (patterns.length > 0) {
    lines.push('');
    lines.push('【命盘格局识别】');
    for (const pat of patterns) {
      lines.push(`- ${pat.name}（${pat.palaces.join('、')}）：${pat.description}`);
    }
  }

  return lines.join('\n');
}
