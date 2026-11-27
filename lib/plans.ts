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

export function planById(id?: string | null): Plan | undefined {
  return PLANS.find(p => p.id === id);
}

export function planDays(id?: string | null): number {
  return PLAN_DAYS[id ?? ''] ?? PLAN_DAYS.once;
}

const LEGACY_PLAN_NAMES: Record<string, string> = {
  once: '单次解锁',
  forever: '永久会员',
  month: '包月',
  quarter: '包季',
};

export function planLabel(id?: string | null): string | null {
  if (!id) return null;
  return planById(id)?.name ?? LEGACY_PLAN_NAMES[id] ?? '专业版';
}
