import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, REDEEM_COOKIE, readSession, readActiveRedeem, isProUser } from '@/lib/auth';
import { clientIp, readUsage } from '@/lib/usage';
import { PLANS, planLabel } from '@/lib/plans';

export const dynamic = 'force-dynamic';

/** 当前额度与套餐状态 */
export async function GET(req: NextRequest) {
  const user = readSession(req.cookies.get(SESSION_COOKIE)?.value);
  const redeem = await readActiveRedeem(req.cookies.get(REDEEM_COOKIE)?.value);
  const pro = isProUser(user?.login) || !!redeem;
  const usage = await readUsage(clientIp(req.headers), pro ? 'pro' : 'free');

  return NextResponse.json({
    pro,
    redeemed: !!redeem,
    plan: redeem?.plan ?? null,
    // planLabel 只认在售套餐；已下线套餐的凭证在 readActiveRedeem 就被拒了，
    // 所以这里不会再回落成「专业版」把免费用户显示成会员
    planName: redeem ? planLabel(redeem.plan) : null,
    expiresAt: redeem ? redeem.iat + (redeem.days ?? 1) * 86400000 : null,
    login: user?.login ?? null,
    ...usage,
    plans: PLANS,
  });
}
