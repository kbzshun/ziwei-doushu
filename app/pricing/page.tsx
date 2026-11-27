import type { Metadata } from 'next';
import Link from 'next/link';
import { PLANS, FREE_DAILY_LIMIT, PRO_DAILY_LIMIT } from '@/lib/plans';

export const metadata: Metadata = {
  title: '会员套餐 · 紫微命盘',
  description: '解锁十二宫位、大限流年、四化飞星与双人深度合盘解读',
};

export default function PricingPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl px-5 py-14">
      <div className="mb-10 text-center">
        <div className="eyebrow mb-3">PRICING</div>
        <h1 className="mb-3 text-[32px] font-bold tracking-wide" style={{ color: 'var(--tx-0)' }}>
          会员套餐
        </h1>
        <p className="mx-auto max-w-xl text-[14.5px] leading-7" style={{ color: 'var(--tx-1)' }}>
          免费可用：排盘、命格总览、财运、事业、感情、性格、健康、自由追问与免费简版合盘（每日 {FREE_DAILY_LIMIT} 次 AI 解读）。
          升级专业版后解锁十二宫位、大限/流年/流月/流日/流时、四化飞星、专业深度合盘与 900 字+ 详批（每日 {PRO_DAILY_LIMIT} 次）。
        </p>
      </div>

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        {PLANS.map(plan => (
          <div
            key={plan.id}
            className="card-glass hover-lift flex flex-col p-6"
            style={plan.highlight ? { borderColor: 'var(--ac)', boxShadow: 'var(--glow-ac)' } : undefined}
          >
            {plan.highlight && (
              <span className="chip chip-ac mb-2.5 self-start">最受欢迎</span>
            )}
            <div className="text-[15px] font-bold" style={{ color: 'var(--tx-0)' }}>{plan.name}</div>
            <div className="my-2 flex items-baseline gap-1">
              <span className="text-[14px]" style={{ color: 'var(--ac)' }}>¥</span>
              <span className="text-[32px] font-bold tabular-nums" style={{ color: 'var(--tx-0)' }}>{plan.price}</span>
              <span className="text-[13px]" style={{ color: 'var(--tx-2)' }}>/ {plan.period}</span>
            </div>
            <p className="mb-5 flex-1 text-[13.5px] leading-6" style={{ color: 'var(--tx-1)' }}>{plan.desc}</p>
            <Link href="/chart" className={plan.highlight ? 'btn-accent !py-2.5 !text-center !text-[13.5px]' : 'btn-glass !py-2.5 !text-center !text-[13.5px]'}>
              去解锁
            </Link>
          </div>
        ))}
      </div>

      <div className="card-glass p-7 text-center">
        <div className="mb-3 text-[16px] font-bold" style={{ color: 'var(--tx-0)' }}>怎么开通</div>
        <ol className="mx-auto max-w-md space-y-2 text-left text-[13.5px] leading-6" style={{ color: 'var(--tx-1)' }}>
          <li>1. 扫码付款，金额对应上面的套餐；</li>
          <li>2. 付款备注里写上「要兑换码」，或直接把订单号发给作者；</li>
          <li>3. 作者核对后发你一串兑换码（形如 <span className="font-mono font-semibold">ZW-7K3F9</span>）；</li>
          <li>4. 回到排盘页或合盘页，点解锁 → 输入兑换码 → 立即开通。</li>
        </ol>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/redeem-qr-v2.png"
          alt="微信收款码"
          className="mx-auto mt-5 w-44 rounded-lg"
          style={{ border: '1px solid var(--bdr)' }}
        />
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/" className="btn-glass">← 返回首页</Link>
          <Link href="/heming" className="btn-glass">双人合盘 →</Link>
        </div>
      </div>
    </main>
  );
}
