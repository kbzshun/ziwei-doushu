/**
 * 会话与权限（服务端）
 * - 会话：GitHub OAuth 登录后签发的 HMAC 签名 Cookie，无需数据库
 * - 专业版：由环境变量 PRO_USERS 白名单决定（逗号分隔的 GitHub 用户名）
 * 说明：真实收费应改为查询订阅表/支付回调，这里先做成可用的最小闭环。
 */
import crypto from 'crypto';
import { getRevokeCutoff, getCode, isCodeRevoked } from './store';
import { RETIRED_PLANS } from './plans';

export const SESSION_COOKIE = 'ziwei_session';

function secret(): string {
  return process.env.AUTH_SECRET || 'dev-insecure-secret-change-me';
}

export interface SessionUser {
  login: string;
  name?: string;
  avatar?: string;
  iat: number;
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
}

export function createSession(user: Omit<SessionUser, 'iat'>): string {
  const body = Buffer.from(JSON.stringify({ ...user, iat: Date.now() })).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function readSession(token?: string | null): SessionUser | null {
  if (!token) return null;
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  if (sign(body) !== mac) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as SessionUser;
  } catch {
    return null;
  }
}

export function isDevProEnabled(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.ENABLE_DEV_PRO === '1';
}

export function isProUser(login?: string | null): boolean {
  if (!login) return false;
  const list = (process.env.PRO_USERS || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(login.toLowerCase());
}

/* ─── 兑换码解锁凭证（无账号方案）─────────────────────────
   用户输入兑换码核销成功后，签发一个 90 天的签名 Cookie。
   换设备/清缓存需重新输入兑换码，这是无账号体系的固有代价。
   ──────────────────────────────────────────────────────── */

export const REDEEM_COOKIE = 'ziwei_redeem';

/**
 * 签发兑换凭证。默认值必须是当前在售套餐（once），
 * 不能再默认成已下线的 quarter —— 否则漏传参数就会签出一张出生就失效的凭证。
 */
export function createRedeemToken(code: string, plan = 'once', days = 1): string {
  const body = Buffer.from(JSON.stringify({ code, plan, days, iat: Date.now() })).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function readRedeemToken(token?: string | null): { code: string; iat: number; plan?: string; days?: number } | null {
  if (!token) return null;
  const [body, mac] = token.split('.');
  if (!body || !mac || sign(body) !== mac) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf-8'));
  } catch {
    return null;
  }
}

/**
 * 读取并校验兑换凭证。
 * 除签名校验外，还会对照 KV 里的吊销线：签发时间早于吊销线的凭证视为已停用，
 * 因此「停用历史订单」只需移动吊销线，无需改动已发给用户的 cookie。
 *
 * 2026-12-03 追加两条收紧逻辑，起因是线上出现「Chrome 判免费、Firefox 判包月」：
 *  ① 已下线套餐（RETIRED_PLANS）不再承认。`month`/`quarter` 在 82ecae7 就移出了
 *     PLANS，但在此之前签发的凭证仍能通过校验，靠 planLabel() 的历史映射表
 *     显示成「包月 · 到期 …」，于是同一个用户换个浏览器就变成了付费身份。
 *  ② 凭证里的套餐必须与码当前记录的套餐一致。码记录可被后台改写，
 *     凭证里的 plan 只是签发那一刻的快照，不能作为唯一依据。
 */
export async function readActiveRedeem(
  token?: string | null,
): Promise<{ code: string; iat: number; plan?: string; days?: number } | null> {
  const redeem = readRedeemToken(token);
  if (!redeem) return null;
  if (redeem.days && Date.now() > redeem.iat + redeem.days * 86400000) return null;
  // 已下线套餐的凭证一律作废（见上方 ①）
  if (redeem.plan && RETIRED_PLANS.has(redeem.plan)) return null;
  // 吊销线与单码停用、码记录各一次 KV 往返，并发取以免串行等待
  const [cutoff, revoked, record] = await Promise.all([
    getRevokeCutoff(),
    redeem.code ? isCodeRevoked(redeem.code) : Promise.resolve(false),
    redeem.code && redeem.plan ? getCode(redeem.code).catch(() => null) : Promise.resolve(null),
  ]);
  // 签发时间早于吊销线的凭证一律视为已停用
  if (cutoff && redeem.iat < cutoff) return null;
  // 单个码被点名停用：该码发出的凭证一律失效
  if (revoked) return null;
  // ② 码记录里的套餐才是权威；与凭证不一致说明套餐被改过，按失效处理
  if (record?.plan && record.plan !== redeem.plan) return null;
  return redeem;
}
