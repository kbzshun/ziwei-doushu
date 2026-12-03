import type { Metadata } from 'next';
import Link from 'next/link';
import SupportQr from '@/components/SupportQr';
import { PLANS, FREE_DAILY_LIMIT, PRO_DAILY_LIMIT } from '@/lib/plans';

export const metadata: Metadata = {
  title: '专业版 · 紫微命盘',
  description: '解锁十二宫位、大限流年、四化飞星与 AI 深度解读',
};

const FREE_FEATURES = [
  '排盘与命格总览',
  '财运、事业、感情、性格、健康解读',
  '自由追问（每日 ' + FREE_DAILY_LIMIT + ' 次）',
  '双人合盘（简版）',
];

const PRO_FEATURES = [
  '全部免费版功能',
  '十二宫位逐宫深度解读',
  '大限 · 流年 · 流月 · 流日 · 流时',
  '四化飞星与格局识别',
  '专业 AI 问答（单次 / 永久每日均享 ' + PRO_DAILY_LIMIT + ' 次）',
  '双人深度合盘解读',
];

export default function PricingPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-5 py-16">

      {/* 页头 */}
      <div className="mb-12 text-center">
        <div className="eyebrow mb-3 tracking-widest">SUBSCRIPTION</div>
        <h1
          className="mb-4 font-extrabold leading-tight tracking-tight"
          style={{ fontSize: 'clamp(28px, 4vw, 42px)', color: 'var(--tx-0)' }}
        >
          看清命盘背后的<br className="sm:hidden" />每一个答案
        </h1>
        <p className="mx-auto max-w-md text-[15px] leading-7" style={{ color: 'var(--tx-1)' }}>
          免费版已包含完整排盘与六大主题解读。
          升级专业版，解锁大限流年的完整时间线分析与宫位深度批命。
        </p>
      </div>

      {/* 免费 vs 专业 功能对比 */}
      <div className="mb-10 grid gap-4 sm:grid-cols-2">
        {/* 免费版 */}
        <div className="card-glass flex flex-col p-6">
          <div className="mb-1 text-[13px] font-semibold tracking-widest" style={{ color: 'var(--tx-2)' }}>
            免费版
          </div>
          <div className="mb-5 text-[28px] font-bold tabular-nums" style={{ color: 'var(--tx-0)' }}>
            ¥0
          </div>
          <ul className="flex-1 space-y-2.5">
            {FREE_FEATURES.map(f => (
              <li key={f} className="flex items-start gap-2 text-[13.5px]" style={{ color: 'var(--tx-1)' }}>
                <span className="mt-0.5 text-[12px]" style={{ color: 'var(--tx-3)' }}>✓</span>
                {f}
              </li>
            ))}
          </ul>
          <Link href="/chart" className="btn-glass mt-6 !py-2.5 !text-center !text-[13.5px]">
            直接开始排盘
          </Link>
        </div>

        {/* 专业版 */}
        <div
          className="card-glass flex flex-col p-6"
          style={{ borderColor: 'var(--ac)', boxShadow: 'var(--glow-ac)' }}
        >
          <div className="mb-1 flex items-center gap-2">
            <span className="text-[13px] font-semibold tracking-widest" style={{ color: 'var(--ac)' }}>
              专业版
            </span>
            <span className="chip chip-ac text-[11px]">推荐</span>
          </div>

          {/* 套餐价格 */}
          <div className="mb-5 space-y-2">
            {PLANS.map(plan => (
              <div key={plan.id} className="flex items-baseline justify-between">
                <span className="text-[13px]" style={{ color: 'var(--tx-1)' }}>
                  {plan.name}
                  <span className="ml-1 text-[12px]" style={{ color: 'var(--tx-3)' }}>
                    · {plan.period} · 每日 {PRO_DAILY_LIMIT} 次 AI 解读
                  </span>
                </span>
                <span className="text-[20px] font-bold tabular-nums" style={{ color: 'var(--tx-0)' }}>
                  ¥{plan.price}
                </span>
              </div>
            ))}
          </div>

          <ul className="flex-1 space-y-2.5">
            {PRO_FEATURES.map(f => (
              <li key={f} className="flex items-start gap-2 text-[13.5px]" style={{ color: 'var(--tx-1)' }}>
                <span className="mt-0.5 text-[12px]" style={{ color: 'var(--ac)' }}>✦</span>
                {f}
              </li>
            ))}
          </ul>

          <a
            href="#how-to-pay"
            className="btn-accent mt-6 !py-2.5 !text-center !text-[13.5px]"
          >
            立即解锁 →
          </a>
        </div>
      </div>

      {/* 开通说明 */}
      <div id="how-to-pay" className="card-glass p-7">
        <div className="mb-5 text-center">
          <div className="mb-1 text-[16px] font-bold" style={{ color: 'var(--tx-0)' }}>
            如何开通
          </div>
          <p className="text-[13px]" style={{ color: 'var(--tx-2)' }}>
            扫码付款 → 备注套餐 → 收到兑换码 → 输入即解锁
          </p>
        </div>

        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start sm:justify-center">
          {/* 二维码 */}
          <div className="flex flex-col items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/redeem-qr-v2.png"
              alt="微信收款码"
              className="w-40 rounded-xl"
              style={{ border: '1px solid var(--bdr)' }}
            />
            <span className="text-[12px]" style={{ color: 'var(--tx-3)' }}>微信扫码付款</span>
          </div>

          {/* 步骤 */}
          <ol className="flex-1 max-w-xs space-y-3">
            {[
              { n: '01', text: '扫左侧二维码，按套餐金额付款（¥9.9 单次 / ¥99 永久）' },
              { n: '02', text: '付款备注固定格式：「你的微信名-单次」或「你的微信名-永久」（如「张三-单次」「张三-永久」，勿带表情符号）' },
              { n: '03', text: '等候作者核对后通知你，或稍后到「领取兑换码」页自助查询' },
              { n: '04', text: '回到排盘页，点解锁 → 输入兑换码 → 立即开通' },
            ].map(step => (
              <li key={step.n} className="flex items-start gap-3">
                <span
                  className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                  style={{ background: 'var(--ac-bg)', color: 'var(--ac)', border: '1px solid var(--ac-bdr)' }}
                >
                  {step.n}
                </span>
                <span className="text-[13px] leading-6" style={{ color: 'var(--tx-1)' }}>
                  {step.text}
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/claim" className="btn-glass !py-2 !text-[13px]">
            已付款，去领取兑换码 →
          </Link>
          <Link href="/chart" className="btn-glass !py-2 !text-[13px]">
            ← 返回排盘页
          </Link>
        </div>
      </div>

      {/* 售后群：付款教学的下方，出问题时第一反应是扫码而不是重复付款 */}
      <div className="mt-8">
        <SupportQr defaultOpen />
      </div>

      {/* FAQ */}
      <div className="mt-8 space-y-4">
        {[
          {
            q: '换设备后还能用吗？',
            a: '兑换码绑定在浏览器 Cookie 上，换设备或清缓存后重新到「领取兑换码」页输入订单号，再到排盘页输入兑换码即可重新解锁，不需要重复付费。',
          },
          {
            q: '单次解锁与永久会员每天分别有多少次 AI 解读？',
            a: '免费版每日限制 ' + FREE_DAILY_LIMIT + ' 次 AI 解读；单次解锁（有效期 1 天）与永久会员（终身有效）均享每日 ' + PRO_DAILY_LIMIT + ' 次 AI 解读与追问。',
          },
          {
            q: '隐私安全吗？',
            a: '排盘完全在本地浏览器完成，出生信息不上传服务器。AI 解读请求仅传输必要的命盘星曜数据，不含姓名等个人信息。',
          },
        ].map(item => (
          <div key={item.q} className="card-glass p-5">
            <div className="mb-1.5 text-[14px] font-semibold" style={{ color: 'var(--tx-0)' }}>
              {item.q}
            </div>
            <p className="text-[13.5px] leading-6" style={{ color: 'var(--tx-1)' }}>
              {item.a}
            </p>
          </div>
        ))}
      </div>
    </main>
  );
}
