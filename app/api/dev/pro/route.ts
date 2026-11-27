import { NextRequest, NextResponse } from 'next/server';
import { REDEEM_COOKIE, createRedeemToken, isDevProEnabled } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * 本地开发 / 调试模式专用：一键开启或关闭专业版体验 Cookie。
 * 生产环境默认禁用（除非显式设置 ENABLE_DEV_PRO=1）。
 */
export async function POST(req: NextRequest) {
  if (!isDevProEnabled()) {
    return NextResponse.json({ ok: false, error: '仅开发环境可用' }, { status: 403 });
  }

  let enable = true;
  try {
    const body = (await req.json()) as { enable?: boolean };
    if (typeof body.enable === 'boolean') enable = body.enable;
  } catch { /* default true */ }

  const res = NextResponse.json({ ok: true, pro: enable });
  if (enable) {
    res.cookies.set(REDEEM_COOKIE, createRedeemToken('DEV-PRO', 'forever', 365), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      secure: new URL(req.url).protocol === 'https:',
    });
  } else {
    res.cookies.delete(REDEEM_COOKIE);
  }
  return res;
}
