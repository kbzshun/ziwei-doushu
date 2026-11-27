import { NextRequest, NextResponse } from 'next/server';
import { REDEEM_COOKIE, createRedeemToken, isDevProEnabled } from '@/lib/auth';
import { getCode, markCodeUsed, kvEnabled } from '@/lib/store';
import { planDays, planById } from '@/lib/plans';

export const dynamic = 'force-dynamic';

const DEV_TEST_CODES = new Set(['DEV-PRO', 'ZW-DEV-PRO', 'TEST-PRO']);

/** 核销兑换码 → 签发解锁 Cookie */
export async function POST(req: NextRequest) {
  let code = '';
  try {
    const body = (await req.json()) as { code?: string };
    code = (body.code ?? '').trim().toUpperCase();
  } catch {
    return NextResponse.json({ ok: false, error: '参数错误' }, { status: 400 });
  }

  if (!/^[A-Z0-9-]{4,32}$/.test(code)) {
    return NextResponse.json({ ok: false, error: '兑换码格式不对' }, { status: 400 });
  }

  if (isDevProEnabled() && DEV_TEST_CODES.has(code)) {
    const days = planDays('forever');
    const res = NextResponse.json({ ok: true, kv: kvEnabled, plan: 'forever', days, planName: '永久（调试）' });
    res.cookies.set(REDEEM_COOKIE, createRedeemToken(code, 'forever', days), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * days,
      secure: new URL(req.url).protocol === 'https:',
    });
    return res;
  }

  let record;
  try {
    record = await getCode(code);
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    return NextResponse.json(
      { ok: false, error: '存储服务不可用，请检查 Upstash 配置', detail },
      { status: 503 },
    );
  }
  if (!record) {
    return NextResponse.json({ ok: false, error: '兑换码不存在，请核对后重试' }, { status: 404 });
  }
  if (record.expiresAt && Date.now() > record.expiresAt) {
    return NextResponse.json({ ok: false, error: '兑换码已过期，请联系作者' }, { status: 410 });
  }
  if (record.used) {
    return NextResponse.json({ ok: false, error: '该兑换码已被使用' }, { status: 409 });
  }

  await markCodeUsed(code);

  const planId = record.plan ?? 'quarter';
  const days = planDays(planId);
  const res = NextResponse.json({ ok: true, kv: kvEnabled, plan: planId, days, planName: planById(planId)?.name ?? '包季' });
  res.cookies.set(REDEEM_COOKIE, createRedeemToken(code, planId, days), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * days,
    secure: new URL(req.url).protocol === 'https:',
  });
  return res;
}
