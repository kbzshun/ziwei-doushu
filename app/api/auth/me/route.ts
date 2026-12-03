import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, REDEEM_COOKIE, readSession, readActiveRedeem, isProUser, isDevProEnabled } from '@/lib/auth';
import { FREE_TOPIC_KEYS } from '@/lib/entitlements';
import { planLabel } from '@/lib/plans';

export const dynamic = 'force-dynamic';

/** 当前登录状态与权限，前端据此决定是否放行付费标签 */
export async function GET(req: NextRequest) {
  const user = readSession(req.cookies.get(SESSION_COOKIE)?.value);
  const redeem = await readActiveRedeem(req.cookies.get(REDEEM_COOKIE)?.value);
  return NextResponse.json({
    loggedIn: !!user,
    login: user?.login ?? null,
    name: user?.name ?? null,
    avatar: user?.avatar ?? null,
    redeemed: !!redeem,
    plan: redeem?.plan ?? null,
    // planLabel 只认在售套餐；已下线套餐的凭证在 readActiveRedeem 就被拒了，
    // 所以这里不会再回落成「专业版」把免费用户显示成会员
    planName: redeem ? planLabel(redeem.plan) : null,
    expiresAt: redeem ? redeem.iat + (redeem.days ?? 1) * 86400000 : null,
    pro: isProUser(user?.login) || !!redeem,
    devProAllowed: isDevProEnabled(),
    freeKeys: FREE_TOPIC_KEYS,
  });
}
