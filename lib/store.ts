/**
 * 极简 KV（订单 / 兑换码）
 * - 配了 Upstash Redis 就用它（免费额度够几百单）
 * - 没配则退化为环境变量里的静态兑换码列表（不可标记已用，仅适合自测）
 * 只用 fetch 调 Upstash REST，不引入依赖。
 */

import { proxyFetch } from './http-proxy';
import { CODE_REDEEM_VALID_DAYS } from './plans';

const URL_ENV = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN_ENV = process.env.UPSTASH_REDIS_REST_TOKEN;

export const kvEnabled = Boolean(URL_ENV && TOKEN_ENV);

async function cmd(args: (string | number)[]): Promise<unknown> {
  if (!kvEnabled) return null;

  // 常见配置错误先拦下来，给出人话提示
  const base = (URL_ENV ?? '').trim().replace(/\/+$/, '');
  if (!/^https:\/\//.test(base)) {
    throw new Error('UPSTASH_REDIS_REST_URL 必须以 https:// 开头且不带端口（当前值格式不对）');
  }
  if (/upstash\.io:\d+/.test(base)) {
    throw new Error('UPSTASH_REDIS_REST_URL 带上了端口，请改用 REST API 里那条 https 地址');
  }

  const res = await proxyFetch(`${base}/${args.map(a => encodeURIComponent(String(a))).join('/')}`, {
    headers: { Authorization: `Bearer ${(TOKEN_ENV ?? '').trim()}` },
    cache: 'no-store',
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`upstash ${res.status} ${body.slice(0, 120)}`);
  }
  const json = (await res.json()) as { result?: unknown };
  return json.result ?? null;
}

/**
 * 原始 Redis 命令出口（统计功能需要 INCR / PFADD / ZINCRBY 等）
 * 未配置 Upstash 时返回 null，调用方需自行容错。
 */
export async function kvRaw<T = unknown>(args: (string | number)[]): Promise<T | null> {
  if (!kvEnabled) return null;
  return (await cmd(args)) as T | null;
}

export async function kvGet<T>(key: string): Promise<T | null> {
  const raw = await cmd(['GET', key]);
  if (typeof raw !== 'string') return null;
  try { return JSON.parse(raw) as T; } catch { return null; }
}

export async function kvSet(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
  const payload = JSON.stringify(value);
  if (ttlSeconds) await cmd(['SET', key, payload, 'EX', ttlSeconds]);
  else await cmd(['SET', key, payload]);
}

export async function kvDel(key: string): Promise<void> {
  await cmd(['DEL', key]);
}

/** 未配 Redis 时的兜底：环境变量 REDEEM_CODES="ZW-AAA,ZW-BBB" */
function envCodes(): string[] {
  return (process.env.REDEEM_CODES || '')
    .split(',')
    .map(s => s.trim().toUpperCase())
    .filter(Boolean);
}

export interface RedeemRecord {
  used: boolean;
  usedAt?: number;
  note?: string;
  /** 套餐 id，须在 PLANS 里存在（once / forever）；老码可能残留 month / quarter */
  plan?: string;
  /** 绑定的订单号（用户付款备注） */
  order?: string;
  /** 兑换截止时间戳，过期作废 */
  expiresAt?: number;
}

export async function getCode(code: string): Promise<RedeemRecord | null> {
  const key = `ziwei:code:${code.toUpperCase()}`;
  if (kvEnabled) return await kvGet<RedeemRecord>(key);
  return envCodes().includes(code.toUpperCase()) ? { used: false } : null;
}

export async function setCodeRecord(code: string, record: RedeemRecord): Promise<void> {
  if (!kvEnabled) return;
  await kvSet(`ziwei:code:${code.toUpperCase()}`, record);
}

export async function markCodeUsed(code: string): Promise<void> {
  if (!kvEnabled) return;
  // 保留 plan / expiresAt / order，只更新使用状态
  const rec = (await getCode(code)) ?? { used: false };
  await kvSet(`ziwei:code:${code.toUpperCase()}`, { ...rec, used: true, usedAt: Date.now() });
}

export async function createCodes(count: number, prefix = 'ZW', plan = 'once'): Promise<string[]> {
  const made: string[] = [];
  for (let i = 0; i < count; i++) {
    // ZWM/ZWQ 只用于识别历史存量码，当前已无法再签发 month / quarter
    const tag = plan === 'once' ? 'ZWO' : plan === 'forever' ? 'ZWF' : 'ZWQ';
    const code = `${tag}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    // expiresAt 只约束「这个码什么时候之前必须兑掉」，
    // 兑掉之后的解锁时长由 PLAN_DAYS 决定（见 lib/plans.ts）。
    await kvSet(`ziwei:code:${code}`, {
      used: false,
      plan,
      expiresAt: Date.now() + CODE_REDEEM_VALID_DAYS * 86400000,
    });
    made.push(code);
  }
  return made;
}

export async function listCodes(): Promise<{ code: string; record: RedeemRecord }[]> {
  if (!kvEnabled) return envCodes().map(c => ({ code: c, record: { used: false } }));
  const keys = await cmd(['KEYS', 'ziwei:code:*']);
  if (!Array.isArray(keys)) return [];
  const out: { code: string; record: RedeemRecord }[] = [];
  for (const k of keys as string[]) {
    const rec = await kvGet<RedeemRecord>(k);
    if (rec) out.push({ code: k.replace('ziwei:code:', ''), record: rec });
  }
  return out.sort((a, b) => (b.record.usedAt ?? 0) - (a.record.usedAt ?? 0));
}

/** 自增计数并首次写入时设置过期（用于每日限额） */
export async function kvIncr(key: string, ttlSeconds?: number): Promise<number | null> {
  if (!kvEnabled) return null;
  const base = (URL_ENV ?? '').trim().replace(/\/+$/, '');
  const auth = { Authorization: `Bearer ${(TOKEN_ENV ?? '').trim()}` };
  const res = await proxyFetch(`${base}/incr/${encodeURIComponent(key)}`, { headers: auth, cache: 'no-store' });
  if (!res.ok) return null;
  const json = (await res.json()) as { result?: unknown };
  const n = Number(json.result);
  if (!Number.isFinite(n)) return null;
  if (n === 1 && ttlSeconds) {
    await proxyFetch(`${base}/expire/${encodeURIComponent(key)}/${ttlSeconds}`, { headers: auth, cache: 'no-store' });
  }
  return n;
}

export async function kvReadNumber(key: string): Promise<number> {
  const raw = await cmd(['GET', key]);
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

export async function deleteCode(code: string): Promise<void> {
  await kvDel(`ziwei:code:${code.toUpperCase()}`);
}

/** 删除全部兑换码 */
export async function deleteAllCodes(): Promise<number> {
  if (!kvEnabled) return 0;
  const keys = await cmd(['KEYS', 'ziwei:code:*']);
  if (!Array.isArray(keys)) return 0;
  for (const k of keys as string[]) await kvDel(k);
  return keys.length;
}

/** 吊销线：签发时间早于该毫秒时间戳的兑换凭证一律失效（0 表示未启用） */
const REVOKE_KEY = 'ziwei:revoke:before';

export async function getRevokeCutoff(): Promise<number> {
  if (!kvEnabled) return 0;
  try {
    const v = await kvGet<number>(REVOKE_KEY);
    return typeof v === 'number' ? v : 0;
  } catch {
    return 0;
  }
}

export async function setRevokeCutoff(ts: number): Promise<void> {
  if (!kvEnabled) throw new Error('存储未配置，无法吊销');
  await kvSet(REVOKE_KEY, ts);
}

const REVOKE_CODE_PREFIX = 'ziwei:revoked:';
const REVOKE_LIST_KEY = 'ziwei:revoked:list';

/** 停用单个兑换码：已发出的该码凭证立即失效 */
export async function revokeCode(code: string): Promise<void> {
  if (!kvEnabled) throw new Error('存储未配置，无法停用');
  const c = code.trim().toUpperCase();
  await kvSet(REVOKE_CODE_PREFIX + c, 1);
  const list = (await kvGet<string[]>(REVOKE_LIST_KEY)) ?? [];
  if (!list.includes(c)) await kvSet(REVOKE_LIST_KEY, [...list, c]);
}

/** 恢复单个兑换码（撤销停用） */
export async function restoreCode(code: string): Promise<void> {
  if (!kvEnabled) throw new Error('存储未配置');
  const c = code.trim().toUpperCase();
  await kvDel(REVOKE_CODE_PREFIX + c);
  const list = (await kvGet<string[]>(REVOKE_LIST_KEY)) ?? [];
  await kvSet(REVOKE_LIST_KEY, list.filter((x) => x !== c));
}

export async function isCodeRevoked(code: string): Promise<boolean> {
  if (!kvEnabled) return false;
  try {
    const v = await kvGet<number>(REVOKE_CODE_PREFIX + code.trim().toUpperCase());
    return v === 1;
  } catch {
    return false;
  }
}

export async function listRevokedCodes(): Promise<string[]> {
  if (!kvEnabled) return [];
  try {
    return (await kvGet<string[]>(REVOKE_LIST_KEY)) ?? [];
  } catch {
    return [];
  }
}

/** 取消全局吊销（不影响单个码的停用记录） */
export async function clearGlobalRevoke(): Promise<void> {
  if (kvEnabled) await kvDel(REVOKE_KEY);
}
