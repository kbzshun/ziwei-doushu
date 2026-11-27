import { NextRequest, NextResponse } from 'next/server';
import { bindOrder } from '@/lib/claim';
import { getCode, setCodeRecord } from '@/lib/store';

export const dynamic = 'force-dynamic';

/** 绑定「订单号 → 兑换码」，用户即可在 /claim 自助取码 */
export async function POST(req: NextRequest) {
  const token = process.env.ADMIN_TOKEN;
  if (!token || req.headers.get('authorization') !== `Bearer ${token}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { order?: string; code?: string };
  const order = (body.order ?? '').replace(/\s+/g, '').toUpperCase();
  const code = (body.code ?? '').trim().toUpperCase();
  if (!/^[\u4e00-\u9fa5A-Za-z0-9_-]{2,32}$/.test(order) || !/^[A-Z0-9-]{4,32}$/.test(code)) {
    return NextResponse.json({ error: '订单号或兑换码格式不对' }, { status: 400 });
  }
  try {
    const rec = await getCode(code);
    if (!rec) {
      return NextResponse.json({ ok: false, error: '兑换码不存在，请先生成或核对拼写' }, { status: 404 });
    }
    if (rec.used) {
      return NextResponse.json({ ok: false, error: '该兑换码已被使用，请换一个未使用的码' }, { status: 409 });
    }
    await bindOrder(order, code);
    await setCodeRecord(code, { ...rec, order });
    return NextResponse.json({ ok: true, order, code });
  } catch (e) {
    return NextResponse.json({ ok: false, error: '存储不可用', detail: e instanceof Error ? e.message : String(e) }, { status: 503 });
  }
}
