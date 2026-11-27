'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ZiweiChart, Palace } from '@/lib/ziwei/types';
import type { TimeView } from './TimeNav';
import AiContent from './AiContent';
import RadarChart from './RadarChart';
import { parseInsightExtras, stripMachineSections } from '@/lib/ai/radar';
import type { YunxianSelection, YunxianView } from '@/lib/ziwei/yunxian';
import { yunxianLabel, normalizePalaceName } from '@/lib/ziwei/yunxian';
import { BRANCHES, STEMS } from '@/lib/ziwei/constants';
import {
  clearAnalysis,
  loadAnalysisHistory,
  removeAnalysis,
  saveAnalysis,
  type AnalysisRecord,
} from '@/lib/history';
import AnalysisHistory, { AnalysisRecordView } from './AnalysisHistory';
import { isFreeKey, isPro, setPro } from '@/lib/entitlements';

/* ══════════════════════════════════════════════════════════
   交互模型：一个主题 = 一节内容（section）
   - 点「感情」只显示感情的解读，不再把新内容追加到旧内容后面；
   - 每节自己的追问、自己的流式状态，互不串台；
   - 已生成的节会被缓存，切回来直接显示，不重复请求。
   主题分两层：6 个领域主题 + 7 个宫位主题（与主题重叠的 5 宫不重复列出）。
   ══════════════════════════════════════════════════════════ */

export interface InsightTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface InsightSection {
  key: string;
  label: string;
  hint?: string;
  tier?: 'free' | 'pro';
  messages: InsightTurn[];
  loading: boolean;
  error?: string;
  lastPrompt?: string;
}

export interface SelectedSiHua {
  starName: string;
  siHua: string;
  view: TimeView;
}

export interface InsightApi {
  sections: Record<string, InsightSection>;
  dynamicKeys: string[];
  activeKey: string;
  active: InsightSection | undefined;
  setActiveKey: (key: string) => void;
  openTopic: (key: string) => void;
  openPalace: (palace: Palace) => void;
  /** 选中某个运限（大限 / 流年 / 流月 / 流日 / 流时）→ 生成对应解读 */
  openPeriod: (
    sel: YunxianSelection,
    info: { caption: string; stemName?: string; starHua: Record<string, string> },
  ) => void;
  ask: (text: string) => void;
  retry: () => void;
  anyLoading: boolean;
  loadedCount: number;
  pro: boolean;
  entitlementsReady: boolean;
  devProAllowed: boolean;
  devBusy: boolean;
  toggleDevPro: () => Promise<void>;
  reanalyzeCurrentPro: () => void;
  quota: { used: number; limit: number; remaining: number } | null;
  planInfo: string | null;
  /** 被拦截的付费功能 key，非空时前端显示升级弹层 */
  upsellKey: string | null;
  dismissUpsell: () => void;
  /** 主动弹出升级层（用于锁定标签点击） */
  requestUpgrade: (key: string) => void;
  /** 重新拉取身份与套餐（核销成功后调用，避免整页刷新丢失命盘） */
  refreshEntitlements: () => Promise<void>;
}

const TOPICS = [
  { key: 'overview',    label: '命格总览', hint: '命格总览' },
  { key: 'wealth',      label: '财运',     hint: '财运模式' },
  { key: 'career',      label: '事业',     hint: '事业格局' },
  { key: 'love',        label: '感情',     hint: '感情婚姻' },
  { key: 'personality', label: '性格',     hint: '性格特质' },
  { key: 'health',      label: '健康',     hint: '健康运势' },
] as const;

export const TOPIC_KEYS: string[] = TOPICS.map(t => t.key);

/** 锁图标（付费功能标识），不引入图标库 */
function LockIcon({ size = 9 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="10" width="16" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

/** 宫位主题：命宫/财帛/官禄/夫妻/疾厄已由上面 6 个主题覆盖，不重复列出 */
const PALACE_TABS: { name: string; label: string }[] = [
  { name: '兄弟宫', label: '兄弟合伙' },
  { name: '子女宫', label: '子女' },
  { name: '迁移宫', label: '迁移外出' },
  { name: '交友宫', label: '人际贵人' },
  { name: '田宅宫', label: '田宅' },
  { name: '福德宫', label: '福德' },
  { name: '父母宫', label: '父母长辈' },
];

const TOPIC_PROMPTS: Record<string, string> = {
  overview: `请为这份命盘生成专业版「命格总览」深度解析。注意：每个判断必须先交代「盘面依据（星曜+宫位+庙旺利陷+四化）」，再用普通人看得懂的大白话翻译其现实含义，严禁堆砌术语不解释。

严格按以下结构输出（保留全部小标题，不自造额外小节）：

**【六维评分】**
只输出一行 JSON，键固定为综合/事业/财运/感情/性格/健康，值取 0-100 的整数，不要任何解释：
{"综合":78,"事业":82,"财运":70,"感情":65,"性格":80,"健康":72}

**【核心优势】**
一句话精准总结此盘最稳的天赋与做事方式（30字内）。

**【关系模式】**
一句话总结命主在亲密与人际关系里的默认相处模式（30字内）。

**【成长课题】**
一句话点出此盘最容易内耗或需要刻意修炼的地方（30字内）。

**【命局核心与底层逻辑】**
结合命宫主星（若为空宫说明借对宫何星）、庙旺利陷亮度、辅煞星及生年四化，用「盘面依据 → 白话解读」的方式讲清命主的性格底色、决策习惯与人生主轴。

**【三方四正联动格局】**
拆解命宫、财帛宫、官禄宫、迁移宫四宫如何互相支援或牵制（如某宫有化禄/化权如何带动全局，某宫见煞星/化忌意味着什么现实阻力），并点明已成型的古典格局及其现代意义。

**【阶段时间线与大限走势】**
根据命盘中的出生年份、当前虚岁与十二步大限时间轴，按具体虚岁与公历年份区间分段分析（勿出现英文或字段名）：
1. 当前大限（标明虚岁区间、对应公历年份及所行宫位）：当下10年的人生重心、机遇所在与避坑提示；
2. 下一大限（标明虚岁区间、对应公历年份及所行宫位）：即将迎来的节奏转换与提前准备方向；
3. 近 1–3 年节奏建议：结合大限底色给出近期进退策略（宜守成蓄力还是主动突破）。

**【可执行行动指南】**
结合此命盘给出 3 条具体到行为的建议（用 1. 2. 3. 编号），说清「做什么、怎么做、避开什么误区」。`,

  love: `请为这份命盘生成专业版「感情婚姻」深度解析。每个判断均须「盘面依据 → 白话解读」，让读者一眼看懂：

**【感情格局定调】**
用一两句话点出命主感情的整体基调、容易吸引的伴侣类型与关系模式。

**【夫妻宫与福德宫详批】**
结合夫妻宫主星（空宫则看借对宫）、亮度、辅煞星与生年四化，以及福德宫（情绪安全感与婚姻耐受力），解释命主在恋爱/婚姻里的真实需求、付出方式与相处盲区。

**【三方联动与外部影响】**
分析官禄宫（工作节奏对感情的挤压或促进）、迁移宫与交友宫对桃花机遇及关系稳定性的影响。

**【感情阶段时间线】**
结合命盘出生年份、当前虚岁与十二步大限时间轴，标明具体虚岁与公历年份区间（用纯中文表述）：
1. 当前大限（XX–XX岁，约 XXXX–XXXX 年，行〇〇宫）：这段 10 年感情主旋律、适合推进/磨合的节点及需防的情感波动；
2. 下一大限（XX–XX岁，约 XXXX–XXXX 年，行〇〇宫）：关系重心的变化趋势。

**【感情经营建议】**
用 1. 2. 3. 给出 3 条可落地的伴侣选择与沟通磨合建议。`,

  career: `请为这份命盘生成专业版「事业格局」深度解析。每个判断均须「盘面依据 → 白话解读」，说清适合什么赛道路线：

**【事业格局定调】**
一句话点明命主适合体制内/专业深耕、管理带队还是独立创业，以及核心职场竞争力所在。

**【官禄宫与命宫详批】**
结合官禄宫与命宫主星、庙旺利陷、辅煞与四化飞星，分析命主的工作风格、抗压能力、权力欲与升迁/掌权特征。

**【财帛迁移联动与行业适配】**
结合财帛宫（变现方式）与迁移宫（外出/跨界/贵人舞台），说明适合的行业属性（技术、管理、金融、文创、贸易等）与职场贵人来源。

**【事业发展时间线】**
结合命盘出生年份、当前虚岁与十二步大限时间轴，标明具体虚岁与公历年份区间（用纯中文表述）：
1. 当前大限（XX–XX岁，约 XXXX–XXXX 年，行〇〇宫）：当下 10 年事业主战场、适合冲刺还是打基础、最需防范的职场风险；
2. 下一大限（XX–XX岁，约 XXXX–XXXX 年，行〇〇宫）：事业转型或跃迁的时间窗口。

**【职场与职业建议】**
用 1. 2. 3. 给出 3 条具体可执行的职业选择与工作方法建议。`,

  wealth: `请为这份命盘生成专业版「财运模式」深度解析。每个判断均须「盘面依据 → 白话解读」：

**【财运格局定调】**
一句话点明命主属于正财稳蓄型、专业变现型还是波动开拓型，以及守财能力如何。

**【财帛宫与赚钱逻辑】**
分析财帛宫主星、亮度、辅煞与四化（尤其是禄存、化禄、化忌或地空地劫），用白话讲清钱从哪里来、最容易因何破耗。

**【田宅宫（财库）与福德宫】**
结合田宅宫（储蓄沉淀与不动产运）与福德宫（消费心态与理财习惯），判断能不能留住钱、适合稳健置业还是流动周转。

**【财运阶段时间线】**
结合命盘出生年份、当前虚岁与十二步大限时间轴，标明具体虚岁与公历年份区间（用纯中文表述）：
1. 当前大限（XX–XX岁，约 XXXX–XXXX 年，行〇〇宫）：这段 10 年进财重心、适合扩张还是风控；
2. 下一大限（XX–XX岁，约 XXXX–XXXX 年，行〇〇宫）：财富结构变化趋势与关键节点。

**【财务配置建议】**
用 1. 2. 3. 给出 3 条具体可执行的生活财务与风险控制建议（不作具体金融投资产品推荐）。`,

  health: `请为这份命盘生成专业版「健康与调养」深度解析（仅从传统命理角度提示体质倾向，不做任何医学诊断）：

**【体质基调总评】**
结合命宫与疾厄宫五行属性，概括命主先天气血强弱与最需留意的系统。

**【疾厄宫星曜与隐患拆解】**
分析疾厄宫主星、庙旺利陷及煞星/化忌情况，结合倪海厦《天纪》与中医五行对应关系，用通俗语言说明对应的身体部位（如脾胃消化、心火睡眠、肝胆情绪、肺气呼吸、肾水泌尿等）及常见诱因。

**【大限健康时间线】**
结合命盘出生年份、当前虚岁与十二步大限时间轴，标明当前大限（XX–XX岁，XXXX–XXXX 年）与下一大限（XX–XX岁，XXXX–XXXX 年）中，哪一阶段压力较大、需重点防范过劳或情绪内耗。

**【日常作息与预防建议】**
用 1. 2. 3. 给出具体作息、饮食、运动与情绪调节建议，并提示身体如有不适请及时正规就医。`,

  personality: `请为这份命盘生成专业版「性格底色」深度解析。每个判断均须「盘面依据 → 白话解读」：

**【核心性格画像】**
一句话精准概括命主外在给人的第一印象与内在真实性格的反差或统一。

**【命宫主星与内在驱动力】**
拆解命宫主星（或借星）、亮度及四化，说明命主看重什么价值（成就、安全感、自由、尊严或关系）、面对压力时的本能反应。

**【三方与福德宫的隐性面向】**
结合福德宫（精神世界与情绪出口）、迁移宫（社交面具）与交友宫，还原命主在职场、亲密关系和独处时的不同侧面。

**【心性成长时间线】**
结合当前大限与下一大限（标明虚岁与对应公历年份），说明人生不同阶段性格会如何被磨砺或舒展。

**【自我调节建议】**
用 1. 2. 3. 给出 3 条帮助命主扬长避短、减少内耗的具体做法。`,
};

/**
 * 免费版文案：只要结论，不要长篇论证。
 * 结构里的【六维评分】【核心优势】【关系模式】【成长课题】是前端解析用的锚点，不能改名。
 */
const FREE_PROMPTS: Record<string, string> = {
  overview: `请给这份命盘做总览，篇幅必须短。严格按下面的结构输出，总字数不超过 260 字：

**【六维评分】**
只输出一行 JSON，键固定为综合/事业/财运/感情/性格/健康，值取 0-100 的整数，不要任何解释：
{"综合":78,"事业":82,"财运":70,"感情":65,"性格":80,"健康":72}

**【一句话定调】**
20 字以内的一句总论。

**【一句话展开】**
2-3 句，说清这个命盘的底层逻辑，不要举例。

**【核心优势】**
1 句，落到具体可验证的做事方式。

**【关系模式】**
1 句，他与人的默认相处方式。

**【成长课题】**
1 句，他最该修炼、最容易卡住的地方。`,

  wealth: `请点评财运，篇幅要短。按结构输出，总字数不超过 200 字：

**【财运定性】**
1 句，点明进财方式与最大风险。

**【一句话展开】**
2 句，说清判断依据（哪颗星、落哪个宫、庙旺利陷）。

**【建议】**
1 句可直接执行的做法。`,

  career: `请点评事业，篇幅要短。按结构输出，总字数不超过 200 字：

**【事业定性】**
1 句，点明适合的路径与最大的短板。

**【一句话展开】**
2 句，说清判断依据（官禄宫主星、三方四正怎么帮或拖）。

**【建议】**
1 句可直接执行的做法。`,

  love: `请点评感情婚姻，篇幅要短。按结构输出，总字数不超过 200 字：

**【感情定性】**
1 句，点明感情模式与最容易出的问题。

**【一句话展开】**
2 句，说清判断依据（夫妻宫主星与四化）。

**【建议】**
1 句可直接执行的做法。`,

  personality: `请点评性格，篇幅要短。按结构输出，总字数不超过 200 字：

**【性格定性】**
1 句，点明他最鲜明的性格特征。

**【一句话展开】**
2 句，说清这个性格在生活里怎么表现。

**【建议】**
1 句可直接执行的做法。`,

  health: `请点评健康，篇幅要短。按结构输出，总字数不超过 200 字：

**【健康定性】**
1 句，点出需要留意的方向（只做传统命理提示，不下医学结论）。

**【一句话展开】**
2 句，说清依据（疾厄宫主星与煞星）。

**【建议】**
1 句生活方式建议，并提示有不适及时就医。`,
};

/** 免费版统一篇幅约束 */
const LITE_RULES = '\n\n【篇幅·硬性要求，超字数视为不合格】全文不超过 300 字。禁止使用 Markdown 标题（#、##、###）和项目符号列表，只能使用 **【小节名】** 作为标题；每一节最多 2 句话；总段数不超过 5 段。只给结论和一句依据，不引用古籍、不列星曜清单、不写铺垫和免责说明。';

/** 付费版深度规则：专业、结构一致、白话易懂、带具体时间线 */
const DEEP_RULES = `

【专业版撰写规范——务必严格遵守】
1. 小节结构：严格使用上面提示词要求的 **【小节名】**，不要另起炉灶增删或重复相同小节。
2. 专业且看得懂：每条判断严格分两行写（禁止挤在同一行，也不要用 ** 包裹整段）：第一行写「盘面依据：……」，换行另起一行写「白话解读：……」，术语首次出现顺手用括号或半句话讲清。引用倪海厦《天纪》思想时自然融入，无法确定原文出处写「倪师体系通说」，绝不编造页码。
3. 时间线具体：直接引用十二步大限时间轴中已算好的虚岁区间与公历年份区间（例如「24–33 岁，约 XXXX–XXXX 年」），写出阶段变化。
4. 严禁英文与代码字段名：正文中绝对禁止出现任何英文单词、拼音或代码属性名，地支一律用「子丑寅卯…」中文表达。
5. 篇幅与节奏：全文约 1000–1500 字，重点突出、条理分明；结尾单独一行「命理分析仅供参考，人生走向以个人选择与努力为准。」。`;

const PALACE_ROLES: Record<string, string> = {
  '命宫':   '自我、性格、先天格局',
  '兄弟宫': '兄弟关系、合伙人',
  '夫妻宫': '感情关系、婚姻状态',
  '子女宫': '子女缘分、下属关系',
  '财帛宫': '财运来源、收入方式',
  '疾厄宫': '身体健康、意外',
  '迁移宫': '外出机遇、人际格局',
  '交友宫': '朋友圈、贵人、小人',
  '官禄宫': '事业成就、社会地位',
  '田宅宫': '不动产、家庭环境',
  '福德宫': '精神享受、内心福分',
  '父母宫': '父母关系、文书契约',
};

function buildPalacePrompt(palace: Palace): string {
  const majorStars = palace.stars.filter(s => s.type === 'major');
  const starDesc = majorStars.length > 0
    ? majorStars.map(s => `${s.name}${s.brightnessRaw ? `(${s.brightnessRaw})` : ''}${s.siHua ? '化' + s.siHua : ''}`).join('、')
    : `空宫（借对宫${palace.borrowedFromName ?? ''}）`;
  const role = PALACE_ROLES[palace.name] ?? PALACE_ROLES[`${normalizePalaceName(palace.name)}宫`] ?? '';

  return `请重点分析【${palace.name}】（主管：${role}），该宫主星为${starDesc}，按以下结构输出（每个判断坚持「盘面依据 → 白话解读」）：

**【宫位定调】**
用一两句话概括${palace.name}在这个命盘里的强弱状态与核心特点。

**【主星与星曜详批】**
分析该宫主星、亮度、辅煞星及四化在现实生活里的具体表现。

**【三方四正联动】**
说明对宫与三合宫对${palace.name}起到了助力还是牵制作用。

**【大限时间线提示】**
结合大限虚岁区间（${palace.daXianAge ? `${palace.daXianAge[0]}–${palace.daXianAge[1]}岁` : '对应阶段'}）及当前大限，说明人生走到该宫位阶段或受其引动时需要注意什么。

**【可执行建议】**
用 1. 2. 3. 给出 3 条基于此宫的具体行动建议。`;
}

function buildSiHuaPrompt(chart: ZiweiChart, sihua: SelectedSiHua): string {
  const palaceOfStar = chart.palaces.find(p => p.stars.some(s => s.name === sihua.starName));
  const palaceName = palaceOfStar?.name ?? '未知宫位';
  const viewLabel = sihua.view === 'mingpan' ? '本命' : yunxianLabel(sihua.view as YunxianView);

  return `请分析【${viewLabel}${sihua.starName}化${sihua.siHua}】的飞化影响，按以下结构输出（先交代盘面依据，再翻译成通俗现实含义）：

**【化${sihua.siHua}核心含义】**
用白话讲清化${sihua.siHua}与${sihua.starName}组合后代表的能量倾向（是增资源、抓掌控、得名声还是易执着内耗）。

**【落宫现实影响】**
${sihua.starName}化${sihua.siHua}落在【${palaceName}】，对该宫主管领域带来的具体变化与现实表现。

**【三方四正联动路径】**
化${sihua.siHua}入${palaceName}后，如何牵动对宫与两个三合宫的连锁反应。

**【${viewLabel}时间线应对建议】**
在${viewLabel}时间维度下，用 1. 2. 3. 给出具体该把握的机会与需要避开的坑。`;
}

interface StartOptions {
  key: string;
  label: string;
  hint?: string;
  prompt: string;
  bubble?: string;
  append?: boolean;
  force?: boolean;
}

export function useInsight(
  chart: ZiweiChart,
  selectedPalace?: Palace | null,
  selectedSiHua?: SelectedSiHua | null,
): InsightApi {
  const [sections, setSections] = useState<Record<string, InsightSection>>({});
  const [dynamicKeys, setDynamicKeys] = useState<string[]>([]);
  const [activeKey, setActiveKey] = useState<string>(TOPICS[0].key);

  const chartRef = useRef(chart);
  chartRef.current = chart;
  const sectionsRef = useRef(sections);
  sectionsRef.current = sections;
  const startedRef = useRef<Set<string>>(new Set());
  const inflightRef = useRef<Set<string>>(new Set());

  /* 权限：由服务端下发（GitHub 白名单 或 已核销的兑换码） */
  const [pro, setPro] = useState(false);
  const proRef = useRef(false);
  proRef.current = pro;
  const [entitlementsReady, setEntitlementsReady] = useState(false);
  const [devProAllowed, setDevProAllowed] = useState(false);
  const [devBusy, setDevBusy] = useState(false);
  const [upsellKey, setUpsellKey] = useState<string | null>(null);
  const [quota, setQuota] = useState<{ used: number; limit: number; remaining: number } | null>(null);
  const [planInfo, setPlanInfo] = useState<string | null>(null);

  /* 身份与套餐：可重复调用（核销兑换码后刷新，不必整页重载） */
  const refreshEntitlements = useCallback(async () => {
    try {
      const me = (await fetch('/api/auth/me', { cache: 'no-store' }).then(r => r.json())) as {
        pro?: boolean;
        devProAllowed?: boolean;
      };
      const nextPro = !!me.pro;
      setPro(nextPro);
      proRef.current = nextPro;
      setDevProAllowed(!!me.devProAllowed);
    } catch { /* 离线时按未付费处理 */ }

    try {
      const d = (await fetch('/api/usage', { cache: 'no-store' }).then(r => r.json())) as {
        pro?: boolean; used?: number; limit?: number; remaining?: number;
        planName?: string | null; expiresAt?: number | null;
      };
      setQuota({ used: d.used ?? 0, limit: d.limit ?? 0, remaining: d.remaining ?? 0 });
      if (!d.pro) {
        setPlanInfo(null);
      } else if (d.planName) {
        const exp = d.expiresAt ? new Date(d.expiresAt).toLocaleDateString('zh-CN') : '';
        setPlanInfo(`${d.planName}${exp ? ` · 到期 ${exp}` : ''}`);
      }
    } catch { /* 忽略 */ }
    setEntitlementsReady(true);
  }, []);

  useEffect(() => { void refreshEntitlements(); }, [refreshEntitlements]);

  const writeStreamingText = useCallback((key: string, text: string) => {
    setSections(prev => {
      const sec = prev[key];
      if (!sec) return prev;
      const messages = [...sec.messages];
      if (messages.length === 0) return prev;
      messages[messages.length - 1] = { role: 'assistant', content: text };
      return { ...prev, [key]: { ...sec, messages } };
    });
  }, []);

  const finishSection = useCallback((key: string, patch: Partial<InsightSection>, errorText?: string) => {
    inflightRef.current.delete(key);
    setSections(prev => {
      const sec = prev[key];
      if (!sec) return prev;
      const messages = [...sec.messages];
      if (errorText) {
        const last = messages[messages.length - 1];
        if (last && last.role === 'assistant' && !last.content) {
          messages[messages.length - 1] = { role: 'assistant', content: errorText };
        } else {
          messages.push({ role: 'assistant', content: errorText });
        }
      }
      return { ...prev, [key]: { ...sec, ...patch, messages } };
    });
  }, []);

  const runStream = useCallback(async (key: string, apiMessages: InsightTurn[]) => {
    try {
      const send = (withFeature: boolean) =>
        fetch('/api/interpret', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chart: chartRef.current,
            messages: apiMessages,
            ...(withFeature ? { feature: key } : {}),
          }),
        });

      let res = await send(true);
      // 兜底：免费主题被服务端误判为付费（旧缓存前端、key 不一致等），
      // 去掉 feature 再请求一次，服务端按免费主题处理并计入每日限额。
      if ((res.status === 403 || res.status === 401) && isFreeKey(key)) res = await send(false);
      if (res.status === 404) throw new Error('api-missing');
      if (res.status === 401) throw new Error('login-required');
      if (res.status === 403) throw new Error('pro-required');
      if (res.status === 429) throw new Error('limit-reached');
      if (!res.ok) throw new Error(`请求失败（${res.status}）`);
      if (!res.body) throw new Error('无响应流');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let acc = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        // SSE 分片可能截断在半行，必须把尾部留到下一轮再解析
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (!data || data === '[DONE]') continue;
          try {
            const delta: string = JSON.parse(data)?.delta?.text ?? '';
            if (!delta) continue;
            acc += delta;
            writeStreamingText(key, acc);
          } catch {
            /* 半行 JSON，交给下一轮 */
          }
        }
      }

      if (!acc.trim()) {
        finishSection(key, { loading: false, error: '模型没有返回内容' }, '模型没有返回内容，请重试。');
      } else {
        finishSection(key, { loading: false, error: undefined });

        // 生成完就落一条历史，方便回看
        const sec = sectionsRef.current[key];
        const kind = key.startsWith('palace:') ? 'palace'
          : key.startsWith('period:') ? 'period'
          : key.startsWith('sihua:') ? 'sihua'
          : 'topic';
        const b = chartRef.current.birthInfo;
        saveAnalysis({
          label: sec?.label ?? '解读',
          kind,
          chartLabel: `${b.name || '未命名'} ${b.year}-${b.month}-${b.day}`,
          content: acc,
        });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : '未知错误';
      const text = msg === 'api-missing'
        ? '未找到 /api/interpret 接口，请确认已配置 DeepSeek Key 且服务正常启动。'
        : msg === 'login-required'
          ? '该功能属于专业版，请输入兑换码解锁。'
          : msg === 'pro-required'
            ? '该功能属于专业版，请输入兑换码解锁。'
            : msg === 'limit-reached'
              ? '今日免费解读次数已用完（每天 5 次），升级套餐可提升到每天 50 次。'
              : msg === 'pro-limit-reached'
                ? '今日解读次数已用完（专业版每天 50 次），明日 0 点自动恢复。'
              : `解读失败：${msg}`;
      if (msg === 'limit-reached') setUpsellKey(key);
      finishSection(key, { loading: false, error: text }, text);
    }
  }, [finishSection, writeStreamingText]);

  const startSection = useCallback((opts: StartOptions) => {
    const { key, label, hint, prompt, bubble, append, force } = opts;

    // 所有入口（标签、盘面宫格、运限时间轴）统一在这里拦截
    if (!isFreeKey(key) && !proRef.current) {
      setUpsellKey(key);
      return;
    }

    const current = sectionsRef.current[key];

    if (!append && current && !force) return;   // 已存在：直接复用，不重复请求
    if (inflightRef.current.has(key)) return;   // 同一节只允许一个请求在飞
    inflightRef.current.add(key);
    startedRef.current.add(key);

    // 免费版走精简模板；付费版走完整模板 + 深度规则（追问不追加，避免污染对话）
    const usedTier: 'free' | 'pro' = proRef.current ? 'pro' : 'free';
    const finalPrompt = append
      ? prompt
      : proRef.current
        ? prompt + DEEP_RULES
        : (FREE_PROMPTS[key] ?? prompt) + LITE_RULES;
    const history = append ? (current?.messages ?? []) : [];
    const apiMessages: InsightTurn[] = [
      ...history.map(m => ({ role: m.role, content: m.content })),
      { role: 'user', content: finalPrompt },
    ];

    setSections(prev => {
      const base = prev[key];
      const seeded: InsightTurn[] = [];
      if (append && base) seeded.push(...base.messages);
      if (bubble) seeded.push({ role: 'user', content: bubble });
      seeded.push({ role: 'assistant', content: '' });

      return {
        ...prev,
        [key]: { key, label, hint, tier: usedTier, lastPrompt: finalPrompt, loading: true, error: undefined, messages: seeded },
      };
    });

    if (!TOPIC_KEYS.includes(key)) {
      setDynamicKeys(prev => (prev.includes(key) ? prev : [...prev, key]));
    }

    void runStream(key, apiMessages);
  }, [runStream]);

  /* ── 换盘：清空所有节 ── */
  const chartIdentity = useRef(chart);
  useEffect(() => {
    if (chartIdentity.current === chart) return;
    chartIdentity.current = chart;
    startedRef.current.clear();
    inflightRef.current.clear();
    setSections({});
    setDynamicKeys([]);
    setActiveKey(TOPICS[0].key);
  }, [chart]);

  /* ── 首次进入（等待权限就绪后再发起，避免已开通专业版却先触发了免费版）：自动生成命格总览 ── */
  useEffect(() => {
    if (!entitlementsReady) return;
    if (startedRef.current.has('overview')) return;
    startSection({ key: 'overview', label: '命格总览', hint: '命格总览', prompt: TOPIC_PROMPTS.overview });
  }, [entitlementsReady, startSection]);

  const openPalace = useCallback((palace: Palace) => {
    const key = `palace:${palace.branch}`;
    setActiveKey(key);
    startSection({
      key,
      label: palace.name.replace('宫', '') || '命宫',
      hint: PALACE_ROLES[palace.name] ?? PALACE_ROLES[`${normalizePalaceName(palace.name)}宫`],
      prompt: buildPalacePrompt(palace),
    });
  }, [startSection]);

  /* ── 点盘面宫位：专业版自动生成解读；免费版仅在右侧提示本地宫位详情，不强行弹付费遮罩 ── */
  useEffect(() => {
    if (!selectedPalace) return;
    if (proRef.current) {
      openPalace(selectedPalace);
    }
  }, [selectedPalace, openPalace]);

  /* ── 点四化 ── */
  useEffect(() => {
    if (!selectedSiHua) return;
    const key = `sihua:${selectedSiHua.starName}:${selectedSiHua.siHua}:${selectedSiHua.view}`;
    setActiveKey(key);
    const vLabel = selectedSiHua.view === 'mingpan' ? '本命' : yunxianLabel(selectedSiHua.view as YunxianView);
    startSection({
      key,
      label: `${selectedSiHua.starName}化${selectedSiHua.siHua}`,
      hint: `${vLabel}四化`,
      prompt: buildSiHuaPrompt(chart, selectedSiHua),
    });
  }, [selectedSiHua, chart, startSection]);

  const openTopic = useCallback((key: string) => {
    const topic = TOPICS.find(t => t.key === key);
    setActiveKey(key);
    if (!topic) return;
    startSection({ key, label: topic.label, hint: topic.hint, prompt: TOPIC_PROMPTS[key] });
  }, [startSection]);

  const openPeriod = useCallback((
    sel: YunxianSelection,
    info: { caption: string; stemName?: string; starHua: Record<string, string> },
  ) => {
    if (sel.view === 'mingpan') return;
    const key = `period:${sel.view}:${sel.year}:${sel.month}:${sel.day}:${sel.hour}:${sel.daXianIndex}`;
    const label = `${yunxianLabel(sel.view)}运势`;
    const huaList = Object.entries(info.starHua).map(([star, hua]) => `${star}化${hua}`).join('、') || '（无四化）';

    setActiveKey(key);
    startSection({
      key,
      label,
      hint: info.caption,
      prompt: `请分析【${info.caption}】这段运限的整体运势。本运限四化：${huaList}。
排版硬性要求：每一项分析中，「盘面依据：……」与「白话解读：……」必须分成两行写（白话解读必须单独换行，不要用 ** 包裹整段），禁止挤在同一行！

**【运限总基调】**
用一两句话概括【${info.caption}】这段时间是适合主动进攻、稳步积累还是收缩防守。

**【四化落宫与现实影响】**
逐颗分析上面四化（${huaList}）：
每颗星先写一行「盘面依据：该星落在原命盘与运限的哪一宫、庙旺亮度及三方联动」，
再另起一行写「白话解读：在现实生活里对应什么具体机会或压力（如升迁、现金流、人际/感情变动）」。

**【重点关注宫位】**
指出这段时间最核心的 2–3 个宫位（如运限命宫、财帛、官禄、夫妻等）：
每个宫位同样分两行写——先写「盘面依据：主星与辅煞配置」，再换行另起一行写「白话解读：具体带来的实际影响」。

**【阶段时间线与节奏提示】**
结合所选时间节点（${info.caption}）及前后衔接的周期，说明这段时间里哪些阶段最值得发力、哪些节点容易踩坑。

**【可执行行动建议】**
用 1. 2. 3. 给出 3 条具体可落地的应对策略。`,
    });
  }, [startSection]);

  const ask = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const key = activeKey;
    const sec = sectionsRef.current[key];
    startSection({
      key,
      label: sec?.label ?? (key === 'chat' ? 'AI 对话' : '追问'),
      hint: sec?.hint ?? (key === 'chat' ? '命盘自由问答' : undefined),
      prompt: trimmed,
      bubble: trimmed,
      append: true,
    });
  }, [activeKey, startSection]);

  const retry = useCallback(() => {
    const key = activeKey;
    const sec = sectionsRef.current[key];
    if (!sec?.lastPrompt) return;
    setSections(prev => {
      const cur = prev[key];
      if (!cur) return prev;
      return { ...prev, [key]: { ...cur, error: undefined } };
    });
    startSection({ key, label: sec.label, hint: sec.hint, prompt: sec.lastPrompt, force: true });
  }, [activeKey, startSection]);

  const refreshAllToTier = useCallback((nextPro: boolean) => {
    const currentKey = activeKey;
    startedRef.current.clear();
    inflightRef.current.clear();
    setSections({});
    setDynamicKeys([]);

    const targetTopic = TOPICS.find(t => t.key === currentKey);
    if (targetTopic) {
      startSection({
        key: targetTopic.key,
        label: targetTopic.label,
        hint: targetTopic.hint,
        prompt: TOPIC_PROMPTS[targetTopic.key],
        force: true,
      });
      return;
    }

    if (nextPro && currentKey.startsWith('palace:')) {
      const br = Number(currentKey.split(':')[1]);
      const p = chartRef.current.palaces.find(item => item.branch === br);
      if (p) {
        startSection({
          key: currentKey,
          label: p.name.replace('宫', '') || '命宫',
          hint: PALACE_ROLES[p.name] ?? PALACE_ROLES[`${normalizePalaceName(p.name)}宫`],
          prompt: buildPalacePrompt(p),
          force: true,
        });
        return;
      }
    }

    setActiveKey(TOPICS[0].key);
    startSection({
      key: TOPICS[0].key,
      label: TOPICS[0].label,
      hint: TOPICS[0].hint,
      prompt: TOPIC_PROMPTS.overview,
      force: true,
    });
  }, [activeKey, startSection]);

  const reanalyzeCurrentPro = useCallback(() => {
    const sec = sectionsRef.current[activeKey];
    const targetTopic = TOPICS.find(t => t.key === activeKey);
    if (targetTopic) {
      startSection({
        key: targetTopic.key,
        label: targetTopic.label,
        hint: targetTopic.hint,
        prompt: TOPIC_PROMPTS[targetTopic.key],
        force: true,
      });
      return;
    }
    if (activeKey.startsWith('palace:')) {
      const br = Number(activeKey.split(':')[1]);
      const p = chartRef.current.palaces.find(item => item.branch === br);
      if (p) {
        startSection({
          key: activeKey,
          label: p.name.replace('宫', '') || '命宫',
          hint: PALACE_ROLES[p.name] ?? PALACE_ROLES[`${normalizePalaceName(p.name)}宫`],
          prompt: buildPalacePrompt(p),
          force: true,
        });
        return;
      }
    }
    if (sec?.lastPrompt) {
      startSection({
        key: activeKey,
        label: sec.label,
        hint: sec.hint,
        prompt: sec.lastPrompt,
        force: true,
      });
    }
  }, [activeKey, startSection]);

  const toggleDevPro = useCallback(async () => {
    if (devBusy) return;
    setDevBusy(true);
    try {
      const nextEnable = !proRef.current;
      const res = await fetch('/api/dev/pro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enable: nextEnable }),
      });
      if (res.ok) {
        await refreshEntitlements();
        if (nextEnable) setUpsellKey(null);
        refreshAllToTier(nextEnable);
      }
    } finally {
      setDevBusy(false);
    }
  }, [devBusy, refreshEntitlements, refreshAllToTier]);

  const anyLoading = Object.values(sections).some(s => s.loading);
  const loadedCount = Object.values(sections).filter(s => s.messages.some(m => m.role === 'assistant' && m.content)).length;

  return {
    sections,
    dynamicKeys,
    activeKey,
    active: sections[activeKey],
    setActiveKey,
    openTopic,
    openPalace,
    openPeriod,
    ask,
    retry,
    anyLoading,
    loadedCount,
    pro,
    entitlementsReady,
    devProAllowed,
    devBusy,
    toggleDevPro,
    reanalyzeCurrentPro,
    quota,
    planInfo,
    upsellKey,
    dismissUpsell: () => setUpsellKey(null),
    requestUpgrade: (k: string) => setUpsellKey(k),
    refreshEntitlements,
  };
}

/* ────────────────────────────────────────────────────────── */

interface InsightPanelProps {
  insight: InsightApi;
  /** 命盘页左侧选中的宫位（点击盘面时同步高亮对应标签或展示本地宫位摘要） */
  chart?: ZiweiChart;
  selectedPalace?: Palace | null;
  onExport?: () => void;
  onReset?: () => void;
  exportHint?: string;
}

export default function InsightPanel({ insight, chart, selectedPalace, onExport, onReset, exportHint }: InsightPanelProps) {
  const { sections, dynamicKeys, activeKey, active, openTopic, openPalace, setActiveKey, ask, retry, anyLoading, loadedCount, quota, planInfo, upsellKey, dismissUpsell, refreshEntitlements, pro, devProAllowed, devBusy, toggleDevPro, reanalyzeCurrentPro, requestUpgrade } = insight;
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'analysis' | 'chat'>('analysis');
  const lastAnalysisKey = useRef<string>(TOPICS[0].key);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeMsg, setCodeMsg] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);

  useEffect(() => {
    if (activeKey !== 'chat') lastAnalysisKey.current = activeKey;
  }, [activeKey]);

  const switchMode = (next: 'analysis' | 'chat') => {
    setMode(next);
    if (next === 'chat') {
      setActiveKey('chat');
    } else {
      setActiveKey(lastAnalysisKey.current || TOPICS[0].key);
    }
  };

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
        // 关键：不能 location.reload()，整页刷新会把已排好的命盘清空
        await refreshEntitlements();
        setCodeInput('');
        setCodeMsg('已解锁专业版，正在生成深度解读…');
        setTimeout(() => { dismissUpsell(); setCodeMsg(''); reanalyzeCurrentPro(); }, 900);
      } else {
        setCodeMsg(data.error ?? '核销失败，请稍后重试');
      }
    } catch {
      setCodeMsg('网络异常，请稍后重试');
    } finally {
      setCodeBusy(false);
    }
  };

  const [historyItems, setHistoryItems] = useState<AnalysisRecord[]>([]);
  const [viewingRecord, setViewingRecord] = useState<AnalysisRecord | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  const lastAssistant = active?.messages.filter(m => m.role === 'assistant').slice(-1)[0]?.content ?? '';
  const thinking = !!active?.loading && !lastAssistant;

  /* 命格总览的结构化部分：六维雷达 + 三张结论卡 */
  const extras = useMemo(
    () => (active?.key === 'overview' ? parseInsightExtras(lastAssistant) : null),
    [active?.key, lastAssistant],
  );

  /* 切换标签：内容回到顶部，不要自动滚到底 */
  useEffect(() => {
    stickToBottom.current = false;
    scrollRef.current?.scrollTo({ top: 0 });
  }, [activeKey]);

  /* 流式输出：只有用户本来就在底部时才跟随 */
  useEffect(() => {
    if (!stickToBottom.current) return;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastAssistant]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  };

  const handleSend = () => {
    if (!input.trim() || active?.loading) return;
    ask(input);
    setInput('');
    stickToBottom.current = true;
  };

  /* 仅保留点击盘面四化产生的临时胶囊；大限/流年/流月/流日/流时由顶栏与时间轴控制，不放在宫位这排 */
  const sihuaSections = dynamicKeys
    .filter(k => k.startsWith('sihua:'))
    .map(k => sections[k])
    .filter(Boolean);

  // 宫名后缀不统一（兄弟 / 仆役 无「宫」），按归一化名匹配
  const palaceOf = (name: string) =>
    chart?.palaces.find(p => normalizePalaceName(p.name) === normalizePalaceName(name));

  return (
    <div className="card-glass relative flex h-full min-h-0 flex-col overflow-hidden rounded-2xl">
      {/* 头部：分析 / 对话 */}
      <div className="flex flex-none flex-wrap items-center gap-2 px-4 py-3" style={{ borderBottom: '1px solid var(--bdr)' }}>
        <div className="flex gap-1.5">
          {([['analysis', '命盘分析'], ['chat', 'AI 对话']] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => switchMode(k)}
              className="rounded-lg px-3.5 py-1.5 text-[14px] font-semibold transition-all"
              style={{
                background: mode === k ? 'var(--ac-bg)' : 'transparent',
                border: `1px solid ${mode === k ? 'var(--ac-bdr)' : 'var(--bdr-med)'}`,
                color: mode === k ? 'var(--ac)' : 'var(--tx-1)',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2 text-[12px]" style={{ color: 'var(--tx-2)' }}>
          {anyLoading && (
            <span className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--ac)' }}>
              <span className="h-2 w-2 animate-pulse rounded-full" style={{ background: 'var(--ac)' }} />
              生成中
            </span>
          )}
          {!anyLoading && loadedCount > 0 && <span className="font-medium">已生成 {loadedCount} 项</span>}
          {planInfo && (
            <span className="chip chip-ac !px-2.5 !py-0.5 !text-[11.5px]">{planInfo}</span>
          )}
          {devProAllowed && (
            <button
              type="button"
              disabled={devBusy}
              onClick={() => void toggleDevPro()}
              className="chip cursor-pointer !px-2.5 !py-0.5 !text-[11.5px] font-semibold"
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
          {quota && (
            <span className="chip !px-2.5 !py-0.5 !text-[11.5px]"
              style={quota.remaining === 0 ? { color: 'var(--ji)', borderColor: 'var(--ji)' } : undefined}>
              今日剩余 {quota.remaining}/{quota.limit}
            </span>
          )}
          <button
            type="button"
            onClick={() => { setHistoryItems(loadAnalysisHistory()); setViewingRecord(null); setHistoryOpen(true); }}
            className="btn-glass !px-3 !py-1 !text-[12.5px]"
          >
            历史
          </button>
          {onReset && (
            <button type="button" onClick={onReset} className="btn-glass !px-3 !py-1 !text-[12.5px]">
              重新起盘
            </button>
          )}
          {onExport && (
            <button
              type="button"
              onClick={onExport}
              className="btn-accent !px-3.5 !py-1.5 !text-[12.5px]"
              title={exportHint ?? '调用浏览器打印，另存为 PDF'}
            >
              ⬇ 导出 PDF
            </button>
          )}
        </div>
      </div>

      {/* 主题 / 宫位 标签（单行横向排列，节省垂直空间） */}
      {mode === 'analysis' && (
        <div
          className="flex-none px-4 py-2.5 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap"
          style={{ borderBottom: '1px solid var(--bdr)', scrollbarWidth: 'none' }}
        >
          {TOPICS.map(topic => {
            const isActive = activeKey === topic.key;
            const sec = sections[topic.key];
            const done = !!sec && sec.messages.some(m => m.role === 'assistant' && m.content) && !sec.loading;
            return (
              <button
                key={topic.key}
                type="button"
                onClick={() => openTopic(topic.key)}
                className="relative flex-none rounded-lg px-3 py-1.5 text-[13px] font-medium transition-all duration-150"
                style={{
                  background: isActive ? 'var(--ac-bg)' : 'var(--bg-1)',
                  border: `1px solid ${isActive ? 'var(--ac-bdr)' : 'var(--bdr-med)'}`,
                  color: isActive ? 'var(--ac)' : done ? 'var(--tx-0)' : 'var(--tx-1)',
                  fontWeight: isActive ? 600 : 500,
                }}
              >
                {topic.label}
                {sec?.loading && (
                  <span className="absolute right-1 top-1 h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: 'var(--ac)' }} />
                )}
              </button>
            );
          })}

          <span className="mx-1 h-4 w-px flex-none" style={{ background: 'var(--bdr-med)' }} />
          <span className="text-[12px] font-semibold flex-none" style={{ color: 'var(--tx-2)' }}>宫位</span>

          {PALACE_TABS.map(tab => {
            const palace = palaceOf(tab.name);
            const key = palace ? `palace:${palace.branch}` : '';
            const isActive = !!key && activeKey === key;
            const sec = key ? sections[key] : undefined;
            const done = !!sec && sec.messages.some(m => m.role === 'assistant' && m.content) && !sec.loading;
            const locked = !pro;   // 宫位主题全部属于专业版
            return (
              <button
                key={tab.name}
                type="button"
                disabled={!palace}
                onClick={() => {
                  if (!palace) return;
                  if (locked) requestUpgrade(key || 'palace');
                  else openPalace(palace);
                }}
                className="relative flex-none inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors disabled:opacity-40"
                style={{
                  background: isActive ? 'var(--ac-bg)' : locked ? 'transparent' : 'var(--bg-1)',
                  border: `1px solid ${isActive ? 'var(--ac-bdr)' : locked ? 'var(--bdr)' : 'var(--bdr-med)'}`,
                  color: isActive ? 'var(--ac)' : locked ? 'var(--tx-3)' : done ? 'var(--tx-0)' : 'var(--tx-1)',
                  opacity: locked ? 0.55 : 1,
                }}
                title={locked ? '宫位解读为专业版功能' : undefined}
              >
                {tab.label}
                {locked && <LockIcon size={10} />}
                {sec?.loading && (
                  <span className="absolute right-1 top-1 h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: 'var(--ac)' }} />
                )}
              </button>
            );
          })}

          {sihuaSections.map(sec => {
            const isActive = activeKey === sec.key;
            return (
              <button
                key={sec.key}
                type="button"
                onClick={() => setActiveKey(sec.key)}
                className="flex-none rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors"
                style={{
                  background: isActive ? 'var(--ac-bg)' : 'var(--bg-1)',
                  border: `1px solid ${isActive ? 'var(--ac-bdr)' : 'var(--bdr-med)'}`,
                  color: isActive ? 'var(--ac)' : 'var(--tx-1)',
                }}
              >
                {sec.label}
              </button>
            );
          })}
        </div>
      )}

      {/* 当前节内容 */}
      <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {/* 免费版点击盘面宫位时展示非阻断本地宫位速览卡 */}
        {mode === 'analysis' && !pro && selectedPalace && (
          <div
            className="mb-4 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{ background: 'var(--bg-1)', border: '1px solid var(--bdr-med)' }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[14px] font-bold" style={{ color: 'var(--tx-0)' }}>
                  {STEMS[selectedPalace.stem]}{BRANCHES[selectedPalace.branch]} · {selectedPalace.name}
                </span>
                {selectedPalace.daXianAge && (
                  <span className="chip !text-[11px]">{selectedPalace.daXianAge[0]}–{selectedPalace.daXianAge[1]}岁</span>
                )}
              </div>
              <div className="text-[12.5px] leading-relaxed" style={{ color: 'var(--tx-1)' }}>
                {selectedPalace.stars.filter(s => s.type === 'major').length > 0
                  ? `主星：${selectedPalace.stars.filter(s => s.type === 'major').map(s => `${s.name}${s.brightnessRaw ? `(${s.brightnessRaw})` : ''}${s.siHua ? `[化${s.siHua}]` : ''}`).join('、')}`
                  : `空宫（可借对宫 ${selectedPalace.borrowedFromName ?? '迁移宫'} 参断）`}
                {selectedPalace.stars.filter(s => s.type === 'lucky' || s.type === 'sha').length > 0 && (
                  <> · 辅煞：{selectedPalace.stars.filter(s => s.type === 'lucky' || s.type === 'sha').map(s => s.name).join('、')}</>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => requestUpgrade(`palace:${selectedPalace.branch}`)}
              className="btn-glass flex-none !text-[12px]"
              style={{ color: 'var(--ac)', borderColor: 'var(--ac-bdr)' }}
            >
              解锁 AI 深度解读此宫
            </button>
          </div>
        )}

        {active?.hint && mode !== 'chat' && (
          <div className="mb-3.5 flex items-center gap-2.5">
            <span className="text-[12.5px] font-medium tracking-wider" style={{ color: 'var(--tx-2)' }}>{active.hint}</span>
            <span className="h-px flex-1" style={{ background: 'var(--bdr)' }} />
          </div>
        )}

        {mode === 'analysis' && extras && (
          <div className="mb-6">
            {extras.scores.length >= 3 && (
              <div className="card-inner flex flex-col items-center px-4 py-3">
                <RadarChart scores={extras.scores} size={270} />
                <p className="mt-1.5 text-center text-[11.5px]" style={{ color: 'var(--tx-2)' }}>
                  六边形按本盘星曜、四化与辅煞的相对强弱示意，不是打分
                </p>
              </div>
            )}

            {extras.cards.length > 0 && (
              <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                {extras.cards.map(card => (
                  <div key={card.title} className="card-inner p-3.5">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: 'var(--ac)' }}>
                      <span aria-hidden>✦</span>
                      {card.title}
                    </div>
                    <p className="text-[13.5px] leading-[1.7]" style={{ color: 'var(--tx-1)' }}>{card.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {thinking && (
          <div className="flex flex-col items-center justify-center gap-2.5 py-16">
            <span className="text-3xl" style={{ color: 'var(--ac)', opacity: 0.4 }}>✦</span>
            <span className="animate-pulse text-[14px] font-medium" style={{ color: 'var(--tx-2)' }}>正在推演…</span>
          </div>
        )}

        {!thinking && !active && mode === 'chat' && (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-center px-2">
            <div>
              <span className="text-3xl block mb-2" style={{ color: 'var(--ac)' }}>✦</span>
              <div className="text-[16px] font-bold mb-1" style={{ color: 'var(--tx-0)' }}>
                命盘 AI 自由问答
              </div>
              <p className="text-[13.5px] max-w-md" style={{ color: 'var(--tx-2)' }}>
                结合你当前排出的完整命盘、三方四正与大限流年，直接提问任何关心的方向。
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 max-w-md">
              {[
                '今年适合换工作或创业吗？',
                '我命盘最大的优势和短板是什么？',
                '感情婚姻需要注意哪些时机与磨合？',
                '未来三年大限与流年走势如何？',
              ].map(q => (
                <button
                  key={q}
                  type="button"
                  onClick={() => { ask(q); stickToBottom.current = true; }}
                  className="btn-glass !text-[12.5px]"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {!thinking && !active && mode !== 'chat' && (
          <div className="flex h-full flex-col items-center justify-center gap-2.5 text-center">
            <span className="text-3xl" style={{ color: 'var(--ac)', opacity: 0.4 }}>✦</span>
            <span className="text-[14px]" style={{ color: 'var(--tx-2)' }}>
              选一个主题或宫位，生成对应解读
            </span>
          </div>
        )}

        {active?.messages.map((msg, i) => {
          if (msg.role === 'user') {
            return (
              <div key={i} className="mb-4 flex justify-end">
                <div
                  className="max-w-[85%] rounded-xl px-4 py-2.5 text-[14px] font-medium leading-relaxed"
                  style={{ background: 'var(--ac-bg)', border: '1px solid var(--ac-bdr)', color: 'var(--tx-0)' }}
                >
                  {msg.content}
                </div>
              </div>
            );
          }
          const shown = active.key === 'overview' ? stripMachineSections(msg.content) : msg.content;
          if (!shown) return null;
          const isLast = i === active.messages.length - 1;
          return (
            <div key={i} className="mb-5">
              {i > 0 && (
                <div className="mb-2.5 flex items-center gap-1.5 text-[12px] font-medium tracking-widest" style={{ color: 'var(--tx-2)' }}>
                  <span style={{ color: 'var(--ac)' }}>✦</span>
                  命理解读
                </div>
              )}
              <AiContent text={shown} streaming={!!active.loading && isLast} />
            </div>
          );
        })}

        {active?.error && (
          <div className="mt-3 flex items-center gap-3">
            <span className="text-[13px] font-medium" style={{ color: 'var(--ji)' }}>{active.error}</span>
            <button type="button" onClick={retry} className="btn-glass">重试</button>
          </div>
        )}

        {/* 专业版深度解析入口（放在解读底部，支持切换/重新生成） */}
        {mode === 'analysis' && active && !active.loading && !active.error && lastAssistant && (
          <div
            className="mt-6 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{
              background: active.tier === 'pro' && pro ? 'var(--bg-1)' : 'var(--ac-bg)',
              border: `1px solid ${active.tier === 'pro' && pro ? 'var(--bdr-med)' : 'var(--ac-bdr)'}`,
            }}
          >
            <div>
              <div className="text-[13.5px] font-bold" style={{ color: 'var(--tx-0)' }}>
                {pro
                  ? active.tier === 'pro'
                    ? '当前已展示专业版深度解析'
                    : '当前内容为免费简短版，可立即升级为专业版深度解析'
                  : '想看白话拆解 + 具体年龄年份时间线 + 行动方案？'}
              </div>
              <div className="text-[12.5px] mt-0.5" style={{ color: 'var(--tx-2)' }}>
                {pro
                  ? '专业版包含「盘面依据 → 白话解读」、大限年份时间线与可执行行动建议。'
                  : '专业版包含三方四正联动、大限与近三年时间线推演、十二宫位与四化详批。'}
              </div>
            </div>
            {pro ? (
              <button
                type="button"
                onClick={reanalyzeCurrentPro}
                className={active.tier === 'pro' ? 'btn-glass !px-4 !py-2 !text-[13px] whitespace-nowrap' : 'btn-accent !px-5 !py-2 !text-[13px] whitespace-nowrap'}
              >
                {active.tier === 'pro' ? '↻ 重新生成专业版解析' : '✦ 生成专业版深度解析'}
              </button>
            ) : (
              <div className="flex items-center gap-2 flex-none">
                {devProAllowed && (
                  <button
                    type="button"
                    disabled={devBusy}
                    onClick={() => void toggleDevPro()}
                    className="btn-accent !px-4 !py-2 !text-[13px] whitespace-nowrap"
                  >
                    {devBusy ? '切换中…' : '✦ 专业版深度解析（调试）'}
                  </button>
                )}
                {!devProAllowed && (
                  <button
                    type="button"
                    onClick={() => requestUpgrade(active.key)}
                    className="btn-accent !px-4 !py-2 !text-[13px] whitespace-nowrap"
                  >
                    ✦ 解锁专业版解析
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 追问（只作用于当前标签） */}
      <div className="flex-none px-4 pb-3.5 pt-2.5" style={{ borderTop: '1px solid var(--bdr)' }}>
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleSend()}
            placeholder={mode === 'chat' ? '问点什么，例如：今年适合换工作吗？' : `就「${active?.label ?? '当前主题'}」继续追问…`}
            disabled={active?.loading}
            className="input-base !py-2.5 !text-[14px]"
          />
          <button type="button" onClick={handleSend} disabled={active?.loading || !input.trim()} className="btn-glass !px-4 !text-[13.5px] whitespace-nowrap">
            {active?.loading ? '…' : '发送'}
          </button>
        </div>
      </div>


      {upsellKey && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-4"
          style={{ background: 'rgba(15,23,42,0.45)', backdropFilter: 'blur(4px)' }}>
          <div className="card-glass w-full max-w-sm p-6">
            <div className="mb-1.5 text-[17px] font-bold" style={{ color: 'var(--tx-0)' }}>升级专业版</div>
            <p className="mb-4 text-[13.5px] leading-6" style={{ color: 'var(--tx-1)' }}>
              十二宫位、运限（大限/流年/流月/流日/流时）、四化飞星与双人深度合盘为专业版功能（900 字+ 详批，每日 50 次）。
              免费可查看：排盘、命格总览、财运、事业、感情、性格、健康与自由问答。
            </p>
            {devProAllowed && (
              <div className="mb-3.5 rounded-xl p-3 flex items-center justify-between gap-2"
                style={{ background: 'var(--ac-bg)', border: '1px solid var(--ac-bdr)' }}>
                <span className="text-[12.5px] font-medium" style={{ color: 'var(--tx-0)' }}>
                  本地调试：一键体验全部专业版内容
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
            <img src="/redeem-qr-v2.png" alt="微信收款码"
              className="mx-auto mb-3.5 w-44 rounded-lg"
              style={{ border: '1px solid var(--bdr)' }} />
            <div className="mb-2.5 space-y-1.5 text-[13px]" style={{ color: 'var(--tx-1)' }}>
              <div className="flex justify-between"><span>包月 · 30 天</span><span className="font-semibold" style={{ color: 'var(--tx-0)' }}>¥9.9</span></div>
              <div className="flex justify-between"><span>包季 · 90 天</span><span className="font-semibold" style={{ color: 'var(--tx-0)' }}>¥19.9</span></div>
              <div className="flex justify-between"><span>永久 · 一次买断（最划算）</span><span className="font-semibold" style={{ color: 'var(--tx-0)' }}>¥39.9</span></div>
            </div>
            <p className="mb-3 text-[12px] leading-5" style={{ color: 'var(--tx-2)' }}>
              扫码付款（金额按上面套餐），备注写「你的微信名 + 套餐」（如 张三包月）。作者核对后会通知你领取。
              填入下方即可解锁，同一浏览器有效期 90 天。
            </p>
            <input
              value={codeInput}
              onChange={e => setCodeInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && submitCode()}
              placeholder="输入兑换码，如 ZW-7K3F9"
              className="input-base mb-2.5 !py-2 !text-[13.5px]"
            />
            {codeMsg && (
              <p className="mb-2 text-[12px] font-medium" style={{ color: 'var(--ji)' }}>{codeMsg}</p>
            )}
            <div className="mb-3 text-center text-[12px]" style={{ color: 'var(--tx-2)' }}>
              <a href="/pricing" className="underline">查看套餐详情</a> · <a href="/claim" className="underline">已付款，去领取兑换码</a>
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn-accent flex-1 !py-2.5 !text-[13.5px]"
                disabled={codeBusy} onClick={submitCode}>
                {codeBusy ? '核销中…' : '解锁'}
              </button>
              <button type="button" className="btn-glass !py-2.5 !text-[13.5px]"
                onClick={dismissUpsell}>
                稍后
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 历史浮层：覆盖在面板上，不改动主内容区结构 */}
      {historyOpen && (
        <div
          className="absolute inset-0 z-30 flex flex-col p-4"
          style={{ background: 'var(--bg-card)' }}
        >
          {viewingRecord ? (
            <AnalysisRecordView item={viewingRecord} onBack={() => setViewingRecord(null)} />
          ) : (
            <AnalysisHistory
              items={historyItems}
              onOpen={setViewingRecord}
              onDelete={id => setHistoryItems(removeAnalysis(id))}
              onClear={() => setHistoryItems(clearAnalysis())}
              onBack={() => setHistoryOpen(false)}
            />
          )}
        </div>
      )}
    </div>
  );
}
