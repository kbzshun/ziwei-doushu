/** 套餐与限额（改价格只改这里） */
export interface Plan {
  id: string;
  name: string;
  price: number;
  period: string;
  days: number | null;
  desc: string;
  badge?: string;
  highlight?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: 'once',
    name: '单次解锁',
    price: 9.9,
    period: '1 天',
    days: 1,
    desc: '解锁 1 天专业版，适合想先体验的用户',
  },
  {
    id: 'forever',
    name: '永久会员',
    price: 99,
    period: '终身',
    days: null,
    desc: '一次买断，长期使用，最划算',
    badge: '最受欢迎',
    highlight: true,
  },
];

/** 免费用户每天可生成的 AI 解读次数 */
export const FREE_DAILY_LIMIT = 5;
/** 付费用户每天可生成的 AI 解读次数（防止无限调用） */
export const PRO_DAILY_LIMIT = 50;

/** 兑换码解锁时长（天）：永久按 10 年计 */
export const PLAN_DAYS: Record<string, number> = {
  once: 1,
  forever: 3650,
};

/**
 * 兑换码本身的兑换截止（天）。与 PLAN_DAYS 是两件事：
 * 码要在 90 天内兑掉，兑掉之后按 PLAN_DAYS 计时（永久 = 3650 天）。
 */
export const CODE_REDEEM_VALID_DAYS = 90;

/**
 * 已下线套餐：既不再签发，也不再承认已发出的凭证。
 * `month` / `quarter` 在 82ecae7 调整定价时从 PLANS 移除，
 * 但这次移除没有同步收紧凭证校验，导致旧「包月」凭证在到期前
 * 仍被当作付费用户，且会以「包月 · 到期 …」的形式显示出来。
 */
export const RETIRED_PLANS: ReadonlySet<string> = new Set(['month', 'quarter']);

export function isRetiredPlan(id?: string | null): boolean {
  return !!id && RETIRED_PLANS.has(id);
}

export function planById(id?: string | null): Plan | undefined {
  return PLANS.find(p => p.id === id);
}

export function planDays(id?: string | null): number {
  return PLAN_DAYS[id ?? ''] ?? PLAN_DAYS.once;
}

/**
 * 历史套餐名映射：仅用于给已停售套餐出一条可读的错误提示，
 * 不要用它在界面上展示用户身份 —— 已下线套餐不该出现在套餐信息里。
 */
const RETIRED_PLAN_NAMES: Record<string, string> = {
  month: '包月',
  quarter: '包季',
};

export function planLabel(id?: string | null): string | null {
  if (!id) return null;
  // 已下线套餐不再回落到「专业版」，否则会显示成用户仍是会员
  return planById(id)?.name ?? RETIRED_PLAN_NAMES[id] ?? null;
}
