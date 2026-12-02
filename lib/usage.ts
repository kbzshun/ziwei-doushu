import { kvIncr, kvReadNumber, kvEnabled } from './store';
import { FREE_DAILY_LIMIT, PRO_DAILY_LIMIT } from './plans';

export type UsageScope = 'free' | 'pro';

/** 按天 + IP 归集，UTC+8 自然日；免费与付费各用一个计数器 */
export function usageKey(ip: string, scope: UsageScope = 'free'): string {
  const d = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  return `ziwei:usage:${scope}:${d}:${ip}`;
}

function limitOf(scope: UsageScope): number {
  return scope === 'pro' ? PRO_DAILY_LIMIT : FREE_DAILY_LIMIT;
}

/** 请求头里的空串/空白一律视为「没有」，否则同一个 IP 会分裂成多个额度桶 */
function headerIp(value: string | null): string {
  return (value ?? '').trim();
}

/**
 * 取客户端 IP 作限流桶键，**只采信不可被客户端伪造的来源**。
 *
 * 1. `x-nf-client-connection-ip`：Netlify 边缘注入，客户端改不动 → 线上首选；
 * 2. `x-forwarded-for` 的**最后一跳**：Netlify 在末尾追加真实对端 IP，
 *    客户端伪造只能污染前面的跳数，取第一跳等于把限流交给攻击者；
 * 3. `x-real-ip`：其他反代环境的兜底；
 * 4. 全无 → `unknown`（不可为空串，否则所有人共用同一个桶）。
 */
export function clientIp(headers: Headers): string {
  const edge = headerIp(headers.get('x-nf-client-connection-ip'));
  if (edge) return edge;

  const hops = (headers.get('x-forwarded-for') ?? '').split(',');
  const lastHop = headerIp(hops[hops.length - 1]);
  if (lastHop) return lastHop;

  return headerIp(headers.get('x-real-ip')) || 'unknown';
}

export async function readUsage(
  ip: string,
  scope: UsageScope = 'free',
): Promise<{ used: number; limit: number; remaining: number }> {
  const used = kvEnabled ? await kvReadNumber(usageKey(ip, scope)) : 0;
  const limit = limitOf(scope);
  return { used, limit, remaining: Math.max(0, limit - used) };
}

/** 消耗一次额度，返回消耗后的用量 */
export async function consumeUsage(
  ip: string,
  scope: UsageScope = 'free',
): Promise<{ used: number; limit: number; remaining: number; exceeded: boolean }> {
  const limit = limitOf(scope);
  if (!kvEnabled) {
    // 未配 Redis 时不限流，避免把站点打挂
    return { used: 0, limit, remaining: limit, exceeded: false };
  }
  const used = (await kvIncr(usageKey(ip, scope), 60 * 60 * 36)) ?? 0;
  return { used, limit, remaining: Math.max(0, limit - used), exceeded: used > limit };
}
