/**
 * POST /api/heming —— 紫微合盘 AI 分析（流式）。
 * 请求体: { chartA: ZiweiChart, chartB: ZiweiChart, question?: string, mode?: 'free' | 'pro', relation?: string }
 * - free: 免费精简版（简短核心结论，300字以内）
 * - pro:  专业深度版（需已核销兑换码或白名单权限，900字+ 完整宫位与四化互参）
 * 响应: SSE，data: {"delta":{"text":"..."}} ... data: [DONE]
 */
import { NextRequest } from 'next/server';
import { SESSION_COOKIE, REDEEM_COOKIE, readSession, readActiveRedeem, isProUser } from '@/lib/auth';
import { clientIp, consumeUsage } from '@/lib/usage';
import { streamChatToProjectSSE, ChatMessage } from '@/lib/ai/llm';
import { formatChartForAI } from '@/lib/ai/chart-prompt';
import type { ZiweiChart } from '@/lib/ziwei/types';

export const dynamic = 'force-dynamic';

const RELATION_FOCUS: Record<string, { label: string; palaces: string }> = {
  love:      { label: '感情婚姻', palaces: '重点互参双方「夫妻宫 + 福德宫 + 命宫」' },
  partner:   { label: '合伙创业', palaces: '重点互参双方「兄弟宫 + 交友宫 + 财帛宫 + 官禄宫」' },
  hierarchy: { label: '上下级协作', palaces: '重点互参双方「官禄宫 + 交友宫 + 迁移宫」' },
  friend:    { label: '朋友知己', palaces: '重点互参双方「交友宫 + 福德宫 + 迁移宫」' },
};

const SYSTEM_PROMPT = `你是一位精通紫微斗数的命理顾问，基于倪海厦《天纪》三合派体系做合盘（双人命盘比对）分析。
方法论摘要：
- 双盘命宫主星兼容性：主星五行生克、庙旺利陷强弱对比；
- 关键宫位互参：按所选关系维度（夫妻/合伙/上下级/朋友）交叉对照双方命宫、身宫与对应宫位；
- 三方四正交互：双方财帛/官禄/迁移宫的互补或冲突；
- 四化交会：一方的化禄/化权/化科/化忌飞入另一方的命宫或关键宫位，是合盘重要参考。

底线要求：
- 简体中文，语气客观克制，不评价品行与私生活，不做绝对化断言，不做医疗/投资/法律/婚嫁强制建议；
- 命盘只是"天"的三分之一，提醒双方的沟通经营与选择同样重要。

下面是待分析的两张紫微命盘完整中文资料（甲方与乙方）：
`;

export async function POST(req: NextRequest) {
  let body: {
    chartA?: unknown;
    chartB?: unknown;
    question?: string;
    mode?: 'free' | 'pro';
    relation?: string;
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'invalid json' }, { status: 400 });
  }

  const { chartA, chartB, question, mode = 'free', relation = 'love' } = body;
  if (!chartA || !chartB) {
    return Response.json({ error: 'missing chartA or chartB' }, { status: 400 });
  }

  const user = readSession(req.cookies.get(SESSION_COOKIE)?.value);
  const redeem = await readActiveRedeem(req.cookies.get(REDEEM_COOKIE)?.value);
  const paid = isProUser(user?.login) || !!redeem;

  // 专业深度合盘需要付费/兑换码权限
  if (mode === 'pro' && !paid) {
    return Response.json({ error: 'pro-required' }, { status: 403 });
  }

  // 配额限流（未配置 KV 时自动放行）
  const quota = await consumeUsage(clientIp(req.headers), paid ? 'pro' : 'free');
  if (quota.exceeded) {
    return Response.json(
      {
        error: paid ? 'pro-limit-reached' : 'limit-reached',
        used: quota.used,
        limit: quota.limit,
      },
      { status: 429 },
    );
  }

  const relInfo = RELATION_FOCUS[relation] ?? RELATION_FOCUS.love;
  const isProMode = mode === 'pro' && paid;

  const MODE_RULES = isProMode
    ? `【当前输出模式：专业深度合盘｜关系维度：${relInfo.label}】
${relInfo.palaces}。
请严格按以下 **【小节名】** 逐节输出，全文约 1000–1500 字；每条判断把「盘面依据：...」与换行另起一行的「白话解读：...」分开写（禁止写在同一行，也不要用 ** 包裹整段），遇到专业术语顺手用一句话讲透；正文中严禁出现任何英文单词、拼音或代码字段名：
**【总体契合定调】** 一句话给出这段${relInfo.label}关系的核心基调与适配度总评。
**【主星与五行生克】** 对比甲方与乙方命宫/身宫主星、庙旺利陷与性格节奏，用白话讲清两人为什么会互相吸引或步调不同。
**【关键宫位互参】** ${relInfo.palaces}，说明双方在付出方式、情绪需求或协作习惯上是否同频。
**【四化交会与飞星路径】** 分析双方生年禄权科忌互相落入对方哪些宫位，解释这意味着谁更主动投入、谁带来资源助力、哪里容易产生执着与牵绊。
**【阶段磨合时间线】** 直接引用甲方与乙方「十二步大限时间轴」中算好的虚岁区间与公历年份区间，分析近 1–3 年及当前大限周期两人的相处节奏与关键考验节点。
**【针对双方的相处建议】** 用 \`1. \` \`2. \` \`3. \` 给出 3 条具体可执行的沟通与分工建议；结尾单独一行「合盘分析仅供文化参考，关系走向取决于双方经营与选择」。
`
    : `【当前输出模式：免费精简合盘｜关系维度：${relInfo.label}】
${relInfo.palaces}。
要求必须简短精炼，全文不超过 300 字，禁止出现英文单词或代码字段名，禁止使用 Markdown 的 # 标题和列表符号，只能用下面 4 个 **【小节名】** 作标题，每节 1-2 句直给结论：
**【总体契合度】** 一句话点明两人${relInfo.label}合盘的整体定调与适配印象。
**【优势互补】** 一两句话说明双方命盘最契合、最能互相补足的地方。
**【主要摩擦点】** 一两句话点出最容易产生分歧的宫位或性格节点。
**【相处建议】** 一句可直接执行的相处或分工建议。
`;

  const payload: ChatMessage[] = [
    {
      role: 'system',
      content:
        MODE_RULES +
        '\n' +
        SYSTEM_PROMPT +
        '=== 甲方命盘 ===\n' +
        formatChartForAI(chartA as ZiweiChart) +
        '\n\n=== 乙方命盘 ===\n' +
        formatChartForAI(chartB as ZiweiChart),
    },
  ];

  if (question && question.trim()) {
    payload.push({
      role: 'user',
      content: `围绕「${relInfo.label}」合盘关系回答以下问题：${question.trim()}`,
    });
  } else {
    payload.push({
      role: 'user',
      content: isProMode
        ? `请生成这两张命盘关于「${relInfo.label}」的完整专业深度合盘分析。`
        : `请给出这两张命盘关于「${relInfo.label}」的简短核心合盘结论。`,
    });
  }

  return streamChatToProjectSSE(payload, { maxTokens: isProMode ? 4000 : 650 });
}
