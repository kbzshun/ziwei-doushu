/**
 * POST /api/interpret —— 紫微命盘 AI 解读（流式）。
 * 请求体: { chart: ZiweiChart, messages: {role, content}[] }
 * 响应: SSE，data: {"delta":{"text":"..."}} ... data: [DONE]
 */
import { NextRequest } from 'next/server';
import { SESSION_COOKIE, REDEEM_COOKIE, readSession, readActiveRedeem, isProUser } from '@/lib/auth';
import { isFreeKey } from '@/lib/entitlements';
import { clientIp, consumeUsage } from '@/lib/usage';
import { streamChatToProjectSSE, ChatMessage } from '@/lib/ai/llm';

export const dynamic = 'force-dynamic';

const SYSTEM_PROMPT = `你是一位精通紫微斗数的命理顾问，严格遵循倪海厦《天纪》三合派体系解读命盘：
- 以命宫为本，三方四正（财帛、官禄、迁移）为用，四化（禄、权、科、忌）为纲；
- 空宫必须借对宫星曜论断；
- 十四主星与庙旺利陷亮度结合分析，杀破狼、机月同梁等格局综合判断；
- 大限十年一运，流年看当年宫位。

输出要求：
- 使用简体中文，语气客观、克制、有条理，先总后分；
- 回答聚焦用户问题（性格、事业、财运、感情、健康等维度），不确定的地方明说，不做绝对化断言；
- 遵循倪师命运观：命盘只是"天"的三分之一，还有地理环境与人心意念，解读中适当体现，鼓励用户主动把握人生；
- 不提供医疗、投资、法律等专业决策建议，健康话题只做传统命理角度的提示并建议就医。

下面是待解读的紫微命盘完整数据（JSON）：
`;

export async function POST(req: NextRequest) {
  let body: { chart?: unknown; messages?: { role: string; content: string }[]; feature?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'invalid json' }, { status: 400 });
  }

  const { chart, messages, feature } = body;

  const user = readSession(req.cookies.get(SESSION_COOKIE)?.value);
  const redeem = await readActiveRedeem(req.cookies.get(REDEEM_COOKIE)?.value);
  const paid = isProUser(user?.login) || !!redeem;

  // 付费功能：未付费直接拦
  if (feature && !isFreeKey(feature) && !paid) {
    return Response.json({ error: 'pro-required' }, { status: 403 });
  }

  // 免费 5 次/天，付费 50 次/天——付费也不能无限调用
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
  if (!chart) {
    return Response.json({ error: 'missing chart' }, { status: 400 });
  }

  const history: ChatMessage[] = (messages ?? [])
    .filter((m) => m && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    }));

  // 输出模式：放在系统提示最前面，约束模型结构、易懂度与时间线输出
  const MODE_RULES = paid
    ? `【当前输出模式：专业深度解析｜用户已开通专业版】
1) 严格按照用户消息指定的 **【小节名】** 逐节输出，不要删减、不要自造重复小节，全文约 1000–1500 字。
2) 专业且让读者看得懂：每条核心论断严格按「盘面依据 → 白话解读」两步写清楚：
   - 盘面依据：点出星曜名称、落宫、庙旺利陷亮度、生年四化及借对宫/三方四正联动；
   - 白话解读：把专业术语顺手用括号或半句话讲透（如「三方四正」「化忌」「空宫借星」），翻译成现实性格、处事习惯或生活场景，严禁只堆砌古文和术语。
3) 必须给出具体时间线：结合命盘 JSON 的 \`birthInfo.year\`、\`currentAge\`、\`currentDaXianIndex\` 与 \`daXians\` 列表（每步大限的 \`startAge\`、\`endAge\`、\`palaceName\`），算出对应公历年份（例如 \`birthYear + startAge - 1\` 至 \`birthYear + endAge - 1\`），明确给出「当前大限」「下一大限」及「近 1–3 年关键节点」的分析。
4) 建议具体可执行：用 \`1. \` \`2. \` \`3. \` 编号列出可落地做法，避免「多沟通」「放平心态」这类空话。
5) 严禁绝对化断言、医疗/投资/法律结论或编造古籍页码；结尾单独一行写「命理分析仅供参考，人生走向以个人选择与努力为准。」。
`
    : `【当前输出模式：免费精简｜必须严格遵守】
1) 全文不超过 300 字（含标点）。
2) 只用 **【小节名】** 作标题，禁止使用 Markdown 的 #、##、### 标题，禁止项目符号列表。
3) 只输出用户消息里要求的那些小节，不得自行增加额外小节。
4) 每节最多 2 句，结论先行；不解释术语、不引用古籍、不做长篇推演、不写免责声明。
`;

  const payload: ChatMessage[] = [
    {
      role: 'system',
      content: MODE_RULES + '\n' + SYSTEM_PROMPT + JSON.stringify(chart, null, 0),
    },
    ...history,
  ];

  // 免费版同时兜底限制输出长度，避免模型无视字数约束
  return streamChatToProjectSSE(payload, { maxTokens: paid ? 4000 : 600 });
}
